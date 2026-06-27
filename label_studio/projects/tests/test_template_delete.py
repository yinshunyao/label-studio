import pathlib
import shutil
import uuid
from unittest.mock import patch

from django.test import TestCase, override_settings

from projects.template_preview import delete_system_template
from projects.template_prompts import find_system_template_yaml, invalidate_template_index_cache


class TestTemplateDelete(TestCase):
    @patch('projects.template_prompts.get_annotation_templates_dir')
    def test_delete_system_template_removes_dir_and_static_preview(self, mock_get_templates_dir):
        base = pathlib.Path.cwd() / f'test_template_delete_{uuid.uuid4().hex}'
        if base.exists():
            shutil.rmtree(base)
        templates_root = base / 'annotation_templates' / 'computer-vision' / 'demo-delete'
        image_rel = 'templates/covers/computer-vision/demo-delete.png'
        static_file = base / 'core' / 'static' / image_rel
        templates_root.mkdir(parents=True)
        static_file.parent.mkdir(parents=True, exist_ok=True)
        static_file.write_bytes(b'png-bytes')
        (templates_root / 'preview.png').write_bytes(b'local-preview')

        (templates_root / 'config.yml').write_text(
            f'title: Demo Delete\ngroup: Computer Vision\n'
            f'image: /static/{image_rel}\nconfig: "<View></View>"\n',
            encoding='utf-8',
        )

        mock_get_templates_dir.return_value = str(base / 'annotation_templates')
        with override_settings(BASE_DIR=str(base)):
            invalidate_template_index_cache()
            payload = delete_system_template('demo-delete')

        self.assertEqual(payload['template_key'], 'demo-delete')
        self.assertFalse(templates_root.exists())
        self.assertFalse(static_file.exists())
        invalidate_template_index_cache()
        self.assertIsNone(find_system_template_yaml('demo-delete')[0])
        shutil.rmtree(base, ignore_errors=True)
