"""Unit tests for Dingo-mode export sample shaping."""
import json
import os
import tempfile
from pathlib import Path
from unittest import mock

from django.test import SimpleTestCase
from rest_framework.exceptions import ValidationError

from data_export.dingo_export import (
    expand_csv_file_to_dingo_rows,
    task_to_dingo_rows,
    tasks_to_dingo_rows,
    write_dingo_jsonl,
)
from datasets.api import _normalize_export_mode


class TestExportModeNormalize(SimpleTestCase):
    def test_missing_or_empty_defaults_to_ls(self):
        assert _normalize_export_mode(None) == 'ls'
        assert _normalize_export_mode('') == 'ls'
        assert _normalize_export_mode('   ') == 'ls'
        assert _normalize_export_mode('ls') == 'ls'
        assert _normalize_export_mode('label_studio') == 'ls'
        assert _normalize_export_mode('default') == 'ls'

    def test_dingo_aliases(self):
        assert _normalize_export_mode('dingo') == 'dingo'
        assert _normalize_export_mode('eval') == 'dingo'
        assert _normalize_export_mode('quality') == 'dingo'

    def test_unsupported_mode_raises(self):
        with self.assertRaises(ValidationError):
            _normalize_export_mode('unknown')


class TestDingoExport(SimpleTestCase):
    def test_text_task_single_row(self):
        task = {'id': 7, 'data': {'text': 'hello world'}, 'annotations': []}
        rows = task_to_dingo_rows(task)
        assert len(rows) == 1
        assert rows[0]['id'] == '7'
        assert rows[0]['content'] == 'hello world'
        assert 'annotations' not in rows[0]
        assert 'data' not in rows[0]

    def test_csv_task_expands_rows(self):
        with tempfile.TemporaryDirectory() as tmp:
            csv_path = Path(tmp) / 'sample.csv'
            csv_path.write_text('date,dcoilwtico\n2013-01-01,\n2013-01-02,93.14\n', encoding='utf-8')
            task = {
                'id': 210365,
                'data': {
                    'csv': f'local-storage://data-sources/51/{csv_path.name}',
                    'data_file': f'local-storage://data-sources/51/{csv_path.name}',
                },
                'annotations': [{'result': [{'type': 'choices', 'value': {'choices': ['Up']}}]}],
            }
            with mock.patch(
                'data_export.dingo_export.resolve_csv_path',
                return_value=csv_path,
            ):
                rows = task_to_dingo_rows(task)

            assert len(rows) == 2
            assert rows[0]['id'] == '210365_1'
            assert rows[1]['id'] == '210365_2'
            assert 'content' in rows[0] and rows[0]['content']
            assert 'date: 2013-01-01' in rows[0]['content']
            assert rows[1].get('dcoilwtico') == '93.14'
            assert 'annotations' not in rows[0]

            out = os.path.join(tmp, 'out.jsonl')
            count = write_dingo_jsonl(rows, out)
            assert count == 2
            with open(out, encoding='utf-8') as handle:
                loaded = [json.loads(line) for line in handle if line.strip()]
            assert loaded[0]['id'] == '210365_1'
            assert isinstance(loaded[0]['content'], str) and loaded[0]['content'].strip()

    def test_expand_csv_prefers_text_column(self):
        with tempfile.TemporaryDirectory() as tmp:
            csv_path = Path(tmp) / 'with_text.csv'
            csv_path.write_text('id,text\n1,alpha\n2,beta\n', encoding='utf-8')
            rows = expand_csv_file_to_dingo_rows(csv_path, task_id=9)
            assert [row['content'] for row in rows] == ['alpha', 'beta']
            assert rows[0]['id'] == '9_1'

    def test_tasks_aggregate_and_skip_empty(self):
        tasks = [
            {'id': 1, 'data': {'text': 'a'}},
            {'id': 2, 'data': {'image': 'local-storage://data-sources/1/x.png'}},
        ]
        rows = tasks_to_dingo_rows(tasks)
        assert len(rows) == 1
        assert rows[0]['id'] == '1'
