"""项目管理员：数据源、数据集、模型服务按 created_by 隔离；不可访问系统模板 API。"""

from django.test import TestCase
from rest_framework.test import APIClient

from data_sources.models import DataSource
from datasets.models import Dataset
from model_services.models import ModelService
from organizations.models import Organization
from users.models import Role, User


class TestProjectAdminResourceVisibility(TestCase):
    def setUp(self):
        self.org = Organization.objects.create(title='pa-res-org')
        self.role_pa, _ = Role.objects.get_or_create(
            code='general_admin',
            defaults={'name': '项目管理员', 'role_type': 'system'},
        )
        self.role_admin, _ = Role.objects.get_or_create(
            code='admin',
            defaults={'name': '管理员', 'role_type': 'system'},
        )
        self.pa_a = User.objects.create(email='pa-a@example.com', role=self.role_pa)
        self.pa_a.active_organization = self.org
        self.pa_a.save()
        self.pa_b = User.objects.create(email='pa-b@example.com', role=self.role_pa)
        self.pa_b.active_organization = self.org
        self.pa_b.save()
        self.org_admin = User.objects.create(email='pa-org-admin@example.com', role=self.role_admin)
        self.org_admin.active_organization = self.org
        self.org_admin.save()

        self.ds_a = DataSource.objects.create(
            name='ds-a',
            code='ds-code-a',
            category='image',
            data_structure='media',
            storage_type='local',
            created_by=self.pa_a,
        )
        self.ds_b = DataSource.objects.create(
            name='ds-b',
            code='ds-code-b',
            category='image',
            data_structure='media',
            storage_type='local',
            created_by=self.pa_b,
        )

        self.dataset_a = Dataset.objects.create(
            name='dataset-a',
            source_type=Dataset.SourceType.OFFLINE_DATASET,
            created_by=self.pa_a,
        )
        self.dataset_b = Dataset.objects.create(
            name='dataset-b',
            source_type=Dataset.SourceType.OFFLINE_DATASET,
            created_by=self.pa_b,
        )

        self.svc_a = ModelService.objects.create(
            name='svc-a',
            organization=self.org,
            created_by=self.pa_a,
        )
        self.svc_b = ModelService.objects.create(
            name='svc-b',
            organization=self.org,
            created_by=self.pa_b,
        )

        self.client = APIClient()
        self.client.force_authenticate(user=self.pa_a)

    @staticmethod
    def _list_ids(resp):
        data = resp.data
        if isinstance(data, dict) and 'results' in data:
            items = data['results']
        elif isinstance(data, list):
            items = data
        else:
            items = []
        return [item['id'] for item in items]

    def test_data_source_list_only_own(self):
        resp = self.client.get('/api/data-sources/sources/')
        self.assertEqual(resp.status_code, 200)
        ids = self._list_ids(resp)
        self.assertIn(self.ds_a.id, ids)
        self.assertNotIn(self.ds_b.id, ids)

    def test_dataset_list_only_own(self):
        resp = self.client.get('/api/datasets/')
        self.assertEqual(resp.status_code, 200)
        ids = self._list_ids(resp)
        self.assertIn(self.dataset_a.id, ids)
        self.assertNotIn(self.dataset_b.id, ids)

    def test_model_service_list_only_own(self):
        resp = self.client.get('/api/model-services/')
        self.assertEqual(resp.status_code, 200)
        ids = [item['id'] for item in resp.data]
        self.assertIn(self.svc_a.id, ids)
        self.assertNotIn(self.svc_b.id, ids)

    def test_project_admin_cannot_access_system_templates(self):
        resp = self.client.get('/api/tasks-center/system-templates/')
        self.assertEqual(resp.status_code, 403)

    def test_org_admin_sees_all_data_sources(self):
        client = APIClient()
        client.force_authenticate(user=self.org_admin)
        resp = client.get('/api/data-sources/sources/')
        self.assertEqual(resp.status_code, 200)
        ids = self._list_ids(resp)
        self.assertIn(self.ds_a.id, ids)
        self.assertIn(self.ds_b.id, ids)
