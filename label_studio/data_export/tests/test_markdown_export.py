"""Markdown export format tests."""
import io
import os
import tempfile
import zipfile
from unittest.mock import patch

from django.test import SimpleTestCase, tag
from rest_framework.test import APITestCase

from data_export.markdown_export import (
    MD_EXPORT_FORMAT_NAME,
    pack_markdown_export_zip,
    project_supports_md_export,
    resolve_annotator_markdown,
    resolve_pre_annotation_markdown,
)
from data_export.models import DataExport
from datasets.models import Dataset
from projects.tests.factories import ProjectFactory


class TestMarkdownExportHelpers(SimpleTestCase):
    def test_resolve_pre_annotation_markdown_from_task_data(self):
        label_config = '<Text name="markdown_source" value="$markdown_text" markdownEditor="true" />'
        task = {
            'id': 1,
            'data': {'markdown_text': '# Hello'},
            'annotations': [],
        }
        assert resolve_pre_annotation_markdown(task, label_config) == '# Hello'

    def test_resolve_annotator_markdown_from_annotation(self):
        label_config = (
            '<Text name="markdown_source" value="$markdown_text" markdownEditor="true" />'
            '<TextArea name="markdown_body" toName="markdown_source" />'
        )
        annotation = {
            'id': 99,
            'completed_by': {'id': 5, 'username': 'bz1', 'email': 'bz1@test.com', 'first_name': '标注员1'},
            'result': [
                {
                    'type': 'textarea',
                    'from_name': 'markdown_body',
                    'to_name': 'markdown_source',
                    'value': {'text': ['final body']},
                }
            ],
        }
        assert resolve_annotator_markdown(annotation, label_config) == 'final body'


