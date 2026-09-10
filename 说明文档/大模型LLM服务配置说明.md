# 大模型（LLM）服务配置说明

本文说明 `ls/label-studio/label_studio` 中与**大模型调用**相关的配置方式，便于部署与排障。

## 总体说明

- **没有**在 Django `core/settings/base.py` 中提供统一的「大模型 API 根地址」配置项；不同功能走不同代码路径。
- **`OPENAI_API_VERSION`**（环境变量，默认 `2024-06-01`）主要用于 Azure OpenAI 等场景的 API 版本字符串，**不是**通用 LLM Base URL。
- 预标注里的 **「小模型」HTTP 服务**与大模型是两条线：小模型地址见下文「预标注：小模型」。

---

## 一、预标注（大模型）

**代码位置**：`pre_annotate/predictor.py`、`pre_annotate/worker.py`。

### 1. DashScope 系列（`dashscope/...`）

- 使用 **DashScope 官方 SDK**（`MultiModalConversation`），**服务端地址由 SDK 内置**，一般无需在项目中配置 URL。
- **密钥**（按优先级）：
  - 任务配置 `task_config.preannotation_api_key`（随任务中心/项目配置写入）；
  - 环境变量 **`DASHSCOPE_API_KEY`**；
  - 环境变量 **`OPENAI_API_KEY`**（兼容部分部署习惯，与 OpenAI 无业务关系时建议优先用 `DASHSCOPE_API_KEY`）。
- **模型名**：任务配置 `preannotation_model`；若不含 `/` 前缀，worker 会默认补成 `dashscope/<模型名>`。
- **系统提示词**：任务级 `pre_annotate_system_prompt`；生成时按任务 `template_id` 读取系统模板 `config.yml` 中的 `pre_annotate_prompt_template`（未配置则使用 `pre_annotate/prompt_generator.py` 默认外壳）。模板级维护见「提示词模板管理」。

### 2. 非 DashScope（经 LiteLLM）

