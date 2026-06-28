from dataclasses import dataclass
from unittest.mock import patch

from django.test import SimpleTestCase

from projects.tasks import build_task_data_from_file


@dataclass
class _DummyDataSource:
    id: int = 0
    storage_type: str = 'local'
    category: str = ''
    data_structure: str = 'media'

    def get_decrypted_config(self):
        return {}


class TestTaskDataMediaMapping(SimpleTestCase):
    def test_build_task_data_adds_audio_key_for_audio_file(self):
        data_source = _DummyDataSource(category='audio')
        file_info = {
            'relative_path': 'local-storage://已验证数据集/数据堂四川方言.wav',
            'file_type': 'wav',
        }

        task_data = build_task_data_from_file(project=None, file_info=file_info, data_source=data_source)

        self.assertEqual(task_data['data_file'], file_info['relative_path'])
        self.assertEqual(task_data['audio'], file_info['relative_path'])

    def test_build_task_data_adds_image_key_by_extension_when_category_missing(self):
        data_source = _DummyDataSource(category='')
        file_info = {
            'relative_path': 'local-storage://images/demo.jpg',
            'file_type': '',
        }

        task_data = build_task_data_from_file(project=None, file_info=file_info, data_source=data_source)

        self.assertEqual(task_data['data_file'], file_info['relative_path'])
        self.assertEqual(task_data['image'], file_info['relative_path'])

    def test_build_task_data_adds_video_key_for_video_category(self):
        data_source = _DummyDataSource(category='video')
        file_info = {
            'relative_path': 'local-storage://videos/sample.bin',
            'file_type': 'bin',
        }

        task_data = build_task_data_from_file(project=None, file_info=file_info, data_source=data_source)

        self.assertEqual(task_data['data_file'], file_info['relative_path'])
        self.assertEqual(task_data['video'], file_info['relative_path'])

    def test_build_task_data_media_structure_prefers_video_suffix_over_category(self):
        data_source = _DummyDataSource(category='image', data_structure='media')
        file_info = {
            'relative_path': 'local-storage://videos/sample.mp4',
            'file_type': 'mp4',
        }

        task_data = build_task_data_from_file(project=None, file_info=file_info, data_source=data_source)

        self.assertEqual(task_data['data_file'], file_info['relative_path'])
        self.assertEqual(task_data.get('video'), file_info['relative_path'])
        self.assertNotIn('image', task_data)

    def test_build_task_data_keeps_data_file_only_for_unknown_media(self):
        data_source = _DummyDataSource(category='text')
        file_info = {
            'relative_path': 'local-storage://docs/readme.txt',
            'file_type': 'txt',
        }

        task_data = build_task_data_from_file(project=None, file_info=file_info, data_source=data_source)

        self.assertEqual(task_data, {'data_file': file_info['relative_path']})

    def test_build_task_data_adds_time_series_keys_for_csv(self):
        data_source = _DummyDataSource(category='table', data_structure='time_series')
        file_info = {
            'relative_path': 'local-storage://time/series.csv',
            'file_type': 'csv',
        }

        task_data = build_task_data_from_file(project=None, file_info=file_info, data_source=data_source)

        self.assertEqual(task_data['data_file'], file_info['relative_path'])
        self.assertEqual(task_data['csv'], file_info['relative_path'])
        self.assertEqual(task_data['timeseriesUrl'], file_info['relative_path'])

    def test_build_task_data_adds_time_series_alias_for_jsonl(self):
        data_source = _DummyDataSource(category='table', data_structure='time_series_multi')
        file_info = {
            'relative_path': 'local-storage://time/series.jsonl',
            'file_type': 'jsonl',
        }

        task_data = build_task_data_from_file(project=None, file_info=file_info, data_source=data_source)

        self.assertEqual(task_data['data_file'], file_info['relative_path'])
        self.assertEqual(task_data['csv'], file_info['relative_path'])
        self.assertEqual(task_data['timeseriesUrl'], file_info['relative_path'])
        self.assertEqual(task_data['jsonl'], file_info['relative_path'])

    def test_build_task_data_adds_bim_model_key_for_bim_data_source(self):
        data_source = _DummyDataSource(category='point_cloud', data_structure='bim_model')
        file_info = {
            'relative_path': 'local-storage://bim/sample.ifc',
            'file_type': 'ifc',
        }

        task_data = build_task_data_from_file(project=None, file_info=file_info, data_source=data_source)

        self.assertEqual(task_data['data_file'], file_info['relative_path'])
        self.assertEqual(task_data['bim_model'], file_info['relative_path'])
        self.assertNotIn('point_cloud', task_data)

    def test_build_task_data_formats_client_time_series_path_as_local_storage(self):
        data_source = _DummyDataSource(id=9, storage_type='client', category='table', data_structure='time_series')
        file_info = {
            'relative_path': '已验证数据集/Kaggle店铺销量-oil.csv',
            'file_type': 'csv',
        }

        task_data = build_task_data_from_file(project=None, file_info=file_info, data_source=data_source)

        expected_path = 'local-storage://data-sources/9/已验证数据集/Kaggle店铺销量-oil.csv'
        self.assertEqual(task_data['data_file'], expected_path)
        self.assertEqual(task_data['csv'], expected_path)
        self.assertEqual(task_data['timeseriesUrl'], expected_path)

    @patch("projects.tasks.read_file")
    def test_build_task_data_parses_text_info_markdown_from_data_file(self, mock_read_file):
        mock_read_file.return_value = "# title\n\nhello"
        data_source = _DummyDataSource(id=9, storage_type='client', category='text', data_structure='text_info')
        file_info = {
            'relative_path': 'docs/readme.md',
            'file_type': 'md',
        }

        task_data = build_task_data_from_file(project=None, file_info=file_info, data_source=data_source)

        expected_path = 'local-storage://data-sources/9/docs/readme.md'
        self.assertEqual(task_data['data_file'], expected_path)
        self.assertEqual(task_data['text_render_type'], 'markdown')
        self.assertEqual(task_data['markdown_text'], "# title\n\nhello")
        self.assertEqual(task_data['text'], "# title\n\nhello")

    @patch("projects.tasks.read_file")
    def test_build_task_data_parses_text_info_converted_pdf_md(self, mock_read_file):
        mock_read_file.return_value = "# converted\n"
        data_source = _DummyDataSource(id=9, storage_type='client', category='text', data_structure='text_info')
        file_info = {
            'relative_path': 'local-storage://data-sources/9/converted/projects/1/demo01.md',
            'file_type': 'md',
            'text_info_converted': True,
            'source_pdf_relative_path': 'local-storage://data-sources/9/demo01.pdf',
            'markdown_attachment_paths': [
                'local-storage://data-sources/9/converted/projects/1/demo01_images/imageFile1.png',
            ],
        }

        task_data = build_task_data_from_file(project=None, file_info=file_info, data_source=data_source)

        self.assertTrue(task_data['text_info_converted'])
        self.assertEqual(task_data['text_render_type'], 'markdown')
        self.assertEqual(task_data['pdf'], 'local-storage://data-sources/9/demo01.pdf')
        self.assertEqual(task_data['data_file'], 'local-storage://data-sources/9/converted/projects/1/demo01.md')
        self.assertEqual(task_data['markdown_text'], "# converted\n")
        self.assertEqual(len(task_data['markdown_attachments']), 1)

    @patch("projects.tasks.read_file")
    def test_build_task_data_text_info_pdf_includes_data_source_id(self, mock_read_file):
        mock_read_file.return_value = ''
        data_source = _DummyDataSource(id=65, storage_type='client', category='text', data_structure='text_info')
        file_info = {
            'relative_path': 'local-storage://data-sources/65/demo.pdf',
            'file_type': 'pdf',
        }

        task_data = build_task_data_from_file(project=None, file_info=file_info, data_source=data_source)

        self.assertEqual(task_data['text_render_type'], 'pdf')
        self.assertEqual(task_data['text_info_data_source_id'], 65)
        self.assertEqual(task_data['text_info_storage_type'], 'client')
        self.assertEqual(task_data['pdf'], 'local-storage://data-sources/65/demo.pdf')

    @patch("projects.tasks.read_file")
    def test_build_task_data_parses_text_info_code_from_data_file(self, mock_read_file):
        mock_read_file.return_value = "print('ok')\n"
        data_source = _DummyDataSource(id=1, storage_type='local', category='text', data_structure='text_info')
        file_info = {
            'relative_path': 'local-storage://repo/demo.py',
            'file_type': 'py',
        }

        task_data = build_task_data_from_file(project=None, file_info=file_info, data_source=data_source)

        self.assertEqual(task_data['data_file'], 'local-storage://repo/demo.py')
        self.assertEqual(task_data['text_render_type'], 'code')
        self.assertEqual(task_data['code_language'], 'python')
        self.assertEqual(task_data['code_text'], "print('ok')\n")
