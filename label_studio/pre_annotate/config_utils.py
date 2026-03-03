"""
预标注配置工具函数。

统一处理配置中的布尔值解析，避免 bool("false") == True 导致的误判。
"""

from typing import Any

TRUE_VALUES = {'1', 'true', 'yes', 'y', 'on'}
FALSE_VALUES = {'0', 'false', 'no', 'n', 'off', ''}


def normalize_bool(value: Any, default: bool = False) -> bool:
    """
    将任意配置值规范化为布尔值。

    - None -> default
    - bool -> 原值
    - 数字 -> 非 0 为 True
    - 字符串 -> 支持 true/false/1/0/yes/no/on/off（大小写不敏感）
    - 其他类型 -> 使用 Python bool 语义兜底
    """
    if value is None:
        return default

    if isinstance(value, bool):
        return value

    if isinstance(value, (int, float)):
        return value != 0

    if isinstance(value, str):
        normalized = value.strip().lower()
        if normalized in TRUE_VALUES:
            return True
        if normalized in FALSE_VALUES:
            return False
        return default

    return bool(value)
