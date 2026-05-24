"""
预标注系统提示词生成器

根据标注任务的"标注界面"html代码和标注格式，生成大模型的系统提示词。
参考文档：doc/02. 设计文档/06 预标注/预标注大模型提示词.md

标注格式要求：
- 坐标采用相对于全图的百分比方式
- 格式参考 Label Studio 的标注结果格式
"""

import logging
import re
from typing import Optional

from pre_annotate.config_utils import normalize_bool

logger = logging.getLogger(__name__)

# 系统提示词模板
SYSTEM_PROMPT_TEMPLATE = """{role_definition}

## 任务目标
{task_goal}

## 标注界面定义
以下是标注界面的 HTML 配置代码，定义了标注任务的目标类型和结构：
```xml
{label_config}
```

## 标注对象
根据标注界面定义，你需要检测以下标注对象：
{label_descriptions}

## 输出格式要求
{format_instructions}

## 注意事项
1. 坐标采用相对于全图的百分比方式（0-100）
2. 严格按照上述 JSON 格式输出，不要输出其他任何文字说明或 markdown 标记
3. 如果图片中没有检测到任何目标，返回空数组 []
4. 每个检测结果中的 from_name、to_name、type 必须与标注界面定义一致
5. **每个标注项顶层必须包含 `score` 字段**：0~1 的浮点数，表示该条结果的置信度（如 `0.87`）；图像分类、检测框、关键点、分割等均须给出
"""

SCORE_FIELD_NOTE = """- score: 必填，0~1 浮点数，表示该条标注结果的置信度（保留 2~4 位小数，如 0.87）"""

# RectangleLabels 格式说明
RECTANGLE_LABELS_FORMAT = """请以 JSON 数组格式输出标注结果，每个标注项的格式为：
```json
[
  {{
    "from_name": "{from_name}",
    "to_name": "{to_name}",
    "type": "rectanglelabels",
    "score": 0.87,
    "value": {{
      "x": 13.39,
      "y": 11.16,
      "width": 20.54,
      "height": 13.39,
      "rotation": 0,
      "rectanglelabels": ["{example_label}"]
    }}
  }}
]
```
其中：
- x: 矩形框左上角的 x 坐标（百分比，0-100）
- y: 矩形框左上角的 y 坐标（百分比，0-100）
- width: 矩形框宽度（百分比，0-100）
- height: 矩形框高度（百分比，0-100）
- rotation: 旋转角度（默认为 0）
- rectanglelabels: 标签数组，只能包含以下标签之一：{labels_list}
{score_note}"""

# PolygonLabels 格式说明
POLYGON_LABELS_FORMAT = """请以 JSON 数组格式输出标注结果，每个标注项的格式为：
```json
[
  {{
    "from_name": "{from_name}",
    "to_name": "{to_name}",
    "type": "polygonlabels",
    "score": 0.87,
    "value": {{
      "points": [[10.5, 20.3], [30.2, 20.3], [30.2, 50.7], [10.5, 50.7]],
      "polygonlabels": ["{example_label}"]
    }}
  }}
]
```
其中：
- points: 多边形顶点坐标列表（百分比，0-100），每个点为 [x, y]
- polygonlabels: 标签数组，只能包含以下标签之一：{labels_list}
{score_note}"""

# BrushLabels 格式说明
BRUSH_LABELS_FORMAT = """请以 JSON 数组格式输出标注结果，每个标注项的格式为：
```json
[
  {{
    "from_name": "{from_name}",
    "to_name": "{to_name}",
    "type": "brushlabels",
    "score": 0.87,
    "value": {{
      "points": [[12.3, 20.1], [36.8, 21.5], [35.4, 48.2], [13.2, 47.7]],
      "brushlabels": ["{example_label}"]
    }}
  }}
]
```
其中：
- points: 分割区域的多边形顶点坐标列表（百分比，0-100），每个点为 [x, y]，至少 3 个点
- brushlabels: 标签数组，只能包含以下标签之一：{labels_list}
{score_note}"""

