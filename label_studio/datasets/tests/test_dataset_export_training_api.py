"""数据集库「训练格式直接导出」接口回归测试。"""
from django.test import tag
from rest_framework.test import APITestCase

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
