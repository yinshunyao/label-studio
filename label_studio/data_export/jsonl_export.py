"""Export tasks as JSON Lines (one ExportDataSerializer object per line)."""
from __future__ import annotations

import json
import logging
import os
from typing import Any, Iterable, List, Sequence

logger = logging.getLogger(__name__)

JSONL_EXPORT_FORMAT_NAME = 'JSONL'

_JSONL_EXPORT_FORMAT_ENTRY = {
    'name': JSONL_EXPORT_FORMAT_NAME,
    'title': 'JSON Lines',
    'description': (
        'Export each quality-passed task as one JSON object per line (UTF-8). '
        'Suitable for downstream quality evaluation (e.g. Dingo).'
    ),
    'tags': ['text tagging'],
}


def get_jsonl_export_format_entry() -> dict:
    return dict(_JSONL_EXPORT_FORMAT_ENTRY)


def write_jsonl(tasks: Sequence[Any], output_path: str) -> int:
    """
    Write tasks to a UTF-8 JSONL file.

    Each line is one JSON object with the same structure as a single element
    of the JSON array export (ExportDataSerializer output).

    Returns:
        Number of lines written.
    """
    os.makedirs(os.path.dirname(os.path.abspath(output_path)) or '.', exist_ok=True)
    line_count = 0
    with open(output_path, 'w', encoding='utf-8') as handle:
        for task in tasks or []:
            if not isinstance(task, dict):
                continue
            handle.write(json.dumps(task, ensure_ascii=False))
            handle.write('\n')
            line_count += 1
    return line_count


def write_jsonl_to_temp_file(tasks: Sequence[Any], tmp_dir: str, filename: str = 'export.jsonl') -> str:
    """Write JSONL under tmp_dir and return the absolute path."""
    path = os.path.join(tmp_dir, filename)
    write_jsonl(tasks, path)
    return os.path.abspath(path)
