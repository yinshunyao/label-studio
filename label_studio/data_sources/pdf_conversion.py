"""PDF conversion for text_info tasks using opendataloader-pdf."""
from __future__ import annotations

import logging
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Set
from urllib.parse import unquote

from .local_storage_access import get_data_root_dir

logger = logging.getLogger(__name__)

SUPPORTED_CONVERSION_TOOLS = {'opendataloader_pdf'}
SUPPORTED_OUTPUT_FORMATS = {'markdown', 'json'}
FORMAT_TO_EXT = {'markdown': '.md', 'json': '.json'}


def get_file_conversion_config(connection_config: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    """Legacy: read conversion config from data source connection_config (deprecated)."""
    config = connection_config or {}
    tool = str(config.get('conversion_tool') or '').strip()
    raw_formats = config.get('output_formats')
    if isinstance(raw_formats, str):
        formats = [f.strip() for f in raw_formats.split(',') if f.strip()]
    elif isinstance(raw_formats, (list, tuple)):
        formats = [str(f).strip() for f in raw_formats if str(f).strip()]
    else:
        formats = []
    formats = [f for f in formats if f in SUPPORTED_OUTPUT_FORMATS]
    return {'conversion_tool': tool, 'output_formats': formats}


def get_task_file_conversion_config(task_config: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    """Read file conversion settings from task_config (task center)."""
    config = task_config or {}
    tool = str(config.get('file_conversion_tool') or '').strip()
    raw_formats = config.get('file_conversion_output_formats')
    if isinstance(raw_formats, str):
        formats = [f.strip() for f in raw_formats.split(',') if f.strip()]
    elif isinstance(raw_formats, (list, tuple)):
        formats = [str(f).strip() for f in raw_formats if str(f).strip()]
    else:
        formats = []
    formats = [f for f in formats if f in SUPPORTED_OUTPUT_FORMATS]
    return {'conversion_tool': tool, 'output_formats': formats}


def should_convert_pdfs(data_source) -> bool:
    """Data sources no longer perform PDF conversion at enable/scan time."""
    return False


def should_convert_pdfs_for_task(task_config: Optional[Dict[str, Any]], data_source=None) -> bool:
    """
    任务启动时是否批量转换 PDF。

    自「PDF→MD 迁移至预标注专项 AI 模型」后，转换仅在 pdf2md 模型服务 predict 阶段执行；
    任务同步阶段不再调用 opendataloader（即使 task_config 仍保留历史 file_conversion_tool）。
    """
    if data_source is not None:
        if str(getattr(data_source, 'data_structure', '') or '').strip().lower() != 'text_info':
            return False
    cfg = get_task_file_conversion_config(task_config)
    if cfg['conversion_tool'] == 'opendataloader_pdf' and cfg['output_formats']:
        logger.info(
            'Skip task-start PDF conversion (delegated to pdf2md pre-annotate model service); '
            'legacy file_conversion_tool=%s, formats=%s',
            cfg['conversion_tool'],
            cfg['output_formats'],
        )
    return False


def _conversion_output_dir(data_source_id: int, project_id: Optional[int] = None) -> Path:
    if project_id is not None:
        output_dir = get_data_root_dir() / f'data-sources/{data_source_id}/converted/projects/{project_id}'
    else:
        output_dir = get_data_root_dir() / f'data-sources/{data_source_id}/converted'
    output_dir.mkdir(parents=True, exist_ok=True)
    return output_dir


def _resolve_pdf_abs_path(data_source, storage_type: str, relative_path: str) -> Optional[Path]:
    from .utils import _extract_relative_path_from_server_path, _resolve_scanned_local_file_path

    rel = str(relative_path or '').strip()
    if not rel:
        return None
    if rel.startswith('local-storage://'):
        rel = _extract_relative_path_from_server_path(rel)
    rel = rel.replace('\\', '/')
    if storage_type in {'local', 'client'}:
        return _resolve_scanned_local_file_path(data_source, storage_type, rel)
    return None


def _is_pdf_file_obj(file_obj) -> bool:
    file_type = str(getattr(file_obj, 'file_type', '') or '').strip().lower().lstrip('.')
    rel = str(getattr(file_obj, 'relative_path', '') or '').strip().lower()
    return file_type == 'pdf' or rel.endswith('.pdf')


def _is_pdf_file_info(file_info: Dict[str, Any]) -> bool:
    file_type = str(file_info.get('file_type') or '').strip().lower().lstrip('.')
    rel = str(file_info.get('relative_path') or '').strip().lower()
    return file_type == 'pdf' or rel.endswith('.pdf')


def _converted_output_stem_matches_pdf(stem: str, pdf_stems: Set[str]) -> bool:
    if stem in pdf_stems:
        return True
    return any(stem.endswith(f'-{pdf_stem}') for pdf_stem in pdf_stems)


def _collect_converted_files(output_dir: Path, pdf_stems: Set[str], output_formats: Sequence[str]) -> List[Path]:
    """Collect only primary converted outputs (md/json), not extracted image assets."""
    allowed_exts = {FORMAT_TO_EXT[f] for f in output_formats if f in FORMAT_TO_EXT}
    if not allowed_exts or not pdf_stems:
        return []

    found: List[Path] = []
    seen: Set[str] = set()

    for path in sorted(output_dir.iterdir()):
        if not path.is_file():
            continue
        if path.suffix.lower() not in allowed_exts:
            continue
        if not _converted_output_stem_matches_pdf(path.stem, pdf_stems):
            continue
        key = str(path.resolve())
        if key in seen:
            continue
        seen.add(key)
        found.append(path)
    return found


def _collect_markdown_attachment_paths(
    output_dir: Path,
    md_abs_path: Path,
    pdf_abs_path: Optional[Path] = None,
) -> List[Path]:
    """Collect attachment files bound to a converted markdown main file."""
    attachments: List[Path] = []
    md_stem = md_abs_path.stem
    candidate_dirs = [
        output_dir / f'{md_stem}_images',
        output_dir / f'{md_abs_path.name}_images',
    ]
    if pdf_abs_path is not None:
        candidate_dirs.extend(
            [
                output_dir / f'{pdf_abs_path.name}_images',
                output_dir / f'{pdf_abs_path.stem}_images',
            ]
        )
    for pdf_stem in {md_stem.split('-')[-1]}:
        candidate_dirs.append(output_dir / f'{pdf_stem}_images')
        candidate_dirs.append(output_dir / f'{md_stem.split("-", 1)[-1]}_images')

    seen: Set[str] = set()
    for directory in candidate_dirs:
        if not directory.is_dir():
            continue
        for path in sorted(directory.rglob('*')):
            if not path.is_file():
                continue
            key = str(path.resolve())
            if key in seen:
                continue
            seen.add(key)
            attachments.append(path)
    return attachments


def _pdf_stem_from_relative_path(relative_path: str) -> str:
    rel = str(relative_path or '').strip()
    if rel.startswith('local-storage://'):
        rel = rel[len('local-storage://') :]
    rel = unquote(rel).replace('\\', '/')
    return Path(rel).stem


def _has_converted_output_for_pdf(stem: str, converted_paths: Sequence[Path]) -> bool:
    return any(_converted_output_stem_matches_pdf(path.stem, {stem}) for path in converted_paths)


def _format_converted_local_path(data_source_id: int, abs_path: Path, output_dir: Path) -> str:
    try:
        rel = abs_path.resolve().relative_to(output_dir.resolve()).as_posix()
    except ValueError:
        rel = abs_path.name
    base = f'data-sources/{data_source_id}/converted'
    parts = output_dir.resolve().parts
    if 'projects' in parts:
        project_part = output_dir.name
        return f'local-storage://{base}/projects/{project_part}/{rel}'
    return f'local-storage://{base}/{rel}'


def _match_md_to_pdf_stem(md_path: Path, pdf_stems: Set[str]) -> Optional[str]:
    for stem in pdf_stems:
        if _converted_output_stem_matches_pdf(md_path.stem, {stem}):
            return stem
    return None


def apply_task_text_info_pdf_conversion(
    data_source,
    file_infos: List[Dict[str, Any]],
    task_config: Optional[Dict[str, Any]],
    project_id: int,
) -> List[Dict[str, Any]]:
    """Convert PDF files at task start and merge each PDF with its MD output as one data item."""
    if not file_infos or not should_convert_pdfs_for_task(task_config, data_source):
        return file_infos

    storage_type = str(getattr(data_source, 'storage_type', '') or '').strip().lower()
    if storage_type not in {'local', 'client'}:
        logger.warning(
            'Task PDF conversion only supported for local/client storage (data_source=%s, storage=%s)',
            getattr(data_source, 'id', None),
            storage_type,
        )
        return file_infos

    cfg = get_task_file_conversion_config(task_config)
    output_formats = cfg['output_formats']

    pdf_jobs: List[Dict[str, Any]] = []
    pdf_stems: Set[str] = set()
    pdf_relative_by_stem: Dict[str, str] = {}

    for file_info in file_infos:
        if not _is_pdf_file_info(file_info):
            continue
        rel = str(file_info.get('relative_path') or '')
        abs_path = _resolve_pdf_abs_path(data_source, storage_type, rel)
        if not abs_path or not abs_path.is_file():
            logger.warning('Skip task PDF conversion, file not found: %s', rel)
            continue
        stem = _pdf_stem_from_relative_path(rel) or abs_path.stem
        pdf_stems.add(stem)
        pdf_relative_by_stem[stem] = rel
        pdf_jobs.append({'abs_path': abs_path, 'stem': stem, 'relative_path': rel})

    if not pdf_jobs:
        return file_infos

    try:
        import opendataloader_pdf
    except ImportError:
        logger.error(
            'opendataloader_pdf is not installed; skip task PDF conversion for project=%s',
            project_id,
        )
        return file_infos

    output_dir = _conversion_output_dir(data_source.id, project_id)
    input_paths = [str(job['abs_path']) for job in pdf_jobs]
    format_arg = ','.join(output_formats)

    try:
        opendataloader_pdf.convert(
            input_path=input_paths,
            output_dir=str(output_dir),
            format=format_arg,
        )
    except Exception as exc:
        logger.error(
            'opendataloader_pdf task conversion failed for project=%s: %s',
            project_id,
            exc,
            exc_info=True,
        )
        return file_infos

    converted_paths = _collect_converted_files(output_dir, pdf_stems, output_formats)
    if not converted_paths:
        logger.warning('No converted outputs found in %s for project=%s', output_dir, project_id)
        return file_infos

    md_by_pdf_stem: Dict[str, Path] = {}
    pdf_abs_by_stem: Dict[str, Path] = {job['stem']: job['abs_path'] for job in pdf_jobs}
    for md_path in converted_paths:
        if md_path.suffix.lower() != '.md':
            continue
        matched_stem = _match_md_to_pdf_stem(md_path, pdf_stems)
        if matched_stem and matched_stem not in md_by_pdf_stem:
            md_by_pdf_stem[matched_stem] = md_path

    converted_pdf_stems = set(md_by_pdf_stem.keys())
    result: List[Dict[str, Any]] = []

    for file_info in file_infos:
        rel = str(file_info.get('relative_path') or '')
        if _is_pdf_file_info(file_info):
            stem = _pdf_stem_from_relative_path(rel)
            if stem in converted_pdf_stems:
                continue
        result.append(file_info)

    for pdf_stem, md_abs_path in md_by_pdf_stem.items():
        pdf_rel = pdf_relative_by_stem.get(pdf_stem, '')
        md_formatted = _format_converted_local_path(data_source.id, md_abs_path, output_dir)
        attachment_paths = [
            _format_converted_local_path(data_source.id, path, output_dir)
            for path in _collect_markdown_attachment_paths(
                output_dir,
                md_abs_path,
                pdf_abs_by_stem.get(pdf_stem),
            )
        ]
        result.append(
            {
                'relative_path': md_formatted,
                'file_type': 'md',
                'type': 'file',
                'text_info_converted': True,
                'source_pdf_relative_path': pdf_rel,
                'markdown_attachment_paths': attachment_paths,
            }
        )

    logger.info(
        'Task PDF conversion merged %s PDF(s) into combined PDF+MD items for project=%s',
        len(converted_pdf_stems),
        project_id,
    )
    return result


def apply_text_info_pdf_conversion(data_source, file_objects: List) -> List:
    """Deprecated: data source scan no longer converts PDFs."""
    return file_objects
