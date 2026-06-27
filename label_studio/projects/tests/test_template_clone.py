import pathlib
import shutil
import uuid
from unittest.mock import patch

from django.test import TestCase, override_settings

from projects.template_preview import clone_system_template
from projects.template_prompts import find_system_template_yaml, invalidate_template_index_cache


class TestTemplateClone(TestCase):
    @patch('projects.template_prompts.get_annotation_templates_dir')
    def test_clone_system_template_copies_dir_and_updates_title(self, mock_get_templates_dir):
        base = pathlib.Path.cwd() / f'test_template_clone_{uuid.uuid4().hex}'
        if base.exists():
            shutil.rmtree(base)
        source_dir = base / 'annotation_templates' / 'computer-vision' / 'demo-clone'
        image_rel = 'templates/covers/computer-vision/demo-clone.png'
        static_file = base / 'core' / 'static' / image_rel
        source_dir.mkdir(parents=True)
        static_file.parent.mkdir(parents=True, exist_ok=True)
        static_file.write_bytes(b'png-bytes')
        (source_dir / 'preview.png').write_bytes(b'local-preview')

        (source_dir / 'config.yml').write_text(
            f'title: Demo Clone\ngroup: Computer Vision\n'
            f'image: /static/{image_rel}\n'
            f'config: "<View><Image name=\\"image\\" value=\\"$image\\"/></View>"\n'
            f'smart_generate_prompt_template: "prompt"\n',
            encoding='utf-8',
        )

        mock_get_templates_dir.return_value = str(base / 'annotation_templates')
        with override_settings(BASE_DIR=str(base)):
            invalidate_template_index_cache()
            payload = clone_system_template('demo-clone', 'Demo Clone 副本')

        target_dir = base / 'annotation_templates' / 'computer-vision' / 'demo-clone-copy'
        target_static = base / 'core' / 'static' / 'templates/covers/computer-vision/demo-clone-copy.png'
        self.assertEqual(payload['template_key'], 'demo-clone-copy')
        self.assertEqual(payload['title'], 'Demo Clone 副本')
        self.assertTrue(target_dir.is_dir())
        self.assertTrue((target_dir / 'config.yml').exists())
        self.assertTrue((target_dir / 'preview.png').exists())
        self.assertTrue(target_static.exists())

        config = (target_dir / 'config.yml').read_text(encoding='utf-8')
        self.assertIn('title: Demo Clone 副本', config)
        self.assertIn('demo-clone-copy.png', config)
        self.assertIn('smart_generate_prompt_template', config)

        invalidate_template_index_cache()
        cloned_file, cloned_config = find_system_template_yaml('demo-clone-copy')
        self.assertIsNotNone(cloned_file)
        self.assertEqual(cloned_config.get('title'), 'Demo Clone 副本')
        shutil.rmtree(base, ignore_errors=True)

    @patch('projects.template_prompts.get_annotation_templates_dir')
    def test_clone_system_template_increments_copy_suffix(self, mock_get_templates_dir):
        base = pathlib.Path.cwd() / f'test_template_clone_{uuid.uuid4().hex}'
        if base.exists():
            shutil.rmtree(base)
        group_dir = base / 'annotation_templates' / 'computer-vision'
        for slug in ('demo-clone', 'demo-clone-copy'):
            template_dir = group_dir / slug
            template_dir.mkdir(parents=True, exist_ok=True)
            (template_dir / 'config.yml').write_text(
                f'title: {slug}\ngroup: Computer Vision\nconfig: "<View></View>"\n',
                encoding='utf-8',
            )

        mock_get_templates_dir.return_value = str(base / 'annotation_templates')
        with override_settings(BASE_DIR=str(base)):
            invalidate_template_index_cache()
            payload = clone_system_template('demo-clone', 'Second Copy')

        self.assertEqual(payload['template_key'], 'demo-clone-copy-2')
        self.assertTrue((group_dir / 'demo-clone-copy-2').exists())
        shutil.rmtree(base, ignore_errors=True)

    @patch('projects.template_prompts.get_annotation_templates_dir')
    def test_clone_system_template_rejects_empty_name(self, mock_get_templates_dir):
        base = pathlib.Path.cwd() / f'test_template_clone_{uuid.uuid4().hex}'
        source_dir = base / 'annotation_templates' / 'computer-vision' / 'demo-clone'
        source_dir.mkdir(parents=True)
        (source_dir / 'config.yml').write_text(
            'title: Demo Clone\ngroup: Computer Vision\nconfig: "<View></View>"\n',
            encoding='utf-8',
        )
        mock_get_templates_dir.return_value = str(base / 'annotation_templates')
        with override_settings(BASE_DIR=str(base)):
            invalidate_template_index_cache()
            with self.assertRaises(ValueError):
                clone_system_template('demo-clone', '   ')
        shutil.rmtree(base, ignore_errors=True)
