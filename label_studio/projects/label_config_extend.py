"""
任务 label_config / task_config.labels 动态扩展（与卡片分类「添加标签」一致）。

用于小模型预标注：将模型 class_name 或推理结果中的标签名追加到任务配置，避免 YOLO label_map 为空导致预测被丢弃。
"""

from __future__ import annotations

import logging
from typing import Iterable

from django.db import transaction

logger = logging.getLogger(__name__)

# result.type -> value 内标签字段名（小写 type）
_RESULT_LABEL_KEYS = {
    'choices': 'choices',
    'taxonomy': 'taxonomy',
    'rectanglelabels': 'rectanglelabels',
    'polygonlabels': 'polygonlabels',
    'brushlabels': 'brushlabels',
    'keypointlabels': 'keypointlabels',
    'ellipselabels': 'ellipselabels',
    'hypertextlabels': 'hypertextlabels',
    'textlabels': 'textlabels',
    'labels': 'labels',
}


def collect_label_names_from_prediction_results(results) -> set[str]:
    """从 Label Studio 格式的预标注 result 列表中提取标签名。"""
    names: set[str] = set()
    if not isinstance(results, list):
        return names
    for item in results:
        if not isinstance(item, dict):
            continue
        item_type = str(item.get('type') or '').lower()
        value = item.get('value')
        if not isinstance(value, dict):
            continue
        key = _RESULT_LABEL_KEYS.get(item_type)
        if not key:
            continue
        labels = value.get(key)
        if not isinstance(labels, list):
            continue
        for lbl in labels:
            if isinstance(lbl, str) and lbl.strip():
                names.add(lbl.strip())
    return names


def extend_project_labels(project, label_names: Iterable[str]) -> list[str]:
    """
    将标签名追加到项目的 task_config.labels 与 label_config（不删除已有标签）。

    Returns:
        本次新写入的标签名列表（已存在则跳过）。
    """
    from projects.tasks_center_api import (
        append_labels_to_config,
        get_template_config_by_id,
        _default_label_background,
        _normalize_task_config_labels,
    )

    cleaned = []
    seen_input = set()
    for raw in label_names:
        name = str(raw or '').strip()
        if not name or name in seen_input:
            continue
        seen_input.add(name)
        cleaned.append(name)
    if not cleaned:
        return []

    task_config = dict(project.task_config or project.task_config_draft or {})
    labels = _normalize_task_config_labels(task_config.get('labels') or [])
    existing = {item['value'] for item in labels}

    new_entries = []
    for name in cleaned:
        if name in existing:
            continue
        entry = {'value': name, 'background': _default_label_background(name)}
        new_entries.append(entry)
        existing.add(name)
        labels.append(entry)

    if not new_entries:
        return []

    label_config = project.label_config or ''
    if label_config.strip():
        new_label_config = append_labels_to_config(label_config, new_entries)
    else:
        template_id = task_config.get('template_id')
        template_config = get_template_config_by_id(template_id) if template_id else None
        if template_config:
            new_label_config = append_labels_to_config(template_config, labels)
        else:
            new_label_config = label_config

    task_config['labels'] = labels
    update_fields = ['task_config']
    with transaction.atomic():
        project.task_config = task_config
        if project.task_config_draft:
            draft = dict(project.task_config_draft)
            draft['labels'] = labels
            project.task_config_draft = draft
            update_fields.append('task_config_draft')
        if new_label_config:
            project.label_config = new_label_config
            update_fields.append('label_config')
        project.save(update_fields=update_fields)

    added = [entry['value'] for entry in new_entries]
    logger.info(
        '[标签扩展] project_id=%s 新增标签 %d 个: %s',
        project.id,
        len(added),
        added[:20],
    )
    return added


def resolve_small_model_class_names(service) -> list[str]:
    """解析小模型服务的类别名列表（当前以 YOLO capabilities 为准）。"""
    if service is None:
        return []
    try:
        from model_services.api import _extract_model_class_names

        payload = _extract_model_class_names(service)
        names = payload.get('class_names') or []
        return [str(n).strip() for n in names if str(n).strip()]
    except Exception as exc:
        logger.warning('[标签扩展] 解析小模型 class_names 失败: service_id=%s, %s', getattr(service, 'id', None), exc)
        return []


def sync_small_model_class_names_into_project(project, service) -> list[str]:
    """预标注开始前：将模型 class_name 并入任务标签配置。"""
    class_names = resolve_small_model_class_names(service)
    if not class_names:
        return []
    return extend_project_labels(project, class_names)


def extend_project_labels_from_prediction_results(project, results) -> list[str]:
    """预标注单条推理后：将结果中的标签名并入任务（幂等追加）。"""
    names = collect_label_names_from_prediction_results(results)
    if not names:
        return []
    return extend_project_labels(project, sorted(names))