- 使用 **`litellm.completion()`**，模型名一般为 `provider/model` 形式（以 [LiteLLM 文档](https://docs.litellm.ai/) 为准）。
- `PreAnnotatePredictor` 支持构造函数参数 **`base_url`**，会作为 LiteLLM 的 **`api_base`** 传入；**当前 `worker.py` 创建预测器时未传入 `base_url`**。
- 因此自定义网关 / 兼容 OpenAI 的地址，通常需依赖 **LiteLLM 及各厂商支持的环境变量**（例如 OpenAI 兼容接口常见为 `OPENAI_API_BASE` 等，以实际安装的 `litellm` 版本文档为准）。
- **密钥**：任务配置 `preannotation_api_key` 或环境变量 **`OPENAI_API_KEY`**（以及 LiteLLM 对应 provider 要求的其它变量）。

### 3. 预标注：小模型（非 LLM 直连）

- **HTTP 服务地址**：任务配置 **`preannotation_small_model_api_url`**，或选择本地服务时由 **`ModelService.api_url`** 自动同步（见 `projects/tasks_center_api.py` 中 `_sync_small_model_api_url`）。
- 与大模型 API 地址**无关**。

---

## 二、标注配置「智能生成」（LiteLLM）

**代码位置**：`projects/tasks_center_api.py` → `_call_llm_generate_label_config`。

| 配置项 | 说明 |
| :--- | :--- |
| **`LABEL_CONFIG_SMART_GENERATE_TEXT_MODEL`** | 模型名，默认 `dashscope/qwen-max` |
| **`DASHSCOPE_API_KEY`** | 当模型以 `dashscope/` 开头时必填，否则接口会报错 |
| **`DASHSCOPE_BASE_URL`** | 私有 MaaS / 百炼兼容端点（与 `doc/99-ops/客户环境/生产/test_bailian.py` 一致），例如 `https://<实例>.cn-beijing.maas.aliyuncs.com/compatible-mode/v1` |
| **`DASHSCOPE_API_BASE`** / **`DASHSCOPE_COMPAT_BASE_URL`** | 同上，LiteLLM 或历史命名；解析优先级低于 `DASHSCOPE_BASE_URL` |

代码智能生成在调用 LiteLLM 时会传入解析后的 **`api_base`** 与 **`api_key`**，避免 Key 仅适用于私有 MaaS 端点却误打到官方 DashScope 导致 401。

**提示词模板**：默认使用全局 `LABEL_CODE_GENERATION_PROMPT_TEMPLATE`；若任务配置携带 `template_id` 且对应系统模板在 `config.yml` 中配置了 `smart_generate_prompt_template`，则优先使用该模板级提示词。维护入口：任务管理 → 提示词模板管理 / 标注模板管理 → 提示词配置。

### LiteLLM：远程 model cost map 拉取失败（WARNING）

使用 **阿里通义（DashScope）** 时，实际推理仍走 LiteLLM → 厂商 API；与下述 GitHub 请求**无关**。

LiteLLM 会尝试从 **`https://raw.githubusercontent.com/BerriAI/litellm/.../model_prices_and_context_window.json`** 拉取「模型价格与上下文」元数据（用于计费估算等）。在国内或隔离网络下常出现 **read timeout**，日志类似：

`Failed to fetch remote model cost map ... Falling back to local backup.`

**含义**：远程失败时已**自动回退到包内自带的本地 JSON**，一般**不影响** `dashscope/qwen-max` 等调用的正确性，仅为 WARNING。

若希望**不再访问 GitHub**、消除该警告并略减启动/首次调用时的等待，可在运行 Django 的环境变量中设置（官方说明与 LiteLLM 源码一致）：

```bash
export LITELLM_LOCAL_MODEL_COST_MAP=True
```

写入 **systemd / Supervisor / 启动脚本** 中与 `DASHSCOPE_API_KEY` 同级即可。设为 `True` 后仅使用内置价格表，不再发起上述 HTTP 请求。

---


### 504 Gateway Time-out 与日志排障

- **504**：多为**反向代理**（如 Nginx）等待 **上游 Django 进程** 响应超时；智能生成在视图内**同步**调用 `litellm.completion()`，耗时常 **超过默认 60s**，网关先返回 504，浏览器侧未必有 JSON 错误体。
- **为何默认「没有任何日志」**：`core/settings/label_studio.py` 将根日志 **`LOG_LEVEL` 默认设为 `WARNING`**，普通模块里的 **`logger.info` 不会输出**。代码智能生成已使用独立 Logger **`labelstudio.label_config_smart_generate`**（默认 **INFO** 写入 console，且不随 root 被过滤），检索关键字 **`[label-config-smart-generate]`** 即可（含 `POST received`、`reject:`、`invoking LLM`、`LLM completion start/done`、异常堆栈）。若需关闭或降级该通道，可设置环境变量 **`LABEL_CONFIG_SMART_GENERATE_LOG_LEVEL`**（如 `WARNING` / `ERROR`）。
- 若**仍无任何相关行**：优先排查请求是否到达本机 Django（Nginx `access_log` / `error_log`、端口、多实例）、以及进程 stdout/stderr 是否被 Supervisor 等重定向到你所查看的文件。
- **运维**：按需调大 **`proxy_read_timeout`**（及 **`proxy_send_timeout`** 等，视架构而定）以及 **Gunicorn `--timeout`** / **uWSGI `harakiri`**，使上限**大于**预期大模型最长耗时（例如 120～300s，按实际调整）；仅拉长超时不能替代模型侧性能优化。

---

## 三、数据集场景下的用户推荐（LiteLLM）

**代码位置**：`projects/functions/datasets_match_user.py`。

- 调用方可传入 **`base_url`**，会映射为 LiteLLM 的 **`api_base`**；未传则依赖环境变量与 LiteLLM 默认行为。
- 密钥：按模型 provider 使用对应环境变量（注释中说明如 `OPENAI_API_KEY`、`DASHSCOPE_API_KEY` 等）。

---

## 四、独立 ML Backend（Docker 示例，非主 Web 进程）

**路径**：`label_studio/ml_backend/label_studio_ml/examples/`（如 `llm_interactive/docker-compose.yml`）。

以下为 **ML 后端容器**环境变量示例，**不是**主 Django 应用的全局配置：

- **`OPENAI_PROVIDER`**：`openai` / `azure` / `ollama` 等；
- **`OLLAMA_ENDPOINT`**：Ollama 时使用；
- **`AZURE_RESOURCE_ENDPOINT`**、**`AZURE_DEPLOYMENT_NAME`**、**`AZURE_API_VERSION`**：Azure 时使用；
- **`LABEL_STUDIO_URL`**、**`LABEL_STUDIO_API_KEY`**：ML 后端访问 Label Studio 实例时使用。

---

## 五、与模型厂商连接（数据库）

**模型**：`ml_model_providers.ModelProviderConnection` 等，用于第三方模型版本、Azure 端点等**企业侧连接信息**（字段如 `endpoint`、`api_key`），与上文「预标注 worker 直连 DashScope/LiteLLM」不是同一套配置入口；是否接入某条业务链需结合具体功能代码确认。

---

## 六、部署检查清单（摘要）

| 场景 | 建议检查 |
| :--- | :--- |
| 预标注 DashScope | `DASHSCOPE_API_KEY` 或任务里 `preannotation_api_key`；`preannotation_model` |
| 预标注其它模型 | `litellm` 已安装；对应 `OPENAI_API_KEY` 或厂商变量；自定义网关时环境变量或后续代码扩展 `base_url` |
| 智能生成配置 | `LABEL_CONFIG_SMART_GENERATE_TEXT_MODEL`、`DASHSCOPE_API_KEY`（若用 dashscope 模型） |
| 小模型预标注 | `preannotation_small_model_api_url` 或模型服务已生成 `api_url` |

---

## 关联代码（便于检索）

- `pre_annotate/predictor.py` — `PreAnnotatePredictor`、`api_base`
- `pre_annotate/worker.py` — 任务配置读取、密钥与模型名
- `projects/tasks_center_api.py` — `_call_llm_generate_label_config`、`_sync_small_model_api_url`
- `projects/functions/datasets_match_user.py` — 推荐用户 LLM 调用
- `core/settings/base.py` — `OPENAI_API_VERSION`
