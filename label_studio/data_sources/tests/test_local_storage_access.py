from django.test import SimpleTestCase

from data_sources.local_storage_access import (
    ensure_data_source_scoped_relative_path,
    format_data_source_local_uri,
)


class LocalStorageAccessTests(SimpleTestCase):
    def test_scope_ingest_relative_path(self):
        rel = ensure_data_source_scoped_relative_path(
            46,
            'ingest/images/batch/crop.jpg',
        )
        self.assertEqual(rel, 'data-sources/46/ingest/images/batch/crop.jpg')

    def test_scope_existing_local_storage_uri_without_ds_prefix(self):
        rel = ensure_data_source_scoped_relative_path(
            46,
            'local-storage://ingest/images/batch/crop.jpg',
        )
        self.assertEqual(rel, 'data-sources/46/ingest/images/batch/crop.jpg')

    def test_format_data_source_local_uri(self):
        uri = format_data_source_local_uri(46, 'ingest/images/a.jpg')
        self.assertEqual(
            uri,
            'local-storage://data-sources/46/ingest/images/a.jpg',
        )
