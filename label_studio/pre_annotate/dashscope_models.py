"""DashScope 可用模型查询（预标注大模型选择）。"""

from __future__ import annotations

import json
import logging
import os
import re
import threading
import time
import urllib.error
import urllib.request
from typing import Any

logger = logging.getLogger(__name__)

DEFAULT_MODELS_BASE_URL = 'https://dashscope.aliyuncs.com/compatible-mode/v1'
CACHE_TTL_SEC = 600

_cache_lock = threading.Lock()
_cache_payload: dict[str, Any] | None = None
_cache_at: float = 0.0

# 预标注相关：排除实时/语音/图像生成等非对话推理模型
_EXCLUDE_PATTERN = re.compile(
    r'(realtime|livetranslate|/tts|tts-|-tts|asr|s2s|speech|character|'
    r'embedding|rerank|image|paint|video|wanx|flux|z-image|'
    r'ocr|math|mt-|coder|next-|235b|480b|'
    r'dingtalk|ZHIPU|GLM|deepseek|kimi|MiniMax|vanchin)',
    re.IGNORECASE,
)

_VL_PATTERN = re.compile(r'(-vl|/vl|qwen-vl|qwen\d*\.?\d*-vl)', re.IGNORECASE)

# API 不可用时兜底（尽量稳定、非 -latest 别名）
FALLBACK_MODELS: list[dict[str, str]] = [
    {'value': 'qwen-vl-max', 'label': 'qwen-vl-max', 'group': '视觉理解模型'},
    {'value': 'qwen-vl-plus', 'label': 'qwen-vl-plus', 'group': '视觉理解模型'},
    {'value': 'qwen3-vl-plus', 'label': 'qwen3-vl-plus', 'group': '视觉理解模型'},
    {'value': 'qwen-max', 'label': 'qwen-max', 'group': '文本生成模型'},
    {'value': 'qwen-plus', 'label': 'qwen-plus', 'group': '文本生成模型'},
    {'value': 'qwen-turbo', 'label': 'qwen-turbo', 'group': '文本生成模型'},
    {'value': 'qwen-long', 'label': 'qwen-long', 'group': '文本生成模型'},
    {'value': 'qwen-flash', 'label': 'qwen-flash', 'group': '文本生成模型'},
]


def _is_qwen_preannotation_model(model_id: str) -> bool:
    mid = (model_id or '').strip()
    if not mid.lower().startswith('qwen'):
        return False
    if _EXCLUDE_PATTERN.search(mid):
        return False
    return True


def _model_group(model_id: str) -> str:
    return '视觉理解模型' if _VL_PATTERN.search(model_id) else '文本生成模型'


def _model_sort_key(model_id: str) -> tuple:
    """稳定别名优先，快照版靠后。"""
    mid = model_id.lower()
    is_dated = bool(re.search(r'-\d{4}-\d{2}', mid))
    is_latest = mid.endswith('-latest')
    is_preview = 'preview' in mid
    return (is_preview, is_dated, is_latest, mid)


def _build_model_option(model_id: str) -> dict[str, str]:
    group = _model_group(model_id)
    return {'value': model_id, 'label': model_id, 'group': group}


def resolve_dashscope_compat_base_url(*, explicit: str | None = None) -> str | None:
    """
    解析 DashScope OpenAI 兼容接口 base URL（无尾部斜杠）。

    优先级：显式参数 > DASHSCOPE_BASE_URL（客户 test_bailian.py 约定）>
    DASHSCOPE_API_BASE（LiteLLM）> DASHSCOPE_COMPAT_BASE_URL > DEFAULT_MODELS_BASE_URL。
    """
    for candidate in (
        explicit,
        os.environ.get('DASHSCOPE_BASE_URL'),
        os.environ.get('DASHSCOPE_API_BASE'),
        os.environ.get('DASHSCOPE_COMPAT_BASE_URL'),
        DEFAULT_MODELS_BASE_URL,
    ):
        value = (candidate or '').strip()
        if value:
            return value.rstrip('/')
    return None


def _parse_models_response(raw: bytes) -> list[str]:
    payload = json.loads(raw.decode('utf-8'))
    data = payload.get('data') or []
    ids: list[str] = []
    for item in data:
        if isinstance(item, dict) and item.get('id'):
            ids.append(str(item['id']))
        elif isinstance(item, str):
            ids.append(item)
    return ids


def fetch_dashscope_model_ids(
    *,
    api_key: str,
    base_url: str | None = None,
    timeout_sec: float = 15.0,
) -> list[str]:
    key = (api_key or '').strip()
    if not key:
        raise ValueError('未配置 DASHSCOPE_API_KEY')

    root = resolve_dashscope_compat_base_url(explicit=base_url)
    if not root:
        raise ValueError('未配置 DashScope 兼容接口 base URL')
    url = f'{root}/models'
    req = urllib.request.Request(
        url,
        headers={
            'Authorization': f'Bearer {key}',
            'Accept': 'application/json',
        },
        method='GET',
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout_sec) as resp:
            return _parse_models_response(resp.read())
    except urllib.error.HTTPError as exc:
        body = exc.read().decode('utf-8', errors='replace')[:500]
        raise RuntimeError(f'DashScope models 接口 HTTP {exc.code}: {body}') from exc
    except urllib.error.URLError as exc:
        raise RuntimeError(f'DashScope models 接口网络错误: {exc.reason}') from exc


def list_preannotation_llm_models(
    *,
    api_key: str | None = None,
    base_url: str | None = None,
    force_refresh: bool = False,
) -> dict[str, Any]:
    """
    返回预标注可选千问模型列表。

    :return: {models: [{value,label,group}], source: dashscope_api|fallback, error: str|None}
    """
    global _cache_payload, _cache_at

    resolved_key = (api_key or os.environ.get('DASHSCOPE_API_KEY') or '').strip()
    now = time.monotonic()

    with _cache_lock:
        if (
            not force_refresh
            and _cache_payload is not None
            and (now - _cache_at) < CACHE_TTL_SEC
        ):
            return dict(_cache_payload)

    error: str | None = None
    models: list[dict[str, str]] = []
    source = 'fallback'

    if resolved_key:
        try:
            ids = fetch_dashscope_model_ids(api_key=resolved_key, base_url=base_url)
            seen: set[str] = set()
            ordered: list[dict[str, str]] = []
            for mid in sorted({m for m in ids if _is_qwen_preannotation_model(m)}, key=_model_sort_key):
                if mid in seen:
                    continue
                seen.add(mid)
                ordered.append(_build_model_option(mid))
            ordered.sort(
                key=lambda row: (
                    0 if row['group'] == '视觉理解模型' else 1,
                    _model_sort_key(row['value']),
                ),
            )
            if ordered:
                models = ordered
                source = 'dashscope_api'
            else:
                error = 'DashScope 未返回可用的千问预标注模型，已使用内置兜底列表'
                models = list(FALLBACK_MODELS)
        except Exception as exc:
            error = str(exc)
            logger.warning('[preannotation-models] DashScope models 拉取失败: %s', exc)
            models = list(FALLBACK_MODELS)
    else:
        error = '未配置 DASHSCOPE_API_KEY，已使用内置兜底列表'
        models = list(FALLBACK_MODELS)

    payload = {'models': models, 'source': source, 'error': error}
    with _cache_lock:
        _cache_payload = payload
        _cache_at = now
    return dict(payload)


if __name__ == '__main__':
    payload = list_preannotation_llm_models(force_refresh=True)
    print(payload)
    # 对话测试
    print(payload['models'][0]['value'])

