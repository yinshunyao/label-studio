"""
系统标注模板级提示词读写与任务初始化。

每模板在 annotation_templates/**/config.yml 可选字段：
- smart_generate_prompt_template
- pre_annotate_prompt_template
"""

from __future__ import annotations

import logging
import pathlib
import re

import yaml
from core.utils.io import get_annotation_templates_dir, iter_annotation_template_configs, read_yaml

logger = logging.getLogger(__name__)

SMART_GENERATE_FIELD = 'smart_generate_prompt_template'
PRE_ANNOTATE_FIELD = 'pre_annotate_prompt_template'

# 历史英文 title / 前端展示名 -> 模板目录名（template_key）
_LEGACY_TEMPLATE_KEY_ALIASES: dict[str, str] = {
    'semantic segmentation with polygons': 'semantic-segmentation-with-polygons',
    'semantic segmentation with masks': 'semantic-segmentation-with-masks',
    'object detection with bounding boxes': 'object-detection-with-bounding-boxes',
    'image classification': 'image-classification',
    'optical character recognition': 'optical-character-recognition',
    'visual question answering': 'visual-question-answering',
    'visual genome': 'visual-genome',
    'image captioning': 'image-captioning',
    '语义分割（多边形）': 'semantic-segmentation-with-polygons',
    '语义分割（掩码）': 'semantic-segmentation-with-masks',
}

_template_index_cache: dict[str, tuple[pathlib.Path, dict]] | None = None


def invalidate_template_index_cache() -> None:
    global _template_index_cache
    _template_index_cache = None


def _normalize_lookup_key(value: str | None) -> str:
    return str(value or '').strip()


def _slugify_lookup_key(value: str) -> str:
    return _normalize_lookup_key(value).lower().replace('_', '-').replace(' ', '-')


def _build_template_index() -> dict[str, tuple[pathlib.Path, dict]]:
    templates_root = pathlib.Path(get_annotation_templates_dir()).resolve()
    index: dict[str, tuple[pathlib.Path, dict]] = {}

    def _register(key: str | None, config_file: pathlib.Path, config: dict) -> None:
        normalized = _normalize_lookup_key(key)
        if normalized:
            index[normalized] = (config_file, config)
        slug = _slugify_lookup_key(normalized) if normalized else ''
        if slug:
            index[slug] = (config_file, config)

    for config_file in iter_annotation_template_configs(templates_root):
        config = read_yaml(config_file) or {}
        template_key = config_file.parent.name
        _register(template_key, config_file, config)
        _register(config.get('title'), config_file, config)
        _register(config.get('name'), config_file, config)

    for alias, template_key in _LEGACY_TEMPLATE_KEY_ALIASES.items():
        entry = index.get(template_key)
        if entry:
            _register(alias, entry[0], entry[1])

    return index


def _get_template_index() -> dict[str, tuple[pathlib.Path, dict]]:
    global _template_index_cache
    if _template_index_cache is None:
        _template_index_cache = _build_template_index()
    return _template_index_cache


def find_system_template_yaml(template_id: str):
    """根据模板 template_key、title、name 或历史别名查找 config.yml 路径及解析内容。"""
    lookup = _normalize_lookup_key(template_id)
    if not lookup:
        return None, None

    index = _get_template_index()
    hit = index.get(lookup) or index.get(_slugify_lookup_key(lookup))
    if hit:
        return hit

    legacy_key = _LEGACY_TEMPLATE_KEY_ALIASES.get(lookup) or _LEGACY_TEMPLATE_KEY_ALIASES.get(
        _slugify_lookup_key(lookup)
    )
    if legacy_key:
        return index.get(legacy_key)

    return None, None


def _default_smart_generate_prompt_template() -> str:
    from projects.tasks_center_api import LABEL_CODE_GENERATION_PROMPT_TEMPLATE

    return LABEL_CODE_GENERATION_PROMPT_TEMPLATE


def _default_pre_annotate_prompt_template() -> str:
    from pre_annotate.prompt_generator import SYSTEM_PROMPT_TEMPLATE

    return SYSTEM_PROMPT_TEMPLATE


def get_smart_generate_prompt_template(template_id: str | None = None) -> str:
    if template_id:
        _, config = find_system_template_yaml(template_id)
        custom = (config or {}).get(SMART_GENERATE_FIELD)
        if isinstance(custom, str) and custom.strip():
            return custom
    return _default_smart_generate_prompt_template()


def get_pre_annotate_prompt_template(template_id: str | None = None) -> str:
    if template_id:
        _, config = find_system_template_yaml(template_id)
        custom = (config or {}).get(PRE_ANNOTATE_FIELD)
        if isinstance(custom, str) and custom.strip():
            return custom
    return _default_pre_annotate_prompt_template()


def _strip_html(text: str) -> str:
    cleaned = re.sub(r'<[^>]+>', ' ', text or '')
    return re.sub(r'\s+', ' ', cleaned).strip()


def _extract_template_purpose(config: dict | None) -> str:
    if not config:
        return ''
    for key in ('description', 'task', 'doc_url', 'details'):
        raw = config.get(key)
        if isinstance(raw, str) and raw.strip():
            return _strip_html(raw)
    return ''


