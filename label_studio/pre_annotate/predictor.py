"""
预标注检测器：使用大模型对图片进行标注检测。

基于 doc/02. 设计文档/06 预标注/prepedict范例.py 改造，
适配 Django 后端服务环境，支持批量处理和错误重试。

模型与依赖：
- dashscope/* 模型（如 qwen3-vl-plus）：使用 DashScope SDK
- 其他模型（如 openai/*）：使用 litellm

图片输入支持多种格式（参考 文件管理设计.md）：
- 绝对地址（URL）：直接使用
- 服务器本地路径（local-storage://）：自动转换为绝对地址
- 本地文件系统路径：尝试转换为绝对地址或回退为 base64
"""

import base64
import logging
import os
import re
import threading
from pathlib import Path
from typing import Any, Optional
from urllib.parse import quote

from pre_annotate.model_routing import (
    DashScopeCallKind,
    dashscope_model_name,
    extract_dashscope_response_text,
    extract_litellm_message_content,
    is_dashscope_provider,
    parse_llm_result_json,
    select_dashscope_call_kind,
)
from pre_annotate.result_utils import normalize_prediction_result_scores

logger = logging.getLogger(__name__)
_DASHSCOPE_LOG_FILTER_LOCK = threading.Lock()
_DASHSCOPE_LOG_FILTER_INSTALLED = False
_DASHSCOPE_IMAGE_BASE64_PATTERN = re.compile(
    r"""(['"]image['"]\s*:\s*['"])data:image/[^;]+;base64,([A-Za-z0-9+/=]+)(['"])"""
)


class _DashScopeRequestLogFilter(logging.Filter):
    """缩短 dashscope Request body 中 image base64 日志。"""

    def filter(self, record: logging.LogRecord) -> bool:
        message = record.getMessage()
        if "Request body:" not in message or "data:image/" not in message:
            return True

        def _replace(match: re.Match[str]) -> str:
            base64_length = len(match.group(2))
            return f"{match.group(1)}<base64_length={base64_length}>{match.group(3)}"

        sanitized = _DASHSCOPE_IMAGE_BASE64_PATTERN.sub(_replace, message)
        if sanitized != message:
            record.msg = sanitized
            record.args = ()
        return True


def _install_dashscope_request_log_filter() -> None:
    global _DASHSCOPE_LOG_FILTER_INSTALLED
    if _DASHSCOPE_LOG_FILTER_INSTALLED:
        return
    with _DASHSCOPE_LOG_FILTER_LOCK:
        if _DASHSCOPE_LOG_FILTER_INSTALLED:
            return
        logging.getLogger("dashscope").addFilter(_DashScopeRequestLogFilter())
        _DASHSCOPE_LOG_FILTER_INSTALLED = True


