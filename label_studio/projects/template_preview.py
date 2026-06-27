"""
系统标注模板预览图：与 config.yml 同目录备份，并同步到 static 根目录供前端展示。
"""

from __future__ import annotations

import logging
import pathlib
import shutil
from datetime import datetime

import yaml
from core.utils.io import get_annotation_templates_dir, iter_annotation_template_configs, read_yaml
from django.conf import settings

logger = logging.getLogger(__name__)

ALLOWED_PREVIEW_EXTENSIONS = {'.png', '.jpg', '.jpeg', '.webp', '.gif'}
PREVIEW_BASENAME = 'preview'


def get_core_static_root() -> pathlib.Path:
    """
    静态资源主目录（与 Django STATICFILES_DIRS[0] / STATIC_DIR 对齐）。

    客户环境常将 BASE_DIR 设为 label_studio/core，若仍用 BASE_DIR/core/static
    会得到错误的 core/core/static；优先使用 settings.STATIC_DIR。
    """
    static_dir = getattr(settings, 'STATIC_DIR', None)
    if static_dir:
        return pathlib.Path(static_dir)
    legacy = pathlib.Path(settings.BASE_DIR) / 'core' / 'static'
    if legacy.is_dir():
        return legacy
    return pathlib.Path(settings.BASE_DIR) / 'static'


GENERIC_PREVIEW_STATIC_RELPATHS = frozenset(
    {
        'samples/sample.jpg',
        'samples/sample.png',
        'samples/sample.jpeg',
        'samples/sample.webp',
    }
)

_PREVIEW_IMAGE_CONTENT_TYPES = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
}


def _is_generic_preview_image(image_url: str) -> bool:
    rel = image_url_to_static_relpath(image_url)
    if not rel:
        return True
    return rel in GENERIC_PREVIEW_STATIC_RELPATHS


def template_cover_static_relpath(template_dir: pathlib.Path, ext: str) -> str:
    """模板专属预览图 static 相对路径（不与其他模板共享）。"""
    return _default_static_preview_path(template_dir, ext).relative_to(get_core_static_root()).as_posix()


def build_template_preview_image_api_path(template_id: str, version: int | None = None) -> str:
    from urllib.parse import quote

    query = f'template_id={quote(str(template_id).strip())}'
    if version is not None:
        query = f'{query}&v={int(version)}'
    return f'/api/tasks-center/system-templates/preview-image/?{query}'


def build_template_preview_image_api_url(template_id: str, version: int | None = None) -> str:
    path = build_template_preview_image_api_path(template_id, version=version)
    hostname = (getattr(settings, 'HOSTNAME', None) or '').rstrip('/')
    return f'{hostname}{path}' if hostname else path


def get_template_preview_image_for_serve(template_id: str) -> tuple[pathlib.Path, str]:
    """返回模板当前预览图文件路径与 Content-Type，供管理页 API 直接输出。"""
    from projects.template_prompts import find_system_template_yaml

    config_file, template_config = find_system_template_yaml(template_id)
    if config_file is None or template_config is None:
        raise ValueError(f'未找到系统模板: {template_id}')

    template_dir = pathlib.Path(config_file).parent
    preview = resolve_template_preview_file(template_config, template_dir)
    if not preview or not preview.is_file():
        raise ValueError(f'模板 {template_id} 暂无预览图')

    content_type = _PREVIEW_IMAGE_CONTENT_TYPES.get(preview.suffix.lower(), 'application/octet-stream')
    return preview.resolve(), content_type


def management_preview_image_url(template_id: str, template_config: dict, template_dir: pathlib.Path) -> str:
    """标注模板管理页使用的预览 URL（优先读本地 preview.*，绕过 static/nginx 缓存）。"""
    preview = resolve_template_preview_file(template_config, template_dir)
    version = int(preview.stat().st_mtime * 1000) if preview and preview.is_file() else None
    return build_template_preview_image_api_url(template_id, version=version)


