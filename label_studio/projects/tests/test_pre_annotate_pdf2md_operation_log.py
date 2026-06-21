"""pdf 转 md 预标注须写入子任务操作记录。"""

from django.test import TestCase

from organizations.models import Organization
from pre_annotate.worker import (
    _has_pdf2md_preannotation_output,
    _save_pre_annotation_result,
    _sync_pdf2md_preannotation_outputs,
)
from projects.models import Project
from tasks.models import Prediction, Task, TaskOperationLog
from users.models import User


PDF_MD_LABEL_CONFIG = """
<View>
  <Pdf name="source_pdf" value="$pdf" />
  <Text name="markdown_source" value="$markdown_text" markdownEditor="true" />
  <TextArea name="markdown_body" toName="markdown_source" editable="true" />
</View>
""".strip()


class TestPreAnnotatePdf2mdOperationLog(TestCase):
    def setUp(self):
        self.org = Organization.objects.create(title='pdf2md-oplog-org')
        self.pre_user = User.objects.create(
            email='pre_annotate@system.local',
            username='预标注员',
            first_name='预标注员',
        )
        self.pre_user.set_password('pass')
        self.pre_user.save()

        self.project = Project.objects.create(
            title='pdf2md oplog',
            organization=self.org,
            created_by=self.pre_user,
            is_published=True,
            label_config=PDF_MD_LABEL_CONFIG,
        )
        self.task = Task.objects.create(
            project=self.project,
            task_status='标注中',
            data={
                'pdf': 'local-storage://data-sources/1/demo.pdf',
                'text_info_data_source_id': 1,
            },
        )

    def test_has_pdf2md_preannotation_output(self):
        self.assertFalse(_has_pdf2md_preannotation_output(None))
        self.assertFalse(_has_pdf2md_preannotation_output({}))
        self.assertTrue(
            _has_pdf2md_preannotation_output({'markdown_text': '# title\n\nbody'})
        )

    def test_save_pre_annotation_with_pdf2md_meta_writes_operation_log(self):
        pdf2md_meta = {
            'markdown_text': '# converted\n\nhello',
            'text': '# converted\n\nhello',
            'text_render_type': 'markdown',
        }
        _save_pre_annotation_result(
            self.task,
            [],
            self.pre_user,
            self.project,
            pdf2md_meta=pdf2md_meta,
        )

        self.assertEqual(Prediction.objects.filter(task=self.task).count(), 1)
        log = TaskOperationLog.objects.filter(task=self.task).latest('id')
        self.assertEqual(log.action, 'annotation_pre_annotated')
        self.assertEqual(log.user_id, self.pre_user.id)
        self.assertTrue(log.extra_data.get('pdf2md'))
        self.assertEqual(log.extra_data.get('source'), 'pdf2md_pre_annotate')

    def test_sync_pdf2md_from_textarea_result_when_meta_missing(self):
        result = [
            {
                'from_name': 'markdown_body',
                'to_name': 'markdown_source',
                'type': 'textarea',
                'value': {'text': ['# legacy\n\nfrom textarea']},
            }
        ]
        _sync_pdf2md_preannotation_outputs(
            self.task,
            self.project,
            result=result,
            pdf2md_meta=None,
        )
        self.task.refresh_from_db()
        self.assertIn('# legacy', self.task.data.get('markdown_text', ''))
