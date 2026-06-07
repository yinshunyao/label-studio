"""卡片标注视图批次锁定。"""

from datetime import timedelta

from django.test import TestCase
from django.utils.timezone import now

from data_manager.grid_batch_lock import (
    acquire_grid_batch_locks,
    filter_exclude_others_grid_locks,
    is_parallel_annotation_project,
    release_grid_batch_locks,
)
from organizations.models import Organization
from projects.models import Project
from tasks.models import Task, TaskLock
from users.models import Role, User


class TestGridBatchLock(TestCase):
    def setUp(self):
        self.org = Organization.objects.create(title='grid-lock-org')
        self.role_ann, _ = Role.objects.get_or_create(
            code='annotator', defaults={'name': '标注员', 'role_type': 'system'}
        )
        self.user_a = User.objects.create(email='grid-lock-a@example.com', role=self.role_ann)
        self.user_a.active_organization = self.org
        self.user_a.save()
        self.user_b = User.objects.create(email='grid-lock-b@example.com', role=self.role_ann)
        self.user_b.active_organization = self.org
        self.user_b.save()
        self.project = Project.objects.create(
            title='parallel project',
            organization=self.org,
            created_by=self.user_a,
            is_published=True,
            task_config={'annotator_count_per_task': 2},
            maximum_annotations=2,
        )
        self.task1 = Task.objects.create(project=self.project, data={'image': 'a'})
        self.task2 = Task.objects.create(project=self.project, data={'image': 'b'})

    def test_parallel_mode_detection(self):
        self.assertTrue(is_parallel_annotation_project(self.project))
        single = Project.objects.create(
            title='single',
            organization=self.org,
            created_by=self.user_a,
            task_config={'annotator_count_per_task': 1},
        )
        self.assertFalse(is_parallel_annotation_project(single))

    def test_acquire_and_exclude_others(self):
        result = acquire_grid_batch_locks(self.project, self.user_a, [self.task1.id])
        self.assertEqual(result['acquired'], [self.task1.id])

        qs = Task.objects.filter(project=self.project)
        visible_b = filter_exclude_others_grid_locks(qs, self.user_b, self.project)
        self.assertNotIn(self.task1.id, set(visible_b.values_list('id', flat=True)))

        visible_a = filter_exclude_others_grid_locks(qs, self.user_a, self.project)
        self.assertIn(self.task1.id, set(visible_a.values_list('id', flat=True)))

    def test_release_on_submit_flow(self):
        acquire_grid_batch_locks(self.project, self.user_a, [self.task1.id, self.task2.id])
        release_grid_batch_locks(self.project, self.user_a, [self.task1.id])
        self.assertFalse(
            TaskLock.objects.filter(task=self.task1, user=self.user_a, expire_at__gt=now()).exists()
        )
        self.assertTrue(
            TaskLock.objects.filter(task=self.task2, user=self.user_a, expire_at__gt=now()).exists()
        )

    def test_expired_lock_not_excluded(self):
        TaskLock.objects.create(
            task=self.task1,
            user=self.user_a,
            expire_at=now() - timedelta(minutes=1),
        )
        qs = Task.objects.filter(project=self.project)
        visible_b = filter_exclude_others_grid_locks(qs, self.user_b, self.project)
        self.assertIn(self.task1.id, set(visible_b.values_list('id', flat=True)))
