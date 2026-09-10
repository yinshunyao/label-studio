"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.

任务中心API - 支持不同角色查看任务列表
"""
from django.db import transaction
from django.db.models import Count, Exists, OuterRef, Q
from django.http import HttpResponse
from django_filters.rest_framework import CharFilter, DjangoFilterBackend, FilterSet
from drf_spectacular.utils import extend_schema, OpenApiResponse
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

import copy
import csv
from datetime import datetime
import io
import json
import logging
import os
import pathlib
import re
import shutil
import tempfile
import time
import xml.etree.ElementTree as ET
from urllib.parse import quote
import yaml
import zipfile
from xml.dom import minidom

from core.permissions import all_permissions, ViewClassPermission
from core.utils.common import get_attr_or_item, temporary_disconnect_all_signals
from core.utils.io import get_annotation_templates_dir, read_yaml
from projects.api import ProjectListPagination, read_templates_and_groups, read_templates_and_groups_for_management
from projects.models import Project, ProjectMember
from projects.serializers import ProjectSerializer, TaskConfigSerializer
from pre_annotate.config_utils import normalize_bool
from users.models import User

logger = logging.getLogger(__name__)
# 见 core/settings/label_studio.py：生产环境 LOG_LEVEL 默认 WARNING，本 logger 单独落盘便于智能生成排障
_label_config_smart_generate_log = logging.getLogger('labelstudio.label_config_smart_generate')

SUPPORTED_CODE_GEN_CATEGORIES = {'image', 'audio', 'video', 'table', 'structure', 'media', 'text'}
SUPPORTED_TIME_SERIES_DATA_STRUCTURES = {'time_series', 'time_series_multi'}
IMAGE_FILE_EXTENSIONS = {'.jpg', '.jpeg', '.png', '.webp', '.bmp', '.gif', '.tiff', '.tif'}
AUDIO_FILE_EXTENSIONS = {'.mp3', '.wav', '.flac', '.m4a', '.aac', '.ogg', '.wma'}
VIDEO_FILE_EXTENSIONS = {'.mp4', '.webm', '.avi', '.mov', '.mkv', '.m4v', '.wmv', '.flv'}
POINT_CLOUD_FILE_EXTENSIONS = {'.xyz', '.pts', '.ply', '.pcd', '.las', '.laz'}
BIM_MODEL_FILE_EXTENSIONS = {
    '.ifc', '.ifczip', '.ifcxml', '.obj', '.glb', '.gltf', '.rvt', '.rfa', '.nwd', '.nwc', '.fbx', '.dae', '.3dm', '.skp'
}
STRUCTURED_SAMPLE_MAX_CHARS = 5 * 1024
TEXT_INFO_SAMPLE_MAX_CHARS = 5 * 1024
TEXT_INFO_FILE_EXTENSIONS = {
    '.txt', '.md', '.markdown', '.log', '.json', '.jsonl', '.pdf',
    '.py', '.js', '.jsx', '.ts', '.tsx', '.java', '.go', '.rs', '.cpp', '.c', '.h', '.hpp',
    '.css', '.scss', '.less', '.xml', '.yaml', '.yml', '.sql', '.sh',
}
TEXT_CODE_LANGUAGE_BY_SUFFIX = {
    '.py': 'python',
    '.js': 'javascript',
    '.jsx': 'javascript',
    '.ts': 'typescript',
    '.tsx': 'typescript',
    '.java': 'java',
    '.go': 'go',
    '.rs': 'rust',
    '.cpp': 'cpp',
    '.c': 'c',
    '.h': 'c',
    '.hpp': 'cpp',
    '.css': 'css',
    '.scss': 'scss',
    '.less': 'less',
    '.xml': 'xml',
    '.yaml': 'yaml',
    '.yml': 'yaml',
    '.sql': 'sql',
    '.sh': 'bash',
}


def _normalize_file_type(file_type: str) -> str:
    value = str(file_type or '').strip().lower()
    if not value:
        return ''
    if value.startswith('.'):
        return value
    return f'.{value}'


def _read_sample_file_text(data_source, relative_path: str, normalized_path: str, storage_type: str) -> str:
    """Read file content as text from any storage type for sample/preview purposes.

    Returns empty string on failure so callers can simply check ``if not text``.
    """
    if storage_type in {'local', 'client'}:
        from data_sources.local_storage_access import read_file
        return read_file(normalized_path, mode='r')

    if storage_type == 'minio':
        from data_sources.utils import _read_minio_object_bytes
        raw = _read_minio_object_bytes(data_source, relative_path)
        if raw is None:
            return ''
        return raw.decode('utf-8-sig', errors='ignore')

    if storage_type == 'sftp':
        from data_sources.utils import _read_sftp_file_bytes
        raw = _read_sftp_file_bytes(data_source, relative_path)
        if raw is None:
            return ''
        return raw.decode('utf-8-sig', errors='ignore')

    if storage_type == 'ftp':
        from data_sources.utils import _read_ftp_file_bytes
        raw = _read_ftp_file_bytes(data_source, relative_path)
        if raw is None:
            return ''
        return raw.decode('utf-8-sig', errors='ignore')

    if storage_type == 'http':
        import requests as http_requests
        try:
            resp = http_requests.get(normalized_path, timeout=30)
            resp.raise_for_status()
            return resp.text
        except Exception:
            return ''

    return ''


def _normalize_preview_path(data_source, relative_path: str):
    """Normalize preview path and storage_type by data source storage type.

    Returns (normalized_path, storage_type_tag).
    When the relative_path is already a full HTTP(S) URL (e.g. files imported
    from an external server), storage_type_tag is returned as ``'http'`` so
    that the caller can use the URL directly instead of routing through the
    local-storage preview API.
    """
    if not data_source or not relative_path:
        return '', ''

    storage_type = str(getattr(data_source, 'storage_type', '') or '').strip().lower()
    raw_path = str(relative_path or '').strip()
    if not raw_path:
        return '', ''

    if raw_path.startswith(('http://', 'https://')):
        return raw_path, 'http'

    if storage_type == 'minio':
        from data_sources.utils import extract_minio_object_path, format_minio_storage_path

        object_path = extract_minio_object_path(raw_path, data_source_id=getattr(data_source, 'id', None))
        if not object_path:
            return '', ''
        return format_minio_storage_path(data_source.id, object_path), 'minio'

    if storage_type == 'sftp':
        from data_sources.utils import format_sftp_storage_path, extract_sftp_file_path

        file_path = extract_sftp_file_path(raw_path, data_source_id=getattr(data_source, 'id', None))
        if not file_path:
            file_path = raw_path.strip().lstrip('/')
        if not file_path:
            return '', ''
        return format_sftp_storage_path(data_source.id, file_path), 'sftp'

    if storage_type == 'ftp':
        from data_sources.utils import format_ftp_storage_path, extract_ftp_file_path

        file_path = extract_ftp_file_path(raw_path, data_source_id=getattr(data_source, 'id', None))
        if not file_path:
            file_path = raw_path.strip().lstrip('/')
        if not file_path:
            return '', ''
        return format_ftp_storage_path(data_source.id, file_path), 'ftp'

    from data_sources.local_storage_access import (
        ensure_data_source_scoped_relative_path,
        format_local_storage_path,
    )

    data_source_id = getattr(data_source, 'id', None)
    if storage_type in {'client', 'api_interface'} and data_source_id:
        scoped = ensure_data_source_scoped_relative_path(data_source_id, raw_path)
        normalized_path = format_local_storage_path(scoped) if scoped else ''
    else:
        normalized_path = format_local_storage_path(raw_path)
    if not normalized_path:
        return '', ''
    if storage_type == 'api_interface':
        normalized_storage = 'local'
    elif storage_type in {'local', 'client'}:
        normalized_storage = storage_type
    else:
        normalized_storage = 'client'
    return normalized_path, normalized_storage


def _is_supported_for_label_code_generation(data_source):
    if not data_source:
        return False, '数据源不存在'

    category = str(getattr(data_source, 'category', '') or '').strip().lower()
    data_structure = str(getattr(data_source, 'data_structure', '') or '').strip().lower()

    if data_structure in SUPPORTED_TIME_SERIES_DATA_STRUCTURES:
        return True, ''
    if category not in SUPPORTED_CODE_GEN_CATEGORIES:
        return False, '当前数据类型暂不支持代码智能生成，仅支持图像/音频/视频、文本、结构化和时间序列数据'
    return True, ''


def _infer_text_render_type(file_suffix: str) -> str:
    normalized = str(file_suffix or '').strip().lower()
    if normalized in {'.pdf'}:
        return 'pdf'
    if normalized in {'.md', '.markdown'}:
        return 'markdown'
    if normalized in TEXT_CODE_LANGUAGE_BY_SUFFIX:
        return 'code'
    return 'plain_text'


def _infer_code_language(file_suffix: str) -> str:
    normalized = str(file_suffix or '').strip().lower()
    return TEXT_CODE_LANGUAGE_BY_SUFFIX.get(normalized, 'text')


def _build_preview_url(data_source_id: int, normalized_path: str, storage_type: str) -> str:
    encoded_path = quote(normalized_path, safe='')
    normalized_storage = storage_type if storage_type in {'local', 'client', 'minio', 'sftp', 'ftp'} else 'client'
    return (
        f'/api/data-sources/files/preview?path={encoded_path}'
        f'&storage_type={normalized_storage}&data_source_id={data_source_id}'
    )


def _build_media_interface_schema(media_type: str) -> dict:
    normalized_type = str(media_type or '').strip().lower()
    media_key = normalized_type if normalized_type in {'image', 'audio', 'video', 'point_cloud'} else 'media'
    return {
        'task_data': {
            f'${media_key}': 'string (可访问媒体URL)',
        },
        'notes': '大模型生成代码时仅可参考媒体类型与接口结构，不可假设能访问媒体内容本体',
    }


def _list_media_sample_candidates(data_source, *, limit: int = 100):
    from data_sources.models import DataSourceFile
    from data_sources.utils import list_storage_files

    scanned_records = (
        DataSourceFile.objects.filter(data_source=data_source)
        .order_by('relative_path')
        .only('relative_path', 'file_type')[:limit]
    )

    candidates = []
    for record in scanned_records:
        candidates.append(
            {
                'relative_path': record.relative_path or '',
                'file_type': record.file_type or '',
                'name': pathlib.Path(record.relative_path or '').name,
            }
        )

    if candidates:
        return candidates

    storage_result = list_storage_files(data_source, limit=limit, recursive=True)
    if storage_result.get('success'):
        for item in storage_result.get('files') or []:
            if not isinstance(item, dict):
                continue
            candidates.append(
                {
                    'relative_path': item.get('relative_path') or item.get('path') or '',
                    'file_type': item.get('file_type') or pathlib.Path(item.get('name') or '').suffix,
                    'name': item.get('name') or '',
                }
            )
    return candidates


def _infer_media_type_from_suffix(suffix: str) -> str:
    normalized = _normalize_file_type(suffix)
    if not normalized:
        return ''
    if normalized in VIDEO_FILE_EXTENSIONS:
        return 'video'
    if normalized in AUDIO_FILE_EXTENSIONS:
        return 'audio'
    if normalized in IMAGE_FILE_EXTENSIONS:
        return 'image'
    if normalized in POINT_CLOUD_FILE_EXTENSIONS:
        return 'point_cloud'
    return ''


def _detect_media_type_from_source(data_source) -> str:
    for item in _list_media_sample_candidates(data_source, limit=100):
        relative_path = item.get('relative_path') or ''
        if not relative_path:
            continue
        suffix = _normalize_file_type(item.get('file_type') or '') or pathlib.Path(relative_path).suffix.lower()
        media_type = _infer_media_type_from_suffix(suffix)
        if media_type:
            return media_type
    return ''


def _load_single_media_sample(data_source, *, media_type: str, allowed_extensions: set[str]):
    candidates = _list_media_sample_candidates(data_source, limit=50)

    for item in candidates:
        relative_path = item.get('relative_path') or ''
        if not relative_path:
            continue
        display_name = item.get('name') or pathlib.Path(relative_path).name or f'sample-{media_type}'
        suffix = _normalize_file_type(item.get('file_type') or '') or pathlib.Path(relative_path).suffix.lower()
        if suffix not in allowed_extensions:
            continue

        normalized_path, preview_storage_type = _normalize_preview_path(data_source, relative_path)
        if not normalized_path or not preview_storage_type:
            continue

        if preview_storage_type == 'http':
            preview_url = normalized_path
        else:
            preview_url = _build_preview_url(data_source.id, normalized_path, preview_storage_type)
        preview_hints = (
            {
                'viewer_adapter': 'potree-react',
                'mode': 'readonly',
                'supported_formats': ['xyz', 'pts', 'ply', 'pcd', 'las', 'laz'],
            }
            if media_type == 'point_cloud'
            else {}
        )
        return {
            'type': media_type,
            'items': [
                {
                    'name': display_name,
                    'preview_url': preview_url,
                    'relative_path': relative_path,
                    'media_type': media_type,
                    'preview_hints': preview_hints,
                }
            ],
            'media_type': media_type,
            'model_sample_payload': {
                'media_type': media_type,
                'interface_schema': _build_media_interface_schema(media_type),
                'sample_file_name': display_name,
                'sample_file_suffix': suffix,
                'preview_url': preview_url,
                'preview_hints': preview_hints,
            },
        }

    return {
        'type': media_type,
        'items': [],
        'media_type': media_type,
        'model_sample_payload': {
            'media_type': media_type,
            'interface_schema': _build_media_interface_schema(media_type),
            'sample_file_name': '',
            'sample_file_suffix': '',
            'preview_url': '',
            'preview_hints': {},
        },
    }


def _load_image_sample(data_source):
    return _load_single_media_sample(data_source, media_type='image', allowed_extensions=IMAGE_FILE_EXTENSIONS)


def _load_audio_sample(data_source):
    return _load_single_media_sample(data_source, media_type='audio', allowed_extensions=AUDIO_FILE_EXTENSIONS)


def _load_video_sample(data_source):
    return _load_single_media_sample(data_source, media_type='video', allowed_extensions=VIDEO_FILE_EXTENSIONS)


def _load_point_cloud_sample(data_source):
    return _load_single_media_sample(
        data_source,
        media_type='point_cloud',
        allowed_extensions=POINT_CLOUD_FILE_EXTENSIONS,
    )


def _load_bim_model_sample(data_source):
    sample = _load_single_media_sample(
        data_source,
        media_type='point_cloud',
        allowed_extensions=BIM_MODEL_FILE_EXTENSIONS,
    )

    preview_hints = {
        'viewer_adapter': 'blackhole-bim-preview',
        'mode': 'readonly',
        'supported_formats': [ext.lstrip('.') for ext in sorted(BIM_MODEL_FILE_EXTENSIONS)],
    }

    if isinstance(sample, dict):
        items = sample.get('items')
        if isinstance(items, list):
            for item in items:
                if isinstance(item, dict):
                    item['preview_hints'] = preview_hints

        model_payload = sample.get('model_sample_payload')
        if isinstance(model_payload, dict):
            model_payload['interface_schema'] = {
                'task_data': {
                    '$bim_model': 'string (可访问 BIM 模型 URL)',
                },
                'notes': 'BIM 模板预览使用 $bim_model 字段驱动 <BIMModel value=\"$bim_model\">',
            }
            model_payload['preview_hints'] = preview_hints

    return sample


def _extract_records_from_json(data):
    if isinstance(data, list):
        return data[:2]
    if isinstance(data, dict):
        for key in ('data', 'results', 'items', 'records'):
            value = data.get(key)
            if isinstance(value, list):
                return value[:2]
        return [data]
    return []


def _extract_records_from_delimited_text(raw_text: str, *, delimiter: str = ',', max_rows: int = 2):
    rows = []
    reader = csv.DictReader(io.StringIO(raw_text), delimiter=delimiter)
    for row in reader:
        if not isinstance(row, dict):
            continue
        if not any(str(value or '').strip() for value in row.values()):
            continue
        rows.append(row)
        if len(rows) >= max_rows:
            break
    return rows


def _build_time_series_interface_schema(sample_rows):
    first_row = sample_rows[0] if isinstance(sample_rows, list) and sample_rows else {}
    if not isinstance(first_row, dict):
        first_row = {}

    field_names = [str(key) for key in first_row.keys() if str(key).strip()]
    lowered_fields = {name.lower(): name for name in field_names}
    default_time_candidates = ['time', 'timestamp', 'datetime', 'date', 'ts']
    time_column = ''
    for candidate in default_time_candidates:
        if candidate in lowered_fields:
            time_column = lowered_fields[candidate]
            break
    if not time_column and field_names:
        time_column = field_names[0]

    value_columns = [name for name in field_names if name != time_column]

    return {
        'task_data': {
            '$csv': 'string (时间序列文件URL)',
        },
        'series_hint': {
            'time_column': time_column,
            'value_columns': value_columns,
            'detected_fields': field_names,
        },
        'notes': '时间序列样例仅发送前两条记录和文件头部内容，不发送原始文件本体',
    }


def _load_structured_sample(data_source):
    from data_sources.models import DataSourceFile
    from data_sources.utils import list_storage_files, parse_structured_task_data

    scanned_records = (
        DataSourceFile.objects.filter(data_source=data_source)
        .order_by('relative_path')
        .only('relative_path', 'file_type')[:100]
    )

    candidates = []
    for record in scanned_records:
        candidates.append(
            {
                'relative_path': record.relative_path or '',
                'file_type': record.file_type or '',
            }
        )

    if not candidates:
        # 当扫描表无数据时，实时向数据源拉取文件列表兜底
        storage_result = list_storage_files(data_source, limit=100, recursive=True)
        if storage_result.get('success'):
            for item in storage_result.get('files') or []:
                if not isinstance(item, dict):
                    continue
                candidates.append(
                    {
                        'relative_path': item.get('relative_path') or item.get('path') or '',
                        'file_type': item.get('file_type') or pathlib.Path(item.get('name') or '').suffix,
                    }
                )

    for item in candidates:
        relative_path = item.get('relative_path') or ''
        if not relative_path:
            continue
        suffix = _normalize_file_type(item.get('file_type') or '') or pathlib.Path(relative_path).suffix.lower()
        normalized_path, _preview_storage_type = _normalize_preview_path(data_source, relative_path)
        if not normalized_path:
            continue

        # 结构化场景优先复用“数据源已解析记录”，避免仅发送原始文件片段给大模型
        parsed_records = parse_structured_task_data(
            {'relative_path': relative_path, 'file_type': suffix.lstrip('.')},
            data_source,
            storage_type=getattr(data_source, 'storage_type', '') or '',
        )
        if parsed_records:
            source_file = pathlib.Path(relative_path).name or relative_path
            return {
                'type': 'structured',
                'items': parsed_records[:2],
                'model_sample_payload': {
                    'source_file': source_file,
                    'sample_records': parsed_records[:2],
                    'sample_source': 'structured_parsed_records',
                    'truncated': len(parsed_records) > 2,
                },
            }

        try:
            raw_text = _read_sample_file_text(data_source, relative_path, normalized_path, _preview_storage_type)
        except Exception:
            continue
        if not isinstance(raw_text, str) or not raw_text.strip():
            continue

        sample_text = raw_text[:STRUCTURED_SAMPLE_MAX_CHARS]
        source_file = pathlib.Path(relative_path).name or relative_path

        try:
            if suffix == '.json':
                records = _extract_records_from_json(json.loads(raw_text))
                return {
                    'type': 'structured',
                    'items': records[:2] if records else [],
                    'model_sample_payload': {
                        'source_file': source_file,
                        'content_head_5k': sample_text,
                        'truncated': len(raw_text) > STRUCTURED_SAMPLE_MAX_CHARS,
                    },
                }

            if suffix == '.jsonl':
                rows = []
                for line in raw_text.splitlines():
                    line = line.strip()
                    if not line:
                        continue
                    rows.append(json.loads(line))
                    if len(rows) >= 2:
                        break
                return {
                    'type': 'structured',
                    'items': rows,
                    'model_sample_payload': {
                        'source_file': source_file,
                        'content_head_5k': sample_text,
                        'truncated': len(raw_text) > STRUCTURED_SAMPLE_MAX_CHARS,
                    },
                }

            if suffix == '.csv':
                reader = csv.DictReader(io.StringIO(raw_text))
                rows = []
                for row in reader:
                    rows.append(row)
                    if len(rows) >= 2:
                        break
                return {
                    'type': 'structured',
                    'items': rows,
                    'model_sample_payload': {
                        'source_file': source_file,
                        'content_head_5k': sample_text,
                        'truncated': len(raw_text) > STRUCTURED_SAMPLE_MAX_CHARS,
                    },
                }
        except Exception:
            return {
                'type': 'structured',
                'items': [],
                'model_sample_payload': {
                    'source_file': source_file,
                    'content_head_5k': sample_text,
                    'truncated': len(raw_text) > STRUCTURED_SAMPLE_MAX_CHARS,
                },
            }

    return {'type': 'structured', 'items': [], 'model_sample_payload': {}}


def _load_time_series_sample(data_source):
    from data_sources.models import DataSourceFile
    from data_sources.utils import list_storage_files

    scanned_records = (
        DataSourceFile.objects.filter(data_source=data_source)
        .order_by('relative_path')
        .only('relative_path', 'file_type')[:100]
    )

    candidates = []
    for record in scanned_records:
        candidates.append(
            {
                'relative_path': record.relative_path or '',
                'file_type': record.file_type or '',
            }
        )

    if not candidates:
        storage_result = list_storage_files(data_source, limit=100, recursive=True)
        if storage_result.get('success'):
            for item in storage_result.get('files') or []:
                if not isinstance(item, dict):
                    continue
                candidates.append(
                    {
                        'relative_path': item.get('relative_path') or item.get('path') or '',
                        'file_type': item.get('file_type') or pathlib.Path(item.get('name') or '').suffix,
                    }
                )

    sample_type = str(getattr(data_source, 'data_structure', '') or '').strip().lower() or 'time_series'
    for item in candidates:
        relative_path = item.get('relative_path') or ''
        if not relative_path:
            continue
        suffix = _normalize_file_type(item.get('file_type') or '') or pathlib.Path(relative_path).suffix.lower()
        normalized_path, preview_storage_type = _normalize_preview_path(data_source, relative_path)
        if not normalized_path:
            continue

        try:
            raw_text = _read_sample_file_text(data_source, relative_path, normalized_path, preview_storage_type)
        except Exception:
            continue
        if not isinstance(raw_text, str) or not raw_text.strip():
            continue

        sample_text = raw_text[:STRUCTURED_SAMPLE_MAX_CHARS]
        source_file = pathlib.Path(relative_path).name or relative_path
        sample_rows = []

        try:
            if suffix == '.json':
                sample_rows = _extract_records_from_json(json.loads(raw_text))[:2]
            elif suffix == '.jsonl':
                parsed_rows = []
                for line in raw_text.splitlines():
                    line = line.strip()
                    if not line:
                        continue
                    parsed_rows.append(json.loads(line))
                    if len(parsed_rows) >= 2:
                        break
                sample_rows = parsed_rows
            elif suffix in {'.csv', '.tsv'}:
                delimiter = ',' if suffix == '.csv' else '\t'
                sample_rows = _extract_records_from_delimited_text(raw_text, delimiter=delimiter, max_rows=2)
        except Exception:
            sample_rows = []

        preview_url = _build_preview_url(data_source.id, normalized_path, preview_storage_type)
        return {
            'type': sample_type,
            'items': sample_rows[:2] if sample_rows else [],
            'model_sample_payload': {
                'source_file': source_file,
                'source_file_suffix': suffix,
                'relative_path': relative_path,
                'preview_url': preview_url,
                'content_head_5k': sample_text,
                'sample_records': sample_rows[:2] if sample_rows else [],
                'truncated': len(raw_text) > STRUCTURED_SAMPLE_MAX_CHARS,
                'media_type': 'time_series',
                'interface_schema': _build_time_series_interface_schema(sample_rows[:2] if sample_rows else []),
            },
        }

    return {
        'type': sample_type,
        'items': [],
        'model_sample_payload': {
            'media_type': 'time_series',
            'interface_schema': _build_time_series_interface_schema([]),
        },
    }


def _build_text_info_interface_schema(*, render_type: str, include_pdf: bool = False) -> dict:
    task_data = {}
    notes = []

    if include_pdf or render_type == 'pdf':
        task_data['$pdf'] = 'string (原始 PDF 文件 URL，用于 <Pdf value="$pdf"> 只读预览)'
        notes.append('Pdf 标签仅用于 PDF 预览，不可作为 toName 目标')

    if render_type == 'markdown':
        task_data['$markdown_text'] = 'string (Markdown 正文，优先用于 <Text value="$markdown_text"> 并可标注)'
        task_data['$text'] = 'string (与 markdown_text 相同，Text value 回退字段)'
        task_data['text_render_type'] = 'markdown (系统自动 Markdown 渲染 Text)'
        if include_pdf:
            task_data['text_info_converted'] = 'boolean (true 表示 PDF 已转 MD，通常 pdf 与 markdown_text 同时存在)'
        notes.append('标注控件 toName 必须指向 Text 对象，不可指向 Pdf')
    elif render_type == 'pdf':
        task_data['text_render_type'] = 'pdf'
        notes.append('纯 PDF 任务无 markdown_text，右栏可仅保留说明性 Header')
    elif render_type == 'code':
        task_data['$code_text'] = 'string (代码正文，用于 <Text value="$code_text">)'
        task_data['$text'] = 'string (与 code_text 相同)'
        task_data['text_render_type'] = 'code'
    else:
        task_data['$text'] = 'string (纯文本正文，用于 <Text value="$text">)'
        task_data['text_render_type'] = 'plain_text'

    return {
        'task_data': task_data,
        'notes': '；'.join(notes) if notes else '按样例字段名绑定 Text/Pdf 的 value 属性',
    }


def _load_text_info_sample(data_source):
    from data_sources.models import DataSourceFile
    from data_sources.utils import list_storage_files

    scanned_records = (
        DataSourceFile.objects.filter(data_source=data_source)
        .order_by('relative_path')
        .only('relative_path', 'file_type')[:100]
    )

    candidates = []
    for record in scanned_records:
        candidates.append(
            {
                'relative_path': record.relative_path or '',
                'file_type': record.file_type or '',
            }
        )

    if not candidates:
        storage_result = list_storage_files(data_source, limit=100, recursive=True)
        if storage_result.get('success'):
            for item in storage_result.get('files') or []:
                if not isinstance(item, dict):
                    continue
                candidates.append(
                    {
                        'relative_path': item.get('relative_path') or item.get('path') or '',
                        'file_type': item.get('file_type') or pathlib.Path(item.get('name') or '').suffix,
                    }
                )

    for item in candidates:
        relative_path = item.get('relative_path') or ''
        if not relative_path:
            continue
        suffix = _normalize_file_type(item.get('file_type') or '') or pathlib.Path(relative_path).suffix.lower()
        if suffix and suffix not in TEXT_INFO_FILE_EXTENSIONS:
            continue
        normalized_path, _preview_storage_type = _normalize_preview_path(data_source, relative_path)
        if not normalized_path:
            continue

        source_file = pathlib.Path(relative_path).name or relative_path
        render_type = _infer_text_render_type(suffix)
        if render_type == 'pdf':
            preview_url = _build_preview_url(data_source.id, normalized_path, _preview_storage_type)
            return {
                'type': 'text_info',
                'items': [
                    {
                        'source_file': source_file,
                        'source_file_suffix': suffix,
                        'relative_path': relative_path,
                        'render_type': render_type,
                        'preview_url': preview_url,
                    }
                ],
                'model_sample_payload': {
                    'media_type': 'pdf',
                    'source_file': source_file,
                    'source_file_suffix': suffix,
                    'render_type': render_type,
                    'preview_url': preview_url,
                    'interface_schema': _build_text_info_interface_schema(
                        render_type=render_type,
                        include_pdf=True,
                    ),
                },
            }

        try:
            raw_text = _read_sample_file_text(data_source, relative_path, normalized_path, _preview_storage_type)
        except Exception:
            continue
        if not isinstance(raw_text, str):
            continue

        sample_text = raw_text[:TEXT_INFO_SAMPLE_MAX_CHARS]
        if render_type == 'markdown':
            from projects.text_info_markdown import rewrite_markdown_asset_urls

            sample_text = rewrite_markdown_asset_urls(sample_text, relative_path, data_source)
        code_language = _infer_code_language(suffix) if render_type == 'code' else ''
        return {
            'type': 'text_info',
            'items': [
                {
                    'source_file': source_file,
                    'source_file_suffix': suffix,
                    'relative_path': relative_path,
                    'render_type': render_type,
                    'code_language': code_language,
                    'content_head_5k': sample_text,
                    'truncated': len(raw_text) > TEXT_INFO_SAMPLE_MAX_CHARS,
                }
            ],
            'model_sample_payload': {
                'media_type': 'text',
                'source_file': source_file,
                'source_file_suffix': suffix,
                'render_type': render_type,
                'code_language': code_language,
                'content_head_5k': sample_text,
                'truncated': len(raw_text) > TEXT_INFO_SAMPLE_MAX_CHARS,
                'interface_schema': _build_text_info_interface_schema(
                    render_type=render_type,
                    include_pdf=render_type == 'markdown',
                ),
            },
        }

    return {
        'type': 'text_info',
        'items': [],
        'model_sample_payload': {
            'media_type': 'text',
            'render_type': 'plain_text',
            'interface_schema': _build_text_info_interface_schema(render_type='plain_text'),
        },
    }


def _load_code_generation_sample(data_source):
    data_structure = str(getattr(data_source, 'data_structure', '') or '').strip().lower()
    if data_structure in SUPPORTED_TIME_SERIES_DATA_STRUCTURES:
        return _load_time_series_sample(data_source)
    if data_structure == 'text_info':
        return _load_text_info_sample(data_source)

    category = str(getattr(data_source, 'category', '') or '').strip().lower()
    if data_structure == 'media' or category == 'media':
        inferred_media_type = _detect_media_type_from_source(data_source)
        if inferred_media_type == 'video':
            return _load_video_sample(data_source)
        if inferred_media_type == 'audio':
            return _load_audio_sample(data_source)
        if inferred_media_type == 'image':
            return _load_image_sample(data_source)
    if category == 'text':
        return _load_text_info_sample(data_source)
    if category == 'image':
        return _load_image_sample(data_source)
    if category == 'audio':
        return _load_audio_sample(data_source)
    if category == 'video':
        return _load_video_sample(data_source)
    if category == 'point_cloud':
        if getattr(data_source, 'data_structure', '') == 'bim_model':
            return _load_bim_model_sample(data_source)
        return _load_point_cloud_sample(data_source)
    return _load_structured_sample(data_source)


def _build_preview_task_data(sample_data):
    if not isinstance(sample_data, dict):
        return {}

    model_payload = sample_data.get('model_sample_payload')
    if not isinstance(model_payload, dict):
        model_payload = {}
    interface_schema = model_payload.get('interface_schema')
    if not isinstance(interface_schema, dict):
        interface_schema = {}
    task_data_schema = interface_schema.get('task_data')
    if not isinstance(task_data_schema, dict):
        task_data_schema = {}

    data_keys = []
    for key in task_data_schema.keys():
        normalized = str(key or '').strip()
        if not normalized:
            continue
        if normalized.startswith('$'):
            normalized = normalized[1:]
        if normalized:
            data_keys.append(normalized)

    sample_items = sample_data.get('items')
    first_item = sample_items[0] if isinstance(sample_items, list) and sample_items else {}
    if not isinstance(first_item, dict):
        first_item = {}

    preview_url = str(first_item.get('preview_url') or model_payload.get('preview_url') or '').strip()
    if data_keys and preview_url:
        return {key: preview_url for key in data_keys}

    sample_type = str(sample_data.get('type') or '').strip().lower()
    if sample_type == 'structured' and isinstance(first_item, dict):
        return {str(k): v for k, v in first_item.items() if str(k or '').strip()}
    if sample_type == 'text_info':
        source = first_item if isinstance(first_item, dict) else model_payload
        if isinstance(source, dict):
            suffix = str(source.get('source_file_suffix') or '').strip().lower()
            render_type = str(source.get('render_type') or 'plain_text')
            preview_url = str(source.get('preview_url') or model_payload.get('preview_url') or '').strip()
            if render_type == 'pdf' and preview_url:
                return {'pdf': preview_url, 'file_suffix': suffix, 'text_render_type': render_type}
            content = str(source.get('content_head_5k') or '')
            if content:
                payload = {
                    'text': content,
                    'data_file_content': content,
                    'file_suffix': suffix,
                    'text_render_type': render_type,
                }
                if render_type == 'markdown':
                    payload['markdown_text'] = content
                if render_type == 'code':
                    payload['code_text'] = content
                    payload['code_language'] = _infer_code_language(suffix)
                return payload

    return {}


LABEL_CODE_GENERATION_PROMPT_TEMPLATE = """你将基于以下信息生成 XML 标注界面配置代码。

【模板类型】
{template_category}

【模板名称】
{template_name}

【模板用途描述】
{template_description}

【当前标注配置代码】
{label_config}

【当前标签列表】
{labels}

【媒体类型】
{media_type}

【接口数据结构】
{interface_schema}

【数据样例】
{sample_items}

