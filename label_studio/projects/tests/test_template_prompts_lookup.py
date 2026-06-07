from django.test import TestCase

from projects.template_prompts import find_system_template_yaml, invalidate_template_index_cache


class TestTemplatePromptsLookup(TestCase):
    def setUp(self):
        invalidate_template_index_cache()

    def test_find_by_template_key(self):
        config_file, config = find_system_template_yaml('semantic-segmentation-with-polygons')
        self.assertIsNotNone(config_file)
        self.assertIsNotNone(config)
        self.assertEqual(config_file.parent.name, 'semantic-segmentation-with-polygons')

    def test_find_by_chinese_title(self):
        config_file, _ = find_system_template_yaml('使用多边形的语义分割')
        self.assertIsNotNone(config_file)
        self.assertEqual(config_file.parent.name, 'semantic-segmentation-with-polygons')

    def test_find_by_legacy_english_title(self):
        config_file, _ = find_system_template_yaml('Semantic Segmentation with Polygons')
        self.assertIsNotNone(config_file)
        self.assertEqual(config_file.parent.name, 'semantic-segmentation-with-polygons')

    def test_legacy_alias_maps_to_directory(self):
        config_file, _ = find_system_template_yaml('语义分割（多边形）')
        self.assertIsNotNone(config_file)
        self.assertEqual(config_file.parent.name, 'semantic-segmentation-with-polygons')