def get_static_write_roots() -> list[pathlib.Path]:
    """写入预览图时同步更新的 static 根目录（含 STATIC_ROOT / static_build）。"""
    roots: list[pathlib.Path] = []
    seen: set[str] = set()

    def _add(path: pathlib.Path) -> None:
        key = path.resolve().as_posix()
        if key in seen:
            return
        seen.add(key)
        roots.append(path)

    _add(get_core_static_root())
    static_dir = getattr(settings, 'STATIC_DIR', None)
    if static_dir:
        _add(pathlib.Path(static_dir))
    static_root = getattr(settings, 'STATIC_ROOT', None)
    if static_root:
        _add(pathlib.Path(static_root))
    return roots


def get_static_search_roots() -> list[pathlib.Path]:
    """解析预览图时依次查找的静态资源根目录。"""
    roots: list[pathlib.Path] = []
    seen: set[str] = set()

    def _add(path: pathlib.Path) -> None:
        if not path.is_dir():
            return
        key = path.resolve().as_posix()
        if key in seen:
            return
        seen.add(key)
        roots.append(path)

    _add(get_core_static_root())
    static_dir = getattr(settings, 'STATIC_DIR', None)
    if static_dir:
        _add(pathlib.Path(static_dir))
    static_root = getattr(settings, 'STATIC_ROOT', None)
    if static_root:
        _add(pathlib.Path(static_root))
    return roots


def normalize_image_url(image_url: str) -> str:
    url = str(image_url or '').strip()
    hostname = (getattr(settings, 'HOSTNAME', None) or '').rstrip('/')
    if hostname and url.startswith(hostname):
        url = url[len(hostname):]
    if url.startswith(('http://', 'https://')):
        static_idx = url.find('/static/')
        if static_idx >= 0:
            url = url[static_idx:]
    return url


def image_url_to_static_relpath(image_url: str) -> str | None:
    url = normalize_image_url(image_url)
    if not url:
        return None
    if url.startswith('/static/'):
        return url[len('/static/') :].lstrip('/')
    if url.startswith('static/'):
        return url[len('static/') :].lstrip('/')
    return None


def image_url_to_static_path(image_url: str) -> pathlib.Path | None:
    rel = image_url_to_static_relpath(image_url)
    if not rel:
        return None
    return get_core_static_root() / pathlib.Path(*rel.split('/'))


def resolve_static_file(image_url: str) -> pathlib.Path | None:
    """在多个 static 根目录中查找 yaml image 对应的现有文件。"""
    rel = image_url_to_static_relpath(image_url)
    if not rel:
        return None
    rel_path = pathlib.Path(*rel.split('/'))
    for root in get_static_search_roots():
        candidate = root / rel_path
        if candidate.is_file():
            return candidate.resolve()

    basename = rel_path.name
    if not basename:
        return None
    for root in get_static_search_roots():
        templates_dir = root / 'templates'
        if not templates_dir.is_dir():
            continue
        for match in templates_dir.rglob(basename):
            if match.is_file():
                return match.resolve()
    return None


def static_path_to_image_url(static_path: pathlib.Path) -> str:
    rel = static_path.relative_to(get_core_static_root()).as_posix()
    return f'/static/{rel}'


def static_relpath_from_image(image_url: str, template_dir: pathlib.Path, ext: str) -> str:
    rel = image_url_to_static_relpath(image_url)
    if rel:
        return rel
    return _default_static_preview_path(template_dir, ext).relative_to(get_core_static_root()).as_posix()


def iter_static_asset_paths(static_relpath: str) -> list[pathlib.Path]:
    rel = str(static_relpath or '').strip().lstrip('/')
    if not rel:
        return []
    rel_path = pathlib.Path(*rel.split('/'))
    paths: list[pathlib.Path] = []
    seen: set[str] = set()
    for root in get_static_write_roots():
        candidate = (root / rel_path).resolve()
        key = candidate.as_posix()
        if key in seen:
            continue
        seen.add(key)
        paths.append(candidate)
    return paths


