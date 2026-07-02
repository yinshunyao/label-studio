"""预标注置信度阈值：按 confidence_threshold_enabled 判定是否必填/生效。"""

from django.test import TestCase

from projects.preannotation_confidence import (
    task_config_applies_confidence_threshold,
    task_config_requires_confidence_threshold,
)


class TestTaskConfigConfidenceThresholdEnabled(TestCase):
    def test_disabled_preannotation(self):
        self.assertFalse(task_config_applies_confidence_threshold({'preannotation_enabled': False}))

    def test_enabled_flag_false(self):
        data = {
            'preannotation_enabled': True,
            'confidence_threshold_enabled': False,
            'confidence_threshold': 50,
        }
        self.assertFalse(task_config_applies_confidence_threshold(data))
        self.assertFalse(task_config_requires_confidence_threshold(data))

    def test_enabled_flag_true_requires_value(self):
        data = {
            'preannotation_enabled': True,
            'confidence_threshold_enabled': True,
            'confidence_threshold': 50,
        }
        self.assertTrue(task_config_applies_confidence_threshold(data))
        self.assertTrue(task_config_requires_confidence_threshold(data))

    def test_enabled_flag_true_without_value_still_applies(self):
        data = {
            'preannotation_enabled': True,
            'confidence_threshold_enabled': True,
            'confidence_threshold': None,
        }
        self.assertTrue(task_config_applies_confidence_threshold(data))
        self.assertTrue(task_config_requires_confidence_threshold(data))

    def test_legacy_task_with_threshold_value(self):
        data = {
            'preannotation_enabled': True,
            'confidence_threshold': 50,
        }
        self.assertTrue(task_config_applies_confidence_threshold(data))

    def test_new_task_without_threshold(self):
        data = {
            'preannotation_enabled': True,
            'confidence_threshold_enabled': False,
        }
        self.assertFalse(task_config_applies_confidence_threshold(data))

    def test_pdf2md_by_name_without_enabled(self):
        data = {
            'preannotation_enabled': True,
            'preannotation_llm_enabled': False,
            'preannotation_small_model_enabled': True,
            'confidence_threshold_enabled': False,
        }
        self.assertFalse(task_config_applies_confidence_threshold(data))
