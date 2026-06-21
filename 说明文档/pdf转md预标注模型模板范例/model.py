"""
PDF → Markdown 转换服务（基于 opendataloader-pdf）。

与平台任务中心 `data_sources/pdf_conversion.py` 使用同一 convert API；
本模块以 Label Studio ML Backend 形式暴露，供「模型服务管理」托管调用。
"""

from __future__ import annotations

import logging
import os
import shutil
import tempfile
from pathlib import Path
from typing import Dict, List, Optional, Tuple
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

    def _pick_io_tags(self) -> Tuple[str, str, str, str]:
        """
        返回 (from_name, to_name, value_key, result_type)。
        优先 TextArea 输出；输入支持 Text / HyperText。
        """
        li = self.label_interface
        candidates = [
            ('TextArea', 'Text'),
            ('TextArea', 'HyperText'),
            ('Text', 'Text'),
            ('Text', 'HyperText'),
        ]
        for out_type, in_type in candidates:
            try:
                from_name, to_name, value = li.get_first_tag_occurence(out_type, in_type)
            except Exception:
                continue
            result_type = 'textarea' if out_type == 'TextArea' else 'text'
            return from_name, to_name, value, result_type
        raise ValueError(
            '标注配置需包含 TextArea（或 Text）控制标签，并绑定 Text / HyperText 对象标签以传入 PDF 路径或 URL'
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
        for key, item in data.items():
            if not isinstance(item, str):
                continue
            lower = item.lower()
            if lower.endswith('.pdf') or '.pdf?' in lower or lower.startswith('local-storage://'):
                if '.pdf' in lower or lower.endswith('.pdf'):
                    return item
        for item in data.values():
            if isinstance(item, str) and item.lower().endswith('.pdf'):
                return item
        return None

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

    def _convert_pdf_to_markdown(self, pdf_path: Path) -> str:
        try:
            import opendataloader_pdf
        except ImportError as exc:
            raise RuntimeError(
                '未安装 opendataloader-pdf，请在模型服务运行环境中执行: pip install opendataloader-pdf'
            ) from exc

        work_dir = Path(tempfile.mkdtemp(prefix='pdf2md_', dir=str(Path(self.MODEL_DIR) / 'pdf2md_output')))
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
            return md_path.read_text(encoding='utf-8')
        finally:
            shutil.rmtree(work_dir, ignore_errors=True)

    def predict(self, tasks: List[Dict], context: Optional[Dict] = None, **kwargs) -> ModelResponse:
        from_name, to_name, value_key, result_type = self._pick_io_tags()
        predictions = []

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
                markdown = self._convert_pdf_to_markdown(pdf_path)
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

            if result_type == 'textarea':
                value_payload = {'text': [markdown]}
            else:
                value_payload = {'text': markdown}

            predictions.append(
                {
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
            )

        return ModelResponse(predictions=predictions, model_version=self.get('model_version'))

    def fit(self, event, data, **kwargs):
        logger.info('PDF 转换服务不支持训练，忽略 fit event=%s', event)
