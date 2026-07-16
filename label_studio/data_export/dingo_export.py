"""Export quality-passed tasks into Dingo evaluation-friendly JSONL/CSV.

Dingo engine expectations (dingo-python):
- JSONL: one JSON object per line → one eval sample (JsonLineConverter).
- Default evaluator maps ``fields.content → content``; rules read string
  ``input_data.content`` (``.strip()`` / ``.encode()``).
- Native CSV format also treats each data row as one sample.

Therefore mode=dingo must emit flat rows with non-empty string ``content``.
Tabular CSV referenced from task.data is expanded row-by-row.
"""
from __future__ import annotations

import csv
import json
import logging
import os
import re
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

logger = logging.getLogger(__name__)

CONTENT_FIELD_PRIORITY: Tuple[str, ...] = (
    'content',
    'text',
    'markdown_text',
    'markdown',
    'raw_text',
    'article',
    'article_content',
    'prompt',
    'question',
    'data_file_content',
)

OPTIONAL_PASSTHROUGH_KEYS: Tuple[str, ...] = (
    'article_id',
    'prompt',
    'question',
    'context',
    'label',
)

# Prefer these task.data keys when locating a tabular CSV URI.
TABULAR_URI_FIELD_PRIORITY: Tuple[str, ...] = (
    'csv',
    'data_file',
    'timeseriesUrl',
    'table',
    'file',
)

_URI_OR_PATH_RE = re.compile(
    r'^(?:https?://|local-storage://|s3://|gs://|/|\\\\|[a-zA-Z]:\\)',
    re.IGNORECASE,
)
_MIN_FALLBACK_LEN = 8


def _is_probable_uri_or_path(value: str) -> bool:
    text = (value or '').strip()
    if not text:
        return True
    if _URI_OR_PATH_RE.match(text):
        return True
    if text.startswith('local-storage:'):
        return True
    # Relative storage-ish paths with a file extension and no whitespace.
    if ' ' not in text and '/' in text and '.' in text.rsplit('/', 1)[-1]:
        return True
    return False


def _looks_like_csv_ref(value: str) -> bool:
    text = (value or '').strip()
    if not text:
        return False
    lower = text.lower().split('?', 1)[0]
    return lower.endswith('.csv')


def _first_nonempty_str(data: dict, keys: Iterable[str]) -> Optional[str]:
    for key in keys:
        value = data.get(key)
        if isinstance(value, str) and value.strip():
            return value
        if isinstance(value, list):
            parts = [str(item).strip() for item in value if str(item).strip()]
            if parts:
                return '\n'.join(parts)
    return None


def _content_from_textarea_annotations(task: dict) -> Optional[str]:
    chunks: List[str] = []
    for annotation in task.get('annotations') or []:
        if not isinstance(annotation, dict):
            continue
        for result in annotation.get('result') or []:
            if not isinstance(result, dict):
                continue
            if str(result.get('type') or '').lower() != 'textarea':
                continue
            value = result.get('value') or {}
            text = value.get('text') if isinstance(value, dict) else None
            if isinstance(text, list):
                chunks.extend(str(item) for item in text if str(item).strip())
            elif isinstance(text, str) and text.strip():
                chunks.append(text)
    joined = '\n'.join(chunks).strip()
    return joined or None


def _content_from_other_strings(data: dict) -> Optional[str]:
    priority = set(CONTENT_FIELD_PRIORITY)
    candidates: List[str] = []
    for key, value in data.items():
        if key in priority or key in OPTIONAL_PASSTHROUGH_KEYS:
            continue
        if not isinstance(value, str):
            continue
        text = value.strip()
        if len(text) < _MIN_FALLBACK_LEN:
            continue
        if _is_probable_uri_or_path(text):
            continue
        candidates.append(text)
    if not candidates:
        return None
    # Prefer the longest textual field as a heuristic.
    candidates.sort(key=len, reverse=True)
    return candidates[0]


def extract_content_from_task(task: dict) -> Optional[str]:
    """Extract evaluable plain text from a Label Studio task dict (non-tabular)."""
    if not isinstance(task, dict):
        return None
    data = task.get('data') if isinstance(task.get('data'), dict) else {}
    content = _first_nonempty_str(data, CONTENT_FIELD_PRIORITY)
    if content:
        return content
    content = _content_from_textarea_annotations(task)
    if content:
        return content
    return _content_from_other_strings(data)