def _resolve_image_to_url(
    image_input: str,
    host_url: str | None = None,
    data_root_dir: str | None = None,
    image_mode: str = "original",
) -> str:
    """
    将多样化的图片输入解析为可用于大模型 API 的 image_url。
    """
    image_input = image_input.strip()

    # 1. 已经是绝对地址（URL）
    if image_input.startswith("http://") or image_input.startswith("https://"):
        return image_input

    # 2. 服务器本地路径（local-storage://）
    #    优先读取本地文件转 base64（预标注服务与数据文件在同一台机器），
    #    避免通过 preview HTTP 接口（该接口需要认证，云端 LLM 无法访问）。
    if image_input.startswith("local-storage://"):
        relative_path = image_input.replace("local-storage://", "", 1)
        if not relative_path:
            raise ValueError("local-storage:// 路径不能为空")

        # 2a. 尝试通过 local_storage_access 模块直接读本地文件
        try:
            from data_sources.local_storage_access import resolve_local_storage_path
            local_path = resolve_local_storage_path(image_input)
            if local_path.exists() and local_path.is_file():
                if image_mode != "original":
                    try:
                        from data_sources.image_variants import resolve_image_path_for_mode
                        local_path = resolve_image_path_for_mode(local_path, image_mode)
                    except Exception:
                        pass
                logger.debug(f"local-storage:// 本地文件读取: {local_path}")
                return _file_to_base64_url(local_path)
        except Exception as e:
            logger.debug(f"local-storage:// 本地文件读取失败: {e}")

        # 2b. 本地读取失败，使用 data_root_dir 手动拼接
        data_root = data_root_dir or os.environ.get("DATA_ROOT_DIR")
        if data_root:
            local_path = Path(data_root).resolve() / relative_path
            if local_path.exists() and local_path.is_file():
                if image_mode != "original":
                    try:
                        from data_sources.image_variants import resolve_image_path_for_mode
                        local_path = resolve_image_path_for_mode(local_path, image_mode)
                    except Exception:
                        pass
                logger.debug(f"local-storage:// data_root 文件读取: {local_path}")
                return _file_to_base64_url(local_path)

        # 2c. 本地文件都找不到，回退为 preview URL（适用于本地部署的 LLM）
        if not host_url:
            raise ValueError(
                f"local-storage:// 路径 '{relative_path}' 本地文件不存在，"
                f"且未配置 host_url 无法生成 preview URL"
            )
        logger.warning(
            f"local-storage:// 本地文件不存在，回退为 preview URL: {relative_path}。"
            f"注意：如果使用云端 LLM，preview 接口需要认证，可能导致下载失败。"
        )
        return _build_preview_url(host_url, relative_path, image_mode=image_mode)

    # 3. 网络存储路径（sftp-storage:// / ftp-storage:// / minio-storage://）
    #    从对应存储后端下载文件字节并转为 base64 data URL
    network_prefixes = {
        'sftp-storage://': 'sftp',
        'ftp-storage://': 'ftp',
        'minio-storage://': 'minio',
    }
    for prefix, storage_type in network_prefixes.items():
        if image_input.startswith(prefix):
            return _resolve_network_storage_to_base64(image_input, prefix, storage_type)

    # 4. 本地文件系统路径
    path = Path(image_input).resolve()
    if not path.exists():
        raise FileNotFoundError(f"图片不存在: {image_input}")
    return _file_to_base64_url(path)


def _resolve_network_storage_to_base64(path: str, prefix: str, storage_type: str) -> str:
    """Download file from SFTP/FTP/MinIO via DataSource and return base64 data URL."""
    content = path[len(prefix):]
    if '/' not in content:
        raise FileNotFoundError(f"图片路径格式无效: {path}")
    ds_id_str, _ = content.split('/', 1)
    try:
        ds_id = int(ds_id_str)
    except (ValueError, TypeError):
        raise FileNotFoundError(f"无法解析 data_source_id: {path}")

    try:
        from data_sources.models import DataSource
        data_source = DataSource.objects.get(id=ds_id)
    except Exception:
        raise FileNotFoundError(f"数据源 {ds_id} 不存在: {path}")

    raw_bytes = None
    if storage_type == 'sftp':
        from data_sources.utils import _read_sftp_file_bytes
        raw_bytes = _read_sftp_file_bytes(data_source, path)
    elif storage_type == 'ftp':
        from data_sources.utils import _read_ftp_file_bytes
        raw_bytes = _read_ftp_file_bytes(data_source, path)
    elif storage_type == 'minio':
        from data_sources.utils import _read_minio_object_bytes
        raw_bytes = _read_minio_object_bytes(data_source, path)

    if raw_bytes is None:
        raise FileNotFoundError(f"图片不存在: {path}")

    ext = Path(path).suffix.lower()
    mime = (
        "image/png" if ext == ".png"
        else "image/jpeg" if ext in (".jpg", ".jpeg")
        else "image/webp" if ext == ".webp"
        else "image/gif" if ext == ".gif"
        else "image/png"
    )
    import base64 as b64mod
    encoded = b64mod.standard_b64encode(raw_bytes).decode("ascii")
    return f"data:{mime};base64,{encoded}"