def build_pre_annotate_placeholder_context(template_id: str | None = None) -> dict[str, str]:
    """
    预标注提示词外壳占位变量：由模板元数据（名称、用途）合成角色定义与任务目标。
    """
    config_file, config = find_system_template_yaml(template_id) if template_id else (None, None)
    config = config or {}
    template_key = config_file.parent.name if config_file is not None else ''

    template_name = (
        _normalize_lookup_key(config.get('title'))
        or _normalize_lookup_key(config.get('name'))
        or _normalize_lookup_key(template_key)
        or _normalize_lookup_key(template_id)
    )
    template_description = _extract_template_purpose(config)

    if template_name:
        role_definition = f'你是「{template_name}」标注场景下的专业标注助手。'
    else:
        role_definition = '你是一个专业的标注助手。'

    if template_description:
        task_goal = template_description
    elif template_name:
        task_goal = f'按照「{template_name}」模板要求，对输入数据进行准确标注，并严格遵循输出格式。'
    else:
        task_goal = '对输入数据进行准确标注，并严格遵循输出格式。'

    return {
        'template_name': template_name,
        'template_description': template_description,
        'role_definition': role_definition,
        'task_goal': task_goal,
    }


def render_pre_annotate_prompt_shell(shell: str, values: dict[str, str]) -> str:
    text = str(shell or '')
    for key, value in (values or {}).items():
        text = text.replace(f'{{{key}}}', value if value is not None else '')
    return text


def get_template_prompt_payload(template_id: str) -> dict | None:
    config_file, config = find_system_template_yaml(template_id)
    if config is None:
        return None
    smart = config.get(SMART_GENERATE_FIELD)
    pre = config.get(PRE_ANNOTATE_FIELD)
    resolved_id = _normalize_lookup_key(config.get('title')) or config_file.parent.name
    return {
        'template_id': resolved_id,
        'template_key': config_file.parent.name,
        SMART_GENERATE_FIELD: smart if isinstance(smart, str) else '',
        PRE_ANNOTATE_FIELD: pre if isinstance(pre, str) else '',
        'default_smart_generate_prompt_template': _default_smart_generate_prompt_template(),
        'default_pre_annotate_prompt_template': _default_pre_annotate_prompt_template(),
        'smart_generate_customized': bool(isinstance(smart, str) and smart.strip()),
        'pre_annotate_customized': bool(isinstance(pre, str) and pre.strip()),
    }


def save_template_prompt_fields(
    template_id: str,
    *,
    smart_generate_prompt_template: str | None = None,
    pre_annotate_prompt_template: str | None = None,
    reset_smart_generate: bool = False,
    reset_pre_annotate: bool = False,
) -> bool:
    config_file, template_config = find_system_template_yaml(template_id)
    if config_file is None or template_config is None:
        return False

    if reset_smart_generate:
        template_config.pop(SMART_GENERATE_FIELD, None)
    elif smart_generate_prompt_template is not None:
        value = smart_generate_prompt_template.strip()
        if value:
            template_config[SMART_GENERATE_FIELD] = smart_generate_prompt_template
        else:
            template_config.pop(SMART_GENERATE_FIELD, None)

    if reset_pre_annotate:
        template_config.pop(PRE_ANNOTATE_FIELD, None)
    elif pre_annotate_prompt_template is not None:
        value = pre_annotate_prompt_template.strip()
        if value:
            template_config[PRE_ANNOTATE_FIELD] = pre_annotate_prompt_template
        else:
            template_config.pop(PRE_ANNOTATE_FIELD, None)

    with open(config_file, 'w', encoding='utf-8') as file_obj:
        yaml.safe_dump(template_config, file_obj, allow_unicode=True, sort_keys=False)
    invalidate_template_index_cache()
    return True


def _resolve_label_config_for_prompt(template_id: str | None, label_config: str | None) -> str:
    """优先使用任务 label_config；为空时回退到系统模板默认 XML。"""
    effective = str(label_config or '').strip()
    if effective:
        return effective
    if not template_id:
        return ''
    _, config = find_system_template_yaml(template_id)
    if not config:
        return ''
    template_config = config.get('config')
    return template_config.strip() if isinstance(template_config, str) else ''


def try_generate_pre_annotate_prompt(template_id: str | None, label_config: str) -> str | None:
    effective_label_config = _resolve_label_config_for_prompt(template_id, label_config)
    if not effective_label_config:
        return None
    from pre_annotate.prompt_generator import generate_system_prompt

    shell = get_pre_annotate_prompt_template(template_id)
    try:
        return generate_system_prompt(
            effective_label_config,
            system_prompt_template=shell,
            template_id=template_id,
        )
    except Exception as exc:
        logger.info(
            'Skip auto pre-annotate prompt for template=%s: %s',
            template_id,
            exc,
        )
        return None


def try_init_project_pre_annotate_prompt(project, *, template_id: str | None, label_config: str) -> bool:
    """任务尚无预标注提示词时，按模板生成并写入 project。"""
    existing = getattr(project, 'pre_annotate_system_prompt', None) or ''
    if isinstance(existing, str) and existing.strip():
        return False
    generated = try_generate_pre_annotate_prompt(template_id, label_config)
    if not generated:
        return False
    project.pre_annotate_system_prompt = generated
    return True
