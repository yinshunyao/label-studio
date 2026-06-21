import json

from django.test import Client, TestCase

from organizations.models import Organization, OrganizationMember
from projects.models import Project
from tasks.choices import TaskStatusChoices
from tasks.models import Task
from users.models import Role
from users.models import User


class TestQualityCheckEntryDataList(TestCase):
    def setUp(self):
        admin = User.objects.create_user(email='admin@example.com', password='pass')
        self.org = Organization.create_organization(title='qc-org', created_by=admin)

        self.user = User.objects.create_user(email='qc@example.com', password='pass', active_organization=self.org)
        OrganizationMember.objects.create(user=self.user, organization=self.org)

        qc_role, _ = Role.objects.get_or_create(code='quality_inspector', defaults={'name': '质检员', 'role_type': 'system'})
        self.user.role = qc_role
        self.user.active_organization = self.org
        self.user.save(update_fields=['role', 'active_organization'])

        self.client = Client()
        self.client.force_login(self.user)

        self.project = Project.objects.create(
            title='qc entry',
            organization=self.org,
            created_by=admin,
            is_published=True,
            task_config={},
        )
        self.task = Task.objects.create(project=self.project, task_status=TaskStatusChoices.COMPLETED, data={})

    def test_single_quality_check_denied_without_entry_for_completed_task(self):
        resp = self.client.post(
            f'/api/tasks-center/{self.project.id}/files/{self.task.id}/quality-check/',
            data=json.dumps({'action': 'approve', 'has_modification': False}),
            content_type='application/json',
        )
        self.assertEqual(resp.status_code, 400)

    def test_single_quality_check_allowed_with_entry_data_list_for_completed_task(self):
        resp = self.client.post(
            f'/api/tasks-center/{self.project.id}/files/{self.task.id}/quality-check/?entry=data_list',
            data=json.dumps({'action': 'approve', 'has_modification': False}),
            content_type='application/json',
        )
        self.assertEqual(resp.status_code, 200)

    def test_batch_quality_check_allowed_with_entry_data_list_for_mixed_statuses(self):
        t2 = Task.objects.create(project=self.project, task_status=TaskStatusChoices.ANNOTATING, data={})
        resp = self.client.post(
            f'/api/tasks-center/{self.project.id}/files/batch-quality-check/?entry=data_list',
            data=json.dumps({'action': 'approve_all', 'task_ids': [self.task.id, t2.id]}),
            content_type='application/json',
        )
        self.assertEqual(resp.status_code, 200)