@tag('data_export')
class TestMarkdownExportFormats(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.project = ProjectFactory(
            label_config=(
                '<View>'
                '<Pdf name="pdf" value="$pdf"/>'
                '<Text name="markdown_source" value="$markdown_text" markdownEditor="true" />'
                '</View>'
            )
        )
        cls.user = cls.project.created_by

    def test_get_export_formats_includes_md_for_markdown_project(self):
        formats = DataExport.get_export_formats(self.project)
        names = [item['name'] for item in formats]
        assert MD_EXPORT_FORMAT_NAME in names

    def test_get_export_formats_excludes_md_for_plain_image_project(self):
        image_project = ProjectFactory(
            label_config='<View><Image name="image" value="$image"/></View>'
        )
        formats = DataExport.get_export_formats(image_project)
        names = [item['name'] for item in formats]
        assert MD_EXPORT_FORMAT_NAME not in names

    def test_project_supports_md_export_by_label_config(self):
        assert project_supports_md_export(self.project) is True


@tag('data_export')
class TestMarkdownExportZip(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.project = ProjectFactory(
            label_config=(
                '<View>'
                '<Text name="markdown_source" value="$markdown_text" markdownEditor="true" />'
                '</View>'
            )
        )
        cls.user = cls.project.created_by

    def test_pack_markdown_export_zip_writes_samples(self):
        with tempfile.TemporaryDirectory() as tmp_dir:
            attachment_path = os.path.join(tmp_dir, 'figure.png')
            with open(attachment_path, 'wb') as handle:
                handle.write(b'png-bytes')

            tasks = [
                {
                    'id': 11,
                    'data': {
                        'markdown_text': '![fig](figure.png)',
                        'markdown_attachments': [attachment_path],
                    },
                    'annotations': [],
                }
            ]

            output_dir = os.path.join(tmp_dir, 'out')
            os.makedirs(output_dir, exist_ok=True)
            zip_path = pack_markdown_export_zip(self.project, tasks, output_dir)

            assert os.path.isfile(zip_path)
            assert os.path.getsize(zip_path) > 0
            with zipfile.ZipFile(zip_path, 'r') as archive:
                names = archive.namelist()
                assert any('预标注结果/' in name and name.endswith('content.md') for name in names)
                assert any('预标注结果/' in name and '/attachments/' in name and name.endswith('figure.png') for name in names)
                md_name = next(name for name in names if name.endswith('content.md'))
                content = archive.read(md_name).decode('utf-8')
                assert 'attachments/figure.png' in content

    def test_pack_markdown_export_zip_writes_annotator_folder(self):
        label_config = (
            '<View>'
            '<Text name="markdown_source" value="$markdown_text" markdownEditor="true" />'
            '<TextArea name="markdown_body" toName="markdown_source" />'
            '</View>'
        )
        self.project.label_config = label_config
        self.project.save(update_fields=['label_config'])

        with tempfile.TemporaryDirectory() as tmp_dir:
            tasks = [
                {
                    'id': 12,
                    'data': {'markdown_text': 'pre-annotate body'},
                    'annotations': [
                        {
                            'id': 1,
                            'completed_by': {
                                'id': 5,
                                'username': 'bz1',
                                'email': 'bz1@test.com',
                                'first_name': '标注员1',
                            },
                            'result': [
                                {
                                    'type': 'textarea',
                                    'from_name': 'markdown_body',
                                    'to_name': 'markdown_source',
                                    'value': {'text': ['annotator body']},
                                }
                            ],
                        }
                    ],
                }
            ]

            output_dir = os.path.join(tmp_dir, 'out')
            os.makedirs(output_dir, exist_ok=True)
            zip_path = pack_markdown_export_zip(self.project, tasks, output_dir)

            with zipfile.ZipFile(zip_path, 'r') as archive:
                names = archive.namelist()
                assert any(name.startswith('预标注结果/task_12/') for name in names)
                assert any(name.startswith('标注结果/task_12/bz1/') for name in names)
                pre_md = next(
                    n for n in names if n.startswith('预标注结果/task_12/') and n.endswith('content.md')
                )
                ann_md = next(n for n in names if n.startswith('标注结果/task_12/bz1/') and n.endswith('content.md'))
                assert 'pre-annotate body' in archive.read(pre_md).decode('utf-8')
                assert 'annotator body' in archive.read(ann_md).decode('utf-8')

    def test_generate_export_file_md_returns_zip(self):
        with tempfile.TemporaryDirectory() as tmp_dir:
            attachment_path = os.path.join(tmp_dir, 'photo.jpg')
            with open(attachment_path, 'wb') as handle:
                handle.write(b'jpg-bytes')

            tasks = [
                {
                    'id': 21,
                    'data': {
                        'markdown_text': 'sample text',
                        'markdown_attachments': [attachment_path],
                    },
                    'annotations': [],
                }
            ]

            export_file, content_type, filename = DataExport.generate_export_file(
                self.project,
                tasks,
                'MD',
                False,
                {},
            )
            try:
                assert content_type == 'application/zip'
                assert filename.endswith('.zip')
                payload = export_file.read()
                assert payload[:2] == b'PK'
            finally:
                export_file.close()


@tag('datasets')
class TestDatasetMarkdownExportTraining(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.project = ProjectFactory(
            label_config=(
                '<View>'
                '<Text name="markdown_source" value="$markdown_text" markdownEditor="true" />'
                '</View>'
            )
        )
        cls.user = cls.project.created_by

    @patch('data_export.models.DataExport.generate_export_file')
    def test_export_training_md_download_is_zip(self, mock_generate):
        dataset = Dataset.objects.create(
            name='ds-md-export',
            source_type=Dataset.SourceType.ANNOTATION_TASK,
            created_by=self.user,
            status=Dataset.GenerateStatus.PUBLISHED,
            source_project=self.project,
        )
        mock_generate.return_value = (
            io.BytesIO(b'PK\x03\x04'),
            'application/zip',
            'project-1-at-md.zip',
        )

        from tasks.models import Task

        Task.objects.create(
            project=self.project,
            data={'markdown_text': '# doc'},
            quality_result=8,
        )

        self.client.force_authenticate(user=self.user)
        response = self.client.get(
            f'/api/datasets/{dataset.id}/export-training/',
            {'exportType': 'MD'},
        )
        assert response.status_code == 200
        disposition = response.get('Content-Disposition') or ''
        custom_name = response.get('filename') or ''
        assert '.zip' in disposition or custom_name.endswith('.zip')
        mock_generate.assert_called_once()
        assert mock_generate.call_args[0][2] == 'MD'
