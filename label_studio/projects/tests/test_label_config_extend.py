from django.test import TestCase

from projects.label_config_extend import (
    collect_label_names_from_prediction_results,
    extend_project_labels,
)
from projects.models import Project


class TestLabelConfigExtend(TestCase):
    def test_collect_label_names_from_prediction_results(self):
        results = [
            {
                'from_name': 'choice',
                'to_name': 'image',
                'type': 'choices',
                'value': {'choices': ['甲虫', '飞蛾']},
            },
            {
                'from_name': 'label',
                'to_name': 'image',
                'type': 'rectanglelabels',
                'value': {'rectanglelabels': ['person']},
            },
        ]
        names = collect_label_names_from_prediction_results(results)
        self.assertEqual(names, {'甲虫', '飞蛾', 'person'})

    def test_extend_project_labels_appends_to_config(self):
        project = Project.objects.create(
            title='test',
            label_config="""<View>
  <RectangleLabels name="label" toName="image">
    <Label value="已有" background="#111111"/>
  </RectangleLabels>
  <Image name="image" value="$image"/>
</View>""",
            task_config={'labels': [{'value': '已有', 'background': '#111111'}]},
        )
        added = extend_project_labels(project, ['已有', 'person'])
        self.assertEqual(added, ['person'])
        project.refresh_from_db()
        self.assertIn('person', project.label_config)
        self.assertIn('已有', project.label_config)
        values = [x['value'] for x in project.task_config.get('labels') or []]
        self.assertIn('person', values)
        self.assertIn('已有', values)

    def test_extend_project_labels_choices_classification(self):
        project = Project.objects.create(
            title='classification',
            label_config="""<View>
  <Image name="image" value="$image"/>
  <Choices name="choice" toName="image" choice="single">
    <Choice value="已有"/>
  </Choices>
</View>""",
            task_config={'labels': [{'value': '已有', 'background': '#111111'}]},
        )
        added = extend_project_labels(project, ['飞蛾', '已有'])
        self.assertEqual(added, ['飞蛾'])
        project.refresh_from_db()
        self.assertIn('value="飞蛾"', project.label_config)
        from projects.tasks_center_api import _parse_classification_control

        control = _parse_classification_control(project.label_config, project=project)
        self.assertIn('飞蛾', control['labels'])
        self.assertIn('已有', control['labels'])
