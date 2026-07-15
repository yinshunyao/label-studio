"""JSONL export unit tests."""
import json
import os
import tempfile

from django.test import SimpleTestCase

from data_export.jsonl_export import get_jsonl_export_format_entry, write_jsonl


class TestJsonlExport(SimpleTestCase):
    def test_format_entry_name(self):
        entry = get_jsonl_export_format_entry()
        assert entry['name'] == 'JSONL'

    def test_write_jsonl_lines(self):
        tasks = [
            {'id': 1, 'data': {'text': 'a'}},
            {'id': 2, 'data': {'text': 'b'}},
        ]
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, 'out.jsonl')
            count = write_jsonl(tasks, path)
            assert count == 2
            with open(path, encoding='utf-8') as handle:
                lines = [line for line in handle.read().splitlines() if line.strip()]
            assert len(lines) == 2
            assert json.loads(lines[0])['id'] == 1
            assert json.loads(lines[1])['data']['text'] == 'b'
