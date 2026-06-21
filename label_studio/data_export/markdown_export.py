"""Export Markdown tasks as .md files with attachments in a zip archive."""
from __future__ import annotations

import logging
import os
import re
import shutil
from typing import Dict, Iterable, List, Optional

from projects.text_info_markdown import (
    MARKDOWN_IMAGE_REF_PATTERN,
    normalize_to_local_storage_uri,
    resolve_markdown_asset_storage_path,
)
from tasks.serializers import _is_pre_annotation_user

logger = logging.getLogger(__name__)

MD_EXPORT_FORMAT_NAME = 'MD'
MD_PRE_ANNOTATE_DIRNAME = '预标注结果'
MD_ANNOTATOR_DIRNAME = '标注结果'

_MD_EXPORT_FORMAT_ENTRY = {
    'name': MD_EXPORT_FORMAT_NAME,
    'title': 'Markdown',
    'description': 'Export each sample as a Markdown file with referenced images and attachments in a zip archive.',
    'tags': ['text tagging'],
}


def _label_config_has_markdown_editor(label_config: str) -> bool:
    return bool(re.search(r'\bmarkdownEditor\s*=\s*["\']?true["\']?', str(label_config or ''), re.IGNORECASE))


def _resolve_project_data_source(project):
    config = getattr(project, 'task_config', None) or getattr(project, 'task_config_draft', None) or {}
    related_id = config.get('data_source_id') or config.get('dataset_id')
    if not related_id:
        return None
    try:
        from data_sources.models import DataSource

        data_source = DataSource.objects.filter(id=related_id).first()
        if data_source:
            return data_source
    except Exception:
        pass
    try:
        from datasets.models import Dataset

        dataset = Dataset.objects.filter(id=related_id).select_related('data_source').first()
        if dataset and dataset.data_source:
            return dataset.data_source
    except Exception:
        pass
    return None


def project_supports_md_export(project) -> bool:
    if _label_config_has_markdown_editor(getattr(project, 'label_config', '') or ''):
        return True
    data_source = _resolve_project_data_source(project)
    if data_source and str(getattr(data_source, 'data_structure', '') or '').strip().lower() == 'text_info':
        return True
    return False


def get_md_export_format_entry() -> dict:
    return dict(_MD_EXPORT_FORMAT_ENTRY)


def _task_data_dict(task: dict) -> dict:
    if not isinstance(task, dict):
        return {}
    data = task.get('data')
    if isinstance(data, dict):
        return data
    input_data = task.get('input')
    if isinstance(input_data, dict):
        return input_data
    return {}


def _read_text_file(path_value: str) -> str:
    from data_export.models import DataExport

    local_path = DataExport._resolve_local_file_path_for_size(path_value)
    if not local_path or not os.path.isfile(local_path):
        return ''
    try:
        with open(local_path, encoding='utf-8') as handle:
            return handle.read()
    except Exception:
        logger.debug('Failed to read markdown file for export: %s', path_value, exc_info=True)
        return ''


def _markdown_from_task_data(task: dict) -> str:
    data = _task_data_dict(task)
    for key in ('markdown_text', 'text', 'data_file_content'):
        value = data.get(key)
        if isinstance(value, str) and value.strip():
            return value

    for key in ('markdown_data_file', 'data_file'):
        path_value = data.get(key)
        if isinstance(path_value, str) and path_value.strip():
            content = _read_text_file(path_value)
            if content.strip():
                return content
    return ''


def resolve_pre_annotation_markdown(task: dict, label_config: str) -> str:
    """Initial PDF→MD / pre-annotation body (not annotator revisions)."""
    from projects.tasks_center_api import extract_markdown_from_annotation_result

    for ann in task.get('annotations') or []:
        if not isinstance(ann, dict) or ann.get('was_cancelled'):
            continue
        if not _is_pre_annotation_annotation(ann):
            continue
        markdown = extract_markdown_from_annotation_result(ann.get('result'), label_config)
        if markdown:
            return markdown

    return _markdown_from_task_data(task)


