"""任务配置置信度阈值是否必填/生效的判定。"""

from __future__ import annotations


def task_config_applies_confidence_threshold(data: dict) -> bool:
    """
    开启预标注时，置信度阈值是否参与校验与推理。

    - 显式设置 confidence_threshold_enabled 时以其为准。
    - 未设置时兼容历史任务：曾保存过 confidence_threshold 数值则视为启用。
    """
    if not data.get('preannotation_enabled'):
        return False

    if 'confidence_threshold_enabled' in data and data.get('confidence_threshold_enabled') is not None:
        return bool(data.get('confidence_threshold_enabled'))

    return data.get('confidence_threshold') is not None


def task_config_requires_confidence_threshold(data: dict) -> bool:
    """保存任务配置时是否必须填写 confidence_threshold(0-100)。"""
    return task_config_applies_confidence_threshold(data)
