from django.test import TestCase

from projects.tasks_center_api import (
    _normalize_task_config_labels,
    append_labels_to_config,
)


class TestClassificationLabelHelpers(TestCase):
    def test_normalize_task_config_labels(self):
        raw = ['甲', {'value': '乙', 'background': '#fff'}, '甲']
        out = _normalize_task_config_labels(raw)
        self.assertEqual([x['value'] for x in out], ['甲', '乙'])

    def test_append_labels_to_config_keeps_existing(self):
        xml = """<View>
  <Choices name="choice" toName="image" choice="single">
    <Choice value="已有"/>
  </Choices>
  <Image name="image" value="$image"/>
</View>"""
        merged = append_labels_to_config(xml, [{'value': '新标签', 'background': '#aabbcc'}])
        self.assertIn('已有', merged)
        self.assertIn('新标签', merged)
        self.assertEqual(merged.count('value="已有"'), 1)

    def test_append_labels_to_config_skips_duplicate(self):
        xml = """<View>
  <Choices name="choice" toName="image" choice="single">
    <Choice value="甲"/>
  </Choices>
  <Image name="image" value="$image"/>
</View>"""
        merged = append_labels_to_config(xml, [{'value': '甲'}])
        self.assertEqual(merged.count('value="甲"'), 1)
