"""任务中心：标注员在整任务「质检中」时可见本人待整改子任务。"""

from django.test import TestCase
from rest_framework.test import APIClient

from organizations.models import Organization
from projects.choices import ProjectStatusChoices
from projects.models import Project, ProjectMember
from tasks.choices import TaskStatusChoices
from tasks.models import Annotation, Task
from users.models import Role, User


class TestTasksCenterAnnotatorQcCorrectionVisibility(TestCase):
    def setUp(self):
        self.org = Organization.objects.create(title='tc-acv-org')
        self.role_ann, _ = Role.objects.get_or_create(
            code='annotator', defaults={'name': '标注员', 'role_type': 'system'}
        )
        self.user = User.objects.create(email='tc-acv-ann@example.com', role=self.role_ann)
        self.user.set_password('pass')
        self.user.active_organization = self.org
        self.user.save()
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def test_annotator_sees_project_in_qc_when_my_correction_tasks_exist(self):
        """质检中整任务 + 整改中子任务 + 当前用户标注 → 出现在任务中心且 has_correction_tasks>0。"""
        project = Project.objects.create(
            title='qc correction',
            organization=self.org,
            created_by=self.user,
            is_published=True,
            task_config={},
            project_status=ProjectStatusChoices.QUALITY_CHECKING,
        )
        ProjectMember.objects.create(user=self.user, project=project, enabled=True)
        task = Task.objects.create(
            project=project,
            task_status=TaskStatusChoices.CORRECTION,
            data={'image': 'x'},
        )
        Annotation.objects.create(
            task=task,
            project=project,
            completed_by=self.user,
            result=[],
            was_cancelled=False,
        )

        resp = self.client.get('/api/tasks-center/')
        self.assertEqual(resp.status_code, 200)
        ids = [r['id'] for r in resp.data['results']]
        self.assertIn(project.id, ids)
        row = next(r for r in resp.data['results'] if r['id'] == project.id)
        self.assertGreater(row.get('has_correction_tasks', 0), 0)

    def test_annotator_not_sees_qc_without_my_correction(self):
        """质检中但整改子任务仅他人标注 → 不出现在标注员默认列表。"""
        other = User.objects.create(email='tc-acv-other@example.com', role=self.role_ann)
        other.active_organization = self.org
        other.save()

        project = Project.objects.create(
            title='qc other only',
            organization=self.org,
            created_by=other,
            is_published=True,
            task_config={},
            project_status=ProjectStatusChoices.QUALITY_CHECKING,
        )
        ProjectMember.objects.create(user=self.user, project=project, enabled=True)
        task = Task.objects.create(
            project=project,
            task_status=TaskStatusChoices.CORRECTION,
            data={'image': 'y'},
        )
        Annotation.objects.create(
            task=task,
            project=project,
            completed_by=other,
            result=[],
            was_cancelled=False,
        )

        resp = self.client.get('/api/tasks-center/')
        self.assertEqual(resp.status_code, 200)
        ids = [r['id'] for r in resp.data['results']]
        self.assertNotIn(project.id, ids)