def resolve_annotator_markdown(annotation: dict, label_config: str) -> str:
    from projects.tasks_center_api import extract_markdown_from_annotation_result

    if not isinstance(annotation, dict) or annotation.get('was_cancelled'):
        return ''
    if _is_pre_annotation_annotation(annotation):
        return ''
    return extract_markdown_from_annotation_result(annotation.get('result'), label_config)


def _resolve_storage_path(value: str) -> Optional[str]:
    from data_export.models import DataExport

    if not isinstance(value, str) or not value.strip():
        return None
    local_path = DataExport._resolve_local_file_path_for_size(value.strip())
    if local_path and os.path.isfile(local_path):
        return local_path
    normalized = normalize_to_local_storage_uri(value.strip())
    if normalized:
        local_path = DataExport._resolve_local_file_path_for_size(normalized)
        if local_path and os.path.isfile(local_path):
            return local_path
    return None


def _unique_target_name(base_name: str, used_names: set) -> str:
    if base_name not in used_names:
        used_names.add(base_name)
        return base_name
    stem, ext = os.path.splitext(base_name)
    if not ext:
        ext = '.bin'
    index = 2
    while True:
        candidate = f'{stem}_{index}{ext}'
        if candidate not in used_names:
            used_names.add(candidate)
            return candidate
        index += 1


def _collect_attachment_refs(task: dict, markdown: str) -> List[tuple]:
    """Return list of (original_ref, local_path) for attachments to export."""
    data = _task_data_dict(task)
    refs: List[str] = []

    attachments = data.get('markdown_attachments') or []
    if isinstance(attachments, list):
        refs.extend(str(item).strip() for item in attachments if isinstance(item, str) and item.strip())

    file_ref = ''
    for key in ('markdown_data_file', 'data_file'):
        value = data.get(key)
        if isinstance(value, str) and value.strip():
            file_ref = value.strip()
            break

    if markdown:
        for match in MARKDOWN_IMAGE_REF_PATTERN.finditer(markdown):
            asset = match.group(2)
            if asset:
                refs.append(str(asset).strip())

    resolved: List[tuple] = []
    seen_paths = set()
    for ref in refs:
        if not ref:
            continue

        local_path = _resolve_storage_path(ref)
        if not local_path and file_ref:
            storage_uri = resolve_markdown_asset_storage_path(file_ref, ref)
            if storage_uri:
                local_path = _resolve_storage_path(storage_uri)
        if not local_path or local_path in seen_paths:
            continue
        seen_paths.add(local_path)
        resolved.append((ref, local_path))
    return resolved


def _rewrite_markdown_links(markdown: str, url_map: Dict[str, str]) -> str:
    if not markdown or not url_map:
        return markdown or ''

    def _replace(match: re.Match) -> str:
        alt = match.group(1)
        asset = str(match.group(2) or '').strip()
        replacement = url_map.get(asset)
        if not replacement:
            for key, rel_path in url_map.items():
                if asset.endswith(key) or key.endswith(asset):
                    replacement = rel_path
                    break
        if replacement:
            return f'![{alt}]({replacement})'
        return match.group(0)

    return MARKDOWN_IMAGE_REF_PATTERN.sub(_replace, markdown)


def _markdown_filename(task: dict) -> str:
    data = _task_data_dict(task)
    for key in ('markdown_data_file', 'data_file'):
        value = data.get(key)
        if isinstance(value, str) and value.strip():
            base = os.path.basename(value.replace('\\', '/'))
            if base.lower().endswith('.md'):
                return base
            if base:
                return f'{os.path.splitext(base)[0]}.md'
    return 'content.md'


def _completed_by_user(annotation: dict):
    completed_by = annotation.get('completed_by')
    if isinstance(completed_by, dict):
        return completed_by
    if isinstance(completed_by, int):
        from users.models import User

        return User.objects.filter(id=completed_by).only('id', 'email', 'first_name', 'last_name', 'username').first()
    return None


def _is_pre_annotation_annotation(annotation: dict) -> bool:
    if not isinstance(annotation, dict):
        return False
    if annotation.get('fromPreAnnotation') is True:
        return True
    user = _completed_by_user(annotation)
    if user is None and isinstance(annotation.get('completed_by'), dict):
        raw = annotation['completed_by']
        email = (raw.get('email') or '').lower()
        first_name = (raw.get('first_name') or '').strip()
        username = (raw.get('username') or '').strip()
        return email.endswith('@system.local') and ('预标注员' in first_name or '预标注员' in username)
    return _is_pre_annotation_user(user)


