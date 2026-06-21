"""
上传并安装 ML Backend example 模板到 label_studio_ml/examples/。
"""

from __future__ import annotations

import re
import shutil
import tarfile
import tempfile
import zipfile
from pathlib import Path

from django.conf import settings
from rest_framework.exceptions import ValidationError

TEMPLATE_ID_PATTERN = re.compile(r'^[a-z][a-z0-9_-]{0,63}$')
REQUIRED_FILES = ('model.py', '_wsgi.py')


def get_template_max_bytes() -> int:
    raw = getattr(settings, 'MODEL_SERVICE_TEMPLATE_MAX_BYTES', 100 * 1024 * 1024)
    try:
        value = int(raw)
    except (TypeError, ValueError):
        value = 100 * 1024 * 1024
    return max(value, 1024)


def normalize_template_id(value: str) -> str:
    return (value or '').strip().lower()


def validate_template_id(value: str) -> str:
    template_id = normalize_template_id(value)
    if not template_id:
        raise ValidationError({'template_id': '请填写模板标识'})
    if not TEMPLATE_ID_PATTERN.match(template_id):
        raise ValidationError(
            {
                'template_id': (
                    '模板标识须以小写字母开头，仅可包含小写字母、数字、下划线与连字符（1～64 字符）'
                )
            }
        )
    return template_id


def ensure_template_not_exists(examples_root: Path, template_id: str) -> Path:
    target = examples_root / template_id
    if target.exists():
        raise ValidationError({'template_id': f'模板标识「{template_id}」已存在，请更换名称或先删除已有目录'})
    return target


def _safe_extract_zip(archive: zipfile.ZipFile, dest: Path) -> None:
    dest = dest.resolve()
    for member in archive.infolist():
        member_path = dest / member.filename
        resolved = member_path.resolve()
        if not str(resolved).startswith(str(dest) + '/') and resolved != dest:
            raise ValidationError({'archive': f'压缩包包含非法路径: {member.filename}'})
    archive.extractall(dest)


def _safe_extract_tar(archive: tarfile.TarFile, dest: Path) -> None:
    dest = dest.resolve()
    for member in archive.getmembers():
        if member.issym() or member.islnk():
            raise ValidationError({'archive': f'压缩包包含符号链接，已拒绝: {member.name}'})
        member_path = dest / member.name
        resolved = member_path.resolve()
        if not str(resolved).startswith(str(dest) + '/') and resolved != dest:
            raise ValidationError({'archive': f'压缩包包含非法路径: {member.name}'})
    archive.extractall(dest)


def extract_archive_to_temp(archive_path: Path, *, max_bytes: int | None = None) -> Path:
    limit = max_bytes if max_bytes is not None else get_template_max_bytes()
    size = archive_path.stat().st_size
    if size > limit:
        raise ValidationError({'archive': f'压缩包超过大小上限（{limit // (1024 * 1024)}MB）'})

    suffix = archive_path.suffix.lower()
    name_lower = archive_path.name.lower()
    temp_dir = Path(tempfile.mkdtemp(prefix='ls_example_template_'))
    try:
        if suffix == '.zip' or name_lower.endswith('.zip'):
            with zipfile.ZipFile(archive_path, 'r') as zf:
                _safe_extract_zip(zf, temp_dir)
        elif name_lower.endswith('.tar.gz') or name_lower.endswith('.tgz') or suffix in {'.gz', '.tgz'}:
            with tarfile.open(archive_path, 'r:*') as tf:
                _safe_extract_tar(tf, temp_dir)
        else:
            raise ValidationError({'archive': '仅支持 .zip、.tar.gz、.tgz 格式'})
    except ValidationError:
        shutil.rmtree(temp_dir, ignore_errors=True)
        raise
    except zipfile.BadZipFile as exc:
        shutil.rmtree(temp_dir, ignore_errors=True)
        raise ValidationError({'archive': f'无效的 zip 文件: {exc}'}) from exc
    except tarfile.TarError as exc:
        shutil.rmtree(temp_dir, ignore_errors=True)
        raise ValidationError({'archive': f'无效的 tar 文件: {exc}'}) from exc
    except Exception as exc:
        shutil.rmtree(temp_dir, ignore_errors=True)
        raise ValidationError({'archive': f'解压失败: {exc}'}) from exc
    return temp_dir


def _list_top_level_entries(root: Path) -> list[Path]:
    if not root.is_dir():
        return []
    return sorted(
        [p for p in root.iterdir() if p.name not in {'.DS_Store', '__MACOSX'}],
        key=lambda p: p.name,
    )


def resolve_template_content_root(extract_root: Path) -> Path:
    entries = _list_top_level_entries(extract_root)
    if not entries:
        raise ValidationError({'archive': '压缩包为空'})

    if len(entries) == 1 and entries[0].is_dir():
        return entries[0]

    if any(p.is_file() for p in entries):
        return extract_root

    raise ValidationError({'archive': '无法识别模板结构：请保证根目录含 model.py 与 _wsgi.py，或仅含一个顶层目录'})


def validate_example_layout(content_root: Path) -> None:
    missing = [name for name in REQUIRED_FILES if not (content_root / name).is_file()]
    if missing:
        raise ValidationError(
            {'archive': f'模板缺少必需文件: {", ".join(missing)}（须与 Label Studio ML Backend example 一致）'}
        )


def install_example_template(
    examples_root: Path,
    template_id: str,
    archive_path: Path,
) -> Path:
    """
    校验并安装模板，返回最终目录路径。
    """
    template_id = validate_template_id(template_id)
    examples_root = Path(examples_root)
    examples_root.mkdir(parents=True, exist_ok=True)
    target_dir = ensure_template_not_exists(examples_root, template_id)

    temp_extract = extract_archive_to_temp(archive_path)
    try:
        content_root = resolve_template_content_root(temp_extract)
        validate_example_layout(content_root)
        shutil.move(str(content_root), str(target_dir))
    except Exception:
        shutil.rmtree(target_dir, ignore_errors=True)
        raise
    finally:
        shutil.rmtree(temp_extract, ignore_errors=True)

    return target_dir
