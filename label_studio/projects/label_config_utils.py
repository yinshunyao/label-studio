"""Helpers for judging whether a project's label_config is ready for labeling."""

from __future__ import annotations

import re
import xml.etree.ElementTree as ET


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


def _normalize_config_element(element: ET.Element) -> str:
    """Serialize element tree without Label/Choice children for structural comparison."""
    clone = ET.fromstring(ET.tostring(element, encoding='unicode'))
    for parent in clone.iter():
        for child in list(parent):
            tag = child.tag.split('}')[-1] if '}' in child.tag else child.tag
            if tag in ('Label', 'Choice'):
                parent.remove(child)
    return ET.tostring(clone, encoding='unicode')


def strip_label_choice_elements(config_xml: str) -> str:
    """Remove Label/Choice nodes and return normalized XML string for comparison."""
    if not config_xml or not str(config_xml).strip():
        return ''
    try:
        root = ET.fromstring(config_xml)
    except ET.ParseError:
        return str(config_xml).strip()
    return _normalize_config_element(root)


def is_label_only_config_change(old_config: str, new_config: str) -> bool:
    """
    Return True when new_config only differs from old_config in Label/Choice elements.
    Whitespace and label ordering differences are allowed.
    """
    old_norm = strip_label_choice_elements(old_config or '')
    new_norm = strip_label_choice_elements(new_config or '')
    if not old_norm and not new_norm:
        return True
    if not old_norm or not new_norm:
        return False
    return old_norm == new_norm


def assert_label_config_code_edit_allowed(user, old_config: str, new_config: str) -> None:
    """
    Raise PermissionError when user attempts structural XML changes without permission.
    超级管理员可任意修改；管理员/普通管理员可通过智能生成等方式提交完整配置；其他角色仅允许标签级变更。
    """
    from users.role_utils import can_edit_label_config_code, can_use_label_config_smart_generate

    if can_edit_label_config_code(user):
        return
    if can_use_label_config_smart_generate(user):
        return
    if is_label_only_config_change(old_config, new_config):
        return
    raise PermissionError('仅超级管理员可修改标注界面代码结构')
