from django.test import TestCase
from rest_framework.test import APIClient


class TestProjectQualityReportDataSourceFields(TestCase):
    def test_quality_report_returns_data_source_fields(self):
        """回归：审核报告接口头部信息应返回 data_source_* 字段（展示数据源/数据源类型）。"""
        from organizations.models import Organization
        from users.models import User
        from data_sources.models import DataSource
        from datasets.models import Dataset
        from projects.models import Project

        org = Organization.objects.create(title="org")
        user = User.objects.create(email="u@example.com")
        user.set_password("pass")
        user.active_organization = org
        user.save()

        api_client = APIClient()
        api_client.force_authenticate(user=user)

        ds = DataSource.objects.create(
            name="DS-1",
            code="ds_1",
            category=DataSource.DataCategory.TEXT,
            data_structure=DataSource.DataStructure.TEXT_INFO,
            group=DataSource.DataGroup.GENERAL,
            storage_type=DataSource.StorageType.LOCAL,
            connection_config={},
        )
        project = Project.objects.create(
            title="P1",
            organization=org,
            # 兼容：当前任务配置里 dataset_id 可能存的是 DataSource.id
            task_config={"dataset_id": ds.id},
            project_status="质检中",
        )

        resp = api_client.get(f"/api/projects/{project.id}/quality-report")
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertIn("project", data)
        proj = data["project"]

        self.assertEqual(proj.get("data_source_name"), "DS-1")
        self.assertEqual(proj.get("data_source_type"), DataSource.StorageType.LOCAL)
        self.assertTrue(proj.get("data_source_type_label"))