def backup_static_asset(static_relpath: str, tag: str = 'backup') -> list[pathlib.Path]:
    backups: list[pathlib.Path] = []
    for target in iter_static_asset_paths(static_relpath):
        if target.is_file():
            backup = backup_file(target, tag)
            if backup:
                backups.append(backup)
    return backups


def copy_static_asset(source: pathlib.Path, static_relpath: str) -> pathlib.Path:
    """将预览资源写入全部 static 根目录，返回 core/static 下的主路径。"""
    rel = str(static_relpath or '').strip().lstrip('/')
    rel_path = pathlib.Path(*rel.split('/'))
    primary = get_core_static_root() / rel_path
    for root in get_static_write_roots():
        target = root / rel_path
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, target)
    return primary.resolve()


def find_local_preview_file(template_dir: pathlib.Path) -> pathlib.Path | None:
    if not template_dir.is_dir():
        return None
    for ext in ALLOWED_PREVIEW_EXTENSIONS:
        candidate = template_dir / f'{PREVIEW_BASENAME}{ext}'
        if candidate.is_file():
            return candidate
    return None


def resolve_template_preview_file(template_config: dict, template_dir: pathlib.Path) -> pathlib.Path | None:
    """解析界面预览图：优先模板目录 preview.*，其次 yaml image 指向的 static 文件。"""
    local_preview = find_local_preview_file(template_dir)
    if local_preview:
        return local_preview
    static_file = resolve_static_file(str(template_config.get('image') or ''))
    if static_file:
        return static_file
    return None


def backup_file(file_path: pathlib.Path, tag: str = 'backup') -> pathlib.Path | None:
    if not file_path.is_file():
        return None
    ts = datetime.now().strftime('%Y%m%d%H%M%S')
    backup_path = file_path.with_name(f'{file_path.stem}.{tag}.{ts}{file_path.suffix}')
    shutil.copy2(file_path, backup_path)
    return backup_path


def _remove_other_local_previews(template_dir: pathlib.Path, keep: pathlib.Path) -> None:
    for other in template_dir.glob(f'{PREVIEW_BASENAME}.*'):
        if other == keep or not other.is_file():
            continue
        backup_file(other, 'backup')
        other.unlink(missing_ok=True)


def _default_static_preview_path(template_dir: pathlib.Path, ext: str) -> pathlib.Path:
    group_slug = template_dir.parent.name
    slug = template_dir.name
    return get_core_static_root() / 'templates' / 'covers' / group_slug / f'{slug}{ext}'


def _preview_local_arcname(templates_root: pathlib.Path, template_dir: pathlib.Path, preview: pathlib.Path) -> str:
    rel_dir = template_dir.relative_to(templates_root)
    ext = preview.suffix.lower()
    if ext not in ALLOWED_PREVIEW_EXTENSIONS:
        ext = '.png'
    return str(pathlib.Path('annotation_templates') / rel_dir / f'{PREVIEW_BASENAME}{ext}')


def _preview_static_arcname(template_config: dict, template_dir: pathlib.Path, preview: pathlib.Path) -> str:
    rel = image_url_to_static_relpath(str(template_config.get('image') or ''))
    if rel:
        return str(pathlib.Path('static') / pathlib.Path(*rel.split('/')))
    group_slug = template_dir.parent.name
    slug = template_dir.name
    ext = preview.suffix.lower() if preview.suffix.lower() in ALLOWED_PREVIEW_EXTENSIONS else '.png'
    return str(pathlib.Path('static') / 'templates' / 'covers' / group_slug / f'{slug}{ext}')