def _build_preview_url(host_url: str, relative_path: str, image_mode: str = "original") -> str:
    """拼接文件 preview URL"""
    host = host_url.rstrip("/")
    encoded_path = quote(relative_path, safe="/")
    if image_mode and image_mode != "original":
        return f"{host}/api/data-sources/local-storage/preview/?path={encoded_path}&image_mode={image_mode}"
    return f"{host}/api/data-sources/local-storage/preview/?path={encoded_path}"


def _file_to_base64_url(file_path: Path) -> str:
    """读取本地文件并转为 base64 data URL"""
    with open(file_path, "rb") as f:
        raw = f.read()
    ext = file_path.suffix.lower()
    mime = (
        "image/png" if ext == ".png"
        else "image/jpeg" if ext in (".jpg", ".jpeg")
        else "image/webp" if ext == ".webp"
        else "image/gif" if ext == ".gif"
        else "image/png"
    )
    b64 = base64.standard_b64encode(raw).decode("ascii")
    return f"data:{mime};base64,{b64}"


class PreAnnotatePredictor:
    """
    预标注检测器，使用系统提示词调用大模型进行图片目标检测。
    """

    def __init__(
        self,
        system_prompt: str,
        host_url: str | None = None,
        model: str = "dashscope/qwen3-vl-plus",
        api_key: str | None = None,
        base_url: str | None = None,
        data_root_dir: str | None = None,
    ):
        self.system_prompt = system_prompt
        self.host_url = host_url
        self.model = model
        if model.startswith("dashscope/"):
            self.api_key = api_key or os.environ.get("DASHSCOPE_API_KEY") or os.environ.get("OPENAI_API_KEY")
        else:
            self.api_key = api_key or os.environ.get("OPENAI_API_KEY")
        self.base_url = base_url
        self.data_root_dir = data_root_dir
        self.image_mode = "preview"

    def predict(self, task_input: str, input_kind: str = "image") -> list[dict[str, Any]]:
        """
        调用大模型进行预标注，返回 Label Studio 格式的标注结果 JSON 列表。

        :param task_input: 图片路径/URL，或待标注文本内容
        :param input_kind: ``image`` 或 ``text``
        """
        if input_kind == "text":
            raw_text = self._predict_from_text(task_input)
        else:
            raw_text = self._predict_from_image(task_input)

        if not raw_text:
            return []
        return self._deserialize_result(raw_text)

    def _predict_from_image(self, image_input: str) -> str:
        image_url = _resolve_image_to_url(
            image_input,
            self.host_url,
            self.data_root_dir,
            image_mode=self.image_mode,
        )
        user_text = "请分析该图片，按照系统提示词要求进行检测标注，严格按要求返回 JSON。"

        if self.model.startswith("dashscope/") or is_dashscope_provider(self.model):
            return self._predict_dashscope(image_url, user_text)
        return self._predict_litellm(image_url, user_text)

    def _predict_from_text(self, text_input: str) -> str:
        content = (text_input or "").strip()
        if not content:
            return ""
        user_text = (
            "以下是需要标注的样本内容。请根据系统提示词要求进行分析并输出标注结果，"
            "严格按要求返回 JSON 数组，不要输出其他说明。\n"
            "若结果含 start/end 文本 span：偏移相对**下列原文**从 0 计数，start 含 end 不含，"
            "且每条 value.text 必须与原文对应切片逐字一致。\n\n"
            f"{content}"
        )
        if self.model.startswith("dashscope/") or is_dashscope_provider(self.model):
            return self._predict_dashscope_text(user_text)
        return self._predict_litellm_text(user_text)

    def _dashscope_api_key(self) -> str:
        api_key = self.api_key
        if not api_key:
            raise ValueError("dashscope 模型需要配置 api_key 或环境变量 DASHSCOPE_API_KEY")
        return api_key

    def _call_dashscope_multimodal(self, model_name: str, messages: list) -> str:
        try:
            from dashscope import MultiModalConversation
            import dashscope
        except ImportError:
            raise RuntimeError("使用 dashscope 模型需安装: pip install dashscope")

        _install_dashscope_request_log_filter()
        dashscope.api_key = self._dashscope_api_key()
        response = MultiModalConversation.call(model=model_name, messages=messages)
        if response.status_code != 200:
            raise RuntimeError(
                f"DashScope 调用失败: status_code={response.status_code}, "
                f"code={getattr(response, 'code', '')}, message={getattr(response, 'message', '')}"
            )
        text = extract_dashscope_response_text(response)
        if not text:
            logger.warning(
                "[预标注] DashScope MultiModal 响应无文本: model=%s",
                model_name,
            )
        return text

    def _call_dashscope_generation(self, model_name: str, messages: list) -> str:
        try:
            from dashscope import Generation
            import dashscope
        except ImportError:
            raise RuntimeError("使用 dashscope 模型需安装: pip install dashscope")

        _install_dashscope_request_log_filter()
        dashscope.api_key = self._dashscope_api_key()
        response = Generation.call(model=model_name, messages=messages)
        if response.status_code != 200:
            raise RuntimeError(
                f"DashScope 调用失败: status_code={response.status_code}, "
                f"code={getattr(response, 'code', '')}, message={getattr(response, 'message', '')}"
            )
        text = extract_dashscope_response_text(response)
        if not text:
            logger.warning(
                "[预标注] DashScope Generation 响应无文本: model=%s",
                model_name,
            )
        return text

    def _predict_dashscope(self, image_url: str, user_text: str) -> str:
        """使用 DashScope SDK 调用 VL 多模态模型（图片）"""
        model_name = dashscope_model_name(self.model)
        select_dashscope_call_kind(model_name, "image")
        messages = [
            {"role": "system", "content": [{"text": self.system_prompt}]},
            {
                "role": "user",
                "content": [
                    {"image": image_url},
                    {"text": user_text},
                ],
            },
        ]
        return self._call_dashscope_multimodal(model_name, messages)

    def _predict_litellm(self, image_url: str, user_text: str) -> str:
        """使用 litellm 调用（openai 等其他模型）"""
        user_content = [
            {"type": "image_url", "image_url": {"url": image_url}},
            {"type": "text", "text": user_text},
        ]
        return self._litellm_completion(user_content)

    def _predict_dashscope_text(self, user_text: str) -> str:
        """使用 DashScope 调用纯文本预标注（无图片）"""
        model_name = dashscope_model_name(self.model)
        call_kind = select_dashscope_call_kind(model_name, "text")
        if call_kind == DashScopeCallKind.MULTIMODAL:
            messages = [
                {"role": "system", "content": [{"text": self.system_prompt}]},
                {"role": "user", "content": [{"text": user_text}]},
            ]
            return self._call_dashscope_multimodal(model_name, messages)

        messages = [
            {"role": "system", "content": self.system_prompt},
            {"role": "user", "content": user_text},
        ]
        return self._call_dashscope_generation(model_name, messages)

    def _predict_litellm_text(self, user_text: str) -> str:
        return self._litellm_completion(user_text)

    def _litellm_completion(self, user_content: str | list[dict[str, Any]]) -> str:
        try:
            from litellm import completion
        except ImportError:
            raise RuntimeError("请安装 litellm: pip install litellm")

        kwargs: dict[str, Any] = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": self.system_prompt},
                {"role": "user", "content": user_content},
            ],
            "temperature": 0.2,
        }
        if self.api_key:
            kwargs["api_key"] = self.api_key
        if self.base_url:
            kwargs["api_base"] = self.base_url

        response = completion(**kwargs)
        message = response.choices[0].message
        return extract_litellm_message_content(getattr(message, "content", None))

    def _deserialize_result(self, raw: str) -> list[dict[str, Any]]:
        """将大模型返回的文本反序列化为 JSON 列表"""
        items = parse_llm_result_json(raw)
        return normalize_prediction_result_scores(items)
