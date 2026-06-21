import io
import pathlib
import shutil
import uuid
import zipfile
from unittest.mock import patch

from django.test import TestCase, override_settings

from projects.template_preview import (
    apply_imported_static_files,
    finalize_imported_template_previews,
    normalize_zip_member_parts,
    resolve_zip_import_target,
    sync_static_previews_to_local,
    sync_template_previews_to_static,
)


class TestTemplatePreviewImport(TestCase):
    def _extract_zip_to_temp(self, zip_bytes: bytes, temp_root: pathlib.Path) -> int:
        temp_templates_root = temp_root / 'annotation_templates'
        temp_static_root = temp_root / 'static'
        temp_templates_root.mkdir(parents=True, exist_ok=True)
        temp_static_root.mkdir(parents=True, exist_ok=True)
        imported_count = 0

        with zipfile.ZipFile(io.BytesIO(zip_bytes)) as zip_file:
            for member in zip_file.infolist():
                if member.is_dir():
                    continue
                parts = normalize_zip_member_parts(member.filename or '')
                if not parts:
                    continue
                output_root, relative_parts, _ = resolve_zip_import_target(
                    parts,
                    temp_templates_root,
                    temp_static_root,
                )
                if not relative_parts:
                    continue
                output_path = output_root.joinpath(*relative_parts)
                output_path.parent.mkdir(parents=True, exist_ok=True)
                with zip_file.open(member, 'r') as src, open(output_path, 'wb') as dst:
                    dst.write(src.read())
                imported_count += 1
        return imported_count

    def _run_import_pipeline(self, zip_bytes: bytes, base: pathlib.Path):
        temp_root = base / 'temp_import'
        temp_root.mkdir(parents=True, exist_ok=True)
        self._extract_zip_to_temp(zip_bytes, temp_root)

        source_templates_root = temp_root / 'annotation_templates'
        source_static_root = temp_root / 'static'
        target_templates_root = base / 'annotation_templates'
        if target_templates_root.exists():
            shutil.rmtree(target_templates_root)
        shutil.copytree(source_templates_root, target_templates_root)

        core_static = base / 'core' / 'static'
        with patch('projects.template_preview.get_core_static_root', return_value=core_static):
            static_copied = apply_imported_static_files(source_static_root)
            preview_local_restored = sync_static_previews_to_local(target_templates_root)
            preview_synced = sync_template_previews_to_static(target_templates_root)
            preview_finalized = finalize_imported_template_previews(target_templates_root)
        shutil.rmtree(temp_root, ignore_errors=True)
        return {
            'static_copied': static_copied,
            'preview_local_restored': preview_local_restored,
            'preview_synced': preview_synced,
            'preview_finalized': preview_finalized,
            'target_templates_root': target_templates_root,
            'core_static': core_static,
        }

    def test_normalize_zip_member_parts_strips_dot_prefix(self):
        parts = normalize_zip_member_parts('./static/templates/demo.png')
        self.assertEqual(parts, ('static', 'templates', 'demo.png'))

    def test_resolve_zip_import_target_core_static_prefix(self):
        templates_root = pathlib.Path('/tmp/templates')
        static_root = pathlib.Path('/tmp/static')
        output_root, rel, _ = resolve_zip_import_target(
            ('core', 'static', 'templates', 'demo.png'),
            templates_root,
            static_root,
        )
        self.assertEqual(output_root, static_root)
        self.assertEqual(rel, ('templates', 'demo.png'))

    def test_import_zip_with_local_preview_and_static(self):
        base = pathlib.Path.cwd() / f'test_template_import_{uuid.uuid4().hex}'
        if base.exists():
            shutil.rmtree(base)

        buf = io.BytesIO()
        with zipfile.ZipFile(buf, 'w') as zf:
            zf.writestr(
                'annotation_templates/computer-vision/demo/config.yml',
                'title: Demo\n'
                'group: Computer Vision\n'
                'image: /static/templates/demo.png\n'
                'config: "<View></View>"\n',
            )
            zf.writestr('annotation_templates/computer-vision/demo/preview.png', b'preview-bytes')
            zf.writestr('static/templates/demo.png', b'static-bytes')
        buf.seek(0)

        with override_settings(BASE_DIR=str(base), HOSTNAME='http://example.com:8080'):
            result = self._run_import_pipeline(buf.getvalue(), base)

        template_dir = result['target_templates_root'] / 'computer-vision' / 'demo'
        static_file = result['core_static'] / 'templates' / 'demo.png'
        config_text = (template_dir / 'config.yml').read_text(encoding='utf-8')
        self.assertTrue((template_dir / 'preview.png').is_file())
        self.assertTrue(static_file.is_file())
        self.assertIn('image: /static/templates/demo.png', config_text)
        self.assertGreaterEqual(result['preview_finalized'], 1)
        shutil.rmtree(base, ignore_errors=True)

    def test_import_zip_with_dot_slash_static_prefix(self):
        base = pathlib.Path.cwd() / f'test_template_import_{uuid.uuid4().hex}'
        if base.exists():
            shutil.rmtree(base)

        buf = io.BytesIO()
        with zipfile.ZipFile(buf, 'w') as zip_file:
            zip_file.writestr(
                './annotation_templates/computer-vision/demo/config.yml',
                'title: Demo\n'
                'group: Computer Vision\n'
                'image: /static/templates/demo.png\n'
                'config: "<View></View>"\n',
            )
            zip_file.writestr('./annotation_templates/computer-vision/demo/preview.png', b'preview-bytes')
            zip_file.writestr('./static/templates/demo.png', b'static-bytes')
        buf.seek(0)

        with override_settings(BASE_DIR=str(base)):
            result = self._run_import_pipeline(buf.getvalue(), base)

        static_file = result['core_static'] / 'templates' / 'demo.png'
        self.assertTrue(static_file.is_file(), 'static preview should be copied when zip uses ./ prefix')
        shutil.rmtree(base, ignore_errors=True)

    def test_import_zip_with_only_local_preview(self):
        base = pathlib.Path.cwd() / f'test_template_import_{uuid.uuid4().hex}'
        if base.exists():
            shutil.rmtree(base)

        buf = io.BytesIO()
        with zipfile.ZipFile(buf, 'w') as zf:
            zf.writestr(
                'annotation_templates/computer-vision/demo/config.yml',
                'title: Demo\n'
                'group: Computer Vision\n'
                'image: /static/templates/demo.png\n'
                'config: "<View></View>"\n',
            )
            zf.writestr('annotation_templates/computer-vision/demo/preview.png', b'preview-bytes')
        buf.seek(0)

        with override_settings(BASE_DIR=str(base)):
            result = self._run_import_pipeline(buf.getvalue(), base)

        static_file = result['core_static'] / 'templates' / 'demo.png'
        self.assertTrue(static_file.is_file(), 'local preview should sync to yaml image static path')
        shutil.rmtree(base, ignore_errors=True)

    def test_finalize_normalizes_hostname_image_url(self):
        base = pathlib.Path.cwd() / f'test_template_import_{uuid.uuid4().hex}'
        template_dir = base / 'annotation_templates' / 'computer-vision' / 'demo'
        template_dir.mkdir(parents=True)
        (template_dir / 'preview.png').write_bytes(b'preview-bytes')
        (template_dir / 'config.yml').write_text(
            'title: Demo\n'
            'group: Computer Vision\n'
            'image: http://old-host:8080/static/templates/demo.png\n'
            'config: "<View></View>"\n',
            encoding='utf-8',
        )

        core_static = base / 'core' / 'static'
        with patch('projects.template_preview.get_core_static_root', return_value=core_static):
            with override_settings(BASE_DIR=str(base), HOSTNAME='http://new-host:8080'):
                repaired = finalize_imported_template_previews(base / 'annotation_templates')

        config_text = (template_dir / 'config.yml').read_text(encoding='utf-8')
        self.assertGreaterEqual(repaired, 1)
        self.assertIn('image: /static/templates/demo.png', config_text)
        self.assertTrue((core_static / 'templates' / 'demo.png').is_file())
        shutil.rmtree(base, ignore_errors=True)