# Choices 格式说明
CHOICES_FORMAT = """请以 JSON 数组格式输出标注结果，每个标注项的格式为：
```json
[
  {{
    "from_name": "{from_name}",
    "to_name": "{to_name}",
    "type": "choices",
    "score": 0.92,
    "value": {{
      "choices": ["{example_label}"]
    }}
  }}
]
```
其中：
- choices: 选择的标签数组，只能包含以下标签：{labels_list}
{score_note}"""

# KeyPointLabels 格式说明
KEYPOINT_LABELS_FORMAT = """请以 JSON 数组格式输出标注结果，每个关键点一项，格式为：
```json
[
  {{
    "from_name": "{from_name}",
    "to_name": "{to_name}",
    "type": "keypointlabels",
    "score": 0.85,
    "value": {{
      "x": 45.2,
      "y": 38.6,
      "width": 1.5,
      "keypointlabels": ["{example_label}"]
    }}
  }}
]
```
其中：
- x, y: 关键点中心坐标（百分比 0-100）
- width: 点显示宽度（百分比，可选，默认 1）
- keypointlabels: 关键点类别，只能包含：{labels_list}
{score_note}"""

# TextArea 格式说明
TEXTAREA_FORMAT = """请以 JSON 数组格式输出标注结果，每个标注项的格式为：
```json
[
  {{
    "from_name": "{from_name}",
    "to_name": "{to_name}",
    "type": "textarea",
    "value": {{
      "text": ["你的文本内容"]
    }}
  }}
]
```"""

# 通用格式说明（不支持的标注类型）
GENERIC_FORMAT = """请以 JSON 数组格式输出标注结果，参考本系统标准标注结果格式。
每个标注项应包含 from_name、to_name、type、score（0~1 置信度）和 value 字段。
如果无法识别标注类型，返回空数组 []。"""


def parse_label_config_tags(label_config: str) -> list[dict]:
    """
    解析标注界面 HTML 配置代码，提取控制标签信息。
    
    :param label_config: 标注界面 XML 配置
    :return: 控制标签信息列表，每个元素包含 tag_type, from_name, to_name, labels 等
    """
    tags = []
    
    # 匹配 RectangleLabels 标签
    rect_pattern = r'<RectangleLabels\s+name=["\']([^"\']+)["\']\s+toName=["\']([^"\']+)["\']'
    for match in re.finditer(rect_pattern, label_config, re.IGNORECASE):
        from_name = match.group(1)
        to_name = match.group(2)
        # 提取 Label 子标签
        labels = _extract_labels_after_tag(label_config, match.end())
        tags.append({
            'tag_type': 'RectangleLabels',
            'from_name': from_name,
            'to_name': to_name,
            'labels': labels,
        })
    
    # 匹配 PolygonLabels 标签
    poly_pattern = r'<PolygonLabels\s+name=["\']([^"\']+)["\']\s+toName=["\']([^"\']+)["\']'
    for match in re.finditer(poly_pattern, label_config, re.IGNORECASE):
        from_name = match.group(1)
        to_name = match.group(2)
        labels = _extract_labels_after_tag(label_config, match.end())
        tags.append({
            'tag_type': 'PolygonLabels',
            'from_name': from_name,
            'to_name': to_name,
            'labels': labels,
        })

    # 匹配 BrushLabels 标签（语义分割掩码）
    brush_pattern = r'<BrushLabels\s+name=["\']([^"\']+)["\']\s+toName=["\']([^"\']+)["\']'
    for match in re.finditer(brush_pattern, label_config, re.IGNORECASE):
        from_name = match.group(1)
        to_name = match.group(2)
        labels = _extract_labels_after_tag(label_config, match.end())
        tags.append({
            'tag_type': 'BrushLabels',
            'from_name': from_name,
            'to_name': to_name,
            'labels': labels,
        })
    
    # 匹配 KeyPointLabels 标签
    kpt_pattern = r'<KeyPointLabels\s+name=["\']([^"\']+)["\']\s+toName=["\']([^"\']+)["\']'
    for match in re.finditer(kpt_pattern, label_config, re.IGNORECASE):
        from_name = match.group(1)
        to_name = match.group(2)
        labels = _extract_labels_after_tag_keypoint(label_config, match.end())
        tags.append({
            'tag_type': 'KeyPointLabels',
            'from_name': from_name,
            'to_name': to_name,
            'labels': labels,
        })

    # 匹配 Choices 标签
    choices_pattern = r'<Choices\s+name=["\']([^"\']+)["\']\s+toName=["\']([^"\']+)["\']'
    for match in re.finditer(choices_pattern, label_config, re.IGNORECASE):
        from_name = match.group(1)
        to_name = match.group(2)
        # Choices 使用 Choice 子标签
        choices = _extract_choices_after_tag(label_config, match.end())
        tags.append({
            'tag_type': 'Choices',
            'from_name': from_name,
            'to_name': to_name,
            'labels': choices,
        })
    
    # 匹配 TextArea 标签
    textarea_pattern = r'<TextArea\s+name=["\']([^"\']+)["\']\s+toName=["\']([^"\']+)["\']'
    for match in re.finditer(textarea_pattern, label_config, re.IGNORECASE):
        from_name = match.group(1)
        to_name = match.group(2)
        tags.append({
            'tag_type': 'TextArea',
            'from_name': from_name,
            'to_name': to_name,
            'labels': [],
        })
    
    return tags