def _annotator_dir_name(annotation: dict, used_names: set) -> str:
    user = _completed_by_user(annotation)
    if isinstance(user, dict):
        base = user.get('username') or user.get('first_name') or user.get('email') or f"user_{user.get('id')}"
    elif user is not None:
        base = user.username or user.first_name or user.email or f'user_{user.id}'
    else:
        base = f"annotator_{annotation.get('id', 'unknown')}"

    safe = re.sub(r'[^\w\u4e00-\u9fff\-_.]+', '_', str(base).strip())
    safe = re.sub(r'_+', '_', safe).strip('_') or f"annotator_{annotation.get('id', 'unknown')}"
    return _unique_target_name(safe, used_names)


def _write_markdown_sample(sample_dir: str, task: dict, markdown: str) -> bool:
    attachment_refs = _collect_attachment_refs(task, markdown)
    if not markdown.strip() and not attachment_refs:
        return False

    attachments_dir = os.path.join(sample_dir, 'attachments')
    os.makedirs(attachments_dir, exist_ok=True)

    url_map: Dict[str, str] = {}
    used_names: set = set()
    for original_ref, local_path in attachment_refs:
        base_name = os.path.basename(local_path) or 'attachment.bin'
        target_name = _unique_target_name(base_name, used_names)
        target_path = os.path.join(attachments_dir, target_name)
        try:
            shutil.copy2(local_path, target_path)
        except Exception:
            logger.debug('Failed to copy markdown attachment: %s', local_path, exc_info=True)
            continue
        rel_path = f'attachments/{target_name}'
        url_map[original_ref] = rel_path
        url_map[local_path] = rel_path
        url_map[os.path.basename(local_path)] = rel_path

    rewritten = _rewrite_markdown_links(markdown, url_map)
    md_path = os.path.join(sample_dir, _markdown_filename(task))
    with open(md_path, 'w', encoding='utf-8') as handle:
        handle.write(rewritten or '')
    return True


def export_markdown_samples(project, tasks: Iterable[dict], output_dir: str) -> int:
    """Write pre-annotation and annotator markdown under separate top-level folders."""
    label_config = getattr(project, 'label_config', '') or ''
    pre_root = os.path.join(output_dir, MD_PRE_ANNOTATE_DIRNAME)
    annotator_root = os.path.join(output_dir, MD_ANNOTATOR_DIRNAME)
    exported_tasks = 0

    for task in tasks:
        if not isinstance(task, dict):
            continue

        task_id = task.get('id', 'unknown')
        task_written = False

        pre_md = resolve_pre_annotation_markdown(task, label_config)
        pre_dir = os.path.join(pre_root, f'task_{task_id}')
        if _write_markdown_sample(pre_dir, task, pre_md):
            task_written = True

        used_annotator_names: set = set()
        for annotation in task.get('annotations') or []:
            if not isinstance(annotation, dict):
                continue
            ann_md = resolve_annotator_markdown(annotation, label_config)
            ann_name = _annotator_dir_name(annotation, used_annotator_names)
            ann_dir = os.path.join(annotator_root, f'task_{task_id}', ann_name)
            if _write_markdown_sample(ann_dir, task, ann_md):
                task_written = True

        if task_written:
            exported_tasks += 1
        else:
            logger.debug('Skip markdown export for task %s: no pre-annotation or annotator content', task_id)

    return exported_tasks


def pack_markdown_export_zip(project, tasks: Iterable[dict], output_dir: str) -> str:
    """Export markdown samples and return path to generated zip file (sibling of output_dir)."""
    count = export_markdown_samples(project, tasks, output_dir)
    if count == 0:
        raise ValueError('没有可导出的 Markdown 内容或附件，请确认任务中存在预标注或标注员 Markdown')

    shutil.make_archive(output_dir, 'zip', output_dir)
    return os.path.abspath(f'{output_dir}.zip')