def collect_template_archive_preview_entries(templates_root: pathlib.Path) -> list[tuple[str, pathlib.Path]]:
    """
    收集导出 zip 需额外写入的预览资源（arcname 使用 posix 路径）。

    每个模板尽量包含：
    - annotation_templates/<group>/<slug>/preview.{ext}
    - static/<yaml image 相对路径>
    """
    entries: list[tuple[str, pathlib.Path]] = []
    seen_arcnames: set[str] = set()

    for config_file in sorted(iter_annotation_template_configs(templates_root)):
        template_config = read_yaml(config_file) or {}
        template_dir = config_file.parent
        preview = resolve_template_preview_file(template_config, template_dir)
        if not preview or not preview.is_file():
            continue

        for arcname in (
            _preview_static_arcname(template_config, template_dir, preview),
            _preview_local_arcname(templates_root, template_dir, preview),
        ):
            if arcname in seen_arcnames:
                continue
            entries.append((arcname, preview))
            seen_arcnames.add(arcname)

    return entries


def replace_template_preview(template_id: str, uploaded_file) -> dict:
    from projects.template_prompts import find_system_template_yaml

    original_name = getattr(uploaded_file, 'name', '') or 'preview.png'
    ext = pathlib.Path(original_name).suffix.lower()
    if ext not in ALLOWED_PREVIEW_EXTENSIONS:
        raise ValueError(f'不支持的图片格式: {ext or "未知"}，允许 {", ".join(sorted(ALLOWED_PREVIEW_EXTENSIONS))}')

    config_file, template_config = find_system_template_yaml(template_id)
    if config_file is None or template_config is None:
        raise ValueError(f'未找到系统模板: {template_id}')

    template_dir = pathlib.Path(config_file).parent
    template_dir.mkdir(parents=True, exist_ok=True)

    old_local = find_local_preview_file(template_dir)
    if old_local:
        backup_file(old_local, 'backup')

    local_preview = template_dir / f'{PREVIEW_BASENAME}{ext}'
    _remove_other_local_previews(template_dir, local_preview)

    with open(local_preview, 'wb') as dst:
        for chunk in uploaded_file.chunks():
            dst.write(chunk)

    # 始终写入模板专属路径，不覆盖 samples/sample.jpg 等可能被多模板引用的共享静态文件
    static_relpath = template_cover_static_relpath(template_dir, ext)
    image_url = f'/static/{static_relpath}'
    template_config['image'] = image_url

    if any(path.is_file() for path in iter_static_asset_paths(static_relpath)):
        backup_static_asset(static_relpath)
    copy_static_asset(local_preview, static_relpath)

    with open(config_file, 'w', encoding='utf-8') as file_obj:
        yaml.safe_dump(template_config, file_obj, allow_unicode=True, sort_keys=False)

    from projects.template_prompts import invalidate_template_index_cache

    invalidate_template_index_cache()

    preview_version = int(local_preview.stat().st_mtime * 1000)
    preview_image_url = build_template_preview_image_api_url(template_id, version=preview_version)
    if settings.HOSTNAME and image_url.startswith('/static'):
        image_url_with_host = settings.HOSTNAME + image_url
    else:
        image_url_with_host = image_url

    return {
        'message': '预览图已替换',
        'image': image_url_with_host,
        'preview_image_url': preview_image_url,
        'local_preview': local_preview.name,
        'static_path': static_relpath,
        'static_paths_written': [path.as_posix() for path in iter_static_asset_paths(static_relpath)],
    }