严格要求：
1) 只输出 XML 代码，不输出解释、markdown、注释。
2) 输出必须以 <View> 开始并可被 XML 解析。
3) 保持标签语义与当前标签列表一致，不新增无关标签。
4) 生成代码必须符合本系统标注界面 XML 配置规范。
5）一定关注"接口数据结构"中的变量名称，需要适配，不然会获取不到数据
6) 在生成 <Paragraphs> 组件时，必须根据提供的【数据样例】中的实际字段名来设置 nameKey 和 textKey 属性。分析 value 对应的数据结构，确定对话中发言者和文本内容对应的正确键名，禁止使用样例中不存在的字段名。
7) 仅当【当前标注配置代码】已包含 <Paragraphs> 或【模板用途描述/数据样例】明确是对话段落标注时，才允许生成 <Paragraphs>；否则禁止新增 <Paragraphs>，应沿用或选择更匹配的对象标签。
8）html的Table支持行数据自动从Header关键字获取"""


def _render_prompt_template(template: str, prompt_values: dict) -> str:
    text = str(template or '')
    for key, value in (prompt_values or {}).items():
        text = text.replace(f'{{{key}}}', value)
    return text


def _build_label_code_generation_prompt(payload, prompt_template: str = None, template_id: str = None):
    values = {
        'template_category': str(payload.get('template_category') or ''),
        'template_name': str(payload.get('template_name') or ''),
        'template_description': str(payload.get('template_description') or ''),
        'label_config': str(payload.get('label_config') or ''),
        'labels': json.dumps(payload.get('labels') or [], ensure_ascii=False),
        'media_type': str(payload.get('media_type') or ''),
        'interface_schema': json.dumps(payload.get('interface_schema') or {}, ensure_ascii=False, indent=2),
        'sample_items': json.dumps(payload.get('sample_items') or [], ensure_ascii=False, indent=2),
    }
    if prompt_template:
        template = prompt_template
    elif template_id:
        from projects.template_prompts import get_smart_generate_prompt_template
        template = get_smart_generate_prompt_template(template_id)
    else:
        template = LABEL_CODE_GENERATION_PROMPT_TEMPLATE
    return _render_prompt_template(template, values)


def _extract_generated_xml(raw_text: str) -> str:
    text = (raw_text or '').strip()
    if not text:
        return ''

    # 去除 markdown 代码块
    if text.startswith('```'):
        lines = text.split('\n')
        if lines and lines[0].startswith('```'):
            lines = lines[1:]
        if lines and lines[-1].strip() == '```':
            lines = lines[:-1]
        text = '\n'.join(lines).strip()

    match = re.search(r'(<View[\s\S]*</View>)', text)
    candidate = match.group(1).strip() if match else text
    return candidate


def _call_llm_generate_label_config(*, prompt_text: str) -> str:
    try:
        from litellm import completion
    except ImportError as exc:
        _label_config_smart_generate_log.exception(
            '[label-config-smart-generate] litellm import failed; pip install litellm'
        )
        raise RuntimeError('智能生成依赖未安装：请安装 litellm') from exc

    model = os.environ.get('LABEL_CONFIG_SMART_GENERATE_TEXT_MODEL', 'dashscope/qwen-max')

    kwargs = {
        'model': model,
        'temperature': 0.1,
        'messages': [
            {
                'role': 'system',
                'content': (
                    '你是标注界面配置专家。'
                    '你的唯一输出必须是可执行的 XML 标注配置代码，不得包含任何解释性文本。'
                ),
            }
        ],
    }

    dashscope_api_base = None
    if model.startswith('dashscope/'):
        if not os.environ.get('DASHSCOPE_API_KEY'):
            _label_config_smart_generate_log.error(
                '[label-config-smart-generate] DASHSCOPE_API_KEY not set (model=%s)',
                model,
            )
            raise RuntimeError('未配置 DASHSCOPE_API_KEY，无法调用代码智能生成模型')
        from pre_annotate.dashscope_models import resolve_dashscope_compat_base_url

        dashscope_api_base = resolve_dashscope_compat_base_url()
        if dashscope_api_base:
            kwargs['api_base'] = dashscope_api_base
        kwargs['api_key'] = os.environ.get('DASHSCOPE_API_KEY')

    kwargs['messages'].append({'role': 'user', 'content': prompt_text})

    prompt_len = len(prompt_text or '')
    t0 = time.monotonic()
    _label_config_smart_generate_log.info(
        '[label-config-smart-generate] LLM completion start model=%s prompt_chars=%d '
        'dashscope_key_set=%s api_base=%s',
        model,
        prompt_len,
        bool(os.environ.get('DASHSCOPE_API_KEY')),
        dashscope_api_base or '(litellm-default)',
    )
    try:
        response = completion(**kwargs)
    except Exception:
        elapsed = time.monotonic() - t0
        _label_config_smart_generate_log.exception(
            '[label-config-smart-generate] LLM completion failed after %.2fs model=%s',
            elapsed,
            model,
        )
        raise
    elapsed = time.monotonic() - t0
    _label_config_smart_generate_log.info(
        '[label-config-smart-generate] LLM completion done in %.2fs model=%s',
        elapsed,
        model,
    )
    message = response.choices[0].message.content
    if isinstance(message, list):
        chunks = []
        for item in message:
            if isinstance(item, dict):
                text = item.get('text') or item.get('content') or ''
            else:
                text = str(item)
            if text:
                chunks.append(text)
        return '\n'.join(chunks).strip()
    return (message or '').strip()


def _sync_small_model_api_url(organization_id: int, task_config: dict, strict: bool = False) -> dict:
    """
    对齐小模型配置：
    - 手工输入模式：service_id 为空，保留用户填写的 API 地址
    - 本地服务模式：service_id 有值，自动使用模型服务当前 api_url
    """
    if not isinstance(task_config, dict):
        return task_config
    if not normalize_bool(task_config.get('preannotation_small_model_enabled'), default=False):
        return task_config

    service_id = task_config.get('preannotation_small_model_service_id')
    if service_id in (None, ''):
        return task_config

    try:
        normalized_service_id = int(service_id)
    except (TypeError, ValueError):
        if strict:
            raise ValidationError({'preannotation_small_model_service_id': '小模型服务ID无效'})
        return task_config

    try:
        from model_services.models import ModelService
    except Exception:
        return task_config

    service = ModelService.objects.filter(
        id=normalized_service_id,
        organization_id=organization_id,
    ).first()
    if not service:
        if strict:
            raise ValidationError({'preannotation_small_model_service_id': '已选择的小模型服务不存在或不属于当前组织'})
        return task_config

    latest_api_url = (service.api_url or '').strip()
    if latest_api_url:
        task_config['preannotation_small_model_api_url'] = latest_api_url
        task_config['preannotation_small_model_service_id'] = service.id
        task_config['preannotation_small_model_service_shared'] = bool(service.is_shared)
        return task_config

    if strict:
        raise ValidationError({
            'preannotation_small_model_api_url': '已选择的小模型服务尚未就绪，请保存配置后通过任务启动自动拉起服务',
        })
    return task_config


def _dedupe_quality_tag_list(expert_quality_config):
    """从专家质检配置中汇总所有标签并去重，返回任务级质检标签列表"""
    if not expert_quality_config or not isinstance(expert_quality_config, list):
        return []
    seen = set()
    result = []
    for item in expert_quality_config:
        tag_list = item.get('tag_list') or item.get('tags') or []
        for t in tag_list:
            if t and t not in seen:
                seen.add(t)
                result.append(t)
    return result


def get_quality_tag_list_for_project(project):
    """从项目的 task_config 获取质检标签列表（与 quality_tag_list 顺序一致）"""
    config = project.task_config or project.task_config_draft or {}
    tag_list = config.get('quality_tag_list')
    if tag_list and isinstance(tag_list, list):
        return tag_list
    return _dedupe_quality_tag_list(config.get('expert_quality_config', []))


def get_expert_tag_bitmask(project, user):
    """
    获取专家需要质检的标签在 quality_tag_list 中对应的位掩码。
    若用户不是该项目的专家，返回 None；否则返回 int 位掩码，用于过滤 task.label_bitmap。
    """
    config = project.task_config or project.task_config_draft or {}
    expert_config = config.get('expert_quality_config') or []
    if not isinstance(expert_config, list):
        return None
    expert_tags = set()
    for item in expert_config:
        if not isinstance(item, dict):
            continue
        eid = item.get('expert_id')
        if eid is None:
            continue
        try:
            eid = int(eid) if not isinstance(eid, int) else eid
        except (TypeError, ValueError):
            continue
        if eid == user.id:
            tag_list = item.get('tag_list') or item.get('tags') or []
            expert_tags.update(str(t) for t in tag_list if t)
            break
    if not expert_tags:
        return None
    quality_tag_list = get_quality_tag_list_for_project(project)
    if not quality_tag_list:
        return None
    bitmask = 0
    for i, tag in enumerate(quality_tag_list):
        if i >= 32:
            break
        if tag in expert_tags:
            bitmask |= (1 << i)
    return bitmask if bitmask else None


def update_task_label_bitmap(task):
    """
    根据任务下所有有效标注结果，按质检标签列表顺序更新 task.label_bitmap。
    标注员保存标注时调用；多标注员或标注更新时按最新标签合并。
    """
    from tasks.models import Task
    from data_manager.actions.cache_labels import extract_labels

    project = task.project
    quality_tag_list = get_quality_tag_list_for_project(project)
    if not quality_tag_list:
        Task.objects.filter(pk=task.pk).update(label_bitmap=0)
        return

    try:
        from label_studio_sdk.label_interface import LabelInterface
        label_interface = LabelInterface(project.label_config)
        label_interface_tags = {tag.name: tag for tag in label_interface.find_tags('control')}
    except Exception:
        label_interface_tags = None

    # 汇总该任务下所有有效标注中的标签（按最新标注结果合并）
    all_labels = set()
    for ann in task.annotations.filter(was_cancelled=False).only('result'):
        labels = extract_labels(ann, control_tag=None, label_interface_tags=label_interface_tags)
        all_labels.update(labels)

    bitmap = 0
    for i, tag in enumerate(quality_tag_list):
        if i >= 32:  # 位图最多支持 32 位，避免溢出
            break
        if tag in all_labels:
            bitmap |= (1 << i)

    Task.objects.filter(pk=task.pk).update(label_bitmap=bitmap)


def get_task_type_display(task_type):
    """
    将任务类型（template_category）从英文转换为中文显示
    
    Args:
        task_type: 任务类型（英文），如 "Computer Vision", "Natural Language Processing" 等
    
    Returns:
        str: 中文显示名称，如果找不到映射则返回原值
    """
    task_type_mapping = {
        'Computer Vision': '计算机视觉',
        'Natural Language Processing': '自然语言处理',
        'Conversational AI': '对话式人工智能',
        'Audio/Speech Processing': '音频/语音处理',
        'Videos': '视频',
        'Structured Data Parsing': '结构化数据解析',
        'Ranking & Scoring': '排名评分',
        'Time Series Analysis': '时间序列分析',
        'Generative AI': '生成式人工智能',
        'Custom Template': '自定义模板',
        # 兼容可能的其他值
        'Chat': '对话式人工智能',
        '标注任务': '标注任务',  # 如果已经是中文，直接返回
    }
    
    # 如果已经是中文，直接返回
    if task_type in task_type_mapping.values():
        return task_type
    
    # 返回映射后的中文，如果找不到映射则返回原值
    return task_type_mapping.get(task_type, task_type or '标注任务')


def get_template_name_display(template_name):
    """
    将模板名称（template_name/template_id）转换为中文展示
    """
    template_name_mapping = {
        # Time Series Analysis
        'Time Series Forecasting': '时间序列预测',
        'Signal Quality': '信号质量',
        'Outliers & Anomaly Detection': '异常值与异常检测',
        'outliers-anomaly-detection': '异常值与异常检测',
        'Change Point Detection': '变化点检测',
        'Activity Recognition': '活动识别',
        # Ranking & Scoring
        'Pairwise classification': '成对分类',
        'ASR Hypotheses Selection': 'ASR假设选择',
        'Text-to-Image Generation': '文本生成图像',
        'Pairwise regression': '成对回归',
        'Document Retrieval': '文档检索',
        'Content-based Image Retrieval': '基于内容的图像检索',
        'Search Page Ranking': '搜索页面排名',
        # Structured Data Parsing
        'HTML Entity Recognition': 'HTML实体识别',
        'Tabular Data': '表格数据',
        'PDF Classification': 'PDF分类',
        'Freeform Metadata': '自由元数据',
        # Generative AI
        'Visual Ranker': '视觉排序器',
        'Supervised Language Model Fine-tuning': '监督式语言模型微调',
        'LLM Response Grading': 'LLM响应评分',
        'LLM Ranker': 'LLM排序器',
        'Human Preference collection for RLHF': 'RLHF人类偏好收集',
        'Chatbot Model Assessment': '聊天机器人模型评估',
        # Community Contributions
        'HTML NER Tagging': 'HTML NER标注',
        'Breast Cancer Mammogram Classification': '乳腺癌乳腺X光片分类',
        'NER Tagging for Invoices (BIO Format)': '发票NER标注（BIO格式）',
        'OCR Invoices Pre-NER BIO Format': '发票OCR预NER BIO格式',
        'Two-Level Sentiment Analysis of X / Twitter posts': 'X/Twitter帖子两级情感分析',
    }

    if not template_name:
        return '-'
    return template_name_mapping.get(template_name, template_name)


def build_annotation_template_display(config):
    """
    统一构建任务卡片中的“标注模板”展示值，格式为：类型/模板
    """
    task_type_raw = config.get('template_category') or config.get('template_id') or '标注任务'
    task_type = get_task_type_display(task_type_raw)
    template_name_raw = config.get('template_name') or config.get('template_id')
    template_name = get_template_name_display(template_name_raw)
    return f'{task_type}/{template_name}', task_type, template_name


def _maybe_init_pre_annotate_prompt_for_task(project, template_id, label_config) -> bool:
    from projects.template_prompts import try_init_project_pre_annotate_prompt

    effective_config = label_config if isinstance(label_config, str) and label_config.strip() else (project.label_config or '')
    return try_init_project_pre_annotate_prompt(
        project,
        template_id=template_id,
        label_config=effective_config,
    )


def get_template_config_by_id(template_id):
    """
    根据模板ID获取模板配置XML
    
    Args:
        template_id: 模板 template_key、title、name 或历史别名
    
    Returns:
        str: 模板的XML配置，如果找不到则返回None
    """
    if not template_id or not str(template_id).strip():
        return None
    try:
        from projects.template_prompts import find_system_template_yaml

        _, config = find_system_template_yaml(str(template_id).strip())
        if config:
            template_config = config.get('config')
            if isinstance(template_config, str) and template_config.strip():
                return template_config

        templates_data = read_templates_and_groups()
        templates = templates_data.get('templates', [])
        lookup = str(template_id).strip()
        for template in templates:
            if template.get('title') == lookup or template.get('name') == lookup:
                return template.get('config', '')

        logger.warning(f"Template {template_id} not found")
        return None
    except Exception as e:
        logger.error(f"Error getting template config: {e}")
        return None


def merge_labels_into_config(config_xml, labels):
    """
    将标签列表合并到XML配置中
    注意：此函数会替换所有现有标签，只保留传入的标签列表中的标签
    
    Args:
        config_xml: 模板的XML配置字符串
        labels: 标签列表，格式：[{"value": "标签名", "background": "#颜色"}, ...]
    
    Returns:
        str: 合并后的XML配置字符串
    """
    if not config_xml or not labels:
        return config_xml
    
    try:
        # 解析XML
        root = ET.fromstring(config_xml)
        
        # 找到所有可能包含Label的控制标签
        # 常见的控制标签：RectangleLabels, TextLabels, HyperTextLabels, Choices, etc.
        label_control_tags = [
            'RectangleLabels', 'TextLabels', 'HyperTextLabels', 
            'PolygonLabels', 'KeyPointLabels', 'BrushLabels',
            'EllipseLabels', 'TimeSeriesLabels', 'AudioRegionLabels',
            'Choices', 'Rating'
        ]
        
        # 找到第一个包含Label的控制标签
        control_tag = None
        for tag_name in label_control_tags:
            control_tag = root.find(f".//{tag_name}")
            if control_tag is not None:
                break
        
        if control_tag is None:
            logger.warning("No control tag found in template config")
            return config_xml
        
        # 确定标签元素名称
        label_element_name = 'Label'
        if control_tag.tag == 'Choices':
            label_element_name = 'Choice'
        
        # 删除所有现有的标签元素，确保只保留新配置的标签
        # 创建列表副本以避免在迭代时修改集合
        for existing_label in list(control_tag.findall('Label')):
            control_tag.remove(existing_label)
        for existing_label in list(control_tag.findall('Choice')):
            control_tag.remove(existing_label)
        
        # 添加新标签（只添加传入的标签列表中的标签）
        for label in labels:
            label_value = label.get('value') or label.get('name', '')
            if label_value:
                label_elem = ET.SubElement(control_tag, label_element_name)
                label_elem.set('value', label_value)
                if label.get('background'):
                    label_elem.set('background', label['background'])
        
        # 将XML转换回字符串
        xml_str = ET.tostring(root, encoding='unicode')
        
        # 格式化XML（可选，使输出更易读）
        try:
            dom = minidom.parseString(xml_str)
            xml_str = dom.toprettyxml(indent="  ")
            # 移除XML声明后的空行
            lines = xml_str.split('\n')
            if lines and lines[0].startswith('<?xml'):
                xml_str = '\n'.join([lines[0]] + [line for line in lines[1:] if line.strip()])
        except Exception:
            # 如果格式化失败，使用原始字符串
            pass
        
        return xml_str
    except ET.ParseError as e:
        logger.error(f"Error parsing XML config: {e}")
        return config_xml
    except Exception as e:
        logger.error(f"Error merging labels into config: {e}")
        return config_xml


def append_labels_to_config(config_xml, labels_to_add):
    """
    在 XML 配置的分类控件中追加尚未存在的标签（不删除已有标签）。

    Args:
        config_xml: 现有 label_config XML
        labels_to_add: [{"value": "标签名", "background": "#颜色"}, ...]
    """
    if not config_xml or not labels_to_add:
        return config_xml

    try:
        root = ET.fromstring(config_xml)
        label_control_tags = [
            'RectangleLabels', 'TextLabels', 'HyperTextLabels',
            'PolygonLabels', 'KeyPointLabels', 'BrushLabels',
            'EllipseLabels', 'TimeSeriesLabels', 'AudioRegionLabels',
            'Choices', 'Rating', 'Taxonomy',
        ]
        control_tag = None
        for tag_name in label_control_tags:
            control_tag = root.find(f".//{tag_name}")
            if control_tag is not None:
                break
        if control_tag is None:
            return config_xml

        label_element_name = 'Choice' if control_tag.tag in ('Choices', 'Rating') else 'Label'
        existing = set()
        for child in control_tag.findall('Label') + control_tag.findall('Choice'):
            val = child.get('value')
            if val:
                existing.add(val)

        for label in labels_to_add:
            label_value = label.get('value') or label.get('name', '')
            if not label_value or label_value in existing:
                continue
            label_elem = ET.SubElement(control_tag, label_element_name)
            label_elem.set('value', label_value)
            if label.get('background'):
                label_elem.set('background', label['background'])
            existing.add(label_value)

        xml_str = ET.tostring(root, encoding='unicode')
        try:
            dom = minidom.parseString(xml_str)
            xml_str = dom.toprettyxml(indent="  ")
            lines = xml_str.split('\n')
            if lines and lines[0].startswith('<?xml'):
                xml_str = '\n'.join([lines[0]] + [line for line in lines[1:] if line.strip()])
        except Exception:
            pass
        return xml_str
    except Exception as e:
        logger.error(f"Error appending labels to config: {e}")
        return config_xml


def _normalize_task_config_labels(raw_labels):
    """将 task_config.labels 规范为 [{value, background}, ...]。"""
    if not isinstance(raw_labels, list):
        return []
    normalized = []
    seen = set()
    for item in raw_labels:
        if isinstance(item, str):
            val = item.strip()
            bg = ''
        elif isinstance(item, dict):
            val = (item.get('value') or item.get('name') or '').strip()
            bg = item.get('background') or ''
        else:
            continue
        if not val or val in seen:
            continue
        seen.add(val)
        normalized.append({'value': val, 'background': bg})
    return normalized


def _default_label_background(label_value):
    import hashlib
    digest = hashlib.md5(label_value.encode('utf-8')).hexdigest()[:6]
    return f'#{digest}'


def extract_labels_from_config(config_xml):
    """
    从XML配置中提取标签列表
    
    Args:
        config_xml: XML配置字符串
    
    Returns:
        list: 标签列表，格式：[{"value": "标签名", "background": "#颜色"}, ...]
    """
    if not config_xml:
        return []
    
    labels = []
    try:
        root = ET.fromstring(config_xml)
        
        # 查找所有Label和Choice元素
        for label_elem in root.findall(".//Label"):
            label_value = label_elem.get('value')
            if label_value:
                labels.append({
                    'value': label_value,
                    'background': label_elem.get('background', '')
                })
        
        for choice_elem in root.findall(".//Choice"):
            choice_value = choice_elem.get('value')
            if choice_value:
                labels.append({
                    'value': choice_value,
                    'background': ''  # Choice通常没有背景色
                })
    except Exception as e:
        logger.error(f"Error extracting labels from config: {e}")
    
    return labels


class TasksCenterFilterSet(FilterSet):
    """任务中心筛选器"""
    title = CharFilter(field_name='title', lookup_expr='icontains', help_text='搜索任务名称')
    search = CharFilter(method='filter_search', help_text='搜索任务名称或ID')
    status = CharFilter(method='filter_status', help_text='状态筛选')

    def filter_search(self, queryset, name, value):
        """搜索任务名称或ID"""
        if not value:
            return queryset
        try:
            # 尝试将搜索值转换为整数（任务ID）
            task_id = int(value)
            return queryset.filter(Q(id=task_id) | Q(title__icontains=value))
        except ValueError:
            # 如果不是数字，只搜索名称
            return queryset.filter(title__icontains=value)

    def filter_status(self, queryset, name, value):
        """根据状态筛选 - 状态筛选逻辑根据用户角色在视图中处理"""
        # 这里先不做筛选，在视图中根据用户角色处理
        return queryset

    class Meta:
        model = Project
        fields = ['title', 'search', 'status']


def get_user_role(user):
    """
    获取用户角色
    这里假设用户角色可以通过以下方式获取：
    1. 用户模型的role字段
    2. 或者通过权限判断
    3. 或者通过组织成员关系判断
    
    默认返回'admin'，实际使用时需要根据业务逻辑实现
    """
    # 尝试从用户对象获取role属性
    if hasattr(user, 'role') and user.role:
        # 如果role是关联对象，获取role的code
        if hasattr(user.role, 'code'):
            role_code = user.role.code
            # 超级管理员、管理员：任务中心使用 admin 口径（查看组织内全部任务）
            if role_code in ('super_admin', 'admin'):
                return 'admin'
            if role_code == 'general_admin':
                return 'general_admin'
            # 统一质检员角色代码：quality_inspector 和 quality_checker 都视为 quality_inspector
            if role_code == 'quality_inspector' or role_code == 'quality_checker' or role_code == 'qc':
                return 'quality_inspector'
            return role_code
        # 如果role是字符串或其他类型，直接返回
        role_str = str(user.role)
        if role_str in ('super_admin', 'admin'):
            return 'admin'
        if role_str == 'general_admin':
            return 'general_admin'
        # 统一质检员角色代码
        if role_str == 'quality_inspector' or role_str == 'quality_checker' or role_str == 'qc':
            return 'quality_inspector'
        return role_str
    
    # 如果没有role字段，可以根据权限判断
    # 这里简化处理，实际应该根据业务逻辑实现
    if user.is_staff or user.is_superuser:
        return 'admin'
    
    # 默认返回admin，实际使用时需要根据业务逻辑修改
    return 'admin'


def is_annotator_role(user) -> bool:
    """标注员角色（与前端 userRole.js 归一化规则对齐）。"""
    role = get_user_role(user)
    if role in ('annotator', 'an'):
        return True
    if hasattr(user, 'role') and user.role:
        code = getattr(user.role, 'code', None) or ''
        if str(code).lower() in ('annotator', 'an'):
            return True
        name = getattr(user.role, 'name', None) or ''
        name_s = str(name)
        if '标注' in name_s and '质检' not in name_s and '预标注' not in name_s:
            return True
    return False


def _is_hidden_offline_import_project_config(config):
    if not isinstance(config, dict):
        return False
    if bool(config.get('hidden_from_tasks_center')):
        return True
    return str(config.get('dataset_source') or '').strip().lower() == 'offline_dataset'


def exclude_offline_import_projects_for_tasks_center(queryset):
    """Hide offline-import generated projects from tasks center list/search."""
    from django.db import connection

    # PostgreSQL 的 JSONB 查询稳定，优先走数据库过滤。
    if connection.vendor == 'postgresql':
        return queryset.exclude(
            Q(task_config__hidden_from_tasks_center=True)
            | Q(task_config_draft__hidden_from_tasks_center=True)
            | Q(task_config__dataset_source__iexact='offline_dataset')
            | Q(task_config_draft__dataset_source__iexact='offline_dataset')
        )

    # SQLite 等非 PostgreSQL 后端在 JSON 键路径查询上存在兼容差异。
    # 为避免误过滤导致任务中心为空，这里降级为 Python 精确判断。
    hidden_ids = []
    for project in queryset.only('id', 'task_config', 'task_config_draft').iterator():
        if _is_hidden_offline_import_project_config(project.task_config) or _is_hidden_offline_import_project_config(
            project.task_config_draft
        ):
            hidden_ids.append(project.id)

    if not hidden_ids:
        return queryset
    return queryset.exclude(id__in=hidden_ids)


def get_status_filters_for_role(role):
    """
    根据用户角色返回可用的状态筛选选项
    """
    status_filters = {
        'all': '全部',
    }
    
    if role == 'annotator':  # 标注员：仅显示标注中和整改中
        status_filters.update({
            'annotating': '标注中',
            'correction': '整改中',
        })
    elif role == 'quality_inspector':  # 质检员：质检/复检 + 审核阶段补充质检入口（审核中/复核中）
        status_filters.update({
            'quality_checking': '质检中',
            'recheck': '复检中',
            'reviewing': '审核中',
            'rechecking': '复核中',
        })
    elif role == 'expert':  # 专家：可查看分配给自己的标注任务并进行质检
        status_filters.update({
            'annotating': '标注中',
            'correction': '整改中',
            'quality_checking': '质检中',
            'recheck': '复检中',
            'reviewing': '审核中',
            'rechecking': '复核中',
            'completed': '已完成',
        })
    elif role == 'reviewer':  # 审核员：仅显示审核中
        status_filters.update({
            'reviewing': '审核中',
        })
    elif role == 'admin' or role == 'super_admin' or role == 'general_admin':  # 管理员、超级管理员、项目管理员
        status_filters.update({
            'draft': '草稿',
            'starting': '启动中',
            'pre_annotating': '预标注',
            'annotating': '标注中',
            'correction': '整改中',
            'quality_checking': '质检中',
            'recheck': '复检中',
            'reviewing': '审核中',
            'rechecking': '复核中',
            'completed': '已完成',
        })
    # 外部用户默认只显示全部
    
    return status_filters


def filter_projects_by_status(queryset, status, role, user=None):
    """
    根据状态和角色筛选项目（优先基于 Project.project_status 轻量过滤）

    :param user: 当前用户；标注员默认「全部」时需用于识别「质检中/复检中 + 本人待整改子任务」项目
    """
    from tasks.choices import TaskStatusChoices
    from tasks.models import Annotation, Task

    # 普通角色默认状态过滤：当未指定状态或选择"全部"时，自动过滤为对应角色允许的状态
    if role == 'annotator' and (not status or status == 'all'):
        # 标注员：标注中/整改中整任务 ∪ 质检中/复检中且存在「整改中」子任务且该子任务含当前用户有效标注
        annotating_states = [
            '标注中',
            'IN_PROGRESS',
            'ANNOTATING',
            'ANNOTATION_IN_PROGRESS',
            '整改中',
            'CORRECTION',
        ]
        qc_states = ['质检中', 'QUALITY_CHECKING', '复检中', 'RECHECK']
        base_q = Q(project_status__in=annotating_states)
        if user is not None and getattr(user, 'id', None):
            my_correction_tasks = Task.objects.filter(
                project_id=OuterRef('pk'),
                task_status=TaskStatusChoices.CORRECTION,
            ).filter(
                Exists(
                    Annotation.objects.filter(
                        task_id=OuterRef('pk'),
                        completed_by_id=user.id,
                        was_cancelled=False,
                    )
                )
            )
            return queryset.filter(base_q | (Q(project_status__in=qc_states) & Q(Exists(my_correction_tasks))))
        return queryset.filter(base_q)
    elif role == 'quality_inspector' and (not status or status == 'all'):
        # 质检员：质检中/复检中 + 审核中/复核中（补充更新已提交审核的子任务）
        return queryset.filter(
            project_status__in=[
                '质检中',
                'QUALITY_CHECKING',
                '复检中',
                'RECHECK',
                '审核中',
                'REVIEWING',
                '复核中',
                'RECHECKING',
            ]
        )
    elif role == 'reviewer' and (not status or status == 'all'):
        # 审核员：仅显示审核中
        return queryset.filter(project_status__in=['审核中', 'REVIEWING'])
    
    # 管理员、项目管理员和超级管理员："全部"不做状态过滤（项目管理员列表已按 created_by 收窄）
    role_set = {'admin', 'super_admin', 'general_admin'}
    if role in role_set and (not status or status == 'all'):
        return queryset

    if not status or status == 'all':
        return queryset

    state_mapping = {
        'draft': ['草稿', 'CREATED'],
        'starting': ['启动中', 'STARTING'],
        'pre_annotating': ['预标注', 'PRE_ANNOTATING'],
        'annotating': ['标注中', 'IN_PROGRESS', 'ANNOTATING', 'ANNOTATION_IN_PROGRESS'],
        'correction': ['整改中', 'CORRECTION'],
        'quality_checking': ['质检中', 'QUALITY_CHECKING'],
        'recheck': ['复检中', 'RECHECK'],
        'reviewing': ['审核中', 'REVIEWING'],
        'rechecking': ['复核中', 'RECHECKING'],
        'completed': ['已完成', 'COMPLETED'],
        # 审核员端筛选项兼容
        'pending_review': ['审核中', 'REVIEWING'],
        'pending_recheck': ['复核中', 'RECHECKING'],
    }

    target_states = state_mapping.get(status)
    if not target_states:
        return queryset
    return queryset.filter(project_status__in=target_states)


def _is_admin_or_super_admin(user):
    """组织级管理员可访问系统模板管理等功能（不含项目管理员）。"""
    from users.role_utils import is_org_admin

    return is_org_admin(user)


def _deny_if_project_access_forbidden(request, project):
    """项目管理员仅可访问本人创建的任务。"""
    from users.role_utils import user_can_access_project

    if not user_can_access_project(request.user, project):
        return Response(
            {'error': '项目管理员仅可访问自己创建的任务'},
            status=status.HTTP_403_FORBIDDEN,
        )
    return None


def _require_label_config_smart_generate(user):
    from users.role_utils import can_use_label_config_smart_generate

    if not can_use_label_config_smart_generate(user):
        raise PermissionError('仅管理员、项目管理员和超级管理员可使用代码智能生成')


def _validate_label_config_code_edit(user, old_config, new_config):
    from projects.label_config_utils import assert_label_config_code_edit_allowed

    assert_label_config_code_edit_allowed(user, old_config, new_config)


def _find_system_template(template_id):
    """根据模板 template_key、title、name 或历史别名查找模板配置文件。"""
    from projects.template_prompts import find_system_template_yaml

    return find_system_template_yaml(template_id)


def _build_template_archive_bytes():
    """将 annotation_templates 目录及界面预览图（preview.* + static/**）打包为 zip。"""
    from projects.template_preview import collect_template_archive_preview_entries

    templates_root = pathlib.Path(get_annotation_templates_dir()).resolve()
    zip_buffer = io.BytesIO()
    added_arcnames: set[str] = set()
    with zipfile.ZipFile(zip_buffer, mode='w', compression=zipfile.ZIP_DEFLATED) as zip_file:
        for file_path in sorted(templates_root.rglob('*')):
            if not file_path.is_file():
                continue
            arcname = str(pathlib.Path('annotation_templates') / file_path.relative_to(templates_root))
            zip_file.write(file_path, arcname=arcname)
            added_arcnames.add(arcname)

        for arcname, source_path in collect_template_archive_preview_entries(templates_root):
            if arcname in added_arcnames:
                continue
            zip_file.write(source_path, arcname=arcname)
            added_arcnames.add(arcname)

    zip_buffer.seek(0)
    return zip_buffer.getvalue()


def _parse_import_zip_to_temp_dir(uploaded_file):
    """
    解析导入 zip 到临时目录，返回 (临时目录路径, 导入文件数量)。
    支持压缩包结构：
    1. annotation_templates/**（推荐）
    2. static/**（模板预览图等资源，导入时复制到 core/static）
    3. 直接以模板文件为根（兼容）
    """
    temp_root = tempfile.mkdtemp(prefix='annotation_templates_import_')
    temp_templates_root = pathlib.Path(temp_root) / 'annotation_templates'
    temp_static_root = pathlib.Path(temp_root) / 'static'
    temp_templates_root.mkdir(parents=True, exist_ok=True)
    temp_static_root.mkdir(parents=True, exist_ok=True)
    imported_count = 0
    has_annotation_templates_prefix = False

    with zipfile.ZipFile(uploaded_file) as zip_file:
        for member in zip_file.infolist():
            if member.is_dir():
                continue

            raw_name = (member.filename or '').strip()
            if not raw_name:
                continue

            from projects.template_preview import normalize_zip_member_parts, resolve_zip_import_target

            parts = normalize_zip_member_parts(raw_name)
            if not parts:
                continue

            output_root, relative_parts, is_templates_prefix = resolve_zip_import_target(
                parts,
                temp_templates_root,
                temp_static_root,
            )
            if is_templates_prefix:
                has_annotation_templates_prefix = True

            if not relative_parts:
                continue

            output_path = output_root.joinpath(*relative_parts)
            output_path.parent.mkdir(parents=True, exist_ok=True)
            with zip_file.open(member, 'r') as src, open(output_path, 'wb') as dst:
                shutil.copyfileobj(src, dst)
                imported_count += 1

    if imported_count == 0:
        raise ValueError('压缩包内未找到可导入的模板文件')

    if has_annotation_templates_prefix is False:
        logger.warning('Import zip does not contain annotation_templates prefix, fallback to flat-root import mode')

    return temp_root, imported_count


@extend_schema(
    tags=['Tasks Center'],
    summary='查询系统标注模板',
    description='查询系统标注模板列表，仅管理员和超级管理员可访问',
    responses={200: OpenApiResponse(description='系统模板列表')},
)
class SystemTemplateListAPI(generics.GenericAPIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not _is_admin_or_super_admin(request.user):
            return Response({'error': '仅管理员和超级管理员可访问标注模板管理'}, status=status.HTTP_403_FORBIDDEN)
        return Response(read_templates_and_groups_for_management(), status=status.HTTP_200_OK)


@extend_schema(
    tags=['Tasks Center'],
    summary='更新系统标注模板配置',
    description='更新系统标注模板的 config 字段，仅管理员和超级管理员可访问',
    responses={200: OpenApiResponse(description='更新成功')},
)
class SystemTemplateConfigUpdateAPI(generics.GenericAPIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request):
        if not _is_admin_or_super_admin(request.user):
            return Response({'error': '仅管理员和超级管理员可配置系统模板'}, status=status.HTTP_403_FORBIDDEN)

        template_id = request.data.get('template_id')
        label_config = request.data.get('label_config')
        if not template_id:
            return Response({'error': 'template_id 不能为空'}, status=status.HTTP_400_BAD_REQUEST)
        if label_config is not None and not isinstance(label_config, str):
            return Response({'error': 'label_config 必须是字符串'}, status=status.HTTP_400_BAD_REQUEST)

        config_file, template_config = _find_system_template(template_id)
        if config_file is None:
            return Response({'error': f'未找到系统模板: {template_id}'}, status=status.HTTP_404_NOT_FOUND)

        if label_config is not None:
            existing_config_xml = template_config.get('config') or ''
            try:
                _validate_label_config_code_edit(request.user, existing_config_xml, label_config)
            except PermissionError as exc:
                return Response({'error': str(exc)}, status=status.HTTP_403_FORBIDDEN)
            template_config['config'] = label_config

        from projects.template_prompts import PRE_ANNOTATE_FIELD, SMART_GENERATE_FIELD

        if normalize_bool(request.data.get('reset_smart_generate'), default=False):
            template_config.pop(SMART_GENERATE_FIELD, None)
        elif 'smart_generate_prompt_template' in request.data:
            smart = request.data.get('smart_generate_prompt_template')
            if isinstance(smart, str) and smart.strip():
                template_config[SMART_GENERATE_FIELD] = smart
            else:
                template_config.pop(SMART_GENERATE_FIELD, None)

        if normalize_bool(request.data.get('reset_pre_annotate'), default=False):
            template_config.pop(PRE_ANNOTATE_FIELD, None)
        elif 'pre_annotate_prompt_template' in request.data:
            pre = request.data.get('pre_annotate_prompt_template')
            if isinstance(pre, str) and pre.strip():
                template_config[PRE_ANNOTATE_FIELD] = pre
            else:
                template_config.pop(PRE_ANNOTATE_FIELD, None)

        with open(config_file, 'w', encoding='utf-8') as file_obj:
            yaml.safe_dump(template_config, file_obj, allow_unicode=True, sort_keys=False)

        from projects.template_prompts import invalidate_template_index_cache

        invalidate_template_index_cache()
        return Response({'message': '系统模板已保存'}, status=status.HTTP_200_OK)


@extend_schema(
    tags=['Tasks Center'],
    summary='替换系统标注模板预览图',
    description='上传预览图：同目录备份 preview.*，并同步到 static 资源目录',
    responses={200: OpenApiResponse(description='替换成功')},
)
class SystemTemplatePreviewUploadAPI(generics.GenericAPIView):
    permission_classes = [IsAuthenticated]
    parser_classes = (MultiPartParser, FormParser)

    def post(self, request):
        if not _is_admin_or_super_admin(request.user):
            return Response({'error': '仅管理员和超级管理员可替换模板预览图'}, status=status.HTTP_403_FORBIDDEN)

        from projects.template_preview import replace_template_preview

        template_id = request.data.get('template_id')
        uploaded = request.FILES.get('file') or request.FILES.get('image')
        if not template_id:
            return Response({'error': 'template_id 不能为空'}, status=status.HTTP_400_BAD_REQUEST)
        if uploaded is None:
            return Response({'error': '请上传图片文件，字段名为 file'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            payload = replace_template_preview(template_id, uploaded)
        except ValueError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as exc:
            logger.exception('Replace template preview failed')
            return Response({'error': f'预览图替换失败: {exc}'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        return Response(payload, status=status.HTTP_200_OK)


@extend_schema(
    tags=['Tasks Center'],
    summary='获取系统标注模板预览图',
    description='直接输出模板目录下最新 preview.*，供管理页展示，不依赖 static 缓存',
    responses={200: OpenApiResponse(description='预览图二进制')},
)
class SystemTemplatePreviewImageAPI(generics.GenericAPIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not _is_admin_or_super_admin(request.user):
            return Response({'error': '仅管理员和超级管理员可查看模板预览图'}, status=status.HTTP_403_FORBIDDEN)

        from django.http import FileResponse

        from projects.template_preview import get_template_preview_image_for_serve

        template_id = request.query_params.get('template_id')
        if not template_id:
            return Response({'error': 'template_id 不能为空'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            preview_path, content_type = get_template_preview_image_for_serve(template_id)
        except ValueError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_404_NOT_FOUND)
        except Exception as exc:
            logger.exception('Serve template preview image failed')
            return Response({'error': f'读取预览图失败: {exc}'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        response = FileResponse(preview_path.open('rb'), content_type=content_type)
        response['Cache-Control'] = 'no-store, max-age=0'
        return response


@extend_schema(
    tags=['Tasks Center'],
    summary='查询系统模板提示词',
    description='查询指定模板的代码智能生成与预标注提示词模板，仅管理员和超级管理员可访问',
    responses={200: OpenApiResponse(description='提示词模板内容')},
)
class SystemTemplatePromptsAPI(generics.GenericAPIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not _is_admin_or_super_admin(request.user):
            return Response({'error': '仅管理员和超级管理员可访问提示词模板管理'}, status=status.HTTP_403_FORBIDDEN)

        from projects.template_prompts import get_template_prompt_payload

        template_id = request.query_params.get('template_id')
        if not template_id:
            return Response({'error': 'template_id 不能为空'}, status=status.HTTP_400_BAD_REQUEST)

        payload = get_template_prompt_payload(template_id)
        if payload is None:
            return Response({'error': f'未找到系统模板: {template_id}'}, status=status.HTTP_404_NOT_FOUND)
        return Response(payload, status=status.HTTP_200_OK)

    def patch(self, request):
        if not _is_admin_or_super_admin(request.user):
            return Response({'error': '仅管理员和超级管理员可修改提示词模板'}, status=status.HTTP_403_FORBIDDEN)

        from projects.template_prompts import get_template_prompt_payload, save_template_prompt_fields

        template_id = request.data.get('template_id')
        if not template_id:
            return Response({'error': 'template_id 不能为空'}, status=status.HTTP_400_BAD_REQUEST)

        smart = request.data.get('smart_generate_prompt_template')
        pre = request.data.get('pre_annotate_prompt_template')
        reset_smart = normalize_bool(request.data.get('reset_smart_generate'), default=False)
        reset_pre = normalize_bool(request.data.get('reset_pre_annotate'), default=False)

        if smart is not None and not isinstance(smart, str):
            return Response({'error': 'smart_generate_prompt_template 必须是字符串'}, status=status.HTTP_400_BAD_REQUEST)
        if pre is not None and not isinstance(pre, str):
            return Response({'error': 'pre_annotate_prompt_template 必须是字符串'}, status=status.HTTP_400_BAD_REQUEST)

        saved = save_template_prompt_fields(
            template_id,
            smart_generate_prompt_template=smart,
            pre_annotate_prompt_template=pre,
            reset_smart_generate=reset_smart,
            reset_pre_annotate=reset_pre,
        )
        if not saved:
            return Response({'error': f'未找到系统模板: {template_id}'}, status=status.HTTP_404_NOT_FOUND)

        payload = get_template_prompt_payload(template_id)
        return Response(
            {'message': '提示词模板保存成功', **(payload or {})},
            status=status.HTTP_200_OK,
        )


@extend_schema(
    tags=['Tasks Center'],
    summary='导出系统标注模板',
    description='导出 annotation_templates 目录为 zip，仅管理员和超级管理员可访问',
    responses={200: OpenApiResponse(description='导出成功')},
)
class SystemTemplateExportAPI(generics.GenericAPIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not _is_admin_or_super_admin(request.user):
            return Response({'error': '仅管理员和超级管理员可导出系统模板'}, status=status.HTTP_403_FORBIDDEN)

        zip_bytes = _build_template_archive_bytes()
        filename = f'system-annotation-templates-{datetime.now().strftime("%Y%m%d%H%M%S")}.zip'
        response = HttpResponse(zip_bytes, content_type='application/zip')
        response['Content-Disposition'] = f'attachment; filename="{filename}"'
        return response


@extend_schema(
    tags=['Tasks Center'],
    summary='删除系统标注模板',
    description='删除指定模板的目录、config.yml 与关联预览图，仅管理员和超级管理员可访问',
    responses={200: OpenApiResponse(description='删除成功')},
)
class SystemTemplateDeleteAPI(generics.GenericAPIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request):
        if not _is_admin_or_super_admin(request.user):
            return Response({'error': '仅管理员和超级管理员可删除系统模板'}, status=status.HTTP_403_FORBIDDEN)

        from projects.template_preview import delete_system_template

        template_id = request.query_params.get('template_id') or request.data.get('template_id')
        if not template_id:
            return Response({'error': 'template_id 不能为空'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            payload = delete_system_template(template_id)
        except ValueError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_404_NOT_FOUND)
        except Exception as exc:
            logger.exception('Delete system template failed')
            return Response({'error': f'删除失败: {exc}'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        return Response(payload, status=status.HTTP_200_OK)


@extend_schema(
    tags=['Tasks Center'],
    summary='克隆系统标注模板',
    description='复制指定系统模板为新模板，支持自定义名称，仅管理员和超级管理员可访问',
    responses={200: OpenApiResponse(description='克隆成功')},
)
class SystemTemplateCloneAPI(generics.GenericAPIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if not _is_admin_or_super_admin(request.user):
            return Response({'error': '仅管理员和超级管理员可克隆系统模板'}, status=status.HTTP_403_FORBIDDEN)

        from projects.template_preview import clone_system_template

        source_template_id = request.data.get('source_template_id') or request.data.get('template_id')
        new_name = request.data.get('new_name') or request.data.get('title')
        if not source_template_id:
            return Response({'error': 'source_template_id 不能为空'}, status=status.HTTP_400_BAD_REQUEST)
        if not str(new_name or '').strip():
            return Response({'error': '新模板名称不能为空'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            payload = clone_system_template(source_template_id, new_name)
        except ValueError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as exc:
            logger.exception('Clone system template failed')
            return Response({'error': f'克隆失败: {exc}'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        return Response(payload, status=status.HTTP_200_OK)


@extend_schema(
    tags=['Tasks Center'],
    summary='导入系统标注模板',
    description='导入 zip 并覆盖 annotation_templates 目录，仅管理员和超级管理员可访问',
    responses={200: OpenApiResponse(description='导入成功')},
)
class SystemTemplateImportAPI(generics.GenericAPIView):
    permission_classes = [IsAuthenticated]
    parser_classes = (MultiPartParser, FormParser)

    def post(self, request):
        if not _is_admin_or_super_admin(request.user):
            return Response({'error': '仅管理员和超级管理员可导入系统模板'}, status=status.HTTP_403_FORBIDDEN)

        uploaded = request.FILES.get('file') or request.FILES.get('zip_file')
        if uploaded is None:
            return Response({'error': '请上传 zip 文件，字段名为 file'}, status=status.HTTP_400_BAD_REQUEST)

        temp_root = None
        try:
            temp_root, imported_count = _parse_import_zip_to_temp_dir(uploaded)
            source_templates_root = pathlib.Path(temp_root) / 'annotation_templates'
            source_static_root = pathlib.Path(temp_root) / 'static'
            target_templates_root = pathlib.Path(get_annotation_templates_dir()).resolve()

            shutil.rmtree(target_templates_root)
            shutil.copytree(source_templates_root, target_templates_root)

            from projects.template_preview import (
                apply_imported_static_files,
                finalize_imported_template_previews,
                sync_static_previews_to_local,
                sync_template_previews_to_static,
            )

            static_copied = apply_imported_static_files(source_static_root)
            preview_local_restored = sync_static_previews_to_local(target_templates_root)
            preview_synced = sync_template_previews_to_static(target_templates_root)
            preview_finalized = finalize_imported_template_previews(target_templates_root)

            from projects.template_prompts import invalidate_template_index_cache

            invalidate_template_index_cache()

            return Response(
                {
                    'message': '系统模板导入成功',
                    'imported_files': imported_count,
                    'static_files_copied': static_copied,
                    'preview_local_restored': preview_local_restored,
                    'preview_synced': preview_synced,
                    'preview_finalized': preview_finalized,
                },
                status=status.HTTP_200_OK,
            )
        except zipfile.BadZipFile:
            return Response({'error': '导入失败：上传文件不是有效的 zip 包'}, status=status.HTTP_400_BAD_REQUEST)
        except ValueError as exc:
            return Response({'error': f'导入失败：{exc}'}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as exc:
            logger.exception('Import system templates failed')
            return Response({'error': f'导入失败：{exc}'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
        finally:
            if temp_root and pathlib.Path(temp_root).exists():
                shutil.rmtree(temp_root, ignore_errors=True)


@extend_schema(
    tags=['Tasks Center'],
    summary='获取任务中心列表',
    description='根据用户角色返回任务列表，支持筛选和搜索',
    responses={
        200: OpenApiResponse(
            description='任务列表',
            response={
                'type': 'object',
                'properties': {
                    'count': {'type': 'integer'},
                    'results': {'type': 'array', 'items': {'type': 'object'}},
                    'user_role': {'type': 'string'},
                    'status_filters': {'type': 'object'},
                },
            },
        )
    },
)
class TasksCenterListAPI(generics.ListAPIView):
    """
    任务中心列表API
    支持：
    1. 根据用户角色返回不同的任务列表
    2. 状态筛选（根据角色不同显示不同选项）
    3. 搜索（任务名称/ID）
    """
    serializer_class = ProjectSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_class = TasksCenterFilterSet
    permission_classes = [IsAuthenticated]
    pagination_class = ProjectListPagination

    def get_queryset(self):
        """获取查询集"""
        user = self.request.user
        organization = user.active_organization
        
        # 获取用户角色
        role = get_user_role(user)
        
        # 基础查询：获取组织下的所有项目
        queryset = Project.objects.filter(organization=organization).order_by(
            '-created_at'
        )

        from users.role_utils import filter_projects_queryset_for_user

        queryset = filter_projects_queryset_for_user(queryset, user)
        
        # 如果是标注员、质检员或专家，需要过滤任务
        # 注意：由于JSONField的contains查找器在某些数据库后端不支持，
        # 我们将在list方法中进一步过滤分配给自己的任务
        if role == 'annotator' or role == 'quality_inspector' or role == 'expert':
            # 自己作为负责人的任务（通过ProjectMember）
            queryset = Project.objects.filter(
                organization=organization,
                members__user=user,
                members__enabled=True
            ).distinct()

        queryset = exclude_offline_import_projects_for_tasks_center(queryset)
        
        # 根据状态筛选
        status = self.request.query_params.get('status', 'all')
        queryset = filter_projects_by_status(queryset, status, role, user=self.request.user)
        
        # 应用其他筛选（搜索等）
        filterset = self.filterset_class(self.request.GET, queryset=queryset)
        queryset = filterset.qs
        
        return queryset.select_related('created_by').prefetch_related('members')

    def list(self, request, *args, **kwargs):
        """重写list方法，添加角色和筛选选项信息"""
        user = request.user
        role = get_user_role(user)
        status_filters = get_status_filters_for_role(role)
        
        # 如果是标注员、质检员、专家或审核员，需要先收集所有相关的项目ID（包括负责人和分配的）
        if role == 'annotator' or role == 'quality_inspector' or role == 'expert' or role == 'reviewer':
            from projects.models import Project
            from django.db.models import Q, Value
            from django.db.models.functions import JSONObject
            organization = user.active_organization
            
            # 先获取作为负责人的项目ID
            manager_project_ids = set(
                Project.objects.filter(
                    organization=organization,
                    members__user=user,
                    members__enabled=True
                ).values_list('id', flat=True)
            )
            
            # 优化：使用数据库级别的JSON查询来过滤分配的任务
            # 这样可以避免在Python中遍历所有项目
            assigned_project_ids = set()
            
            from django.db import connection
            from django.db.models.expressions import RawSQL
            import json as json_lib

            # 兼容 JSON 中 user_id 既可能是数字也可能是字符串
            def _matches_user_id(raw_user_id):
                if raw_user_id is None:
                    return False
                try:
                    normalized = int(raw_user_id) if isinstance(raw_user_id, str) else raw_user_id
                except (TypeError, ValueError):
                    return False
                return normalized == user.id
            
            if role == 'annotator':
                # 标注员：通过task_config.task_members查询
                # 支持字典列表格式：task_members = [{"user_id": 1, ...}, ...]
                if connection.vendor == 'postgresql':
                    # PostgreSQL: 使用JSONB查询，检查数组中的字典是否包含user_id
                    # 使用参数化查询避免SQL注入
                    user_dict_json = json_lib.dumps([{'user_id': user.id}])
                    user_dict_str_json = json_lib.dumps([{'user_id': str(user.id)}])
                    assigned_by_config = Project.objects.filter(
                        organization=organization
                    ).exclude(id__in=manager_project_ids).extra(
                        where=[
                            """
                            (task_config->'task_members' @> %s::jsonb
                             OR task_config_draft->'task_members' @> %s::jsonb
                             OR task_config->'task_members' @> %s::jsonb
                             OR task_config_draft->'task_members' @> %s::jsonb)
                            """,
                        ],
                        params=[user_dict_json, user_dict_json, user_dict_str_json, user_dict_str_json]
                    ).values_list('id', flat=True)
                    assigned_project_ids.update(assigned_by_config)
                else:
                    # 非PostgreSQL数据库，回退到Python过滤（但只查询需要的字段）
                    other_projects = Project.objects.filter(
                        organization=organization
                    ).exclude(id__in=manager_project_ids).only('id', 'task_config', 'task_config_draft')
                    
                    for project in other_projects:
                        config = project.task_config or project.task_config_draft or {}
                        task_members = config.get('task_members', [])
                        if isinstance(task_members, list):
                            for member in task_members:
                                if isinstance(member, dict) and _matches_user_id(member.get('user_id')):
                                    assigned_project_ids.add(project.id)
                                    break
            elif role == 'quality_inspector':
                # 质检员：通过task_config.quality_checkers查询
                # 支持两种格式：
                # 1. 整数列表：quality_checkers = [1, 2, 3]
                # 2. 字典列表：quality_checkers = [{"user_id": 1, ...}, ...]
                logger.debug(f"Quality inspector query: user_id={user.id}, manager_project_ids={manager_project_ids}")
                if connection.vendor == 'postgresql':
                    # PostgreSQL: 使用JSONB查询
                    # 先查询整数列表格式（最常见）：检查数组是否包含用户ID
                    user_id_json = json_lib.dumps([user.id])
                    user_id_str_json = json_lib.dumps([str(user.id)])
                    assigned_by_int_list = Project.objects.filter(
                        organization=organization
                    ).exclude(id__in=manager_project_ids).extra(
                        where=[
                            """
                            (task_config->'quality_checkers' @> %s::jsonb
                             OR task_config_draft->'quality_checkers' @> %s::jsonb
                             OR task_config->'quality_checkers' @> %s::jsonb
                             OR task_config_draft->'quality_checkers' @> %s::jsonb)
                            """,
                        ],
                        params=[user_id_json, user_id_json, user_id_str_json, user_id_str_json]
                    ).values_list('id', flat=True)
                    assigned_project_ids.update(assigned_by_int_list)
                    
                    # 再查询字典列表格式（向后兼容）：检查数组中的字典是否包含user_id
                    user_dict_json = json_lib.dumps([{'user_id': user.id}])
                    user_dict_str_json = json_lib.dumps([{'user_id': str(user.id)}])
                    assigned_by_dict_list = Project.objects.filter(
                        organization=organization
                    ).exclude(id__in=manager_project_ids).exclude(
                        id__in=assigned_project_ids  # 避免重复
                    ).extra(
                        where=[
                            """
                            (task_config->'quality_checkers' @> %s::jsonb
                             OR task_config_draft->'quality_checkers' @> %s::jsonb
                             OR task_config->'quality_checkers' @> %s::jsonb
                             OR task_config_draft->'quality_checkers' @> %s::jsonb)
                            """,
                        ],
                        params=[user_dict_json, user_dict_json, user_dict_str_json, user_dict_str_json]
                    ).values_list('id', flat=True)
                    assigned_project_ids.update(assigned_by_dict_list)
                    
                    # 方法3：检查task_members中role为"质检员"的成员（兼容现有数据）
                    # 由于PostgreSQL的JSONB查询比较复杂，这里使用Python过滤
                    other_projects_for_members = Project.objects.filter(
                        organization=organization
                    ).exclude(id__in=manager_project_ids).exclude(
                        id__in=assigned_project_ids  # 避免重复
                    ).only('id', 'task_config', 'task_config_draft')
                    
                    for project in other_projects_for_members:
                        config = project.task_config or project.task_config_draft or {}
                        task_members = config.get('task_members', [])
                        if isinstance(task_members, list):
                            for member in task_members:
                                if isinstance(member, dict):
                                    member_user_id = member.get('user_id')
                                    member_role = member.get('role', '')
                                    # 检查是否是质检员且用户ID匹配
                                    if (member_role == '质检员' or member_role == 'quality_inspector' or member_role == 'quality_checker') and _matches_user_id(member_user_id):
                                        assigned_project_ids.add(project.id)
                                        break
                else:
                    # 非PostgreSQL数据库，回退到Python过滤（但只查询需要的字段）
                    other_projects = Project.objects.filter(
                        organization=organization
                    ).exclude(id__in=manager_project_ids).only('id', 'task_config', 'task_config_draft')
                    
                    logger.debug(f"Quality inspector non-PG query: found {other_projects.count()} projects to check")
                    for project in other_projects:
                        config = project.task_config or project.task_config_draft or {}
                        
                        # 方法1：检查quality_checkers字段（整数列表格式：quality_checkers = [1, 2, 3]）
                        quality_checkers = config.get('quality_checkers', [])
                        logger.debug(f"Project {project.id}: quality_checkers={quality_checkers}, type={type(quality_checkers)}")
                        if isinstance(quality_checkers, list) and quality_checkers:
                            # 检查整数列表格式：quality_checkers = [1, 2, 3]
                            # 注意：JSON中数字可能是整数或字符串，需要都检查
                            for checker in quality_checkers:
                                # 检查整数格式（包括字符串形式的整数）
                                if isinstance(checker, (int, str)):
                                    try:
                                        checker_id = int(checker) if isinstance(checker, str) else checker
                                        if checker_id == user.id:
                                            assigned_project_ids.add(project.id)
                                            break
                                    except (ValueError, TypeError):
                                        continue
                                # 检查字典列表格式：quality_checkers = [{"user_id": 1, ...}, ...]
                                elif isinstance(checker, dict):
                                    checker_user_id = checker.get('user_id')
                                    if checker_user_id is not None:
                                        try:
                                            checker_id = int(checker_user_id) if isinstance(checker_user_id, str) else checker_user_id
                                            if checker_id == user.id:
                                                assigned_project_ids.add(project.id)
                                                break
                                        except (ValueError, TypeError):
                                            continue
                        
                        # 方法2：检查task_members中role为"质检员"的成员（兼容现有数据）
                        # task_members格式：[{"user_id": 1, "role": "质检员", ...}, ...]
                        task_members = config.get('task_members', [])
                        if isinstance(task_members, list):
                            for member in task_members:
                                if isinstance(member, dict):
                                    member_user_id = member.get('user_id')
                                    member_role = member.get('role', '')
                                    # 检查是否是质检员且用户ID匹配
                                    if (member_role == '质检员' or member_role == 'quality_inspector' or member_role == 'quality_checker') and _matches_user_id(member_user_id):
                                        assigned_project_ids.add(project.id)
                                        break
            elif role == 'expert':
                # 专家：通过 task_config.expert_quality_config 查询，配置项为 [{ expert_id, expert_name?, tag_list }, ...]
                expert_projects = Project.objects.filter(
                    organization=organization
                ).exclude(id__in=manager_project_ids).only('id', 'task_config', 'task_config_draft')
                for project in expert_projects:
                    config = project.task_config or project.task_config_draft or {}
                    expert_config = config.get('expert_quality_config') or []
                    if isinstance(expert_config, list):
                        for item in expert_config:
                            if isinstance(item, dict):
                                eid = item.get('expert_id')
                                if eid is not None:
                                    try:
                                        eid = int(eid) if not isinstance(eid, int) else eid
                                        if eid == user.id:
                                            assigned_project_ids.add(project.id)
                                            break
                                    except (TypeError, ValueError):
                                        pass
            elif role == 'reviewer':
                # 审核员：通过task_config.reviewers查询，类似质检员的逻辑
                logger.debug(f"Reviewer query: user_id={user.id}, manager_project_ids={manager_project_ids}")
                if connection.vendor == 'postgresql':
                    # PostgreSQL: 使用JSONB查询
                    user_id_json = json_lib.dumps([user.id])
                    user_id_str_json = json_lib.dumps([str(user.id)])
                    assigned_by_int_list = Project.objects.filter(
                        organization=organization
                    ).exclude(id__in=manager_project_ids).extra(
                        where=[
                            """
                            (task_config->'reviewers' @> %s::jsonb
                             OR task_config_draft->'reviewers' @> %s::jsonb
                             OR task_config->'reviewers' @> %s::jsonb
                             OR task_config_draft->'reviewers' @> %s::jsonb)
                            """,
                        ],
                        params=[user_id_json, user_id_json, user_id_str_json, user_id_str_json]
                    ).values_list('id', flat=True)
                    assigned_project_ids.update(assigned_by_int_list)
                    
                    # 字典列表格式
                    user_dict_json = json_lib.dumps([{'user_id': user.id}])
                    user_dict_str_json = json_lib.dumps([{'user_id': str(user.id)}])
                    assigned_by_dict_list = Project.objects.filter(
                        organization=organization
                    ).exclude(id__in=manager_project_ids).exclude(
                        id__in=assigned_project_ids
                    ).extra(
                        where=[
                            """
                            (task_config->'reviewers' @> %s::jsonb
                             OR task_config_draft->'reviewers' @> %s::jsonb
                             OR task_config->'reviewers' @> %s::jsonb
                             OR task_config_draft->'reviewers' @> %s::jsonb)
                            """,
                        ],
                        params=[user_dict_json, user_dict_json, user_dict_str_json, user_dict_str_json]
                    ).values_list('id', flat=True)
                    assigned_project_ids.update(assigned_by_dict_list)
                    
                    # 检查task_members中role为"审核员"的成员
                    other_projects_for_members = Project.objects.filter(
                        organization=organization
                    ).exclude(id__in=manager_project_ids).exclude(
                        id__in=assigned_project_ids
                    ).only('id', 'task_config', 'task_config_draft')
                    
                    for project in other_projects_for_members:
                        config = project.task_config or project.task_config_draft or {}
                        task_members = config.get('task_members', [])
                        if isinstance(task_members, list):
                            for member in task_members:
                                if isinstance(member, dict):
                                    member_user_id = member.get('user_id')
                                    member_role = member.get('role', '')
                                    if (member_role == '审核员' or member_role == 'reviewer') and _matches_user_id(member_user_id):
                                        assigned_project_ids.add(project.id)
                                        break
                else:
                    # 非PostgreSQL数据库，回退到Python过滤
                    other_projects = Project.objects.filter(
                        organization=organization
                    ).exclude(id__in=manager_project_ids).only('id', 'task_config', 'task_config_draft')
                    
                    for project in other_projects:
                        config = project.task_config or project.task_config_draft or {}
                        
                        # 检查reviewers字段
                        reviewers = config.get('reviewers', [])
                        if isinstance(reviewers, list) and reviewers:
                            for reviewer in reviewers:
                                if isinstance(reviewer, (int, str)):
                                    try:
                                        reviewer_id = int(reviewer) if isinstance(reviewer, str) else reviewer
                                        if reviewer_id == user.id:
                                            assigned_project_ids.add(project.id)
                                            break
                                    except (ValueError, TypeError):
                                        continue
                                elif isinstance(reviewer, dict):
                                    reviewer_user_id = reviewer.get('user_id')
                                    if reviewer_user_id is not None:
                                        try:
                                            reviewer_id = int(reviewer_user_id) if isinstance(reviewer_user_id, str) else reviewer_user_id
                                            if reviewer_id == user.id:
                                                assigned_project_ids.add(project.id)
                                                break
                                        except (ValueError, TypeError):
                                            continue
                        
                        # 检查task_members中role为"审核员"的成员
                        task_members = config.get('task_members', [])
                        if isinstance(task_members, list):
                            for member in task_members:
                                if isinstance(member, dict):
                                    member_user_id = member.get('user_id')
                                    member_role = member.get('role', '')
                                    if (member_role == '审核员' or member_role == 'reviewer') and _matches_user_id(member_user_id):
                                        assigned_project_ids.add(project.id)
                                        break
            
            # 合并所有相关项目ID
            all_project_ids = list(manager_project_ids | assigned_project_ids)
            
            # 如果没有相关项目，返回空查询集
            if not all_project_ids:
                queryset = Project.objects.none()
            else:
                # 使用收集到的ID重新构建queryset，确保应用所有筛选
                queryset = Project.objects.filter(
                    organization=organization,
                    id__in=all_project_ids
                ).order_by('-created_at')
                
                # 应用状态筛选
                status = request.query_params.get('status', 'all')
                queryset = filter_projects_by_status(queryset, status, role, user=user)
                
                # 应用搜索筛选
                filterset = self.filterset_class(request.GET, queryset=queryset)
                queryset = filterset.qs
                queryset = exclude_offline_import_projects_for_tasks_center(queryset)
                queryset = queryset.select_related('created_by').prefetch_related('members')
        else:
            # 非标注员角色，使用原始的get_queryset逻辑
            queryset = self.filter_queryset(self.get_queryset())
        
        page = self.paginate_queryset(queryset)
        
        # 预先获取所有数据源/数据集信息，避免 N+1 查询
        # 说明：任务中心展示口径统一为“数据源名称”；
        # 对历史配置中仅有 dataset_id 的任务，回退到 dataset 关联的数据源名称（再回退 dataset 名称）。
        from data_sources.models import DataSource
        from datasets.models import Dataset

        def normalize_related_id(raw_id):
            if raw_id in (None, ''):
                return None
            try:
                return int(raw_id)
            except (TypeError, ValueError):
                return None

        related_ids = set()
        instances_list = list(page if page is not None else queryset)
        for instance in instances_list:
            config = instance.task_config or instance.task_config_draft or {}
            data_source_id = normalize_related_id(config.get('data_source_id'))
            dataset_id = normalize_related_id(config.get('dataset_id'))
            if data_source_id:
                related_ids.add(data_source_id)
            if dataset_id:
                related_ids.add(dataset_id)

        data_sources_dict = {}
        data_source_structures_dict = {}
        datasets_dict = {}
        if related_ids:
            data_sources = DataSource.objects.filter(id__in=related_ids).values('id', 'name', 'data_structure')
            data_sources_dict = {d['id']: d['name'] for d in data_sources}
            data_source_structures_dict = {d['id']: d.get('data_structure') for d in data_sources}
            datasets = Dataset.objects.filter(id__in=related_ids).values('id', 'name', 'data_source__name', 'data_source__data_structure')
            datasets_dict = {
                d['id']: {
                    'dataset_name': d.get('name'),
                    'data_source_name': d.get('data_source__name'),
                    'data_structure': d.get('data_source__data_structure'),
                }
                for d in datasets
            }

        data_structure_display_map = {
            'structured': '结构化数据',
            'media': '媒体文件',
            'time_series': '时间序列',
            'time_series_multi': '时间序列（多个）',
            'text_info': '文本文件',
            'point_matrix_3d': '3D点阵',
        }
        
        from tasks.models import Annotation, Task
        from tasks.choices import TaskStatusChoices
        from tasks.quality_stats import quality_score_denominator_q, quality_score_first_pass_q

        project_ids = [instance.id for instance in instances_list]
        total_tasks_by_project = {}
        annotated_count_by_project = {}
        quality_checked_count_by_project = {}
        first_pass_count_by_project = {}
        correction_count_by_project = {}
        my_correction_count_by_project = {}
        if project_ids:
            task_queryset = Task.objects.filter(project_id__in=project_ids)
            total_tasks_by_project = dict(
                task_queryset.values_list('project_id').annotate(total=Count('id'))
            )
            # 已标注子任务数：已进入质检及之后环节（含终端「已完成」）。若不含「已完成」，全部完成后此处为 0，与质检进度不一致。
            annotated_count_by_project = dict(
                task_queryset
                .filter(
                    task_status__in=[
                        TaskStatusChoices.QUALITY_CHECKING,
                        TaskStatusChoices.RECHECK,
                        TaskStatusChoices.REVIEWING,
                        TaskStatusChoices.RECHECKING,
                        TaskStatusChoices.COMPLETED,
                    ]
                )
                .values_list('project_id')
                .annotate(total=Count('id'))
            )
            qc_done_base = task_queryset.filter(quality_score_denominator_q())
            quality_checked_count_by_project = dict(
                qc_done_base.values_list('project_id').annotate(total=Count('id'))
            )
            first_pass_count_by_project = dict(
                task_queryset.filter(quality_score_first_pass_q())
                .values_list('project_id')
                .annotate(total=Count('id'))
            )
            correction_count_by_project = dict(
                task_queryset
                .filter(task_status=TaskStatusChoices.CORRECTION)
                .values_list('project_id')
                .annotate(total=Count('id'))
            )
            if role == 'annotator':
                my_correction_count_by_project = dict(
                    Task.objects.filter(
                        project_id__in=project_ids,
                        task_status=TaskStatusChoices.CORRECTION,
                    )
                    .filter(
                        Exists(
                            Annotation.objects.filter(
                                task_id=OuterRef('pk'),
                                completed_by_id=user.id,
                                was_cancelled=False,
                            )
                        )
                    )
                    .values('project_id')
                    .annotate(total=Count('id'))
                    .values_list('project_id', 'total')
                )

        if page is not None:
            serializer = self.get_serializer(page, many=True)
            # 为每个任务添加task_config和task_members信息
            results = []
            # 检查是否是管理员或超级管理员
            from users.role_utils import is_org_admin

            is_admin_or_super_admin = is_org_admin(user)
            
            for item, instance in zip(serializer.data, page):
                # 与 retrieve 一致：草稿优先用 task_config_draft，否则用 task_config
                if getattr(instance, 'is_draft', False) and instance.task_config_draft:
                    config = instance.task_config_draft
                else:
                    config = instance.task_config or instance.task_config_draft or {}
                task_members = config.get('task_members', [])
                # task_managers 独立字段：仅从 config 读取，不与 task_members 混着处理
                task_managers = config.get('task_managers', [])
                if not isinstance(task_managers, list):
                    task_managers = list(task_managers) if task_managers else []
                
                # 直接使用 project_status 字段（已经是中文值，不需要映射）
                project_status = instance.project_status or '草稿'
                
                # 检查草稿状态权限：只有创建者、管理员、超级管理员可见
                is_draft = project_status == '草稿' or project_status == 'CREATED'
                if is_draft:
                    is_creator = instance.created_by_id == user.id
                    if not (is_creator or is_admin_or_super_admin):
                        # 如果不是创建者且不是管理员，跳过这个任务
                        continue
                
                # 获取数据源名称（展示口径统一为数据源）
                data_source_name = '未关联'
                data_source_id = normalize_related_id(config.get('data_source_id'))
                dataset_id = normalize_related_id(config.get('dataset_id'))
                for related_id in (data_source_id, dataset_id):
                    if related_id and related_id in data_sources_dict:
                        data_source_name = data_sources_dict[related_id]
                        break
                if data_source_name == '未关联':
                    for related_id in (dataset_id, data_source_id):
                        dataset_info = datasets_dict.get(related_id) if related_id else None
                        if dataset_info:
                            data_source_name = (
                                dataset_info.get('data_source_name')
                                or dataset_info.get('dataset_name')
                                or '未关联'
                            )
                            break
                
                data_structure = ''
                data_structure_display = '-'
                for related_id in (data_source_id, dataset_id):
                    if related_id and related_id in data_source_structures_dict:
                        data_structure = str(data_source_structures_dict.get(related_id) or '').strip().lower()
                        break
                if not data_structure:
                    for related_id in (dataset_id, data_source_id):
                        dataset_info = datasets_dict.get(related_id) if related_id else None
                        if dataset_info and dataset_info.get('data_structure'):
                            data_structure = str(dataset_info.get('data_structure') or '').strip().lower()
                            break
                if data_structure:
                    data_structure_display = data_structure_display_map.get(data_structure, data_structure)

                annotation_template_display, task_type, template_name = build_annotation_template_display(config)
                
                total_tasks = total_tasks_by_project.get(instance.id, 0)
                project_id = instance.id
                annotated_count = annotated_count_by_project.get(project_id, 0)
                quality_checked_count = quality_checked_count_by_project.get(project_id, 0)
                first_pass_count = first_pass_count_by_project.get(project_id, 0)
                # 质量分数 = 质检首次通过(quality_result=9) / 已质检子任务数 * 100，保留两位四舍五入；未启动质检不展示
                if quality_checked_count > 0:
                    quality_score = round(float(first_pass_count) / quality_checked_count * 100, 2)
                else:
                    quality_score = None
                min_quality_score = config.get('min_quality_score')
                if min_quality_score is not None:
                    try:
                        min_quality_score = int(min_quality_score)
                    except (TypeError, ValueError):
                        min_quality_score = None
                
                # 整改中子任务数：用于质检中/复检中状态下标注员判断是否展示"标注"按钮（标注员为本人待整改数）
                has_correction_tasks = 0
                if project_status in ('质检中', '复检中', 'QUALITY_CHECKING', 'RECHECK'):
                    if role == 'annotator':
                        has_correction_tasks = my_correction_count_by_project.get(project_id, 0)
                    else:
                        has_correction_tasks = correction_count_by_project.get(project_id, 0)
                
                # 添加额外字段；manual_check_percentage 不可为 null，默认 100 表示 100%
                item['task_config'] = {
                    **config,
                    'manual_check_percentage': config.get('manual_check_percentage') if config.get('manual_check_percentage') is not None else 100,
                }
                item['task_members'] = task_members
                item['task_managers'] = task_managers
                item['data_source_name'] = data_source_name
                item['dataset_name'] = data_source_name
                item['data_structure'] = data_structure
                item['data_structure_display'] = data_structure_display
                item['task_type'] = task_type
                item['template_name'] = template_name
                item['annotation_template_display'] = annotation_template_display
                item['project_status'] = project_status
                item['annotation_progress'] = annotated_count  # 已标注的子任务数
                item['quality_progress'] = quality_checked_count  # 已质检的子任务数
                item['total_tasks'] = total_tasks  # 总子任务数
                item['quality_score'] = quality_score  # 质量分数（未启动质检为 None）
                item['min_quality_score'] = min_quality_score  # 最低质量分数
                item['has_correction_tasks'] = has_correction_tasks  # 整改中子任务数
                results.append(item)
            
            response = self.get_paginated_response(results)
            # 添加额外信息
            response.data['user_role'] = role
            response.data['status_filters'] = status_filters
            return response
        
        serializer = self.get_serializer(queryset, many=True)
        # 为每个任务添加task_config和task_members信息
        results = []
        # 检查是否是管理员或超级管理员
        from users.role_utils import is_org_admin

        is_admin_or_super_admin = is_org_admin(user)
        
        for item, instance in zip(serializer.data, queryset):
            # 与 retrieve 一致：草稿优先用 task_config_draft，否则用 task_config
            if getattr(instance, 'is_draft', False) and instance.task_config_draft:
                config = instance.task_config_draft
            else:
                config = instance.task_config or instance.task_config_draft or {}
            task_members = config.get('task_members', [])
            # task_managers 独立字段：仅从 config 读取，不与 task_members 混着处理
            task_managers = config.get('task_managers', [])
            if not isinstance(task_managers, list):
                task_managers = list(task_managers) if task_managers else []
            
            # 直接使用 project_status 字段（已经是中文值，不需要映射）
            project_status = instance.project_status or '草稿'
            
            # 检查草稿状态权限：只有创建者、管理员、超级管理员可见
            is_draft = project_status == '草稿' or project_status == 'CREATED'
            if is_draft:
                is_creator = instance.created_by_id == user.id
                if not (is_creator or is_admin_or_super_admin):
                    # 如果不是创建者且不是管理员，跳过这个任务
                    continue
            
            # 获取数据源名称（展示口径统一为数据源）
            data_source_name = '未关联'
            data_source_id = normalize_related_id(config.get('data_source_id'))
            dataset_id = normalize_related_id(config.get('dataset_id'))
            for related_id in (data_source_id, dataset_id):
                if related_id and related_id in data_sources_dict:
                    data_source_name = data_sources_dict[related_id]
                    break
            if data_source_name == '未关联':
                for related_id in (dataset_id, data_source_id):
                    dataset_info = datasets_dict.get(related_id) if related_id else None
                    if dataset_info:
                        data_source_name = (
                            dataset_info.get('data_source_name')
                            or dataset_info.get('dataset_name')
                            or '未关联'
                        )
                        break
            
            data_structure = ''
            data_structure_display = '-'
            for related_id in (data_source_id, dataset_id):
                if related_id and related_id in data_source_structures_dict:
                    data_structure = str(data_source_structures_dict.get(related_id) or '').strip().lower()
                    break
            if not data_structure:
                for related_id in (dataset_id, data_source_id):
                    dataset_info = datasets_dict.get(related_id) if related_id else None
                    if dataset_info and dataset_info.get('data_structure'):
                        data_structure = str(dataset_info.get('data_structure') or '').strip().lower()
                        break
            if data_structure:
                data_structure_display = data_structure_display_map.get(data_structure, data_structure)

            annotation_template_display, task_type, template_name = build_annotation_template_display(config)
            
            total_tasks = total_tasks_by_project.get(instance.id, 0)
            project_id = instance.id
            annotated_count = annotated_count_by_project.get(project_id, 0)
            quality_checked_count = quality_checked_count_by_project.get(project_id, 0)
            first_pass_count = first_pass_count_by_project.get(project_id, 0)
            # 质量分数 = 质检首次通过(quality_result=9) / 已质检子任务数 * 100，保留两位四舍五入；未启动质检不展示
            if quality_checked_count > 0:
                quality_score = round(float(first_pass_count) / quality_checked_count * 100, 2)
            else:
                quality_score = None
            min_quality_score = config.get('min_quality_score')
            if min_quality_score is not None:
                try:
                    min_quality_score = int(min_quality_score)
                except (TypeError, ValueError):
                    min_quality_score = None
            
            # 整改中子任务数（标注员为本人待整改数）
            has_correction_tasks = 0
            if project_status in ('质检中', '复检中', 'QUALITY_CHECKING', 'RECHECK'):
                if role == 'annotator':
                    has_correction_tasks = my_correction_count_by_project.get(project_id, 0)
                else:
                    has_correction_tasks = correction_count_by_project.get(project_id, 0)
            
            # 添加额外字段
            item['task_config'] = config
            item['task_members'] = task_members
            item['task_managers'] = task_managers
            item['data_source_name'] = data_source_name
            item['dataset_name'] = data_source_name
            item['data_structure'] = data_structure
            item['data_structure_display'] = data_structure_display
            item['task_type'] = task_type
            item['template_name'] = template_name
            item['annotation_template_display'] = annotation_template_display
            item['project_status'] = project_status
            item['annotation_progress'] = annotated_count  # 已标注的子任务数
            item['quality_progress'] = quality_checked_count  # 已质检的子任务数
            item['total_tasks'] = total_tasks  # 总子任务数
            item['quality_score'] = quality_score  # 质量分数（未启动质检为 None）
            item['min_quality_score'] = min_quality_score  # 最低质量分数
            item['has_correction_tasks'] = has_correction_tasks  # 整改中子任务数
            results.append(item)
        
        response_data = {
            'count': len(results),
            'results': results,
            'user_role': role,
            'status_filters': status_filters,
        }
        return Response(response_data)


@extend_schema(
    tags=['Tasks Center'],
    summary='创建任务配置',
    description='创建新任务或保存任务配置草稿',
    request=TaskConfigSerializer,
    responses={
        201: OpenApiResponse(description='任务创建成功'),
        200: OpenApiResponse(description='草稿保存成功'),
    },
)
class TaskConfigCreateAPI(generics.CreateAPIView):
    """创建任务配置API"""
    serializer_class = TaskConfigSerializer
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(POST=all_permissions.projects_create)

    def create(self, request, *args, **kwargs):
        # 判断是保存草稿还是创建任务
        is_draft = request.data.get('save_as_draft', False)
        serializer = self.get_serializer(data=request.data, context={'save_as_draft': is_draft})
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        
        # 构建任务配置对象
        # 兼容旧字段data_source_id，优先使用dataset_id
        dataset_id = data.get('dataset_id') or data.get('data_source_id')
        template_id = data.get('template_id')
        template_name = data.get('template_name') or template_id
        labels = data.get('labels', [])
        
        # 处理label_config：优先使用前端提供的完整配置，否则从模板生成（有标签则合并，无标签则用模板默认）
        label_config = data.get('label_config') or (request.data.get('label_config') or None)
        if isinstance(label_config, str) and not label_config.strip():
            label_config = None
        if not label_config and template_id:
            # 仅选择模板、未自定义标签时，也使用模板的默认配置，确保 config_has_control_tags 为 True
            template_config = get_template_config_by_id(template_id)
            if template_config:
                label_config = merge_labels_into_config(template_config, labels or [])
            elif labels:
                logger.warning(f"Template {template_id} not found, cannot merge labels")

        user_provided_label_config = data.get('label_config') or (request.data.get('label_config') or None)
        if isinstance(user_provided_label_config, str) and user_provided_label_config.strip():
            baseline_config = get_template_config_by_id(template_id) if template_id else ''
            try:
                _validate_label_config_code_edit(
                    request.user,
                    baseline_config or '',
                    user_provided_label_config,
                )
            except PermissionError as exc:
                return Response({'error': str(exc)}, status=status.HTTP_403_FORBIDDEN)
        
        # task_managers 独立字段：仅保存请求中的负责人 ID 列表，不与 task_members 混着处理
        task_managers_raw = data.get('task_managers')
        if task_managers_raw is None:
            task_managers_raw = []
        task_managers_raw = task_managers_raw if isinstance(task_managers_raw, list) else list(task_managers_raw or [])
        task_config = {
            'dataset_id': dataset_id,
            'data_source_id': dataset_id,  # 保持兼容
            'task_members': data.get('task_members', []),
            'task_managers': task_managers_raw,
            'task_sort_method': data.get('task_sort_method', 'id_asc'),
            'file_conversion_tool': str(data.get('file_conversion_tool') or '').strip(),
            'file_conversion_output_formats': data.get('file_conversion_output_formats') or ['markdown'],
            # 步骤2 第3部分: 标注重叠配置
            'annotator_count_per_task': data.get('annotator_count_per_task', 1),
            # 临时隐藏：一致性配置不生效，统一按关闭存储
            'calculate_consistency': False,
            'consistency_threshold': data.get('consistency_threshold', 70),
            'template_category': data.get('template_category'),
            'template_id': template_id,
            'template_name': template_name,
            'preannotation_enabled': data.get('preannotation_enabled', False),
            'preannotation_model': data.get('preannotation_model'),
            'preannotation_llm_enabled': data.get('preannotation_llm_enabled', True),
            'preannotation_small_model_enabled': data.get('preannotation_small_model_enabled', False),
            'preannotation_small_model_service_id': data.get('preannotation_small_model_service_id'),
            'preannotation_small_model_api_url': data.get('preannotation_small_model_api_url'),
            'confidence_threshold_enabled': data.get('confidence_threshold_enabled', False),
            'confidence_threshold': data.get('confidence_threshold'),
            'label_system_id': data.get('label_system_id'),
            'labels': labels,
            # Step3: 已有标注导入
            'import_enabled': data.get('import_enabled', False),
            'import_source': data.get('import_source') or 'auto_scan',
            'import_format': data.get('import_format'),
            'import_file_upload_id': data.get('import_file_upload_id'),
            'import_zip_path': data.get('import_zip_path'),
            'import_file_name': data.get('import_file_name'),
            'import_strategy': 'replace',
            'quality_check_items': data.get('quality_check_items', []),
            # 抽样检查比例：仅存 manual_check_percentage，不可为 null，默认 100 表示 100%
            'manual_check_percentage': (
                data.get('manual_check_percentage') if data.get('manual_check_percentage') is not None
                else data.get('sampling_check_percentage') if data.get('sampling_check_percentage') is not None
                else 100
            ),
            'quality_checkers': data.get('quality_checkers', []),
            'expert_quality_config': data.get('expert_quality_config', []),
            'quality_tag_list': _dedupe_quality_tag_list(data.get('expert_quality_config', [])),
            # 步骤4: 质量配置 - 基础质量规则
            'min_quality_score': data.get('min_quality_score', 95),
            # 步骤4: 质量配置 - 标注员基准评估
            'enable_benchmark_assessment': data.get('enable_benchmark_assessment', False),
            'benchmark_threshold': data.get('benchmark_threshold'),
            'benchmark_fail_action': data.get('benchmark_fail_action'),
            # 步骤4: 质量配置 - 3. 质检拒绝/整改策略（合并原低质量任务处理）
            'low_quality_action': data.get('low_quality_action', 'return'),
            'return_correction_count': data.get('return_correction_count', 2),
            # 步骤4: 质量配置 - 质量权重配置（暂时隐藏）
            'quality_weights': data.get('quality_weights', {}),
            # 步骤4: 质量配置 - 标注员任务量限制
            'limit_annotator_workload': data.get('limit_annotator_workload', False),
            'max_daily_tasks': data.get('max_daily_tasks'),
            'auto_suspend_on_limit': data.get('auto_suspend_on_limit', False),
            # 步骤4: 质量配置 - 质检基础规则（已合并到基础质量规则中展示）
            'review_mode': data.get('review_mode', 'parallel'),
            'min_reviewers': data.get('min_reviewers', 1),
            'require_manager_approval': data.get('require_manager_approval', True),
            'auto_assign_reviewers': data.get('auto_assign_reviewers', True),
            'review_completion_condition': data.get('review_completion_condition'),
            'sampling_review_percentage': data.get('sampling_review_percentage'),
            # “质检不通过后处理”选项暂时隐藏：固定默认策略，不使用前端传入值
            'reject_action': 'return_to_annotator',
            'correction_limit': '2',
            'require_reject_reason': data.get('require_reject_reason', True),
            # 步骤4: 质量配置 - 质检任务排序
            'review_sort_mode': data.get('review_sort_mode'),
            # 步骤4: 质量配置 - 质检辅助参考
            # 临时隐藏：质检辅助参考整项不生效，统一按关闭存储
            'show_consistency_diff': False,
            'show_standard_ref': False,
        }
        task_config = _sync_small_model_api_url(
            organization_id=request.user.active_organization_id,
            task_config=task_config,
            strict=not is_draft,
        )
        
        if is_draft:
            # 保存草稿
            project = Project.objects.create(
                title=data.get('task_name', '未命名任务'),
                description=data.get('task_description', ''),
                task_number_code=data.get('task_number_code'),
                planned_start_time=data.get('planned_start_time'),
                planned_end_time=data.get('planned_end_time'),
                task_config_draft=task_config,
                label_config=label_config,  # 保存合并后的label_config
                is_draft=True,
                organization=request.user.active_organization,
                created_by=request.user,
            )
            # 保存草稿时也保存任务负责人（0109变更：从所有用户中选择）
            if data.get('task_managers'):
                managers = User.objects.filter(
                    id__in=data.get('task_managers'),
                    active_organization=request.user.active_organization
                )
                # 创建成员关系
                if managers.exists():
                    ProjectMember.objects.bulk_create([
                        ProjectMember(project=project, user=manager, enabled=True)
                        for manager in managers
                    ])
            
            # 确保状态设置为草稿（CREATED）
            from fsm.state_manager import StateManager
            from fsm.state_choices import ProjectStateChoices
            from core.current_request import CurrentContext
            CurrentContext.set_user(request.user)
            try:
                current_state = StateManager.get_current_state_value(project)
                # 如果状态为空或不是CREATED，则初始化或设置为CREATED
                if current_state is None or current_state != ProjectStateChoices.CREATED:
                    # 注意：不能使用execute_transition('project_created')，因为它只在创建时执行
                    # 对于已存在的项目，直接使用transition_state设置状态，并强制创建状态记录
                    StateManager.transition_state(
                        entity=project,
                        new_state=ProjectStateChoices.CREATED,
                        transition_name='project_initialized',
                        user=request.user,
                        organization_id=request.user.active_organization_id,
                        reason='初始化任务状态为草稿',
                        force_state_record=True  # 强制创建状态记录
                    )
            except Exception as e:
                logger.warning(f"Failed to set project state to CREATED: {e}")

            if _maybe_init_pre_annotate_prompt_for_task(project, template_id, label_config):
                project.save(update_fields=['pre_annotate_system_prompt'])

            return Response({'id': project.id, 'message': '草稿保存成功'}, status=status.HTTP_200_OK)
        else:
            # 创建正式任务（默认状态也是草稿）
            project = Project.objects.create(
                title=data.get('task_name'),
                description=data.get('task_description', ''),
                task_number_code=data.get('task_number_code'),
                planned_start_time=data.get('planned_start_time'),
                planned_end_time=data.get('planned_end_time'),
                task_config=task_config,
                label_config=label_config,  # 保存合并后的label_config
                is_draft=False,
                organization=request.user.active_organization,
                created_by=request.user,
            )
            
            # 添加任务负责人（0109变更：从所有用户中选择）
            if data.get('task_managers'):
                managers = User.objects.filter(
                    id__in=data.get('task_managers'),
                    active_organization=request.user.active_organization
                )
                # 创建成员关系
                if managers.exists():
                    ProjectMember.objects.bulk_create([
                        ProjectMember(project=project, user=manager, enabled=True)
                        for manager in managers
                    ])
            
            # 确保状态设置为草稿（CREATED）- 任务默认状态为草稿
            from fsm.state_manager import StateManager
            from fsm.state_choices import ProjectStateChoices
            from core.current_request import CurrentContext
            CurrentContext.set_user(request.user)
            try:
                current_state = StateManager.get_current_state_value(project)
                # 如果状态为空或不是CREATED，则初始化或设置为CREATED
                # 注意：不能使用execute_transition('project_created')，因为项目已经创建完成
                # 对于已存在的项目，直接使用transition_state设置状态，并强制创建状态记录
                if current_state is None or current_state != ProjectStateChoices.CREATED:
                    StateManager.transition_state(
                        entity=project,
                        new_state=ProjectStateChoices.CREATED,
                        transition_name='project_initialized',
                        user=request.user,
                        organization_id=request.user.active_organization_id,
                        reason='初始化任务状态为草稿',
                        force_state_record=True  # 强制创建状态记录
                    )
            except Exception as e:
                logger.warning(f"Failed to set project state to CREATED: {e}")

            if _maybe_init_pre_annotate_prompt_for_task(project, template_id, label_config):
                project.save(update_fields=['pre_annotate_system_prompt'])

            return Response({'id': project.id, 'message': '任务创建成功'}, status=status.HTTP_201_CREATED)


@extend_schema(
    tags=['Tasks Center'],
    summary='更新任务配置',
    description='更新已有任务的配置或保存草稿',
    request=TaskConfigSerializer,
    responses={
        200: OpenApiResponse(description='任务配置更新成功'),
    },
)
class TaskConfigUpdateAPI(generics.UpdateAPIView):
    """更新任务配置API"""
    serializer_class = TaskConfigSerializer
    queryset = Project.objects.all()
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(PATCH=all_permissions.projects_change, PUT=all_permissions.projects_change)

    def get_queryset(self):
        return Project.objects.filter(organization=self.request.user.active_organization)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)
        instance = self.get_object()
        denied = _deny_if_project_access_forbidden(request, instance)
        if denied:
            return denied
        instance.refresh_from_db()
        # 判断是保存草稿还是更新配置
        is_draft = request.data.get('save_as_draft', False)
        serializer = self.get_serializer(data=request.data, partial=partial, context={'save_as_draft': is_draft})
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        
        # 更新基本信息
        instance.title = data.get('task_name', instance.title)
        instance.description = data.get('task_description', instance.description)
        instance.task_number_code = data.get('task_number_code', instance.task_number_code)
        instance.planned_start_time = data.get('planned_start_time', instance.planned_start_time)
        instance.planned_end_time = data.get('planned_end_time', instance.planned_end_time)
        
        # 获取现有配置：写入 task_config 时优先以 task_config_draft 为基准，避免用已过期的 task_config 覆盖正确数据
        if is_draft:
            existing_config = instance.task_config or instance.task_config_draft or {}
        else:
            existing_config = instance.task_config_draft or instance.task_config or {}
        
        # 检查验证后的数据中是否包含特定字段（用于判断是否使用新值）
        # 注意：对于 task_members，我们同时检查 request.data 和 validated_data
        # 因为序列化器可能在某些情况下不包含该字段，但前端确实发送了
        data_has_field = lambda field: field in data
        request_has_field = lambda field: field in request.data
        
        # 构建任务配置对象
        # 兼容旧字段data_source_id，优先使用dataset_id
        dataset_id = data.get('dataset_id') or data.get('data_source_id') or existing_config.get('dataset_id') or existing_config.get('data_source_id')
        template_id = data.get('template_id') or existing_config.get('template_id')
        labels = data.get('labels')
        if labels is None:
            labels = existing_config.get('labels', [])
        
        # 处理label_config：优先使用前端提供的完整配置，否则将标签合并到模板配置中
        label_config = None
        # 优先使用前端提供的完整配置
        if data_has_field('label_config'):
            label_config = data.get('label_config')
        elif request_has_field('label_config'):
            # 如果 validated_data 中没有，但从 request.data 中有，使用 request.data 中的值
            raw_label_config = request.data.get('label_config')
            if raw_label_config:
                label_config = raw_label_config

        # 空字符串不是有效 XML；前端未完成模板配置时可能传空值，这里按“未更新 label_config”处理
        if isinstance(label_config, str) and not label_config.strip():
            label_config = None
        
        # 仅选择模板时也从模板生成（有标签则合并，无标签则用模板默认），确保 config_has_control_tags 为 True
        if not label_config and template_id:
            template_config = get_template_config_by_id(template_id)
            if template_config:
                label_config = merge_labels_into_config(template_config, labels or [])
            elif labels:
                logger.warning(f"Template {template_id} not found, cannot merge labels")
        # 模板缺失或未指定时，若本次提交了 labels，则基于当前 label_config 同步标签。
        # 解决“重置后只改标签，启动时仍沿用旧标签”的问题。
        if label_config is None and data_has_field('labels'):
            existing_label_config = instance.label_config
            if existing_label_config:
                label_config = merge_labels_into_config(existing_label_config, labels or [])

        user_submitted_label_config = None
        if data_has_field('label_config'):
            user_submitted_label_config = data.get('label_config')
        elif request_has_field('label_config'):
            user_submitted_label_config = request.data.get('label_config')
        if isinstance(user_submitted_label_config, str) and user_submitted_label_config.strip():
            baseline_config = instance.label_config or ''
            if not baseline_config and template_id:
                baseline_config = get_template_config_by_id(template_id) or ''
            try:
                _validate_label_config_code_edit(
                    request.user,
                    baseline_config,
                    user_submitted_label_config,
                )
            except PermissionError as exc:
                return Response({'error': str(exc)}, status=status.HTTP_403_FORBIDDEN)
        
        # 处理 task_members：优先使用 validated_data，如果不存在则从 request.data 获取
        # 这样可以确保即使序列化器没有包含该字段，我们也能正确保存
        task_members = existing_config.get('task_members', [])
        if data_has_field('task_members'):
            task_members = data['task_members']
        elif request_has_field('task_members'):
            # 如果 validated_data 中没有，但从 request.data 中有，使用 request.data 中的值
            raw_task_members = request.data.get('task_members')
            if raw_task_members is not None:
                if isinstance(raw_task_members, list):
                    task_members = raw_task_members
                elif isinstance(raw_task_members, str):
                    # 兼容 form 提交时被序列化成 JSON 字符串的情况
                    try:
                        task_members = json.loads(raw_task_members)
                        if not isinstance(task_members, list):
                            task_members = existing_config.get('task_members', [])
                    except (TypeError, ValueError):
                        logger.warning("task_members string is not valid JSON, keeping existing")
                else:
                    logger.warning(f"Invalid task_members format: {type(raw_task_members)}, expected list")
        
        # task_managers 独立字段：仅从请求或现有配置读取，不与 task_members 混着处理
        task_managers = existing_config.get('task_managers')
        if data_has_field('task_managers'):
            task_managers = data.get('task_managers')
        elif request_has_field('task_managers') and request.data.get('task_managers') is not None:
            raw = request.data.get('task_managers')
            if isinstance(raw, list):
                task_managers = raw
            elif isinstance(raw, str):
                try:
                    task_managers = json.loads(raw)
                    if not isinstance(task_managers, list):
                        task_managers = existing_config.get('task_managers')
                except (TypeError, ValueError):
                    task_managers = existing_config.get('task_managers')
            else:
                task_managers = existing_config.get('task_managers')
        if task_managers is None:
            task_managers = []
        if not isinstance(task_managers, list):
            task_managers = list(task_managers) if task_managers else []

        file_conversion_tool = str(existing_config.get('file_conversion_tool') or '').strip()
        if data_has_field('file_conversion_tool'):
            file_conversion_tool = str(data.get('file_conversion_tool') or '').strip()
        elif request_has_field('file_conversion_tool'):
            file_conversion_tool = str(request.data.get('file_conversion_tool') or '').strip()

        file_conversion_output_formats = existing_config.get('file_conversion_output_formats') or ['markdown']
        if data_has_field('file_conversion_output_formats'):
            file_conversion_output_formats = data.get('file_conversion_output_formats') or ['markdown']
        elif request_has_field('file_conversion_output_formats') and request.data.get('file_conversion_output_formats') is not None:
            raw_formats = request.data.get('file_conversion_output_formats')
            file_conversion_output_formats = raw_formats if isinstance(raw_formats, list) else ['markdown']
        
        # 合并现有配置和新数据
        # 如果验证后的数据中包含字段，使用新值；否则保留现有值
        task_config = {
            'dataset_id': dataset_id,
            'data_source_id': dataset_id,  # 保持兼容
            'task_members': task_members,  # 使用处理后的 task_members
            'task_managers': task_managers,  # 仅负责人，不与 task_members 混淆
            'task_sort_method': data.get('task_sort_method', 'id_asc') if data_has_field('task_sort_method') else existing_config.get('task_sort_method', 'id_asc'),
            'file_conversion_tool': file_conversion_tool,
            'file_conversion_output_formats': file_conversion_output_formats,
            # 步骤2 第3部分: 标注重叠配置
            'annotator_count_per_task': data.get('annotator_count_per_task', 1) if data_has_field('annotator_count_per_task') else existing_config.get('annotator_count_per_task', 1),
            # 临时隐藏：一致性配置不生效，统一按关闭存储
            'calculate_consistency': False,
            'consistency_threshold': data.get('consistency_threshold', 70) if data_has_field('consistency_threshold') else existing_config.get('consistency_threshold', 70),
            'template_category': data.get('template_category') if data_has_field('template_category') else existing_config.get('template_category'),
            'template_id': template_id,
            'template_name': (
                data.get('template_name') if data_has_field('template_name')
                else existing_config.get('template_name') or template_id
            ),
            'preannotation_enabled': data.get('preannotation_enabled', False) if data_has_field('preannotation_enabled') else existing_config.get('preannotation_enabled', False),
            'preannotation_model': data.get('preannotation_model') if data_has_field('preannotation_model') else existing_config.get('preannotation_model') or existing_config.get('preannotation_model_id'),
            'preannotation_llm_enabled': data.get('preannotation_llm_enabled', True) if data_has_field('preannotation_llm_enabled') else existing_config.get('preannotation_llm_enabled', True),
            'preannotation_small_model_enabled': data.get('preannotation_small_model_enabled', False) if data_has_field('preannotation_small_model_enabled') else existing_config.get('preannotation_small_model_enabled', False),
            'preannotation_small_model_service_id': data.get('preannotation_small_model_service_id') if data_has_field('preannotation_small_model_service_id') else existing_config.get('preannotation_small_model_service_id'),
            'preannotation_small_model_api_url': data.get('preannotation_small_model_api_url') if data_has_field('preannotation_small_model_api_url') else existing_config.get('preannotation_small_model_api_url'),
            'confidence_threshold_enabled': (
                data.get('confidence_threshold_enabled', False)
                if data_has_field('confidence_threshold_enabled')
                else existing_config.get('confidence_threshold_enabled', False)
            ),
            'confidence_threshold': data.get('confidence_threshold') if data_has_field('confidence_threshold') else existing_config.get('confidence_threshold'),
            'label_system_id': data.get('label_system_id') if data_has_field('label_system_id') else existing_config.get('label_system_id'),
            'labels': labels,
            # Step3: 已有标注导入
            'import_enabled': (
                data.get('import_enabled', False) if data_has_field('import_enabled') else existing_config.get('import_enabled', False)
            ),
            'import_source': (
                data.get('import_source') if data_has_field('import_source') else existing_config.get('import_source') or 'auto_scan'
            ),
            'import_format': data.get('import_format') if data_has_field('import_format') else existing_config.get('import_format'),
            'import_file_upload_id': (
                data.get('import_file_upload_id') if data_has_field('import_file_upload_id') else existing_config.get('import_file_upload_id')
            ),
            'import_zip_path': (
                data.get('import_zip_path') if data_has_field('import_zip_path') else existing_config.get('import_zip_path')
            ),
            'import_file_name': (
                data.get('import_file_name') if data_has_field('import_file_name') else existing_config.get('import_file_name')
            ),
            'import_strategy': existing_config.get('import_strategy') or 'replace',
            'quality_check_items': data.get('quality_check_items', []) if data_has_field('quality_check_items') else existing_config.get('quality_check_items', []),
            # 抽样检查比例：仅存 manual_check_percentage，不可为 null，默认 100 表示 100%
            'manual_check_percentage': (
                data.get('manual_check_percentage') if data_has_field('manual_check_percentage') and data.get('manual_check_percentage') is not None
                else data.get('sampling_check_percentage') if data_has_field('sampling_check_percentage') and data.get('sampling_check_percentage') is not None
                else existing_config.get('manual_check_percentage') if existing_config.get('manual_check_percentage') is not None
                else 100
            ),
            'quality_checkers': data.get('quality_checkers', []) if data_has_field('quality_checkers') else existing_config.get('quality_checkers', []),
            'expert_quality_config': data.get('expert_quality_config', []) if data_has_field('expert_quality_config') else existing_config.get('expert_quality_config', []),
            'quality_tag_list': _dedupe_quality_tag_list(
                data.get('expert_quality_config', []) if data_has_field('expert_quality_config') else existing_config.get('expert_quality_config', [])
            ),
            # 步骤4: 质量配置 - 基础质量规则
            'min_quality_score': data.get('min_quality_score', 95) if data_has_field('min_quality_score') else existing_config.get('min_quality_score', 95),
            # 步骤4: 质量配置 - 标注员基准评估
            'enable_benchmark_assessment': data.get('enable_benchmark_assessment', False) if data_has_field('enable_benchmark_assessment') else existing_config.get('enable_benchmark_assessment', False),
            'benchmark_threshold': data.get('benchmark_threshold') if data_has_field('benchmark_threshold') else existing_config.get('benchmark_threshold'),
            'benchmark_fail_action': data.get('benchmark_fail_action') if data_has_field('benchmark_fail_action') else existing_config.get('benchmark_fail_action'),
            # 步骤4: 质量配置 - 3. 质检拒绝/整改策略（合并原低质量任务处理）
            'low_quality_action': data.get('low_quality_action', 'return') if data_has_field('low_quality_action') else existing_config.get('low_quality_action', 'return'),
            'return_correction_count': data.get('return_correction_count', 2) if data_has_field('return_correction_count') else existing_config.get('return_correction_count', 2),
            # 步骤4: 质量配置 - 质量权重配置（暂时隐藏）
            'quality_weights': data.get('quality_weights', {}) if data_has_field('quality_weights') else existing_config.get('quality_weights', {}),
            # 步骤4: 质量配置 - 标注员任务量限制
            'limit_annotator_workload': data.get('limit_annotator_workload', False) if data_has_field('limit_annotator_workload') else existing_config.get('limit_annotator_workload', False),
            'max_daily_tasks': data.get('max_daily_tasks') if data_has_field('max_daily_tasks') else existing_config.get('max_daily_tasks'),
            'auto_suspend_on_limit': data.get('auto_suspend_on_limit', False) if data_has_field('auto_suspend_on_limit') else existing_config.get('auto_suspend_on_limit', False),
            # 步骤4: 质量配置 - 质检基础规则（已合并到基础质量规则中展示）
            'review_mode': data.get('review_mode', 'parallel') if data_has_field('review_mode') else existing_config.get('review_mode', 'parallel'),
            'min_reviewers': data.get('min_reviewers', 1) if data_has_field('min_reviewers') else existing_config.get('min_reviewers', 1),
            'require_manager_approval': data.get('require_manager_approval', True) if data_has_field('require_manager_approval') else existing_config.get('require_manager_approval', True),
            'auto_assign_reviewers': data.get('auto_assign_reviewers', True) if data_has_field('auto_assign_reviewers') else existing_config.get('auto_assign_reviewers', True),
            'review_completion_condition': data.get('review_completion_condition') if data_has_field('review_completion_condition') else existing_config.get('review_completion_condition'),
            'sampling_review_percentage': data.get('sampling_review_percentage') if data_has_field('sampling_review_percentage') else existing_config.get('sampling_review_percentage'),
            # “质检不通过后处理”选项暂时隐藏：固定默认策略，不使用前端传入值
            'reject_action': 'return_to_annotator',
            'correction_limit': '2',
            'require_reject_reason': data.get('require_reject_reason', True) if data_has_field('require_reject_reason') else existing_config.get('require_reject_reason', True),
            # 步骤4: 质量配置 - 质检任务排序
            'review_sort_mode': data.get('review_sort_mode') if data_has_field('review_sort_mode') else existing_config.get('review_sort_mode'),
            # 步骤4: 质量配置 - 质检辅助参考
            # 临时隐藏：质检辅助参考整项不生效，统一按关闭存储
            'show_consistency_diff': False,
            'show_standard_ref': False,
        }
        task_config = _sync_small_model_api_url(
            organization_id=request.user.active_organization_id,
            task_config=task_config,
            strict=not is_draft,
        )
        
        if is_draft:
            instance.task_config_draft = task_config
            instance.is_draft = True
        else:
            instance.task_config = task_config
            instance.is_draft = False
        
        # 更新label_config
        if label_config is not None:
            instance.label_config = label_config

        prompt_initialized = _maybe_init_pre_annotate_prompt_for_task(
            instance,
            template_id,
            label_config if label_config is not None else instance.label_config,
        )
        
        # 显式指定 update_fields，确保 task_config/task_config_draft 等 JSON 字段被持久化
        # （避免因可变对象引用等导致 ORM 未标记为 dirty 而不写入 DB）
        update_fields = [
            'title', 'description', 'task_number_code', 'planned_start_time', 'planned_end_time',
            'label_config', 'is_draft',
        ]
        if is_draft:
            update_fields.append('task_config_draft')
        else:
            update_fields.append('task_config')
        if prompt_initialized:
            update_fields.append('pre_annotate_system_prompt')
        instance.save(update_fields=update_fields)

        try:
            from model_services.lifecycle import recheck_auto_stop_for_organization

            recheck_auto_stop_for_organization(request.user.active_organization_id)
        except Exception:
            pass
        
        # 如果保存为草稿，确保状态设置为草稿（CREATED）
        if is_draft:
            from fsm.state_manager import StateManager
            from fsm.state_choices import ProjectStateChoices
            from core.current_request import CurrentContext
            CurrentContext.set_user(request.user)
            try:
                current_state = StateManager.get_current_state_value(instance)
                if current_state is None:
                    # 如果状态不存在，使用transition_state初始化
                    # 注意：不能使用execute_transition('project_created')，因为它只在创建时执行
                    # 对于已存在的项目，直接使用transition_state设置状态，并强制创建状态记录
                    StateManager.transition_state(
                        entity=instance,
                        new_state=ProjectStateChoices.CREATED,
                        transition_name='project_initialized',
                        user=request.user,
                        organization_id=request.user.active_organization_id,
                        reason='初始化任务状态为草稿',
                        force_state_record=True  # 强制创建状态记录
                    )
                elif current_state != ProjectStateChoices.CREATED:
                    # 如果状态存在但不是CREATED，使用transition_state转换状态
                    StateManager.transition_state(
                        entity=instance,
                        new_state=ProjectStateChoices.CREATED,
                        transition_name='project_revert_to_draft',
                        user=request.user,
                        organization_id=request.user.active_organization_id,
                        reason='保存任务草稿'
                    )
            except Exception as e:
                logger.warning(f"Failed to set project state to CREATED: {e}")
        
        # 更新任务负责人（0109变更：从所有用户中选择）
        if data.get('task_managers') is not None:
            managers = User.objects.filter(
                id__in=data.get('task_managers'),
                active_organization=request.user.active_organization
            )
            # 删除现有的成员关系
            ProjectMember.objects.filter(project=instance).delete()
            # 创建新的成员关系
            if managers.exists():
                ProjectMember.objects.bulk_create([
                    ProjectMember(project=instance, user=manager, enabled=True)
                    for manager in managers
                ])
        
        return Response({'id': instance.id, 'message': '任务配置更新成功'}, status=status.HTTP_200_OK)


@extend_schema(
    tags=['Tasks Center'],
    summary='获取任务配置',
    description='获取任务的配置信息',
    responses={
        200: OpenApiResponse(description='任务配置信息'),
    },
)
class TaskConfigRetrieveAPI(generics.RetrieveAPIView):
    """获取任务配置API"""
    queryset = Project.objects.all()
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(GET=all_permissions.projects_view)

    def get_queryset(self):
        return Project.objects.filter(organization=self.request.user.active_organization)

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        denied = _deny_if_project_access_forbidden(request, instance)
        if denied:
            return denied
        
        # 从task_config或task_config_draft中获取配置
        # 如果是草稿状态，优先读取task_config_draft；否则优先读取task_config
        if instance.is_draft and instance.task_config_draft:
            config = instance.task_config_draft
        else:
            config = instance.task_config or instance.task_config_draft or {}
        
        # task_members / task_managers 独立返回，仅从 config 读取，不与其他字段混着处理
        task_members = config.get('task_members', [])
        task_managers = config.get('task_managers', [])
        if not isinstance(task_managers, list):
            task_managers = list(task_managers) if task_managers else []
        
        # 兼容旧数据：如果config中有data_source_id但没有dataset_id，则使用data_source_id作为dataset_id
        if 'dataset_id' not in config and 'data_source_id' in config:
            config['dataset_id'] = config.get('data_source_id')
        # 同时保持data_source_id字段（向后兼容）
        if 'dataset_id' in config and 'data_source_id' not in config:
            config['data_source_id'] = config.get('dataset_id')
        config = _sync_small_model_api_url(
            organization_id=request.user.active_organization_id,
            task_config=config,
            strict=False,
        )
        # 临时设计：一致性与质检辅助参考整项隐藏，读取时也统一按关闭返回
        config['calculate_consistency'] = False
        config['show_consistency_diff'] = False
        config['show_standard_ref'] = False
        
        # 如果config中有labels，直接使用；否则从label_config中解析
        labels = config.get('labels', [])
        if not labels and instance.label_config:
            labels = extract_labels_from_config(instance.label_config)
            config['labels'] = labels
        
        # 确保 label_config 被正确返回（优先使用 instance.label_config，这是数据库中存储的真实值）
        # manual_check_percentage 不可为 null，默认 100 表示 100%
        # 放在 **config 之后，确保覆盖 config 中可能存在的旧值
        response_data = {
            'id': instance.id,
            'task_name': instance.title,
            'task_number_code': instance.task_number_code,
            'task_description': instance.description,
            'planned_start_time': instance.planned_start_time,
            'planned_end_time': instance.planned_end_time,
            'task_managers': task_managers,
            'task_members': task_members,  # 明确返回task_members
            **config,
            'manual_check_percentage': config.get('manual_check_percentage') if config.get('manual_check_percentage') is not None else 100,
            'label_config': instance.label_config or config.get('label_config', ''),  # 明确返回label_config，放在最后确保使用数据库中的值
        }
        
        return Response(response_data)


@extend_schema(
    tags=['Tasks Center'],
    summary='上传标注导入文件',
    description='为“已有标注导入”上传标注文件（保存为 FileUpload），返回 file_upload_id 供任务配置保存',
    responses={
        200: OpenApiResponse(description='上传成功'),
        400: OpenApiResponse(description='参数错误'),
    },
)
class TaskAnnotationImportUploadAPI(generics.GenericAPIView):
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(POST=all_permissions.projects_change)
    queryset = Project.objects.all()

    def get_queryset(self):
        return Project.objects.filter(organization=self.request.user.active_organization)

    def post(self, request, pk):
        import os
        import uuid
        from django.conf import settings

        project = self.get_object()
        uploaded = request.FILES.get('file')
        if uploaded is None:
            return Response({'error': '请上传标注文件，字段名为 file'}, status=status.HTTP_400_BAD_REQUEST)

        # 存储到 BASE_DATA_DIR/data/annotation_import/{project_id}/ 下
        root = os.path.join(settings.BASE_DATA_DIR, 'data', 'annotation_import', str(project.id))
        os.makedirs(root, exist_ok=True)
        safe_name = os.path.basename(getattr(uploaded, 'name', '') or 'annotation.zip')
        filename = f"{uuid.uuid4().hex[:8]}-{safe_name}"
        full_path = os.path.join(root, filename)
        with open(full_path, 'wb') as f:
            for chunk in uploaded.chunks():
                f.write(chunk)
        rel_path = os.path.relpath(full_path, settings.BASE_DATA_DIR)

        return Response(
            {
                'import_zip_path': rel_path,
                'file_name': safe_name,
            },
            status=status.HTTP_200_OK,
        )


@extend_schema(
    tags=['Tasks Center'],
    summary='获取代码智能生成样例预览',
    description='根据数据源实时返回代码智能生成所需的样例预览（多媒体首条、结构化/时间序列前两条）',
    responses={
        200: OpenApiResponse(description='样例预览获取成功'),
        400: OpenApiResponse(description='参数错误或不支持的类型'),
    },
)
class TaskLabelConfigSmartGeneratePreviewAPI(generics.GenericAPIView):
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(GET=all_permissions.projects_view)

    def get(self, request):
        from data_sources.models import DataSource

        data_source_id = request.query_params.get('data_source_id')
        if not data_source_id:
            return Response({'error': 'data_source_id 不能为空'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            data_source_id = int(data_source_id)
        except (TypeError, ValueError):
            return Response({'error': 'data_source_id 必须是整数'}, status=status.HTTP_400_BAD_REQUEST)

        data_source = DataSource.objects.filter(id=data_source_id).first()
        if not data_source:
            return Response({'error': '数据源不存在'}, status=status.HTTP_404_NOT_FOUND)

        supported, unsupported_reason = _is_supported_for_label_code_generation(data_source)
        data_structure = str(getattr(data_source, 'data_structure', '') or '').strip().lower()
        category = str(getattr(data_source, 'category', '') or '').strip().lower()
        should_load_preview_sample = supported or data_structure == 'text_info' or category == 'point_cloud'
        sample_data = _load_code_generation_sample(data_source) if should_load_preview_sample else {'type': '', 'items': []}
        if supported and isinstance(sample_data, dict):
            sample_data['preview_task_data'] = _build_preview_task_data(sample_data)
        elif (data_structure == 'text_info' or category == 'point_cloud') and isinstance(sample_data, dict):
            # 文本/点云场景即使禁用智能生成，也保留样例用于模板配置预览
            sample_data['preview_task_data'] = _build_preview_task_data(sample_data)

        template_id = request.query_params.get('template_id') or ''
        from projects.template_prompts import get_smart_generate_prompt_template
        prompt_template = get_smart_generate_prompt_template(template_id or None)

        return Response(
            {
                'supported': supported,
                'unsupported_reason': unsupported_reason,
                'sample_data': sample_data,
                'prompt_template': prompt_template,
            }
        )


@extend_schema(
    tags=['Tasks Center'],
    summary='代码智能生成（标注配置）',
    description='基于模板信息、当前配置、标签与样例数据调用大模型生成 Label Studio XML 代码',
    responses={
        200: OpenApiResponse(description='代码智能生成成功'),
        400: OpenApiResponse(description='入参错误或生成失败'),
    },
)
class TaskLabelConfigSmartGenerateAPI(generics.GenericAPIView):
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(POST=all_permissions.projects_change)

    def post(self, request):
        try:
            _require_label_config_smart_generate(request.user)
        except PermissionError as exc:
            return Response({'error': str(exc)}, status=status.HTTP_403_FORBIDDEN)

        from data_sources.models import DataSource

        t_request = time.monotonic()
        _label_config_smart_generate_log.info(
            '[label-config-smart-generate] POST received user_id=%s data_source_id=%s',
            getattr(request.user, 'pk', None),
            request.data.get('data_source_id'),
        )

        data_source_id = request.data.get('data_source_id')
        template_category = request.data.get('template_category') or ''
        template_name = request.data.get('template_name') or ''
        template_description = request.data.get('template_description') or ''
        label_config = request.data.get('label_config') or ''
        prompt_text = request.data.get('prompt_text')
        template_id = request.data.get('template_id') or ''

        if not data_source_id:
            _label_config_smart_generate_log.warning(
                '[label-config-smart-generate] reject: data_source_id empty user_id=%s',
                getattr(request.user, 'pk', None),
            )
            return Response({'error': 'data_source_id 不能为空'}, status=status.HTTP_400_BAD_REQUEST)
        if not isinstance(label_config, str) or not label_config.strip():
            _label_config_smart_generate_log.warning(
                '[label-config-smart-generate] reject: label_config empty user_id=%s',
                getattr(request.user, 'pk', None),
            )
            return Response({'error': 'label_config 不能为空'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            data_source_id = int(data_source_id)
        except (TypeError, ValueError):
            _label_config_smart_generate_log.warning(
                '[label-config-smart-generate] reject: data_source_id not int raw=%r',
                request.data.get('data_source_id'),
            )
            return Response({'error': 'data_source_id 必须是整数'}, status=status.HTTP_400_BAD_REQUEST)

        data_source = DataSource.objects.filter(id=data_source_id).first()
        if not data_source:
            _label_config_smart_generate_log.warning(
                '[label-config-smart-generate] reject: data_source not found id=%s',
                data_source_id,
            )
            return Response({'error': '数据源不存在'}, status=status.HTTP_404_NOT_FOUND)

        supported, unsupported_reason = _is_supported_for_label_code_generation(data_source)
        if not supported:
            _label_config_smart_generate_log.warning(
                '[label-config-smart-generate] reject: type not supported id=%s reason=%s',
                data_source_id,
                unsupported_reason,
            )
            return Response({'error': unsupported_reason}, status=status.HTTP_400_BAD_REQUEST)

        labels = extract_labels_from_config(label_config)

        sample_data = _load_code_generation_sample(data_source)
        sample_type = str(sample_data.get('type') or '').strip().lower()
        sample_items = sample_data.get('items') or []
        model_sample_payload = sample_data.get('model_sample_payload')
        if sample_type == 'structured' and sample_items:
            model_sample_payload = sample_items[:2]
        elif model_sample_payload in (None, '', {}):
            model_sample_payload = sample_items
        interface_schema = {}
        media_type = ''
        if isinstance(model_sample_payload, dict):
            interface_schema = model_sample_payload.get('interface_schema') or {}
            media_type = model_sample_payload.get('media_type') or ''
        if not sample_items and not model_sample_payload:
            _label_config_smart_generate_log.warning(
                '[label-config-smart-generate] reject: no sample data data_source_id=%s',
                data_source_id,
            )
            return Response({'error': '未获取到可用样例数据，暂无法智能生成'}, status=status.HTTP_400_BAD_REQUEST)

        payload = {
            'template_category': template_category,
            'template_name': template_name,
            'template_description': template_description,
            'label_config': label_config,
            'labels': labels,
            'sample_items': model_sample_payload,
            'media_type': media_type,
            'interface_schema': interface_schema,
        }
        if isinstance(prompt_text, str) and prompt_text.strip():
            prompt_text = prompt_text.strip()
        else:
            prompt_text = _build_label_code_generation_prompt(payload, template_id=template_id or None)

        try:
            _label_config_smart_generate_log.info(
                '[label-config-smart-generate] invoking LLM data_source_id=%s prompt_chars=%d',
                data_source_id,
                len(prompt_text or ''),
            )
            raw_output = _call_llm_generate_label_config(
                prompt_text=prompt_text,
            )
            generated_code = _extract_generated_xml(raw_output)
            if not generated_code:
                raise ValueError('模型未返回有效代码')
            root = ET.fromstring(generated_code)
            if str(root.tag).lower() != 'view':
                raise ValueError('生成结果不是有效的 View 标注配置')
        except Exception as exc:
            elapsed = time.monotonic() - t_request
            _label_config_smart_generate_log.exception(
                'Label config smart generate failed (elapsed=%.2fs data_source_id=%s)',
                elapsed,
                data_source_id,
            )
            return Response({'error': f'代码智能生成失败: {str(exc)}'}, status=status.HTTP_400_BAD_REQUEST)

        elapsed_total = time.monotonic() - t_request
        _label_config_smart_generate_log.info(
            '[label-config-smart-generate] success data_source_id=%s total_elapsed=%.2fs',
            data_source_id,
            elapsed_total,
        )
        return Response(
            {
                'generated_code': generated_code,
                'sample_type': sample_data.get('type') or '',
            }
        )


@extend_schema(
    tags=['Tasks Center'],
    summary='同步生成预标注提示词',
    description='复用现有提示词生成逻辑，基于当前任务配置同步生成并保存预标注提示词',
    responses={
        200: OpenApiResponse(description='预标注提示词生成成功'),
        400: OpenApiResponse(description='预标注配置不完整或生成失败'),
    },
)
class TaskPreAnnotatePromptGenerateAPI(generics.GenericAPIView):
    """同步生成并保存预标注提示词"""
    queryset = Project.objects.all()
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(POST=all_permissions.projects_change)

    def get_queryset(self):
        return Project.objects.filter(organization=self.request.user.active_organization)

    def post(self, request, pk):
        project = self.get_object()
        from pre_annotate.prompt_generator import generate_system_prompt, validate_pre_annotate_config

        # 草稿优先使用 task_config_draft，避免生成时读取到旧配置
        if project.is_draft and project.task_config_draft:
            base_config = project.task_config_draft
        else:
            base_config = project.task_config or project.task_config_draft or {}

        temp_task_config = copy.deepcopy(base_config) if isinstance(base_config, dict) else {}

        # 允许前端传入当前编辑态配置，避免用户“未保存配置”时生成失败
        if 'preannotation_enabled' in request.data:
            temp_task_config['preannotation_enabled'] = normalize_bool(
                request.data.get('preannotation_enabled'),
                default=False,
            )
        if 'preannotation_model' in request.data:
            temp_task_config['preannotation_model'] = request.data.get('preannotation_model')
        if 'preannotation_llm_enabled' in request.data:
            temp_task_config['preannotation_llm_enabled'] = normalize_bool(
                request.data.get('preannotation_llm_enabled'),
                default=True,
            )
        if 'preannotation_small_model_enabled' in request.data:
            temp_task_config['preannotation_small_model_enabled'] = normalize_bool(
                request.data.get('preannotation_small_model_enabled'),
                default=False,
            )
        if 'preannotation_small_model_service_id' in request.data:
            temp_task_config['preannotation_small_model_service_id'] = request.data.get('preannotation_small_model_service_id')
        if 'preannotation_small_model_api_url' in request.data:
            temp_task_config['preannotation_small_model_api_url'] = request.data.get('preannotation_small_model_api_url')
        temp_task_config = _sync_small_model_api_url(
            organization_id=request.user.active_organization_id,
            task_config=temp_task_config,
            strict=False,
        )

        incoming_label_config = request.data.get('label_config')
        temp_label_config = project.label_config
        if isinstance(incoming_label_config, str) and incoming_label_config.strip():
            temp_label_config = incoming_label_config

        # 在内存中构造“当前配置视图”，复用原有校验逻辑
        project.task_config = temp_task_config
        project.label_config = temp_label_config
        validate_error = validate_pre_annotate_config(project)
        if validate_error:
            return Response(
                {'error': f'预标注配置验证失败: {validate_error}'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            from projects.template_prompts import get_pre_annotate_prompt_template

            template_id = temp_task_config.get('template_id') or temp_task_config.get('template_name')
            shell = get_pre_annotate_prompt_template(template_id)
            system_prompt = generate_system_prompt(
                temp_label_config,
                system_prompt_template=shell,
                template_id=template_id,
            )
        except (ValueError, Exception) as e:
            return Response(
                {'error': f'预标注提示词生成失败: {str(e)}'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        Project.objects.filter(pk=project.pk).update(pre_annotate_system_prompt=system_prompt)
        return Response({
            'message': '预标注提示词生成成功',
            'pre_annotate_system_prompt': system_prompt,
        })


@extend_schema(
    tags=['Tasks Center'],
    summary='获取预标注提示词',
    description='获取当前任务已保存的预标注提示词',
    responses={
        200: OpenApiResponse(description='预标注提示词内容'),
    },
)
class TaskPreAnnotatePromptRetrieveAPI(generics.GenericAPIView):
    """获取已保存的预标注提示词"""
    queryset = Project.objects.all()
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(
        GET=all_permissions.projects_view,
        PATCH=all_permissions.projects_change,
    )

    def get_queryset(self):
        return Project.objects.filter(organization=self.request.user.active_organization)

    def get(self, request, pk):
        project = self.get_object()
        prompt = project.pre_annotate_system_prompt or ''
        if not prompt.strip():
            task_config = (
                project.task_config_draft
                if project.is_draft
                else (project.task_config or project.task_config_draft or {})
            )
            template_id = None
            if isinstance(task_config, dict):
                template_id = task_config.get('template_id') or task_config.get('template_name')
            if _maybe_init_pre_annotate_prompt_for_task(
                project,
                template_id,
                project.label_config or '',
            ):
                project.save(update_fields=['pre_annotate_system_prompt'])
                prompt = project.pre_annotate_system_prompt or ''
        return Response({
            'pre_annotate_system_prompt': prompt,
            'generated': bool(prompt.strip()),
        })

    def patch(self, request, pk):
        project = self.get_object()
        prompt = request.data.get('pre_annotate_system_prompt', '')
        if prompt is None:
            prompt = ''
        if not isinstance(prompt, str):
            return Response(
                {'error': 'pre_annotate_system_prompt 必须是字符串'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        Project.objects.filter(pk=project.pk).update(pre_annotate_system_prompt=prompt)
        return Response({
            'message': '预标注提示词保存成功',
            'pre_annotate_system_prompt': prompt,
            'generated': bool(prompt.strip()),
        })


@extend_schema(
    tags=['Tasks Center'],
    summary='获取用户列表',
    description='获取所有用户列表（用于任务负责人选择等）',
    responses={
        200: OpenApiResponse(description='用户列表'),
    },
)
class AnnotatorsListAPI(generics.ListAPIView):
    """获取用户列表API（用于任务负责人选择等）"""
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(GET=all_permissions.projects_view)

    def list(self, request, *args, **kwargs):
        organization = request.user.active_organization
        # 0109变更：从所有用户里面选择，而不仅仅是标注员
        users = User.objects.filter(
            active_organization=organization
        ).values('id', 'username', 'first_name', 'last_name')
        
        return Response(list(users))


@extend_schema(
    tags=['Tasks Center'],
    summary='获取预标注可选千问大模型列表',
    description='从 DashScope OpenAI 兼容接口在线拉取当前账号可用模型，供任务配置选择',
    responses={
        200: OpenApiResponse(description='模型列表'),
    },
)
class PreannotationLlmModelsListAPI(generics.GenericAPIView):
    """预标注大模型下拉选项（DashScope /v1/models）"""

    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(GET=all_permissions.projects_view)

    def get(self, request, *args, **kwargs):
        from pre_annotate.dashscope_models import list_preannotation_llm_models

        force_refresh = str(request.query_params.get('refresh', '')).lower() in ('1', 'true', 'yes')
        payload = list_preannotation_llm_models(force_refresh=force_refresh)
        return Response(payload)


@extend_schema(
    tags=['Tasks Center'],
    summary='获取审核员列表',
    description='获取可选的审核员列表',
    responses={
        200: OpenApiResponse(description='审核员列表'),
    },
)
class ReviewersListAPI(generics.ListAPIView):
    """获取审核员列表API"""
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(GET=all_permissions.projects_view)

    def list(self, request, *args, **kwargs):
        organization = request.user.active_organization
        # 查询审核员角色，使用 select_related 优化查询
        reviewers = User.objects.filter(
            role__code='reviewer',
            active_organization=organization
        ).select_related('role').values('id', 'username', 'first_name', 'last_name')
        
        reviewers_list = list(reviewers)
        
        # 如果按角色查询结果为空，返回所有用户（用于兼容性，因为可能用户还没有分配角色）
        if not reviewers_list:
            # 如果没有找到审核员角色用户，返回所有用户
            all_users = User.objects.filter(
                active_organization=organization
            ).values('id', 'username', 'first_name', 'last_name')
            return Response(list(all_users))
        
        return Response(reviewers_list)


@extend_schema(
    tags=['Tasks Center'],
    summary='获取所有用户列表（用于添加成员）',
    description='获取所有用户列表，排除任务负责人（用于添加成员弹窗）',
    responses={
        200: OpenApiResponse(description='用户列表'),
    },
)
class AllUsersForMembersAPI(generics.ListAPIView):
    """获取所有用户列表API（用于添加成员弹窗）"""
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(GET=all_permissions.projects_view)

    def list(self, request, *args, **kwargs):
        organization = request.user.active_organization
        # 获取所有用户
        users = User.objects.filter(
            active_organization=organization
        ).values('id', 'username', 'first_name', 'last_name')
        
        # 获取任务负责人ID列表（从请求参数中获取）
        task_managers = request.query_params.getlist('task_managers', [])
        if task_managers:
            try:
                task_manager_ids = [int(id) for id in task_managers]
                # 不过滤任务负责人，让前端处理显示和禁用
                # users = users.exclude(id__in=task_manager_ids)
            except ValueError:
                pass
        
        return Response(list(users))


@extend_schema(
    tags=['Tasks Center'],
    summary='根据数据集场景智能推荐成员',
    description='根据数据集的业务场景标签与用户角色、标签，通过 LLM 推荐标注员、质检员、审核员',
    request={
        'application/json': {
            'type': 'object',
            'properties': {
                'business_scenario_labels': {
                    'type': 'array',
                    'items': {'type': 'string'},
                    'description': '业务场景标签列表，第一个为数据集名称，其余为场景名称',
                },
                'users': {
                    'type': 'array',
                    'items': {
                        'type': 'object',
                        'properties': {
                            'user_id': {'type': 'integer'},
                            'role': {'type': 'string'},
                            'tags': {'type': 'array', 'items': {'type': 'string'}},
                        },
                    },
                    'description': '候选用户列表（可选，不传则使用当前组织所有用户）',
                },
            },
        },
    },
    responses={
        200: OpenApiResponse(description='推荐结果：annotators, quality_inspectors, reviewers'),
    },
)
class RecommendMembersAPI(generics.GenericAPIView):
    """根据数据集场景智能推荐成员 API"""
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(POST=all_permissions.projects_view)

    def post(self, request, *args, **kwargs):
        from projects.functions.datasets_match_user import recommend_users_for_dataset

        body = request.data or {}
        business_scenario_labels = body.get('business_scenario_labels') or []
        if not isinstance(business_scenario_labels, list):
            business_scenario_labels = []

        users_payload = body.get('users')
        if users_payload is not None and isinstance(users_payload, list):
            users = [u for u in users_payload if isinstance(u, dict) and u.get('user_id') is not None]
        else:
            organization = request.user.active_organization
            if not organization:
                return Response({
                    'annotators': [],
                    'quality_inspectors': [],
                    'reviewers': [],
                })
            org_users = User.objects.filter(
                active_organization=organization
            ).select_related('role')
            users = []
            for u in org_users:
                role_name = u.role.name if u.role else ''
                tags = u.tags if isinstance(u.tags, list) else []
                users.append({
                    'user_id': u.id,
                    'role': role_name,
                    'tags': tags,
                })

        result = recommend_users_for_dataset(
            business_scenario_labels=business_scenario_labels,
            users=users,
        )
        return Response(result)


@extend_schema(
    tags=['Tasks Center'],
    summary='获取质检员列表',
    description='获取可选的质检员列表',
    responses={
        200: OpenApiResponse(description='质检员列表'),
    },
)
class QualityCheckersListAPI(generics.ListAPIView):
    """获取质检员列表API"""
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(GET=all_permissions.projects_view)

    def list(self, request, *args, **kwargs):
        organization = request.user.active_organization
        # 尝试多种可能的角色代码：quality_inspector, quality_checker, qc
        quality_checkers = User.objects.filter(
            role__code__in=['quality_inspector', 'quality_checker', 'qc'],
            active_organization=organization
        ).select_related('role').values('id', 'username', 'first_name', 'last_name')
        
        quality_checkers_list = list(quality_checkers)
        
        # 如果按角色查询结果为空，返回所有用户（用于兼容性，因为可能用户还没有分配角色）
        if not quality_checkers_list:
            # 如果没有找到质检员角色用户，返回所有用户
            all_users = User.objects.filter(
                active_organization=organization
            ).values('id', 'username', 'first_name', 'last_name')
            return Response(list(all_users))
        
        return Response(quality_checkers_list)


@extend_schema(
    tags=['Tasks Center'],
    summary='启动任务',
    description='将任务从草稿状态启动为标注中状态',
    responses={
        200: OpenApiResponse(description='任务启动成功'),
        400: OpenApiResponse(description='任务状态不正确，无法启动'),
    },
)
class TaskStartAPI(generics.GenericAPIView):
    """启动任务API"""
    queryset = Project.objects.all()
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(POST=all_permissions.projects_change)

    def get_queryset(self):
        return Project.objects.filter(organization=self.request.user.active_organization)

    def post(self, request, pk):
        """启动任务：将任务从草稿状态转换为标注中状态"""
        project = self.get_object()
        denied = _deny_if_project_access_forbidden(request, project)
        if denied:
            return denied
        
        # 获取当前状态
        from fsm.state_manager import StateManager
        from fsm.state_choices import ProjectStateChoices
        from core.current_request import CurrentContext
        
        CurrentContext.set_user(request.user)
        current_state = StateManager.get_current_state_value(project)
        
        # 以state为准：检查状态是否为草稿（CREATED）或为空
        # 如果状态为空，先初始化为CREATED，然后再转换为IN_PROGRESS
        is_created_state = (
            current_state == ProjectStateChoices.CREATED or 
            current_state == 'CREATED' or 
            current_state is None
        )
        
        # 以state为准：如果状态不是CREATED且不为空，则不允许启动
        if not is_created_state:
            return Response(
                {'error': f'只有草稿状态的任务才能启动，当前状态: {current_state}'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # 数据源配置验证：启动任务前必须已配置数据源，且数据源中数据量不为空
        # 启动前读取“当前生效配置”：
        # - 草稿态优先 task_config_draft
        # - 非草稿态优先 task_config（避免被历史 draft 覆盖）
        if project.is_draft and project.task_config_draft:
            task_config = project.task_config_draft
        else:
            task_config = project.task_config or project.task_config_draft or {}
        config_data_source_id = task_config.get('dataset_id') or task_config.get('data_source_id')
        if not config_data_source_id:
            return Response(
                {'error': '请先配置数据源后再启动任务'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # 校验数据源是否存在且数据量大于0
        from data_sources.models import DataSource
        from datasets.models import Dataset
        data_source_obj = None
        try:
            data_source_obj = DataSource.objects.filter(id=config_data_source_id).first()
        except Exception:
            pass
        if not data_source_obj:
            # 兼容旧任务：尝试按数据集解析
            try:
                dataset_obj = Dataset.objects.get(id=config_data_source_id)
                data_source_obj = dataset_obj.data_source
            except Dataset.DoesNotExist:
                pass
        if not data_source_obj:
            return Response(
                {'error': '配置的数据源不存在，请重新配置数据源后再启动任务'},
                status=status.HTTP_400_BAD_REQUEST
            )
        # 校验数据源数据量：data_count 为数据源文件数量
        if not data_source_obj.data_count or data_source_obj.data_count <= 0:
            return Response(
                {'error': '当前数据源暂无数据，请先在数据资产中配置数据后再启动任务'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # 预标注配置验证：如果开启了预标注，需要在启动时同步验证配置
        # 系统提示词的实际生成延迟到子任务创建完成后（在 _transition_to_pre_annotating 中）
        if normalize_bool(task_config.get('preannotation_enabled'), default=False):
            small_enabled = normalize_bool(task_config.get('preannotation_small_model_enabled'), default=False)
            service_id = task_config.get('preannotation_small_model_service_id')
            if small_enabled and service_id not in (None, ''):
                try:
                    from model_services.api import ensure_model_service_running_for_task_start

                    normalized_service_id = int(service_id)
                    start_error = ensure_model_service_running_for_task_start(
                        normalized_service_id,
                        request.user.active_organization_id,
                    )
                    if start_error:
                        return Response(
                            {'error': f'小模型服务启动失败: {start_error}'},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                    task_config = _sync_small_model_api_url(
                        organization_id=request.user.active_organization_id,
                        task_config=task_config,
                        strict=False,
                    )
                except (TypeError, ValueError):
                    return Response(
                        {'error': '小模型服务 ID 无效'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

            from pre_annotate.prompt_generator import validate_pre_annotate_config
            # 预标注校验必须使用当前生效配置（与本次启动一致）
            original_task_config = project.task_config
            try:
                project.task_config = task_config
                pre_annotate_error = validate_pre_annotate_config(project)
            finally:
                project.task_config = original_task_config
            if pre_annotate_error:
                return Response(
                    {'error': f'预标注配置验证失败: {pre_annotate_error}'},
                    status=status.HTTP_400_BAD_REQUEST
                )
            llm_enabled = normalize_bool(task_config.get('preannotation_llm_enabled'), default=True)
            if llm_enabled and not (project.pre_annotate_system_prompt or '').strip():
                return Response(
                    {'error': '预标注配置验证失败: 尚未生成预标注提示词，请先在任务配置中点击“生成提示词”'},
                    status=status.HTTP_400_BAD_REQUEST
                )
        
        # 使用事务确保状态转换和保存的原子性
        with transaction.atomic():
            # 如果状态为空，先初始化为CREATED
            # 注意：不能使用execute_transition('project_created')，因为它只在创建时执行
            # 对于已存在的项目，直接使用transition_state设置状态，并强制创建状态记录
            if current_state is None:
                try:
                    # 检查FSM是否启用
                    is_fsm_enabled = StateManager._is_fsm_enabled(user=request.user)
                    logger.info(
                        f"Initializing project state: project_id={project.id}, "
                        f"is_fsm_enabled={is_fsm_enabled}, "
                        f"user_id={request.user.id}, "
                        f"organization_id={request.user.active_organization_id}"
                    )
                    
                    # 如果FSM未启用，直接创建状态记录
                    if not is_fsm_enabled:
                        logger.warning(f"FSM is disabled, creating state record directly for project {project.id}")
                        from fsm.state_models import ProjectState
                        ProjectState.objects.create(
                            project=project,
                            state=ProjectStateChoices.CREATED,
                            previous_state=None,
                            transition_name='project_initialized',
                            triggered_by=request.user,
                            context_data={},
                            reason='初始化任务状态为草稿（FSM未启用）',
                            organization_id=request.user.active_organization_id,
                            created_by_id=project.created_by_id if project.created_by_id else None,
                        )
                        logger.info(f"State record created directly (FSM disabled) for project {project.id}")
                        current_state = ProjectStateChoices.CREATED
                    else:
                        # FSM已启用，使用transition_state
                        logger.info(f"FSM is enabled, using transition_state for project {project.id}")
                        success = StateManager.transition_state(
                            entity=project,
                            new_state=ProjectStateChoices.CREATED,
                            transition_name='project_initialized',
                            user=request.user,
                            organization_id=request.user.active_organization_id,
                            reason='初始化任务状态为草稿',
                            force_state_record=True  # 强制创建状态记录
                        )
                        logger.info(f"transition_state returned: success={success} for project {project.id}")
                        
                        if not success:
                            logger.error(f"transition_state returned False for project {project.id}")
                            return Response(
                                {'error': '初始化任务状态失败，请稍后重试'},
                                status=status.HTTP_500_INTERNAL_SERVER_ERROR
                            )
                        
                        # 清除特定项目的缓存，确保重新获取最新状态
                        from fsm.state_manager import get_fsm_cache
                        cache_key = StateManager.get_cache_key(project)
                        fsm_cache = get_fsm_cache()
                        fsm_cache.delete(cache_key)
                        logger.info(f"Cache cleared for project {project.id}, cache_key={cache_key}")
                        
                        # 验证状态记录是否真的被创建（直接查询数据库）
                        from fsm.state_models import ProjectState
                        latest_state_record = ProjectState.objects.filter(
                            project_id=project.id
                        ).order_by('-id').first()
                        
                        logger.info(
                            f"State record verification: project_id={project.id}, "
                            f"record_exists={latest_state_record is not None}, "
                            f"record_state={latest_state_record.state if latest_state_record else None}"
                        )
                        
                        if latest_state_record is None:
                            logger.error(
                                f"State record was not created in database after initialization: "
                                f"project_id={project.id}, "
                                f"is_fsm_enabled={is_fsm_enabled}, "
                                f"transition_state_returned={success}"
                            )
                            return Response(
                                {'error': '初始化任务状态失败，请稍后重试'},
                                status=status.HTTP_500_INTERNAL_SERVER_ERROR
                            )
                        
                        if latest_state_record.state != ProjectStateChoices.CREATED and latest_state_record.state != 'CREATED':
                            logger.error(
                                f"State record created but with wrong state: "
                                f"project_id={project.id}, "
                                f"expected=CREATED, "
                                f"got={latest_state_record.state}"
                            )
                            return Response(
                                {'error': '初始化任务状态失败，请稍后重试'},
                                status=status.HTTP_500_INTERNAL_SERVER_ERROR
                            )
                        
                        # 重新获取状态，确保初始化成功
                        current_state = StateManager.get_current_state_value(project)
                        logger.info(
                            f"State after initialization: project_id={project.id}, "
                            f"current_state={current_state}, "
                            f"db_state={latest_state_record.state}"
                        )
                        
                        if current_state != ProjectStateChoices.CREATED and current_state != 'CREATED':
                            # 如果状态仍然是None，可能是FSM未启用或缓存问题
                            # 但我们已经验证了数据库中有正确的状态记录，所以使用数据库中的状态
                            if current_state is None:
                                logger.warning(
                                    f"get_current_state_value returned None but state record exists in DB: "
                                    f"project_id={project.id}, "
                                    f"db_state={latest_state_record.state}, "
                                    f"using DB state"
                                )
                                current_state = latest_state_record.state
                            else:
                                logger.warning(
                                    f"get_current_state_value returned different state: "
                                    f"project_id={project.id}, "
                                    f"returned={current_state}, "
                                    f"db_state={latest_state_record.state}, "
                                    f"using DB state"
                                )
                                current_state = latest_state_record.state
                except Exception as e:
                    logger.error(
                        f"Failed to initialize project state to CREATED: "
                        f"project_id={project.id}, "
                        f"error={str(e)}",
                        exc_info=True
                    )
                    # 不显示技术错误信息，只显示用户友好的错误
                    return Response(
                        {'error': '初始化任务状态失败，请稍后重试'},
                        status=status.HTTP_500_INTERNAL_SERVER_ERROR
                    )
            
            # 确保状态是CREATED后再转换
            if current_state != ProjectStateChoices.CREATED and current_state != 'CREATED':
                return Response(
                    {'error': f'任务状态不正确，无法启动，当前状态: {current_state}'},
                    status=status.HTTP_400_BAD_REQUEST
                )
            
            # 先转换状态为STARTING（启动中）
            try:
                # 检查FSM是否启用
                is_fsm_enabled = StateManager._is_fsm_enabled(user=request.user)
                logger.info(
                    f"Transitioning project state to STARTING: project_id={project.id}, "
                    f"is_fsm_enabled={is_fsm_enabled}, "
                    f"current_state={current_state}, "
                    f"user_id={request.user.id}, "
                    f"organization_id={request.user.active_organization_id}"
                )
                
                # 如果FSM未启用，直接创建状态记录
                if not is_fsm_enabled:
                    logger.warning(f"FSM is disabled, creating state record directly for project {project.id}")
                    from fsm.state_models import ProjectState
                    ProjectState.objects.create(
                        project=project,
                        state=ProjectStateChoices.STARTING,
                        previous_state=current_state,
                        transition_name='task_starting',
                        triggered_by=request.user,
                        context_data={},
                        reason='管理员启动任务，开始异步迁移文件（FSM未启用）',
                        organization_id=request.user.active_organization_id,
                        created_by_id=project.created_by_id if project.created_by_id else None,
                    )
                    logger.info(f"State record created directly (FSM disabled) for project {project.id}, state=STARTING")
                else:
                    # FSM已启用，使用transition_state
                    logger.info(f"FSM is enabled, using transition_state for project {project.id}")
                    success = StateManager.transition_state(
                        entity=project,
                        new_state=ProjectStateChoices.STARTING,  # 使用STARTING表示启动中
                        transition_name='task_starting',
                        user=request.user,
                        organization_id=request.user.active_organization_id,
                        reason='管理员启动任务，开始异步迁移文件',
                        force_state_record=True  # 强制创建状态记录
                    )
                    logger.info(f"transition_state returned: success={success} for project {project.id}")
                    
                    if not success:
                        logger.error(
                            f"State transition to STARTING failed: "
                            f"project_id={project.id}, "
                            f"is_fsm_enabled={is_fsm_enabled}"
                        )
                        return Response(
                            {'error': '启动任务失败，请稍后重试'},
                            status=status.HTTP_500_INTERNAL_SERVER_ERROR
                        )
                    
                    # 清除特定项目的缓存，确保后续查询能获取最新状态
                    from fsm.state_manager import get_fsm_cache
                    cache_key = StateManager.get_cache_key(project)
                    fsm_cache = get_fsm_cache()
                    fsm_cache.delete(cache_key)
                    logger.info(f"Cache cleared for project {project.id}, cache_key={cache_key}")
                
                # 同步更新 project_status 字段
                from projects.choices import ProjectStatusChoices
                project.project_status = ProjectStatusChoices.STARTING
                project.save(update_fields=['project_status'])
                logger.info(f"Project {project.id} project_status updated to STARTING")
                
            except Exception as e:
                logger.error(
                    f"Failed to transition task state to STARTING: "
                    f"project_id={project.id}, "
                    f"error={str(e)}",
                    exc_info=True
                )
                # 不显示技术错误信息，只显示用户友好的错误
                return Response(
                    {'error': '启动任务失败，请稍后重试'},
                    status=status.HTTP_500_INTERNAL_SERVER_ERROR
                )
            
            # 状态转换成功后，再保存is_draft和配置
            try:
                was_draft = bool(project.is_draft)
                project.is_draft = False
                # 启动时沿用前面已校验的 task_config（含小模型服务启动后回填的 api_url）
                project.task_config = copy.deepcopy(task_config)
                if was_draft:
                    project.task_config_draft = copy.deepcopy(task_config)
                
                # 按 task_config 同步“标注重叠配置”和“任务成员”
                task_config = project.task_config or {}
                # 1. 标注员数量：写入 Project.maximum_annotations，供创建子任务时使用
                annotator_count = task_config.get('annotator_count_per_task', 1)
                if annotator_count is None:
                    annotator_count = 1
                annotator_count = max(1, min(3, int(annotator_count)))
                project.maximum_annotations = annotator_count
                # 2. 任务成员：将 task_config.task_members 与现有负责人一起同步到 ProjectMember
                existing_manager_ids = set(
                    project.members.values_list('user_id', flat=True)
                )
                task_members = task_config.get('task_members') or []
                task_member_user_ids = {
                    int(m['user_id']) for m in task_members
                    if m.get('user_id') is not None
                }
                all_member_ids = existing_manager_ids | task_member_user_ids
                if all_member_ids:
                    users = User.objects.filter(
                        id__in=all_member_ids,
                        active_organization=request.user.active_organization,
                    )
                    ProjectMember.objects.filter(project=project).delete()
                    ProjectMember.objects.bulk_create([
                        ProjectMember(project=project, user=u, enabled=True)
                        for u in users
                    ])
                
                # 处理 label_config：
                # - 已保存有效代码时，必须保留用户修改，避免启动后被模板覆盖
                # - 仅在 label_config 为空时，才允许按模板（可选合并 labels）初始化
                existing_label_config = project.label_config
                has_saved_label_config = isinstance(existing_label_config, str) and bool(existing_label_config.strip())
                if has_saved_label_config:
                    logger.info(f"Preserving saved label_config for project {project.id}")
                else:
                    task_labels = task_config.get('labels') or []
                    template_id = task_config.get('template_id')
                    template_config = get_template_config_by_id(template_id) if template_id else None
                    if template_config and task_labels:
                        merged_label_config = merge_labels_into_config(template_config, task_labels)
                        if merged_label_config:
                            project.label_config = merged_label_config
                            logger.info(f"Initialized empty label_config from template + labels for project {project.id}")
                    elif template_config:
                        project.label_config = template_config
                        logger.info(f"Initialized empty label_config from template for project {project.id}")
                    elif task_labels:
                        logger.warning(f"Template {template_id} not found when starting task, cannot merge labels")
                
                project.save()
                logger.info(f"Project {project.id} saved successfully after state transition to STARTING")
            except Exception as e:
                logger.error(
                    f"Failed to save project after state transition: "
                    f"project_id={project.id}, "
                    f"error={str(e)}",
                    exc_info=True
                )
                # 不显示技术错误信息，只显示用户友好的错误
                return Response(
                    {'error': '保存任务配置失败，请稍后重试'},
                    status=status.HTTP_500_INTERNAL_SERVER_ERROR
                )
        
        # 事务提交成功后，再启动异步任务
        # 这样可以确保只有在事务成功提交后才创建子任务
        # 如果事务回滚，异步任务不会被启动，避免重复创建子任务
        try:
            from projects.tasks import sync_dataset_files_to_project_background
            from core.redis import start_job_async_or_sync
            
            logger.info(f"Transaction committed successfully, starting async file sync for project {project.id}")
            start_job_async_or_sync(
                sync_dataset_files_to_project_background,
                project.id,
                request.user.id,
                queue_name='high',
            )
        except Exception as e:
            logger.error(
                f"Failed to start async file sync task: "
                f"project_id={project.id}, "
                f"error={str(e)}",
                exc_info=True
            )
            # 即使异步任务启动失败，也返回成功，因为状态已经转换成功
            # 管理员可以手动重试或通过其他方式触发文件同步
            return Response(
                {
                    'message': '任务状态已更新，但异步文件同步任务启动失败，请稍后重试',
                    'id': project.id,
                    'warning': '异步任务启动失败'
                },
                status=status.HTTP_200_OK
            )
        
        response_payload = {'message': '任务启动中，正在异步同步标注文件...', 'id': project.id}
        if normalize_bool(task_config.get('preannotation_enabled'), default=False) and normalize_bool(
            task_config.get('preannotation_small_model_enabled'), default=False
        ):
            service_id = task_config.get('preannotation_small_model_service_id')
            if service_id not in (None, ''):
                try:
                    from model_services.models import ModelService
                    from model_services.startup import build_startup_status_payload

                    service = ModelService.objects.filter(
                        id=int(service_id),
                        organization_id=request.user.active_organization_id,
                    ).first()
                    if service:
                        response_payload['model_service_startup'] = build_startup_status_payload(service)
                except (TypeError, ValueError):
                    pass
        return Response(response_payload, status=status.HTTP_200_OK)


@extend_schema(
    tags=['Tasks Center'],
    summary='重置任务',
    description='将任务状态重置为草稿状态',
    responses={
        200: OpenApiResponse(description='任务重置成功'),
        400: OpenApiResponse(description='任务状态不正确，无法重置'),
    },
)
class TaskResetAPI(generics.GenericAPIView):
    """重置任务API"""
    queryset = Project.objects.all()
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(POST=all_permissions.projects_change)

    def get_queryset(self):
        return Project.objects.filter(organization=self.request.user.active_organization)

    def post(self, request, pk):
        """重置任务：将任务状态重置为草稿状态"""
        project = self.get_object()
        denied = _deny_if_project_access_forbidden(request, project)
        if denied:
            return denied
        
        # 获取当前状态
        from fsm.state_manager import StateManager
        from fsm.state_choices import ProjectStateChoices
        from core.current_request import CurrentContext
        from fsm.state_models import ProjectState
        
        CurrentContext.set_user(request.user)
        
        # 先从数据库直接查询当前状态（不依赖FSM是否启用）
        latest_state_record = ProjectState.objects.filter(
            project_id=project.id
        ).order_by('-id').first()
        
        current_state = None
        if latest_state_record:
            current_state = latest_state_record.state
            logger.info(
                f"Reset task - current state from DB: project_id={project.id}, "
                f"state={current_state}, record_id={latest_state_record.id}"
            )
        else:
            # 如果数据库中没有状态记录，尝试使用StateManager获取
            current_state = StateManager.get_current_state_value(project)
            logger.info(
                f"Reset task - current state from StateManager: project_id={project.id}, "
                f"state={current_state}"
            )
        
        # 以state为准：检查状态是否已经是草稿（CREATED）
        if current_state == ProjectStateChoices.CREATED or current_state == 'CREATED':
            return Response(
                {'error': '任务已经是草稿状态，无需重置'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # 如果状态为STARTING，检查权限：只有管理员或创建者可以重置
        if current_state == ProjectStateChoices.STARTING or current_state == 'STARTING':
            # 检查用户是否是管理员或创建者
            is_admin = request.user.is_staff or request.user.is_superuser
            is_creator = project.created_by_id == request.user.id
            
            # 检查用户角色（通过role字段）
            user_role = get_user_role(request.user)
            is_admin_role = user_role in ['admin', 'super_admin', 'general_admin']
            
            if not (is_admin or is_creator or is_admin_role):
                return Response(
                    {'error': '只有管理员或任务创建者可以重置启动中的任务'},
                    status=status.HTTP_403_FORBIDDEN
                )
        
        # 如果状态为None，说明没有状态记录，直接创建CREATED状态
        if current_state is None:
            logger.warning(
                f"Reset task - no state record found, creating CREATED state: project_id={project.id}"
            )
        
        # 使用事务确保状态转换和保存的原子性
        with transaction.atomic():
            # 先转换状态为CREATED（确保状态转换成功后再保存is_draft）
            try:
                # 检查FSM是否启用
                is_fsm_enabled = StateManager._is_fsm_enabled(user=request.user)
                logger.info(
                    f"Resetting project state to CREATED: project_id={project.id}, "
                    f"is_fsm_enabled={is_fsm_enabled}, "
                    f"current_state={current_state}, "
                    f"user_id={request.user.id}, "
                    f"organization_id={request.user.active_organization_id}"
                )
                
                # 如果FSM未启用，直接创建状态记录
                if not is_fsm_enabled:
                    logger.warning(f"FSM is disabled, creating state record directly for project {project.id}")
                    ProjectState.objects.create(
                        project=project,
                        state=ProjectStateChoices.CREATED,
                        previous_state=current_state,
                        transition_name='task_reset',
                        triggered_by=request.user,
                        context_data={},
                        reason='管理员重置任务（FSM未启用）',
                        organization_id=request.user.active_organization_id,
                        created_by_id=project.created_by_id if project.created_by_id else None,
                    )
                    logger.info(f"State record created directly (FSM disabled) for project {project.id}, state=CREATED")
                else:
                    # FSM已启用，使用transition_state
                    logger.info(f"FSM is enabled, using transition_state for project {project.id}")
                    success = StateManager.transition_state(
                        entity=project,
                        new_state=ProjectStateChoices.CREATED,
                        transition_name='task_reset',
                        user=request.user,
                        organization_id=request.user.active_organization_id,
                        reason='管理员重置任务',
                        force_state_record=True  # 强制创建状态记录
                    )
                    logger.info(f"transition_state returned: success={success} for project {project.id}")
                    
                    if not success:
                        logger.error(
                            f"State transition to CREATED failed: "
                            f"project_id={project.id}, "
                            f"is_fsm_enabled={is_fsm_enabled}"
                        )
                        return Response(
                            {'error': '重置任务失败，请稍后重试'},
                            status=status.HTTP_500_INTERNAL_SERVER_ERROR
                        )
                    
                    # 清除特定项目的缓存，确保后续查询能获取最新状态
                    from fsm.state_manager import get_fsm_cache
                    cache_key = StateManager.get_cache_key(project)
                    fsm_cache = get_fsm_cache()
                    fsm_cache.delete(cache_key)
                    logger.info(f"Cache cleared for project {project.id}, cache_key={cache_key}")
                    
                    # 验证状态记录是否真的被创建（直接查询数据库）
                    latest_state_record = ProjectState.objects.filter(
                        project_id=project.id
                    ).order_by('-id').first()
                    
                    logger.info(
                        f"State record verification: project_id={project.id}, "
                        f"record_exists={latest_state_record is not None}, "
                        f"record_state={latest_state_record.state if latest_state_record else None}, "
                        f"record_id={latest_state_record.id if latest_state_record else None}, "
                        f"total_records={ProjectState.objects.filter(project_id=project.id).count()}"
                    )
                    
                    if latest_state_record is None:
                        logger.error(
                            f"State record was not created in database after transition_state returned True: "
                            f"project_id={project.id}, "
                            f"is_fsm_enabled={is_fsm_enabled}, "
                            f"transition_state_returned={success}, "
                            f"target_state=CREATED"
                        )
                        return Response(
                            {'error': '重置任务失败，请稍后重试'},
                            status=status.HTTP_500_INTERNAL_SERVER_ERROR
                        )
                    
                    if latest_state_record.state != ProjectStateChoices.CREATED and latest_state_record.state != 'CREATED':
                        logger.error(
                            f"State record created but with wrong state: "
                            f"project_id={project.id}, "
                            f"expected=CREATED, "
                            f"got={latest_state_record.state}, "
                            f"record_id={latest_state_record.id}"
                        )
                        return Response(
                            {'error': '重置任务失败，请稍后重试'},
                            status=status.HTTP_500_INTERNAL_SERVER_ERROR
                        )
                
                # 同步更新 project_status 字段
                from projects.choices import ProjectStatusChoices
                project.project_status = ProjectStatusChoices.CREATED
                logger.info(f"Project {project.id} project_status updated to CREATED")
                
            except Exception as e:
                logger.error(
                    f"Failed to reset task state: "
                    f"project_id={project.id}, "
                    f"error={str(e)}",
                    exc_info=True
                )
                # 不显示技术错误信息，只显示用户友好的错误
                return Response(
                    {'error': '重置任务失败，请稍后重试'},
                    status=status.HTTP_500_INTERNAL_SERVER_ERROR
                )
            
            # 状态转换成功后，再保存is_draft，并清空待标注文件列表（tasks）
            project.is_draft = True
            
            # 清空任务中的待标注文件列表
            from tasks.models import Task
            deleted_count, _ = Task.objects.filter(project=project).delete()
            logger.info(f"Deleted {deleted_count} tasks for project {project.id} during reset")

            project.annotator_reject_counts = {}
            
            # 保存项目（包括 project_status 字段）
            project.save(update_fields=['is_draft', 'project_status', 'annotator_reject_counts'])
            
            # 最终验证：再次从数据库查询状态，确保状态记录已创建
            final_state_record = ProjectState.objects.filter(
                project_id=project.id
            ).order_by('-id').first()
            
            logger.info(
                f"Final state record check after reset: project_id={project.id}, "
                f"record_exists={final_state_record is not None}, "
                f"record_state={final_state_record.state if final_state_record else None}, "
                f"total_records={ProjectState.objects.filter(project_id=project.id).count()}"
            )
            
            if final_state_record is None:
                logger.error(
                    f"CRITICAL: State record not found after task reset: "
                    f"project_id={project.id}, "
                    f"is_fsm_enabled={StateManager._is_fsm_enabled(user=request.user)}"
                )
                return Response(
                    {'error': '重置任务失败，状态记录未创建，请稍后重试'},
                    status=status.HTTP_500_INTERNAL_SERVER_ERROR
                )
            
            # 验证状态是否为CREATED
            if final_state_record.state != ProjectStateChoices.CREATED and final_state_record.state != 'CREATED':
                logger.error(
                    f"CRITICAL: Final state record has wrong state: "
                    f"project_id={project.id}, "
                    f"expected=CREATED, "
                    f"got={final_state_record.state}"
                )
                return Response(
                    {'error': '重置任务失败，状态不正确，请稍后重试'},
                    status=status.HTTP_500_INTERNAL_SERVER_ERROR
                )
        
        return Response({'message': '任务重置成功', 'id': project.id}, status=status.HTTP_200_OK)


@extend_schema(
    tags=['Tasks Center'],
    summary='克隆任务',
    description='复制任务配置并创建新的草稿任务，仅管理员和超级管理员可操作',
    responses={
        200: OpenApiResponse(description='任务克隆成功'),
        403: OpenApiResponse(description='无权限，仅管理员和超级管理员可克隆'),
    },
)
class TaskCloneAPI(generics.GenericAPIView):
    """克隆任务API - 复制任务配置并创建新的草稿任务"""
    queryset = Project.objects.all()
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(POST=all_permissions.projects_create)

    def get_queryset(self):
        return Project.objects.filter(organization=self.request.user.active_organization)

    def post(self, request, pk):
        role = get_user_role(request.user)
        source_project = self.get_object()
        if role == 'general_admin':
            if source_project.created_by_id != request.user.id:
                return Response(
                    {'error': '项目管理员仅可克隆自己创建的任务'},
                    status=status.HTTP_403_FORBIDDEN,
                )
        elif role != 'admin':
            return Response(
                {'error': '仅管理员和超级管理员可以克隆任务'},
                status=status.HTTP_403_FORBIDDEN
            )
        if source_project.is_draft and source_project.task_config_draft:
            source_config = copy.deepcopy(source_project.task_config_draft)
        else:
            source_config = copy.deepcopy(source_project.task_config or source_project.task_config_draft or {})
        if not isinstance(source_config, dict):
            source_config = {}

        source_title = (source_project.title or '未命名任务').strip()
        cloned_title = f'{source_title}-克隆'

        from projects.choices import ProjectStatusChoices
        cloned_project = Project.objects.create(
            title=cloned_title,
            description=source_project.description or '',
            planned_start_time=source_project.planned_start_time,
            planned_end_time=source_project.planned_end_time,
            task_config_draft=source_config,
            label_config=source_project.label_config,
            is_draft=True,
            project_status=ProjectStatusChoices.CREATED,
            organization=request.user.active_organization,
            created_by=request.user,
        )

        task_managers = source_config.get('task_managers') or []
        manager_ids = []
        if isinstance(task_managers, list):
            for manager_id in task_managers:
                try:
                    manager_ids.append(int(manager_id))
                except (TypeError, ValueError):
                    continue
        if manager_ids:
            managers = User.objects.filter(
                id__in=manager_ids,
                active_organization=request.user.active_organization
            )
            if managers.exists():
                ProjectMember.objects.bulk_create([
                    ProjectMember(project=cloned_project, user=manager, enabled=True)
                    for manager in managers
                ])

        from fsm.state_manager import StateManager
        from fsm.state_choices import ProjectStateChoices
        from core.current_request import CurrentContext
        CurrentContext.set_user(request.user)
        try:
            current_state = StateManager.get_current_state_value(cloned_project)
            if current_state is None or current_state != ProjectStateChoices.CREATED:
                StateManager.transition_state(
                    entity=cloned_project,
                    new_state=ProjectStateChoices.CREATED,
                    transition_name='project_initialized',
                    user=request.user,
                    organization_id=request.user.active_organization_id,
                    reason='克隆任务后初始化草稿状态',
                    force_state_record=True,
                )
        except Exception as e:
            logger.warning(f"Failed to set cloned project state to CREATED: {e}")

        logger.info(
            f"Task center clone: source_project_id={source_project.id}, "
            f"cloned_project_id={cloned_project.id}, user_id={request.user.id}"
        )
        return Response(
            {'message': '任务克隆成功，已创建草稿', 'id': cloned_project.id},
            status=status.HTTP_200_OK
        )


@extend_schema(
    tags=['Tasks Center'],
    summary='删除任务',
    description='仅管理员和超级管理员可删除任务，将清理该任务的 project 及关联的 task 等数据',
    responses={
        204: OpenApiResponse(description='删除成功'),
        403: OpenApiResponse(description='无权限，仅管理员和超级管理员可删除'),
    },
)
class TaskDeleteAPI(generics.GenericAPIView):
    """删除任务API - 仅管理员和超级管理员可删除，清理 project 及关联数据"""
    queryset = Project.objects.all()
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Project.objects.filter(organization=self.request.user.active_organization)

    def delete(self, request, pk):
        """删除任务：管理员/超级管理员可操作；项目管理员仅可删除本人创建的任务"""
        role = get_user_role(request.user)
        project = self.get_object()
        if role == 'general_admin':
            if project.created_by_id != request.user.id:
                return Response(
                    {'error': '项目管理员仅可删除自己创建的任务'},
                    status=status.HTTP_403_FORBIDDEN,
                )
        elif role != 'admin':
            return Response(
                {'error': '仅管理员和超级管理员可以删除任务'},
                status=status.HTTP_403_FORBIDDEN
            )
        project_id = project.id
        with temporary_disconnect_all_signals():
            project.delete()
        logger.info(f"Task center delete: project_id={project_id} deleted by user_id={request.user.id}")
        return Response(status=status.HTTP_204_NO_CONTENT)


@extend_schema(
    tags=['Tasks Center'],
    summary='提交任务',
    description='将任务状态从标注中或整改中切换为质检中（标注员需100%完成；管理员/超级管理员至少1个子任务已标注）',
    responses={
        200: OpenApiResponse(description='任务提交成功'),
        400: OpenApiResponse(description='任务状态不正确，无法提交'),
    },
)
class TaskSubmitAPI(generics.GenericAPIView):
    """提交任务API - 将任务状态切换为质检中"""
    queryset = Project.objects.all()
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(POST=all_permissions.projects_change)

    def get_queryset(self):
        return Project.objects.filter(organization=self.request.user.active_organization)

    def post(self, request, pk):
        """提交任务：将任务状态从标注中或整改中切换为质检中"""
        project = self.get_object()
        denied = _deny_if_project_access_forbidden(request, project)
        if denied:
            return denied
        role = get_user_role(request.user)
        is_admin_role = role in ('admin', 'general_admin')
        
        # 获取当前状态
        from fsm.state_manager import StateManager
        from fsm.state_choices import ProjectStateChoices
        from core.current_request import CurrentContext
        from fsm.state_models import ProjectState
        from projects.choices import ProjectStatusChoices
        
        CurrentContext.set_user(request.user)
        
        # 检查 project.project_status 字段（这是主要的状态字段）
        # 刷新项目对象以获取最新状态
        project.refresh_from_db()
        current_project_status = project.project_status or ProjectStatusChoices.CREATED
        
        logger.info(
            f"Submit task - current project_status: project_id={project.id}, "
            f"project_status='{current_project_status}'"
        )
        
        # 检查状态是否为标注中或整改中
        is_annotating = (
            current_project_status == ProjectStatusChoices.ANNOTATING or
            current_project_status == '标注中'
        )
        is_correction = (
            current_project_status == ProjectStatusChoices.CORRECTION or
            current_project_status == '整改中'
        )
        
        if not (is_annotating or is_correction):
            return Response(
                {'error': f'只有标注中或整改中状态的任务才能提交，当前状态: {current_project_status}'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # 提交前约束：标注进度必须达到 100%（所有子任务均完成标注）
        from tasks.models import Task
        from tasks.choices import TaskStatusChoices

        total_tasks = Task.objects.filter(project=project).count()
        annotated_count = Task.objects.filter(
            project=project,
            task_status__in=[
                TaskStatusChoices.QUALITY_CHECKING,
                TaskStatusChoices.RECHECK,
                TaskStatusChoices.REVIEWING,
                TaskStatusChoices.RECHECKING,
                TaskStatusChoices.COMPLETED,
            ],
        ).count()

        # 角色约束：
        # - 标注员：必须 100% 完成（annotated_count == total_tasks）
        # - 管理员/超级管理员：只要已有至少 1 个子任务完成标注即可提交
        if is_admin_role:
            if total_tasks <= 0 or annotated_count <= 0:
                return Response(
                    {
                        'error': (
                            '管理员提交要求：至少有1个子任务完成标注后才可提交到质检。'
                            f'当前进度：{annotated_count}/{total_tasks}'
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
        else:
            if total_tasks <= 0 or annotated_count < total_tasks:
                return Response(
                    {
                        'error': (
                            '标注进度未达到100%，请先完成所有标注子任务后再提交。'
                            f'当前进度：{annotated_count}/{total_tasks}'
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
        
        # 使用事务确保状态转换和保存的原子性
        with transaction.atomic():
            try:
                # 检查FSM是否启用
                is_fsm_enabled = StateManager._is_fsm_enabled(user=request.user)
                logger.info(
                    f"Submitting task - transitioning to QUALITY_CHECKING: project_id={project.id}, "
                    f"is_fsm_enabled={is_fsm_enabled}, "
                    f"current_project_status={current_project_status}, "
                    f"user_id={request.user.id}, "
                    f"organization_id={request.user.active_organization_id}"
                )
                
                # 如果FSM未启用，直接创建状态记录
                if not is_fsm_enabled:
                    logger.warning(f"FSM is disabled, creating state record directly for project {project.id}")
                    
                    # 获取之前的状态记录（如果有）
                    previous_state_record = ProjectState.objects.filter(
                        project_id=project.id
                    ).order_by('-id').first()
                    previous_state = previous_state_record.state if previous_state_record else None
                    
                    ProjectState.objects.create(
                        project=project,
                        state=ProjectStateChoices.QUALITY_CHECKING,
                        previous_state=previous_state,
                        transition_name='task_submit',
                        triggered_by=request.user,
                        context_data={},
                        reason='标注员提交任务（FSM未启用）',
                        organization_id=request.user.active_organization_id,
                        created_by_id=project.created_by_id if project.created_by_id else None,
                    )
                    logger.info(f"State record created directly (FSM disabled) for project {project.id}, state=QUALITY_CHECKING")
                    
                    # 更新 project.project_status 字段
                    project.project_status = ProjectStatusChoices.QUALITY_CHECKING
                    project.save(update_fields=['project_status'])
                    logger.info(f"Updated project.project_status to QUALITY_CHECKING (质检中) for project {project.id}")
                else:
                    # FSM已启用，使用transition_state
                    logger.info(f"FSM is enabled, using transition_state for project {project.id}")
                    success = StateManager.transition_state(
                        entity=project,
                        new_state=ProjectStateChoices.QUALITY_CHECKING,
                        transition_name='task_submit',
                        user=request.user,
                        organization_id=request.user.active_organization_id,
                        reason='标注员提交任务',
                        force_state_record=True  # 强制创建状态记录
                    )
                    logger.info(f"transition_state returned: success={success} for project {project.id}")
                    
                    if not success:
                        logger.error(
                            f"State transition to QUALITY_CHECKING failed: "
                            f"project_id={project.id}, "
                            f"is_fsm_enabled={is_fsm_enabled}"
                        )
                        return Response(
                            {'error': '提交任务失败，请稍后重试'},
                            status=status.HTTP_500_INTERNAL_SERVER_ERROR
                        )
                    
                    # 清除特定项目的缓存，确保后续查询能获取最新状态
                    from fsm.state_manager import get_fsm_cache
                    cache_key = StateManager.get_cache_key(project)
                    fsm_cache = get_fsm_cache()
                    fsm_cache.delete(cache_key)
                    logger.info(f"Cache cleared for project {project.id}, cache_key={cache_key}")
                    
                    # 验证状态记录是否真的被创建（直接查询数据库）
                    latest_state_record = ProjectState.objects.filter(
                        project_id=project.id
                    ).order_by('-id').first()
                    
                    logger.info(
                        f"State record verification: project_id={project.id}, "
                        f"record_exists={latest_state_record is not None}, "
                        f"record_state={latest_state_record.state if latest_state_record else None}"
                    )
                    
                    if latest_state_record is None:
                        logger.error(
                            f"State record was not created in database after transition_state returned True: "
                            f"project_id={project.id}, "
                            f"is_fsm_enabled={is_fsm_enabled}, "
                            f"transition_state_returned={success}, "
                            f"target_state=QUALITY_CHECKING"
                        )
                        return Response(
                            {'error': '提交任务失败，请稍后重试'},
                            status=status.HTTP_500_INTERNAL_SERVER_ERROR
                        )
                    
                    if latest_state_record.state != ProjectStateChoices.QUALITY_CHECKING and latest_state_record.state != 'QUALITY_CHECKING':
                        logger.error(
                            f"State record created but with wrong state: "
                            f"project_id={project.id}, "
                            f"expected=QUALITY_CHECKING, "
                            f"got={latest_state_record.state}, "
                            f"record_id={latest_state_record.id}"
                        )
                        return Response(
                            {'error': '提交任务失败，请稍后重试'},
                            status=status.HTTP_500_INTERNAL_SERVER_ERROR
                        )
                    
                    # 更新 project.project_status 字段
                    project.project_status = ProjectStatusChoices.QUALITY_CHECKING
                    project.save(update_fields=['project_status'])
                    logger.info(f"Updated project.project_status to QUALITY_CHECKING (质检中) for project {project.id}")
                
            except Exception as e:
                logger.error(
                    f"Failed to submit task state: "
                    f"project_id={project.id}, "
                    f"error={str(e)}",
                    exc_info=True
                )
                # 不显示技术错误信息，只显示用户友好的错误
                return Response(
                    {'error': '提交任务失败，请稍后重试'},
                    status=status.HTTP_500_INTERNAL_SERVER_ERROR
                )
        
        return Response({'message': '任务提交成功，状态已切换为质检中', 'id': project.id}, status=status.HTTP_200_OK)


@extend_schema(
    tags=['Tasks Center'],
    summary='获取任务文件列表',
    description='获取任务的文件列表，支持不同角色的操作',
    responses={
        200: OpenApiResponse(description='文件列表'),
    },
)
class TaskFileListAPI(generics.ListAPIView):
    """
    任务文件列表API
    支持不同角色查看和操作文件列表
    """
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(GET=all_permissions.tasks_view)
    pagination_class = ProjectListPagination
    
    def get_queryset(self):
        """获取任务的文件列表"""
        from tasks.models import Task
        
        project_id = self.kwargs.get('project_id')
        project = generics.get_object_or_404(
            Project.objects.filter(organization=self.request.user.active_organization),
            pk=project_id
        )
        
        # 获取任务列表
        return Task.objects.filter(project=project).order_by('inner_id', 'id')
    
    def list(self, request, *args, **kwargs):
        """重写list方法，添加角色和导航信息"""
        from tasks.serializers import TaskSerializer
        
        project_id = kwargs.get('project_id')
        project = generics.get_object_or_404(
            Project.objects.filter(organization=request.user.active_organization),
            pk=project_id
        )
        
        # 获取用户角色
        role = get_user_role(request.user)
        
        # 获取任务列表
        queryset = self.filter_queryset(self.get_queryset())
        
        # 分页
        page = self.paginate_queryset(queryset)
        if page is not None:
            serializer = TaskSerializer(page, many=True)
            tasks_data = serializer.data
        else:
            serializer = TaskSerializer(queryset, many=True)
            tasks_data = serializer.data
        
        # 根据角色确定导航名称
        if role == 'annotator':
            nav_title = f"{project.title}标注"
        elif role == 'quality_inspector':
            nav_title = f"{project.title}质检"
        else:
            nav_title = f"{project.title}查看"
        
        # 构建响应数据
        response_data = {
            'nav_title': nav_title,
            'user_role': role,
            'project_id': project.id,
            'project_title': project.title,
            'tasks': tasks_data,
        }
        
        if page is not None:
            # 获取分页响应并添加额外数据
            paginated_response = self.get_paginated_response(tasks_data)
            # 将额外数据添加到分页响应中
            paginated_response.data.update({
                'nav_title': nav_title,
                'user_role': role,
                'project_id': project.id,
                'project_title': project.title,
            })
            return paginated_response
        
        return Response(response_data)


_DETECTION_LABEL_TAGS = frozenset({
    'RectangleLabels', 'PolygonLabels', 'BrushLabels', 'KeyPointLabels',
    'EllipseLabels', 'TimeSeriesLabels', 'VideoRectangle',
})
_CLASSIFICATION_LABEL_TAGS = ('Choices', 'Taxonomy')
_PREANNOTATE_MODEL_VERSIONS = frozenset({'pre_annotate', 'import'})


def _parse_classification_control_from_parsed(parsed):
    """从 project.get_parsed_config() 解析分类控件。"""
    if not parsed:
        return None
    detection_types = {
        'rectanglelabels', 'polygonlabels', 'brushlabels', 'keypointlabels',
        'ellipselabels', 'timeserieslabels', 'videorectangle',
    }
    for info in parsed.values():
        if str(info.get('type', '')).lower() in detection_types:
            return None
    for from_name, info in parsed.items():
        t = str(info.get('type', '')).lower()
        if t not in ('choices', 'taxonomy'):
            continue
        labels = info.get('labels') or []
        if isinstance(labels, dict):
            labels = list(labels.keys())
        elif not isinstance(labels, list):
            labels = []
        to_name = info.get('to_name') or []
        if isinstance(to_name, list):
            to_name = to_name[0] if to_name else ''
        return {
            'from_name': from_name,
            'to_name': str(to_name or ''),
            'type': t,
            'labels': [str(x) for x in labels if x],
            'multiple': False,
        }
    return None


def _parse_classification_control(label_config, project=None):
    """解析纯分类任务的 Choices/Taxonomy 控件元数据。"""
    control = None
    if label_config and str(label_config).strip():
        try:
            root = ET.fromstring(label_config)
            if not any(root.find(f'.//{tag}') is not None for tag in _DETECTION_LABEL_TAGS):
                control_el = None
                control_type = None
                for tag in _CLASSIFICATION_LABEL_TAGS:
                    control_el = root.find(f'.//{tag}')
                    if control_el is not None:
                        control_type = 'taxonomy' if tag == 'Taxonomy' else 'choices'
                        break
                if control_el is not None:
                    from_name = control_el.get('name') or ''
                    to_name = control_el.get('toName') or control_el.get('toname') or ''
                    choice_attr = (control_el.get('choice') or 'single').lower()
                    labels = []
                    for child in control_el.findall('Choice') + control_el.findall('Label'):
                        value = child.get('value')
                        if value:
                            labels.append(value)
                    control = {
                        'from_name': from_name,
                        'to_name': to_name,
                        'type': control_type,
                        'labels': labels,
                        'multiple': choice_attr == 'multiple',
                    }
        except ET.ParseError:
            pass

    if control is None and project is not None:
        try:
            control = _parse_classification_control_from_parsed(project.get_parsed_config())
        except Exception:
            control = None

    if control is None:
        return None

    if label_config and str(label_config).strip():
        try:
            root = ET.fromstring(label_config)
            for tag in _CLASSIFICATION_LABEL_TAGS:
                control_el = root.find(f'.//{tag}')
                if control_el is not None:
                    choice_attr = (control_el.get('choice') or 'single').lower()
                    control['multiple'] = choice_attr == 'multiple'
                    break
        except ET.ParseError:
            pass

    if not control.get('labels') and project is not None:
        task_config = project.task_config or project.task_config_draft or {}
        raw_labels = task_config.get('labels') or []
        if isinstance(raw_labels, list):
            merged = []
            for item in raw_labels:
                if isinstance(item, str):
                    merged.append(item)
                elif isinstance(item, dict):
                    val = item.get('value') or item.get('name')
                    if val:
                        merged.append(str(val))
            if merged:
                control = {**control, 'labels': merged}

    return control


def _labels_from_annotation_result(result):
    if not result:
        return []
    items = result if isinstance(result, list) else []
    labels = []
    for item in items:
        if not isinstance(item, dict):
            continue
        item_type = str(item.get('type', '')).lower()
        value = item.get('value') or {}
        if item_type == 'choices':
            for choice in value.get('choices') or []:
                if choice:
                    labels.append(str(choice))
        elif item_type == 'taxonomy':
            for path in value.get('taxonomy') or []:
                if isinstance(path, list) and path:
                    labels.append(str(path[-1]))
                elif path:
                    labels.append(str(path))
    return list(dict.fromkeys(labels))


def _build_classification_result(control, labels):
    import uuid

    if not labels:
        return []
    result_id = str(uuid.uuid4())[:10]
    if control['type'] == 'taxonomy':
        value = {'taxonomy': [[label] for label in labels]}
    else:
        value = {'choices': list(labels)}
    return [{
        'id': result_id,
        'from_name': control['from_name'],
        'to_name': control['to_name'],
        'type': control['type'],
        'value': value,
    }]


def _default_labels_for_task(task, user):
    from tasks.models import Annotation, Prediction

    annotation = (
        Annotation.objects.filter(task=task, completed_by=user, was_cancelled=False)
        .order_by('-updated_at', '-id')
        .first()
    )
    if annotation and annotation.result:
        labels = _labels_from_annotation_result(annotation.result)
        if labels:
            return labels

    predictions = list(Prediction.objects.filter(task=task).order_by('id'))
    predictions.sort(
        key=lambda p: (
            0 if str(getattr(p, 'model_version', '') or '').strip() in _PREANNOTATE_MODEL_VERSIONS else 1
        )
    )
    for pred in predictions:
        labels = _labels_from_annotation_result(pred.result)
        if labels:
            return labels
    return []


def _apply_annotation_status_after_submit(task, user, annotation):
    """与 AnnotationsListAPI.perform_create 对齐的 task_status / annotation_status 更新。"""
    overlap = task.overlap or 1
    current_task_status = str(task.task_status).strip()
    annotating_status_value = '标注中'
    quality_checking_status_value = '质检中'

    correction_status_value = '整改中'

    if current_task_status in (correction_status_value, 'CORRECTION'):
        task.task_status = '复检中'
        task.save(update_fields=['task_status'], skip_fsm=True)
        return

    if current_task_status not in (annotating_status_value, '标注中'):
        return

    if overlap <= 1:
        task.task_status = quality_checking_status_value
        task.save(update_fields=['task_status'], skip_fsm=True)
        return

    annotation_status = task.annotation_status or {}
    user_id_str = str(user.id)
    annotation_status[user_id_str] = {
        'status': 'completed',
        'annotation_id': annotation.id,
        'submitted_at': annotation.created_at.isoformat() if annotation.created_at else None,
    }
    task.annotation_status = annotation_status

    completed_count = sum(
        1
        for v in annotation_status.values()
        if (isinstance(v, dict) and v.get('status') == 'completed') or v == 'completed'
    )
    if completed_count >= overlap:
        task.task_status = quality_checking_status_value
        task.save(update_fields=['task_status', 'annotation_status'], skip_fsm=True)
    else:
        task.save(update_fields=['annotation_status'], skip_fsm=True)


def _submit_classification_for_task(task, project, user, labels, control):
    from tasks.models import Annotation, TaskOperationLog
    from projects.functions.stream_history import fill_history_annotation

    result = _build_classification_result(control, labels)
    if not result:
        raise ValidationError('标签为空')

    current_task_status = str(task.task_status).strip()
    correction_statuses = ('整改中', 'CORRECTION')

    annotation = (
        Annotation.objects.filter(task=task, completed_by=user, was_cancelled=False)
        .order_by('-updated_at', '-id')
        .first()
    )
    is_update = annotation is not None
    if annotation:
        annotation.result = result
        annotation.save(update_fields=['result', 'updated_at'])
        fill_history_annotation(user, task, annotation)
    else:
        annotation = Annotation.objects.create(
            task=task,
            project=project,
            completed_by=user,
            result=result,
            was_cancelled=False,
        )
        fill_history_annotation(user, task, annotation)

    _apply_annotation_status_after_submit(task, user, annotation)
    task.refresh_from_db()
    update_task_label_bitmap(task)

    if current_task_status in correction_statuses:
        op_action = 'annotation_correction'
    elif is_update:
        op_action = 'annotation_updated'
    else:
        op_action = 'annotation_submitted'
    TaskOperationLog.objects.create(
        task=task,
        project=project,
        user=user,
        action=op_action,
        extra_data={
            'annotation_id': annotation.id,
            'task_status': str(task.task_status),
            'source': 'grid_batch_submit',
        },
    )

    return annotation


@extend_schema(
    tags=['Tasks Center'],
    summary='批量标注操作',
    description='标注员批量标注或撤销标注',
    request={
        'application/json': {
            'type': 'object',
            'properties': {
                'action': {'type': 'string', 'enum': ['annotate_all', 'revoke_all', 'submit_selected']},
                'task_ids': {'type': 'array', 'items': {'type': 'integer'}},
            },
        },
    },
    responses={
        200: OpenApiResponse(description='操作成功'),
    },
)
@extend_schema(
    tags=['Tasks Center'],
    summary='为分类任务追加任务级标签',
    request={
        'application/json': {
            'type': 'object',
            'properties': {
                'label': {'type': 'string', 'description': '新标签名称'},
            },
            'required': ['label'],
        },
    },
    responses={
        200: OpenApiResponse(description='追加成功或标签已存在'),
        400: OpenApiResponse(description='参数无效或非分类任务'),
        403: OpenApiResponse(description='无权限'),
    },
)
class ProjectClassificationLabelAddAPI(generics.GenericAPIView):
    """卡片视图：为纯分类任务追加任务级标签（写入 task_config 与 label_config）。"""

    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(POST=all_permissions.tasks_change)

    def post(self, request, project_id):
        label = (request.data.get('label') or '').strip()
        if not label:
            return Response({'error': '标签名不能为空'}, status=status.HTTP_400_BAD_REQUEST)

        role = get_user_role(request.user)
        if role not in ('annotator', 'admin'):
            return Response(
                {'error': '当前角色无权添加任务标签'},
                status=status.HTTP_403_FORBIDDEN,
            )

        project = generics.get_object_or_404(
            Project.objects.filter(organization=request.user.active_organization),
            pk=project_id,
        )

        control = _parse_classification_control(project.label_config, project=project)
        if not control:
            return Response(
                {'error': '当前任务不是纯分类任务，无法添加分类标签'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        task_config = dict(project.task_config or project.task_config_draft or {})
        labels = _normalize_task_config_labels(task_config.get('labels') or [])
        existing_names = {item['value'] for item in labels}

        if label in existing_names:
            return Response(
                {
                    'label': label,
                    'labels': [item['value'] for item in labels],
                    'created': False,
                    'message': '标签已存在',
                },
                status=status.HTTP_200_OK,
            )

        new_entry = {'value': label, 'background': _default_label_background(label)}
        labels.append(new_entry)
        task_config['labels'] = labels

        label_config = project.label_config or ''
        if label_config.strip():
            label_config = append_labels_to_config(label_config, [new_entry])
        else:
            template_id = task_config.get('template_id')
            template_config = get_template_config_by_id(template_id) if template_id else None
            if template_config:
                label_config = append_labels_to_config(template_config, labels)
            else:
                label_config = project.label_config

        with transaction.atomic():
            project.task_config = task_config
            if project.task_config_draft:
                draft = dict(project.task_config_draft)
                draft['labels'] = labels
                project.task_config_draft = draft
            if label_config:
                project.label_config = label_config
            project.save(update_fields=['task_config', 'task_config_draft', 'label_config'])

        return Response(
            {
                'label': label,
                'labels': [item['value'] for item in labels],
                'created': True,
                'message': '标签已添加',
            },
            status=status.HTTP_200_OK,
        )


class BatchAnnotateAPI(generics.GenericAPIView):
    """批量标注API - 标注员使用"""
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(POST=all_permissions.tasks_change)
    
    def post(self, request, project_id):
        """批量标注或撤销标注"""
        from tasks.models import Task
        from tasks.models import Annotation
        
        project = generics.get_object_or_404(
            Project.objects.filter(organization=request.user.active_organization),
            pk=project_id
        )
        
        # 检查用户角色（批量标注/撤销仅标注员；批量提交分类结果允许管理员代标注）
        role = get_user_role(request.user)
        action = request.data.get('action')
        task_ids = request.data.get('task_ids', [])

        if action in ('annotate_all', 'revoke_all') and role != 'annotator':
            return Response(
                {'error': '只有标注员可以执行此操作'},
                status=status.HTTP_403_FORBIDDEN
            )
        if action == 'submit_selected' and not (is_annotator_role(request.user) or role in ('admin', 'super_admin')):
            return Response(
                {'error': '当前角色无权批量提交标注'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        if action == 'annotate_all':
            # 全部标注：为每个任务创建标注
            with transaction.atomic():
                tasks = Task.objects.filter(project=project, id__in=task_ids)
                for task in tasks:
                    # 检查是否已有标注
                    existing_annotation = Annotation.objects.filter(
                        task=task,
                        completed_by=request.user,
                        was_cancelled=False
                    ).first()
                    
                    if not existing_annotation:
                        # 创建标注（使用空结果表示已标注）
                        Annotation.objects.create(
                            task=task,
                            project=project,
                            completed_by=request.user,
                            result=[],
                            was_cancelled=False,
                        )
                    
                    # 更新标注状态
                    annotation_status = task.annotation_status or {}
                    annotation_status[str(request.user.id)] = 'completed'
                    # 检查是否所有标注员都完成
                    task_config = project.task_config or {}
                    task_members = task_config.get('task_members', [])
                    annotator_ids = [
                        str(member.get('user_id')) for member in task_members
                        if member.get('role') == '标注员' or member.get('role') == 'annotator'
                    ]
                    if annotator_ids:
                        all_completed = all(
                            annotation_status.get(uid) == 'completed'
                            or (isinstance(annotation_status.get(uid), dict) and annotation_status[uid].get('status') == 'completed')
                            for uid in annotator_ids
                        )
                        if all_completed:
                            annotation_status['file_status'] = 'completed'
                        else:
                            annotation_status['file_status'] = 'in_progress'
                    else:
                        annotation_status['file_status'] = 'completed'
                    
                    task.annotation_status = annotation_status
                    update_fields = ['annotation_status']

                    # 所有标注员完成后，切换 task_status
                    overlap = task.overlap or 1
                    current_status = str(task.task_status).strip()
                    if current_status == '标注中' and annotation_status.get('file_status') == 'completed' and overlap > 1:
                        # 临时设计：一致性配置隐藏且不生效，多人标注完成后直接进入质检中
                        task.task_status = '质检中'
                        update_fields.append('task_status')

                    task.save(update_fields=update_fields, skip_fsm=True)
            
            return Response({'message': '全部标注成功', 'count': len(task_ids)})
        
        elif action == 'revoke_all':
            # 全部撤销：删除标注并更新状态
            with transaction.atomic():
                tasks = Task.objects.filter(project=project, id__in=task_ids)
                for task in tasks:
                    # 删除该用户的标注
                    Annotation.objects.filter(
                        task=task,
                        completed_by=request.user,
                        was_cancelled=False
                    ).delete()
                    
                    # 更新标注状态
                    annotation_status = task.annotation_status or {}
                    annotation_status[str(request.user.id)] = 'pending'
                    annotation_status['file_status'] = 'in_progress'
                    task.annotation_status = annotation_status
                    update_fields = ['annotation_status']

                    # 如果任务已推进到质检中/一致性计算，撤销后需要回退到标注中
                    current_status = str(task.task_status).strip()
                    if current_status in ('质检中', '一致性计算'):
                        task.task_status = '标注中'
                        update_fields.append('task_status')

                    task.save(update_fields=update_fields, skip_fsm=True)
            
            return Response({'message': '全部撤销成功', 'count': len(task_ids)})

        elif action == 'submit_selected':
            submissions = request.data.get('submissions') or []
            if not isinstance(submissions, list) or not submissions:
                return Response(
                    {'error': 'submissions 不能为空'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            control = _parse_classification_control(project.label_config, project=project)
            if not control:
                return Response(
                    {'error': '当前任务不是纯分类标注模板，无法批量提交'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            from projects.label_config_extend import extend_project_labels

            pending_label_names = set()
            for item in submissions:
                if not isinstance(item, dict):
                    continue
                raw_task_id = item.get('task_id')
                try:
                    task_id = int(raw_task_id)
                except (TypeError, ValueError):
                    continue
                labels = item.get('labels') or []
                if not isinstance(labels, list):
                    labels = []
                labels = [str(x) for x in labels if x]
                if not labels:
                    task = Task.objects.filter(project=project, id=task_id).first()
                    if task:
                        labels = _default_labels_for_task(task, request.user)
                pending_label_names.update(labels)

            if pending_label_names:
                extend_project_labels(project, pending_label_names)
                project.refresh_from_db()
                control = _parse_classification_control(project.label_config, project=project)
                if not control:
                    return Response(
                        {'error': '当前任务不是纯分类标注模板，无法批量提交'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

            success_count = 0
            successful_task_ids = []
            errors = []
            for item in submissions:
                if not isinstance(item, dict):
                    continue
                task_id = item.get('task_id')
                try:
                    task_id = int(task_id)
                except (TypeError, ValueError):
                    errors.append({'task_id': task_id, 'error': '无效的任务 ID'})
                    continue

                task = Task.objects.filter(project=project, id=task_id).first()
                if not task:
                    errors.append({'task_id': task_id, 'error': '任务不存在'})
                    continue

                labels = item.get('labels') or []
                if not isinstance(labels, list):
                    labels = []
                labels = [str(x) for x in labels if x]
                if not labels:
                    labels = _default_labels_for_task(task, request.user)
                if not labels:
                    errors.append({'task_id': task_id, 'error': '没有可提交的标签'})
                    continue

                if control.get('labels'):
                    allowed = set(control['labels'])
                    labels = [label for label in labels if label in allowed]
                    if not labels:
                        errors.append({'task_id': task_id, 'error': '标签不在模板允许范围内'})
                        continue

                if not control.get('multiple') and len(labels) > 1:
                    labels = labels[:1]

                try:
                    with transaction.atomic():
                        _submit_classification_for_task(
                            task, project, request.user, labels, control
                        )
                    success_count += 1
                    successful_task_ids.append(task_id)
                except ValidationError as exc:
                    detail = exc.detail if hasattr(exc, 'detail') else str(exc)
                    errors.append({'task_id': task_id, 'error': detail})
                except Exception as exc:
                    logger.exception('submit_selected failed for task %s', task_id)
                    errors.append({'task_id': task_id, 'error': str(exc)})

            if success_count == 0 and errors:
                return Response(
                    {
                        'error': '提交失败',
                        'success_count': 0,
                        'errors': errors,
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            from data_manager.grid_batch_lock import release_grid_batch_locks

            if success_count > 0:
                # 提交成功后释放本用户在本项目下的全部批次锁，便于前端重新拉取并锁定新一批
                release_grid_batch_locks(project, request.user, None)

            message = f'成功提交 {success_count} 个文件'
            if errors:
                message += f'，{len(errors)} 个失败'
            return Response({
                'message': message,
                'success_count': success_count,
                'errors': errors,
            })
        
        else:
            return Response(
                {'error': '无效的操作'},
                status=status.HTTP_400_BAD_REQUEST
            )



@extend_schema(
    tags=['Tasks Center'],
    summary='卡片标注视图批次锁定',
    description='并行标注模式下，标注员在卡片标注视图锁定/释放当前批次任务',
)
class GridBatchLockAPI(generics.GenericAPIView):
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(POST=all_permissions.tasks_change)

    def post(self, request, project_id):
        from data_manager.grid_batch_lock import (
            acquire_grid_batch_locks,
            heartbeat_grid_batch_locks,
            is_parallel_annotation_project,
            release_grid_batch_locks,
        )

        project = generics.get_object_or_404(
            Project.objects.filter(organization=request.user.active_organization),
            pk=project_id,
        )

        role = get_user_role(request.user)
        if role != 'annotator':
            return Response({'error': '只有标注员可以操作批次锁定'}, status=status.HTTP_403_FORBIDDEN)

        if not is_parallel_annotation_project(project):
            return Response({'parallel_mode': False, 'message': '当前任务非并行标注模式，无需批次锁定'})

        action = request.data.get('action', 'acquire')
        task_ids = request.data.get('task_ids') or []

        if action == 'acquire':
            replace = request.data.get('replace', True)
            result = acquire_grid_batch_locks(project, request.user, task_ids, replace=bool(replace))
            return Response(result)

        if action == 'release':
            result = release_grid_batch_locks(
                project,
                request.user,
                task_ids if task_ids else None,
            )
            return Response(result)

        if action == 'heartbeat':
            result = heartbeat_grid_batch_locks(project, request.user, task_ids)
            return Response(result)

        return Response({'error': '无效的操作'}, status=status.HTTP_400_BAD_REQUEST)

@extend_schema(
    tags=['Tasks Center'],
    summary='批量质检操作',
    description='质检员批量通过或驳回',
    request={
        'application/json': {
            'type': 'object',
            'properties': {
                'action': {'type': 'string', 'enum': ['approve_all', 'reject_all']},
                'task_ids': {'type': 'array', 'items': {'type': 'integer'}},
                'reject_reason': {'type': 'string'},
            },
        },
    },
    responses={
        200: OpenApiResponse(description='操作成功'),
    },
)
class BatchQualityCheckAPI(generics.GenericAPIView):
    """批量质检API - 质检员使用"""
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(POST=all_permissions.tasks_change)
    
    def post(self, request, project_id):
        """批量通过或驳回"""
        from tasks.models import Task
        from django.utils import timezone
        
        project = generics.get_object_or_404(
            Project.objects.filter(organization=request.user.active_organization),
            pk=project_id
        )
        
        # 检查用户角色：质检员或专家可执行
        role = get_user_role(request.user)
        if role not in ('quality_inspector', 'expert'):
            return Response(
                {'error': '只有质检员或专家可以执行此操作'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        action = request.data.get('action')
        task_ids = request.data.get('task_ids', [])
        reject_reason = request.data.get('reject_reason', '')
        from tasks.choices import TaskStatusChoices

        task_config = project.task_config or {}
        require_reject_reason = task_config.get('require_reject_reason', True)
        if action == 'reject_all' and require_reject_reason and not str(reject_reason).strip():
            return Response(
                {'error': '请填写整改原因'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        
        if role == 'expert':
            # 专家：不校验任务状态；排除已专家驳回(reject_result=3)的任务
            tasks = Task.objects.filter(project=project, id__in=task_ids)
            valid_tasks = [t for t in tasks if (t.reject_result or 0) != 3]
            invalid_task_ids = [(t.id, '已专家驳回') for t in tasks if (t.reject_result or 0) == 3]
            if not valid_tasks:
                if invalid_task_ids:
                    return Response(
                        {'error': '所选任务均已被专家驳回，无法再更新'},
                        status=status.HTTP_400_BAD_REQUEST
                    )
                return Response(
                    {'error': '没有找到有效的任务'},
                    status=status.HTTP_400_BAD_REQUEST
                )
            with transaction.atomic():
                for task in valid_tasks:
                    quality_status = task.quality_status or {}
                    is_first_round = (task.expert_result or 0) == 0
                    if action == 'approve_all':
                        quality_status['status'] = 'passed'
                        task.task_status = TaskStatusChoices.REVIEWING
                        task.expert_result = 9 if is_first_round else 2
                    elif action == 'reject_all':
                        quality_status['status'] = 'rejected'
                        task.task_status = TaskStatusChoices.CORRECTION
                        task.expert_result = 1
                        task.reject_result = 3  # 专家驳回，不可再更新
                    else:
                        return Response(
                            {'error': '无效的操作'},
                            status=status.HTTP_400_BAD_REQUEST
                        )
                    quality_status['checked_by'] = request.user.id
                    quality_status['checked_at'] = timezone.now().isoformat()
                    task.quality_status = quality_status
                    task.save()
                    if action == 'reject_all':
                        from projects.production_stats import record_tasks_reject_for_stats
                        record_tasks_reject_for_stats(project.id, [task.id])
        else:
            # 质检员：与单条质检 API 一致（含审核阶段补充质检）
            from projects.quality_check_policy import quality_inspector_can_operate_task
            entry = str(request.query_params.get('entry') or '').strip().lower()
            allow_any_status = entry == 'data_list'

            with transaction.atomic():
                tasks = Task.objects.filter(project=project, id__in=task_ids)
                valid_tasks = []
                invalid_task_ids = []
                for task in tasks:
                    if allow_any_status or quality_inspector_can_operate_task(project, task):
                        valid_tasks.append(task)
                    else:
                        invalid_task_ids.append((task.id, task.task_status))

            if not valid_tasks:
                if invalid_task_ids:
                    invalid_statuses = ', '.join([f'任务{tid}: {status}' for tid, status in invalid_task_ids])
                    return Response(
                        {'error': f'所选任务均不可执行批量质检（含整改中或不在补充质检范围内）。任务状态：{invalid_statuses}'},
                        status=status.HTTP_400_BAD_REQUEST
                    )
                return Response(
                    {'error': '没有找到有效的任务'},
                    status=status.HTTP_400_BAD_REQUEST
                )
            
            task_config = project.task_config or {}
            review_mode = task_config.get('review_mode', 'parallel')
            min_reviewers = task_config.get('min_reviewers', 1)
            from projects.quality_check_policy import task_in_supplemental_qc_subtask_state

            for task in valid_tasks:
                quality_status = task.quality_status or {}
                t_status = task.task_status
                is_first_round = t_status in (
                    TaskStatusChoices.QUALITY_CHECKING, 'QUALITY_CHECKING', 'quality_checking', '质检中'
                )
                is_supplemental_subtask = task_in_supplemental_qc_subtask_state(task)
                if action == 'approve_all':
                    quality_status['status'] = 'passed'
                    task.reject_result = task.reject_result or 0
                    
                    if review_mode == 'sequential' and not is_supplemental_subtask:
                        records = list(task.quality_check_records or [])
                        user_id = request.user.id
                        now_str = timezone.now().isoformat()
                        existing_idx = None
                        for idx, rec in enumerate(records):
                            if rec.get('user_id') == user_id:
                                existing_idx = idx
                                break
                        record_entry = {
                            'user_id': user_id,
                            'action': 'approve',
                            'has_modification': False,
                            'checked_at': now_str,
                            'updated': existing_idx is not None,
                        }
                        if existing_idx is not None:
                            records[existing_idx] = record_entry
                        else:
                            records.append(record_entry)
                        task.quality_check_records = records
                        approved_count = sum(
                            1 for r in records
                            if r.get('action') in ('approve', 'approve_with_modification')
                        )
                        if approved_count >= min_reviewers:
                            task.quality_result = 9 if is_first_round else 2
                            task.task_status = TaskStatusChoices.REVIEWING
                    else:
                        task.quality_result = 9 if is_first_round else 2
                        task.task_status = TaskStatusChoices.REVIEWING
                elif action == 'reject_all':
                    quality_status['status'] = 'rejected'
                    task.quality_result = 1
                    task.reject_result = 2 if (task.reject_result or 0) >= 1 else 1
                    task.task_status = TaskStatusChoices.CORRECTION
                    if review_mode == 'sequential':
                        task.quality_check_records = []
                else:
                    return Response(
                        {'error': '无效的操作'},
                        status=status.HTTP_400_BAD_REQUEST
                    )
                quality_status['checked_by'] = request.user.id
                quality_status['checked_at'] = timezone.now().isoformat()
                task.quality_status = quality_status
                task.save()
                if action == 'reject_all':
                    from projects.production_stats import record_tasks_reject_for_stats
                    record_tasks_reject_for_stats(project.id, [task.id])
                
                # 写入操作记录
                from tasks.models import TaskOperationLog
                batch_log_action = 'qc_approved' if action == 'approve_all' else 'qc_rejected'
                TaskOperationLog.objects.create(
                    task=task,
                    project=project,
                    user=request.user,
                    action=batch_log_action,
                    reject_reason=reject_reason if action == 'reject_all' else '',
                    extra_data={
                        'batch': True,
                        'quality_result': task.quality_result,
                        'task_status': str(task.task_status),
                    },
                )
        
        action_name = '通过' if action == 'approve_all' else '驳回'
        processed_count = len(valid_tasks)
        total_count = len(task_ids)
        
        if processed_count < total_count:
            return Response({
                'message': f'已{action_name}{processed_count}个任务（共{total_count}个，{total_count - processed_count}个任务状态不符合要求）',
                'count': processed_count,
                'total_count': total_count,
                'skipped_count': total_count - processed_count
            })
        else:
            return Response({'message': f'全部{action_name}成功', 'count': processed_count})


@extend_schema(
    tags=['Tasks Center'],
    summary='单个文件质检操作',
    description='质检员对单个文件进行通过或驳回操作',
    request={
        'application/json': {
            'type': 'object',
            'properties': {
                'action': {'type': 'string', 'enum': ['approve', 'reject', 'approve_with_modification']},
                'has_modification': {'type': 'boolean', 'description': '是否有修改标注结果'},
            },
        },
    },
    responses={
        200: OpenApiResponse(description='操作成功'),
    },
)
class TaskQualityCheckAPI(generics.GenericAPIView):
    """单个文件质检API - 质检员使用"""
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(POST=all_permissions.tasks_change)
    
    def post(self, request, project_id, task_id):
        """对单个文件进行通过或驳回"""
        from tasks.models import Task
        from django.utils import timezone
        
        project = generics.get_object_or_404(
            Project.objects.filter(organization=request.user.active_organization),
            pk=project_id
        )
        
        task = generics.get_object_or_404(
            Task.objects.filter(project=project),
            pk=task_id
        )
        
        # 检查用户角色：质检员或专家可执行
        role = get_user_role(request.user)
        if role not in ('quality_inspector', 'expert'):
            return Response(
                {'error': '只有质检员或专家可以执行此操作'},
                status=status.HTTP_403_FORBIDDEN
            )
        
        from tasks.choices import TaskStatusChoices
        
        # 专家：专家驳回(reject_result=3)后不可再更新
        if role == 'expert' and (task.reject_result or 0) == 3:
            return Response(
                {'error': '该任务已被专家驳回，不可再更新'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # 质检员：质检中/复检中可检；审核中/复核中且整任务处于审核/复检窗口时可补充质检；整改中不可
        task_status = task.task_status
        if role == 'quality_inspector':
            from projects.quality_check_policy import quality_inspector_can_operate_task
            entry = str(request.query_params.get('entry') or '').strip().lower()
            allow_any_status = entry == 'data_list'

            if not allow_any_status and not quality_inspector_can_operate_task(project, task):
                return Response(
                    {
                        'error': (
                            '当前子任务状态不允许质检操作（整改中、或整任务未处于审核中/复核中/复检中时的待审核子任务等）。'
                            f'当前子任务状态：{task_status}，项目状态：{project.project_status}'
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
        
        action = request.data.get('action')
        has_modification = request.data.get('has_modification', False)
        reject_reason = request.data.get('reject_reason', '')
        
        # 如果配置了"拒绝时必须填写整改原因"且为驳回操作，检查是否提供了整改原因
        task_config = project.task_config or {}
        require_reject_reason = task_config.get('require_reject_reason', True)
        if action == 'reject' and require_reject_reason and not reject_reason.strip():
            return Response(
                {'error': '请填写整改原因'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        with transaction.atomic():
            # 1. 更新任务的质检状态
            quality_status = task.quality_status or {}
            
            if action == 'approve' or action == 'approve_with_modification':
                # 如果有修改或者是明确的修改接受操作，设置为修改接受
                if action == 'approve_with_modification' or has_modification:
                    quality_status['status'] = 'modified_passed'
                else:
                    quality_status['status'] = 'passed'
            elif action == 'reject':
                quality_status['status'] = 'rejected'
            else:
                return Response(
                    {'error': '无效的操作'},
                    status=status.HTTP_400_BAD_REQUEST
                )
            
            quality_status['checked_by'] = request.user.id
            quality_status['checked_at'] = timezone.now().isoformat()
            task.quality_status = quality_status
            
            # 1.1 更新质检结果与驳回结果（质检员更新 quality_result/reject_result，专家更新 expert_result/reject_result）
            # quality_result / expert_result: 0 初始 1 驳回 2 二次质检接受 3 二次修改接受 8 第一次修改接受 9 第一次通过
            # reject_result: 0 初始 1 第一次驳回 2 第二次驳回 3 专家驳回（不可再更新）
            if role == 'expert':
                is_first_round = (task.expert_result or 0) == 0
                if action == 'reject':
                    task.expert_result = 1  # 驳回
                    task.reject_result = 3  # 专家驳回，且此后不可再更新
                elif action == 'approve' or action == 'approve_with_modification':
                    if is_first_round:
                        task.expert_result = 9 if action == 'approve' and not has_modification else 8
                    else:
                        task.expert_result = 2 if action == 'approve' and not has_modification else 3
            else:
                # 非专家角色（质检员）：根据质检模式分别处理 quality_result 和 task_status
                is_first_round = task_status in (
                    TaskStatusChoices.QUALITY_CHECKING, 'QUALITY_CHECKING', 'quality_checking', '质检中'
                )
                
                # 获取质检模式配置
                task_config = project.task_config or {}
                review_mode = task_config.get('review_mode', 'parallel')
                min_reviewers = task_config.get('min_reviewers', 1)
                from projects.quality_check_policy import task_in_supplemental_qc_subtask_state

                is_supplemental_subtask = task_in_supplemental_qc_subtask_state(task)

                if review_mode == 'sequential' and not is_supplemental_subtask:
                    # 顺序质检模式：记录质检结果，判断是否达到最少质检人数
                    # quality_result 仅在顺序质检最终完成时更新，中间状态不更新
                    records = list(task.quality_check_records or [])
                    user_id = request.user.id
                    now_str = timezone.now().isoformat()
                    
                    existing_idx = None
                    for idx, rec in enumerate(records):
                        if rec.get('user_id') == user_id:
                            existing_idx = idx
                            break
                    
                    record_entry = {
                        'user_id': user_id,
                        'action': action,
                        'has_modification': has_modification,
                        'checked_at': now_str,
                        'updated': existing_idx is not None,
                    }
                    
                    if existing_idx is not None:
                        records[existing_idx] = record_entry
                    else:
                        records.append(record_entry)
                    
                    task.quality_check_records = records
                    
                    if action == 'reject':
                        task.quality_result = 1  # 驳回
                        task.reject_result = 2 if (task.reject_result or 0) >= 1 else 1
                        task.task_status = TaskStatusChoices.CORRECTION
                        task.quality_check_records = []
                        logger.info(
                            f"Sequential QC: task {task_id} rejected by user {user_id}, "
                            f"quality_result=1, status -> CORRECTION"
                        )
                    elif action in ('approve', 'approve_with_modification'):
                        task.reject_result = task.reject_result or 0
                        approved_count = sum(
                            1 for r in records
                            if r.get('action') in ('approve', 'approve_with_modification')
                        )
                        if approved_count >= min_reviewers:
                            # 顺序质检完成：更新 quality_result 并切换到审核中
                            if is_first_round:
                                task.quality_result = 9 if action == 'approve' and not has_modification else 8
                            else:
                                task.quality_result = 2 if action == 'approve' and not has_modification else 3
                            task.task_status = TaskStatusChoices.REVIEWING
                            logger.info(
                                f"Sequential QC: task {task_id} approved by {approved_count}/{min_reviewers} reviewers, "
                                f"quality_result={task.quality_result}, status -> REVIEWING"
                            )
                        else:
                            # 未达到最少质检人数：不更新 quality_result，保持质检中状态
                            # 确保质检进度统计不会误计未完成顺序质检的子任务
                            logger.info(
                                f"Sequential QC: task {task_id} approved by {approved_count}/{min_reviewers} reviewers, "
                                f"quality_result unchanged (={task.quality_result}), status stays QUALITY_CHECKING"
                            )
                else:
                    # 并行质检模式（默认）：每个子任务只需一个质检员，立即更新 quality_result 和 task_status
                    if action == 'reject':
                        task.quality_result = 1  # 驳回
                        task.reject_result = 2 if (task.reject_result or 0) >= 1 else 1
                        task.task_status = TaskStatusChoices.CORRECTION
                        logger.info(
                            f"Updated task {task_id} task_status to CORRECTION (整改中) after reject action"
                        )
                    elif action == 'approve' or action == 'approve_with_modification':
                        task.reject_result = task.reject_result or 0
                        if is_first_round:
                            task.quality_result = 9 if action == 'approve' and not has_modification else 8
                        else:
                            task.quality_result = 2 if action == 'approve' and not has_modification else 3
                        task.task_status = TaskStatusChoices.REVIEWING
                        logger.info(
                            f"Updated task {task_id} task_status to REVIEWING (审核中) after approve action"
                        )
            
            task.save()

            if action == 'reject':
                from projects.production_stats import record_tasks_reject_for_stats
                record_tasks_reject_for_stats(project.id, [task.id])
            
            # 2.0 写入操作记录
            from tasks.models import TaskOperationLog
            log_action_map = {
                'reject': 'qc_rejected',
                'approve': 'qc_approved',
                'approve_with_modification': 'qc_approved_with_modification',
            }
            log_action = log_action_map.get(action, action)
            if action == 'approve' and has_modification:
                log_action = 'qc_approved_with_modification'
            TaskOperationLog.objects.create(
                task=task,
                project=project,
                user=request.user,
                action=log_action,
                reject_reason=reject_reason if action == 'reject' else '',
                extra_data={
                    'has_modification': has_modification,
                    'quality_result': task.quality_result,
                    'task_status': str(task.task_status),
                },
            )
            
            # 2.1 释放当前用户的任务锁，确保其他质检员（尤其是顺序质检模式下）可以立即领取该任务
            task.release_lock(request.user)
            
            # 3. 更新项目状态
            # task_status_changed 用于判断顺序质检中间状态是否需要更新项目状态
            task_status_changed = task.task_status != task_status
            
            from fsm.state_manager import StateManager
            from fsm.state_choices import ProjectStateChoices
            from fsm.state_models import ProjectState
            from core.current_request import CurrentContext
            
            # 设置当前用户上下文（用于状态转换）
            CurrentContext.set_user(request.user)
            
            # 获取当前项目状态（用于状态转换时的 previous_state）
            latest_state_record = ProjectState.objects.filter(
                project_id=project.id
            ).order_by('-id').first()
            
            current_project_state = None
            if latest_state_record:
                current_project_state = latest_state_record.state
            else:
                current_project_state = StateManager.get_current_state_value(project)
            
            # 检查 FSM 是否启用
            is_fsm_enabled = StateManager._is_fsm_enabled(user=request.user)
            logger.info(
                f"Quality check state transition: project_id={project.id}, task_id={task_id}, "
                f"action={action}, is_fsm_enabled={is_fsm_enabled}, current_project_state={current_project_state}"
            )
            
            try:
                if action == 'reject':
                    # 驳回操作：将项目状态转换为整改中 (CORRECTION)
                    target_state = ProjectStateChoices.CORRECTION
                    transition_name = 'quality_check_rejected'
                    reason = f'质检员{request.user.username}驳回了任务{task_id}的标注结果'
                elif action == 'approve' or action == 'approve_with_modification':
                    # 接受/修改接受操作：将项目状态转换为审核中 (REVIEWING)
                    target_state = ProjectStateChoices.REVIEWING
                    transition_name = 'quality_check_approved'
                    if action == 'approve_with_modification' or has_modification:
                        reason = f'质检员{request.user.username}修改并接受了任务{task_id}的标注结果'
                    else:
                        reason = f'质检员{request.user.username}接受了任务{task_id}的标注结果'
                else:
                    target_state = None
                    transition_name = None
                    reason = None
                
                # 顺序质检中间状态（通过但未达到最少质检人数），task_status未变，不更新项目状态
                if not task_status_changed:
                    target_state = None
                    logger.info(
                        f"Task {task_id} status unchanged (sequential QC intermediate), skipping project state update"
                    )
                
                if target_state:
                    # 如果 FSM 未启用，直接创建状态记录
                    if not is_fsm_enabled:
                        logger.warning(
                            f"FSM is disabled, creating state record directly for project {project.id}, "
                            f"state={target_state}"
                        )
                        ProjectState.objects.create(
                            project=project,
                            state=target_state,
                            previous_state=current_project_state,
                            transition_name=transition_name,
                            triggered_by=request.user,
                            context_data={},
                            reason=reason,
                            organization_id=request.user.active_organization_id,
                            created_by_id=request.user.id,
                        )
                        logger.info(
                            f"State record created directly (FSM disabled) for project {project.id}, "
                            f"state={target_state}"
                        )
                    else:
                        # FSM已启用，使用transition_state转换状态
                        logger.info(
                            f"FSM is enabled, using transition_state for project {project.id}, "
                            f"target_state={target_state}"
                        )
                        
                        # 先清除缓存，确保获取最新状态
                        try:
                            from fsm.state_manager import get_fsm_cache
                            cache_key = StateManager.get_cache_key(project)
                            fsm_cache = get_fsm_cache()
                            fsm_cache.delete(cache_key)
                            logger.debug(f"Cache cleared before state transition for project {project.id}")
                        except Exception as cache_error:
                            logger.warning(f"Failed to clear cache before state transition: {cache_error}")
                        
                        success = StateManager.transition_state(
                            entity=project,
                            new_state=target_state,
                            transition_name=transition_name,
                            user=request.user,
                            organization_id=request.user.active_organization_id,
                            reason=reason,
                            force_state_record=True  # 强制创建状态记录
                        )
                        
                        if success:
                            logger.info(
                                f"Successfully transitioned project {project.id} state to {target_state} "
                                f"after quality check action: {action}"
                            )
                            # 清除缓存，确保后续查询能获取最新状态
                            try:
                                from fsm.state_manager import get_fsm_cache
                                cache_key = StateManager.get_cache_key(project)
                                fsm_cache = get_fsm_cache()
                                fsm_cache.delete(cache_key)
                                logger.info(f"Cache cleared for project {project.id}, cache_key={cache_key}")
                            except Exception as cache_error:
                                logger.warning(f"Failed to clear cache for project {project.id}: {cache_error}")
                        else:
                            logger.warning(
                                f"Failed to transition project {project.id} state to {target_state} "
                                f"via transition_state (returned False). Attempting direct state update."
                            )
                            # 如果transition_state返回False，尝试直接创建状态记录
                            try:
                                ProjectState.objects.create(
                                    project=project,
                                    state=target_state,
                                    previous_state=current_project_state,
                                    transition_name=transition_name,
                                    triggered_by=request.user,
                                    context_data={},
                                    reason=reason,
                                    organization_id=request.user.active_organization_id,
                                    created_by_id=request.user.id,
                                )
                                logger.info(
                                    f"Created state record directly (fallback) for project {project.id}, "
                                    f"state={target_state}"
                                )
                                # 清除缓存
                                try:
                                    from fsm.state_manager import get_fsm_cache
                                    cache_key = StateManager.get_cache_key(project)
                                    fsm_cache = get_fsm_cache()
                                    fsm_cache.delete(cache_key)
                                    logger.info(f"Cache cleared after direct state creation for project {project.id}")
                                except Exception as cache_error:
                                    logger.warning(f"Failed to clear cache after direct state creation: {cache_error}")
                            except Exception as e:
                                logger.error(
                                    f"Failed to create state record directly for project {project.id}: {e}",
                                    exc_info=True
                                )
                                # 即使状态转换失败，也不影响质检操作的结果
                        logger.info(
                            f"FSM is enabled, using transition_state for project {project.id}, "
                            f"target_state={target_state}"
                        )
                    
                    # 验证状态是否真的更新了
                    try:
                        latest_state_record = ProjectState.objects.filter(
                            project_id=project.id
                        ).order_by('-id').first()
                        
                        if latest_state_record:
                            actual_state = latest_state_record.state
                            logger.info(
                                f"State verification after quality check: project_id={project.id}, "
                                f"expected_state={target_state}, actual_state={actual_state}, "
                                f"state_match={actual_state == target_state or str(actual_state) == str(target_state)}"
                            )
                            
                            if actual_state != target_state and str(actual_state) != str(target_state):
                                logger.error(
                                    f"State mismatch after quality check: project_id={project.id}, "
                                    f"expected={target_state}, actual={actual_state}"
                                )
                        else:
                            logger.error(
                                f"No state record found after quality check for project {project.id}"
                            )
                    except Exception as verify_error:
                        logger.warning(f"Failed to verify state after quality check: {verify_error}")
            except Exception as e:
                # 状态转换失败不应该影响质检操作的结果
                logger.error(
                    f"Failed to transition project {project.id} state after quality check action {action}: {e}",
                    exc_info=True
                )
        
        # 最终验证状态是否更新成功（从数据库重新查询）
        final_state = None
        try:
            final_state_record = ProjectState.objects.filter(
                project_id=project.id
            ).order_by('-id').first()
            
            if final_state_record:
                final_state = final_state_record.state
            else:
                # 如果还是没有，尝试从StateManager获取
                final_state = StateManager.get_current_state_value(project)
        except Exception as e:
            logger.warning(f"Failed to get final state after quality check: {e}")
        
        # 根据状态返回相应的消息
        if action == 'approve_with_modification' or (action == 'approve' and has_modification):
            action_name = '修改接受'
        elif action == 'approve':
            action_name = '接受'
        else:
            action_name = '驳回'
        
        # 返回操作结果和当前状态（用于前端验证）
        response_data = {
            'message': f'{action_name}成功',
            'task_id': task_id,
            'project_id': project.id,
            'task_status': str(task.task_status),
            'expected_state': str(ProjectStateChoices.REVIEWING) if action != 'reject' else str(ProjectStateChoices.CORRECTION),
            'actual_state': str(final_state) if final_state else None,
            'state_updated': final_state in [target_state, str(target_state)] if target_state and final_state else False
        }
        
        if final_state and target_state and final_state not in [target_state, str(target_state)]:
            logger.error(
                f"State update verification failed: project_id={project.id}, "
                f"expected={target_state}, actual={final_state}, action={action}"
            )
        
        return Response(response_data)


@extend_schema(
    tags=['Tasks Center'],
    summary='更新用户显示设置',
    description='更新用户显示标注框等设置',
    request={
        'application/json': {
            'type': 'object',
            'properties': {
                'show_annotations': {'type': 'boolean'},
            },
        },
    },
    responses={
        200: OpenApiResponse(description='更新成功'),
    },
)
class UserDisplaySettingsAPI(generics.GenericAPIView):
    """用户显示设置API"""
    permission_classes = [IsAuthenticated]
    
    def get(self, request):
        """获取用户显示设置"""
        # 从用户的custom_hotkeys或其他字段获取设置，如果没有则返回默认值
        user = request.user
        settings = getattr(user, 'custom_hotkeys', {}) or {}
        display_settings = settings.get('display_settings', {})
        
        # 默认显示标注框
        show_annotations = display_settings.get('show_annotations', True)
        
        return Response({
            'show_annotations': show_annotations,
        })
    
    def post(self, request):
        """更新用户显示设置"""
        user = request.user
        show_annotations = request.data.get('show_annotations', True)
        
        # 更新用户的custom_hotkeys字段中的display_settings
        custom_hotkeys = getattr(user, 'custom_hotkeys', {}) or {}
        if 'display_settings' not in custom_hotkeys:
            custom_hotkeys['display_settings'] = {}
        custom_hotkeys['display_settings']['show_annotations'] = show_annotations
        user.custom_hotkeys = custom_hotkeys
        user.save(update_fields=['custom_hotkeys'])
        
        return Response({
            'message': '设置更新成功',
            'show_annotations': show_annotations,
        })


class TaskOperationLogAPI(generics.GenericAPIView):
    """子任务操作记录查询API"""
    permission_classes = [IsAuthenticated]
    
    def get(self, request, project_id, task_id):
        """查询子任务的所有操作记录"""
        from tasks.models import Task, TaskOperationLog
        
        project = generics.get_object_or_404(
            Project.objects.filter(organization=request.user.active_organization),
            pk=project_id
        )
        
        task = generics.get_object_or_404(
            Task.objects.filter(project=project),
            pk=task_id
        )
        
        logs = TaskOperationLog.objects.filter(
            task=task, project=project
        ).select_related('user').order_by('-created_at')
        
        results = []
        for log in logs:
            user_data = None
            if log.user:
                user_data = {
                    'id': log.user.id,
                    'first_name': log.user.first_name,
                    'last_name': log.user.last_name,
                    'email': log.user.email,
                }
            results.append({
                'id': log.id,
                'action': log.action,
                'action_display': TaskOperationLog.ACTION_DISPLAY_MAP.get(log.action, log.action),
                'user': user_data,
                'reject_reason': log.reject_reason or None,
                'extra_data': log.extra_data,
                'created_at': log.created_at.isoformat() if log.created_at else None,
            })
        
        return Response({
            'count': len(results),
            'results': results,
        })


def _task_text_render_type(task_data: dict) -> str:
    return str((task_data or {}).get('text_render_type') or '').strip().lower()


def _task_has_editable_text_content(task_data: dict) -> bool:
    if not isinstance(task_data, dict):
        return False
    render_type = _task_text_render_type(task_data)
    if render_type == 'pdf':
        return False
    for key in ('text', 'markdown_text', 'code_text', 'data_file_content'):
        value = task_data.get(key)
        if isinstance(value, str) and value.strip():
            return True
    return render_type in {'markdown', 'plain_text', 'code', 'text'}


def _resolve_task_text_storage_path(task_data: dict) -> str:
    if not isinstance(task_data, dict):
        return ''
    for key in ('markdown_data_file', 'data_file'):
        value = str(task_data.get(key) or '').strip()
        if value.startswith('local-storage://'):
            return value
    return ''


def _resolve_markdown_text_tag_name(label_config: str) -> str:
    import re

    xml = str(label_config or '')
    match = re.search(
        r'<Text\b[^>]*\bmarkdownEditor\s*=\s*["\']?true["\']?[^>]*\bname\s*=\s*["\']([^"\']+)["\']',
        xml,
        re.IGNORECASE,
    )
    if match:
        return match.group(1)
    alt = re.search(
        r'<Text\b[^>]*\bname\s*=\s*["\']([^"\']+)["\'][^>]*\bmarkdownEditor\s*=\s*["\']?true["\']?',
        xml,
        re.IGNORECASE,
    )
    return alt.group(1) if alt else 'markdown_source'


def _resolve_markdown_body_control_name(label_config: str, text_tag_name=None) -> str:
    import re

    xml = str(label_config or '')
    to_name = text_tag_name or _resolve_markdown_text_tag_name(xml)
    pattern = (
        rf'<TextArea\b[^>]*\btoName\s*=\s*["\']{re.escape(to_name)}["\']'
        rf'[^>]*\bname\s*=\s*["\']([^"\']+)["\']'
    )
    match = re.search(pattern, xml, re.IGNORECASE)
    if match:
        return match.group(1)
    alt = re.search(
        rf'<TextArea\b[^>]*\bname\s*=\s*["\']([^"\']+)["\']'
        rf'[^>]*\btoName\s*=\s*["\']{re.escape(to_name)}["\']',
        xml,
        re.IGNORECASE,
    )
    return alt.group(1) if alt else 'markdown_body'


def _read_markdown_text_from_result_value(value) -> str:
    if not isinstance(value, dict):
        return ''
    text_value = value.get('text', value)
    if isinstance(text_value, list):
        joined = '\n'.join(str(item) for item in text_value if item).strip()
        return joined
    if isinstance(text_value, str):
        return text_value.strip()
    return ''


def extract_markdown_from_annotation_result(result, label_config: str = '') -> str:
    if not isinstance(result, list):
        return ''

    xml = str(label_config or '')
    text_tag_name = _resolve_markdown_text_tag_name(xml)
    body_control_name = _resolve_markdown_body_control_name(xml, text_tag_name)

    for item in result:
        if not isinstance(item, dict):
            continue
        item_type = str(item.get('type') or '').lower()
        if item_type not in {'textarea', 'text'}:
            continue
        from_name = str(item.get('from_name') or '').split('@', 1)[0]
        to_name = str(item.get('to_name') or '').split('@', 1)[0]
        if to_name != text_tag_name:
            continue
        if from_name not in {body_control_name, text_tag_name} and item_type != 'text':
            continue
        text = _read_markdown_text_from_result_value(item.get('value'))
        if text:
            return text
    return ''


def sync_task_markdown_from_annotation_result(task, result, *, sync_shared_task_data: bool = True) -> bool:
    """Persist markdown body from annotation.result into task.data when applicable."""
    if not sync_shared_task_data:
        return False

    overlap = task.overlap or 1
    if overlap > 1:
        return False

    task_data = dict(task.data or {})
    if not _task_has_editable_text_content(task_data):
        return False

    markdown = extract_markdown_from_annotation_result(result, task.project.label_config)
    if not markdown:
        return False

    render_type = _task_text_render_type(task_data)
    task_data['text'] = markdown
    task_data['data_file_content'] = markdown
    if render_type == 'markdown':
        task_data['markdown_text'] = markdown
    elif render_type == 'code':
        task_data['code_text'] = markdown

    storage_path = _resolve_task_text_storage_path(task_data)
    if storage_path:
        try:
            from data_sources.local_storage_access import is_local_storage_path, write_file

            if is_local_storage_path(storage_path):
                write_file(storage_path, markdown)
        except Exception as exc:
            logger.warning('Failed to write markdown to %s: %s', storage_path, exc)

    task.data = task_data
    task.save(update_fields=['data'])
    return True


def _annotator_can_edit_task_text(user, task) -> bool:
    role = get_user_role(user)
    if role in ('admin', 'super_admin', 'task_manager', 'project_manager'):
        return True
    if role == 'general_admin':
        project = getattr(task, 'project', None)
        if project is None and getattr(task, 'project_id', None):
            project = Project.objects.filter(pk=task.project_id).only('created_by_id').first()
        return project is not None and project.created_by_id == user.id
    if role != 'annotator':
        return False
    status = str(task.task_status or '').strip()
    return status in ('标注中', '整改中')


@extend_schema(
    tags=['Tasks Center'],
    summary='保存文本文件任务内容',
    description='标注员在编辑窗口中保存 markdown/文本内容到 task.data 及源文件',
    request={
        'application/json': {
            'type': 'object',
            'properties': {'content': {'type': 'string'}},
            'required': ['content'],
        },
    },
    responses={200: OpenApiResponse(description='保存成功')},
)
class TaskTextContentSaveAPI(generics.GenericAPIView):
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(POST=all_permissions.tasks_change)

    def post(self, request, project_id, task_id):
        from tasks.models import Task, TaskOperationLog
        from data_sources.local_storage_access import is_local_storage_path, write_file

        project = generics.get_object_or_404(
            Project.objects.filter(organization=request.user.active_organization),
            pk=project_id,
        )
        denied = _deny_if_project_access_forbidden(request, project)
        if denied:
            return denied
        task = generics.get_object_or_404(Task.objects.filter(project=project), pk=task_id)

        if not _annotator_can_edit_task_text(request.user, task):
            return Response({'error': '当前状态不允许编辑文本内容'}, status=status.HTTP_403_FORBIDDEN)

        task_data = dict(task.data or {})
        if not _task_has_editable_text_content(task_data):
            return Response({'error': '当前任务不支持文本编辑'}, status=status.HTTP_400_BAD_REQUEST)

        content = request.data.get('content')
        if not isinstance(content, str):
            return Response({'error': 'content 必须为字符串'}, status=status.HTTP_400_BAD_REQUEST)

        render_type = _task_text_render_type(task_data)
        task_data['text'] = content
        task_data['data_file_content'] = content
        if render_type == 'markdown':
            task_data['markdown_text'] = content
        elif render_type == 'code':
            task_data['code_text'] = content

        storage_path = _resolve_task_text_storage_path(task_data)
        if storage_path and is_local_storage_path(storage_path):
            try:
                write_file(storage_path, content)
            except Exception as exc:
                logger.warning('Failed to write text content to %s: %s', storage_path, exc)
                return Response(
                    {'error': f'写入源文件失败: {exc}'},
                    status=status.HTTP_500_INTERNAL_SERVER_ERROR,
                )

        task.data = task_data
        task.save(update_fields=['data'])

        TaskOperationLog.objects.create(
            task=task,
            project=project,
            user=request.user,
            action='text_content_saved',
            extra_data={
                'render_type': render_type,
                'content_length': len(content),
                'storage_path': storage_path or '',
            },
        )

        return Response({'message': '保存成功', 'data': task_data})
