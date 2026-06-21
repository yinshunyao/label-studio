import pathlib

from django.test import TestCase, override_settings

from projects.template_preview import collect_template_archive_preview_entries


class TestTemplatePreviewExport(TestCase):
    def test_collect_preview_entries_from_static_only(self):
        base = pathlib.Path(self._testMethodName)
        templates_root = base / 'annotation_templates' / 'computer-vision' / 'demo-template'
        image_rel = 'templates/covers/computer-vision/demo-template.png'
        static_file = base / 'core' / 'static' / image_rel
        templates_root.mkdir(parents=True)
        static_file.parent.mkdir(parents=True, exist_ok=True)
        static_file.write_bytes(b'png-bytes')

        (templates_root / 'config.yml').write_text(
            f'title: Demo\nimage: /static/{image_rel}\nconfig: "<View></View>"\n',
            encoding='utf-8',
        )

        with override_settings(BASE_DIR=str(base)):
            entries = collect_template_archive_preview_entries(base / 'annotation_templates')
        arcnames = {name for name, _ in entries}
        self.assertIn('static/templates/covers/computer-vision/demo-template.png', arcnames)
        self.assertIn('annotation_templates/computer-vision/demo-template/preview.png', arcnames)

    def test_collect_preview_entries_prefers_local_preview(self):
        base = pathlib.Path(self._testMethodName + '_local')
        templates_root = base / 'annotation_templates' / 'g1' / 't1'
        templates_root.mkdir(parents=True)
        (templates_root / 'preview.jpg').write_bytes(b'local-preview')
        (templates_root / 'config.yml').write_text(
            'title: T1\nimage: /static/templates/missing.png\nconfig: "<View></View>"\n',
            encoding='utf-8',
        )

        with override_settings(BASE_DIR=str(base)):
            entries = collect_template_archive_preview_entries(base / 'annotation_templates')
        arcnames = {name for name, _ in entries}
        self.assertIn('annotation_templates/g1/t1/preview.jpg', arcnames)
        self.assertIn('static/templates/missing.png', arcnames)
