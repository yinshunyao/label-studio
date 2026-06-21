from unittest.mock import patch

from django.test import SimpleTestCase

from projects.text_info_markdown import (
    build_data_source_preview_url,
    normalize_to_local_storage_uri,
    resolve_markdown_asset_storage_path,
    rewrite_markdown_asset_urls,
)


class DummyDataSource:
    id = 47
    storage_type = 'client'


class TextInfoMarkdownRewriteTests(SimpleTestCase):
    def test_normalize_nested_preview_url(self):
        nested = (
            'local-storage://http://127.0.0.1:8010/api/data-sources/local-storage/preview/'
            '?path=data-sources/47/converted/beb6d2a2-demo01_images/imageFile5.png'
        )
        normalized = normalize_to_local_storage_uri(nested)
        self.assertEqual(
            normalized,
            'local-storage://data-sources/47/converted/beb6d2a2-demo01_images/imageFile5.png',
        )

    def test_resolve_relative_image_path(self):
        md_path = 'local-storage://data-sources/47/converted/demo01.md'
        resolved = resolve_markdown_asset_storage_path(md_path, 'beb6d2a2-demo01_images/imageFile5.png')
        self.assertEqual(
            resolved,
            'local-storage://data-sources/47/converted/beb6d2a2-demo01_images/imageFile5.png',
        )

    @patch('projects.text_info_markdown.reverse', return_value='/api/data-sources/files/preview/')
    def test_build_preview_url_uses_files_preview(self, _reverse):
        url = build_data_source_preview_url(
                DummyDataSource(),
                'local-storage://data-sources/47/converted/beb6d2a2-demo01_images/imageFile5.png',
            )
        self.assertIn('/api/data-sources/files/preview', url)
        self.assertIn('local-storage%3A%2F%2Fdata-sources%2F47%2Fconverted', url)
        self.assertIn('storage_type=client', url)
        self.assertIn('data_source_id=47', url)
        self.assertNotIn('local-storage%2Fpreview', url)
        self.assertNotIn('http%3A', url)

    @patch('projects.text_info_markdown.reverse', return_value='/api/data-sources/files/preview/')
    def test_rewrite_relative_image_path(self, _reverse):
        content = '# Title\n\n![image 5](<beb6d2a2-demo01_images/imageFile5.png>)\n'
        md_path = 'local-storage://data-sources/47/converted/demo01.md'
        rewritten = rewrite_markdown_asset_urls(content, md_path, DummyDataSource())
        self.assertIn('/api/data-sources/files/preview', rewritten)
        self.assertIn('local-storage%3A%2F%2Fdata-sources%2F47%2Fconverted', rewritten)
        self.assertNotIn('local-storage/preview', rewritten)

    @patch('projects.text_info_markdown.reverse', return_value='/api/data-sources/files/preview/')
    def test_rewrite_fixes_broken_nested_url(self, _reverse):
        broken = (
            '![img](/api/data-sources/files/preview?path=local-storage%3A%2F%2Fhttp%3A%2F%2F127.0.0.0.1'
            '%3A8010%2Fapi%2Fdata-sources%2Flocal-storage%2Fpreview%2F%3Fpath%3Ddata-sources%2F47'
            '%2Fconverted%2Fbeb6d2a2-demo01_images%2FimageFile5.png&storage_type=client&data_source_id=47)'
        )
        rewritten = rewrite_markdown_asset_urls(
            broken,
            'local-storage://data-sources/47/converted/demo01.md',
            DummyDataSource(),
        )
        self.assertIn('/api/data-sources/files/preview', rewritten)
        self.assertIn('local-storage%3A%2F%2Fdata-sources%2F47%2Fconverted', rewritten)
        self.assertNotIn('http%3A', rewritten)