def _extract_labels_after_tag_keypoint(config: str, start_pos: int) -> list[str]:
    labels = []
    end_pos = config.find('</KeyPointLabels>', start_pos)
    if end_pos == -1:
        end_pos = len(config)
    segment = config[start_pos:end_pos]
    label_pattern = r'<Label\s+value=["\']([^"\']+)["\']'
    for match in re.finditer(label_pattern, segment, re.IGNORECASE):
        labels.append(match.group(1))
    return labels


def _extract_labels_after_tag(config: str, start_pos: int) -> list[str]:
    """提取 RectangleLabels/PolygonLabels 等标签后面的 Label 子标签的 value"""
    labels = []
    # 搜索该标签闭合之前的所有 Label
    end_pos = config.find('</RectangleLabels>', start_pos)
    if end_pos == -1:
        end_pos = config.find('</PolygonLabels>', start_pos)
    if end_pos == -1:
        end_pos = config.find('</BrushLabels>', start_pos)
    if end_pos == -1:
        end_pos = config.find('</KeyPointLabels>', start_pos)
    if end_pos == -1:
        end_pos = len(config)
    
    segment = config[start_pos:end_pos]
    label_pattern = r'<Label\s+value=["\']([^"\']+)["\']'
    for match in re.finditer(label_pattern, segment, re.IGNORECASE):
        labels.append(match.group(1))
    return labels


def _extract_choices_after_tag(config: str, start_pos: int) -> list[str]:
    """提取 Choices 标签后面的 Choice 子标签的 value"""
    choices = []
    end_pos = config.find('</Choices>', start_pos)
    if end_pos == -1:
        end_pos = len(config)
    
    segment = config[start_pos:end_pos]
    choice_pattern = r'<Choice\s+value=["\']([^"\']+)["\']'
    for match in re.finditer(choice_pattern, segment, re.IGNORECASE):
        choices.append(match.group(1))
    return choices


