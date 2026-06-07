"""Passive API ingestion for 数据接口接入 data sources."""
import base64
import binascii
import json
import logging
import os
import re
import uuid
from typing import Any, Dict, List, Optional, Tuple

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from .local_storage_access import (
    ensure_data_source_scoped_relative_path,
    extract_relative_path,
    format_data_source_local_uri,
    format_local_storage_path,
    is_local_storage_path,
)
from .models import DataSource, DataSourceFile

logger = logging.getLogger(__name__)

PREANNOTATION_FORMATS = ('native_json', 'coco', 'yolo', 'voc')
MAX_INLINE_IMAGE_BYTES = 20 * 1024 * 1024
_DATA_URL_RE = re.compile(r'^data:image/([\w+.-]+);base64,(.+)$', re.IGNORECASE | re.DOTALL)
_FILENAME_SAFE_RE = re.compile(r'[^\w.\-]+', re.UNICODE)

ANNOTATION_TEMPLATES = (
    'object_detection',
    'image_classification',
    'semantic_segmentation',
    'instance_segmentation',
    'keypoint_detection',
)

ANNOTATION_TEMPLATE_LABELS = {
    'object_detection': '目标检测（边界框）',
    'image_classification': '图像分类',
    'semantic_segmentation': '语义分割（多边形）',
    'instance_segmentation': '实例分割（画笔）',
    'keypoint_detection': '关键点检测',
}


def _coerce_has_preannotation(config: Optional[Dict[str, Any]]) -> bool:
    config = config or {}
    if 'has_preannotation' in config:
        return bool(config.get('has_preannotation'))
    return bool(str(config.get('preannotation_format') or '').strip())


