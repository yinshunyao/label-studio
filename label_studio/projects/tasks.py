"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.

异步任务：从数据集迁移文件到项目的标注文件列表
"""
import logging
import os
import re
import json
import zipfile
import tempfile
import uuid
from pathlib import Path
from typing import List, Dict, Any, Optional
import xml.etree.ElementTree as ET

from PIL import Image
from django.db import transaction
from django.conf import settings
from projects.models import Project
from datasets.models import Dataset
from tasks.models import Task
from fsm.state_manager import StateManager
from fsm.state_choices import ProjectStateChoices
from fsm.state_models import ProjectState
from core.current_request import CurrentContext
from pre_annotate.config_utils import normalize_bool
from users.models import User
from data_sources.utils import parse_structured_task_data, get_category_file_extensions
from data_sources.local_storage_access import read_file, resolve_local_storage_path

logger = logging.getLogger(__name__)


def _normalize_relative_storage_path(relative_path: str) -> str:
    normalized = str(relative_path or '').strip().replace('\\', '/')
    if not normalized:
        return ''
    return '/'.join(segment for segment in normalized.split('/') if segment)

IMAGE_EXTENSIONS = {ext.lstrip('.').lower() for ext in get_category_file_extensions('image')}
AUDIO_EXTENSIONS = {ext.lstrip('.').lower() for ext in get_category_file_extensions('audio')}
VIDEO_EXTENSIONS = {ext.lstrip('.').lower() for ext in get_category_file_extensions('video')}
TIME_SERIES_FILE_EXTENSIONS = {'csv', 'tsv', 'json', 'jsonl'}
TEXT_INFO_CODE_LANGUAGE_BY_EXT = {
    'py': 'python',
    'js': 'javascript',
    'jsx': 'javascript',
    'ts': 'typescript',
    'tsx': 'typescript',
    'java': 'java',
    'go': 'go',
    'rs': 'rust',
    'cpp': 'cpp',
    'c': 'c',
    'h': 'c',
    'hpp': 'cpp',
    'css': 'css',
    'scss': 'scss',
    'less': 'less',
    'xml': 'xml',
    'yaml': 'yaml',
    'yml': 'yaml',
    'sql': 'sql',
    'sh': 'bash',
}


def _extract_rectangle_labels_binding(label_config: str) -> tuple[str | None, str | None, set[str]]:
    """Extract RectangleLabels binding (from_name, to_name) and allowed label values from Project.label_config."""
    if not isinstance(label_config, str) or not label_config.strip():
        return None, None, set()
    try:
        root = ET.fromstring(label_config)
    except Exception:
        return None, None, set()

    rect = None
    for elem in root.iter():
        if str(elem.tag).lower().endswith('rectanglelabels'):
            rect = elem
            break
    if rect is None:
        return None, None, set()

    from_name = rect.attrib.get('name')
    to_name = rect.attrib.get('toName') or rect.attrib.get('toname')
    allowed = set()
    for child in list(rect):
        if str(child.tag).lower().endswith('label'):
            val = (child.attrib.get('value') or '').strip()
            if val:
                allowed.add(val)
    return from_name, to_name, allowed


def _build_rect_region(from_name: str, to_name: str, x: float, y: float, w: float, h: float, image_w: int, image_h: int, label: str):
    if image_w <= 0 or image_h <= 0:
        return None
    x_pct = max(0.0, min(100.0, float(x) / float(image_w) * 100.0))
    y_pct = max(0.0, min(100.0, float(y) / float(image_h) * 100.0))
    w_pct = max(0.0, min(100.0, float(w) / float(image_w) * 100.0))
    h_pct = max(0.0, min(100.0, float(h) / float(image_h) * 100.0))
    return {
        'id': uuid.uuid4().hex[:8],
        'from_name': from_name,
        'to_name': to_name,
        'type': 'rectanglelabels',
        'original_width': int(image_w),
        'original_height': int(image_h),
        'value': {
            'x': x_pct,
            'y': y_pct,
            'width': w_pct,
            'height': h_pct,
            'rotation': 0,
            'rectanglelabels': [str(label)],
            'class_name': str(label),
        },
    }


def _project_task_index_by_basename(project: Project) -> dict[str, Task]:
    """Index project tasks by basename(data_file/image/video/audio)."""
    index: dict[str, Task] = {}
    for task in Task.objects.filter(project=project).only('id', 'data').iterator():
        data = task.data or {}
        candidate = data.get('data_file') or data.get('image') or data.get('video') or data.get('audio')
        if not isinstance(candidate, str) or not candidate:
            continue
        base = os.path.basename(candidate.split('?', 1)[0])
        if base:
            index.setdefault(base, task)
    return index


def _project_task_index_by_structured_keys(project: Project) -> dict[str, Task]:
    """Index tasks by rule_id / data_file basename / stem for structured annotation matching."""
    index: dict[str, Task] = {}
    for t in Task.objects.filter(project=project).only('id', 'data').iterator():
        d = t.data or {}
        for key in ('rule_id', 'data_file', 'import_key', 'seq_no'):
            v = d.get(key)
            if not isinstance(v, str) or not v.strip():
                continue
            raw = v.strip()
            index[raw] = t
            base = os.path.basename(raw.split('?', 1)[0])
            if base:
                index[base] = t
                stem, _ext = os.path.splitext(base)
                if stem:
                    index[stem] = t
    return index


def _match_task_for_native_import(
    data: dict,
    task_by_base: dict[str, Task],
    task_by_keys: dict[str, Task],
) -> Optional[Task]:
    """Match import item to Task: prefer structured keys (rule_id), then media basename."""
    if not isinstance(data, dict):
        return None
    # 1) structured keys first (content review CSV rows)
    for key in ('rule_id', 'import_key', 'seq_no'):
        v = data.get(key)
        if isinstance(v, str) and v.strip() and v.strip() in task_by_keys:
            return task_by_keys[v.strip()]
    # 2) data_file / media basename
    candidate = data.get('data_file') or data.get('image') or data.get('video') or data.get('audio')
    if isinstance(candidate, str) and candidate.strip():
        raw = candidate.strip()
        base = os.path.basename(raw.split('?', 1)[0])
        task = task_by_base.get(base) or task_by_keys.get(base) or task_by_keys.get(raw)
        if task:
            return task
        stem, _ = os.path.splitext(base)
        if stem:
            task = task_by_keys.get(stem)
            if task:
                return task
    return None


def _build_classification_result_from_task_data(label_config: str, task_data: dict) -> list[dict]:
    """Build LS Choices / TextArea result[] from task.data when field names match control `name`s.

    Enables prefilling when import package failed to match tasks but row fields already carry values
    (e.g. is_reviewable/is_mandatory/check_object on structured CSV rows).
    """
    if not isinstance(label_config, str) or not label_config.strip() or not isinstance(task_data, dict):
        return []
    try:
        root = ET.fromstring(label_config)
    except Exception:
        return []

    result: list[dict] = []
    for elem in root.iter():
        tag = str(elem.tag or '').lower()
        name = (elem.attrib.get('name') or '').strip()
        to_name = (elem.attrib.get('toName') or elem.attrib.get('toname') or '').strip()
        if not name or not to_name:
            continue
        raw = task_data.get(name)
        if raw is None or str(raw).strip() == '':
            continue

        if tag.endswith('choices'):
            val = str(raw).strip()
            # only keep if value exists as a Choice child value
            allowed = set()
            for child in list(elem):
                if str(child.tag).lower().endswith('choice'):
                    cv = (child.attrib.get('value') or child.attrib.get('alias') or '').strip()
                    if cv:
                        allowed.add(cv)
            if allowed and val not in allowed:
                continue
            result.append(
                {
                    'id': uuid.uuid4().hex[:10],
                    'from_name': name,
                    'to_name': to_name,
                    'type': 'choices',
                    'origin': 'manual',
                    'value': {'choices': [val]},
                }
            )
        elif tag.endswith('textarea'):
            text = str(raw).strip()
            result.append(
                {
                    'id': uuid.uuid4().hex[:10],
                    'from_name': name,
                    'to_name': to_name,
                    'type': 'textarea',
                    'origin': 'manual',
                    'value': {'text': [text]},
                }
            )
    return result


def _backfill_import_predictions_from_task_data(project: Project, user: User, fmt: str, file_upload_id) -> int:
    """For tasks still without model_version=import prediction, materialize from task.data fields."""
    from tasks.models import Prediction

    created = 0
    label_config = project.label_config or ''
    existing = set(
        Prediction.objects.filter(project=project, model_version='import').values_list('task_id', flat=True)
    )
    for task in Task.objects.filter(project=project).only('id', 'data').iterator():
        if task.id in existing:
            continue
        result = _build_classification_result_from_task_data(label_config, task.data or {})
        if not result:
            continue
        # only choices-like prefill (skip pure textarea-only to avoid noise)
        if not any(r.get('type') == 'choices' for r in result):
            continue
        Prediction.objects.create(
            task=task,
            project=project,
            result=result,
            model_version='import',
        )
        created += 1
        _write_import_op_log(
            task,
            project,
            user,
            fmt,
            file_upload_id,
            status='success',
            imported_regions_count=len(result),
        )
    if created:
        logger.info(
            f"annotation_import backfill from task.data: project={project.id} created={created}"
        )
    return created


def _task_by_media_stem_index(task_by_base: dict[str, Task]) -> dict[str, tuple[Task, str]]:
    """Lowercase filename stem -> (task, basename key in task_by_base)."""
    out: dict[str, tuple[Task, str]] = {}
    for base, task in task_by_base.items():
        stem = os.path.splitext(base)[0].lower()
        out.setdefault(stem, (task, base))
    return out


def _match_yolo_label_stem_to_task(
    label_stem: str,
    task_by_base: dict[str, Task],
    stem_to_task: dict[str, tuple[Task, str]],
    project: Project | None = None,
) -> tuple[Task | None, str | None]:
    """将 YOLO 标签 txt 的文件名 stem 与任务媒体 basename 对齐。

    导出 zip 常用「原始图片名」；任务侧可能为 ``{uuid}-{原名}``、带路径前缀等，仅相等 stem 会全部匹配失败。
    部分导出使用 ``{task_id}.txt``，亦尝试按子任务 id 对齐。
    数据集导出/再导入常见 ``{uuid}__{原图 stem}.txt``（双下划线），与任务媒体 ``{原图 stem}.png`` 对齐时取 ``__`` 后段再匹配。
    """
    if not label_stem:
        return None, None
    ls = label_stem.lower().strip()
    if ls in stem_to_task:
        t, b = stem_to_task[ls]
        return t, b

    # uuid__road134 -> road134（与 road134.png 任务 stem 一致）
    if '__' in ls:
        suffix = ls.split('__', 1)[1].strip()
        if suffix and suffix != ls:
            t, b = _match_yolo_label_stem_to_task(suffix, task_by_base, stem_to_task, project)
            if t:
                return t, b

    if ls.isdigit() and project is not None:
        try:
            tid = int(ls, 10)
            t = Task.objects.filter(project=project, id=tid).only('id').first()
            if t:
                for base, tk in task_by_base.items():
                    if tk.id == t.id:
                        return t, base
        except Exception:
            pass

    candidates: list[tuple[int, Task, str]] = []
    for base, task in task_by_base.items():
        tstem = os.path.splitext(base)[0].lower()
        if tstem == ls:
            return task, base
        # 8 位 hex 前缀：8f3b6d65-exportname -> exportname 与标签 stem 一致
        m = re.match(r'^[a-f0-9]{8}-(.+)$', tstem)
        if m and m.group(1) == ls:
            candidates.append((0, task, base))
            continue
        if tstem.endswith('-' + ls) or tstem.endswith('_' + ls):
            candidates.append((1, task, base))
            continue
        # 后缀对齐（避免过短误匹配）
        if len(ls) >= 4 and len(tstem) > len(ls) and tstem.endswith(ls):
            candidates.append((2, task, base))

    if not candidates:
        return None, None
    candidates.sort(key=lambda x: x[0])
    _, t, b = candidates[0]
    return t, b


def _match_coco_basename_to_task(
    coco_basename: str,
    task_by_base: dict[str, Task],
) -> tuple[Task | None, str | None]:
    """将 COCO images[].file_name 的 basename 与任务媒体文件名对齐。

    导出常见 ``images/914fb163__road0.png``，任务侧仅 ``road0.png``：取 ``__`` 后段再匹配。
    亦支持 ``8位hex-原名.ext`` 与任务 ``原名.ext`` 对齐。
    """
    if not coco_basename:
        return None, None
    b = coco_basename.strip()
    if b in task_by_base:
        return task_by_base[b], b
    if '__' in b:
        suf = b.split('__', 1)[1].strip()
        if suf and suf in task_by_base:
            return task_by_base[suf], suf
    stem, ext = os.path.splitext(b)
    m = re.match(r'^[a-f0-9]{8}-(.+)$', stem.lower())
    if m:
        alt = m.group(1) + ext
        if alt in task_by_base:
            return task_by_base[alt], alt
    return None, None


def _read_task_image_size_for_yolo_import(task: Task) -> tuple[int, int] | None:
    """Image width/height for YOLO coordinate conversion; same scope as auto_scan YOLO (local-storage media)."""
    data = task.data or {}
    u = data.get('data_file') or data.get('image')
    if not isinstance(u, str) or 'local-storage://' not in u:
        return None
    try:
        p = resolve_local_storage_path(u)
        with Image.open(str(p)) as im:
            w, h = im.size
            return int(w), int(h)
    except Exception:
        return None


def _write_import_op_log(task: Task, project: Project, user: User, fmt: str, file_upload_id: int | None, status: str, error: str = '', imported_regions_count: int | None = None):
    from tasks.models import TaskOperationLog

    extra = {
        'format': fmt,
        'file_upload_id': file_upload_id,
        'status': status,
        'error': error or '',
    }
    if imported_regions_count is not None:
        extra['imported_regions_count'] = int(imported_regions_count)
    TaskOperationLog.objects.create(
        task=task,
        project=project,
        user=user,
        action='annotation_imported',
        extra_data=extra,
    )


def _import_existing_annotations_if_enabled(project: Project, user: User) -> None:
    """Import external annotations after tasks are created.

    Best-effort: failures are recorded per task and should not block state transitions.
    """
    from tasks.models import Annotation, Prediction

    try:
        project.refresh_from_db(fields=['task_config', 'task_config_draft'])
    except Exception:
        pass
    # 与 sync_dataset_files_to_project_background 一致：正式配置为空时回退草稿
    config = project.task_config or project.task_config_draft or {}
    if not normalize_bool(config.get('import_enabled'), default=False):
        logger.debug(f"annotation_import skipped: project={project.id} import_enabled=false")
        return
    fmt = str(config.get('import_format') or '').strip()
    source = str(config.get('import_source') or 'auto_scan').strip()
    file_upload_id = config.get('import_file_upload_id')  # legacy
    zip_path = str(config.get('import_zip_path') or '').strip()
    if not fmt:
        logger.warning(f"Project {project.id} import enabled but missing format")
        return

    logger.info(
        f"annotation_import begin: project={project.id} format={fmt} source={source} "
        f"zip_path={zip_path[:200] if zip_path else ''}"
    )

    from_name, to_name, allowed_labels = _extract_rectangle_labels_binding(project.label_config or '')
    if fmt in ('coco', 'yolo', 'voc') and (not from_name or not to_name):
        logger.warning(f"Project {project.id} import requires RectangleLabels but not found in label_config")
        return

    task_by_base = _project_task_index_by_basename(project)

    # replace strategy: delete prior imported predictions (do not touch other predictions)
    _del_n, _del_detail = Prediction.objects.filter(project=project, model_version='import').delete()
    if _del_n:
        logger.info(f"annotation_import: removed prior import predictions n={_del_n} project={project.id}")

    def _read_text_by_data_file_basename(name: str) -> str | None:
        """Read a text file by basename from project tasks directories (best-effort).

        This is used by auto_scan mode to locate result.jsonl / annotations.json etc.
        """
        # Build set of unique directories from task data_file urls (best-effort with local-storage)
        seen_dirs = set()
        for t in Task.objects.filter(project=project).only('data').iterator():
            data = t.data or {}
            u = data.get('data_file') or data.get('image') or data.get('video') or data.get('audio')
            if not isinstance(u, str) or 'local-storage://' not in u:
                continue
            # local-storage://path/to/file -> dir path/to
            raw = u.split('local-storage://', 1)[-1]
            raw = raw.split('?', 1)[0]
            d = os.path.dirname(raw)
            if d:
                seen_dirs.add(d)
        for d in sorted(seen_dirs):
            try:
                rel = os.path.join(d, name)
                url = f"local-storage://{rel}"
                content = read_file(url, mode='r')
                if isinstance(content, str) and content.strip():
                    return content
            except Exception:
                continue
        return None

    if source == 'auto_scan':
        # auto scan uses co-located files (best-effort). For non-local storages, zip_upload is recommended.
        if fmt == 'native_json':
            raw_text = _read_text_by_data_file_basename('result.jsonl') or _read_text_by_data_file_basename('result.json')
            if not raw_text:
                logger.warning(f"Project {project.id} auto_scan native_json: result.jsonl/result.json not found")
                return
            try:
                raw_text = raw_text.strip()
                items = []
                if raw_text.startswith('['):
                    items = json.loads(raw_text)
                else:
                    for line in raw_text.splitlines():
                        line = line.strip()
                        if not line:
                            continue
                        items.append(json.loads(line))
                if not isinstance(items, list):
                    raise ValueError('原生导入格式必须为 JSON 数组或 JSONL 行列表')
            except Exception:
                logger.exception("auto_scan native_json parse failed")
                return

            task_by_keys = _project_task_index_by_structured_keys(project)
            matched = 0
            for item in items:
                if not isinstance(item, dict):
                    continue
                data = item.get('data') or {}
                task = _match_task_for_native_import(data if isinstance(data, dict) else {}, task_by_base, task_by_keys)
                if not task:
                    continue
                annotations = item.get('annotations') or []
                if not isinstance(annotations, list) or not annotations:
                    _write_import_op_log(task, project, user, fmt, file_upload_id, status='failed', error='原生格式缺少 annotations')
                    continue
                ann0 = annotations[0] if isinstance(annotations[0], dict) else None
                result = (ann0 or {}).get('result') if ann0 else None
                if not isinstance(result, list):
                    _write_import_op_log(task, project, user, fmt, file_upload_id, status='failed', error='原生格式 annotations[0].result 不是数组')
                    continue
                Prediction.objects.create(
                    task=task,
                    project=project,
                    result=result,
                    model_version='import',
                )
                matched += 1
                _write_import_op_log(task, project, user, fmt, file_upload_id, status='success', imported_regions_count=len(result))
            backfilled = _backfill_import_predictions_from_task_data(project, user, fmt, file_upload_id)
            logger.info(
                f"annotation_import auto_scan native_json: project={project.id} matched={matched} backfilled={backfilled}"
            )
            return

        if fmt == 'coco':
            raw_text = (
                _read_text_by_data_file_basename('annotations.json')
                or _read_text_by_data_file_basename('coco.json')
                or _read_text_by_data_file_basename('instances.json')
                or _read_text_by_data_file_basename('result.json')
            )
            if not raw_text:
                logger.warning(f"Project {project.id} auto_scan coco: annotations.json not found")
                return
            try:
                coco = json.loads(raw_text)
            except Exception:
                logger.exception("auto_scan coco parse failed")
                return
            images = coco.get('images') or []
            annotations = coco.get('annotations') or []
            categories = coco.get('categories') or []
            cat_map = {c.get('id'): str(c.get('name') or f"class_{c.get('id')}") for c in categories if isinstance(c, dict)}
            img_map = {}
            for img in images:
                if not isinstance(img, dict):
                    continue
                img_id = img.get('id')
                fn = str(img.get('file_name') or '')
                if img_id is None or not fn:
                    continue
                img_map[img_id] = {
                    'file_name': os.path.basename(fn),
                    'width': int(img.get('width') or 0),
                    'height': int(img.get('height') or 0),
                }
            ann_by_base: dict[str, list[dict]] = {}
            for ann in annotations:
                if not isinstance(ann, dict):
                    continue
                img_id = ann.get('image_id')
                bbox = ann.get('bbox')
                if img_id is None or not isinstance(bbox, list) or len(bbox) < 4:
                    continue
                img_info = img_map.get(img_id)
                if not img_info:
                    continue
                base = img_info['file_name']
                ann_by_base.setdefault(base, []).append(ann)
            for base, anns in ann_by_base.items():
                task, _ = _match_coco_basename_to_task(base, task_by_base)
                if not task:
                    continue
                img_info = next((img_map.get(a.get('image_id')) for a in anns if img_map.get(a.get('image_id'))), None)
                image_w = int((img_info or {}).get('width') or 0)
                image_h = int((img_info or {}).get('height') or 0)
                if image_w <= 0 or image_h <= 0:
                    _write_import_op_log(task, project, user, fmt, file_upload_id, status='failed', error='COCO 缺少图像宽高，无法换算坐标')
                    continue
                regions = []
                for ann in anns:
                    bbox = ann.get('bbox') or []
                    cid = ann.get('category_id')
                    label = cat_map.get(cid, f'class_{cid}')
                    if allowed_labels and label not in allowed_labels:
                        _write_import_op_log(task, project, user, fmt, file_upload_id, status='failed', error=f'模板不支持标签: {label}')
                        regions = None
                        break
                    region = _build_rect_region(from_name, to_name, bbox[0], bbox[1], bbox[2], bbox[3], image_w, image_h, label)
                    if region:
                        regions.append(region)
                if regions is None:
                    continue
                Prediction.objects.create(
                    task=task,
                    project=project,
                    result=regions,
                    model_version='import',
                )
                _write_import_op_log(task, project, user, fmt, file_upload_id, status='success', imported_regions_count=len(regions))
            return

        if fmt == 'voc':
            # per-image xml: use local-storage url by swapping extension
            for base, task in task_by_base.items():
                stem = os.path.splitext(base)[0]
                xml_name = f"{stem}.xml"
                content = _read_text_by_data_file_basename(xml_name)
                if not content:
                    continue
                try:
                    root = ET.fromstring(content)
                except Exception:
                    _write_import_op_log(task, project, user, fmt, file_upload_id, status='failed', error='VOC XML 解析失败')
                    continue
                w = int((root.findtext('size/width') or 0) or 0)
                h = int((root.findtext('size/height') or 0) or 0)
                if w <= 0 or h <= 0:
                    _write_import_op_log(task, project, user, fmt, file_upload_id, status='failed', error='VOC 缺少图像宽高，无法换算坐标')
                    continue
                regions = []
                failed = False
                for obj in root.findall('object'):
                    name = (obj.findtext('name') or '').strip()
                    bb = obj.find('bndbox')
                    if not name or bb is None:
                        continue
                    if allowed_labels and name not in allowed_labels:
                        _write_import_op_log(task, project, user, fmt, file_upload_id, status='failed', error=f'模板不支持标签: {name}')
                        failed = True
                        break
                    xmin = float(bb.findtext('xmin') or 0)
                    ymin = float(bb.findtext('ymin') or 0)
                    xmax = float(bb.findtext('xmax') or 0)
                    ymax = float(bb.findtext('ymax') or 0)
                    region = _build_rect_region(from_name, to_name, xmin, ymin, max(0.0, xmax - xmin), max(0.0, ymax - ymin), w, h, name)
                    if region:
                        regions.append(region)
                if failed:
                    continue
                Prediction.objects.create(
                    task=task,
                    project=project,
                    result=regions,
                    model_version='import',
                )
                _write_import_op_log(task, project, user, fmt, file_upload_id, status='success', imported_regions_count=len(regions))
            return

        if fmt == 'yolo':
            classes_txt = _read_text_by_data_file_basename('classes.txt') or ''
            classes = [ln.strip() for ln in classes_txt.splitlines() if ln.strip()]
            for base, task in task_by_base.items():
                stem = os.path.splitext(base)[0]
                txt_name = f"{stem}.txt"
                raw = _read_text_by_data_file_basename(txt_name)
                if not raw:
                    continue
                # YOLO needs image w/h; try to read from task data_file local path
                data = task.data or {}
                u = data.get('data_file') or data.get('image')
                if not isinstance(u, str) or 'local-storage://' not in u:
                    _write_import_op_log(task, project, user, fmt, file_upload_id, status='failed', error='YOLO 自动扫描仅支持 local-storage 数据源')
                    continue
                img_rel = u.split('local-storage://', 1)[-1].split('?', 1)[0]
                img_path = os.path.join(settings.BASE_DATA_DIR, 'media', img_rel) if not os.path.isabs(img_rel) else img_rel
                try:
                    with Image.open(img_path) as im:
                        w, h = im.size
                except Exception:
                    _write_import_op_log(task, project, user, fmt, file_upload_id, status='failed', error='YOLO 无法读取图片尺寸')
                    continue
                regions = []
                failed = False
                for line in raw.splitlines():
                    line = line.strip()
                    if not line:
                        continue
                    parts = line.split()
                    if len(parts) < 5:
                        continue
                    try:
                        cls_id = int(float(parts[0]))
                        xc = float(parts[1]) * w
                        yc = float(parts[2]) * h
                        bw = float(parts[3]) * w
                        bh = float(parts[4]) * h
                    except Exception:
                        continue
                    label = classes[cls_id] if cls_id < len(classes) else f'class_{cls_id}'
                    if allowed_labels and label not in allowed_labels:
                        _write_import_op_log(task, project, user, fmt, file_upload_id, status='failed', error=f'模板不支持标签: {label}')
                        failed = True
                        break
                    x = xc - bw / 2.0
                    y = yc - bh / 2.0
                    region = _build_rect_region(from_name, to_name, x, y, bw, bh, int(w), int(h), label)
                    if region:
                        regions.append(region)
                if failed:
                    continue
                Prediction.objects.create(
                    task=task,
                    project=project,
                    result=regions,
                    model_version='import',
                )
                _write_import_op_log(task, project, user, fmt, file_upload_id, status='success', imported_regions_count=len(regions))
            return

        logger.warning(f"Project {project.id} auto_scan not supported for format {fmt}")
        return

    # zip_upload mode
    if source == 'zip_upload':
        if not zip_path:
            logger.warning(f"Project {project.id} zip_upload missing import_zip_path")
            return
        full_zip_path = zip_path
        if not os.path.isabs(full_zip_path):
            full_zip_path = os.path.join(settings.BASE_DATA_DIR, zip_path)
        if not os.path.exists(full_zip_path):
            logger.warning(f"Project {project.id} zip file not found: {full_zip_path}")
            return

    if fmt == 'native_json':
        try:
            raw_text = ''
            if source == 'zip_upload':
                # Accept plain .json/.jsonl, or a zip containing them (UI: 上传压缩包)
                if zipfile.is_zipfile(full_zip_path):
                    with zipfile.ZipFile(full_zip_path) as zf:
                        members = [n for n in zf.namelist() if not n.endswith('/')]
                        preferred = (
                            'result.jsonl',
                            'result.json',
                            'annotations.jsonl',
                            'annotations.json',
                        )
                        picked = None
                        for name in preferred:
                            for m in members:
                                if os.path.basename(m).lower() == name:
                                    picked = m
                                    break
                            if picked:
                                break
                        if picked is None:
                            for m in members:
                                low = m.lower()
                                if low.endswith(('.jsonl', '.json')):
                                    picked = m
                                    break
                        if picked is None:
                            raise ValueError('压缩包内未找到 JSON/JSONL 标注文件（如 result.jsonl）')
                        raw_text = zf.read(picked).decode('utf-8', errors='ignore')
                else:
                    raw_text = Path(full_zip_path).read_text(encoding='utf-8', errors='ignore')
            raw_text = raw_text.strip()
            items = []
            if raw_text.startswith('['):
                items = json.loads(raw_text)
            else:
                # jsonl
                for line in raw_text.splitlines():
                    line = line.strip()
                    if not line:
                        continue
                    items.append(json.loads(line))
            if not isinstance(items, list):
                raise ValueError('原生导入格式必须为 JSON 数组或 JSONL 行列表')
        except Exception as exc:
            logger.exception("Native json import parse failed")
            return

        task_by_keys = _project_task_index_by_structured_keys(project)
        matched = 0
        for item in items:
            if not isinstance(item, dict):
                continue
            data = item.get('data') or {}
            task = _match_task_for_native_import(data if isinstance(data, dict) else {}, task_by_base, task_by_keys)
            if not task:
                continue
            annotations = item.get('annotations') or []
            if not isinstance(annotations, list) or not annotations:
                _write_import_op_log(task, project, user, fmt, file_upload_id, status='failed', error='原生格式缺少 annotations')
                continue
            ann0 = annotations[0] if isinstance(annotations[0], dict) else None
            result = (ann0 or {}).get('result') if ann0 else None
            if not isinstance(result, list):
                _write_import_op_log(task, project, user, fmt, file_upload_id, status='failed', error='原生格式 annotations[0].result 不是数组')
                continue
            # 导入结果写为 Prediction（建议结果），供标注员确认后提交生成 Annotation
            Prediction.objects.create(
                task=task,
                project=project,
                result=result,
                model_version='import',
            )
            matched += 1
            _write_import_op_log(task, project, user, fmt, file_upload_id, status='success', imported_regions_count=len(result))
        backfilled = _backfill_import_predictions_from_task_data(project, user, fmt, file_upload_id)
        logger.info(
            f"annotation_import zip native_json: project={project.id} matched={matched} "
            f"items={len(items)} backfilled={backfilled}"
        )
        return

    # zip-based formats
    tmp_dir = tempfile.mkdtemp(prefix=f'annotation_import_{project.id}_')
    try:
        with zipfile.ZipFile(full_zip_path) as zf:
            zf.extractall(tmp_dir)
        logger.info(
            f"annotation_import: zip extracted project={project.id} tmp_dir={tmp_dir} archive={full_zip_path!r}"
        )

        if fmt == 'coco':
            coco_json = None
            preferred = ['result.json', 'annotations.json', 'coco.json', 'instances.json']
            for name in preferred:
                cand = Path(tmp_dir) / name
                if cand.exists():
                    coco_json = str(cand)
                    break
            if coco_json is None:
                # fallback: first json
                for p in Path(tmp_dir).rglob('*.json'):
                    coco_json = str(p)
                    break
            if coco_json is None:
                return
            coco = json.loads(Path(coco_json).read_text(encoding='utf-8'))
            images = coco.get('images') or []
            annotations = coco.get('annotations') or []
            categories = coco.get('categories') or []
            cat_map = {c.get('id'): str(c.get('name') or f"class_{c.get('id')}") for c in categories if isinstance(c, dict)}
            img_map = {}
            for img in images:
                if not isinstance(img, dict):
                    continue
                img_id = img.get('id')
                fn = str(img.get('file_name') or '')
                if img_id is None or not fn:
                    continue
                img_map[img_id] = {
                    'file_name': os.path.basename(fn),
                    'width': int(img.get('width') or 0),
                    'height': int(img.get('height') or 0),
                }
            ann_by_base: dict[str, list[dict]] = {}
            for ann in annotations:
                if not isinstance(ann, dict):
                    continue
                img_id = ann.get('image_id')
                bbox = ann.get('bbox')
                if img_id is None or not isinstance(bbox, list) or len(bbox) < 4:
                    continue
                img_info = img_map.get(img_id)
                if not img_info:
                    continue
                base = img_info['file_name']
                ann_by_base.setdefault(base, []).append(ann)

            for base, anns in ann_by_base.items():
                task, _ = _match_coco_basename_to_task(base, task_by_base)
                if not task:
                    continue
                img_info = next((img_map.get(a.get('image_id')) for a in anns if img_map.get(a.get('image_id'))), None)
                image_w = int((img_info or {}).get('width') or 0)
                image_h = int((img_info or {}).get('height') or 0)
                if image_w <= 0 or image_h <= 0:
                    _write_import_op_log(task, project, user, fmt, file_upload_id, status='failed', error='COCO 缺少图像宽高，无法换算坐标')
                    continue
                regions = []
                for ann in anns:
                    bbox = ann.get('bbox') or []
                    cid = ann.get('category_id')
                    label = cat_map.get(cid, f'class_{cid}')
                    if allowed_labels and label not in allowed_labels:
                        _write_import_op_log(task, project, user, fmt, file_upload_id, status='failed', error=f'模板不支持标签: {label}')
                        regions = None
                        break
                    region = _build_rect_region(from_name, to_name, bbox[0], bbox[1], bbox[2], bbox[3], image_w, image_h, label)
                    if region:
                        regions.append(region)
                if regions is None:
                    continue
                Prediction.objects.create(
                    task=task,
                    project=project,
                    result=regions,
                    model_version='import',
                )
                _write_import_op_log(task, project, user, fmt, file_upload_id, status='success', imported_regions_count=len(regions))
            return

        if fmt == 'voc':
            for xml_path in Path(tmp_dir).rglob('*.xml'):
                try:
                    root = ET.parse(str(xml_path)).getroot()
                except Exception:
                    continue
                fn = (root.findtext('filename') or '').strip()
                base = os.path.basename(fn) if fn else xml_path.stem
                task = task_by_base.get(base)
                if not task:
                    # try stem match with common image extensions
                    for ext in ('.jpg', '.jpeg', '.png', '.bmp', '.webp'):
                        task = task_by_base.get(f"{base}{ext}")
                        if task:
                            break
                if not task:
                    continue
                w = int((root.findtext('size/width') or 0) or 0)
                h = int((root.findtext('size/height') or 0) or 0)
                if w <= 0 or h <= 0:
                    _write_import_op_log(task, project, user, fmt, file_upload_id, status='failed', error='VOC 缺少图像宽高，无法换算坐标')
                    continue
                regions = []
                failed = False
                for obj in root.findall('object'):
                    name = (obj.findtext('name') or '').strip()
                    bb = obj.find('bndbox')
                    if not name or bb is None:
                        continue
                    if allowed_labels and name not in allowed_labels:
                        _write_import_op_log(task, project, user, fmt, file_upload_id, status='failed', error=f'模板不支持标签: {name}')
                        failed = True
                        break
                    xmin = float(bb.findtext('xmin') or 0)
                    ymin = float(bb.findtext('ymin') or 0)
                    xmax = float(bb.findtext('xmax') or 0)
                    ymax = float(bb.findtext('ymax') or 0)
                    region = _build_rect_region(from_name, to_name, xmin, ymin, max(0.0, xmax - xmin), max(0.0, ymax - ymin), w, h, name)
                    if region:
                        regions.append(region)
                if failed:
                    continue
                Prediction.objects.create(
                    task=task,
                    project=project,
                    result=regions,
                    model_version='import',
                )
                _write_import_op_log(task, project, user, fmt, file_upload_id, status='success', imported_regions_count=len(regions))
            return

        if fmt == 'yolo':
            # read classes.txt if present
            classes = []
            classes_txt = next((p for p in Path(tmp_dir).rglob('classes.txt')), None)
            if classes_txt:
                classes = [ln.strip() for ln in classes_txt.read_text(encoding='utf-8', errors='ignore').splitlines() if ln.strip()]

            # index extracted images by lowercase stem -> (path,w,h,basename) for zip-side media
            img_by_stem: dict[str, tuple[str, int, int, str]] = {}
            for img_path in Path(tmp_dir).rglob('*'):
                if not img_path.is_file():
                    continue
                ext = img_path.suffix.lower().lstrip('.')
                if ext not in IMAGE_EXTENSIONS:
                    continue
                try:
                    with Image.open(str(img_path)) as im:
                        w, h = im.size
                except Exception:
                    continue
                img_by_stem[img_path.stem.lower()] = (str(img_path), int(w), int(h), os.path.basename(str(img_path)))

            stem_to_task = _task_by_media_stem_index(task_by_base)
            yolo_zip_tasks = 0
            unmatched_label_stems: list[str] = []

            for txt_path in Path(tmp_dir).rglob('*.txt'):
                nl = txt_path.name.lower()
                if nl == 'classes.txt':
                    continue
                # Ultralytics 常用 train/val/test.txt 为图片路径列表，不是 bbox 标签
                if nl in ('train.txt', 'val.txt', 'test.txt'):
                    continue
                stem_l = txt_path.stem.lower()
                task = None
                w = h = 0
                img_info = img_by_stem.get(stem_l)
                if not img_info and '__' in stem_l:
                    suf = stem_l.split('__', 1)[1].strip()
                    if suf:
                        img_info = img_by_stem.get(suf)
                if img_info:
                    _, w, h, zip_base = img_info
                    task = task_by_base.get(zip_base)
                    if not task:
                        task, _ = _match_yolo_label_stem_to_task(stem_l, task_by_base, stem_to_task, project)
                if not task:
                    task, _ = _match_yolo_label_stem_to_task(stem_l, task_by_base, stem_to_task, project)
                if not task:
                    unmatched_label_stems.append(stem_l)
                    continue
                if w <= 0 or h <= 0:
                    wh = _read_task_image_size_for_yolo_import(task)
                    if not wh:
                        _write_import_op_log(
                            task,
                            project,
                            user,
                            fmt,
                            file_upload_id,
                            status='failed',
                            error='YOLO 无法从任务媒体读取图片尺寸',
                        )
                        continue
                    w, h = wh
                if w <= 0 or h <= 0:
                    continue
                regions = []
                failed = False
                for raw in txt_path.read_text(encoding='utf-8', errors='ignore').splitlines():
                    line = raw.strip()
                    if not line:
                        continue
                    parts = line.split()
                    if len(parts) < 5:
                        continue
                    try:
                        cls_id = int(float(parts[0]))
                        xc = float(parts[1]) * w
                        yc = float(parts[2]) * h
                        bw = float(parts[3]) * w
                        bh = float(parts[4]) * h
                    except Exception:
                        continue
                    label = classes[cls_id] if cls_id < len(classes) else f'class_{cls_id}'
                    if allowed_labels and label not in allowed_labels:
                        _write_import_op_log(task, project, user, fmt, file_upload_id, status='failed', error=f'模板不支持标签: {label}')
                        failed = True
                        break
                    x = xc - bw / 2.0
                    y = yc - bh / 2.0
                    region = _build_rect_region(from_name, to_name, x, y, bw, bh, w, h, label)
                    if region:
                        regions.append(region)
                if failed:
                    continue
                # 与 COCO/VOC zip 一致写入 Prediction，便于数据列表与标注页展示「导入/预标注」结果
                Prediction.objects.create(
                    task=task,
                    project=project,
                    result=regions,
                    model_version='import',
                )
                yolo_zip_tasks += 1
                _write_import_op_log(task, project, user, fmt, file_upload_id, status='success', imported_regions_count=len(regions))
            if yolo_zip_tasks == 0 and unmatched_label_stems:
                logger.warning(
                    f"annotation_import yolo: project={project.id} matched 0 tasks; "
                    f"unmatched_label_stems_sample={unmatched_label_stems[:12]} "
                    f"task_media_basenames_sample={list(task_by_base.keys())[:12]}"
                )
            logger.info(
                f"annotation_import: yolo zip done project={project.id} tasks_with_import_predictions={yolo_zip_tasks}"
            )
            return
    except Exception:
        logger.exception(f"Import annotations failed for project {project.id}")
    finally:
        try:
            if tmp_dir and Path(tmp_dir).exists():
                import shutil

                shutil.rmtree(tmp_dir, ignore_errors=True)
        except Exception:
            pass


def get_file_url_from_data_source(data_source, relative_path: str) -> str:
    """根据数据源类型和相对路径，生成文件的访问URL
    
    Args:
        data_source: DataSource模型实例
        relative_path: 文件的相对路径（可能已经包含 local-storage:// 前缀）
        
    Returns:
        文件的访问URL
    """
    # 如果路径已经包含 local-storage:// 前缀，直接返回（避免重复添加）
    raw_relative_path = str(relative_path or '').strip()
    storage_type = data_source.storage_type
    config = data_source.get_decrypted_config()
    
    if storage_type == 'local':
        # 服务器文件存储：统一使用 local-storage:// 前缀，后续由 Task.resolve_uri 转换为可访问URL
        from data_sources.local_storage_access import extract_relative_path, format_local_storage_path
        if raw_relative_path.startswith('local-storage://'):
            raw_relative_path = extract_relative_path(raw_relative_path)
        return format_local_storage_path(_normalize_relative_storage_path(raw_relative_path))
    elif storage_type in {'client', 'api_interface'}:
        from data_sources.local_storage_access import extract_relative_path, format_data_source_local_uri

        data_source_id = getattr(data_source, 'id', None)
        if not data_source_id:
            logger.warning('data source id missing for %s storage', storage_type)
            return raw_relative_path
        if raw_relative_path.startswith('local-storage://'):
            raw_relative_path = extract_relative_path(raw_relative_path)
        return format_data_source_local_uri(data_source_id, _normalize_relative_storage_path(raw_relative_path))
    elif storage_type == 'minio':
        # MinIO存储：统一转为内部协议，后续由 Task.resolve_uri 代理到 Django 接口
        from data_sources.utils import format_minio_storage_path
        object_path = str(relative_path or '').strip()
        return format_minio_storage_path(getattr(data_source, 'id', None), object_path)
    elif storage_type == 'sftp':
        from data_sources.utils import format_sftp_storage_path
        file_path = str(relative_path or '').strip()
        return format_sftp_storage_path(getattr(data_source, 'id', None), file_path)
    elif storage_type == 'ftp':
        from data_sources.utils import format_ftp_storage_path
        file_path = str(relative_path or '').strip()
        return format_ftp_storage_path(getattr(data_source, 'id', None), file_path)
    else:
        logger.warning(f"Unsupported storage type: {storage_type}")
        return relative_path


def _normalize_file_extension(file_info: Dict[str, Any]) -> str:
    raw_ext = str(file_info.get('file_type') or '').strip().lower().lstrip('.')
    if raw_ext:
        return raw_ext
    relative_path = str(file_info.get('relative_path') or '').strip()
    return Path(relative_path).suffix.lower().lstrip('.')


def _infer_task_data_keys(file_info: Dict[str, Any], data_source) -> List[str]:
    keys: List[str] = []
    data_structure = str(getattr(data_source, 'data_structure', '') or '').strip().lower()
    category = str(getattr(data_source, 'category', '') or '').strip().lower()
    ext = _normalize_file_extension(file_info)

    if data_structure == 'bim_model':
        return ['bim_model']

    # 时间序列场景：兼容模板常见变量（$csv / $timeseriesUrl）与后缀变量
    if data_structure in {'time_series', 'time_series_multi'}:
        if ext in TIME_SERIES_FILE_EXTENSIONS:
            keys.append('csv')
            keys.append('timeseriesUrl')
            keys.append(ext)
        return list(dict.fromkeys([k for k in keys if k]))

    # 媒体文件优先按后缀推断，避免 media 场景误按 category 绑定（如视频被映射成 image）。
    if data_structure == 'media':
        if ext in IMAGE_EXTENSIONS:
            return ['image']
        if ext in AUDIO_EXTENSIONS:
            return ['audio']
        if ext in VIDEO_EXTENSIONS:
            return ['video']

    if category in {'image', 'audio', 'video'}:
        keys.append(category)
        return keys

    if not ext:
        return []

    if ext in IMAGE_EXTENSIONS:
        keys.append('image')
    if ext in AUDIO_EXTENSIONS:
        keys.append('audio')
    if ext in VIDEO_EXTENSIONS:
        keys.append('video')
    return keys


def _build_text_info_converted_task_data(
    md_url: str,
    pdf_url: str,
    file_info: Dict[str, Any],
    data_source,
) -> Dict[str, Any]:
    """Build task data for a PDF converted to markdown (one task retains both PDF and MD)."""
    attachment_paths = file_info.get('markdown_attachment_paths') or []
    if not isinstance(attachment_paths, list):
        attachment_paths = []

    task_data = {
        'data_file': md_url,
        'markdown_data_file': md_url,
        'pdf': pdf_url,
        'pdf_data_file': pdf_url,
        'file_suffix': 'md',
        'text_render_type': 'markdown',
        'text_info_converted': True,
        'text_info_data_source_id': getattr(data_source, 'id', None),
        'text_info_storage_type': getattr(data_source, 'storage_type', None),
        'markdown_attachments': attachment_paths,
    }

    try:
        content = read_file(md_url, mode='r')
    except Exception:
        content = ''
    if not isinstance(content, str):
        content = str(content or '')

    if content:
        from projects.text_info_markdown import rewrite_markdown_asset_urls

        md_path = file_info.get('relative_path') or md_url
        content = rewrite_markdown_asset_urls(content, md_path, data_source)
        task_data['text'] = content
        task_data['data_file_content'] = content
        task_data['markdown_text'] = content

    return task_data


def _build_text_info_task_data(file_url: str, file_info: Dict[str, Any], data_source) -> Dict[str, Any]:
    if file_info.get('text_info_converted'):
        pdf_rel = str(file_info.get('source_pdf_relative_path') or '').strip()
        pdf_url = get_file_url_from_data_source(data_source, pdf_rel) if pdf_rel else file_url
        return _build_text_info_converted_task_data(file_url, pdf_url, file_info, data_source)

    ext = _normalize_file_extension(file_info)
    if ext == 'pdf':
        return {
            'data_file': file_url,
            'file_suffix': ext,
            'pdf': file_url,
            'pdf_data_file': file_url,
            'text_render_type': 'pdf',
            'text_info_data_source_id': getattr(data_source, 'id', None),
            'text_info_storage_type': getattr(data_source, 'storage_type', None),
        }

    render_type = 'plain_text'
    if ext in {'md', 'markdown'}:
        render_type = 'markdown'
    elif ext in TEXT_INFO_CODE_LANGUAGE_BY_EXT:
        render_type = 'code'

    task_data = {
        'data_file': file_url,
        'file_suffix': ext,
        'text_render_type': render_type,
        'text_info_data_source_id': getattr(data_source, 'id', None),
        'text_info_storage_type': getattr(data_source, 'storage_type', None),
    }

    try:
        content = read_file(file_url, mode='r')
    except Exception:
        content = ''
    if not isinstance(content, str):
        content = str(content or '')

    if content:
        if render_type == 'markdown':
            from projects.text_info_markdown import rewrite_markdown_asset_urls

            content = rewrite_markdown_asset_urls(content, file_info.get('relative_path') or file_url, data_source)
        task_data['text'] = content
        task_data['data_file_content'] = content
        if render_type == 'markdown':
            task_data['markdown_text'] = content
        elif render_type == 'code':
            task_data['code_text'] = content
            task_data['code_language'] = TEXT_INFO_CODE_LANGUAGE_BY_EXT.get(ext, 'text')

    return task_data


def build_task_data_from_file(project: Project, file_info: Dict[str, Any], data_source) -> Dict[str, Any]:
    """根据项目配置和文件信息，构建Task的data字段
    
    Args:
        project: Project模型实例
        file_info: 文件信息字典，包含relative_path等
        data_source: DataSource模型实例
        
    Returns:
        Task的data字段字典
    """
    relative_path = file_info.get('relative_path', '')
    file_url = get_file_url_from_data_source(data_source, relative_path)
    data_structure = str(getattr(data_source, 'data_structure', '') or '').strip().lower()

    if data_structure == 'text_info':
        return _build_text_info_task_data(file_url, file_info, data_source)
    
    # 保留 data_file 作为统一文件字段，兼容现有列表/文件名提取逻辑
    task_data = {
        'data_file': file_url
    }

    if data_structure == 'bim_model':
        # The viewer needs the platform asset identity, not only a resolved media URL.
        # Keep the original storage URI so the backend can fingerprint the source file.
        task_data['bim_data_source_id'] = getattr(data_source, 'id', None)
        task_data['bim_source_path'] = file_url

    # 补齐媒体/时间序列字段，确保模板 value="$audio|$image|$video|$csv|$timeseriesUrl" 命中任务数据
    for key in _infer_task_data_keys(file_info, data_source):
        task_data[key] = file_url
    
    return task_data


def _build_task_data_batch_from_file(project: Project, file_info: Dict[str, Any], data_source) -> List[Dict[str, Any]]:
    """Return one or many task drafts: ``{'data': task.data, 'predictions': [...]}``."""
    storage_type = getattr(data_source, 'storage_type', '')
    if storage_type == 'api_interface':
        from data_sources.api_interface import expand_ingest_batch_for_project, is_ingest_batch_relative_path

        rel = str(file_info.get('relative_path') or '')
        if file_info.get('ingest_batch') or is_ingest_batch_relative_path(rel):
            return expand_ingest_batch_for_project(data_source, file_info)
        return []

    if str(getattr(data_source, 'data_structure', 'media') or 'media') == 'structured':
        parsed = parse_structured_task_data(
            file_info,
            data_source,
            storage_type=storage_type,
        )
        if parsed:
            return [{'data': item, 'predictions': []} for item in parsed]
        return []
    return [{'data': build_task_data_from_file(project, file_info, data_source), 'predictions': []}]


def _create_project_task_with_predictions(
    project: Project,
    task_data: Dict[str, Any],
    predictions: List[Dict[str, Any]],
    overlap_value: int,
) -> Task:
    """Create one Task and optional import predictions (api_interface ingest batches)."""
    from tasks.models import Prediction

    task = Task.objects.create(
        data=task_data,
        project=project,
        overlap=overlap_value,
        is_labeled=False,
        total_predictions=0,
        total_annotations=0,
        cancelled_annotations=0,
        allow_skip=project.show_skip_button,
    )
    created = 0
    for pred in predictions or []:
        if not isinstance(pred, dict):
            continue
        result = pred.get('result')
        if not isinstance(result, list) or not result:
            continue
        Prediction.objects.create(
            task=task,
            project=project,
            result=result,
            score=pred.get('score'),
            model_version='import',
        )
        created += 1
    if created:
        task.total_predictions = created
        task.save(update_fields=['total_predictions'])
    return task


def get_files_from_dataset(dataset: Dataset) -> List[Dict[str, Any]]:
    """从数据集中获取待标注文件列表
    
    Args:
        dataset: Dataset模型实例
        
    Returns:
        文件信息列表
    """
    selected_data_items = dataset.selected_data_items or []
    data_source = dataset.data_source
    
    if not data_source:
        logger.warning(f"Dataset {dataset.id} has no data_source")
        return []
    
    files = []
    
    # 如果数据集有扫描的文件记录（DataSourceFile），优先使用
    from data_sources.models import DataSourceFile
    has_file_records = DataSourceFile.objects.filter(data_source=data_source).exists()
    
    if has_file_records:
        # 从DataSourceFile中获取文件
        for item in selected_data_items:
            relative_path = item.get('relative_path', '')
            item_type = item.get('type', 'file')
            
            if item_type == 'file' and relative_path:
                # 检查DataSourceFile中是否存在该文件
                # relative_path from selected_data_items should already be formatted
                # Try to find by the provided relative_path
                file_record = DataSourceFile.objects.filter(
                    data_source=data_source,
                    relative_path=relative_path
                ).first()
                
                # If not found and relative_path doesn't start with local-storage://,
                # try to find by matching the filename
                if not file_record and not relative_path.startswith('local-storage://'):
                    from pathlib import Path
                    filename = Path(relative_path).name
                    # Search for files that end with this filename
                    file_records = DataSourceFile.objects.filter(
                        data_source=data_source,
                        relative_path__endswith=filename
                    )
                    if file_records.count() == 1:
                        file_record = file_records.first()
                
                if file_record:
                    # Use the path from file_record (should already be formatted)
                    formatted_path = file_record.relative_path
                    # Ensure it's formatted (for backward compatibility)
                    if not formatted_path.startswith('local-storage://'):
                        config = data_source.get_decrypted_config()
                        storage_type = data_source.storage_type
                        if storage_type == 'local':
                            formatted_path = f"local-storage://{formatted_path}"
                        elif storage_type in {'client', 'api_interface'}:
                            from data_sources.local_storage_access import format_data_source_local_uri

                            formatted_path = format_data_source_local_uri(data_source.id, formatted_path)
                    
                    files.append({
                        'relative_path': formatted_path,
                        'file_type': file_record.file_type,
                        'type': 'file'
                    })
            elif item_type == 'directory' and relative_path:
                # 如果是目录，获取目录下的所有文件
                dir_path = relative_path.rstrip('/')
                
                # Try to find files in this directory
                if dir_path.startswith('local-storage://'):
                    # Already formatted, use as is
                    search_path = dir_path + '/' if dir_path else ''
                    dir_files = DataSourceFile.objects.filter(
                        data_source=data_source,
                        relative_path__startswith=search_path
                    )
                else:
                    # Not formatted, try both formatted and original
                    config = data_source.get_decrypted_config()
                    storage_type = data_source.storage_type
                    
                    if storage_type == 'local':
                        formatted_dir_path = f"local-storage://{dir_path}/"
                    elif storage_type in {'client', 'api_interface'}:
                        from data_sources.local_storage_access import format_data_source_local_uri

                        formatted_dir_path = format_data_source_local_uri(data_source.id, f'{dir_path}/')
                    else:
                        formatted_dir_path = f"{dir_path}/"
                    
                    # Try formatted path first
                    dir_files = DataSourceFile.objects.filter(
                        data_source=data_source,
                        relative_path__startswith=formatted_dir_path
                    )
                    # Also try original path for backward compatibility
                    original_dir_path = dir_path + '/' if dir_path else ''
                    dir_files_original = DataSourceFile.objects.filter(
                        data_source=data_source,
                        relative_path__startswith=original_dir_path
                    )
                    # Combine and deduplicate
                    dir_files = (dir_files | dir_files_original).distinct()
                
                for dir_file in dir_files:
                    # Use the path from file_record (should already be formatted)
                    formatted_path = dir_file.relative_path
                    # Ensure it's formatted (for backward compatibility)
                    if not formatted_path.startswith('local-storage://'):
                        config = data_source.get_decrypted_config()
                        storage_type = data_source.storage_type
                        if storage_type == 'local':
                            formatted_path = f"local-storage://{formatted_path}"
                        elif storage_type in {'client', 'api_interface'}:
                            from data_sources.local_storage_access import format_data_source_local_uri

                            formatted_path = format_data_source_local_uri(data_source.id, formatted_path)
                    
                    files.append({
                        'relative_path': formatted_path,
                        'file_type': dir_file.file_type,
                        'type': 'file'
                    })
    else:
        # 如果没有文件记录，直接从selected_data_items中提取
        for item in selected_data_items:
            relative_path = item.get('relative_path', '')
            item_type = item.get('type', 'file')
            
            if item_type == 'file' and relative_path:
                # 从路径中提取文件类型
                import os
                _, ext = os.path.splitext(relative_path)
                file_type = ext.lstrip('.') if ext else 'unknown'
                
                # Format path according to local file format for 'local' and 'client' storage types
                storage_type = data_source.storage_type if data_source else None
                if storage_type == 'local':
                    # For local storage, relative_path is already the full path from server_path
                    # Format: local-storage://{relative_path}
                    formatted_path = f"local-storage://{relative_path}"
                elif storage_type in {'client', 'api_interface'}:
                    from data_sources.local_storage_access import format_data_source_local_uri

                    formatted_path = format_data_source_local_uri(data_source.id, relative_path)
                else:
                    # For other storage types, keep original path
                    formatted_path = relative_path
                
                files.append({
                    'relative_path': formatted_path,
                    'file_type': file_type,
                    'type': 'file'
                })
    
    return files


def get_files_from_data_source(data_source) -> List[Dict[str, Any]]:
    """从数据源获取待标注文件列表（任务直接关联数据源时使用）

    Args:
        data_source: DataSource 模型实例

    Returns:
        文件信息列表，格式与 get_files_from_dataset 一致
    """
    from data_sources.models import DataSourceFile

    files = []
    storage_type = data_source.storage_type
    if storage_type == 'api_interface':
        from data_sources.api_interface import is_ingest_batch_relative_path

        for file_record in DataSourceFile.objects.filter(data_source=data_source).order_by('relative_path'):
            rel = file_record.relative_path or ''
            if not is_ingest_batch_relative_path(rel):
                continue
            files.append(
                {
                    'relative_path': rel,
                    'file_type': 'json',
                    'type': 'file',
                    'ingest_batch': True,
                }
            )
        return files

    _NETWORK_PREFIXES = {'sftp-storage://', 'ftp-storage://', 'minio-storage://'}
    file_records = DataSourceFile.objects.filter(data_source=data_source).order_by('relative_path')
    for file_record in file_records:
        formatted_path = file_record.relative_path
        already_prefixed = (
            formatted_path.startswith('local-storage://')
            or any(formatted_path.startswith(p) for p in _NETWORK_PREFIXES)
        )
        if not already_prefixed:
            if storage_type == 'local':
                formatted_path = f"local-storage://{formatted_path}"
            elif storage_type in {'client', 'api_interface'}:
                from data_sources.local_storage_access import format_data_source_local_uri

                formatted_path = format_data_source_local_uri(data_source.id, formatted_path)
            elif storage_type == 'minio':
                from data_sources.utils import format_minio_storage_path
                formatted_path = format_minio_storage_path(data_source.id, formatted_path)
            elif storage_type == 'sftp':
                from data_sources.utils import format_sftp_storage_path
                formatted_path = format_sftp_storage_path(data_source.id, formatted_path)
            elif storage_type == 'ftp':
                from data_sources.utils import format_ftp_storage_path
                formatted_path = format_ftp_storage_path(data_source.id, formatted_path)
        files.append({
            'relative_path': formatted_path,
            'file_type': getattr(file_record, 'file_type', ''),
            'type': 'file'
        })
    return files


def sync_dataset_files_to_project_background(project_id: int, user_id: int):
    """异步任务：从数据集迁移文件到项目的标注文件列表
    
    Args:
        project_id: 项目ID
        user_id: 用户ID（用于状态转换）
    """
    try:
        project = Project.objects.get(id=project_id)
        user = User.objects.get(id=user_id)
        
        # 设置当前用户上下文
        CurrentContext.set_user(user)
        
        # 检查项目状态，确保只有在 STARTING 状态时才创建子任务
        # 这样可以防止在启动失败后仍然创建子任务
        # 注意：当 FSM 禁用时，StateManager.get_current_state_value 会返回 None
        # 所以我们需要直接查询 ProjectState 模型来获取状态
        is_fsm_enabled = StateManager._is_fsm_enabled(user=user)
        if is_fsm_enabled:
            current_state = StateManager.get_current_state_value(project)
        else:
            # FSM 禁用时，直接查询 ProjectState 模型
            current_state_record = ProjectState.objects.filter(
                project_id=project_id
            ).order_by('-id').first()
            current_state = current_state_record.state if current_state_record else None
        
        if current_state != ProjectStateChoices.STARTING and current_state != 'STARTING':
            logger.warning(
                f"Project {project_id} is not in STARTING state (current: {current_state}, "
                f"is_fsm_enabled={is_fsm_enabled}), "
                f"skipping task creation to prevent duplicate tasks. "
                f"This may happen if the start operation failed and rolled back."
            )
            # 如果状态不是 STARTING，不创建子任务，直接返回
            # 这样可以避免在启动失败后仍然创建子任务
            return
        
        logger.info(
            f"Starting file sync for project {project_id} in STARTING state, "
            f"user_id={user_id}"
        )
        
        # 获取任务配置（支持 dataset_id 或 data_source_id；任务可直接关联数据源）
        config = project.task_config or project.task_config_draft or {}
        config_id = config.get('dataset_id') or config.get('data_source_id')

        if not config_id:
            logger.warning(f"Project {project_id} has no dataset_id/data_source_id in config")
            _transition_to_annotating(project, user)
            return

        data_source = None
        files = []

        # 优先按数据源解析：若配置的 id 对应数据源，则直接从数据源取文件
        from data_sources.models import DataSource
        try:
            data_source = DataSource.objects.filter(id=config_id).first()
            if data_source:
                files = get_files_from_data_source(data_source)
        except Exception as e:
            logger.warning(f"Resolving config_id {config_id} as DataSource failed: {e}")

        # 若非数据源或未取到文件，则按数据集解析（兼容旧任务）
        if not files:
            try:
                dataset = Dataset.objects.get(id=config_id)
                files = get_files_from_dataset(dataset)
                data_source = dataset.data_source
            except Dataset.DoesNotExist:
                logger.error(f"Dataset/DataSource {config_id} not found")
                _transition_to_annotating(project, user)
                return

        if not files:
            logger.warning(f"No files found for dataset/data_source {config_id}")
            _transition_to_annotating(project, user)
            return

        if not data_source:
            logger.warning(f"No data_source for config_id {config_id}")
            _transition_to_annotating(project, user)
            return

        data_structure = str(getattr(data_source, 'data_structure', '') or '').strip().lower()
        if data_structure == 'text_info':
            from data_sources.pdf_conversion import apply_task_text_info_pdf_conversion

            files = apply_task_text_info_pdf_conversion(
                data_source,
                files,
                config,
                project_id,
            )
            if not files:
                logger.warning(f"No files remain after text_info conversion for project {project_id}")
                _transition_to_annotating(project, user)
                return
        
        # 检查项目是否已经有任务
        # 如果项目状态是 STARTING，说明是启动操作，应该清理旧任务（如果有）
        # 这样可以避免在启动失败后重复创建任务
        # 注意：由于前面已经检查了状态必须是 STARTING，所以这里可以直接清理旧任务
        existing_tasks_count = Task.objects.filter(project=project).count()
        if existing_tasks_count > 0:
            logger.warning(
                f"Project {project_id} already has {existing_tasks_count} tasks in STARTING state. "
                f"Deleting existing tasks before creating new ones to prevent duplicates."
            )
            # 删除现有任务，避免重复创建
            deleted_count = Task.objects.filter(project=project).delete()[0]
            logger.info(f"Deleted {deleted_count} existing tasks for project {project_id}")
        
        # 标注员数量（标注重叠）：优先使用 task_config.annotator_count_per_task，与启动任务时一致
        overlap_value = config.get('annotator_count_per_task')
        if overlap_value is None:
            overlap_value = getattr(project, 'maximum_annotations', 1)
        overlap_value = max(1, min(3, int(overlap_value)))
        
        # 批量创建Task对象
        tasks_to_create = []
        batch_size = 1000  # 每批创建1000个任务
        created_task_total = 0
        
        for file_info in files:
            try:
                task_data_batch = _build_task_data_batch_from_file(project, file_info, data_source)
                if not task_data_batch:
                    continue

                for draft in task_data_batch:
                    task_data = draft.get('data') if isinstance(draft, dict) else draft
                    predictions = draft.get('predictions') if isinstance(draft, dict) else []
                    if predictions:
                        _create_project_task_with_predictions(
                            project,
                            task_data,
                            predictions,
                            overlap_value,
                        )
                        created_task_total += 1
                        continue

                    tasks_to_create.append(
                        Task(
                            data=task_data,
                            project=project,
                            overlap=overlap_value,
                            is_labeled=False,
                            total_predictions=0,
                            total_annotations=0,
                            cancelled_annotations=0,
                            allow_skip=project.show_skip_button,
                        )
                    )
                    created_task_total += 1

                # 批量创建
                if len(tasks_to_create) >= batch_size:
                    Task.objects.bulk_create(tasks_to_create, ignore_conflicts=True)
                    logger.info(f"Created {len(tasks_to_create)} tasks for project {project_id}")
                    tasks_to_create = []

            except Exception as e:
                logger.error(f"Failed to create task for file {file_info.get('relative_path', '')}: {e}", exc_info=True)
                continue
        
        # 创建剩余的任务
        if tasks_to_create:
            Task.objects.bulk_create(tasks_to_create, ignore_conflicts=True)
            logger.info(f"Created {len(tasks_to_create)} tasks for project {project_id}")
        
        logger.info(
            f"Successfully synced files from dataset/data_source {config_id} to project {project_id}, "
            f"source_files={len(files)}, created_tasks={created_task_total}"
        )

        # 已有标注导入：在子任务创建完成后、进入预标注/标注中之前执行（不阻塞状态流转）
        try:
            _import_existing_annotations_if_enabled(project, user)
        except Exception:
            logger.exception(f"Import existing annotations failed for project {project_id}")
        
        # 检查是否开启预标注（小模型需等待服务就绪，仅真正失败时跳过预标注）
        if _should_pre_annotate(project):
            small_model_error = _wait_small_model_service_for_preannotate(project)
            if small_model_error:
                logger.error(
                    '[预标注] 项目 %s 小模型服务未就绪，跳过预标注: %s',
                    project_id,
                    small_model_error,
                )
                _transition_to_annotating(project, user)
            else:
                _transition_to_pre_annotating(project, user)
        else:
            # 未开启预标注，直接转换状态为ANNOTATING
            _transition_to_annotating(project, user)
        
    except Project.DoesNotExist:
        logger.error(f"Project {project_id} not found")
    except User.DoesNotExist:
        logger.error(f"User {user_id} not found")
    except Exception as e:
        logger.error(f"Failed to sync dataset files to project {project_id}: {e}", exc_info=True)
        # 即使失败，也尝试转换状态为ANNOTATING，避免任务卡在STARTING状态
        try:
            project = Project.objects.get(id=project_id)
            user = User.objects.get(id=user_id)
            CurrentContext.set_user(user)
            _transition_to_annotating(project, user)
        except Exception as e2:
            logger.error(f"Failed to transition to ANNOTATING after error: {e2}", exc_info=True)


def _transition_to_annotating(project: Project, user: User):
    """将项目状态转换为ANNOTATING"""
    try:
        is_fsm_enabled = StateManager._is_fsm_enabled(user=user)
        
        if not is_fsm_enabled:
            # FSM未启用，直接创建状态记录
            ProjectState.objects.create(
                project=project,
                state=ProjectStateChoices.ANNOTATING,
                previous_state=ProjectStateChoices.STARTING,
                transition_name='task_started_async',
                triggered_by=user,
                context_data={},
                reason='异步文件迁移完成，任务启动',
                organization_id=user.active_organization_id,
                created_by_id=project.created_by_id if project.created_by_id else None,
            )
        else:
            # FSM已启用，使用transition_state
            StateManager.transition_state(
                entity=project,
                new_state=ProjectStateChoices.ANNOTATING,
                transition_name='task_started_async',
                user=user,
                organization_id=user.active_organization_id,
                reason='异步文件迁移完成，任务启动',
                force_state_record=True
            )
        
        # 同步更新 project_status 字段
        from projects.choices import ProjectStatusChoices
        project.project_status = ProjectStatusChoices.ANNOTATING
        project.save(update_fields=['project_status'])
        logger.info(f"Project {project.id} project_status updated to ANNOTATING")
        
        # 清除缓存
        from fsm.state_manager import get_fsm_cache
        cache_key = StateManager.get_cache_key(project)
        fsm_cache = get_fsm_cache()
        fsm_cache.delete(cache_key)
        
        logger.info(f"Project {project.id} state transitioned to ANNOTATING")
        
    except Exception as e:
        logger.error(f"Failed to transition project {project.id} to ANNOTATING: {e}", exc_info=True)


def _should_pre_annotate(project: Project) -> bool:
    """判断项目是否需要进行预标注"""
    task_config = project.task_config or {}
    return normalize_bool(task_config.get('preannotation_enabled'), default=False)


def _wait_small_model_service_for_preannotate(project: Project) -> Optional[str]:
    """
    文件迁移完成后、进入预标注前：轮询等待小模型服务 /health 就绪。
    返回 None 表示可继续预标注；返回错误文案表示应跳过预标注。
    """
    task_config = project.task_config or {}
    if not normalize_bool(task_config.get('preannotation_small_model_enabled'), default=False):
        return None
    service_id = task_config.get('preannotation_small_model_service_id')
    if service_id in (None, ''):
        return None
    try:
        normalized_id = int(service_id)
    except (TypeError, ValueError):
        return '小模型服务 ID 无效'

    try:
        from model_services.models import ModelService
        from model_services.startup import kickoff_model_service_start, wait_for_model_service_ready
    except Exception as exc:
        logger.warning('[预标注] 无法加载 model_services 等待逻辑: %s', exc)
        return None

    service = ModelService.objects.filter(
        id=normalized_id,
        organization_id=project.organization_id,
    ).first()
    if not service:
        return '已选择的小模型服务不存在或不属于当前组织'

    kickoff_model_service_start(service, skip_preload=True)
    return wait_for_model_service_ready(
        normalized_id,
        project.organization_id,
        kickoff_if_stopped=False,
    )


def _transition_to_pre_annotating(project: Project, user: User):
    """
    将项目状态转换为预标注状态。
    
    步骤：
    1. 验证预标注配置和已保存提示词
    2. 将所有子任务的 pre_annotate_status 设置为 pending
    3. 更新项目状态为"预标注"
    4. 通知预标注服务开始处理
    """
    from pre_annotate.prompt_generator import validate_pre_annotate_config
    from tasks.choices import PreAnnotateStatusChoices
    
    try:
        # 1. 验证预标注配置
        error = validate_pre_annotate_config(project)
        if error:
            logger.error(f"[预标注] 项目 {project.id} 预标注配置验证失败: {error}")
            # 配置不完整，直接进入标注中状态
            _transition_to_annotating(project, user)
            return
        
        # 2. 启动阶段不再生成提示词；仅在启用大模型时要求已保存提示词
        task_config = project.task_config or {}
        llm_enabled = normalize_bool(task_config.get('preannotation_llm_enabled'), default=True)
        if llm_enabled and not (project.pre_annotate_system_prompt or '').strip():
            logger.error(f"[预标注] 项目 {project.id} 启用了大模型但未找到已保存的系统提示词，回退到标注中状态")
            _transition_to_annotating(project, user)
            return
        
        # 3. 将所有子任务的 pre_annotate_status 设置为 pending
        updated_count = Task.objects.filter(
            project_id=project.id,
        ).update(
            pre_annotate_status=PreAnnotateStatusChoices.PENDING,
        )
        logger.info(f"[预标注] 项目 {project.id} 已设置 {updated_count} 个子任务为待预标注")
        
        # 4. 更新项目状态为预标注
        from projects.choices import ProjectStatusChoices
        project.project_status = ProjectStatusChoices.PRE_ANNOTATING
        project.save(update_fields=['project_status'])
        
        # 5. 更新 FSM 状态
        try:
            is_fsm_enabled = StateManager._is_fsm_enabled(user=user)
            
            if not is_fsm_enabled:
                ProjectState.objects.create(
                    project=project,
                    state=ProjectStateChoices.PRE_ANNOTATING,
                    previous_state=ProjectStateChoices.STARTING,
                    transition_name='task_pre_annotating',
                    triggered_by=user,
                    context_data={},
                    reason='异步文件迁移完成，进入预标注状态',
                    organization_id=user.active_organization_id,
                    created_by_id=project.created_by_id if project.created_by_id else None,
                )
            else:
                StateManager.transition_state(
                    entity=project,
                    new_state=ProjectStateChoices.PRE_ANNOTATING,
                    transition_name='task_pre_annotating',
                    user=user,
                    organization_id=user.active_organization_id,
                    reason='异步文件迁移完成，进入预标注状态',
                    force_state_record=True,
                )
            
            # 清除缓存
            from fsm.state_manager import get_fsm_cache
            cache_key = StateManager.get_cache_key(project)
            fsm_cache = get_fsm_cache()
            fsm_cache.delete(cache_key)
            
        except Exception as e:
            logger.error(f"[预标注] 项目 {project.id} FSM 状态转换失败: {e}", exc_info=True)
        
        logger.info(f"[预标注] 项目 {project.id} 状态已切换为预标注")
        
        # 6. 通知预标注服务
        try:
            from pre_annotate.service import notify_new_project
            notify_new_project(project.id)
        except Exception as e:
            logger.warning(f"[预标注] 通知预标注服务失败（服务可能未启动，将在下次轮询时处理）: {e}")
        
    except Exception as e:
        logger.error(f"[预标注] 项目 {project.id} 进入预标注状态失败: {e}", exc_info=True)
        # 异常时回退到标注中状态
        _transition_to_annotating(project, user)