def sync_template_previews_to_static(templates_root: pathlib.Path | None = None) -> int:
    """将各模板目录下的 preview.* 同步到 yaml.image 指向的全部 static 根目录。"""
    root = templates_root or pathlib.Path(get_annotation_templates_dir()).resolve()
    synced = 0
    for config_file in iter_annotation_template_configs(root):
        template_config = read_yaml(config_file) or {}
        template_dir = config_file.parent
        local_preview = find_local_preview_file(template_dir)
        if not local_preview:
            continue
        ext = local_preview.suffix.lower()
        if ext not in ALLOWED_PREVIEW_EXTENSIONS:
            ext = '.png'
        static_relpath = static_relpath_from_image(str(template_config.get('image') or ''), template_dir, ext)
        if not image_url_to_static_relpath(str(template_config.get('image') or '')):
            template_config['image'] = static_path_to_image_url(get_core_static_root() / pathlib.Path(*static_relpath.split('/')))
            with open(config_file, 'w', encoding='utf-8') as file_obj:
                yaml.safe_dump(template_config, file_obj, allow_unicode=True, sort_keys=False)
        copy_static_asset(local_preview, static_relpath)
        synced += 1
    return synced


def sync_static_previews_to_local(templates_root: pathlib.Path | None = None) -> int:
    """导入后：模板目录无 preview.* 时，从 static/image 回写本地 preview.*。"""
    root = templates_root or pathlib.Path(get_annotation_templates_dir()).resolve()
    restored = 0
    for config_file in iter_annotation_template_configs(root):
        template_config = read_yaml(config_file) or {}
        template_dir = config_file.parent
        if find_local_preview_file(template_dir):
            continue
        source = resolve_template_preview_file(template_config, template_dir)
        if not source or not source.is_file():
            continue
        ext = source.suffix.lower()
        if ext not in ALLOWED_PREVIEW_EXTENSIONS:
            continue
        template_dir.mkdir(parents=True, exist_ok=True)
        local_preview = template_dir / f'{PREVIEW_BASENAME}{ext}'
        shutil.copy2(source, local_preview)
        restored += 1
    return restored


def apply_imported_static_files(source_static_root: pathlib.Path) -> int:
    if not source_static_root.is_dir():
        return 0
    copied = 0
    for file_path in source_static_root.rglob('*'):
        if not file_path.is_file():
            continue
        rel = file_path.relative_to(source_static_root).as_posix()
        copy_static_asset(file_path, rel)
        copied += 1
    return copied


def normalize_zip_member_parts(raw_name: str) -> tuple[str, ...] | None:
    """规范化 zip 内成员路径，去除 ./ 前缀与空段。"""
    raw = str(raw_name or '').strip().replace('\\', '/')
    if not raw:
        return None
    parts = tuple(part for part in pathlib.PurePosixPath(raw).parts if part not in ('', '.'))
    if not parts:
        return None
    if parts[0].startswith('/') or '..' in parts:
        raise ValueError(f'压缩包包含非法路径: {raw_name}')
    return parts


def resolve_zip_import_target(
    parts: tuple[str, ...],
    templates_root: pathlib.Path,
    static_root: pathlib.Path,
) -> tuple[pathlib.Path, tuple[str, ...], bool]:
    """解析 zip 成员应写入的临时目录（templates / static）。"""
    if parts[0] == 'annotation_templates':
        return templates_root, parts[1:], True
    if parts[0] == 'static':
        return static_root, parts[1:], False
    if len(parts) > 1 and parts[0] == 'core' and parts[1] == 'static':
        return static_root, parts[2:], False
    return templates_root, parts, False


