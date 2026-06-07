"""DashScope / LiteLLM 模型路由与响应解析（预标注通用层）。"""

from __future__ import annotations

import json
import re
from enum import Enum
from typing import Any


class DashScopeCallKind(str, Enum):
    MULTIMODAL = "multimodal"
    GENERATION = "generation"


def split_model_provider(model: str) -> tuple[str, str]:
    """返回 (provider, model_name)。无前缀时 provider 为空字符串。"""
    model = (model or "").strip()
    if "/" in model:
        provider, name = model.split("/", 1)
        return provider.lower(), name
    return "", model


def is_dashscope_provider(model: str) -> bool:
    provider, _ = split_model_provider(model)
    return provider in ("", "dashscope")


def dashscope_model_name(model: str) -> str:
    """去掉 dashscope/ 前缀后的模型名。"""
    provider, name = split_model_provider(model)
    if provider == "dashscope":
        return name
    if not provider:
        return name
    return model


def is_dashscope_vl_model(model_name: str) -> bool:
    """
    判断 DashScope 模型是否支持多模态（VL/Omni 等）。
    用于选择 MultiModalConversation vs Generation。
    """
    name = (model_name or "").lower()
    if not name:
        return False
    vl_markers = ("-vl", "_vl", "/vl", "qwen-vl", "qwen2-vl", "qwen3-vl", "qvq", "omni")
    return any(marker in name for marker in vl_markers)


def select_dashscope_call_kind(model_name: str, input_kind: str) -> DashScopeCallKind:
    """
    为 DashScope SDK 选择调用方式。

    - 图片输入：必须 VL 模型 → MultiModalConversation
    - 文本输入：VL 模型 → MultiModalConversation（无 image）；纯文本 → Generation
    """
    if input_kind == "image":
        if not is_dashscope_vl_model(model_name):
            raise ValueError(
                f"模型 dashscope/{model_name} 不支持图片预标注，"
                f"请选用 VL 多模态模型（如 qwen-vl-max-latest、qwen3-vl-plus）"
            )
        return DashScopeCallKind.MULTIMODAL
    if is_dashscope_vl_model(model_name):
        return DashScopeCallKind.MULTIMODAL
    return DashScopeCallKind.GENERATION


def extract_dashscope_response_text(response) -> str:
    """
    从 DashScope SDK 响应中提取文本，兼容：
    - Generation: output.text
    - MultiModal / Chat: output.choices[0].message.content (str | [{text}])
    """
    output = getattr(response, "output", None)
    if not output:
        return ""

    text = output.get("text", "") if isinstance(output, dict) else getattr(output, "text", "")
    if isinstance(text, str) and text.strip():
        return text.strip()

    choices = (
        output.get("choices", [])
        if isinstance(output, dict)
        else (getattr(output, "choices", None) or [])
    )
    if not choices:
        return ""

    choice = choices[0]
    msg = choice.get("message", {}) if isinstance(choice, dict) else getattr(choice, "message", None)
    if not msg:
        return ""

    content = msg.get("content", "") if isinstance(msg, dict) else getattr(msg, "content", "")
    if isinstance(content, str) and content.strip():
        return content.strip()
    if isinstance(content, list):
        parts = [
            item.get("text", "") if isinstance(item, dict) else str(item)
            for item in content
        ]
        joined = "".join(parts).strip()
        if joined:
            return joined
    return str(content or "").strip()


def extract_litellm_message_content(content: Any) -> str:
    """LiteLLM/OpenAI 兼容 message.content：str 或 content block 列表。"""
    if content is None:
        return ""
    if isinstance(content, str):
        return content.strip()
    if isinstance(content, list):
        parts: list[str] = []
        for block in content:
            if isinstance(block, dict):
                if block.get("type") == "text":
                    parts.append(str(block.get("text") or ""))
                elif "text" in block:
                    parts.append(str(block["text"]))
            elif isinstance(block, str):
                parts.append(block)
        return "".join(parts).strip()
    return str(content).strip()


def parse_llm_result_json(raw: str) -> list[dict[str, Any]]:
    """
    将大模型返回文本解析为 Label Studio result 数组。
    支持 markdown 代码块、外层对象包装、单条结果对象。
    """
    text = (raw or "").strip()
    if not text:
        return []

    fenced = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", text)
    if fenced:
        text = fenced.group(1).strip()

    try:
        obj = json.loads(text)
    except json.JSONDecodeError as e:
        raise ValueError(f"无法解析检测结果为 JSON: {e}\n原始内容:\n{raw[:500]}") from e

    if isinstance(obj, list):
        return [item for item in obj if isinstance(item, dict)]

    if isinstance(obj, dict):
        for key in ("results", "predictions", "annotations", "data"):
            nested = obj.get(key)
            if isinstance(nested, list):
                return [item for item in nested if isinstance(item, dict)]
        if "from_name" in obj and "to_name" in obj:
            return [obj]

    raise ValueError(f"检测结果应为 JSON 数组，实际为 {type(obj).__name__}")
