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
1. {coordinate_note}
2. 严格按照上述 JSON 格式输出，不要输出其他任何文字说明或 markdown 标记
3. 如果样本中未识别到任何可标注目标，返回空数组 []
4. 每个检测结果中的 from_name、to_name、type 必须与标注界面定义一致
5. **每个标注项顶层必须包含 `score` 字段**：0~1 的浮点数，表示该条结果的置信度（如 `0.87`）；分类、检测框、关键点、分割等均须给出
"""

SCORE_FIELD_NOTE = """- score: 必填，0~1 浮点数，表示该条标注结果的置信度（保留 2~4 位小数，如 0.87）"""

# 文本 span（Labels / TextLabels）偏移规则，注入到格式说明前部
SPAN_OFFSET_PREAMBLE = """**文本 span 字符偏移（Labels / TextLabels 必须严格遵守）**

偏移针对**待标注完整原文**（与标注界面 Text 对象展示内容一致），规则如下：

1. **计数方式**：从 0 开始；每个 Unicode 字符（含中文、英文、数字、标点、空格、换行）各占 1；与 Python `len()` / 字符串切片一致
2. **边界语义**：`start` **包含**，`end` **不包含**（同 Python `原文[start:end]`）；片段长度恒为 `end - start`
3. **`end` 不是最后一个字符的下标**：`end = start + len(value.text)`；例如 5 个字符的片段应满足 `end - start == 5`
4. **`value.text` 必须一致**：每条结果输出前自检 `value.text === 原文[start:end]`（逐字相同）；不一致则修正偏移或删除该条
5. **禁止猜测**：无法在原文中唯一定位时，不要编造 start/end；宁可少标注，不可偏移错误
6. **多片段**：各 span 独立计算，均相对**同一份**完整原文，不要按句子或段落重新从 0 计数

"""

# Label Studio 对象标签（数据载体），用于判断模板是否具备可预标注的数据对象
OBJECT_TAG_NAMES = (
    'Image',
    'Audio',
    'Video',
    'Text',
    'HyperText',
    'Paragraphs',
    'TimeSeries',
    'List',
    'PointCloud',
)

# 已知控制标签（用于解析与格式说明；未列出的标签走通用兜底解析）
KNOWN_CONTROL_TAG_NAMES = (
    'RectangleLabels',
    'PolygonLabels',
    'BrushLabels',
    'Labels',
    'TextLabels',
    'Choices',
    'TextArea',
    'KeyPointLabels',
    'CuboidLabels',
    'PointLabels',
)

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

# Labels（文本 span / NER / 共指消解）格式说明
LABELS_FORMAT = """请以 JSON 数组格式输出标注结果，每个文本 span 一项，格式为：
```json
[
  {{
    "from_name": "{from_name}",
    "to_name": "{to_name}",
    "type": "labels",
    "score": 0.95,
    "value": {{
      "start": 2,
      "end": 7,
      "text": "示例片段",
      "labels": ["{example_label}"]
    }}
  }}
]
```
字段说明（`示例片段` 为 5 个字符时，必须满足 start=2、end=7，且原文[2:7] 等于该 text）：
- start: 起始字符下标（含）
- end: 结束字符下标（不含）
- text: 必须与原文 `[start:end]` 完全一致
- labels: 标签数组，只能包含以下标签之一：{labels_list}
{score_note}"""

# TextLabels 格式说明
TEXTLABELS_FORMAT = """请以 JSON 数组格式输出标注结果，每个文本 span 一项，格式为：
```json
[
  {{
    "from_name": "{from_name}",
    "to_name": "{to_name}",
    "type": "textlabels",
    "score": 0.95,
    "value": {{
      "start": 2,
      "end": 7,
      "text": "示例片段",
      "textlabels": ["{example_label}"]
    }}
  }}
]
```
字段说明同 Labels（start 含 / end 不含；text 与原文切片一致）。
- textlabels: 标签数组，只能包含以下标签之一：{labels_list}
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