def find_tabular_csv_uri(data: dict) -> Optional[str]:
    """Return the best CSV file URI/path from task.data, if any."""
    if not isinstance(data, dict):
        return None
    for key in TABULAR_URI_FIELD_PRIORITY:
        value = data.get(key)
        if isinstance(value, str) and _looks_like_csv_ref(value):
            return value.strip()
    for value in data.values():
        if isinstance(value, str) and _looks_like_csv_ref(value) and _is_probable_uri_or_path(value):
            return value.strip()
    return None


def resolve_csv_path(uri: str) -> Optional[Path]:
    """Resolve local-storage:// or existing filesystem path to a readable CSV Path."""
    text = (uri or '').strip()
    if not text:
        return None
    try:
        from data_sources.local_storage_access import is_local_storage_path, resolve_local_storage_path

        if is_local_storage_path(text):
            path = resolve_local_storage_path(text)
            return path if path.is_file() else None
    except Exception as exc:  # pragma: no cover - env without Django settings
        logger.warning('Failed to resolve local-storage path %s: %s', text, exc)

    path = Path(text)
    if path.is_file():
        return path
    return None


def _content_from_csv_row(row: Dict[str, str]) -> Optional[str]:
    content = _first_nonempty_str(row, CONTENT_FIELD_PRIORITY)
    if content:
        return content
    parts: List[str] = []
    for key, value in row.items():
        text = str(value).strip() if value is not None else ''
        if not text:
            continue
        parts.append(f'{key}: {text}')
    return '\n'.join(parts) if parts else None


def expand_csv_file_to_dingo_rows(csv_path: Path, task_id: Any) -> List[Dict[str, Any]]:
    """Expand a CSV file into Dingo samples (one row → one sample with content)."""
    encodings = ('utf-8-sig', 'utf-8', 'gbk', 'gb2312', 'latin-1')
    last_error: Optional[Exception] = None
    for encoding in encodings:
        try:
            with open(csv_path, 'r', encoding=encoding, newline='') as handle:
                reader = csv.DictReader(handle)
                if not reader.fieldnames:
                    return []
                rows: List[Dict[str, Any]] = []
                for index, raw in enumerate(reader, start=1):
                    if not isinstance(raw, dict):
                        continue
                    normalized = {
                        str(key).strip() if key is not None else f'column_{i}': (
                            (value.strip() if isinstance(value, str) else str(value) if value is not None else '')
                        )
                        for i, (key, value) in enumerate(raw.items())
                    }
                    if not any(str(v).strip() for v in normalized.values()):
                        continue
                    content = _content_from_csv_row(normalized)
                    if not content:
                        continue
                    sample: Dict[str, Any] = {
                        'id': f'{task_id}_{index}',
                        'content': content,
                        'ls_task_id': str(task_id) if task_id is not None else '',
                        'row_index': index,
                    }
                    for key, value in normalized.items():
                        if key in ('id', 'content', 'ls_task_id', 'row_index'):
                            continue
                        if value == '':
                            continue
                        sample[key] = value
                    rows.append(sample)
                return rows
        except UnicodeDecodeError as exc:
            last_error = exc
            continue
        except Exception as exc:
            logger.warning('Failed to expand CSV %s: %s', csv_path, exc)
            return []
    if last_error:
        logger.warning('Failed to decode CSV %s: %s', csv_path, last_error)
    return []


def task_to_dingo_row(task: dict) -> Optional[Dict[str, Any]]:
    """
    Convert one LS text-like task into a single Dingo row: {id, content, ...}.

    Returns None when content cannot be extracted.
    """
    if not isinstance(task, dict):
        return None
    content = extract_content_from_task(task)
    if not content or not str(content).strip():
        return None

    row: Dict[str, Any] = {
        'id': str(task.get('id') if task.get('id') is not None else ''),
        'content': str(content),
    }
    data = task.get('data') if isinstance(task.get('data'), dict) else {}
    for key in OPTIONAL_PASSTHROUGH_KEYS:
        if key == 'content':
            continue
        value = data.get(key)
        if value is None or value == '':
            continue
        if key not in row:
            row[key] = value
    return row


