import tempfile
from pathlib import Path
from unittest.mock import MagicMock, patch

from django.test import SimpleTestCase

from data_sources.pdf_conversion import (
    apply_task_text_info_pdf_conversion,
    get_task_file_conversion_config,
    should_convert_pdfs,
    should_convert_pdfs_for_task,
)


class DummyDataSource:
    id = 47
    storage_type = 'client'
    data_structure = 'text_info'


class TaskPdfConversionConfigTests(SimpleTestCase):
    def test_should_convert_pdfs_for_data_source_always_false(self):
        self.assertFalse(should_convert_pdfs(DummyDataSource()))

    def test_should_convert_pdfs_for_task_always_false(self):
        task_config = {
            'file_conversion_tool': 'opendataloader_pdf',
            'file_conversion_output_formats': ['markdown'],
        }
        self.assertFalse(should_convert_pdfs_for_task(task_config, DummyDataSource()))
        self.assertFalse(should_convert_pdfs_for_task({}, DummyDataSource()))

    def test_get_task_file_conversion_config(self):
        cfg = get_task_file_conversion_config(
            {
                'file_conversion_tool': 'opendataloader_pdf',
                'file_conversion_output_formats': ['markdown', 'json'],
            }
        )
        self.assertEqual(cfg['conversion_tool'], 'opendataloader_pdf')
        self.assertEqual(cfg['output_formats'], ['markdown', 'json'])


class ApplyTaskPdfConversionTests(SimpleTestCase):
    @patch('data_sources.pdf_conversion._resolve_pdf_abs_path')
    @patch('data_sources.pdf_conversion._conversion_output_dir')
    def test_merges_pdf_and_md_into_single_file_info(self, mock_output_dir, mock_resolve):
        tmpdir = Path(tempfile.mkdtemp())
        mock_output_dir.return_value = tmpdir
        pdf_path = tmpdir / 'demo01.pdf'
        pdf_path.write_bytes(b'%PDF-1.4')
        mock_resolve.return_value = pdf_path
        (tmpdir / 'demo01.md').write_text('# Title', encoding='utf-8')
        images_dir = tmpdir / 'demo01_images'
        images_dir.mkdir()
        (images_dir / 'imageFile1.png').write_bytes(b'png')

        mock_module = MagicMock()
        import sys

        sys.modules['opendataloader_pdf'] = mock_module

        file_infos = [
            {'relative_path': 'local-storage://data-sources/47/demo01.pdf', 'file_type': 'pdf', 'type': 'file'},
            {'relative_path': 'local-storage://data-sources/47/readme.txt', 'file_type': 'txt', 'type': 'file'},
        ]
        task_config = {
            'file_conversion_tool': 'opendataloader_pdf',
            'file_conversion_output_formats': ['markdown'],
        }

        try:
            result = apply_task_text_info_pdf_conversion(
                DummyDataSource(),
                file_infos,
                task_config,
                project_id=9,
            )
        finally:
            sys.modules.pop('opendataloader_pdf', None)

        self.assertEqual(len(result), 2)
        txt_item = next(item for item in result if item.get('file_type') == 'txt')
        self.assertEqual(txt_item['relative_path'], 'local-storage://data-sources/47/readme.txt')

        converted = next(item for item in result if item.get('text_info_converted'))
        self.assertIn('demo01.md', converted['relative_path'])
        self.assertEqual(
            converted['source_pdf_relative_path'],
            'local-storage://data-sources/47/demo01.pdf',
        )
        self.assertTrue(converted['markdown_attachment_paths'])
        mock_module.convert.assert_called_once()