def ensure_ingest_token(config: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    config = dict(config or {})
    if not config.get('ingest_token'):
        config['ingest_token'] = uuid.uuid4().hex
    return config


def build_ingest_url(request, ingest_token: str) -> str:
    base = request.build_absolute_uri('/').rstrip('/')
    return f'{base}/api/data-sources/ingest/{ingest_token}/'


def test_api_interface_connection(config: Dict[str, Any]) -> Dict[str, Any]:
    config = ensure_ingest_token(config)
    if _coerce_has_preannotation(config):
        fmt = str(config.get('preannotation_format') or 'native_json').strip()
        if fmt not in PREANNOTATION_FORMATS:
            return {'success': False, 'error': f'不支持的预标注格式: {fmt}'}
        if fmt == 'native_json':
            template = str(config.get('annotation_template') or '').strip()
            if template not in ANNOTATION_TEMPLATES:
                return {'success': False, 'error': '请选择标注模板类型'}
    return {
        'success': True,
        'message': '数据接口已就绪，可通过 HTTP POST 推送数据',
    }


def _data_only_example() -> Dict[str, Any]:
    return {
        'tasks': [
            {
                'data': {'image': 'https://example.com/images/001.jpg'},
            }
        ]
    }


def _native_result_item(annotation_template: str) -> Dict[str, Any]:
    if annotation_template == 'image_classification':
        return {
            'from_name': 'choice',
            'to_name': 'image',
            'type': 'choices',
            'value': {'choices': ['Cat']},
        }
    if annotation_template == 'semantic_segmentation':
        return {
            'from_name': 'label',
            'to_name': 'image',
            'type': 'polygonlabels',
            'value': {
                'points': [[12.5, 18.3], [42.7, 18.3], [42.7, 60.4], [12.5, 60.4]],
                'polygonlabels': ['Road'],
            },
        }
    if annotation_template == 'instance_segmentation':
        return {
            'from_name': 'label',
            'to_name': 'image',
            'type': 'brushlabels',
            'value': {
                'points': [[12.3, 20.1], [36.8, 21.5], [35.4, 48.2], [13.2, 47.7]],
                'brushlabels': ['Person'],
            },
        }
    if annotation_template == 'keypoint_detection':
        return {
            'from_name': 'label',
            'to_name': 'image',
            'type': 'keypointlabels',
            'value': {
                'x': 45.2,
                'y': 38.6,
                'width': 1.2,
                'keypointlabels': ['nose'],
            },
        }
    return {
        'from_name': 'label',
        'to_name': 'image',
        'type': 'rectanglelabels',
        'value': {
            'x': 12.5,
            'y': 18.3,
            'width': 35.2,
            'height': 42.1,
            'rectanglelabels': ['Cat'],
        },
    }


def _inline_image_data_example() -> Dict[str, Any]:
    return {
        'image_base64': '<JPEG Base64 字符串，或 data:image/jpeg;base64,...>',
        'image_filename': 'crop_001.jpg',
    }


def _native_json_example(annotation_template: str) -> Dict[str, Any]:
    template = (annotation_template or 'object_detection').strip()
    if template not in ANNOTATION_TEMPLATES:
        template = 'object_detection'
    result_item = _native_result_item(template)
    data = (
        _inline_image_data_example()
        if template == 'image_classification'
        else {'image': 'https://example.com/images/001.jpg'}
    )
    return {
        'tasks': [
            {
                'data': data,
                'predictions': [
                    {
                        'result': [result_item],
                        'score': 0.92,
                    }
                ],
            }
        ]
    }


def build_example_payload(
    preannotation_format: str = 'native_json',
    has_preannotation: bool = True,
    annotation_template: str = 'object_detection',
) -> Any:
    if not has_preannotation:
        return _data_only_example()

    fmt = (preannotation_format or 'native_json').strip()
    template = (annotation_template or 'object_detection').strip()
    if fmt == 'native_json':
        return _native_json_example(template)
    if fmt == 'coco':
        return {
            'tasks': [
                {
                    'data': {'image': 'https://example.com/images/001.jpg'},
                    'annotations': [
                        {
                            'result': [],
                            'ground_truth': False,
                        }
                    ],
                    'meta': {
                        'format': 'coco',
                        'annotation_template': template,
                        'note': '请按 COCO 导出结构填充 categories/images/annotations',
                    },
                }
            ]
        }
    if fmt == 'yolo':
        item = _native_result_item(template)
        return {
            'tasks': [
                {
                    'data': {'image': 'local-storage://data-sources/1/ingest/sample.jpg'},
                    'predictions': [
                        {
                            'result': [item] if item['type'] == 'rectanglelabels' else [],
                            'score': 0.95,
                        }
                    ],
                    'meta': {
                        'format': 'yolo',
                        'annotation_template': template,
                        'note': 'YOLO txt 需先转换为 Label Studio 任务 JSON',
                    },
                }
            ]
        }
    if fmt == 'voc':
        return {
            'tasks': [
                {
                    'data': {'image': 'https://example.com/images/001.jpg'},
                    'meta': {
                        'format': 'voc',
                        'annotation_template': template,
                        'note': 'Pascal VOC XML 需先转换为 Label Studio 任务 JSON',
                    },
                }
            ]
        }
    return _native_json_example(template)


def _normalize_native_tasks(body: Any) -> List[Dict[str, Any]]:
    from datasets.api import _normalize_import_tasks

    if isinstance(body, dict) and 'tasks' in body:
        tasks = body['tasks']
    else:
        tasks = body
    return _normalize_import_tasks(tasks)


def _task_has_preannotation_fields(task: Dict[str, Any]) -> bool:
    for key in ('predictions', 'annotations', 'completions'):
        value = task.get(key)
        if value:
            return True
    return False


def normalize_ingest_body(
    body: Any,
    preannotation_format: str,
    has_preannotation: Optional[bool] = None,
    annotation_template: Optional[str] = None,
) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    fmt = (preannotation_format or 'native_json').strip()
    if has_preannotation is None:
        has_preannotation = fmt != 'native_json' or bool(annotation_template)
    meta: Dict[str, Any] = {
        'format': fmt,
        'has_preannotation': bool(has_preannotation),
    }
    if annotation_template:
        meta['annotation_template'] = annotation_template

    if fmt == 'native_json':
        tasks = _normalize_native_tasks(body)
        if not has_preannotation:
            for task in tasks:
                if _task_has_preannotation_fields(task):
                    raise ValueError('当前数据源未启用预标注，任务中不应包含 predictions/annotations')
        elif annotation_template and annotation_template in ANNOTATION_TEMPLATES:
            expected_type = {
                'object_detection': 'rectanglelabels',
                'image_classification': 'choices',
                'semantic_segmentation': 'polygonlabels',
                'instance_segmentation': 'brushlabels',
                'keypoint_detection': 'keypointlabels',
            }.get(annotation_template)
            if expected_type:
                for index, task in enumerate(tasks):
                    for pred in task.get('predictions') or []:
                        for item in pred.get('result') or []:
                            if item.get('type') and item.get('type') != expected_type:
                                raise ValueError(
                                    f'tasks[{index}] 预标注类型与模板不匹配，期望 {expected_type}'
                                )
        meta['normalized'] = True
        return tasks, meta

    if isinstance(body, dict) and 'tasks' in body:
        raw_tasks = body['tasks']
    elif isinstance(body, list):
        raw_tasks = body
    elif isinstance(body, dict):
        raw_tasks = [body]
    else:
        raise ValueError('请求体必须是 JSON 对象或数组')
    if not isinstance(raw_tasks, list):
        raise ValueError('tasks 字段必须是数组')
    wrapped = []
    for index, item in enumerate(raw_tasks):
        if not isinstance(item, dict):
            raise ValueError(f'tasks[{index}] 必须是对象')
        wrapped.append({'data': item, 'meta': {'ingest_format': fmt, 'raw': item}})
    meta['normalized'] = False
    return wrapped, meta


def is_ingest_batch_relative_path(relative_path: str) -> bool:
    """Whether ``relative_path`` points to an api_interface ingest batch JSON file."""
    rel = str(relative_path or '').strip().replace('\\', '/')
    if is_local_storage_path(rel):
        rel = extract_relative_path(rel)
    rel = rel.lstrip('/')
    if rel.startswith('data-sources/'):
        parts = rel.split('/', 2)
        rel = parts[2] if len(parts) > 2 else ''
    return rel.startswith('ingest/batch_') and rel.endswith('.json')


def is_ingest_image_index_path(relative_path: str) -> bool:
    """Standalone image rows under ingest/images/ (indexed for audit, not task files)."""
    rel = str(relative_path or '').strip().replace('\\', '/')
    if is_local_storage_path(rel):
        rel = extract_relative_path(rel)
    rel = rel.lstrip('/')
    if rel.startswith('data-sources/'):
        parts = rel.split('/', 2)
        rel = parts[2] if len(parts) > 2 else ''
    return rel.startswith('ingest/images/')


def load_ingest_batch_tasks(data_source_id: int, relative_path: str) -> List[Dict[str, Any]]:
    """Read ``tasks`` array from ``ingest/batch_*.json`` on disk."""
    scoped = ensure_data_source_scoped_relative_path(data_source_id, relative_path)
    abs_path = os.path.join(settings.DATA_ROOT_DIR, scoped)
    if not os.path.isfile(abs_path):
        raise FileNotFoundError(f'ingest 批次文件不存在: {scoped}')
    with open(abs_path, 'r', encoding='utf-8') as handle:
        payload = json.load(handle)
    if isinstance(payload, dict) and 'tasks' in payload:
        tasks = payload.get('tasks')
        return tasks if isinstance(tasks, list) else []
    if isinstance(payload, list):
        return payload
    return []


def normalize_ingest_task_image_uri(data_source_id: int, image_value: str) -> str:
    """Ensure task ``data.image`` is a resolvable local-storage or HTTP URL."""
    raw = str(image_value or '').strip()
    if not raw or raw.startswith(('http://', 'https://')):
        return raw
    if is_local_storage_path(raw):
        rel = extract_relative_path(raw)
        if rel.startswith('data-sources/'):
            return format_local_storage_path(rel)
        return format_data_source_local_uri(data_source_id, rel)
    return format_data_source_local_uri(data_source_id, raw)


def expand_ingest_batch_for_project(
    data_source: DataSource,
    file_info: Dict[str, Any],
) -> List[Dict[str, Any]]:
    """
    Expand one ingest batch JSON into project task drafts.

    Each draft: ``{'data': <task.data>, 'predictions': [...]}``.
    """
    relative_path = str(file_info.get('relative_path') or '').strip()
    if is_local_storage_path(relative_path):
        relative_path = extract_relative_path(relative_path)
    if relative_path.startswith('data-sources/'):
        parts = relative_path.split('/', 2)
        if len(parts) > 2:
            relative_path = parts[2]

    raw_tasks = load_ingest_batch_tasks(data_source.id, relative_path)
    drafts: List[Dict[str, Any]] = []
    for ingest_task in raw_tasks:
        if not isinstance(ingest_task, dict):
            continue
        data = dict(ingest_task.get('data') or {})
        data.pop('image_base64', None)
        data.pop('image_filename', None)
        data.pop('image_format', None)

        image_uri = ''
        if data.get('image'):
            image_uri = normalize_ingest_task_image_uri(data_source.id, str(data['image']))
            data['image'] = image_uri

        if not image_uri and not data:
            continue

        task_data = dict(data)
        if image_uri:
            task_data.setdefault('data_file', image_uri)

        predictions = ingest_task.get('predictions')
        if predictions is None:
            predictions = []
        elif not isinstance(predictions, list):
            predictions = []

        drafts.append({'data': task_data, 'predictions': predictions})
    return drafts


def _ingest_storage_dir(data_source_id: int) -> str:
    root = os.path.join(settings.DATA_ROOT_DIR, 'data-sources', str(data_source_id), 'ingest')
    os.makedirs(root, exist_ok=True)
    return root


def _normalize_image_ext(fmt: Optional[str], fallback: str = 'jpg') -> str:
    ext = str(fmt or fallback).strip().lstrip('.').lower()
    if ext in ('jpeg', 'jpe'):
        return 'jpg'
    if ext in ('jpg', 'png', 'webp', 'bmp', 'gif'):
        return ext
    return fallback


def _safe_ingest_filename(filename: Optional[str], task_index: int, ext: str) -> str:
    base = str(filename or '').strip()
    if base:
        base = os.path.basename(base.replace('\\', '/'))
        base = _FILENAME_SAFE_RE.sub('_', base).strip('._') or f'crop_{task_index}'
        if '.' not in base:
            base = f'{base}.{ext}'
        return base[:160]
    return f'crop_{task_index}_{uuid.uuid4().hex[:8]}.{ext}'


def decode_image_base64(raw: str, image_format: Optional[str] = None) -> Tuple[bytes, str]:
    """Decode base64 image payload; returns (bytes, file extension without dot)."""
    text = str(raw or '').strip()
    if not text:
        raise ValueError('image_base64 为空')

    ext = _normalize_image_ext(image_format, 'jpg')
    payload = text
    match = _DATA_URL_RE.match(text)
    if match:
        ext = _normalize_image_ext(match.group(1), ext)
        payload = match.group(2).strip()

    try:
        data = base64.b64decode(payload, validate=True)
    except (binascii.Error, ValueError):
        data = base64.b64decode(payload)

    if not data:
        raise ValueError('图片解码后为空')
    if len(data) > MAX_INLINE_IMAGE_BYTES:
        raise ValueError(f'单张图片不得超过 {MAX_INLINE_IMAGE_BYTES // (1024 * 1024)}MB')
    return data, ext


def persist_inline_task_images(
    data_source_id: int,
    tasks: List[Dict[str, Any]],
    images_batch_dir: str,
) -> List[str]:
    """
    Decode tasks[].data.image_base64 (or data:image/... in data.image) and write under
    data-sources/{id}/{images_batch_dir}/. Mutates tasks in place; returns relative paths saved.
    """
    saved_paths: List[str] = []
    errors: List[str] = []

    for index, task in enumerate(tasks):
        if not isinstance(task, dict):
            continue
        data = task.get('data')
        if not isinstance(data, dict):
            continue

        raw_b64 = data.pop('image_base64', None)
        filename = data.pop('image_filename', None)
        image_format = data.pop('image_format', None)
        image_val = data.get('image')

        if not raw_b64 and isinstance(image_val, str) and image_val.strip().lower().startswith('data:image'):
            raw_b64 = image_val.strip()
            data.pop('image', None)

        if not raw_b64:
            continue

        if data.get('image') and str(data.get('image')).strip():
            errors.append(f'tasks[{index}] 不可同时提供 image_base64 与 image URL')
            continue

        try:
            blob, ext = decode_image_base64(raw_b64, image_format=image_format)
            safe_name = _safe_ingest_filename(filename, index, ext)
            relative_path = f'{images_batch_dir}/{safe_name}'.replace('\\', '/')
            abs_path = os.path.join(
                settings.DATA_ROOT_DIR,
                'data-sources',
                str(int(data_source_id)),
                images_batch_dir,
                safe_name,
            )
            os.makedirs(os.path.dirname(abs_path), exist_ok=True)
            with open(abs_path, 'wb') as handle:
                handle.write(blob)
            storage_uri = format_data_source_local_uri(int(data_source_id), relative_path)
            data['image'] = storage_uri
            saved_paths.append(relative_path)
        except Exception as exc:
            errors.append(f'tasks[{index}]: {exc}')

    if errors:
        raise ValueError('; '.join(errors[:8]))
    return saved_paths


def ingest_payload(data_source: DataSource, body: Any) -> Dict[str, Any]:
    config = data_source.get_decrypted_config() or {}
    has_pre = _coerce_has_preannotation(config)
    fmt = str(config.get('preannotation_format') or 'native_json').strip() if has_pre else 'native_json'
    template = str(config.get('annotation_template') or '').strip() or None
    tasks, meta = normalize_ingest_body(
        body,
        fmt,
        has_preannotation=has_pre,
        annotation_template=template,
    )

    storage_dir = _ingest_storage_dir(data_source.id)
    batch_id = timezone.now().strftime('%Y%m%d%H%M%S') + '_' + uuid.uuid4().hex[:8]
    images_batch_dir = f'ingest/images/{batch_id}'
    image_relative_paths = persist_inline_task_images(
        data_source.id,
        tasks,
        images_batch_dir,
    )
    meta['inline_images_saved'] = len(image_relative_paths)
    if image_relative_paths:
        meta['images_batch_dir'] = images_batch_dir

    filename = f'batch_{batch_id}.json'
    abs_path = os.path.join(storage_dir, filename)
    payload = {'tasks': tasks, 'ingest_meta': meta, 'ingested_at': timezone.now().isoformat()}
    with open(abs_path, 'w', encoding='utf-8') as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)

    relative_path = f'ingest/{filename}'
    file_type = 'json'

    with transaction.atomic():
        for image_rel in image_relative_paths:
            ext = os.path.splitext(image_rel)[1].lstrip('.').lower() or 'jpg'
            DataSourceFile.objects.update_or_create(
                data_source=data_source,
                relative_path=image_rel,
                defaults={'file_type': ext},
            )
        DataSourceFile.objects.update_or_create(
            data_source=data_source,
            relative_path=relative_path,
            defaults={'file_type': file_type},
        )
        count = DataSourceFile.objects.filter(data_source=data_source).count()
        data_source.data_count = count
        if data_source.enable_status != DataSource.EnableStatus.ENABLED:
            data_source.enable_status = DataSource.EnableStatus.ENABLED
            data_source.is_enabled = True
        if data_source.connection_status != DataSource.ConnectionStatus.SUCCESS:
            data_source.connection_status = DataSource.ConnectionStatus.SUCCESS
        data_source.save(
            update_fields=['data_count', 'enable_status', 'is_enabled', 'connection_status', 'updated_at']
        )

    logger.info(
        'api_interface ingest: data_source=%s tasks=%s file=%s images=%s',
        data_source.id,
        len(tasks),
        relative_path,
        len(image_relative_paths),
    )
    return {
        'success': True,
        'task_count': len(tasks),
        'image_count': len(image_relative_paths),
        'relative_path': relative_path,
        'data_count': data_source.data_count,
    }