# CuboidLabels（3D 点云立方体框）格式说明
CUBOID_LABELS_FORMAT = """请以 JSON 数组格式输出标注结果，每个 3D 立方体框一项，格式为：
```json
[
  {{
    "from_name": "{from_name}",
    "to_name": "{to_name}",
    "type": "cuboidlabels",
    "score": 0.87,
    "value": {{
      "x": 0.0,
      "y": 0.0,
      "z": 0.0,
      "width": 2.5,
      "height": 1.8,
      "depth": 3.0,
      "rotation": [0, 0, 0],
      "cuboidlabels": ["{example_label}"]
    }}
  }}
]
```
其中：
- x, y, z: 立方体中心在点云场景坐标系中的位置（与点云渲染坐标一致，非百分比）
- width, height, depth: 立方体沿各轴的尺寸（场景单位）
- rotation: 绕 x/y/z 轴的旋转弧度数组 [rx, ry, rz]
- cuboidlabels: 标签数组，只能包含以下标签之一：{labels_list}
{score_note}"""

# PointLabels（3D 点云采样点/关键点）格式说明
POINT_LABELS_3D_FORMAT = """请以 JSON 数组格式输出标注结果，每个 3D 点一项，格式为：
```json
[
  {{
    "from_name": "{from_name}",
    "to_name": "{to_name}",
    "type": "pointlabels",
    "score": 0.85,
    "value": {{
      "x": 1.2,
      "y": 3.4,
      "z": 0.5,
      "pointlabels": ["{example_label}"]
    }}
  }}
]
```
其中：
- x, y, z: 点在点云场景坐标系中的位置
- pointlabels: 点类别，只能包含：{labels_list}
{score_note}"""

# 通用格式说明（不支持的标注类型）
GENERIC_FORMAT = """请以 JSON 数组格式输出标注结果，参考本系统标准标注结果格式。
每个标注项应包含 from_name、to_name、type、score（0~1 置信度）和 value 字段。
如果无法识别标注类型，返回空数组 []。"""


def detect_object_tags(label_config: str) -> list[str]:
    """返回标注界面中出现的对象标签名（去重保序）。"""
    found = []
    for tag_name in OBJECT_TAG_NAMES:
        if re.search(rf'<{tag_name}\b', label_config or '', re.IGNORECASE):
            found.append(tag_name)
    return found


def validate_label_config_for_prompt(label_config: str) -> None:
    """
    校验标注界面是否可用于生成/校验预标注提示词。
    仅要求配置非空；未知标签由 generate_system_prompt 尽力解析并生成通用说明。
    """
    if not label_config or not label_config.strip():
        raise ValueError("标注界面 HTML 配置代码为空，无法生成预标注系统提示词")