def finalize_imported_template_previews(templates_root: pathlib.Path | None = None) -> int:
    """
    导入后修复预览图：规范化 yaml.image，并确保本地 preview.* 与全部 static 根目录资源一致。
    """
    root = templates_root or pathlib.Path(get_annotation_templates_dir()).resolve()
    repaired = 0
    for config_file in iter_annotation_template_configs(root):
        template_config = read_yaml(config_file) or {}
        template_dir = config_file.parent
        normalized_image = normalize_image_url(str(template_config.get('image') or ''))
        if normalized_image != str(template_config.get('image') or ''):
            if normalized_image:
                template_config['image'] = normalized_image
            else:
                template_config.pop('image', None)

        preview = resolve_template_preview_file(template_config, template_dir)
        if not preview or not preview.is_file():
            continue

        ext = preview.suffix.lower()
        if ext not in ALLOWED_PREVIEW_EXTENSIONS:
            ext = '.png'

        local_preview = find_local_preview_file(template_dir)
        if not local_preview:
            template_dir.mkdir(parents=True, exist_ok=True)
            local_preview = template_dir / f'{PREVIEW_BASENAME}{ext}'
            shutil.copy2(preview, local_preview)

        static_relpath = static_relpath_from_image(str(template_config.get('image') or ''), template_dir, ext)
        if not image_url_to_static_relpath(str(template_config.get('image') or '')):
            template_config['image'] = static_path_to_image_url(
                get_core_static_root() / pathlib.Path(*static_relpath.split('/'))
            )
        copy_static_asset(local_preview, static_relpath)

        with open(config_file, 'w', encoding='utf-8') as file_obj:
            yaml.safe_dump(template_config, file_obj, allow_unicode=True, sort_keys=False)
        repaired += 1
    return repaired


def collect_template_cleanup_paths(config_file: pathlib.Path, template_config: dict) -> list[pathlib.Path]:
    """收集删除模板时需移除的本地目录与 static 预览文件路径（去重、仅文件）。"""
    template_dir = config_file.parent.resolve()
    paths: list[pathlib.Path] = []
    seen: set[str] = set()

    def _add(path: pathlib.Path | None) -> None:
        if path is None:
            return
        resolved = path.resolve()
        key = resolved.as_posix()
        if key in seen:
            return
        seen.add(key)
        paths.append(resolved)

    _add(template_dir)
    for preview in template_dir.glob(f'{PREVIEW_BASENAME}.*'):
        if preview.is_file():
            _add(preview)
    for backup in template_dir.glob(f'{PREVIEW_BASENAME}.backup.*'):
        if backup.is_file():
            _add(backup)

    static_file = resolve_static_file(str(template_config.get('image') or ''))
    if static_file:
        _add(static_file)
        for backup in static_file.parent.glob(f'{static_file.stem}.backup.*'):
            if backup.is_file():
                _add(backup)

    static_rel = image_url_to_static_relpath(str(template_config.get('image') or ''))
    if static_rel:
        for static_path in iter_static_asset_paths(static_rel):
            _add(static_path)
            for backup in static_path.parent.glob(f'{static_path.stem}.backup.*'):
                if backup.is_file():
                    _add(backup)

    for ext in ALLOWED_PREVIEW_EXTENSIONS:
        _add(_default_static_preview_path(template_dir, ext))
        default_static = _default_static_preview_path(template_dir, ext)
        for backup in default_static.parent.glob(f'{default_static.stem}.backup.*'):
            if backup.is_file():
                _add(backup)

    return paths


def _generate_unique_template_key(source_key: str, group_dir: pathlib.Path) -> str:
    base = f'{source_key}-copy'
    candidate = base
    suffix = 2
    while (group_dir / candidate).exists():
        candidate = f'{base}-{suffix}'
        suffix += 1
    return candidate


def _copy_static_preview_for_clone(
    source_config: dict,
    source_dir: pathlib.Path,
    target_dir: pathlib.Path,
    new_key: str,
) -> str | None:
    """复制 static 预览图到新 template_key 路径，返回新 image URL。"""
    source_image = str(source_config.get('image') or '').strip()
    source_key = source_dir.name

    preview = resolve_template_preview_file(source_config, source_dir)
    if not preview or not preview.is_file():
        return source_image.replace(source_key, new_key) if source_key in source_image else source_image or None

    ext = preview.suffix.lower()
    if ext not in ALLOWED_PREVIEW_EXTENSIONS:
        ext = '.png'

    new_image = source_image.replace(source_key, new_key) if source_key in source_image else ''
    if not new_image:
        new_image = static_path_to_image_url(_default_static_preview_path(target_dir, ext))

    static_path = image_url_to_static_path(new_image)
    if not static_path:
        static_relpath = _default_static_preview_path(target_dir, ext).relative_to(get_core_static_root()).as_posix()
        new_image = static_path_to_image_url(get_core_static_root() / pathlib.Path(*static_relpath.split('/')))
    else:
        static_relpath = image_url_to_static_relpath(new_image) or static_path.relative_to(get_core_static_root()).as_posix()

    copy_static_asset(preview, static_relpath)
    return new_image


