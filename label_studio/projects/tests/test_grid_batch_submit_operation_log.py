"""卡片视图批量分类提交须写入子任务操作记录。"""

from django.test import TestCase

from organizations.models import Organization
from projects.models import Project
from projects.tasks_center_api import (
    _parse_classification_control,
    _submit_classification_for_task,
)
from tasks.models import Annotation, Task, TaskOperationLog
from users.models import Role, User


CLASSIFICATION_LABEL_CONFIG = """
<View>
  <Choices name="choice" toName="image" choice="single">
    <Choice value="稻飞虱"/>
  </Choices>
  <Image name="image" value="$image"/>
</View>
""".strip()


class TestGridBatchSubmitOperationLog(TestCase):
    def setUp(self):
        self.org = Organization.objects.create(title='grid-oplog-org')
        self.user = User.objects.create(email='annotator-grid@example.com')
        self.user.set_password('pass')
        annotator_role, _ = Role.objects.get_or_create(
            code='annotator',
            defaults={'name': '标注员', 'role_type': 'system'},
        )
        self.user.role = annotator_role
        self.user.active_organization = self.org
        self.user.save()

        self.project = Project.objects.create(
            title='grid batch oplog',
            organization=self.org,
            created_by=self.user,
            is_published=True,
            label_config=CLASSIFICATION_LABEL_CONFIG,
            task_config={'labels': [{'value': '稻飞虱'}]},
        )
        self.task = Task.objects.create(
            project=self.project,
            task_status='标注中',
            data={'image': 'local-storage://test.jpg'},
        )
        self.control = _parse_classification_control(
            self.project.label_config,
            project=self.project,
        )
        self.assertIsNotNone(self.control)

    def test_submit_classification_for_task_creates_operation_log(self):
        _submit_classification_for_task(
            self.task,
            self.project,
            self.user,
            ['稻飞虱'],
            self.control,
        )
        logs = TaskOperationLog.objects.filter(task=self.task, user=self.user)
        self.assertEqual(logs.count(), 1)
        self.assertEqual(logs.first().action, 'annotation_submitted')
        self.assertEqual(logs.first().extra_data.get('source'), 'grid_batch_submit')
        self.assertIn('annotation_id', logs.first().extra_data)

    def test_resubmit_writes_annotation_updated(self):
        _submit_classification_for_task(
            self.task,
            self.project,
            self.user,
            ['稻飞虱'],
            self.control,
        )
        TaskOperationLog.objects.filter(task=self.task).delete()

        _submit_classification_for_task(
            self.task,
            self.project,
            self.user,
            ['稻飞虱'],
            self.control,
        )
        self.assertTrue(
            Annotation.objects.filter(
                task=self.task,
                completed_by=self.user,
                was_cancelled=False,
            ).exists()
        )
        log = TaskOperationLog.objects.filter(task=self.task).latest('id')
        self.assertEqual(log.action, 'annotation_updated')
