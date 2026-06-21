"""标注视图 API：标注员仅见标注中/整改中子任务。"""

from django.test import TestCase
from rest_framework.test import APIClient

from data_manager.models import View
from organizations.models import Organization, OrganizationMember
from projects.models import Project
from tasks.choices import TaskStatusChoices
from tasks.models import Annotation, Task
from users.models import Role, User


class TestAnnotatorGridAnnotateAPI(TestCase):
    def setUp(self):
        self.org = Organization.objects.create(title='dm-agaa-org')
        self.role_ann, _ = Role.objects.get_or_create(
            code='annotator', defaults={'name': '标注员', 'role_type': 'system'}
        )
        self.user = User.objects.create(email='dm-agaa@example.com', role=self.role_ann)
        self.user.active_organization = self.org
        self.user.save()
        OrganizationMember.objects.create(user=self.user, organization=self.org)
        self.project = Project.objects.create(
            title='api filter project',
            organization=self.org,
            created_by=self.user,
            is_published=True,
            task_config={},
        )
        self.view = View.objects.create(project=self.project, data={'type': 'list'})
        self.pending = Task.objects.create(
            project=self.project,
            task_status=TaskStatusChoices.ANNOTATING,
            data={'image': 'a'},
        )
        Task.objects.create(
            project=self.project,
            task_status=TaskStatusChoices.QUALITY_CHECKING,
            data={'image': 'qc'},
        )
        self.my_correction = Task.objects.create(
            project=self.project,
            task_status=TaskStatusChoices.CORRECTION,
            data={'image': 'c'},
        )
        Annotation.objects.create(
            task=self.my_correction,
            project=self.project,
            completed_by=self.user,
            result=[],
            was_cancelled=False,
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def test_grid_annotate_mode_excludes_quality_checking(self):
        resp = self.client.get(
            f'/api/tasks?view={self.view.id}&project={self.project.id}&grid_annotate_mode=1'
        )
        self.assertEqual(resp.status_code, 200)
        ids = {t['id'] for t in resp.json()['tasks']}
        self.assertIn(self.pending.id, ids)
        self.assertIn(self.my_correction.id, ids)
        self.assertEqual(len(ids), 2)

    def test_browse_mode_includes_quality_checking(self):
        resp = self.client.get(f'/api/tasks?view={self.view.id}&project={self.project.id}')
        self.assertEqual(resp.status_code, 200)
        ids = {t['id'] for t in resp.json()['tasks']}
        self.assertEqual(len(ids), 3)
