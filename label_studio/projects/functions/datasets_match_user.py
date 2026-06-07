#!/usr/bin/env python
# -*- coding: utf-8 -*-
# @Time    : 2026/01/31
# @Author  : ysy
# @Email   : xxx@qq.com
# @Detail  : 根据数据集的业务场景标签与用户标签，通过 LLM 推荐标注、质检、审核各环节用户
# @Software: PyCharm

"""
根据数据集的业务场景标签（列表）和用户信息（id、角色、标签列表），
通过大模型推荐标注、质检、审核各环节用户，每环节不超过 5 人。
"""

import json
import logging
import os
from typing import Any

logger = logging.getLogger(__name__)

# 每环节最多推荐用户数
MAX_USERS_PER_ROLE = 5

# 任务角色与环节对应
ROLE_ANNOTATOR = 'annotator'  # 标注员
ROLE_QUALITY_INSPECTOR = 'quality_inspector'  # 质检员
ROLE_REVIEWER = 'reviewer'  # 审核员

ROLE_DISPLAY = {
    ROLE_ANNOTATOR: '标注员',
    ROLE_QUALITY_INSPECTOR: '质检员',
    ROLE_REVIEWER: '审核员',
}


def _call_llm_for_recommendation(
    business_scenario_labels: list[str],
    users_payload: list[dict[str, Any]],
    model: str = 'openai/gpt-3.5-turbo',
    api_key: str | None = None,
    base_url: str | None = None,
) -> str:
    """
    调用 LLM 接口（litellm），传入业务场景与用户列表，获取推荐的 user_id 按角色分组的 JSON 文本。
    model 使用 litellm 约定：provider/model，如 openai/gpt-3.5-turbo、dashscope/qwen-max、zhipuai/glm-4。
    """
    try:
        from litellm import completion
    except ImportError:
        logger.warning('litellm not installed, LLM recommendation disabled')
        return '{}'

    # litellm 按 provider 从环境变量读 Key：openai -> OPENAI_API_KEY, dashscope -> DASHSCOPE_API_KEY 等
    api_key = api_key or os.environ.get('OPENAI_API_KEY')
    if model.startswith('openai/') and not api_key:
        logger.warning('OPENAI_API_KEY not set for openai model, LLM recommendation disabled')
        return '{}'

    system_prompt = '''
# 任务
你是一个标注任务成员分配助手。根据数据集的业务场景标签和候选用户（含角色与标签），
为标注、质检、审核三个环节各推荐最多 5 名最匹配的用户。
只根据 user_id 和角色、标签与业务场景的匹配度选择，不要编造 user_id。
必须返回合法 JSON，且仅包含以下三个键：annotators、quality_inspectors、reviewers。
每个键的值为 user_id 的列表，例如：{"annotators": [1,2], "quality_inspectors": [3], "reviewers": [4,5]}。
# 要求
特别匹配才推荐，如果没有合适的用户可以空缺
'''

    user_prompt = f'''业务场景标签：{json.dumps(business_scenario_labels, ensure_ascii=False)}

候选用户（user_id, role, tags）：
{json.dumps(users_payload, ensure_ascii=False, indent=2)}

请为标注、质检、审核各环节分别推荐最多 {MAX_USERS_PER_ROLE} 名用户，仅返回上述格式的 JSON，不要其他说明。'''

    kwargs = {
        'model': model,
        'messages': [
            {'role': 'system', 'content': system_prompt},
            {'role': 'user', 'content': user_prompt},
        ],
        'temperature': 0.2,
    }
    if api_key:
        kwargs['api_key'] = api_key
    if base_url:
        kwargs['api_base'] = base_url

    try:
        response = completion(**kwargs)
        return (response.choices[0].message.content or '').strip()
    except Exception as e:
        logger.exception('LLM recommendation request failed: %s', e)
        return '{}'


def _parse_llm_response(
    raw: str,
) -> dict[str, list[int]]:
    """解析 LLM 返回的 JSON，得到各角色下的 user_id 列表。"""
    result = {
        'annotators': [],
        'quality_inspectors': [],
        'reviewers': [],
    }
    raw = raw.strip()
    # 去除可能的 markdown 代码块
    if raw.startswith('```'):
        lines = raw.split('\n')
        if lines[0].startswith('```'):
            lines = lines[1:]
        if lines and lines[-1].strip() == '```':
            lines = lines[:-1]
        raw = '\n'.join(lines)
    try:
        data = json.loads(raw)
        for key in result:
            val = data.get(key, [])
            if isinstance(val, list):
                result[key] = [int(x) for x in val if isinstance(x, (int, float))]
            else:
                result[key] = []
    except (json.JSONDecodeError, TypeError, ValueError) as e:
        logger.warning('Failed to parse LLM response: %s', e)
    return result