def clone_system_template(source_template_id: str, new_name: str) -> dict:
    """
    克隆系统标注模板：复制源模板目录及预览资源，更新 title/name 与 image 路径。
    """
    from projects.template_prompts import find_system_template_yaml, invalidate_template_index_cache

    new_name = str(new_name or '').strip()
    if not new_name:
        raise ValueError('新模板名称不能为空')

    config_file, template_config = find_system_template_yaml(source_template_id)
    if config_file is None or template_config is None:
        raise ValueError(f'未找到系统模板: {source_template_id}')

    source_dir = pathlib.Path(config_file).parent.resolve()
    group_dir = source_dir.parent
    source_key = source_dir.name

    new_key = _generate_unique_template_key(source_key, group_dir)
    target_dir = group_dir / new_key

    try:
        shutil.copytree(source_dir, target_dir)
        new_config_file = target_dir / config_file.name
        new_config = read_yaml(new_config_file) or dict(template_config)

        new_config['title'] = new_name
        if 'name' in new_config or 'name' in template_config:
            new_config['name'] = new_name

        new_image = _copy_static_preview_for_clone(template_config, source_dir, target_dir, new_key)
        if new_image:
            new_config['image'] = new_image

        with open(new_config_file, 'w', encoding='utf-8') as file_obj:
            yaml.safe_dump(new_config, file_obj, allow_unicode=True, sort_keys=False)
    except Exception:
        if target_dir.exists():
            shutil.rmtree(target_dir, ignore_errors=True)
        raise

    invalidate_template_index_cache()
    return {
        'message': '系统模板克隆成功',
        'source_template_id': source_template_id,
        'source_template_key': source_key,
        'template_key': new_key,
        'template_id': new_key,
        'title': new_name,
        'group': new_config.get('group') or template_config.get('group'),
    }


def delete_system_template(template_id: str) -> dict:
    """
    删除系统标注模板：移除模板目录（config.yml 等）及关联预览 static 文件。
    """
    from projects.template_prompts import find_system_template_yaml, invalidate_template_index_cache

    config_file, template_config = find_system_template_yaml(template_id)
    if config_file is None or template_config is None:
        raise ValueError(f'未找到系统模板: {template_id}')

    template_dir = pathlib.Path(config_file).parent.resolve()
    template_key = template_dir.name
    removed_files: list[str] = []

    cleanup_paths = collect_template_cleanup_paths(config_file, template_config)
    for path in cleanup_paths:
        if path == template_dir:
            continue
        if path.is_file():
            path.unlink(missing_ok=True)
            removed_files.append(path.as_posix())

    if template_dir.is_dir():
        shutil.rmtree(template_dir)
        removed_files.append(template_dir.as_posix())

    invalidate_template_index_cache()
    return {
        'message': '系统模板已删除',
        'template_id': template_id,
        'template_key': template_key,
        'removed_paths': removed_files,
    }


def iter_template_static_preview_paths(templates_root: pathlib.Path) -> list[pathlib.Path]:
    """兼容旧调用：返回所有可解析到的预览图源文件路径。"""
    paths: list[pathlib.Path] = []
    seen: set[str] = set()
    for config_file in iter_annotation_template_configs(templates_root):
        template_config = read_yaml(config_file) or {}
        preview = resolve_template_preview_file(template_config, config_file.parent)
        if preview:
            key = preview.resolve().as_posix()
            if key not in seen:
                seen.add(key)
                paths.append(preview)
    return paths
