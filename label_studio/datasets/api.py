"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.
"""
import logging
import os
import uuid
import zipfile
from collections import defaultdict
from copy import deepcopy
import shutil
import ujson as json
import re
from datetime import datetime
from urllib.parse import quote, urljoin
from xml.sax.saxutils import escape as xml_escape
from django.conf import settings
from django.db.models import Prefetch, Q
from django.http import FileResponse, Http404
from django.urls import reverse
from core.redis import start_job_async_or_sync
from core.utils.common import batch
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.response import Response
from core.permissions import ViewClassPermission, all_permissions
from rest_framework.exceptions import ValidationError
from label_studio_sdk.converter import Converter
from .models import Dataset, DatasetTask
from .serializers import DatasetSerializer, DatasetListSerializer
from data_sources.utils import normalize_governance_config, preview_governance_files, fetch_governance_page

logger = logging.getLogger(__name__)


def _calc_quality_score(project):
    """任务中心口径：质量分数 = 质检首次通过(quality_result=9) / 已质检 * 100"""
    from tasks.models import Task
    from tasks.quality_stats import quality_score_denominator_q, quality_score_first_pass_q

    qc_done = Task.objects.filter(project=project).filter(quality_score_denominator_q())
    quality_checked_count = qc_done.count()
    first_pass_count = Task.objects.filter(project=project).filter(quality_score_first_pass_q()).count()
    if quality_checked_count <= 0:
        return None
    return round(float(first_pass_count) / quality_checked_count * 100, 2)


def _calc_accuracy_score(project):
    """质检报告口径：准确率 = 最终通过 / 抽检样本 * 100"""
    from tasks.models import Task
    from tasks.quality_stats import quality_report_accepted_q, quality_report_rejected_q

    accepted_count = Task.objects.filter(project=project).filter(quality_report_accepted_q()).count()
    rejected_count = Task.objects.filter(project=project).filter(quality_report_rejected_q()).count()
    total_samples = accepted_count + rejected_count
    if total_samples <= 0:
        return None
    return round(float(accepted_count) / total_samples * 100, 2)


def _protocol_label_by_storage(storage_type):
    mapping = {
        'local': 'HTTP',
        'minio': 'MinIO',
        'sftp': 'SFTP',
        'ftp': 'FTP',
        'webdav': 'WebDAV',
        'mysql': 'MySQL',
        'postgresql': 'PostgreSQL',
        'client': 'HTTP',
        'governance_platform': 'HTTP',
        'api_interface': 'HTTP',
    }
    return mapping.get(storage_type, str(storage_type or '').upper() or 'UNKNOWN')


def _category_label(category):
    mapping = {
        'image': '图像',
        'text': '文本',
        'audio': '音频',
        'video': '视频',
        'table': '表格',
        'point_cloud': '点云',
        'structure': '结构化数据',
    }
    return mapping.get(category, category or '-')


def _filter_queryset_by_scenario_ids(queryset, scenario_ids):
    if not scenario_ids:
        return queryset.none()
    # Use values_list to avoid deferred-field conflicts with select_related queryset.
    ids_set = {str(x) for x in scenario_ids}
    pks = []
    for pk, business_ids in queryset.values_list('pk', 'business_scenario_ids'):
        if not business_ids:
            continue
        business_ids_set = {str(x) for x in business_ids}
        if ids_set.intersection(business_ids_set):
            pks.append(pk)
    return queryset.filter(pk__in=pks) if pks else queryset.none()


def _resolve_scenario_ids_for_filter(raw_value):
    """
    支持三种输入：
    1) 二级场景 scenario_id（如 L1-01-01） -> 精确匹配该 ID
    2) 一级场景 scenario_id（如 L1-01） -> 匹配该一级下全部二级 ID
    3) 一级场景 code 前缀（如 safety_road） -> 匹配 code 以该前缀开头的一级场景，再展开到全部二级 ID
    """
    value = (raw_value or '').strip()
    if not value:
        return []

    from data_sources.models import BusinessScenario

    # 二级 scenario_id: 直接匹配
    if re.match(r'^L\d+-\d+-\d+$', value):
        return [value]

    # 一级 scenario_id: 匹配其下全部二级
    if re.match(r'^L\d+-\d+$', value):
        l2_ids = list(
            BusinessScenario.objects.filter(level=2, parent__scenario_id=value).values_list('scenario_id', flat=True)
        )
        return l2_ids or [value]

    # code 前缀：先找一级，再展开二级
    level1_by_code = list(
        BusinessScenario.objects.filter(level=1, code__startswith=value).values_list('scenario_id', flat=True)
    )
    if level1_by_code:
        l2_ids = list(
            BusinessScenario.objects.filter(level=2, parent__scenario_id__in=level1_by_code).values_list(
                'scenario_id', flat=True
            )
        )
        return l2_ids or level1_by_code

    # 兜底：兼容传入二级 code（或其他 code）直接找对应 scenario_id
    direct_ids = list(BusinessScenario.objects.filter(code__startswith=value).values_list('scenario_id', flat=True))
    return direct_ids


def _parse_bool(value, default=False):
    if value is None:
        return default
    if isinstance(value, bool):
        return value
    text = str(value).strip().lower()
    if text in {'1', 'true', 'yes', 'y', 'on'}:
        return True
    if text in {'0', 'false', 'no', 'n', 'off'}:
        return False
    return default


def _parse_positive_int(value, default, max_value=None):
    try:
        parsed = int(value)
    except (TypeError, ValueError):
        return default
    if parsed <= 0:
        return default
    if max_value is not None:
        return min(parsed, max_value)
    return parsed


def _serialize_data_only_row_values(row):
    if not isinstance(row, dict):
        return row
    serialized_row = {}
    for key, value in row.items():
        if isinstance(value, str):
            serialized_row[key] = value
            continue
        try:
            serialized_row[key] = json.dumps(value, ensure_ascii=False)
        except Exception:
            serialized_row[key] = str(value)
    return serialized_row


def _get_required_dataset_name(request_data):
    dataset_name = (request_data.get('name') or '').strip()
    if not dataset_name:
        raise ValidationError('name is required')
    return dataset_name


def _normalize_export_task_data_value(value):
    if not isinstance(value, str):
        if isinstance(value, list):
            return [_normalize_export_task_data_value(item) for item in value]
        if isinstance(value, dict):
            return {key: _normalize_export_task_data_value(val) for key, val in value.items()}
        return value
    text = value.strip()
    if not text:
        return value
    if text.startswith('http://') or text.startswith('https://'):
        return text
    if text.startswith('local-storage://'):
        try:
            from data_sources.local_storage_access import extract_relative_path

            relative_path = extract_relative_path(text)
            if not relative_path:
                return text
            api_path = reverse('data_sources:local-storage-preview') + f'?path={quote(relative_path)}'
            return urljoin(settings.HOSTNAME, api_path)
        except Exception:
            logger.debug('Failed converting local-storage path to HTTP URL', exc_info=True)
            return text
    if text.startswith('/'):
        return urljoin(settings.HOSTNAME, text)
    return value


def _normalize_export_task_data(task_data):
    if not isinstance(task_data, dict):
        return {}
    return {key: _normalize_export_task_data_value(val) for key, val in task_data.items()}


def _extract_first_http_url(value):
    if isinstance(value, str):
        if value.startswith('http://') or value.startswith('https://'):
            return value
        return ''
    if isinstance(value, list):
        for item in value:
            found = _extract_first_http_url(item)
            if found:
                return found
        return ''
    if isinstance(value, dict):
        for _, item in value.items():
            found = _extract_first_http_url(item)
            if found:
                return found
    return ''


def _pick_primary_file_url(task_data):
    if not isinstance(task_data, dict):
        return ''
    for _, value in task_data.items():
        found = _extract_first_http_url(value)
        if found:
            return found
    return ''


def _parse_data_platform_image_url(raw_value):
    if isinstance(raw_value, list):
        first = raw_value[0] if raw_value else {}
    elif isinstance(raw_value, str):
        try:
            parsed = json.loads(raw_value)
            first = parsed[0] if isinstance(parsed, list) and parsed else {}
        except Exception:
            return raw_value if raw_value.startswith('http') else ''
    else:
        first = {}
    if isinstance(first, dict):
        value = str(first.get('url') or '').strip()
        return value if value.startswith('http') else ''
    return ''


def _build_data_platform_tasks(rows):
    tasks = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        image_url = _parse_data_platform_image_url(row.get('image_url'))
        if not image_url:
            continue
        risk_desc = str(row.get('risk_desc') or '').strip()
        tasks.append(
            {
                'data': {
                    'image': image_url,
                    'description': risk_desc,
                }
            }
        )
    return tasks


def _build_data_platform_label_config():
    return (
        '<View>'
        '<Image name="image" value="$image"/>'
        '<TextArea name="description" value="$description" editable="false" rows="3"/>'
        '</View>'
    )


def _get_offline_import_formats():
    converter = Converter(config={}, project_dir=None)
    formats = []
    for format_key, format_info in converter.all_formats().items():
        name_upper = format_key.name.upper()
        if name_upper == 'JSON':
            pass
        elif name_upper.startswith('COCO'):
            pass
        elif name_upper.startswith('YOLO') and 'OBB' not in name_upper:
            pass
        else:
            continue
        data = deepcopy(format_info)
        data['name'] = format_key.name
        formats.append(data)
    return sorted(formats, key=lambda x: str(x.get('title') or x.get('name') or '').lower())


def _normalize_import_tasks(tasks):
    if isinstance(tasks, dict):
        tasks = [tasks]
    if not isinstance(tasks, list):
        raise ValidationError('离线数据集 JSON 内容必须是数组或对象')
    normalized = []
    for task in tasks:
        if not isinstance(task, dict):
            raise ValidationError('离线数据集 JSON 中每条任务必须是对象')
        if not task.get('data'):
            task = {'data': task}
        if not isinstance(task['data'], dict):
            raise ValidationError('离线数据集 JSON 中 task.data 必须是对象')
        normalized.append(task)
    return normalized


def _safe_extract_zip(zip_path, dataset_id):
    extract_dir = os.path.join(settings.BASE_DATA_DIR, 'data', 'datasets', str(dataset_id), uuid.uuid4().hex)
    os.makedirs(extract_dir, exist_ok=True)

    with zipfile.ZipFile(zip_path, 'r') as zf:
        zf.extractall(extract_dir)
    return extract_dir


def _materialize_offline_media_files(extract_dir, dataset_id):
    """
    Copy extracted media files to platform-standard local storage path:
    DATA_ROOT_DIR/data-sources/{dataset_id}/...
    Returns absolute-path -> local-storage-uri mapping.
    """
    media_exts = {'.jpg', '.jpeg', '.png', '.bmp', '.webp', '.gif', '.mp4', '.avi', '.mov', '.wav', '.mp3', '.flac'}
    target_root = os.path.join(settings.DATA_ROOT_DIR, 'data-sources', str(dataset_id))
    os.makedirs(target_root, exist_ok=True)

    abs_to_uri = {}
    used_names = set()
    for root, _, files in os.walk(extract_dir):
        for filename in files:
            ext = os.path.splitext(filename.lower())[1]
            if ext not in media_exts:
                continue
            source_path = os.path.join(root, filename)
            rel_from_extract = os.path.relpath(source_path, extract_dir).replace('\\', '/')
            safe_rel = rel_from_extract.lstrip('./')
            base_name = os.path.basename(safe_rel)
            if not base_name:
                continue
            if base_name in used_names:
                stem, ext_name = os.path.splitext(base_name)
                base_name = f'{stem}_{uuid.uuid4().hex[:8]}{ext_name}'
            used_names.add(base_name)

            target_path = os.path.join(target_root, base_name)
            try:
                shutil.copy2(source_path, target_path)
            except Exception:
                logger.debug(f'Failed copying offline media file: {source_path} -> {target_path}', exc_info=True)
                continue
            uri = f'local-storage://data-sources/{dataset_id}/{base_name}'
            abs_to_uri[os.path.abspath(source_path)] = uri
    return abs_to_uri


def _build_media_index(extract_dir):
    media_exts = {'.jpg', '.jpeg', '.png', '.bmp', '.webp', '.gif'}
    by_name = {}
    by_stem = defaultdict(list)
    for root, _, files in os.walk(extract_dir):
        for filename in files:
            full_path = os.path.join(root, filename)
            lower_name = filename.lower()
            ext = os.path.splitext(lower_name)[1]
            if ext not in media_exts:
                continue
            by_name[filename] = full_path
            by_name[lower_name] = full_path
            stem = os.path.splitext(lower_name)[0]
            by_stem[stem].append(full_path)
    return by_name, by_stem


def _to_local_storage_uri(file_path):
    abs_path = os.path.abspath(file_path)
    data_root = os.path.abspath(settings.DATA_ROOT_DIR)
    if abs_path.startswith(data_root + os.sep) or abs_path == data_root:
        rel_path = os.path.relpath(abs_path, data_root).replace('\\', '/')
        return f'local-storage://{rel_path}'
    return abs_path


def _find_first_json(extract_dir):
    for root, _, files in os.walk(extract_dir):
        for filename in files:
            lower_name = filename.lower()
            if not lower_name.endswith('.json'):
                continue
            if lower_name.endswith('-info.json'):
                continue
            return os.path.join(root, filename)
    return None


def _find_coco_json(extract_dir):
    preferred = ['result.json', 'annotations.json', 'coco.json', 'instances.json']
    all_json = []
    for root, _, files in os.walk(extract_dir):
        for filename in files:
            if not filename.lower().endswith('.json'):
                continue
            full_path = os.path.join(root, filename)
            all_json.append(full_path)
            if filename.lower() in preferred:
                return full_path
    for path in all_json:
        try:
            with open(path, 'r', encoding='utf-8') as fp:
                data = json.load(fp)
            if isinstance(data, dict) and 'images' in data and 'annotations' in data and 'categories' in data:
                return path
        except Exception:
            continue
    return all_json[0] if all_json else None


def _build_detection_label_config(label_names):
    labels_xml = ''.join(f'<Label value="{xml_escape(str(name))}"/>' for name in label_names if str(name).strip())
    if not labels_xml:
        labels_xml = '<Label value="object"/>'
    return (
        '<View>'
        '<Image name="image" value="$image"/>'
        '<RectangleLabels name="label" toName="image">'
        f'{labels_xml}'
        '</RectangleLabels>'
        '</View>'
    )


def _build_rect_result(x, y, w, h, image_w, image_h, label_name):
    if image_w <= 0 or image_h <= 0:
        return None
    x_pct = max(0.0, min(100.0, float(x) / float(image_w) * 100.0))
    y_pct = max(0.0, min(100.0, float(y) / float(image_h) * 100.0))
    w_pct = max(0.0, min(100.0, float(w) / float(image_w) * 100.0))
    h_pct = max(0.0, min(100.0, float(h) / float(image_h) * 100.0))
    return {
        'id': uuid.uuid4().hex[:8],
        'from_name': 'label',
        'to_name': 'image',
        'type': 'rectanglelabels',
        'original_width': int(image_w),
        'original_height': int(image_h),
        'value': {
            'x': x_pct,
            'y': y_pct,
            'width': w_pct,
            'height': h_pct,
            'rotation': 0,
            'rectanglelabels': [str(label_name)],
            'class_name': str(label_name),
        },
    }


def _load_coco_tasks(extract_dir, copied_media_uri_map):
    coco_json = _find_coco_json(extract_dir)
    if not coco_json:
        raise ValidationError('压缩包中未找到 COCO 标注 JSON 文件')

    with open(coco_json, 'r', encoding='utf-8') as fp:
        coco = json.load(fp)
    if not isinstance(coco, dict):
        raise ValidationError('COCO 文件结构不正确')

    images = coco.get('images') or []
    annotations = coco.get('annotations') or []
    categories = coco.get('categories') or []
    if not isinstance(images, list) or not isinstance(annotations, list) or not isinstance(categories, list):
        raise ValidationError('COCO 文件缺少 images/annotations/categories 列表')

    media_by_name, media_by_stem = _build_media_index(extract_dir)

    categories_map = {}
    label_names = []
    for item in categories:
        if not isinstance(item, dict):
            continue
        cid = item.get('id')
        cname = str(item.get('name') or f'class_{cid}')
        categories_map[cid] = cname
        if cname not in label_names:
            label_names.append(cname)

    image_map = {}
    for item in images:
        if not isinstance(item, dict):
            continue
        image_id = item.get('id')
        if image_id is None:
            continue
        file_name = str(item.get('file_name') or '')
        width = int(item.get('width') or 0)
        height = int(item.get('height') or 0)
        direct = os.path.join(os.path.dirname(coco_json), file_name) if file_name else None
        resolved = None
        if direct and os.path.exists(direct):
            resolved = direct
        elif file_name and file_name in media_by_name:
            resolved = media_by_name[file_name]
        elif file_name and file_name.lower() in media_by_name:
            resolved = media_by_name[file_name.lower()]
        else:
            stem = os.path.splitext(os.path.basename(file_name).lower())[0]
            candidates = media_by_stem.get(stem) or []
            if candidates:
                resolved = candidates[0]
        if not resolved:
            continue
        image_map[image_id] = {
            'path': resolved,
            'width': width,
            'height': height,
        }

    ann_by_image = defaultdict(list)
    for ann in annotations:
        if not isinstance(ann, dict):
            continue
        image_id = ann.get('image_id')
        bbox = ann.get('bbox')
        if image_id is None or not isinstance(bbox, list) or len(bbox) < 4:
            continue
        ann_by_image[image_id].append(ann)

    # 去重策略：按标准化媒体路径聚合，避免同一图片被重复导入多条任务。
    grouped_images = {}
    for image_id, image_info in image_map.items():
        image_uri = copied_media_uri_map.get(os.path.abspath(image_info['path'])) or _to_local_storage_uri(image_info['path'])
        group = grouped_images.setdefault(
            image_uri,
            {
                'image_ids': [],
                'width': int(image_info.get('width') or 0),
                'height': int(image_info.get('height') or 0),
            },
        )
        group['image_ids'].append(image_id)
        if group['width'] <= 0 and int(image_info.get('width') or 0) > 0:
            group['width'] = int(image_info.get('width') or 0)
        if group['height'] <= 0 and int(image_info.get('height') or 0) > 0:
            group['height'] = int(image_info.get('height') or 0)

    tasks = []
    for image_uri, grouped in grouped_images.items():
        result = []
        seen_ann_keys = set()
        for image_id in grouped['image_ids']:
            source_image_info = image_map.get(image_id) or {}
            image_w = int(source_image_info.get('width') or grouped['width'] or 0)
            image_h = int(source_image_info.get('height') or grouped['height'] or 0)
            for ann in ann_by_image.get(image_id, []):
                bbox = ann.get('bbox') or []
                if len(bbox) < 4:
                    continue
                category_id = ann.get('category_id')
                ann_id = ann.get('id')
                if ann_id is not None:
                    ann_key = ('id', ann_id)
                else:
                    ann_key = (
                        'bbox',
                        round(float(bbox[0]), 6),
                        round(float(bbox[1]), 6),
                        round(float(bbox[2]), 6),
                        round(float(bbox[3]), 6),
                        category_id,
                    )
                if ann_key in seen_ann_keys:
                    continue
                seen_ann_keys.add(ann_key)

                label_name = categories_map.get(category_id, f'class_{category_id}')
                region = _build_rect_result(
                    x=bbox[0],
                    y=bbox[1],
                    w=bbox[2],
                    h=bbox[3],
                    image_w=image_w,
                    image_h=image_h,
                    label_name=label_name,
                )
                if region:
                    result.append(region)

        task_data = {'image': image_uri}
        task = {'data': task_data}
        if result:
            task['annotations'] = [{'result': result}]
        tasks.append(task)

    if not tasks:
        raise ValidationError('COCO 压缩包未解析到可导入任务')
    return tasks, _build_detection_label_config(label_names)


def _load_yaml_content(path):
    try:
        import yaml
    except Exception:
        yaml = None
    with open(path, 'r', encoding='utf-8') as fp:
        content = fp.read()
    if yaml:
        parsed = yaml.safe_load(content) or {}
        return parsed if isinstance(parsed, dict) else {}
    # Fallback: try JSON compatible YAML subset.
    try:
        parsed = json.loads(content)
        return parsed if isinstance(parsed, dict) else {}
    except Exception:
        # Simple YAML fallback for `names` parsing.
        result = {}
        lines = content.splitlines()
        names_list = []
        names_map = {}
        in_names_block = False
        for raw in lines:
            line = raw.strip()
            if not line or line.startswith('#'):
                continue
            if line.startswith('names:'):
                in_names_block = True
                tail = line[len('names:') :].strip()
                if tail.startswith('[') and tail.endswith(']'):
                    inner = tail[1:-1].strip()
                    if inner:
                        names_list = [x.strip().strip('"').strip("'") for x in inner.split(',')]
                continue
            if not in_names_block:
                continue
            if line.startswith('- '):
                names_list.append(line[2:].strip().strip('"').strip("'"))
                continue
            if ':' in line:
                key, value = line.split(':', 1)
                key = key.strip()
                value = value.strip().strip('"').strip("'")
                if key.isdigit():
                    names_map[int(key)] = value
                    continue
            # Break when leaving names block
            if in_names_block and not line.startswith('- '):
                in_names_block = False
        if names_map:
            result['names'] = names_map
        elif names_list:
            result['names'] = names_list
        return result


def _detect_yolo_names(extract_dir):
    yaml_path = None
    for root, _, files in os.walk(extract_dir):
        for filename in files:
            if filename.lower() in {'data.yaml', 'data.yml', 'dataset.yaml', 'dataset.yml'}:
                yaml_path = os.path.join(root, filename)
                break
        if yaml_path:
            break
    names = {}
    if yaml_path:
        data = _load_yaml_content(yaml_path)
        raw_names = data.get('names')
        if isinstance(raw_names, list):
            for idx, name in enumerate(raw_names):
                names[int(idx)] = str(name)
        elif isinstance(raw_names, dict):
            for key, value in raw_names.items():
                try:
                    names[int(key)] = str(value)
                except Exception:
                    continue
    return names


def _detect_yolo_names_from_classes_txt(extract_dir):
    classes_path = None
    for root, _, files in os.walk(extract_dir):
        for filename in files:
            if filename.lower() == 'classes.txt':
                classes_path = os.path.join(root, filename)
                break
        if classes_path:
            break
    names = {}
    if not classes_path:
        return names

    try:
        with open(classes_path, 'r', encoding='utf-8') as fp:
            lines = fp.readlines()
    except Exception:
        logger.debug(f'Failed to read classes.txt: {classes_path}', exc_info=True)
        return names

    idx = 0
    for line in lines:
        text = (line or '').strip()
        if not text:
            continue
        names[idx] = text
        idx += 1
    return names


def _read_image_size(path):
    try:
        from PIL import Image
        with Image.open(path) as img:
            return int(img.width), int(img.height)
    except Exception:
        return None


def _load_yolo_tasks(extract_dir, copied_media_uri_map):
    _, media_by_stem = _build_media_index(extract_dir)
    label_names_map = _detect_yolo_names(extract_dir)
    if not label_names_map:
        # Fallback for standard YOLO datasets with classes.txt only.
        label_names_map = _detect_yolo_names_from_classes_txt(extract_dir)

    label_txt_files = []
    for root, _, files in os.walk(extract_dir):
        for filename in files:
            if not filename.lower().endswith('.txt'):
                continue
            if filename.lower() in {'classes.txt'}:
                continue
            full_path = os.path.join(root, filename)
            label_txt_files.append(full_path)

    tasks = []
    label_names = set(label_names_map.values())
    for txt_path in sorted(label_txt_files):
        stem = os.path.splitext(os.path.basename(txt_path).lower())[0]
        candidates = media_by_stem.get(stem) or []
        if not candidates:
            continue
        image_path = candidates[0]
        size = _read_image_size(image_path)
        if not size:
            continue
        image_w, image_h = size

        result = []
        with open(txt_path, 'r', encoding='utf-8') as fp:
            for line in fp:
                line = line.strip()
                if not line:
                    continue
                parts = line.split()
                if len(parts) < 5:
                    continue
                try:
                    class_id = int(float(parts[0]))
                    cx = float(parts[1])
                    cy = float(parts[2])
                    w = float(parts[3])
                    h = float(parts[4])
                except Exception:
                    continue

                label_name = label_names_map.get(class_id, f'class_{class_id}')
                label_names.add(label_name)
                x = (cx - w / 2.0) * image_w
                y = (cy - h / 2.0) * image_h
                bw = w * image_w
                bh = h * image_h
                region = _build_rect_result(
                    x=x,
                    y=y,
                    w=bw,
                    h=bh,
                    image_w=image_w,
                    image_h=image_h,
                    label_name=label_name,
                )
                if region:
                    result.append(region)

        uri = copied_media_uri_map.get(os.path.abspath(image_path)) or _to_local_storage_uri(image_path)
        task = {'data': {'image': uri}}
        if result:
            task['annotations'] = [{'result': result}]
        tasks.append(task)

    # Include unlabeled images to keep sample completeness.
    labeled_stems = {os.path.splitext(os.path.basename(t['data']['image']).lower())[0] for t in tasks if t.get('data')}
    for stem, paths in media_by_stem.items():
        if stem in labeled_stems:
            continue
        if not paths:
            continue
        uri = copied_media_uri_map.get(os.path.abspath(paths[0])) or _to_local_storage_uri(paths[0])
        tasks.append({'data': {'image': uri}})

    if not tasks:
        raise ValidationError('YOLO 压缩包未解析到可导入任务')
    return tasks, _build_detection_label_config(sorted(label_names) if label_names else ['object'])


def _rewrite_json_task_media_uris(tasks, extract_dir, copied_media_uri_map):
    if not isinstance(tasks, list):
        return tasks
    extract_root = os.path.abspath(extract_dir)
    by_name = {}
    for abs_path, uri in copied_media_uri_map.items():
        by_name[os.path.basename(abs_path)] = uri

    def _map_value(value):
        if not isinstance(value, str):
            return value
        candidate = value.strip()
        if not candidate:
            return value
        if candidate in by_name:
            return by_name[candidate]
        abs_candidate = os.path.abspath(candidate)
        if abs_candidate in copied_media_uri_map:
            return copied_media_uri_map[abs_candidate]
        joined = os.path.abspath(os.path.join(extract_root, candidate))
        if joined in copied_media_uri_map:
            return copied_media_uri_map[joined]
        if candidate.startswith('local-storage://'):
            return candidate
        return value

    for task in tasks:
        data = task.get('data')
        if not isinstance(data, dict):
            continue
        for key, val in list(data.items()):
            if isinstance(val, list):
                data[key] = [_map_value(x) for x in val]
            else:
                data[key] = _map_value(val)
    return tasks


def _load_tasks_from_zip(zip_path, selected_format, dataset_id):
    selected = str(selected_format or '').upper()
    extract_dir = _safe_extract_zip(zip_path, dataset_id)
    copied_media_uri_map = _materialize_offline_media_files(extract_dir, dataset_id)

    if selected == 'JSON':
        candidate_json = _find_first_json(extract_dir)
        if not candidate_json:
            raise ValidationError('压缩包中未找到可导入的 JSON 文件')
        with open(candidate_json, 'r', encoding='utf-8') as fp:
            raw_tasks = json.load(fp)
        tasks = _normalize_import_tasks(raw_tasks)
        tasks = _rewrite_json_task_media_uris(tasks, extract_dir, copied_media_uri_map)
        return tasks, None, {'extract_dir': extract_dir}

    if selected.startswith('COCO'):
        tasks, label_config = _load_coco_tasks(extract_dir, copied_media_uri_map)
        return tasks, label_config, {'extract_dir': extract_dir}

    if selected.startswith('YOLO'):
        tasks, label_config = _load_yolo_tasks(extract_dir, copied_media_uri_map)
        return tasks, label_config, {'extract_dir': extract_dir}

    raise ValidationError(f'当前暂不支持该离线导入格式：{selected_format}')


def _get_or_create_pre_annotator(project):
    from pre_annotate.worker import _get_or_create_pre_annotate_user
    return _get_or_create_pre_annotate_user(actor_name='预标注员', organization=project.organization)


def _set_offline_import_failed(dataset_id, message):
    Dataset.objects.filter(id=dataset_id).update(
        status=Dataset.GenerateStatus.EXCEPTION,
        import_error=str(message)[:5000],
    )


def _cleanup_offline_dataset_storage(dataset, source_project=None):
    media_dir = os.path.join(settings.DATA_ROOT_DIR, 'data-sources', str(dataset.id))
    if os.path.isdir(media_dir):
        shutil.rmtree(media_dir, ignore_errors=True)

    extract_root = os.path.join(settings.BASE_DATA_DIR, 'data', 'datasets', str(dataset.id))
    if os.path.isdir(extract_root):
        shutil.rmtree(extract_root, ignore_errors=True)

    project = source_project or getattr(dataset, 'source_project', None)
    if project:
        config = project.task_config or {}
        extra_extract_dir = config.get('offline_extract_dir')
        if isinstance(extra_extract_dir, str) and extra_extract_dir:
            try:
                if os.path.isdir(extra_extract_dir):
                    shutil.rmtree(extra_extract_dir, ignore_errors=True)
            except Exception:
                logger.debug(f'Failed removing extra extract dir: {extra_extract_dir}', exc_info=True)

    try:
        if getattr(dataset, 'offline_zip', None):
            dataset.offline_zip.delete(save=False)
    except Exception:
        logger.debug(f'Failed removing offline zip for dataset {dataset.id}', exc_info=True)


def _cleanup_offline_dataset_related_project(dataset):
    if dataset.source_type != Dataset.SourceType.OFFLINE_DATASET:
        return
    source_project = dataset.source_project
    if source_project:
        try:
            # Detach FK first, otherwise subsequent dataset.save() may fail
            # with "unsaved related object 'source_project'" after project deletion.
            Dataset.objects.filter(id=dataset.id).update(source_project=None)
            dataset.source_project = None
            dataset.source_project_id = None
            source_project.delete()
        except Exception:
            logger.exception(f'Failed deleting offline source project: dataset_id={dataset.id}, project_id={source_project.id}')
    _cleanup_offline_dataset_storage(dataset, source_project=source_project)


def async_import_offline_dataset(dataset_id, user_id):
    from users.models import User
    from projects.models import Project
    from projects.choices import ProjectStatusChoices
    from tasks.models import Task, Annotation
    from tasks.choices import TaskStatusChoices
    from data_import.serializers import ImportApiSerializer

    try:
        dataset = Dataset.objects.get(id=dataset_id, is_deleted=False)
    except Dataset.DoesNotExist:
        logger.error(f'Offline dataset {dataset_id} not found')
        return

    try:
        if dataset.status != Dataset.GenerateStatus.IMPORTING:
            return
        if not dataset.offline_zip:
            raise ValidationError('离线压缩包不存在')

        user = User.objects.get(id=user_id)
        organization = user.active_organization
        if organization is None:
            raise ValidationError('当前用户未绑定组织，无法导入离线数据集')

        tasks, generated_label_config, import_meta = _load_tasks_from_zip(
            dataset.offline_zip.path,
            dataset.offline_format,
            dataset.id,
        )

        project = Project.objects.create(
            title=f'{dataset.name}-离线导入任务',
            organization=organization,
            created_by=user,
            label_config=generated_label_config or '<View></View>',
            task_config={
                'dataset_source': 'offline_dataset',
                'dataset_id': dataset.id,
                'hidden_from_tasks_center': True,
                'offline_extract_dir': import_meta.get('extract_dir'),
            },
            task_config_draft={
                'dataset_source': 'offline_dataset',
                'dataset_id': dataset.id,
                'hidden_from_tasks_center': True,
                'offline_extract_dir': import_meta.get('extract_dir'),
            },
            project_status=ProjectStatusChoices.COMPLETED,
            is_published=True,
        )

        pre_annotator = _get_or_create_pre_annotator(project)
        serializer = ImportApiSerializer(data=tasks, many=True, context={'project': project, 'user': pre_annotator})
        serializer.is_valid(raise_exception=True)
        serializer.save(project_id=project.id)

        Task.objects.filter(project=project).update(
            task_status=TaskStatusChoices.COMPLETED,
            quality_result=9,
            quality_status={'status': 'passed'},
        )
        Annotation.objects.filter(project=project).update(completed_by=pre_annotator)

        task_count = Task.objects.filter(project=project).count()
        DatasetTask.objects.update_or_create(
            dataset=dataset,
            task_id=project.id,
            defaults={'task_name': project.title},
        )

        dataset.source_project = project
        dataset.status = Dataset.GenerateStatus.PUBLISHED
        dataset.import_error = ''
        dataset.data_count = task_count
        dataset.quality_score = 100
        dataset.accuracy_score = 100
        # 发布成功后清理压缩包，避免文件垃圾
        if dataset.offline_zip:
            dataset.offline_zip.delete(save=False)
            dataset.offline_zip = None
        dataset.save(
            update_fields=[
                'source_project',
                'status',
                'import_error',
                'data_count',
                'quality_score',
                'accuracy_score',
                'offline_zip',
                'updated_at',
            ]
        )
    except Exception as exc:
        logger.exception(f'Offline dataset import failed: dataset_id={dataset_id}')
        _set_offline_import_failed(dataset_id, str(exc))
        raise


def set_offline_import_failure(job, connection, type, value, traceback_obj):
    dataset_id = job.args[0]
    _set_offline_import_failed(dataset_id, str(value))


def async_import_data_platform_dataset(dataset_id, user_id):
    from users.models import User
    from projects.models import Project
    from projects.choices import ProjectStatusChoices
    from data_import.serializers import ImportApiSerializer

    try:
        dataset = Dataset.objects.get(id=dataset_id, is_deleted=False)
    except Dataset.DoesNotExist:
        logger.error(f'Data platform dataset {dataset_id} not found')
        return

    try:
        if dataset.status != Dataset.GenerateStatus.IMPORTING:
            return
        data_source = dataset.data_source
        if not data_source:
            raise ValidationError('数据治理平台配置不存在')

        user = User.objects.get(id=user_id)
        organization = user.active_organization
        if organization is None:
            raise ValidationError('当前用户未绑定组织，无法导入数据治理平台数据')

        config = normalize_governance_config(data_source.connection_config or {})
        page = 1
        all_rows = []
        while True:
            result = fetch_governance_page(config, page=page, size=config['size'])
            rows = result.get('rows') or []
            if not rows:
                break
            all_rows.extend(rows)
            page += 1

        tasks = _build_data_platform_tasks(all_rows)
        if not tasks:
            raise ValidationError('未从数据治理平台拉取到可导入的图片数据')

        project = Project.objects.create(
            title=f'{dataset.name}-数据治理平台导入任务',
            organization=organization,
            created_by=user,
            label_config=_build_data_platform_label_config(),
            task_config={
                'dataset_source': 'data_platform',
                'dataset_id': dataset.id,
                'hidden_from_tasks_center': True,
                'data_platform_config': config,
            },
            task_config_draft={
                'dataset_source': 'data_platform',
                'dataset_id': dataset.id,
                'hidden_from_tasks_center': True,
                'data_platform_config': config,
            },
            project_status=ProjectStatusChoices.COMPLETED,
            is_published=True,
        )

        serializer = ImportApiSerializer(data=tasks, many=True, context={'project': project, 'user': user})
        serializer.is_valid(raise_exception=True)
        serializer.save(project_id=project.id)

        DatasetTask.objects.update_or_create(
            dataset=dataset,
            task_id=project.id,
            defaults={'task_name': project.title},
        )

        dataset.source_project = project
        dataset.status = Dataset.GenerateStatus.PUBLISHED
        dataset.import_error = ''
        dataset.data_count = len(tasks)
        dataset.quality_score = 0
        dataset.accuracy_score = 0
        dataset.save(
            update_fields=[
                'source_project',
                'status',
                'import_error',
                'data_count',
                'quality_score',
                'accuracy_score',
                'updated_at',
            ]
        )
    except Exception as exc:
        logger.exception(f'Data platform import failed: dataset_id={dataset_id}')
        _set_offline_import_failed(dataset_id, str(exc))
        raise


def _sanitize_dataset_export_basename(name):
    """文件名安全化：与 export-dataset 语义一致的数据集名用于下载文件名前缀。"""
    s = (name or 'dataset').strip() or 'dataset'
    s = re.sub(r'[^\w\u4e00-\u9fff\-_.]+', '_', s)
    s = re.sub(r'_+', '_', s).strip('_')
    return (s[:120] or 'dataset')


def _dataset_export_task_queryset_prefetch(request, queryset):
    """与 data_export ExportAPI.get_task_queryset 一致，供 ExportDataSerializer 使用。"""
    from core.feature_flags import flag_set
    from tasks.models import Annotation

    annotations_qs = Annotation.objects.all()
    user = getattr(request, 'user', None)
    if (
        flag_set('fflag_feat_fit_568_finite_state_management', user=user)
        and flag_set('fflag_feat_fit_710_fsm_state_fields', user=user)
        and hasattr(annotations_qs, 'with_state')
    ):
        annotations_qs = annotations_qs.with_state()

    qs = queryset.select_related('project').prefetch_related(
        Prefetch('annotations', queryset=annotations_qs), 'predictions'
    )
    if (
        flag_set('fflag_feat_fit_568_finite_state_management', user=user)
        and flag_set('fflag_feat_fit_710_fsm_state_fields', user=user)
        and hasattr(qs, 'with_state')
    ):
        qs = qs.with_state()
    return qs


def _load_quality_passed_export_tasks(request, project, interpolate_key_frames=False):
    """Load ExportDataSerializer payloads for quality-passed tasks (same subset as export-training)."""
    from tasks.models import Task
    from data_export.serializers import ExportDataSerializer

    qc_query = Task.objects.filter(project=project).filter(
        Q(quality_result__in=[8, 9]) | Q(quality_status__status='passed')
    )
    task_ids = list(qc_query.values_list('id', flat=True))
    if not task_ids:
        return []

    tasks = []
    for _task_ids in batch(task_ids, 1000):
        chunk_q = Task.objects.filter(project=project, id__in=_task_ids)
        tasks += ExportDataSerializer(
            _dataset_export_task_queryset_prefetch(request, chunk_q),
            many=True,
            expand=['drafts'],
            context={'interpolate_key_frames': interpolate_key_frames},
        ).data
    return tasks


def _normalize_export_mode(raw_mode):
    mode = str(raw_mode or 'ls').strip().lower()
    if mode in ('label_studio', 'ls', 'default', ''):
        return 'ls'
    if mode in ('dingo', 'eval', 'quality'):
        return 'dingo'
    if mode in ('model_app', 'oda', 'model_application', 'alpaca'):
        return 'model_app'
    raise ValidationError(f'Unsupported export mode: {raw_mode}')


def _resolve_export_to_local_path(dataset_id, export_type_lower, timestamp, *, mode='ls', extension='jsonl'):
    """Build a safe absolute path under DATASET_EXPORT_TO_LOCAL_ROOT."""
    from django.conf import settings

    root = os.path.abspath(getattr(settings, 'DATASET_EXPORT_TO_LOCAL_ROOT', '') or '')
    if not root:
        raise ValidationError('DATASET_EXPORT_TO_LOCAL_ROOT is not configured')

    dataset_dir = os.path.abspath(os.path.join(root, 'datasets', str(int(dataset_id))))
    if not dataset_dir.startswith(root + os.sep) and dataset_dir != root:
        raise ValidationError('Invalid export directory')

    os.makedirs(dataset_dir, exist_ok=True)
    ext = str(extension or 'jsonl').lstrip('.').lower()
    mode_norm = _normalize_export_mode(mode)
    if mode_norm == 'dingo':
        filename = f'export_dingo_{export_type_lower}_{timestamp}.{ext}'
        latest_name = f'latest_dingo_{export_type_lower}.{ext}'
        file_prefix = f'export_dingo_{export_type_lower}_'
    elif mode_norm == 'model_app':
        filename = f'export_model_app_{export_type_lower}_{timestamp}.{ext}'
        latest_name = f'latest_model_app_{export_type_lower}.{ext}'
        file_prefix = f'export_model_app_{export_type_lower}_'
    else:
        filename = f'export_{export_type_lower}_{timestamp}.{ext}'
        latest_name = f'latest_{export_type_lower}.{ext}'
        file_prefix = f'export_{export_type_lower}_'

    final_path = os.path.abspath(os.path.join(dataset_dir, filename))
    if not final_path.startswith(dataset_dir + os.sep):
        raise ValidationError('Invalid export path')
    latest_path = os.path.abspath(os.path.join(dataset_dir, latest_name))
    return dataset_dir, final_path, latest_path, file_prefix


class DatasetViewSet(viewsets.ModelViewSet):
    """ViewSet for Dataset CRUD operations"""

    queryset = Dataset.objects.all()
    permission_required = ViewClassPermission(
        GET=all_permissions.projects_view,
        POST=all_permissions.projects_create,
        PATCH=all_permissions.projects_change,
        PUT=all_permissions.projects_change,
        DELETE=all_permissions.projects_delete,
    )
    
    def get_serializer_class(self):
        if self.action == 'list':
            return DatasetListSerializer
        return DatasetSerializer
    
    def get_queryset(self):
        """Filter queryset based on search and filters"""
        user = self.request.user
        queryset = Dataset.objects.select_related(
            'data_source',
            'data_standard',
            'created_by',
            'source_project',
        ).filter(
            is_deleted=False,
        ).filter(
            Q(source_type=Dataset.SourceType.ANNOTATION_TASK, source_project__isnull=False)
            | Q(source_type=Dataset.SourceType.OFFLINE_DATASET)
            | Q(source_type=Dataset.SourceType.DATA_PLATFORM)
        )

        # Filter by user/organization: show datasets created by the user or accessible by the organization
        from users.role_utils import filter_created_by_queryset_for_project_admin, is_project_admin

        if is_project_admin(user):
            queryset = filter_created_by_queryset_for_project_admin(queryset, user)
        elif user.active_organization:
            from organizations.models import OrganizationMember
            org_member_ids = OrganizationMember.objects.filter(
                organization=user.active_organization,
                deleted_at__isnull=True
            ).values_list('user_id', flat=True)
            queryset = queryset.filter(created_by_id__in=org_member_ids)
        else:
            # If no active organization, only show datasets created by the current user
            queryset = queryset.filter(created_by=user)

        # Search by dataset name (兼容 search/name 两种参数)
        search = (self.request.query_params.get('name') or self.request.query_params.get('search') or '').strip()
        if search:
            queryset = queryset.filter(name__icontains=search)

        # Filter by business scenario
        business_scenario = (self.request.query_params.get('business_scenario') or '').strip()
        if business_scenario:
            scenario_ids = _resolve_scenario_ids_for_filter(business_scenario)
            queryset = _filter_queryset_by_scenario_ids(queryset, scenario_ids)

        # Filter by status
        status_filter = (self.request.query_params.get('status') or '').strip()
        if status_filter:
            queryset = queryset.filter(status=status_filter)

        # Filter by quality
        quality_filter = self.request.query_params.get('quality', '')
        if quality_filter:
            if quality_filter == "excellent":
                queryset = queryset.filter(quality_score__gte=90)
            elif quality_filter == "good":
                queryset = queryset.filter(quality_score__gte=80, quality_score__lt=90)
            elif quality_filter == "poor" or quality_filter == "needs_improvement":
                queryset = queryset.filter(quality_score__lt=80)
        
        # Filter by task
        task_id = self.request.query_params.get('task_id', '')
        if task_id:
            queryset = queryset.filter(dataset_tasks__task_id=task_id).distinct()
        
        return queryset.order_by('-created_at')

    def retrieve(self, request, *args, **kwargs):
        """Retrieve a dataset instance, return empty response if not found"""
        try:
            instance = self.get_object()
            serializer = self.get_serializer(instance)
            return Response(serializer.data)
        except Http404:
            # 数据集不存在时返回空响应
            return Response({}, status=status.HTTP_200_OK)
        except Exception:
            # 其他异常（如权限错误）也返回空响应
            return Response({}, status=status.HTTP_200_OK)

    @action(detail=True, methods=['get'], url_path='export-formats')
    def export_formats(self, request, pk=None):
        """返回关联标注任务支持的训练导出格式列表（与项目导出格式一致）。"""
        from data_export.models import DataExport

        dataset = self.get_object()
        if not dataset.source_project_id:
            return Response(
                {'detail': '数据集未关联标注任务，无法获取导出格式'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        project = dataset.source_project
        formats = DataExport.get_export_formats(project)
        return Response(formats)

    @action(detail=True, methods=['get'], url_path='export-training')
    def export_training(self, request, pk=None):
        """
        按训练常用格式导出：仅包含与 export-dataset 一致的「质检通过」子任务；
        多文件输出由 DataExport 自动打成 zip（与项目导出行为一致）。
        """
        from data_export.models import DataExport
        from data_export.serializers import ExportParamSerializer

        dataset = self.get_object()
        if not dataset.source_project_id:
            return Response(
                {'detail': '数据集未关联标注任务，无法导出'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        project = dataset.source_project

        query_serializer = ExportParamSerializer(data=request.GET)
        query_serializer.is_valid(raise_exception=True)
        export_type = query_serializer.validated_data.get('exportType') or query_serializer.validated_data.get(
            'export_type'
        )
        if not export_type:
            return Response({'detail': '缺少参数 exportType'}, status=status.HTTP_400_BAD_REQUEST)

        export_type_upper = str(export_type).upper()
        download_resources = query_serializer.validated_data['download_resources']
        interpolate_key_frames = query_serializer.validated_data['interpolate_key_frames']

        if export_type_upper.endswith('_WITH_IMAGES'):
            download_resources = True

        tasks = _load_quality_passed_export_tasks(
            request, project, interpolate_key_frames=interpolate_key_frames
        )
        if not tasks:
            return Response(
                {'detail': '没有可导出的质检通过样本，请确认任务中存在质检通过数据'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            export_file, content_type, filename = DataExport.generate_export_file(
                project,
                tasks,
                export_type,
                download_resources,
                request.GET,
                hostname=request.build_absolute_uri('/'),
            )
        except ValueError as e:
            raise ValidationError(str(e))

        fmt_slug = DataExport._normalize_export_format_for_filename(export_type)
        ts = datetime.now().strftime('%Y-%m-%d-%H-%M')
        base = _sanitize_dataset_export_basename(dataset.name)
        ext = DataExport.resolve_download_extension(export_type, content_type=content_type, generated_filename=filename)
        new_filename = f'{base}_{fmt_slug}_{ts}{ext}'

        r = FileResponse(export_file, as_attachment=True, content_type=content_type, filename=new_filename)
        r['filename'] = new_filename
        return r

    @action(detail=True, methods=['post'], url_path='export-to-local')
    def export_to_local(self, request, pk=None):
        """
        将质检通过样本导出到服务器本地目录（供 Dingo 等机器调用，非浏览器下载）。
        POST /api/datasets/{id}/export-to-local
        body 示例（质检）: {"exportType":"JSONL","mode":"dingo","overwrite":true}
        body 示例（模型应用评测）: {"exportType":"JSONL","mode":"model_app","overwrite":true}
        body 示例（兼容旧调用）: {"exportType":"JSONL"} 或不传 mode

        mode（可选，默认 ls——兼容未传 mode 的旧接口调用）：
        - ls / 缺省 / 空：Label Studio Task JSONL（原行为）
        - dingo：数据质量检查字段 id/content（JSONL 或 CSV；表格 CSV 按行展开）
        - model_app / oda：模型应用评测字段 instruction/output（answers 嵌套映射）
        """
        from data_export.dingo_export import (
            tasks_to_dingo_rows,
            tasks_to_model_app_rows,
            write_dingo_csv,
            write_dingo_jsonl,
            write_model_app_csv,
        )
        from data_export.jsonl_export import write_jsonl

        dataset = self.get_object()
        if not dataset.source_project_id:
            return Response(
                {'detail': '数据集未关联标注任务，无法导出'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        project = dataset.source_project

        # Backward compatible: omit mode / exportMode → ls (original Task JSONL).
        try:
            raw_mode = request.data.get('mode', None)
            if raw_mode is None:
                raw_mode = request.data.get('exportMode', None)
            if raw_mode is None or (isinstance(raw_mode, str) and not raw_mode.strip()):
                raw_mode = 'ls'
            mode = _normalize_export_mode(raw_mode)
        except ValidationError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        export_type = (
            request.data.get('exportType')
            or request.data.get('export_type')
            or 'JSONL'
        )
        export_type_upper = str(export_type).strip().upper()
        if mode == 'ls' and export_type_upper != 'JSONL':
            return Response(
                {'detail': f'mode=ls 仅支持 JSONL，收到: {export_type}'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if mode in ('dingo', 'model_app') and export_type_upper not in ('JSONL', 'CSV'):
            return Response(
                {'detail': f'mode={mode} 仅支持 JSONL/CSV，收到: {export_type}'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        overwrite = request.data.get('overwrite', True)
        if isinstance(overwrite, str):
            overwrite = overwrite.strip().lower() in ('1', 'true', 'yes', 'on')

        tasks = _load_quality_passed_export_tasks(request, project, interpolate_key_frames=False)
        if not tasks:
            return Response(
                {'detail': '没有可导出的质检通过样本，请确认任务中存在质检通过数据'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        extension = 'csv' if export_type_upper == 'CSV' else 'jsonl'
        timestamp = datetime.utcnow().strftime('%Y%m%dT%H%M%SZ')
        try:
            dataset_dir, final_path, latest_path, file_prefix = _resolve_export_to_local_path(
                dataset.id,
                export_type_upper.lower(),
                timestamp,
                mode=mode,
                extension=extension,
            )
        except ValidationError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        if overwrite:
            for name in os.listdir(dataset_dir):
                if not name.startswith(file_prefix):
                    continue
                old = os.path.join(dataset_dir, name)
                if os.path.isfile(old):
                    try:
                        os.remove(old)
                    except OSError:
                        logger.warning('Failed to remove old export file: %s', old)

        if mode == 'dingo':
            rows = tasks_to_dingo_rows(tasks)
            if not rows:
                return Response(
                    {
                        'detail': (
                            '无法从质检通过样本生成数据质量检查数据（需非空 content）：'
                            '请确认任务含文本字段/textarea 标注，'
                            '或 data 指向可解析的表格 CSV（将按行展开）'
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if export_type_upper == 'CSV':
                line_count = write_dingo_csv(rows, final_path)
                fmt = 'csv'
            else:
                line_count = write_dingo_jsonl(rows, final_path)
                fmt = 'jsonl'
        elif mode == 'model_app':
            rows = tasks_to_model_app_rows(tasks)
            if not rows:
                return Response(
                    {
                        'detail': (
                            '无法从质检通过样本生成模型应用评测数据（需指令与回答）：'
                            '请确认样本含 question/instruction 与 answer/answers/output，'
                            '或表格 CSV 含可映射的问答列'
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if export_type_upper == 'CSV':
                line_count = write_model_app_csv(rows, final_path)
                fmt = 'csv'
            else:
                line_count = write_dingo_jsonl(rows, final_path)
                fmt = 'jsonl'
        else:
            line_count = write_jsonl(tasks, final_path)
            fmt = 'jsonl'

        try:
            if os.path.islink(latest_path) or os.path.exists(latest_path):
                os.remove(latest_path)
            shutil.copy2(final_path, latest_path)
        except OSError as exc:
            logger.warning('Failed to update latest pointer %s: %s', latest_path, exc)

        size_bytes = os.path.getsize(final_path) if os.path.isfile(final_path) else 0
        exported_at = datetime.utcnow().strftime('%Y-%m-%dT%H:%M:%SZ')
        return Response(
            {
                'dataset_id': dataset.id,
                'export_type': export_type_upper,
                'mode': mode,
                'path': final_path,
                'latest_path': latest_path,
                'format': fmt,
                'size_bytes': size_bytes,
                'line_count': line_count,
                'exported_at': exported_at,
            },
            status=status.HTTP_200_OK,
        )

    @action(
        detail=False,
        methods=['get'],
        url_path='export-dataset',
        authentication_classes=[],
        permission_classes=[],
    )
    def export_dataset(self, request):
        """
        导出数据集样本与标注信息（分页）
        GET /api/datasets/export-dataset?datasetId=1&secretKey=xxx&page=1&size=100&dataOnly=false
        """
        from tasks.models import Task, Annotation

        dataset_id = request.query_params.get('datasetId')
        if not dataset_id:
            return Response({'error': 'datasetId is required'}, status=status.HTTP_400_BAD_REQUEST)
        secret_key = (request.query_params.get('secretKey') or '').strip()
        if not secret_key:
            return Response({'error': 'secretKey is required'}, status=status.HTTP_400_BAD_REQUEST)

        page = _parse_positive_int(request.query_params.get('page'), default=1)
        size = _parse_positive_int(request.query_params.get('size'), default=100, max_value=1000)
        data_only = _parse_bool(request.query_params.get('dataOnly'), default=False)

        dataset = (
            Dataset.objects.select_related('source_project')
            .filter(id=dataset_id, is_deleted=False)
            .first()
        )
        if not dataset:
            return Response({'error': 'dataset not found'}, status=status.HTTP_404_NOT_FOUND)
        if not dataset.source_project_id:
            return Response({'error': 'dataset has no source_project'}, status=status.HTTP_400_BAD_REQUEST)
        if secret_key != (dataset.export_secret_key or ''):
            return Response({'error': 'invalid secretKey'}, status=status.HTTP_403_FORBIDDEN)

        # 仅导出质检通过样本：quality_result in (8, 9) 或 quality_status.status=passed
        task_queryset = (
            Task.objects.filter(project_id=dataset.source_project_id)
            .filter(Q(quality_result__in=[8, 9]) | Q(quality_status__status='passed'))
            .order_by('id')
        )
        total = task_queryset.count()
        if total <= 0:
            if data_only:
                return Response([], status=status.HTTP_200_OK)
            return Response(
                {
                    'dataset_id': dataset.id,
                    'dataset_name': dataset.name,
                    'dataset_total_count': dataset.data_count or 0,
                    'dataset_quality_score': dataset.quality_score,
                    'dataset_accuracy_score': dataset.accuracy_score,
                    'source_project_id': dataset.source_project_id,
                    'page': page,
                    'size': size,
                    'total': 0,
                    'total_pages': 0,
                    'results': [],
                },
                status=status.HTTP_200_OK,
            )

        total_pages = (total + size - 1) // size
        start = (page - 1) * size
        end = start + size
        if start >= total:
            if data_only:
                return Response([], status=status.HTTP_200_OK)
            return Response(
                {
                    'dataset_id': dataset.id,
                    'dataset_name': dataset.name,
                    'dataset_total_count': dataset.data_count or total,
                    'dataset_quality_score': dataset.quality_score,
                    'dataset_accuracy_score': dataset.accuracy_score,
                    'source_project_id': dataset.source_project_id,
                    'page': page,
                    'size': size,
                    'total': total,
                    'total_pages': total_pages,
                    'results': [],
                },
                status=status.HTTP_200_OK,
            )
        tasks = list(
            task_queryset.only('id', 'inner_id', 'task_status', 'data', 'created_at', 'updated_at')[start:end]
        )

        task_ids = [item.id for item in tasks]
        annotation_queryset = (
            Annotation.objects.filter(task_id__in=task_ids, was_cancelled=False, is_deleted=False)
            .select_related('completed_by')
            .order_by('-created_at')
        )
        annotation_map = defaultdict(list)
        for ann in annotation_queryset:
            annotation_map[ann.task_id].append(
                {
                    'id': ann.id,
                    'result': ann.result or [],
                    'completed_by': getattr(ann.completed_by, 'username', None) or getattr(ann.completed_by, 'email', None),
                    'created_at': ann.created_at,
                    'updated_at': ann.updated_at,
                    'lead_time': ann.lead_time,
                }
            )

        rows = []
        for task in tasks:
            normalized_data = _normalize_export_task_data(task.data or {})
            annotations = annotation_map.get(task.id, [])
            latest_annotation = annotations[0] if annotations else None
            rows.append(
                {
                    'task_id': task.id,
                    'file_url': _pick_primary_file_url(normalized_data),
                    'data_connection': normalized_data,
                    'annotation_count': len(annotations),
                    'annotation_result': (latest_annotation or {}).get('result') or [],
                }
            )

        if data_only:
            serialized_rows = [_serialize_data_only_row_values(row) for row in rows]
            return Response(serialized_rows, status=status.HTTP_200_OK)

        return Response(
            {
                'dataset_id': dataset.id,
                'dataset_name': dataset.name,
                'dataset_total_count': dataset.data_count or total,
                'dataset_quality_score': dataset.quality_score,
                'dataset_accuracy_score': dataset.accuracy_score,
                'source_project_id': dataset.source_project_id,
                'page': page,
                'size': size,
                'total': total,
                'total_pages': total_pages,
                'results': rows,
            },
            status=status.HTTP_200_OK,
        )
    
    def create(self, request, *args, **kwargs):
        """Create a new dataset"""
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        instance = serializer.save()
        return Response(DatasetSerializer(instance).data, status=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        """Update a dataset"""
        instance = self.get_object()
        if instance.status != Dataset.GenerateStatus.DRAFT:
            return Response({'error': '仅草稿状态数据集支持修改配置'}, status=status.HTTP_400_BAD_REQUEST)
        serializer = self.get_serializer(instance, data=request.data, partial=False)
        serializer.is_valid(raise_exception=True)
        instance = serializer.save()
        return Response(DatasetSerializer(instance).data)

    def partial_update(self, request, *args, **kwargs):
        """Partially update a dataset"""
        instance = self.get_object()
        if instance.status != Dataset.GenerateStatus.DRAFT:
            return Response({'error': '仅草稿状态数据集支持修改配置'}, status=status.HTTP_400_BAD_REQUEST)
        serializer = self.get_serializer(instance, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        instance = serializer.save()
        return Response(DatasetSerializer(instance).data)

    def destroy(self, request, *args, **kwargs):
        """Soft delete a dataset"""
        instance = self.get_object()
        if instance.source_type == Dataset.SourceType.OFFLINE_DATASET:
            _cleanup_offline_dataset_related_project(instance)
        instance.soft_delete(request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=False, methods=['get'])
    def importable_tasks(self, request):
        """
        获取可导入的已完成标注任务列表
        - 仅返回已完成任务
        - 支持任务名、业务场景筛选
        """
        from projects.models import Project
        from projects.choices import ProjectStatusChoices
        from data_sources.models import DataSource

        user = request.user
        queryset = Project.objects.all()
        trace_id = request.META.get('HTTP_X_REQUEST_ID') or request.META.get('HTTP_X_TRACE_ID') or '-'

        def _safe_count(qs):
            try:
                return qs.count()
            except Exception:
                return -1

        logger.info(
            '[datasets.importable_tasks] start user_id=%s org_id=%s trace_id=%s raw_params=%s',
            getattr(user, 'id', None),
            getattr(getattr(user, 'active_organization', None), 'id', None),
            trace_id,
            dict(request.query_params),
        )
        logger.info('[datasets.importable_tasks] step=initial count=%s', _safe_count(queryset))

        if user.active_organization:
            queryset = queryset.filter(organization=user.active_organization)
            logger.info(
                '[datasets.importable_tasks] step=org_filter organization_id=%s count=%s',
                getattr(user.active_organization, 'id', None),
                _safe_count(queryset),
            )
        else:
            logger.info('[datasets.importable_tasks] step=org_filter skipped reason=no_active_organization count=%s', _safe_count(queryset))

        # 仅已完成任务
        queryset = queryset.filter(project_status__in=[ProjectStatusChoices.COMPLETED, 'COMPLETED', '已完成'])
        logger.info('[datasets.importable_tasks] step=status_filter statuses=%s count=%s', ['已完成', 'COMPLETED'], _safe_count(queryset))

        # 过滤离线导入生成的载体任务（不可见、不可选择）
        # 联合判定：dataset_source=offline_dataset 且 hidden_from_tasks_center=true 同时成立才过滤，
        # 避免将普通“客户端上传”等任务误判为离线导入载体任务。
        hidden_offline_q = (
            (
                Q(task_config__dataset_source__iexact='offline_dataset')
                & Q(task_config__hidden_from_tasks_center=True)
            )
            | (
                Q(task_config_draft__dataset_source__iexact='offline_dataset')
                & Q(task_config_draft__hidden_from_tasks_center=True)
            )
        )
        hidden_offline_candidates = queryset.filter(hidden_offline_q)
        hidden_offline_ids = list(hidden_offline_candidates.values_list('id', flat=True))
        hidden_offline_sample = list(
            hidden_offline_candidates.values(
                'id',
                'title',
                'task_config',
                'task_config_draft',
            )[:5]
        )
        # IMPORTANT:
        # Do not use queryset.exclude(hidden_offline_q) directly here.
        # For JSON lookups, missing keys may produce SQL NULL, and NOT(NULL) is still NULL,
        # which can accidentally drop non-matching rows.
        queryset = queryset.exclude(id__in=hidden_offline_ids)
        logger.info(
            '[datasets.importable_tasks] step=exclude_hidden_offline carrier_count=%s carrier_ids=%s remaining=%s carrier_sample=%s',
            len(hidden_offline_ids),
            hidden_offline_ids,
            _safe_count(queryset),
            hidden_offline_sample,
        )

        # 排除已导入到未删除数据集的任务（同一任务仅允许导入一次）
        imported_datasets = Dataset.objects.filter(
            is_deleted=False,
            source_type=Dataset.SourceType.ANNOTATION_TASK,
            source_project__isnull=False,
        )
        include_project_id = (request.query_params.get('include_project_id') or '').strip()
        if include_project_id:
            imported_datasets = imported_datasets.exclude(source_project_id=include_project_id)
        imported_project_ids = imported_datasets.values_list('source_project_id', flat=True)
        queryset = queryset.exclude(id__in=imported_project_ids)
        logger.info(
            '[datasets.importable_tasks] step=exclude_imported include_project_id=%s imported_count=%s remaining=%s',
            include_project_id or '-',
            _safe_count(imported_datasets),
            _safe_count(queryset),
        )

        search = (request.query_params.get('search') or '').strip()
        if search:
            queryset = queryset.filter(title__icontains=search)
            logger.info('[datasets.importable_tasks] step=search_filter search=%s count=%s', search, _safe_count(queryset))
        else:
            logger.info('[datasets.importable_tasks] step=search_filter skipped')

        raw_business_scenario = (request.query_params.get('business_scenario') or '').strip()
        # "全部场景" 语义等同于不筛选场景，必须包含未配置场景的任务。
        business_scenario = '' if raw_business_scenario.lower() in {'all'} or raw_business_scenario in {'全部场景'} else raw_business_scenario
        scenario_ids_for_filter = _resolve_scenario_ids_for_filter(business_scenario) if business_scenario else []
        logger.info(
            '[datasets.importable_tasks] step=scenario_param raw=%s normalized=%s resolved_ids_count=%s',
            raw_business_scenario or '-',
            business_scenario or '-',
            len(scenario_ids_for_filter),
        )

        results = []
        skipped_by_scenario = 0
        sample_skips = []
        for project in queryset.order_by('-updated_at')[:200]:
            config = project.task_config or project.task_config_draft or {}
            data_source_id = config.get('data_source_id') or config.get('dataset_id')
            data_source = DataSource.objects.filter(id=data_source_id).first() if data_source_id else None
            scenario_ids = (data_source.business_scenario_ids if data_source else []) or []
            if scenario_ids_for_filter:
                scenario_ids_set = {str(x) for x in scenario_ids}
                if not scenario_ids_set.intersection({str(x) for x in scenario_ids_for_filter}):
                    skipped_by_scenario += 1
                    if len(sample_skips) < 10:
                        sample_skips.append(
                            {
                                'project_id': project.id,
                                'project_title': project.title,
                                'data_source_id': data_source_id,
                                'scenario_ids': scenario_ids,
                            }
                        )
                    continue

            task_count = getattr(project, 'task_number', None)
            if task_count is None:
                from tasks.models import Task
                task_count = Task.objects.filter(project=project).count()

            quality_score = _calc_quality_score(project)
            accuracy_score = _calc_accuracy_score(project)

            results.append({
                'id': project.id,
                'title': project.title,
                'project_status': project.project_status,
                'data_count': task_count or 0,
                'quality_score': quality_score,
                'accuracy_score': accuracy_score,
                'data_source_id': data_source.id if data_source else None,
                'data_source_name': data_source.name if data_source else None,
                'business_scenario_ids': scenario_ids,
                'protocol_type': _protocol_label_by_storage(getattr(data_source, 'storage_type', None)) if data_source else None,
                'data_type': _category_label(getattr(data_source, 'category', None)) if data_source else None,
                'created_at': project.created_at,
                'updated_at': project.updated_at,
            })

        logger.info(
            '[datasets.importable_tasks] done total=%s returned=%s skipped_by_scenario=%s sample_skips=%s trace_id=%s',
            _safe_count(queryset),
            len(results),
            skipped_by_scenario,
            sample_skips,
            trace_id,
        )
        if len(results) == 0:
            logger.warning(
                '[datasets.importable_tasks] empty_result search=%s raw_business_scenario=%s normalized_business_scenario=%s '
                'resolved_scenario_ids=%s include_project_id=%s trace_id=%s',
                search or '-',
                raw_business_scenario or '-',
                business_scenario or '-',
                scenario_ids_for_filter,
                include_project_id or '-',
                trace_id,
            )

        return Response({'count': len(results), 'results': results}, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post'])
    def import_from_task(self, request):
        """
        从标注任务导入生成数据集
        - save_as_draft=True: 保存草稿
        - save_as_draft=False: 立即生成
        """
        from projects.models import Project
        from projects.choices import ProjectStatusChoices
        from data_sources.models import DataSource
        from tasks.models import Task

        source_type = request.data.get('source_type') or Dataset.SourceType.ANNOTATION_TASK
        if source_type != Dataset.SourceType.ANNOTATION_TASK:
            return Response({'error': '当前仅支持从标注任务导入'}, status=status.HTTP_400_BAD_REQUEST)

        source_project_id = request.data.get('source_project_id')
        if not source_project_id:
            return Response({'error': 'source_project_id is required'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            project = Project.objects.get(id=source_project_id)
        except Project.DoesNotExist:
            return Response({'error': 'source project not found'}, status=status.HTTP_404_NOT_FOUND)

        if project.project_status not in [ProjectStatusChoices.COMPLETED, 'COMPLETED', '已完成']:
            return Response({'error': '仅支持导入已完成任务'}, status=status.HTTP_400_BAD_REQUEST)

        # 防止重复导入同一标注任务（以未删除数据集为准）
        if Dataset.objects.filter(
            is_deleted=False,
            source_type=Dataset.SourceType.ANNOTATION_TASK,
            source_project_id=project.id,
        ).exists():
            return Response({'error': '该标注任务已导入到数据集，请勿重复导入'}, status=status.HTTP_400_BAD_REQUEST)

        config = project.task_config or project.task_config_draft or {}
        data_source_id = config.get('data_source_id') or config.get('dataset_id')
        data_source = DataSource.objects.filter(id=data_source_id).first() if data_source_id else None

        quality_score = _calc_quality_score(project)
        accuracy_score = _calc_accuracy_score(project)

        save_as_draft = bool(request.data.get('save_as_draft', False))
        try:
            dataset_name = _get_required_dataset_name(request.data)
        except ValidationError:
            return Response({'error': 'name is required'}, status=status.HTTP_400_BAD_REQUEST)

        data_count = getattr(project, 'task_number', None)
        if data_count is None:
            data_count = Task.objects.filter(project=project).count()

        dataset = Dataset.objects.create(
            name=dataset_name,
            source_type=Dataset.SourceType.ANNOTATION_TASK,
            protocol_type=_protocol_label_by_storage(getattr(data_source, 'storage_type', None)) if data_source else 'label_studio',
            status=Dataset.GenerateStatus.DRAFT if save_as_draft else Dataset.GenerateStatus.PUBLISHED,
            source_project=project,
            data_source=data_source,
            business_scenario_ids=(data_source.business_scenario_ids if data_source else []) or [],
            quality_score=int(round(quality_score)) if quality_score is not None else 0,
            accuracy_score=accuracy_score,
            data_count=data_count or 0,
            created_by=request.user,
        )

        DatasetTask.objects.update_or_create(
            dataset=dataset,
            task_id=project.id,
            defaults={'task_name': project.title},
        )

        return Response(DatasetSerializer(dataset).data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['post'])
    def configure_from_task(self, request):
        """
        复用“导入生成数据集”页面修改草稿数据集配置，并支持发布
        """
        from projects.models import Project
        from projects.choices import ProjectStatusChoices
        from data_sources.models import DataSource
        from tasks.models import Task

        dataset_id = request.data.get('dataset_id')
        if not dataset_id:
            return Response({'error': 'dataset_id is required'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            dataset = Dataset.objects.get(id=dataset_id, is_deleted=False)
        except Dataset.DoesNotExist:
            return Response({'error': 'dataset not found'}, status=status.HTTP_404_NOT_FOUND)

        if dataset.status != Dataset.GenerateStatus.DRAFT:
            return Response({'error': '仅草稿状态数据集支持修改配置'}, status=status.HTTP_400_BAD_REQUEST)

        source_type = request.data.get('source_type') or Dataset.SourceType.ANNOTATION_TASK
        if source_type != Dataset.SourceType.ANNOTATION_TASK:
            return Response({'error': '当前仅支持从标注任务导入'}, status=status.HTTP_400_BAD_REQUEST)

        source_project_id = request.data.get('source_project_id')
        if not source_project_id:
            return Response({'error': 'source_project_id is required'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            project = Project.objects.get(id=source_project_id)
        except Project.DoesNotExist:
            return Response({'error': 'source project not found'}, status=status.HTTP_404_NOT_FOUND)

        if project.project_status not in [ProjectStatusChoices.COMPLETED, 'COMPLETED', '已完成']:
            return Response({'error': '仅支持选择已完成任务'}, status=status.HTTP_400_BAD_REQUEST)

        # 防止同一标注任务被多个未删除数据集复用（当前数据集自身除外）
        if Dataset.objects.filter(
            is_deleted=False,
            source_type=Dataset.SourceType.ANNOTATION_TASK,
            source_project_id=project.id,
        ).exclude(id=dataset.id).exists():
            return Response({'error': '该标注任务已导入到其他数据集，请勿重复选择'}, status=status.HTTP_400_BAD_REQUEST)

        config = project.task_config or project.task_config_draft or {}
        data_source_id = config.get('data_source_id') or config.get('dataset_id')
        data_source = DataSource.objects.filter(id=data_source_id).first() if data_source_id else None

        quality_score = _calc_quality_score(project)
        accuracy_score = _calc_accuracy_score(project)

        save_as_draft = bool(request.data.get('save_as_draft', True))
        try:
            dataset_name = _get_required_dataset_name(request.data)
        except ValidationError:
            return Response({'error': 'name is required'}, status=status.HTTP_400_BAD_REQUEST)

        data_count = getattr(project, 'task_number', None)
        if data_count is None:
            data_count = Task.objects.filter(project=project).count()

        dataset.name = dataset_name
        dataset.source_type = Dataset.SourceType.ANNOTATION_TASK
        dataset.protocol_type = (
            _protocol_label_by_storage(getattr(data_source, 'storage_type', None)) if data_source else 'label_studio'
        )
        dataset.status = Dataset.GenerateStatus.DRAFT if save_as_draft else Dataset.GenerateStatus.PUBLISHED
        dataset.source_project = project
        dataset.data_source = data_source
        dataset.business_scenario_ids = (data_source.business_scenario_ids if data_source else []) or []
        dataset.quality_score = int(round(quality_score)) if quality_score is not None else 0
        dataset.accuracy_score = accuracy_score
        dataset.data_count = data_count or 0
        dataset.save()

        DatasetTask.objects.filter(dataset=dataset).exclude(task_id=project.id).delete()
        DatasetTask.objects.update_or_create(
            dataset=dataset,
            task_id=project.id,
            defaults={'task_name': project.title},
        )

        return Response(DatasetSerializer(dataset).data, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post'])
    def preview_from_data_platform(self, request):
        config = {
            'api_url': request.data.get('api_url'),
            'start_time': request.data.get('start_time'),
            'last_time': request.data.get('last_time'),
            'size': request.data.get('size'),
        }
        try:
            result = preview_governance_files(config, limit=10)
            files = result.get('files', [])
            preview_rows = [
                {
                    'image_url': item.get('relative_path'),
                    'risk_desc': item.get('risk_desc') or '',
                    'name': item.get('name') or '',
                }
                for item in files
            ]
            return Response(
                {
                    'success': True,
                    'results': preview_rows,
                    'total': result.get('total', len(preview_rows)),
                    'normalized_config': result.get('config', {}),
                },
                status=status.HTTP_200_OK,
            )
        except Exception as e:
            return Response({'error': f'预览失败: {str(e)}'}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=False, methods=['post'])
    def import_from_data_platform(self, request):
        from data_sources.models import DataSource

        source_type = request.data.get('source_type') or Dataset.SourceType.DATA_PLATFORM
        if source_type != Dataset.SourceType.DATA_PLATFORM:
            return Response({'error': 'source_type 必须为 data_platform'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            dataset_name = _get_required_dataset_name(request.data)
        except ValidationError:
            return Response({'error': 'name is required'}, status=status.HTTP_400_BAD_REQUEST)

        save_as_draft = _parse_bool(request.data.get('save_as_draft'), False)
        config = normalize_governance_config(
            {
                'api_url': request.data.get('api_url'),
                'start_time': request.data.get('start_time'),
                'last_time': request.data.get('last_time'),
                'size': request.data.get('size'),
            }
        )

        data_source = DataSource.objects.create(
            name=f'{dataset_name}-数据治理平台配置',
            code='',
            description='数据集导入-数据治理平台参数',
            category='image',
            group=DataSource.DataGroup.GENERAL,
            business_scenario_ids=[],
            storage_type=DataSource.StorageType.GOVERNANCE_PLATFORM,
            connection_config=config,
            created_by=request.user,
        )

        dataset = Dataset.objects.create(
            name=dataset_name,
            source_type=Dataset.SourceType.DATA_PLATFORM,
            protocol_type='HTTP',
            status=Dataset.GenerateStatus.DRAFT if save_as_draft else Dataset.GenerateStatus.IMPORTING,
            data_source=data_source,
            business_scenario_ids=[],
            quality_score=0,
            accuracy_score=0,
            data_count=0,
            created_by=request.user,
        )

        if not save_as_draft:
            start_job_async_or_sync(
                async_import_data_platform_dataset,
                dataset.id,
                request.user.id,
                on_failure=set_offline_import_failure,
            )

        return Response(DatasetSerializer(dataset).data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['post'])
    def configure_from_data_platform(self, request):
        from data_sources.models import DataSource

        dataset_id = request.data.get('dataset_id')
        if not dataset_id:
            return Response({'error': 'dataset_id is required'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            dataset = Dataset.objects.get(id=dataset_id, is_deleted=False)
        except Dataset.DoesNotExist:
            return Response({'error': 'dataset not found'}, status=status.HTTP_404_NOT_FOUND)

        if dataset.status not in [Dataset.GenerateStatus.DRAFT, Dataset.GenerateStatus.EXCEPTION]:
            return Response({'error': '仅草稿或异常状态支持重新配置'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            dataset.name = _get_required_dataset_name(request.data)
        except ValidationError:
            return Response({'error': 'name is required'}, status=status.HTTP_400_BAD_REQUEST)

        save_as_draft = _parse_bool(request.data.get('save_as_draft'), True)
        config = normalize_governance_config(
            {
                'api_url': request.data.get('api_url'),
                'start_time': request.data.get('start_time'),
                'last_time': request.data.get('last_time'),
                'size': request.data.get('size'),
            }
        )

        data_source = dataset.data_source
        if not data_source:
            data_source = DataSource.objects.create(
                name=f'{dataset.name}-数据治理平台配置',
                code='',
                description='数据集导入-数据治理平台参数',
                category='image',
                group=DataSource.DataGroup.GENERAL,
                business_scenario_ids=[],
                storage_type=DataSource.StorageType.GOVERNANCE_PLATFORM,
                connection_config=config,
                created_by=request.user,
            )
        else:
            data_source.storage_type = DataSource.StorageType.GOVERNANCE_PLATFORM
            data_source.connection_config = config
            data_source.save(update_fields=['storage_type', 'connection_config', 'updated_at'])

        dataset.source_type = Dataset.SourceType.DATA_PLATFORM
        dataset.protocol_type = 'HTTP'
        dataset.data_source = data_source
        dataset.status = Dataset.GenerateStatus.DRAFT if save_as_draft else Dataset.GenerateStatus.IMPORTING
        dataset.import_error = ''
        dataset.save()

        if not save_as_draft:
            start_job_async_or_sync(
                async_import_data_platform_dataset,
                dataset.id,
                request.user.id,
                on_failure=set_offline_import_failure,
            )

        return Response(DatasetSerializer(dataset).data, status=status.HTTP_200_OK)

    @action(detail=False, methods=['delete'])
    def batch_delete(self, request):
        """Batch soft delete datasets"""
        ids = request.data.get('ids', [])
        if not ids:
            return Response({'error': 'No IDs provided'}, status=status.HTTP_400_BAD_REQUEST)

        queryset = Dataset.objects.filter(id__in=ids, is_deleted=False)
        deleted_count = 0
        for dataset in queryset:
            if dataset.source_type == Dataset.SourceType.OFFLINE_DATASET:
                _cleanup_offline_dataset_related_project(dataset)
            dataset.soft_delete(request.user)
            deleted_count += 1

        return Response({
            'message': f'Successfully deleted {deleted_count} datasets (soft delete)',
            'deleted_count': deleted_count,
        }, status=status.HTTP_200_OK)

    @action(detail=False, methods=['get'])
    def offline_import_formats(self, request):
        return Response(_get_offline_import_formats(), status=status.HTTP_200_OK)

    @action(detail=False, methods=['post'], parser_classes=[MultiPartParser, FormParser, JSONParser])
    def import_from_offline(self, request):
        source_type = request.data.get('source_type') or Dataset.SourceType.OFFLINE_DATASET
        if source_type != Dataset.SourceType.OFFLINE_DATASET:
            return Response({'error': 'source_type 必须为 offline_dataset'}, status=status.HTTP_400_BAD_REQUEST)

        offline_format = (request.data.get('offline_format') or '').strip().upper()
        if not offline_format:
            return Response({'error': 'offline_format is required'}, status=status.HTTP_400_BAD_REQUEST)

        available_names = {item['name'].upper() for item in _get_offline_import_formats()}
        if offline_format not in available_names:
            return Response({'error': f'不支持的离线导入格式: {offline_format}'}, status=status.HTTP_400_BAD_REQUEST)

        offline_zip = request.FILES.get('offline_zip')
        save_as_draft = _parse_bool(request.data.get('save_as_draft'), False)
        if not save_as_draft and not offline_zip:
            return Response({'error': '立即发布时必须上传 offline_zip'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            dataset_name = _get_required_dataset_name(request.data)
        except ValidationError:
            return Response({'error': 'name is required'}, status=status.HTTP_400_BAD_REQUEST)

        dataset = Dataset.objects.create(
            name=dataset_name,
            source_type=Dataset.SourceType.OFFLINE_DATASET,
            protocol_type='label_studio',
            status=Dataset.GenerateStatus.DRAFT if save_as_draft else Dataset.GenerateStatus.IMPORTING,
            offline_format=offline_format,
            offline_zip=offline_zip,
            created_by=request.user,
            quality_score=0,
            data_count=0,
        )

        if not save_as_draft:
            start_job_async_or_sync(
                async_import_offline_dataset,
                dataset.id,
                request.user.id,
                on_failure=set_offline_import_failure,
            )

        return Response(DatasetSerializer(dataset).data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['post'], parser_classes=[MultiPartParser, FormParser, JSONParser])
    def configure_from_offline(self, request):
        dataset_id = request.data.get('dataset_id')
        if not dataset_id:
            return Response({'error': 'dataset_id is required'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            dataset = Dataset.objects.get(id=dataset_id, is_deleted=False)
        except Dataset.DoesNotExist:
            return Response({'error': 'dataset not found'}, status=status.HTTP_404_NOT_FOUND)

        if dataset.source_type != Dataset.SourceType.OFFLINE_DATASET:
            return Response({'error': '当前数据集不是离线导入类型'}, status=status.HTTP_400_BAD_REQUEST)

        if dataset.status not in [Dataset.GenerateStatus.DRAFT, Dataset.GenerateStatus.EXCEPTION]:
            return Response({'error': '仅草稿或异常状态支持重新配置'}, status=status.HTTP_400_BAD_REQUEST)

        offline_format = (request.data.get('offline_format') or dataset.offline_format or '').strip().upper()
        if not offline_format:
            return Response({'error': 'offline_format is required'}, status=status.HTTP_400_BAD_REQUEST)

        available_names = {item['name'].upper() for item in _get_offline_import_formats()}
        if offline_format not in available_names:
            return Response({'error': f'不支持的离线导入格式: {offline_format}'}, status=status.HTTP_400_BAD_REQUEST)

        save_as_draft = _parse_bool(request.data.get('save_as_draft'), True)
        offline_zip = request.FILES.get('offline_zip')
        if offline_zip:
            dataset.offline_zip = offline_zip

        try:
            dataset.name = _get_required_dataset_name(request.data)
        except ValidationError:
            return Response({'error': 'name is required'}, status=status.HTTP_400_BAD_REQUEST)

        dataset.offline_format = offline_format
        dataset.import_error = ''
        dataset.status = Dataset.GenerateStatus.DRAFT if save_as_draft else Dataset.GenerateStatus.IMPORTING

        if not save_as_draft and not dataset.offline_zip:
            return Response({'error': '立即发布时必须上传 offline_zip'}, status=status.HTTP_400_BAD_REQUEST)

        dataset.save()

        if not save_as_draft:
            start_job_async_or_sync(
                async_import_offline_dataset,
                dataset.id,
                request.user.id,
                on_failure=set_offline_import_failure,
            )

        return Response(DatasetSerializer(dataset).data, status=status.HTTP_200_OK)
