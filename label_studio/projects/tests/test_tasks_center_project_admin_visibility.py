"""任务中心：项目管理员（general_admin）仅可见本人创建的任务。"""

from django.test import TestCase
from rest_framework.test import APIClient

from organizations.models import Organization
from projects.choices import ProjectStatusChoices
from projects.models import Project
from users.models import Role, User


class TestTasksCenterProjectAdminVisibility(TestCase):
    def setUp(self):
        self.org = Organization.objects.create(title='tc-pa-org')
        self.role_pa, _ = Role.objects.get_or_create(
            code='general_admin',
            defaults={'name': '项目管理员', 'role_type': 'system'},
        )
        self.role_admin, _ = Role.objects.get_or_create(
            code='admin',
            defaults={'name': '管理员', 'role_type': 'system'},
        )
        self.project_admin = User.objects.create(
            email='tc-pa-user@example.com',
            role=self.role_pa,
        )
        self.project_admin.set_password('pass')
        self.project_admin.active_organization = self.org
        self.project_admin.save()

        self.org_admin = User.objects.create(
            email='tc-pa-admin@example.com',
            role=self.role_admin,
        )
        self.org_admin.active_organization = self.org
        self.org_admin.save()

        self.own_project = Project.objects.create(
            title='own by project admin',
            organization=self.org,
            created_by=self.project_admin,
            is_published=True,
            task_config={},
            project_status=ProjectStatusChoices.ANNOTATING,
        )
        self.other_project = Project.objects.create(
            title='own by org admin',
            organization=self.org,
            created_by=self.org_admin,
            is_published=True,
            task_config={},
            project_status=ProjectStatusChoices.ANNOTATING,
        )

        self.client = APIClient()
        self.client.force_authenticate(user=self.project_admin)

    def test_project_admin_list_only_own_tasks(self):
        resp = self.client.get('/api/tasks-center/')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data.get('user_role'), 'general_admin')
        ids = [r['id'] for r in resp.data['results']]
        self.assertIn(self.own_project.id, ids)
        self.assertNotIn(self.other_project.id, ids)

    def test_project_admin_cannot_retrieve_other_task_config(self):
        resp = self.client.get(f'/api/tasks-center/config/{self.other_project.id}/retrieve/')
        self.assertEqual(resp.status_code, 403)

    def test_project_admin_can_retrieve_own_task_config(self):
        resp = self.client.get(f'/api/tasks-center/config/{self.own_project.id}/retrieve/')
        self.assertEqual(resp.status_code, 200)
