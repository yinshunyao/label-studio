"""
PDF → Markdown 转换服务（基于 opendataloader-pdf）。

与平台任务中心 `data_sources/pdf_conversion.py` 使用同一 convert API；
本模块以 Label Studio ML Backend 形式暴露，供「模型服务管理」托管调用。
"""

from __future__ import annotations

import logging
import os
import re
import shutil
import tempfile
from pathlib import Path
from typing import Dict, List, Optional, Set, Tuple
from urllib.parse import unquote

from label_studio_ml.model import LabelStudioMLBase
from label_studio_ml.response import ModelResponse

logger = logging.getLogger(__name__)


class Pdf2MdOpenDataLoader(LabelStudioMLBase):
    """将任务中的 PDF 转为 Markdown 并写入 TextArea（或 Text）预标注结果。"""

    MODEL_DIR = os.getenv('MODEL_DIR', '.')
    PDF_OUTPUT_FORMAT = os.getenv('PDF_OUTPUT_FORMAT', 'markdown')
    DATA_ROOT_DIR = os.getenv('DATA_ROOT_DIR', '')
    PDF_HYBRID = os.getenv('PDF_HYBRID', '').strip()
    PDF_HYBRID_MODE = os.getenv('PDF_HYBRID_MODE', '').strip()
    PDF_PASSWORD = os.getenv('PDF_PASSWORD', '').strip()

    def setup(self) -> None:
        self.set('model_version', f'{self.__class__.__name__}-v1.0.0')
        out_root = Path(self.MODEL_DIR) / 'pdf2md_output'
        out_root.mkdir(parents=True, exist_ok=True)

    def _has_markdown_editor_text(self) -> bool:
        import re

        return bool(
            re.search(
                r'<Text\b[^>]*\bmarkdownEditor\s*=\s*["\']?true["\']?',
                self.label_config or '',
                re.IGNORECASE,
            )
        )

    def _pick_io_tags(self) -> Tuple[str, str, str, str]:
        """
        返回 (from_name, to_name, value_key, result_type)。
        优先 TextArea 输出；Markdown 编辑器模板（Text markdownEditor）仅同步 task.data。
        """
        if self._has_markdown_editor_text():
            return '', '', 'pdf', 'markdown_editor'

        li = self.label_interface
        candidates = [
            ('TextArea', 'Text'),
            ('TextArea', 'HyperText'),
            ('TextArea', 'Pdf'),
            ('TextArea', 'PDF'),
            ('Text', 'Text'),
            ('Text', 'HyperText'),
            ('Text', 'Pdf'),
            ('Text', 'PDF'),
        ]
        for out_type, in_type in candidates:
            try:
                from_name, to_name, value = li.get_first_tag_occurence(out_type, in_type)
            except Exception:
                continue
            result_type = 'textarea' if out_type == 'TextArea' else 'text'
            return from_name, to_name, value, result_type
        raise ValueError(
            '标注配置需包含 TextArea（或 Text）控制标签，并绑定 Pdf/Text/HyperText 对象标签以传入 PDF 路径或 URL'
        )

    def _resolve_local_storage_path(self, url: str) -> Optional[Path]:
        raw = (url or '').strip()
        if not raw.startswith('local-storage://'):
            return None
        rel = unquote(raw[len('local-storage://') :]).lstrip('/')
        roots = [p for p in (self.DATA_ROOT_DIR, os.getenv('DATA_ROOT_DIR', '')) if p]
        for root in roots:
            candidate = Path(root) / rel
            if candidate.is_file():
                return candidate
        return None

    def _resolve_pdf_path(self, task: Dict, raw_value: Optional[str]) -> Path:
        value = (raw_value or '').strip()
        if not value:
            raise ValueError('任务数据中未找到 PDF 路径')

        local_path = self._resolve_local_storage_path(value)
        if local_path is not None:
            return local_path

        if os.path.isfile(value):
            return Path(value)

        filepath = self.preload_task_data(task, value, read_file=False)
        if isinstance(filepath, str) and os.path.isfile(filepath):
            return Path(filepath)

        raise FileNotFoundError(f'无法解析 PDF 本地路径: {value}')

    def _find_pdf_in_task_data(self, task: Dict) -> Optional[str]:
        data = task.get('data') or {}
        for key in ('pdf', 'pdf_data_file', 'data_file'):
            item = data.get(key)
            if isinstance(item, str) and '.pdf' in item.lower():
                return item
        for key, item in data.items():
            if not isinstance(item, str):
                continue
            lower = item.lower()
            if lower.endswith('.pdf') or '.pdf?' in lower:
                return item
        return None

    def _resolve_data_source_id(self, task: Dict) -> Optional[int]:
        data = task.get('data') or {}
        raw = data.get('text_info_data_source_id')
        if raw not in (None, ''):
            try:
                return int(raw)
            except (TypeError, ValueError):
                pass
        pdf_url = self._find_pdf_in_task_data(task) or ''
        match = re.search(r'data-sources/(\d+)/', unquote(pdf_url))
        if match:
            return int(match.group(1))
        return None

    def _resolve_project_id(
        self,
        context: Optional[Dict] = None,
        **kwargs,
    ) -> Optional[int]:
        candidates = []
        if isinstance(context, dict):
            candidates.append(context.get('project_id'))
        project_payload = kwargs.get('project')
        if isinstance(project_payload, dict):
            candidates.append(project_payload.get('id'))
        candidates.append(getattr(self, 'project_id', None))
        for raw in candidates:
            if raw in (None, ''):
                continue
            try:
                return int(raw)
            except (TypeError, ValueError):
                continue
        return None

    def _persistent_output_dir(self, task: Dict, project_id: Optional[int]) -> Tuple[Path, bool]:
        """返回 (output_dir, is_persistent)。"""
        ds_id = self._resolve_data_source_id(task)
        root = (self.DATA_ROOT_DIR or os.getenv('DATA_ROOT_DIR', '')).strip()
        if root and ds_id and project_id:
            out = Path(root) / f'data-sources/{ds_id}/converted/projects/{project_id}'
            out.mkdir(parents=True, exist_ok=True)
            logger.info(
                'pdf2md 持久化输出目录: %s (data_source_id=%s, project_id=%s)',
                out,
                ds_id,
                project_id,
            )
            return out, True
        logger.warning(
            'pdf2md 回退临时目录: DATA_ROOT_DIR=%r, data_source_id=%s, project_id=%s',
            root or None,
            ds_id,
            project_id,
        )
        out = Path(self.MODEL_DIR) / 'pdf2md_output' / 'ephemeral'
        out.mkdir(parents=True, exist_ok=True)
        return out, False

    def _format_converted_local_path(self, data_source_id: int, abs_path: Path, output_dir: Path) -> str:
        try:
            rel = abs_path.resolve().relative_to(output_dir.resolve()).as_posix()
        except ValueError:
            rel = abs_path.name
        base = f'data-sources/{data_source_id}/converted'
        if 'projects' in output_dir.resolve().parts:
            project_part = output_dir.name
            return f'local-storage://{base}/projects/{project_part}/{rel}'
        return f'local-storage://{base}/{rel}'

    def _collect_markdown_file(self, output_dir: Path, pdf_stem: str) -> Path:
        allowed = {'.md'}
        matches: List[Path] = []
        for path in sorted(output_dir.iterdir()):
            if not path.is_file() or path.suffix.lower() not in allowed:
                continue
            stem = path.stem
            if stem == pdf_stem or stem.endswith(f'-{pdf_stem}'):
                matches.append(path)
        if not matches:
            raise FileNotFoundError(
                f'转换完成但未在 {output_dir} 找到与 {pdf_stem} 对应的 .md 文件'
            )
        return matches[0]

    def _collect_markdown_attachment_paths(
        self,
        output_dir: Path,
        md_abs_path: Path,
        pdf_path: Optional[Path] = None,
    ) -> List[Path]:
        attachments: List[Path] = []
        md_stem = md_abs_path.stem
        candidate_dirs = [
            output_dir / f'{md_stem}_images',
            output_dir / f'{md_abs_path.name}_images',
        ]
        if pdf_path is not None:
            candidate_dirs.extend(
                [
                    output_dir / f'{pdf_path.name}_images',
                    output_dir / f'{pdf_path.stem}_images',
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

    def _rewrite_markdown_asset_urls(
        self,
        markdown: str,
        attachment_paths: List[Path],
        attachment_urls: List[str],
        output_dir: Path,
    ) -> str:
        if not markdown or not attachment_urls:
            return markdown
        text = markdown
        for path, url in zip(attachment_paths, attachment_urls):
            try:
                rel = path.resolve().relative_to(output_dir.resolve()).as_posix()
            except ValueError:
                rel = path.name
            filename = path.name
            parent_rel = rel
            tokens = {
                parent_rel,
                filename,
                f'./{parent_rel}',
                f'./{filename}',
                f'images/{filename}',
                f'<{parent_rel}>',
                f'({parent_rel})',
            }
            if Path(rel).parent.name not in {'.', ''}:
                tokens.add(f'{Path(rel).parent.name}/{filename}')
                tokens.add(f'<{Path(rel).parent.name}/{filename}>')
            for token in tokens:
                if token in text:
                    text = text.replace(token, url)
        return text

    def _convert_pdf_to_markdown(self, pdf_path: Path, output_dir: Path, *, ephemeral: bool) -> Tuple[str, Path, List[Path]]:
        try:
            import opendataloader_pdf
        except ImportError as exc:
            raise RuntimeError(
                '未安装 opendataloader-pdf，请在模型服务运行环境中执行: pip install opendataloader-pdf'
            ) from exc

        work_dir = output_dir
        cleanup_dir: Optional[Path] = None
        if ephemeral:
            cleanup_dir = Path(tempfile.mkdtemp(prefix='pdf2md_', dir=str(output_dir)))
            work_dir = cleanup_dir

        try:
            kwargs = {
                'input_path': [str(pdf_path)],
                'output_dir': str(work_dir),
                'format': self.PDF_OUTPUT_FORMAT or 'markdown',
            }
            if self.PDF_PASSWORD:
                kwargs['password'] = self.PDF_PASSWORD
            if self.PDF_HYBRID:
                kwargs['hybrid'] = self.PDF_HYBRID
            if self.PDF_HYBRID_MODE:
                kwargs['hybrid_mode'] = self.PDF_HYBRID_MODE

            logger.info(
                'opendataloader_pdf.convert input=%s output_dir=%s format=%s',
                pdf_path,
                work_dir,
                kwargs['format'],
            )
            opendataloader_pdf.convert(**kwargs)

            md_path = self._collect_markdown_file(work_dir, pdf_path.stem)
            attachments = self._collect_markdown_attachment_paths(work_dir, md_path, pdf_path)

            if ephemeral and cleanup_dir is not None:
                target_md = output_dir / md_path.name
                if target_md.exists():
                    target_md.unlink()
                shutil.copy2(md_path, target_md)
                md_path = target_md
                persisted_attachments: List[Path] = []
                for att in attachments:
                    dest = output_dir / att.name
                    if att.resolve().parent != output_dir.resolve():
                        dest = output_dir / att.relative_to(cleanup_dir)
                        dest.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(att, dest)
                    persisted_attachments.append(dest)
                attachments = persisted_attachments

            return md_path.read_text(encoding='utf-8'), md_path, attachments
        finally:
            if cleanup_dir is not None:
                shutil.rmtree(cleanup_dir, ignore_errors=True)

    def predict(self, tasks: List[Dict], context: Optional[Dict] = None, **kwargs) -> ModelResponse:
        from_name, to_name, value_key, result_type = self._pick_io_tags()
        predictions = []
        project_id = self._resolve_project_id(context, **kwargs)

        for task in tasks:
            raw = (task.get('data') or {}).get(value_key)
            if not raw:
                raw = self._find_pdf_in_task_data(task)
            if not raw:
                logger.warning('task=%s 无 PDF 输入，跳过', task.get('id'))
                continue

            try:
                pdf_path = self._resolve_pdf_path(task, raw)
                if pdf_path.suffix.lower() != '.pdf':
                    logger.warning('路径不是 PDF 文件，仍尝试转换: %s', pdf_path)
                output_dir, is_persistent = self._persistent_output_dir(task, project_id)
                markdown, md_path, attachment_paths = self._convert_pdf_to_markdown(
                    pdf_path,
                    output_dir,
                    ephemeral=not is_persistent,
                )
            except Exception as exc:
                logger.error('PDF 转换失败 task=%s: %s', task.get('id'), exc, exc_info=True)
                predictions.append(
                    {
                        'result': [],
                        'score': 0.0,
                        'model_version': self.get('model_version'),
                        'error': str(exc),
                    }
                )
                continue

            task_data = task.get('data') or {}
            ds_id = self._resolve_data_source_id(task)
            pdf2md_meta = None
            if ds_id and is_persistent:
                md_url = self._format_converted_local_path(int(ds_id), md_path, output_dir)
                attachment_urls = [
                    self._format_converted_local_path(int(ds_id), path, output_dir)
                    for path in attachment_paths
                ]
                markdown = self._rewrite_markdown_asset_urls(
                    markdown, attachment_paths, attachment_urls, output_dir
                )
                pdf2md_meta = {
                    'markdown_text': markdown,
                    'text': markdown,
                    'data_file_content': markdown,
                    'markdown_data_file': md_url,
                    'data_file': md_url,
                    'markdown_attachments': attachment_urls,
                    'text_info_converted': True,
                    'file_suffix': 'md',
                    'text_render_type': 'markdown',
                }
            elif result_type == 'markdown_editor':
                pdf2md_meta = {
                    'markdown_text': markdown,
                    'text': markdown,
                    'data_file_content': markdown,
                    'text_render_type': 'markdown',
                }

            if result_type == 'markdown_editor':
                prediction_item = {
                    'result': [],
                    'score': 1.0,
                    'model_version': self.get('model_version'),
                }
            else:
                if result_type == 'textarea':
                    value_payload = {'text': [markdown]}
                else:
                    value_payload = {'text': markdown}

                prediction_item = {
                    'result': [
                        {
                            'from_name': from_name,
                            'to_name': to_name,
                            'type': result_type,
                            'value': value_payload,
                        }
                    ],
                    'score': 1.0,
                    'model_version': self.get('model_version'),
                }

            if pdf2md_meta:
                prediction_item['pdf2md_meta'] = pdf2md_meta
            predictions.append(prediction_item)

        return ModelResponse(predictions=predictions, model_version=self.get('model_version'))

    def fit(self, event, data, **kwargs):
        logger.info('PDF 转换服务不支持训练，忽略 fit event=%s', event)
