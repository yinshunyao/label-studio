import tempfile
from pathlib import Path

from django.test import SimpleTestCase

from data_sources.pdf_conversion import (
    _collect_converted_files,
    _collect_markdown_attachment_paths,
    _has_converted_output_for_pdf,
)


class CollectConvertedFilesTests(SimpleTestCase):
    def setUp(self):
        self.tmpdir = tempfile.mkdtemp()

    def test_collects_only_md_json_at_output_root(self):
        output_dir = Path(self.tmpdir) / 'converted'
        output_dir.mkdir()
        images_dir = output_dir / 'demo01_images'
        images_dir.mkdir()
        (output_dir / 'demo01.md').write_text('# demo', encoding='utf-8')
        (output_dir / 'demo01.json').write_text('{}', encoding='utf-8')
        (images_dir / 'imageFile1.png').write_text('png', encoding='utf-8')
        (images_dir / 'imageFile2.png').write_text('png', encoding='utf-8')

        found = _collect_converted_files(output_dir, {'demo01'}, ['markdown', 'json'])

        self.assertEqual(
            {path.name for path in found},
            {'demo01.md', 'demo01.json'},
        )

    def test_matches_hash_prefixed_output_stem(self):
        output_dir = Path(self.tmpdir) / 'converted'
        output_dir.mkdir()
        (output_dir / 'beb6d2a2-demo01.md').write_text('# demo', encoding='utf-8')

        found = _collect_converted_files(output_dir, {'demo01'}, ['markdown'])

        self.assertEqual([path.name for path in found], ['beb6d2a2-demo01.md'])

    def test_has_converted_output_for_pdf(self):
        converted = [Path('demo01.md'), Path('demo01.json')]
        self.assertTrue(_has_converted_output_for_pdf('demo01', converted))
        self.assertFalse(_has_converted_output_for_pdf('other', converted))

    def test_collect_markdown_attachments_for_double_pdf_suffix(self):
        output_dir = Path(self.tmpdir) / 'converted'
        output_dir.mkdir()
        pdf_name = '01b12004-1.本体规范《高质量数据集_格式要求》.pdf.pdf'
        md_path = output_dir / '01b12004-1.本体规范《高质量数据集_格式要求》.pdf.md'
        md_path.write_text('# title', encoding='utf-8')
        images_dir = output_dir / f'{pdf_name}_images'
        images_dir.mkdir()
        image_path = images_dir / 'imageFile2.png'
        image_path.write_bytes(b'png')

        attachments = _collect_markdown_attachment_paths(
            output_dir,
            md_path,
            output_dir / pdf_name,
        )

        self.assertEqual(attachments, [image_path])
