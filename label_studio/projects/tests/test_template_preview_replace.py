import io
import pathlib
import shutil
import uuid
from unittest.mock import patch

from django.test import TestCase, override_settings

from projects.template_preview import copy_static_asset, replace_template_preview
from projects.template_prompts import invalidate_template_index_cache


class TestTemplatePreviewReplace(TestCase):
    @patch('projects.template_prompts.find_dir')
    def test_replace_template_preview_writes_all_static_roots(self, mock_find_dir):
        base = pathlib.Path.cwd() / f'test_template_replace_{uuid.uuid4().hex}'
        if base.exists():
            shutil.rmtree(base)

        templates_root = base / 'annotation_templates' / 'computer-vision' / 'pdf-ocr'
        core_static = base / 'core' / 'static'
        static_build = base / 'static_build'
        templates_root.mkdir(parents=True)
        (templates_root / 'config.yml').write_text(
            'title: PDF OCR\n'
            'group: Computer Vision\n'
            'image: /static/templates/pdf-ocr.png\n'
            'config: "<View></View>"\n',
            encoding='utf-8',
        )

        mock_find_dir.return_value = str(base / 'annotation_templates')

        class Uploaded:
            name = 'preview.png'

            def chunks(self):
                yield b'preview-bytes'

        with override_settings(
            BASE_DIR=str(base),
            STATIC_DIR=str(base / 'static'),
            STATIC_ROOT=str(static_build),
        ):
            payload = replace_template_preview('pdf-ocr', Uploaded())

        self.assertEqual(payload['static_path'], 'templates/pdf-ocr.png')
        self.assertTrue((core_static / 'templates' / 'pdf-ocr.png').is_file())
        self.assertTrue((static_build / 'templates' / 'pdf-ocr.png').is_file())
        self.assertTrue((templates_root / 'preview.png').is_file())
        shutil.rmtree(base, ignore_errors=True)

    def test_copy_static_asset_writes_static_root(self):
        base = pathlib.Path.cwd() / f'test_template_replace_{uuid.uuid4().hex}'
        source = base / 'source.png'
        core_static = base / 'core' / 'static'
        static_build = base / 'static_build'
        source.parent.mkdir(parents=True, exist_ok=True)
        source.write_bytes(b'png')

        with override_settings(
            BASE_DIR=str(base),
            STATIC_DIR=str(base / 'static'),
            STATIC_ROOT=str(static_build),
        ):
            copy_static_asset(source, 'templates/demo.png')

        self.assertTrue((core_static / 'templates' / 'demo.png').is_file())
        self.assertTrue((static_build / 'templates' / 'demo.png').is_file())
        shutil.rmtree(base, ignore_errors=True)