def task_to_dingo_rows(task: dict) -> List[Dict[str, Any]]:
    """Convert one LS task into zero or more Dingo samples."""
    if not isinstance(task, dict):
        return []
    data = task.get('data') if isinstance(task.get('data'), dict) else {}
    csv_uri = find_tabular_csv_uri(data)
    if csv_uri:
        csv_path = resolve_csv_path(csv_uri)
        if csv_path is not None:
            expanded = expand_csv_file_to_dingo_rows(csv_path, task.get('id'))
            if expanded:
                return expanded
            logger.warning(
                'CSV referenced by task %s resolved but produced no rows: %s',
                task.get('id'),
                csv_path,
            )
        else:
            logger.warning(
                'CSV referenced by task %s could not be resolved: %s',
                task.get('id'),
                csv_uri,
            )

    one = task_to_dingo_row(task)
    return [one] if one else []


def tasks_to_dingo_rows(tasks: Sequence[Any]) -> List[Dict[str, Any]]:
    rows: List[Dict[str, Any]] = []
    for task in tasks or []:
        rows.extend(task_to_dingo_rows(task if isinstance(task, dict) else {}))
    return rows


def write_dingo_jsonl(rows: Sequence[Dict[str, Any]], output_path: str) -> int:
    os.makedirs(os.path.dirname(os.path.abspath(output_path)) or '.', exist_ok=True)
    line_count = 0
    with open(output_path, 'w', encoding='utf-8') as handle:
        for row in rows or []:
            handle.write(json.dumps(row, ensure_ascii=False))
            handle.write('\n')
            line_count += 1
    return line_count


def write_dingo_csv(rows: Sequence[Dict[str, Any]], output_path: str) -> int:
    os.makedirs(os.path.dirname(os.path.abspath(output_path)) or '.', exist_ok=True)
    fieldnames = ['id', 'content']
    extra = []
    for row in rows or []:
        for key in row.keys():
            if key not in fieldnames and key not in extra:
                extra.append(key)
    fieldnames = fieldnames + extra
    with open(output_path, 'w', encoding='utf-8', newline='') as handle:
        writer = csv.DictWriter(handle, fieldnames=fieldnames, extrasaction='ignore')
        writer.writeheader()
        for row in rows or []:
            writer.writerow({key: row.get(key, '') for key in fieldnames})
    return len(rows or [])


# ---------------------------------------------------------------------------
# model_app mode: instruction + output for 模型应用评测
# ---------------------------------------------------------------------------

_INSTRUCTION_KEYS: Tuple[str, ...] = (
    'instruction',
    'prompt',
    'question',
    'query',
    'input_text',
)
_OUTPUT_KEYS: Tuple[str, ...] = (
    'output',
    'response',
    'answer',
    'completion',
    'target',
)
_INPUT_KEYS: Tuple[str, ...] = (
    'input',
    'context',
    'extra_input',
)

# Internal marker: keys added by enrich that must not appear as mapping "source fields".
DINGO_INJECTED_FIELDS_KEY = '_dingo_injected_fields'
_MODEL_APP_INJECTABLE_KEYS: Tuple[str, ...] = (
    'instruction',
    'input',
    'output',
    'content',
)


def normalize_answers_to_text(value: Any) -> Optional[str]:
    """Flatten SQuAD-style answers / lists / plain strings into one answer text."""
    if value is None:
        return None
    if isinstance(value, str):
        text = value.strip()
        if not text:
            return None
        if text[0] in '{[':
            try:
                parsed = json.loads(text)
            except json.JSONDecodeError:
                return text
            return normalize_answers_to_text(parsed)
        return text
    if isinstance(value, dict):
        if 'text' in value:
            return normalize_answers_to_text(value.get('text'))
        for key in ('answer', 'output', 'response'):
            if key in value:
                got = normalize_answers_to_text(value.get(key))
                if got:
                    return got
        return None
    if isinstance(value, (list, tuple)):
        for item in value:
            got = normalize_answers_to_text(item)
            if got:
                return got
        return None
    text = str(value).strip()
    return text or None


def _pick_str(data: dict, keys: Sequence[str]) -> Optional[str]:
    for key in keys:
        if key not in data:
            continue
        value = data.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()
        if isinstance(value, list):
            parts = [str(item).strip() for item in value if str(item).strip()]
            if parts:
                return '\n'.join(parts)
    return None