def _build_users_payload(users: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """将用户列表转为传给 LLM 的简洁结构：user_id, role, tags。"""
    payload = []
    for u in users:
        user_id = u.get('user_id')
        if user_id is None:
            continue
        role = u.get('role')
        if isinstance(role, str) and role in (
            '标注员',
            '质检员',
            '审核员',
            ROLE_ANNOTATOR,
            ROLE_QUALITY_INSPECTOR,
            ROLE_REVIEWER,
        ):
            role_key = role
        else:
            role_key = str(role) if role else ''
        tags = u.get('tags')
        if not isinstance(tags, list):
            tags = []
        payload.append({'user_id': int(user_id), 'role': role_key, 'tags': tags})
    return payload


def _user_by_id(users: list[dict[str, Any]]) -> dict[int, dict[str, Any]]:
    """按 user_id 索引，便于按推荐结果还原用户信息。"""
    by_id = {}
    for u in users:
        uid = u.get('user_id')
        if uid is not None:
            by_id[int(uid)] = u
    return by_id


def recommend_users_for_dataset(
    business_scenario_labels: list[str],
    users: list[dict[str, Any]],
    *,
    model: str = 'dashscope/qwen-max',
    api_key: str | None = None,
    base_url: str | None = None,
) -> dict[str, list[dict[str, Any]]]:
    """
    根据数据集的业务场景标签和候选用户（含角色、标签），通过 LLM（litellm）推荐标注、质检、审核各环节用户。

    :param business_scenario_labels: 业务场景标签列表（如数据集关联数据源的场景）
    :param users: 候选用户列表，每项需包含 user_id、role、tags。role 可为「标注员/质检员/审核员」或英文
    :param model: litellm 模型名，格式 provider/model，如 openai/gpt-3.5-turbo、dashscope/qwen-max、zhipuai/glm-4
    :param api_key: API Key，不传时使用环境变量 OPENAI_API_KEY（其他厂商可用对应环境变量或传入）
    :param base_url: 可选，API base URL（litellm 的 api_base）
    :return: 形如 {
        "annotators": [{"user_id": 1, "role": "标注员", "tags": [...]}, ...],
        "quality_inspectors": [...],
        "reviewers": [...]
    }，每类最多 5 个用户；若未配置 LLM 或解析失败则返回空列表。
    """
    if not business_scenario_labels:
        business_scenario_labels = []
    if not users:
        return {
            'annotators': [],
            'quality_inspectors': [],
            'reviewers': [],
        }

    users_payload = _build_users_payload(users)
    if not users_payload:
        return {
            'annotators': [],
            'quality_inspectors': [],
            'reviewers': [],
        }

    raw = _call_llm_for_recommendation(
        business_scenario_labels=business_scenario_labels,
        users_payload=users_payload,
        model=model,
        api_key=api_key,
        base_url=base_url,
    )
    recommended = _parse_llm_response(raw)
    by_id = _user_by_id(users)

    def fill_users(role_key: str, user_ids: list[int], max_n: int = MAX_USERS_PER_ROLE) -> list[dict]:
        out = []
        seen = set()
        for uid in user_ids[:max_n]:
            if uid in seen:
                continue
            seen.add(uid)
            u = by_id.get(uid)
            if u is None:
                continue
            out.append({
                'user_id': u.get('user_id'),
                'role': u.get('role'),
                'tags': u.get('tags', []),
            })
        return out

    return {
        'annotators': fill_users(ROLE_ANNOTATOR, recommended['annotators']),
        'quality_inspectors': fill_users(ROLE_QUALITY_INSPECTOR, recommended['quality_inspectors']),
        'reviewers': fill_users(ROLE_REVIEWER, recommended['reviewers']),
    }


if __name__ == '__main__':
    # 直接运行测试：不依赖 Django，使用模拟数据。
    # 使用 litellm：需安装 litellm，并设置对应 API Key（如 OPENAI_API_KEY、DASHSCOPE_API_KEY 等）。
    # model 示例：openai/gpt-3.5-turbo、dashscope/qwen-max、zhipuai/glm-4；未设置时返回空推荐并打日志。
    logging.basicConfig(level=logging.INFO)

    scenario_labels = ['路面病害', '交通标志', '管网识别']
    mock_users = [
        {'user_id': 1, 'role': '标注员', 'tags': ['路面病害', '交通标志']},
        {'user_id': 2, 'role': '标注员', 'tags': ['管网识别', '绿地植被']},
        {'user_id': 3, 'role': '质检员', 'tags': ['桥隧结构专家', '路面病害']},
        {'user_id': 4, 'role': '质检员', 'tags': ['燃气安全专家']},
        {'user_id': 5, 'role': '审核员', 'tags': ['智慧水务专家', '管网识别']},
        {'user_id': 6, 'role': '审核员', 'tags': ['路面病害']},
    ]

    # 使用默认 openai/gpt-3.5-turbo；可改为 dashscope/qwen-max、zhipuai/glm-4 等（需对应 API Key 环境变量）
    result = recommend_users_for_dataset(
        scenario_labels,
        mock_users,
        # model='openai/gpt-3.5-turbo',
        model='dashscope/qwen-max',   # 需 DASHSCOPE_API_KEY
        # model='zhipuai/glm-4',         # 需 ZHIPUAI_API_KEY
    )
    print('Recommendation result:')
    print(json.dumps(result, ensure_ascii=False, indent=2))

    # 结果返回如下
    """
    {
  "annotators": [
    {
      "user_id": 1,
      "role": "标注员",
      "tags": [
        "路面病害",
        "交通标志"
      ]
    },
    {
      "user_id": 2,
      "role": "标注员",
      "tags": [
        "管网识别",
        "绿地植被"
      ]
    }
  ],
  "quality_inspectors": [
    {
      "user_id": 3,
      "role": "质检员",
      "tags": [
        "桥隧结构专家",
        "路面病害"
      ]
    }
  ],
  "reviewers": [
    {
      "user_id": 5,
      "role": "审核员",
      "tags": [
        "智慧水务专家",
        "管网识别"
      ]
    },
    {
      "user_id": 6,
      "role": "审核员",
      "tags": [
        "路面病害"
      ]
    }
  ]
}
    """
