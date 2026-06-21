"""Helpers for judging whether a project's label_config is ready for labeling."""

from __future__ import annotations

import re


def label_config_enables_markdown_editor(label_config: str) -> bool:
    return bool(
        re.search(
            r'<Text\b[^>]*\bmarkdownEditor\s*=\s*["\']?true["\']?',
            label_config or '',
            re.IGNORECASE,
        )
    )


def label_config_has_pdf_object_tag(label_config: str) -> bool:
    return bool(re.search(r'<Pdf\b', label_config or '', re.IGNORECASE))


def project_config_ready_for_labeling(project) -> bool:
    """
    True when labeling UI can open: classic control tags exist, or PDF-MD markdown editor template.
    """
    try:
        parsed = project.get_parsed_config() or {}
    except Exception:
        parsed = {}

    if len(parsed) > 0:
        return True

    label_config = (getattr(project, 'label_config', None) or '').strip()
    if not label_config:
        return False

    if label_config_enables_markdown_editor(label_config) and label_config_has_pdf_object_tag(label_config):
        return True

    return False
