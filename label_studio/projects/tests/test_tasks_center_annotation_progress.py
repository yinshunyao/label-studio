"""任务中心列表：标注进度与质检进度统计一致性（含子任务「已完成」）。"""

from django.test import TestCase
from rest_framework.test import APIClient

from organizations.models import Organization
from projects.models import Project
from projects.choices import ProjectStatusChoices
from tasks.choices import TaskStatusChoices
from tasks.models import Task
from users.models import User


class TestTasksCenterAnnotationProgress(TestCase):
    def setUp(self):
        self.org = Organization.objects.create(title='tc-ap-org')
        self.user = User.objects.create(email='tc-ap-user@example.com')
        self.user.set_password('pass')
        self.user.active_organization = self.org
        self.user.save()
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def test_annotation_progress_matches_quality_when_all_subtasks_completed(self):
        """子任务均为「已完成」且已写质检结果时，标注进度应与质检进度一致，不应为 0/total。"""
        project = Project.objects.create(
            title='all done',
            organization=self.org,
            created_by=self.user,
            is_published=True,
            task_config={},
            project_status=ProjectStatusChoices.COMPLETED,
        )
        for _ in range(2):
            Task.objects.create(
                project=project,
                task_status=TaskStatusChoices.COMPLETED,
                quality_result=9,
                data={},
            )

        resp = self.client.get('/api/tasks-center/')
        self.assertEqual(resp.status_code, 200)
        row = next(r for r in resp.data['results'] if r['id'] == project.id)
        self.assertEqual(row['total_tasks'], 2)
        self.assertEqual(row['annotation_progress'], 2)
        self.assertEqual(row['quality_progress'], 2)
