import pathlib
import shutil
import uuid
from unittest.mock import patch

from django.test import TestCase, override_settings

from projects.template_preview import (
    copy_static_asset,
    get_template_preview_image_for_serve,
    replace_template_preview,
)
from projects.template_prompts import invalidate_template_index_cache


class TestTemplatePreviewReplace(TestCase):
    def setUp(self):
        invalidate_template_index_cache()

    @patch('projects.template_prompts.get_annotation_templates_dir')
    def test_replace_template_preview_writes_all_static_roots(self, mock_get_templates_dir):
        slug = f'demo-replace-{uuid.uuid4().hex}'
        base = pathlib.Path.cwd() / f'test_template_replace_{uuid.uuid4().hex}'
        if base.exists():
            shutil.rmtree(base)

        templates_root = base / 'annotation_templates' / 'computer-vision' / slug
        core_static = base / 'static'
        static_build = base / 'static_build'
        templates_root.mkdir(parents=True)
        (templates_root / 'config.yml').write_text(
            'title: PDF OCR\n'
            'group: Computer Vision\n'
            'image: /static/templates/pdf-ocr.png\n'
            'config: "<View></View>"\n',
            encoding='utf-8',
        )

        mock_get_templates_dir.return_value = str(base / 'annotation_templates')

        class Uploaded:
            name = 'preview.png'

            def chunks(self):
                yield b'preview-bytes'

        with override_settings(
            BASE_DIR=str(base),
            STATIC_DIR=str(core_static),
            STATIC_ROOT=str(static_build),
        ):
            payload = replace_template_preview(slug, Uploaded())

        expected_rel = f'templates/covers/computer-vision/{slug}.png'
        self.assertEqual(payload['static_path'], expected_rel)
        self.assertTrue((core_static / expected_rel).is_file())
        self.assertTrue((static_build / expected_rel).is_file())
        self.assertTrue((templates_root / 'preview.png').is_file())
        self.assertIn('preview_image_url', payload)
        shutil.rmtree(base, ignore_errors=True)

    @patch('projects.template_prompts.get_annotation_templates_dir')
    def test_replace_does_not_modify_shared_sample_jpg(self, mock_get_templates_dir):
        slug = f'demo-shared-{uuid.uuid4().hex}'
        base = pathlib.Path.cwd() / f'test_template_replace_{uuid.uuid4().hex}'
        templates_root = base / 'annotation_templates' / 'natural-language-processing' / slug
        core_static = base / 'core' / 'static'
        static_build = base / 'static_build'
        shared_sample = core_static / 'samples' / 'sample.jpg'
        shared_sample.parent.mkdir(parents=True, exist_ok=True)
        shared_sample.write_bytes(b'original-shared')
        templates_root.mkdir(parents=True)
        (templates_root / 'config.yml').write_text(
            'title: PDF-MD标注\n'
            'group: Natural Language Processing\n'
            'image: /static/samples/sample.jpg\n'
            'config: "<View></View>"\n',
            encoding='utf-8',
        )

        mock_get_templates_dir.return_value = str(base / 'annotation_templates')

        class Uploaded:
            name = 'preview.jpg'

            def chunks(self):
                yield b'new-preview'

        with override_settings(
            BASE_DIR=str(base / 'core'),
            STATIC_DIR=str(core_static),
            STATIC_ROOT=str(static_build),
        ):
            payload = replace_template_preview(slug, Uploaded())

        expected_rel = f'templates/covers/natural-language-processing/{slug}.jpg'
        self.assertEqual(payload['static_path'], expected_rel)
        self.assertEqual(shared_sample.read_bytes(), b'original-shared')
        self.assertTrue((core_static / expected_rel).is_file())
        updated = (templates_root / 'config.yml').read_text(encoding='utf-8')
        self.assertIn(f'/static/{expected_rel}', updated)
        shutil.rmtree(base, ignore_errors=True)

    @patch('projects.template_prompts.get_annotation_templates_dir')
    def test_preview_image_api_reads_local_preview(self, mock_get_templates_dir):
        slug = f'demo-preview-api-{uuid.uuid4().hex}'
        base = pathlib.Path.cwd() / f'test_template_replace_{uuid.uuid4().hex}'
        templates_root = base / 'annotation_templates' / 'computer-vision' / slug
        templates_root.mkdir(parents=True)
        (templates_root / 'config.yml').write_text(
            'title: PDF OCR\n'
            'group: Computer Vision\n'
            'image: /static/samples/sample.jpg\n'
            'config: "<View></View>"\n',
            encoding='utf-8',
        )
        (templates_root / 'preview.png').write_bytes(b'local-preview')

        mock_get_templates_dir.return_value = str(base / 'annotation_templates')

        with override_settings(BASE_DIR=str(base), STATIC_DIR=str(base / 'static'), STATIC_ROOT=str(base / 'static_build')):
            preview_path, content_type = get_template_preview_image_for_serve(slug)

        self.assertEqual(preview_path.read_bytes(), b'local-preview')
        self.assertEqual(content_type, 'image/png')
        shutil.rmtree(base, ignore_errors=True)

    def test_copy_static_asset_writes_static_root(self):
        base = pathlib.Path.cwd() / f'test_template_replace_{uuid.uuid4().hex}'
        source = base / 'source.png'
        core_static = base / 'static'
        static_build = base / 'static_build'
        source.parent.mkdir(parents=True, exist_ok=True)
        source.write_bytes(b'png')

        with override_settings(
            BASE_DIR=str(base),
            STATIC_DIR=str(core_static),
            STATIC_ROOT=str(static_build),
        ):
            copy_static_asset(source, 'templates/demo.png')

        self.assertTrue((core_static / 'templates' / 'demo.png').is_file())
        self.assertTrue((static_build / 'templates' / 'demo.png').is_file())
        shutil.rmtree(base, ignore_errors=True)