def generate_system_prompt(
    label_config: str,
    system_prompt_template: Optional[str] = None,
    template_id: Optional[str] = None,
) -> str:
    """
    根据标注界面 HTML 配置生成系统提示词。
    
    :param label_config: 标注界面 XML 配置代码
    :param system_prompt_template: 可选外壳模板；默认使用 SYSTEM_PROMPT_TEMPLATE
    :param template_id: 系统标注模板 ID，用于填充 role_definition / task_goal 等占位变量
    :return: 生成的系统提示词
    :raises ValueError: 如果标注界面配置为空或无法解析
    """
    if not label_config or not label_config.strip():
        raise ValueError("标注界面 HTML 配置代码为空，无法生成预标注系统提示词")
    
    # 检查是否包含 Image 标签（目前只支持图像标注预标注）
    if not re.search(r'<Image\b', label_config, re.IGNORECASE):
        raise ValueError(
            "标注界面配置中未找到 Image 标签，预标注目前仅支持图像标注任务。"
            "请确保标注配置中包含 <Image> 标签。"
        )
    
    # 解析控制标签
    tags = parse_label_config_tags(label_config)
    if not tags:
        raise ValueError(
            "标注界面配置中未找到有效的标注控制标签（如 RectangleLabels、PolygonLabels、BrushLabels、Choices 等）。"
            "请检查标注界面 HTML 配置是否正确。"
        )
    
    # 生成标注对象描述
    label_descriptions = _build_label_descriptions(tags)
    
    # 生成格式说明
    format_instructions = _build_format_instructions(tags)
    
    from projects.template_prompts import (
        build_pre_annotate_placeholder_context,
        render_pre_annotate_prompt_shell,
    )

    shell = (system_prompt_template or '').strip() or SYSTEM_PROMPT_TEMPLATE
    placeholder_values = {
        **build_pre_annotate_placeholder_context(template_id),
        'label_config': label_config.strip(),
        'label_descriptions': label_descriptions,
        'format_instructions': format_instructions,
    }
    return render_pre_annotate_prompt_shell(shell, placeholder_values)


def _build_label_descriptions(tags: list[dict]) -> str:
    """构建标注对象描述"""
    lines = []
    for tag in tags:
        tag_type = tag['tag_type']
        labels = tag['labels']
        if labels:
            labels_str = '、'.join(labels)
            lines.append(f"- {tag_type}（{tag['from_name']}→{tag['to_name']}）: {labels_str}")
        else:
            lines.append(f"- {tag_type}（{tag['from_name']}→{tag['to_name']}）")
    return '\n'.join(lines)


def _format_kwargs(from_name, to_name, labels, example_default='类别名'):
    example_label = labels[0] if labels else example_default
    labels_list = '、'.join(f'"{l}"' for l in labels) if labels else f'"{example_default}"'
    return {
        'from_name': from_name,
        'to_name': to_name,
        'example_label': example_label,
        'labels_list': labels_list,
        'score_note': SCORE_FIELD_NOTE,
    }


def _build_format_instructions(tags: list[dict]) -> str:
    """根据标注类型构建输出格式说明"""
    parts = []
    for tag in tags:
        tag_type = tag['tag_type']
        from_name = tag['from_name']
        to_name = tag['to_name']
        labels = tag['labels']
        fmt_kwargs = _format_kwargs(from_name, to_name, labels)

        if tag_type == 'RectangleLabels':
            parts.append(RECTANGLE_LABELS_FORMAT.format(**fmt_kwargs))
        elif tag_type == 'PolygonLabels':
            parts.append(POLYGON_LABELS_FORMAT.format(**fmt_kwargs))
        elif tag_type == 'BrushLabels':
            parts.append(BRUSH_LABELS_FORMAT.format(**fmt_kwargs))
        elif tag_type == 'Choices':
            fmt_kwargs = _format_kwargs(from_name, to_name, labels, example_default='选项')
            parts.append(CHOICES_FORMAT.format(**fmt_kwargs))
        elif tag_type == 'KeyPointLabels':
            parts.append(KEYPOINT_LABELS_FORMAT.format(**fmt_kwargs))
        elif tag_type == 'TextArea':
            parts.append(TEXTAREA_FORMAT.format(
                from_name=from_name,
                to_name=to_name,
            ))
        else:
            parts.append(GENERIC_FORMAT)
    
    return '\n\n'.join(parts)


INFERENCE_TASK_REQUIRED_CONTROLS = {
    'object_detection': {'RectangleLabels'},
    'video_tracking': {'RectangleLabels'},
    'instance_segmentation': {'PolygonLabels', 'BrushLabels'},
    'image_segmentation': {'PolygonLabels', 'BrushLabels'},
    'image_classification': {'Choices'},
    'text_classification': {'Choices'},
    'keypoint_detection': {'KeyPointLabels'},
}


