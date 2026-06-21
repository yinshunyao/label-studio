"""预标注 result 列表归一化（置信度、文本 span 偏移等）。"""

from __future__ import annotations

import logging
import re
from typing import Any, Optional

logger = logging.getLogger(__name__)

_SPAN_RESULT_TYPES = frozenset({'labels', 'textlabels'})
_TEXT_OBJECT_TAG_PATTERN = re.compile(
    r'<(?:Text|HyperText|Paragraphs|List|Chat|Table|PDF)\b[^>]*\bname=["\'](?P<name>[^"\']+)["\'][^>]*\bvalue=["\']\$(?P<field>[^"\']+)["\']',
    re.IGNORECASE,
)
_TEXT_OBJECT_TAG_PATTERN_ALT = re.compile(
    r'<(?:Text|HyperText|Paragraphs|List|Chat|Table|PDF)\b[^>]*\bvalue=["\']\$(?P<field>[^"\']+)["\'][^>]*\bname=["\'](?P<name>[^"\']+)["\']',
    re.IGNORECASE,
)


def normalize_taxonomy_paths(taxonomy: list | None) -> list:
    """
    Taxonomy value must be a list of paths (list[list[str]]).
    LLM output sometimes uses flat strings, which the editor iterates char-by-char.
    """
    if not isinstance(taxonomy, list) or not taxonomy:
        return []

    if all(isinstance(item, str) and item for item in taxonomy):
        return [[str(item) for item in taxonomy]]

    normalized: list = []
    for path in taxonomy:
        if isinstance(path, list):
            cleaned = [str(item) for item in path if item]
            if cleaned:
                normalized.append(cleaned)
        elif path:
            normalized.append([str(path)])
    return normalized


def normalize_taxonomy_result_values(result: list | None) -> list:
    """Normalize taxonomy paths inside prediction/annotation result items."""
    if not isinstance(result, list):
        return []

    normalized: list = []
    for item in result:
        if not isinstance(item, dict):
            continue
        row = dict(item)
        if str(row.get('type') or '').lower() != 'taxonomy':
            normalized.append(row)
            continue

        value = row.get('value')
        if not isinstance(value, dict):
            normalized.append(row)
            continue

        taxonomy = value.get('taxonomy')
        if taxonomy is None:
            normalized.append(row)
            continue

        new_value = dict(value)
        new_value['taxonomy'] = normalize_taxonomy_paths(taxonomy)
        row['value'] = new_value
        normalized.append(row)
    return normalized


def normalize_prediction_result_scores(result: list | None) -> list:
    """
    校验并规范化每条 result 顶层的 score（0~1 浮点）。
    无 score 或非法值时移除该字段，由前端决定是否展示。
    """
    if not isinstance(result, list):
        return []

    normalized: list = []
    for item in result:
        if not isinstance(item, dict):
            continue
        row = dict(item)
        if 'score' in row:
            try:
                score = float(row['score'])
                row['score'] = round(max(0.0, min(1.0, score)), 4)
            except (TypeError, ValueError):
                row.pop('score', None)
        normalized.append(row)
    return normalize_taxonomy_result_values(normalized)


def _parse_text_object_fields(label_config: str) -> dict[str, str]:
    """object tag name → task.data 字段名（如 text → corefText）。"""
    mapping: dict[str, str] = {}
    if not label_config:
        return mapping
    for pattern in (_TEXT_OBJECT_TAG_PATTERN, _TEXT_OBJECT_TAG_PATTERN_ALT):
        for match in pattern.finditer(label_config):
            mapping[match.group('name')] = match.group('field')
    return mapping


def _plain_text_from_field(value: Any) -> str:
    if value is None:
        return ''
    if isinstance(value, str):
        return value
    if isinstance(value, (int, float, bool)):
        return str(value)
    if isinstance(value, (dict, list)):
        import json
        try:
            return json.dumps(value, ensure_ascii=False)
        except Exception:
            return str(value)
    return str(value)


def resolve_span_source_text(
    *,
    to_name: str,
    label_config: str = '',
    task_data: dict | None = None,
    fallback_text: str = '',
) -> str:
    """解析与前端 Text 对象一致的源文本，供 span 偏移校正。"""
    task_data = task_data or {}
    field_map = _parse_text_object_fields(label_config)
    field_name = field_map.get(to_name)
    if field_name and field_name in task_data:
        return _plain_text_from_field(task_data.get(field_name))
    if fallback_text and '\n[' not in fallback_text and not fallback_text.startswith('['):
        return fallback_text
    if len(field_map) == 1:
        only_field = next(iter(field_map.values()))
        return _plain_text_from_field(task_data.get(only_field))
    return fallback_text


def _find_span_offsets(source: str, snippet: str, hint_start: int | None = None) -> tuple[int, int] | None:
    snippet = (snippet or '').strip()
    if not source or not snippet:
        return None

    candidates: list[tuple[int, int]] = []

    def _add_at(start: int) -> None:
        end = start + len(snippet)
        if start >= 0 and end <= len(source) and source[start:end] == snippet:
            candidates.append((start, end))

    if hint_start is not None and 0 <= hint_start < len(source):
        _add_at(hint_start)
        for delta in range(-15, 16):
            _add_at(hint_start + delta)

    pos = 0
    while True:
        idx = source.find(snippet, pos)
        if idx < 0:
            break
        _add_at(idx)
        pos = idx + 1

    if not candidates:
        return None

    if hint_start is not None:
        candidates.sort(key=lambda item: abs(item[0] - hint_start))
    return candidates[0]


def normalize_text_span_offsets(
    result: list | None,
    *,
    label_config: str = '',
    task_data: dict | None = None,
    fallback_text: str = '',
) -> list:
    """
    按 value.text 在源文本中重新定位 span，修正大模型返回的错误 start/end。
    Label Studio 约定：start 含、end 不含（同 Python 切片 text[start:end]）。
    """
    if not isinstance(result, list):
        return []

    normalized: list = []
    for item in result:
        if not isinstance(item, dict):
            continue
        row = dict(item)
        result_type = str(row.get('type') or '').lower()
        if result_type not in _SPAN_RESULT_TYPES:
            normalized.append(row)
            continue

        value = row.get('value')
        if not isinstance(value, dict):
            normalized.append(row)
            continue

        snippet = value.get('text')
        if not isinstance(snippet, str) or not snippet.strip():
            normalized.append(row)
            continue

        to_name = str(row.get('to_name') or '')
        source = resolve_span_source_text(
            to_name=to_name,
            label_config=label_config,
            task_data=task_data,
            fallback_text=fallback_text,
        )
        if not source:
            normalized.append(row)
            continue

        hint_start = None
        try:
            if value.get('start') is not None:
                hint_start = int(value['start'])
        except (TypeError, ValueError):
            hint_start = None

        located = _find_span_offsets(source, snippet, hint_start=hint_start)
        if located:
            start, end = located
            new_value = dict(value)
            new_value['start'] = start
            new_value['end'] = end
            new_value['text'] = source[start:end]
            row['value'] = new_value
        else:
            logger.warning(
                '[预标注] 无法在源文本中定位 span: to_name=%s snippet=%r',
                to_name,
                snippet[:40],
            )
        normalized.append(row)
    return normalized
