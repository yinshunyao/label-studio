"""
模型模板（ml_backend examples）注册表与目录扫描。
"""

from __future__ import annotations

import json
import logging
import shutil
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

from rest_framework.exceptions import ValidationError

from .example_template_install import (
    install_example_template,
    normalize_template_id,
    validate_example_layout,
    validate_template_id,
    extract_archive_to_temp,
    resolve_template_content_root,
)

logger = logging.getLogger(__name__)

REGISTRY_FILENAME = '_model_template_registry.json'
REQUIRED_FILES = ('model.py', '_wsgi.py')


def _registry_path(examples_root: Path) -> Path:
    return Path(examples_root) / REGISTRY_FILENAME


def _now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def load_registry(examples_root: Path) -> dict[str, dict]:
    path = _registry_path(examples_root)
    if not path.is_file():
        return {}
    try:
        with open(path, encoding='utf-8') as handle:
            data = json.load(handle)
    except Exception as exc:
        logger.warning('读取模型模板注册表失败: %s', exc)
        return {}
    if not isinstance(data, dict):
        return {}
    return {str(k): v for k, v in data.items() if isinstance(v, dict)}


def save_registry(examples_root: Path, registry: dict[str, dict]) -> None:
    path = _registry_path(examples_root)
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, 'w', encoding='utf-8') as handle:
        json.dump(registry, handle, ensure_ascii=False, indent=2)


def iter_example_template_dirs(examples_root: Path):
    root = Path(examples_root)
    if not root.is_dir():
        return
    for child in sorted(root.iterdir(), key=lambda p: p.name.lower()):
        if not child.is_dir() or child.name.startswith('_') or child.name.startswith('.'):
            continue
        if (child / 'model.py').is_file() and (child / '_wsgi.py').is_file():
            yield child


def _dir_stats(template_dir: Path) -> dict:
    file_count = 0
    total_bytes = 0
    for path in template_dir.rglob('*'):
        if path.is_file() and path.name not in {REGISTRY_FILENAME}:
            file_count += 1
            try:
                total_bytes += path.stat().st_size
            except OSError:
                pass
    return {'file_count': file_count, 'total_bytes': total_bytes}


def _resolve_display_name(template_id: str, entry: Optional[dict]) -> str:
    if entry and (entry.get('display_name') or '').strip():
        return str(entry['display_name']).strip()
    return template_id


def build_template_item(
    template_id: str,
    template_dir: Path,
    registry_entry: Optional[dict],
    discover_item: Optional[dict] = None,
) -> dict:
    entry = registry_entry or {}
    source = (entry.get('source') or 'builtin').strip().lower()
    if source not in {'upload', 'builtin'}:
        source = 'upload' if entry else 'builtin'
    stats = _dir_stats(template_dir)
    inference_tasks = []
    if discover_item and isinstance(discover_item.get('inference_tasks'), list):
        inference_tasks = discover_item['inference_tasks']
    return {
        'template_id': template_id,
        'display_name': _resolve_display_name(template_id, entry),
        'description': (entry.get('description') or '').strip(),
        'source': source,
        'source_label': '上传' if source == 'upload' else '内置',
        'path': str(template_dir),
        'file_count': stats['file_count'],
        'total_bytes': stats['total_bytes'],
        'created_at': entry.get('created_at') or '',
        'updated_at': entry.get('updated_at') or '',
        'created_by_id': entry.get('created_by_id'),
        'inference_tasks': inference_tasks,
        'supports_docker': bool((discover_item or {}).get('supports_docker')),
        'deletable': source == 'upload',
        'editable': True,
    }


def list_templates(examples_root: Path, discover_fn) -> list[dict]:
    registry = load_registry(examples_root)
    discover_map = {item['id']: item for item in discover_fn() if item.get('id')}
    items = []
    for template_dir in iter_example_template_dirs(examples_root):
        template_id = template_dir.name
        items.append(
            build_template_item(
                template_id,
                template_dir,
                registry.get(template_id),
                discover_map.get(template_id),
            )
        )
    return items