def _coordinate_note_for_label_config(label_config: str) -> str:
    lc = label_config or ''
    if re.search(r'<PointCloud\b', lc, re.IGNORECASE):
        return (
            "3D 点云几何标注使用点云场景坐标系（与渲染坐标一致）；"
            "立方体框输出 x/y/z、width/height/depth 及 rotation，采样点输出 x/y/z"
        )
    has_span_labels = bool(re.search(r'<(?:Labels|TextLabels)\b', lc, re.IGNORECASE))
    has_image = bool(re.search(r'<Image\b', lc, re.IGNORECASE))
    if has_span_labels and not has_image:
        return (
            "本任务为文本 span 标注：使用字符偏移 start/end（见输出格式要求），"
            "不使用像素或百分比坐标；输出前务必校验 value.text 与原文切片一致"
        )
    if has_image:
        return "几何类标注的坐标采用相对于图像全图的百分比方式（0-100）"
    return "若输出包含几何坐标，采用相对于标注对象/媒体区域的百分比方式（0-100）"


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

    # 匹配 Labels（文本 span / NER）
    span_labels_pattern = r'<Labels\s+name=["\']([^"\']+)["\']\s+toName=["\']([^"\']+)["\']'
    for match in re.finditer(span_labels_pattern, label_config, re.IGNORECASE):
        from_name = match.group(1)
        to_name = match.group(2)
        labels = _extract_labels_after_closing_tag(label_config, match.end(), 'Labels')
        tags.append({
            'tag_type': 'Labels',
            'from_name': from_name,
            'to_name': to_name,
            'labels': labels,
        })

    # 匹配 TextLabels
    textlabels_pattern = r'<TextLabels\s+name=["\']([^"\']+)["\']\s+toName=["\']([^"\']+)["\']'
    for match in re.finditer(textlabels_pattern, label_config, re.IGNORECASE):
        from_name = match.group(1)
        to_name = match.group(2)
        labels = _extract_labels_after_closing_tag(label_config, match.end(), 'TextLabels')
        tags.append({
            'tag_type': 'TextLabels',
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

    # 匹配 CuboidLabels（3D 点云立方体框）
    cuboid_pattern = r'<CuboidLabels\s+name=["\']([^"\']+)["\']\s+toName=["\']([^"\']+)["\']'
    for match in re.finditer(cuboid_pattern, label_config, re.IGNORECASE):
        from_name = match.group(1)
        to_name = match.group(2)
        labels = _extract_labels_after_closing_tag(label_config, match.end(), 'CuboidLabels')
        tags.append({
            'tag_type': 'CuboidLabels',
            'from_name': from_name,
            'to_name': to_name,
            'labels': labels,
        })

    # 匹配 PointLabels（3D 点云点标注，与 2D KeyPointLabels 区分）
    point3d_pattern = r'<PointLabels\s+name=["\']([^"\']+)["\']\s+toName=["\']([^"\']+)["\']'
    for match in re.finditer(point3d_pattern, label_config, re.IGNORECASE):
        from_name = match.group(1)
        to_name = match.group(2)
        labels = _extract_labels_after_closing_tag(label_config, match.end(), 'PointLabels')
        tags.append({
            'tag_type': 'PointLabels',
            'from_name': from_name,
            'to_name': to_name,
            'labels': labels,
        })

    if not tags:
        tags.extend(_parse_generic_control_tags(label_config))

    return tags


def _extract_labels_after_closing_tag(config: str, start_pos: int, tag_name: str) -> list[str]:
    end_pos = config.find(f'</{tag_name}>', start_pos)
    if end_pos == -1:
        end_pos = len(config)
    segment = config[start_pos:end_pos]
    label_pattern = r'<Label\s+value=["\']([^"\']+)["\']'
    return [match.group(1) for match in re.finditer(label_pattern, segment, re.IGNORECASE)]


def _parse_generic_control_tags(label_config: str) -> list[dict]:
    """尽力解析带 name/toName 的未知控制标签，避免智能生成直接失败。"""
    tags = []
    seen = set()
    generic_pattern = (
        r'<([A-Za-z][A-Za-z0-9]*)\s+[^>]*?name=["\']([^"\']+)["\'][^>]*?toName=["\']([^"\']+)["\']'
    )
    skip_types = {'View', 'Header', 'Style', 'Filter', 'Collapse', 'Repeater'}
    for match in re.finditer(generic_pattern, label_config or '', re.IGNORECASE | re.DOTALL):
        tag_type = match.group(1)
        if tag_type in OBJECT_TAG_NAMES or tag_type in skip_types:
            continue
        from_name = match.group(2)
        to_name = match.group(3)
        key = (tag_type.lower(), from_name, to_name)
        if key in seen:
            continue
        seen.add(key)
        labels = _extract_labels_after_closing_tag(label_config, match.end(), tag_type)
        tags.append({
            'tag_type': tag_type,
            'from_name': from_name,
            'to_name': to_name,
            'labels': labels,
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
    validate_label_config_for_prompt(label_config)

    # 解析控制标签
    tags = parse_label_config_tags(label_config)

    # 生成标注对象描述
    label_descriptions = _build_label_descriptions(tags)

    # 生成格式说明
    format_instructions = _build_format_instructions(tags)

    object_tags = detect_object_tags(label_config)
    if not tags:
        if object_tags and not label_descriptions.strip():
            label_descriptions = '\n'.join(f"- 数据对象标签: {name}" for name in object_tags)
        if not format_instructions.strip():
            format_instructions = GENERIC_FORMAT
    elif not label_descriptions.strip() and object_tags:
        label_descriptions = (
            label_descriptions + '\n' + '\n'.join(f"- 数据对象标签: {name}" for name in object_tags)
        ).strip()
    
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
        'coordinate_note': _coordinate_note_for_label_config(label_config),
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
    has_span_labels = any(
        tag.get('tag_type') in ('Labels', 'TextLabels') for tag in tags
    )
    if has_span_labels:
        parts.append(SPAN_OFFSET_PREAMBLE.strip())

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
        elif tag_type == 'Labels':
            parts.append(LABELS_FORMAT.format(**fmt_kwargs))
        elif tag_type == 'TextLabels':
            parts.append(TEXTLABELS_FORMAT.format(**fmt_kwargs))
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
        elif tag_type == 'CuboidLabels':
            parts.append(CUBOID_LABELS_FORMAT.format(**fmt_kwargs))
        elif tag_type == 'PointLabels':
            parts.append(POINT_LABELS_3D_FORMAT.format(**fmt_kwargs))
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
    'pdf_to_markdown': {'TextArea'},
}


def _label_config_has_pdf_object_tag(label_config: str) -> bool:
    return bool(re.search(r'<Pdf\b', label_config or '', re.IGNORECASE))


def _label_config_has_pdf_md_markdown_sink(label_config: str) -> bool:
    """TextArea 或带 markdownEditor 的 Text 均可承载 PDF→MD 输出。"""
    config = label_config or ''
    if re.search(r'<TextArea\b', config, re.IGNORECASE):
        return True
    return bool(
        re.search(
            r'<Text\b[^>]*\bmarkdownEditor\s*=\s*["\']?true["\']?',
            config,
            re.IGNORECASE,
        )
    )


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
    label_config = project.label_config or ''

    if inference_task == 'pdf_to_markdown':
        if not _label_config_has_pdf_object_tag(label_config):
            return (
                '专项 AI 模型推理任务与标注模板不匹配：PDF 转 Markdown 需要模板包含 '
                '<Pdf> 对象标签（绑定 $pdf）'
            )
        if not _label_config_has_pdf_md_markdown_sink(label_config):
            return (
                '专项 AI 模型推理任务与标注模板不匹配：PDF 转 Markdown 需要模板包含 '
                'TextArea 控制标签，或带 markdownEditor="true" 的 Text 对象标签'
            )
        return None

    if current_controls.intersection(required_controls):
        return None

    required_text = ' / '.join(sorted(required_controls))
    current_text = ' / '.join(sorted(current_controls)) if current_controls else '无'
    task_label = '专项 AI 模型' if inference_task == 'pdf_to_markdown' else '小模型'
    return (
        f'{task_label}推理任务与标注模板不匹配：当前服务任务为 {inference_task}，'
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
    
    label_config = project.label_config
    try:
        validate_label_config_for_prompt(label_config or '')
    except ValueError as e:
        return str(e)

    # 仅启用大模型且已保存提示词时，配置阶段不再强制走智能生成链路
    saved_prompt = (project.pre_annotate_system_prompt or '').strip()
    if llm_enabled and saved_prompt:
        pass
    else:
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

if __name__ == '__main__':
    # 只测试提示词生成
    label_config = """
    <RectangleLabels name="label" toName="image">
        <Label value="label1" />
    </RectangleLabels>
    """
    generate_system_prompt(label_config)
