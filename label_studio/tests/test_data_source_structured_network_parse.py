import types

from data_sources.utils import parse_structured_task_data


def _build_data_source(storage_type: str):
    return types.SimpleNamespace(
        id=101,
        data_structure='structured',
        storage_type=storage_type,
    )


def test_parse_structured_task_data_supports_sftp_csv(monkeypatch):
    data_source = _build_data_source('sftp')

    monkeypatch.setattr(
        'data_sources.utils._read_sftp_file_bytes',
        lambda _data_source, _path: b'name,score\nalice,95\nbob,88\n',
    )

    records = parse_structured_task_data(
        {'relative_path': 'sftp-storage://101/reports/result.csv', 'file_type': 'csv'},
        data_source,
        storage_type='sftp',
    )

    assert records == [
        {'name': 'alice', 'score': '95'},
        {'name': 'bob', 'score': '88'},
    ]


def test_parse_structured_task_data_supports_ftp_jsonl(monkeypatch):
    data_source = _build_data_source('ftp')

    monkeypatch.setattr(
        'data_sources.utils._read_ftp_file_bytes',
        lambda _data_source, _path: b'{"id": 1, "label": "ok"}\n{"id": 2, "label": "ng"}\n',
    )

    records = parse_structured_task_data(
        {'relative_path': 'ftp-storage://101/outputs/result.jsonl', 'file_type': 'jsonl'},
        data_source,
        storage_type='ftp',
    )

    assert records == [
        {'id': 1, 'label': 'ok'},
        {'id': 2, 'label': 'ng'},
    ]


def test_parse_structured_ftp_csv_with_chinese_filename(monkeypatch):
    data_source = _build_data_source('ftp')

    monkeypatch.setattr(
        'data_sources.utils._read_ftp_file_bytes',
        lambda _ds, _path: b'col1,col2\na,1\nb,2\n',
    )

    records = parse_structured_task_data(
        {'relative_path': '沐雪（中文）训练集.csv', 'file_type': 'csv'},
        data_source,
        storage_type='ftp',
    )

    assert records == [
        {'col1': 'a', 'col2': '1'},
        {'col1': 'b', 'col2': '2'},
    ]