def _extract_control_tag_types(label_config: str) -> set[str]:
    tag_types = {item.get('tag_type') for item in parse_label_config_tags(label_config) if item.get('tag_type')}
    if re.search(r'<KeyPointLabels\b', label_config or '', re.IGNORECASE):
        tag_types.add('KeyPointLabels')
    return tag_types


def _validate_small_model_service_compatibility(project, task_config) -> Optional[str]:
    if not normalize_bool(task_config.get('preannotation_small_model_enabled'), default=False):
        return None

    service_id = task_config.get('preannotation_small_model_service_id')
    if not service_id:
        return None

    try:
        from model_services.models import ModelService
    except Exception as e:
        logger.warning("导入 model_services 模块失败，跳过小模型适配校验: %s", e)
        return None

    service = ModelService.objects.filter(id=service_id, organization_id=project.organization_id).first()
    if not service:
        return "已选择的小模型服务不存在或不属于当前组织"
    # 运行状态在任务启动时由 ensure_model_service_running_for_task_start 自动拉起，此处仅校验模板适配

    inference_task = (service.inference_task or '').strip().lower()
    required_controls = INFERENCE_TASK_REQUIRED_CONTROLS.get(inference_task)
    if not required_controls:
        # 对 ner/text_generation/custom 等任务暂不做强约束，保持兼容
        return None

    current_controls = _extract_control_tag_types(project.label_config or '')
    if current_controls.intersection(required_controls):
        return None

    required_text = ' / '.join(sorted(required_controls))
    current_text = ' / '.join(sorted(current_controls)) if current_controls else '无'
    return (
        f'小模型推理任务与标注模板不匹配：当前服务任务为 {inference_task}，'
        f'需要控制标签 {required_text}，当前模板为 {current_text}'
    )


def validate_pre_annotate_config(project) -> Optional[str]:
    """
    验证项目的预标注配置是否完整有效。
    在任务启动时同步调用，如果配置不完整则返回错误信息。
    
    :param project: Project 模型实例
    :return: 错误信息字符串，如果验证通过则返回 None
    """
    # 检查是否开启预标注
    task_config = project.task_config or {}
    if not normalize_bool(task_config.get('preannotation_enabled'), default=False):
        return None  # 未开启预标注，无需验证
    
    llm_enabled = normalize_bool(task_config.get('preannotation_llm_enabled'), default=True)
    small_enabled = normalize_bool(task_config.get('preannotation_small_model_enabled'), default=False)

    # 至少启用一种模型来源
    if not llm_enabled and not small_enabled:
        return "开启预标注时至少启用一种模型来源（大模型或小模型）"

    # 大模型启用时必须选择模型
    if llm_enabled and not task_config.get('preannotation_model'):
        return "启用大模型时必须选择预标注模型"

    # 小模型：托管服务仅需 service_id（任务启动时自动拉起）；手工输入需 API 地址
    if small_enabled:
        has_api = bool((task_config.get('preannotation_small_model_api_url') or '').strip())
        has_service = task_config.get('preannotation_small_model_service_id') not in (None, '')
        if not has_api and not has_service:
            return "启用小模型时必须选择模型服务或填写 API 地址"
    
    # 检查标注界面配置
    label_config = project.label_config
    if not label_config or not label_config.strip():
        return "标注界面 HTML 配置为空，无法生成预标注系统提示词"
    
    # 尝试生成系统提示词
    template_id = None
    if isinstance(task_config, dict):
        template_id = task_config.get('template_id') or task_config.get('template_name')
    try:
        generate_system_prompt(label_config, template_id=template_id)
    except ValueError as e:
        return str(e)

    # 小模型服务与当前模板适配校验（按推理任务约束）
    service_error = _validate_small_model_service_compatibility(project, task_config)
    if service_error:
        return service_error
    
    return None
