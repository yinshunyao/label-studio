"""Unit tests for Dingo-mode export sample shaping."""
import json
import os
import tempfile
from pathlib import Path
from unittest import mock

from django.test import SimpleTestCase
from rest_framework.exceptions import ValidationError

from data_export.dingo_export import (
    DINGO_INJECTED_FIELDS_KEY,
    expand_csv_file_to_dingo_rows,
    expand_csv_file_to_model_app_rows,
    normalize_answers_to_text,
    task_to_dingo_rows,
    task_to_model_app_rows,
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

    def test_model_app_aliases(self):
        assert _normalize_export_mode('model_app') == 'model_app'
        assert _normalize_export_mode('oda') == 'model_app'
        assert _normalize_export_mode('alpaca') == 'model_app'

    def test_unsupported_mode_raises(self):
        with self.assertRaises(ValidationError):
            _normalize_export_mode('unknown')


class TestModelAppExport(SimpleTestCase):
    def test_normalize_squad_answers(self):
        raw = '{"text":["Denver Broncos","Denver Broncos"],"answer_start":[177,177]}'
        assert normalize_answers_to_text(raw) == 'Denver Broncos'

    def test_question_answers_task(self):
        task = {
            'id': 9,
            'data': {
                'question': 'What team was the AFC champion?',
                'context': 'Super Bowl 50 ...',
                'answers': {'text': ['Denver Broncos'], 'answer_start': [177]},
            },
            'annotations': [],
        }
        rows = task_to_model_app_rows(task)
        assert len(rows) == 1
        assert rows[0]['instruction'] == 'What team was the AFC champion?'
        assert rows[0]['output'] == 'Denver Broncos'
        assert rows[0]['input'] == 'Super Bowl 50 ...'
        injected = set(rows[0].get(DINGO_INJECTED_FIELDS_KEY) or [])
        assert injected == {'instruction', 'input', 'output', 'content'}

    def test_alpaca_native_not_marked_injected(self):
        task = {
            'id': 3,
            'data': {
                'instruction': 'Summarize',
                'input': 'long text',
                'output': 'short',
                'title': 'keep-me',
            },
            'annotations': [],
        }
        rows = task_to_model_app_rows(task)
        assert len(rows) == 1
        injected = set(rows[0].get(DINGO_INJECTED_FIELDS_KEY) or [])
        assert injected <= {'content'}
        assert 'instruction' not in injected
        assert rows[0]['title'] == 'keep-me'

    def test_csv_squad_expands_with_answers(self):
        import csv as csv_mod

        with tempfile.TemporaryDirectory() as tmp:
            csv_path = Path(tmp) / 'squad.csv'
            with open(csv_path, 'w', encoding='utf-8', newline='') as handle:
                writer = csv_mod.DictWriter(
                    handle, fieldnames=['id', 'context', 'question', 'answers']
                )
                writer.writeheader()
                writer.writerow(
                    {
                        'id': '1',
                        'context': 'ctx text',
                        'question': 'What team?',
                        'answers': json.dumps(
                            {'text': ['Broncos'], 'answer_start': [0]},
                            ensure_ascii=False,
                        ),
                    }
                )
            rows = expand_csv_file_to_model_app_rows(csv_path, 42)
            assert len(rows) == 1
            assert rows[0]['instruction'] == 'What team?'
            assert rows[0]['output'] == 'Broncos'
            assert rows[0]['input'] == 'ctx text'


class TestDingoExport(SimpleTestCase):
    def test_text_task_single_row(self):
        task = {'id': 7, 'data': {'text': 'hello world'}, 'annotations': []}
        rows = task_to_dingo_rows(task)
        assert len(rows) == 1
        assert rows[0]['id'] == '7'
        assert rows[0]['content'] == 'hello world'
        assert rows[0].get('modality') == 'text'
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

    def test_image_task_file_level_with_labels(self):
        task = {
            'id': 2,
            'data': {'image': 'local-storage://data-sources/1/x.png'},
            'annotations': [
                {
                    'result': [
                        {
                            'type': 'rectanglelabels',
                            'value': {
                                'x': 1,
                                'y': 2,
                                'width': 3,
                                'height': 4,
                                'rectanglelabels': ['设备'],
                            },
                        }
                    ]
                }
            ],
        }
        with mock.patch(
            'data_export.dingo_export.resolve_csv_path',
            return_value=Path('/abs/data-sources/1/x.png'),
        ):
            rows = task_to_dingo_rows(task)
        assert len(rows) == 1
        assert rows[0]['id'] == '2'
        assert rows[0]['modality'] == 'image'
        assert rows[0]['image'] == '/abs/data-sources/1/x.png'
        assert rows[0]['primary_label'] == '设备'
        assert rows[0]['labels'] == ['设备']
        assert rows[0]['content']
        assert 'annotations' not in rows[0]
        assert 'x.png' in rows[0]['content'] or '设备' in rows[0]['content']

    def test_image_task_keeps_uri_when_unresolved(self):
        task = {
            'id': 8,
            'data': {'image': 'local-storage://missing/a.jpg'},
            'annotations': [],
        }
        with mock.patch('data_export.dingo_export.resolve_csv_path', return_value=None):
            rows = task_to_dingo_rows(task)
        assert len(rows) == 1
        assert rows[0]['image'] == 'local-storage://missing/a.jpg'
        assert rows[0]['content']

    def test_timeseries_csv_is_file_level_not_expanded(self):
        with tempfile.TemporaryDirectory() as tmp:
            csv_path = Path(tmp) / 'rain.csv'
            csv_path.write_text('t,v\n1,0.1\n2,0.2\n3,0.3\n', encoding='utf-8')
            task = {
                'id': 88,
                'data': {
                    'timeseriesUrl': f'local-storage://data/time/{csv_path.name}',
                    'csv': f'local-storage://data/time/{csv_path.name}',
                },
                'annotations': [],
            }
            with mock.patch(
                'data_export.dingo_export.resolve_csv_path',
                return_value=csv_path,
            ):
                rows = task_to_dingo_rows(task)
            assert len(rows) == 1
            assert rows[0]['id'] == '88'
            assert rows[0]['modality'] == 'timeseries'
            assert rows[0]['file_path'] == str(csv_path)
            assert rows[0]['content']

    def test_tasks_aggregate_includes_image(self):
        tasks = [
            {'id': 1, 'data': {'text': 'a'}},
            {'id': 2, 'data': {'image': 'local-storage://data-sources/1/x.png'}},
        ]
        rows = tasks_to_dingo_rows(tasks)
        assert len(rows) == 2
        assert {row['id'] for row in rows} == {'1', '2'}