def enrich_model_app_fields(row: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """
    Ensure a flat sample has instruction + output for model-application eval.

    Keeps source columns (question/context/answers/…) for downstream mapping UI.
    Newly written Alpaca/content keys are listed in ``_dingo_injected_fields`` so the
    mapping dropdown can exclude them and only offer true source columns.
    """
    if not isinstance(row, dict):
        return None
    instruction = _pick_str(row, _INSTRUCTION_KEYS)
    output = _pick_str(row, _OUTPUT_KEYS)
    if not output and 'answers' in row:
        output = normalize_answers_to_text(row.get('answers'))
    input_text = _pick_str(row, _INPUT_KEYS) or ''
    if not instruction or not output:
        return None
    original_keys = set(row.keys())
    enriched = dict(row)
    enriched['instruction'] = instruction
    enriched['output'] = output
    if input_text:
        enriched['input'] = input_text
    # Keep content for tooling that still expects a text blob.
    if not str(enriched.get('content') or '').strip():
        enriched['content'] = instruction
    if 'id' not in enriched or enriched.get('id') in (None, ''):
        enriched['id'] = ''
    else:
        enriched['id'] = str(enriched['id'])
    # Always stamp the marker (may be empty) so mapping UI can trust it vs. guess.
    enriched[DINGO_INJECTED_FIELDS_KEY] = [
        key
        for key in _MODEL_APP_INJECTABLE_KEYS
        if key in enriched and key not in original_keys
    ]
    return enriched


def expand_csv_file_to_model_app_rows(csv_path: Path, task_id: Any) -> List[Dict[str, Any]]:
    """Expand CSV then map each row into model_app instruction/output samples."""
    base_rows = expand_csv_file_to_dingo_rows(csv_path, task_id)
    out: List[Dict[str, Any]] = []
    for row in base_rows:
        enriched = enrich_model_app_fields(row)
        if enriched:
            out.append(enriched)
    return out


def task_to_model_app_rows(task: dict) -> List[Dict[str, Any]]:
    """Convert one LS task into zero or more model_app samples."""
    if not isinstance(task, dict):
        return []
    data = task.get('data') if isinstance(task.get('data'), dict) else {}
    csv_uri = find_tabular_csv_uri(data)
    if csv_uri:
        csv_path = resolve_csv_path(csv_uri)
        if csv_path is not None:
            expanded = expand_csv_file_to_model_app_rows(csv_path, task.get('id'))
            if expanded:
                return expanded
            logger.warning(
                'CSV referenced by task %s resolved but produced no model_app rows: %s',
                task.get('id'),
                csv_path,
            )
        else:
            logger.warning(
                'CSV referenced by task %s could not be resolved: %s',
                task.get('id'),
                csv_uri,
            )

    flat = {'id': str(task.get('id') if task.get('id') is not None else '')}
    for key, value in data.items():
        if value is None or value == '':
            continue
        flat[key] = value
    # Annotation textarea as fallback answer.
    if 'answers' not in flat and 'answer' not in flat and 'output' not in flat:
        ann_text = _content_from_textarea_annotations(task)
        if ann_text:
            flat['output'] = ann_text
    enriched = enrich_model_app_fields(flat)
    return [enriched] if enriched else []


def tasks_to_model_app_rows(tasks: Sequence[Any]) -> List[Dict[str, Any]]:
    rows: List[Dict[str, Any]] = []
    for task in tasks or []:
        rows.extend(task_to_model_app_rows(task if isinstance(task, dict) else {}))
    return rows


def write_model_app_csv(rows: Sequence[Dict[str, Any]], output_path: str) -> int:
    os.makedirs(os.path.dirname(os.path.abspath(output_path)) or '.', exist_ok=True)
    fieldnames = ['id', 'instruction', 'input', 'output']
    extra = []
    for row in rows or []:
        for key in row.keys():
            if key not in fieldnames and key not in extra:
                extra.append(key)
    fieldnames = fieldnames + extra
    with open(output_path, 'w', encoding='utf-8', newline='') as handle:
        writer = csv.DictWriter(handle, fieldnames=fieldnames, extrasaction='ignore')
        writer.writeheader()
        for row in rows or []:
            writer.writerow({key: row.get(key, '') for key in fieldnames})
    return len(rows or [])
