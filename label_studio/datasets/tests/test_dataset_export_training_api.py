"""数据集库「训练格式直接导出」接口回归测试。"""
import io
from unittest.mock import patch

from django.test import tag
from rest_framework.test import APITestCase

from data_export.models import DataExport
from datasets.models import Dataset
from projects.tests.factories import ProjectFactory


@tag('datasets')
class TestDatasetExportTrainingAPI(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.project = ProjectFactory()
        cls.user = cls.project.created_by

    def test_export_formats_requires_source_project(self):
        dataset = Dataset.objects.create(
            name='ds-no-project',
            source_type=Dataset.SourceType.ANNOTATION_TASK,
            created_by=self.user,
            status=Dataset.GenerateStatus.PUBLISHED,
            source_project=None,
        )
        self.client.force_authenticate(user=self.user)
        response = self.client.get(f'/api/datasets/{dataset.id}/export-formats/')
        assert response.status_code == 400
        assert '标注任务' in (response.json().get('detail') or '')

    def test_export_formats_returns_list_when_linked(self):
        dataset = Dataset.objects.create(
            name='ds-with-project',
            source_type=Dataset.SourceType.ANNOTATION_TASK,
            created_by=self.user,
            status=Dataset.GenerateStatus.PUBLISHED,
            source_project=self.project,
        )
        self.client.force_authenticate(user=self.user)
        response = self.client.get(f'/api/datasets/{dataset.id}/export-formats/')
        assert response.status_code == 200
        assert isinstance(response.json(), list)

    def test_export_training_400_when_no_qc_tasks(self):
        dataset = Dataset.objects.create(
            name='ds-export-empty',
            source_type=Dataset.SourceType.ANNOTATION_TASK,
            created_by=self.user,
            status=Dataset.GenerateStatus.PUBLISHED,
            source_project=self.project,
        )
        self.client.force_authenticate(user=self.user)
        response = self.client.get(
            f'/api/datasets/{dataset.id}/export-training/',
            {'exportType': 'JSON'},
        )
        assert response.status_code == 400
        assert '质检' in (response.json().get('detail') or '')

    def test_resolve_download_extension_json_without_generated_ext(self):
        assert DataExport.resolve_download_extension('JSON', 'application/', 'project-1-at-json') == '.json'
        assert DataExport.resolve_download_extension('JSON_MIN', None, 'project-1-at-json_min') == '.json'
        assert DataExport.resolve_download_extension('JSONL', 'application/x-ndjson', None) == '.jsonl'

    def test_export_formats_includes_jsonl(self):
        dataset = Dataset.objects.create(
            name='ds-jsonl-format',
            source_type=Dataset.SourceType.ANNOTATION_TASK,
            created_by=self.user,
            status=Dataset.GenerateStatus.PUBLISHED,
            source_project=self.project,
        )
        self.client.force_authenticate(user=self.user)
        response = self.client.get(f'/api/datasets/{dataset.id}/export-formats/')
        assert response.status_code == 200
        names = {item.get('name') for item in response.json()}
        assert 'JSONL' in names

    def test_resolve_download_extension_zip_content_type(self):
        assert DataExport.resolve_download_extension('YOLO', 'application/zip', 'project-1-at-yolo') == '.zip'

    @patch('data_export.models.DataExport.generate_export_file')
    def test_export_training_json_download_filename_has_json_suffix(self, mock_generate):
        dataset = Dataset.objects.create(
            name='ds-export-json',
            source_type=Dataset.SourceType.ANNOTATION_TASK,
            created_by=self.user,
            status=Dataset.GenerateStatus.PUBLISHED,
            source_project=self.project,
        )
        mock_generate.return_value = (
            io.BytesIO(b'[]'),
            'application/json',
            'project-1-at-2026-05-25-12-00-abc12345-json',
        )

        from tasks.models import Task

        Task.objects.create(project=self.project, data={'image': 'a.jpg'}, quality_result=8)

        self.client.force_authenticate(user=self.user)
        response = self.client.get(
            f'/api/datasets/{dataset.id}/export-training/',
            {'exportType': 'JSON'},
        )
        assert response.status_code == 200
        disposition = response.get('Content-Disposition') or ''
        custom_name = response.get('filename') or ''
        assert '.json' in disposition or custom_name.endswith('.json')
