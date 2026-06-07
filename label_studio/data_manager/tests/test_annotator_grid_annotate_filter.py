"""标注视图：标注员子任务列表过滤。"""

from django.test import TestCase

from data_manager.functions import filter_annotator_grid_annotate_tasks
from organizations.models import Organization
from projects.models import Project
from tasks.choices import TaskStatusChoices
from tasks.models import Annotation, Task
from users.models import Role, User


class TestAnnotatorGridAnnotateFilter(TestCase):
    def setUp(self):
        self.org = Organization.objects.create(title='dm-agaf-org')
        self.role_ann, _ = Role.objects.get_or_create(
            code='annotator', defaults={'name': '标注员', 'role_type': 'system'}
        )
        self.user = User.objects.create(email='dm-agaf@example.com', role=self.role_ann)
        self.user.active_organization = self.org
        self.user.save()
        self.other = User.objects.create(email='dm-agaf-other@example.com', role=self.role_ann)
        self.other.active_organization = self.org
        self.other.save()
        self.project = Project.objects.create(
            title='filter project',
            organization=self.org,
            created_by=self.user,
            is_published=True,
            task_config={},
        )

    def test_includes_pending_annotating_and_my_correction(self):
        pending = Task.objects.create(
            project=self.project,
            task_status=TaskStatusChoices.ANNOTATING,
            data={'image': 'a'},
        )
        submitted = Task.objects.create(
            project=self.project,
            task_status=TaskStatusChoices.ANNOTATING,
            data={'image': 'b'},
        )
        Annotation.objects.create(
            task=submitted,
            project=self.project,
            completed_by=self.user,
            result=[{'type': 'choices', 'value': {'choices': ['x']}}],
            was_cancelled=False,
        )
        in_qc = Task.objects.create(
            project=self.project,
            task_status=TaskStatusChoices.QUALITY_CHECKING,
            data={'image': 'c'},
        )
        my_correction = Task.objects.create(
            project=self.project,
            task_status=TaskStatusChoices.CORRECTION,
            data={'image': 'd'},
        )
        Annotation.objects.create(
            task=my_correction,
            project=self.project,
            completed_by=self.user,
            result=[],
            was_cancelled=False,
        )
        others_correction = Task.objects.create(
            project=self.project,
            task_status=TaskStatusChoices.CORRECTION,
            data={'image': 'e'},
        )
        Annotation.objects.create(
            task=others_correction,
            project=self.project,
            completed_by=self.other,
            result=[],
            was_cancelled=False,
        )

        qs = filter_annotator_grid_annotate_tasks(Task.objects.filter(project=self.project), self.user)
        ids = set(qs.values_list('id', flat=True))

        self.assertEqual(ids, {pending.id, my_correction.id})
        self.assertNotIn(submitted.id, ids)
        self.assertNotIn(in_qc.id, ids)
        self.assertNotIn(others_correction.id, ids)