def get_template(examples_root: Path, template_id: str, discover_fn) -> dict:
    template_id = validate_template_id(template_id)
    template_dir = Path(examples_root) / template_id
    if not template_dir.is_dir():
        raise ValidationError({'template_id': f'模板「{template_id}」不存在'})
    if not (template_dir / 'model.py').is_file() or not (template_dir / '_wsgi.py').is_file():
        raise ValidationError({'template_id': '模板目录不完整，缺少 model.py 或 _wsgi.py'})
    registry = load_registry(examples_root)
    discover_item = next((item for item in discover_fn() if item.get('id') == template_id), None)
    payload = build_template_item(template_id, template_dir, registry.get(template_id), discover_item)
    payload['discover'] = discover_item
    return payload


def register_uploaded_template(
    examples_root: Path,
    template_id: str,
    *,
    display_name: str = '',
    description: str = '',
    user_id: Optional[int] = None,
) -> dict:
    template_id = normalize_template_id(template_id)
    registry = load_registry(examples_root)
    now = _now_iso()
    prev = registry.get(template_id) or {}
    registry[template_id] = {
        'display_name': (display_name or '').strip() or _resolve_display_name(template_id, prev),
        'description': (description or '').strip() or (prev.get('description') or ''),
        'source': 'upload',
        'created_at': prev.get('created_at') or now,
        'updated_at': now,
        'created_by_id': user_id if user_id is not None else prev.get('created_by_id'),
    }
    save_registry(examples_root, registry)
    return registry[template_id]


def update_template_metadata(
    examples_root: Path,
    template_id: str,
    *,
    display_name: Optional[str] = None,
    description: Optional[str] = None,
) -> dict:
    template_id = validate_template_id(template_id)
    template_dir = Path(examples_root) / template_id
    if not template_dir.is_dir():
        raise ValidationError({'template_id': f'模板「{template_id}」不存在'})

    registry = load_registry(examples_root)
    entry = dict(registry.get(template_id) or {})
    if not entry:
        entry = {
            'source': 'builtin',
            'created_at': _now_iso(),
        }
    if display_name is not None:
        entry['display_name'] = display_name.strip()
    if description is not None:
        entry['description'] = description.strip()
    entry['updated_at'] = _now_iso()
    registry[template_id] = entry
    save_registry(examples_root, registry)
    return entry


def replace_example_template(examples_root: Path, template_id: str, archive_path: Path) -> Path:
    template_id = validate_template_id(template_id)
    target_dir = Path(examples_root) / template_id
    if not target_dir.is_dir():
        raise ValidationError({'template_id': f'模板「{template_id}」不存在，无法更新文件'})

    temp_extract = extract_archive_to_temp(archive_path)
    try:
        content_root = resolve_template_content_root(temp_extract)
        validate_example_layout(content_root)
        shutil.rmtree(target_dir)
        shutil.move(str(content_root), str(target_dir))
    except Exception:
        if not target_dir.exists():
            shutil.rmtree(target_dir, ignore_errors=True)
        raise
    finally:
        shutil.rmtree(temp_extract, ignore_errors=True)
    return target_dir


def create_template_from_archive(
    examples_root: Path,
    template_id: str,
    archive_path: Path,
    *,
    display_name: str = '',
    description: str = '',
    user_id: Optional[int] = None,
) -> Path:
    target_dir = install_example_template(examples_root, template_id, archive_path)
    register_uploaded_template(
        examples_root,
        normalize_template_id(template_id),
        display_name=display_name,
        description=description,
        user_id=user_id,
    )
    return target_dir


def delete_template(examples_root: Path, template_id: str) -> None:
    template_id = validate_template_id(template_id)
    registry = load_registry(examples_root)
    entry = registry.get(template_id) or {}
    source = (entry.get('source') or 'builtin').strip().lower()
    if source != 'upload':
        raise ValidationError({'template_id': '内置模板不可删除'})

    from .models import ModelService

    if ModelService.objects.filter(model_type=template_id).exists():
        raise ValidationError({'template_id': '仍有模型服务引用此模板类型，请先删除相关模型服务'})

    template_dir = Path(examples_root) / template_id
    if template_dir.is_dir():
        shutil.rmtree(template_dir)
    registry.pop(template_id, None)
    save_registry(examples_root, registry)
