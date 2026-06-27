import os
import tempfile
from unittest.mock import patch

from django.test import SimpleTestCase, override_settings

from core.utils.io import get_annotation_template_groups_file, get_annotation_templates_dir


class AnnotationTemplatesDirTests(SimpleTestCase):
    def test_default_uses_package_dir(self):
        with override_settings(ANNOTATION_RESOURCES_DIR=None, ANNOTATION_TEMPLATES_DIR=None):
            path = get_annotation_templates_dir()
        self.assertTrue(os.path.isdir(path))
        self.assertTrue(path.endswith('annotation_templates') or path.replace('\\', '/').endswith('annotation_templates'))

    def test_annotation_resources_dir_appends_subdir(self):
        with tempfile.TemporaryDirectory() as temp_root:
            with override_settings(ANNOTATION_RESOURCES_DIR=temp_root, ANNOTATION_TEMPLATES_DIR=None):
                path = get_annotation_templates_dir()
            expected = os.path.join(temp_root, 'annotation_templates')
            self.assertEqual(os.path.abspath(path), os.path.abspath(expected))
            self.assertTrue(os.path.isdir(path))

    def test_annotation_templates_dir_takes_priority(self):
        with tempfile.TemporaryDirectory() as resources_root, tempfile.TemporaryDirectory() as explicit_root:
            with override_settings(
                ANNOTATION_RESOURCES_DIR=resources_root,
                ANNOTATION_TEMPLATES_DIR=explicit_root,
            ):
                path = get_annotation_templates_dir()
            self.assertEqual(os.path.abspath(path), os.path.abspath(explicit_root))

    def test_groups_file_prefers_external_dir(self):
        with tempfile.TemporaryDirectory() as temp_root:
            templates_dir = os.path.join(temp_root, 'annotation_templates')
            os.makedirs(templates_dir, exist_ok=True)
            groups_file = os.path.join(templates_dir, 'groups.txt')
            with open(groups_file, 'w', encoding='utf-8') as file_obj:
                file_obj.write('Computer Vision\n')
            with override_settings(ANNOTATION_RESOURCES_DIR=temp_root, ANNOTATION_TEMPLATES_DIR=None):
                resolved = get_annotation_template_groups_file()
            self.assertEqual(os.path.abspath(resolved), os.path.abspath(groups_file))

    @patch('core.utils.io.find_file')
    @patch('core.utils.io.get_annotation_templates_dir')
    def test_fallback_groups_file_when_using_package_dir(self, mock_get_dir, mock_find_file):
        mock_get_dir.return_value = '/tmp/pkg/annotation_templates'
        mock_find_file.return_value = '/tmp/pkg/annotation_templates/groups.txt'
        with override_settings(ANNOTATION_RESOURCES_DIR=None, ANNOTATION_TEMPLATES_DIR=None):
            resolved = get_annotation_template_groups_file()
        self.assertEqual(resolved, '/tmp/pkg/annotation_templates/groups.txt')
        mock_find_file.assert_called_once()
