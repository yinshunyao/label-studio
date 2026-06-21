"""Helpers for text_info markdown assets (image URL rewriting)."""
from __future__ import annotations

import re
from pathlib import PurePosixPath
from typing import Optional
from urllib.parse import parse_qs, quote, unquote, urlparse

from django.urls import reverse

from data_sources.local_storage_access import format_local_storage_path

MARKDOWN_IMAGE_REF_PATTERN = re.compile(r'!\[([^\]]*)\]\(\<?([^>\)]+)\>?\)')
_FILES_PREVIEW_MARKER = '/api/data-sources/files/preview'
_LOCAL_PREVIEW_MARKER = '/api/data-sources/local-storage/preview'


def _strip_wrappers(value: str) -> str:
    return str(value or '').strip().strip('<>').strip()


def is_preview_url(value: str) -> bool:
    raw = _strip_wrappers(value)
    return _FILES_PREVIEW_MARKER in raw or _LOCAL_PREVIEW_MARKER in raw


def normalize_to_local_storage_uri(value: str) -> Optional[str]:
    """Normalize preview/http/relative refs to local-storage://data-sources/..."""
    raw = _strip_wrappers(value)
    if not raw:
        return None

    if raw.startswith('local-storage://'):
        inner = raw[len('local-storage://'):]
        if inner.startswith(('http://', 'https://', 'http:/', 'https:/')):
            return normalize_to_local_storage_uri(inner)
        return raw

    if raw.startswith(('http://', 'https://', 'http:/', 'https:/')):
        normalized_http = raw.replace('http:/', 'http://').replace('https:/', 'https://')
        if not normalized_http.startswith(('http://', 'https://')):
            normalized_http = f'http://{normalized_http.lstrip("/")}'
        parsed = urlparse(normalized_http)
        path_param = parse_qs(parsed.query).get('path', [None])[0]
        if path_param:
            return normalize_to_local_storage_uri(unquote(path_param))
        return None

    if raw.startswith('/api/'):
        return normalize_to_local_storage_uri(f'http://local{raw}')

    if raw.startswith('data-sources/'):
        return format_local_storage_path(raw)

    return None


def markdown_base_dir(file_ref: str) -> str:
    local_uri = normalize_to_local_storage_uri(file_ref)
    if not local_uri:
        return ''
    rel = local_uri.replace('local-storage://', '', 1)
    parent = PurePosixPath(rel.replace('\\', '/')).parent
    return '' if str(parent) in {'.', ''} else str(parent)


def resolve_markdown_asset_storage_path(file_ref: str, asset_path: str) -> Optional[str]:
    raw = _strip_wrappers(asset_path)
    if not raw:
        return None

    normalized = normalize_to_local_storage_uri(raw)
    if normalized:
        return normalized

    if raw.startswith('/api/') or raw.startswith(('http://', 'https://')):
        return None

    base_dir = markdown_base_dir(file_ref)
    if raw.startswith('/'):
        raw = raw.lstrip('/')
    joined = str((PurePosixPath(base_dir) / raw).as_posix()) if base_dir else raw
    joined = joined.replace('\\', '/').lstrip('/')
    if joined.startswith('data-sources/'):
        return format_local_storage_path(joined)
    return None


def build_data_source_preview_url(data_source, storage_path: str) -> str:
    """Build root-relative files/preview URL for a local-storage path."""
    normalized = normalize_to_local_storage_uri(storage_path)
    if not normalized:
        return ''

    storage_type = str(getattr(data_source, 'storage_type', '') or 'local').strip().lower()
    if storage_type not in {'local', 'client', 'minio', 'sftp', 'ftp'}:
        storage_type = 'client'
    data_source_id = getattr(data_source, 'id', None)
    encoded_path = quote(normalized, safe='')
    return (
        reverse('data_sources:data-source-file-preview')
        + f'?path={encoded_path}&storage_type={storage_type}&data_source_id={data_source_id}'
    )


def rewrite_markdown_asset_urls(content: str, file_relative_path: str, data_source) -> str:
    """Rewrite markdown image refs to /api/data-sources/files/preview URLs."""
    if not content or not isinstance(content, str):
        return content or ''

    def _replace(match: re.Match) -> str:
        alt = match.group(1)
        asset = match.group(2)
        raw = _strip_wrappers(asset)

        if is_preview_url(raw):
            if _FILES_PREVIEW_MARKER in raw and 'local-storage%3A%2F%2Fhttp' not in raw:
                return match.group(0)
            storage_path = normalize_to_local_storage_uri(raw)
            if not storage_path:
                return match.group(0)
            preview_url = build_data_source_preview_url(data_source, storage_path)
            return f'![{alt}]({preview_url})' if preview_url else match.group(0)

        storage_path = resolve_markdown_asset_storage_path(file_relative_path, asset)
        if not storage_path:
            return match.group(0)

        preview_url = build_data_source_preview_url(data_source, storage_path)
        if not preview_url:
            return match.group(0)
        return f'![{alt}]({preview_url})'

    return MARKDOWN_IMAGE_REF_PATTERN.sub(_replace, content)


def _resolve_data_source_for_project(project, task_data: dict):
    from data_sources.models import DataSource

    config = project.task_config or getattr(project, 'task_config_draft', None) or {}
    related_id = config.get('data_source_id') or config.get('dataset_id')
    if related_id:
        try:
            from datasets.models import Dataset

            dataset = Dataset.objects.filter(id=related_id).select_related('data_source').first()
            if dataset and dataset.data_source:
                return dataset.data_source
        except Exception:
            pass
        data_source = DataSource.objects.filter(id=related_id).first()
        if data_source:
            return data_source

    for key in ('text_info_data_source_id',):
        ds_id = task_data.get(key)
        if ds_id:
            data_source = DataSource.objects.filter(id=ds_id).first()
            if data_source:
                return data_source

    data_file = str(task_data.get('data_file') or '')
    match = re.search(r'data-sources/(\d+)/', data_file)
    if match:
        return DataSource.objects.filter(id=int(match.group(1))).first()
    return None


def rewrite_text_info_task_data_markdown(task_data: dict, project) -> dict:
    """Rewrite embedded markdown image refs before top-level URI resolution."""
    if not isinstance(task_data, dict):
        return task_data
    if str(task_data.get('text_render_type') or '').strip().lower() != 'markdown':
        return task_data

    data_source = _resolve_data_source_for_project(project, task_data)
    if not data_source:
        return task_data

    base_path = task_data.get('data_file') or ''
    for field in ('text', 'markdown_text', 'data_file_content'):
        value = task_data.get(field)
        if isinstance(value, str) and value:
            task_data[field] = rewrite_markdown_asset_urls(value, base_path, data_source)

    task_data.setdefault('text_info_data_source_id', getattr(data_source, 'id', None))
    task_data.setdefault('text_info_storage_type', getattr(data_source, 'storage_type', None))
    return task_data
