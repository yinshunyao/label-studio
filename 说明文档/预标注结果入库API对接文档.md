# 预标注结果入库 API 对接文档

## 1. 适用范围

- 面向**大模型提示词编写**与**小模型推理服务开发**，说明预标注结果如何被平台接收、校验并写入数据库
- 本文档按当前实现口径编写（代码入口：`label_studio/pre_annotate/`），后续字段扩展默认不破坏已有结构
- **不包含**任务配置、模型服务生命周期等运维细节，参见 `大模型LLM服务配置说明.md` 与设计文档 `doc/02-dr/06 预标注/`

### 1.1 架构概览

预标注由平台内置 **预标注 Worker** 驱动，**不对外暴露**“提交预标注结果”的独立 HTTP 接口。开发者需按本文约定产出结果，由 Worker 自动入库。

```
任务启动（project_status=预标注）
  └── pre_annotate.worker（分批处理子任务）
        ├── 大模型：PreAnnotatePredictor → 解析 JSON 文本
        ├── 小模型：POST {api_url}/predict → 解析响应 JSON
        ├── 归一化 / 校验 / 坐标还原
        └── _save_pre_annotation_result → prediction 表 + task 状态字段
```

- 单批默认处理 **10** 条子任务（`BATCH_SIZE=10`）
- 单任务失败默认重试 **3** 次，间隔递增（2s、4s、6s）
- 大模型与小模型**均启用**时，结果数组**拼接合并**；一侧失败一侧成功则保留成功侧并记录 warning

---

## 2. 入库目标（数据库）

### 2.1 主表：`prediction`

每条子任务预标注成功后写入 **一条** `Prediction` 记录：

| 字段 | 值 / 说明 |
| --- | --- |
| `task_id` | 子任务 ID |
| `project_id` | 标注任务 ID |
| `result` | **JSON 数组**，Label Studio 标准 region 列表（见第 3 节） |
| `model_version` | 固定为 `pre_annotate` |
| `score` | 可为空（区域级 score 在 `result[]` 各项顶层） |

入库前 Worker 会为每个 result 项自动补 `id`（8 位 UUID 前缀），若开发者未提供。

### 2.2 子任务表：`task` 预标注字段

| 字段 | 说明 |
| --- | --- |
| `pre_annotate_status` | `pending` → `processing` → `success` / `failed` / `skipped` |
| `pre_annotate_result` | 与 `prediction.result` 相同的 JSON 数组副本，便于排查 |
| `pre_annotate_error` | 失败原因文本 |

### 2.3 操作审计：`task_operation_log`

成功入库后写入一条操作记录：

| 字段 | 值 |
| --- | --- |
| `action` | `annotation_pre_annotated` |
| `extra_data.prediction_id` | 新建的 Prediction ID |
| `extra_data.task_status` | 当前子任务业务状态 |
| `extra_data.source` | `pre_annotate` |

### 2.4 与人工标注的关系

- 预标注结果写入 **`prediction`**，**不占用**标注 overlap，不直接创建 `task_completion`（Annotation）
- 标注员打开任务时，前端将 Prediction 转为可编辑草稿；确认提交后才产生 Annotation
- 空结果（`result=[]`）也会创建 Prediction 并将状态置为 `success`

---

## 3. 统一结果格式（`result[]`）

无论大模型还是小模型，最终入库的均为 **Label Studio Export JSON** 中的 region 数组。每一项为对象，**必填字段**：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `from_name` | string | 控制标签 `name`，须与 `label_config` 一致 |
| `to_name` | string | 对象标签 `name`，须与 `label_config` 一致 |
| `type` | string | 控制标签类型小写，如 `rectanglelabels`、`choices` |
| `value` | object | 几何 / 分类 / 文本内容，结构随 `type` 变化 |
| `score` | number | **大模型必填**（0~1）；小模型强烈建议提供，用于列表/画布置信度展示 |
| `id` | string | 可选，入库前由平台自动补全 |

### 3.1 图像几何类（百分比坐标 0~100）

**目标检测 — `rectanglelabels`**

```json
{
  "from_name": "label",
  "to_name": "image",
  "type": "rectanglelabels",
  "score": 0.87,
  "value": {
    "x": 13.39,
    "y": 11.16,
    "width": 20.54,
    "height": 13.39,
    "rotation": 0,
    "rectanglelabels": ["砖头"]
  }
}
```

- `x`, `y`：左上角坐标（百分比）
- `width`, `height`：宽高（百分比）
- `rotation`：旋转角，默认 `0`

**多边形 — `polygonlabels`**

```json
{
  "from_name": "label",
  "to_name": "image",
  "type": "polygonlabels",
  "score": 0.85,
  "value": {
    "points": [[10.5, 20.3], [30.2, 20.3], [30.2, 50.7], [10.5, 50.7]],
    "polygonlabels": ["区域A"]
  }
}
```

**语义分割 — `brushlabels`（推荐中间格式）**

大模型与小模型均**优先**返回多边形点，由平台转换为可渲染掩码：

```json
{
  "from_name": "tag",
  "to_name": "image",
  "type": "brushlabels",
  "score": 0.82,
  "value": {
    "points": [[12.3, 20.1], [36.8, 21.5], [35.4, 48.2], [13.2, 47.7]],
    "brushlabels": ["安全道路"]
  }
}
```

- 至少 **3** 个点；平台转换为 `value.format=rle` + `value.maskDataURL` + `value.brushlabels`
- **不要**让大模型直接生成伪 `rle`；若直接返回 `rle`，须满足 `format=rle` 且 `rle` 为非空整数数组，否则丢弃

**关键点 — `keypointlabels`**

```json
{
  "from_name": "kp",
  "to_name": "image",
  "type": "keypointlabels",
  "score": 0.91,
  "value": {
    "x": 45.2,
    "y": 38.6,
    "width": 1.5,
    "keypointlabels": ["鼻子"]
  }
}
```

**图像分类 — `choices`**

```json
{
  "from_name": "choice",
  "to_name": "image",
  "type": "choices",
  "score": 0.92,
  "value": {
    "choices": ["猫"]
  }
}
```

### 3.2 文本类（字符偏移）

**命名实体 / Span — `labels` 或 `textlabels`**

```json
{
  "from_name": "label",
  "to_name": "text",
  "type": "labels",
  "score": 0.95,
  "value": {
    "start": 2,
    "end": 7,
    "text": "示例片段",
    "labels": ["PER"]
  }
}
```

- `start`：**含**；`end`：**不含**（同 Python 切片 `text[start:end]`）
- `value.text` 必须与源文本对应切片**逐字一致**
- 平台会在入库前按 `value.text` 重新定位 span，修正大模型偏移错误（`normalize_text_span_offsets`）

**分类法 — `taxonomy`**

```json
{
  "from_name": "taxonomy",
  "to_name": "text",
  "type": "taxonomy",
  "score": 0.88,
  "value": {
    "taxonomy": [["一级", "二级", "三级"]]
  }
}
```

- `taxonomy` 必须为 **路径数组** `list[list[str]]`；若大模型返回扁平字符串列表，平台会自动归一化

**自由文本 — `textarea`**

```json
{
  "from_name": "answer",
  "to_name": "text",
  "type": "textarea",
  "value": {
    "text": ["生成的回答内容"]
  }
}
```

### 3.3 3D 点云 — `cuboidlabels` / `pointlabels`

使用**场景坐标**（非百分比），示例见任务 `pre_annotate_system_prompt` 中由 `prompt_generator.py` 生成的说明。每项仍须包含 `from_name`、`to_name`、`type`、`score`、`value`。

### 3.4 标签约束

- `from_name` / `to_name` 必须与标注界面 XML 中控制标签、对象标签的 `name` 一致
- 标签值（如 `rectanglelabels` 数组元素）须在模板 `<Label value="...">` / `<Choice value="...">` 允许范围内
- 小模型返回的未知类别，平台可尝试**动态扩展**任务标签（`extend_project_labels_from_prediction_results`）

---

## 4. 大模型输出约定

大模型**不调用平台 HTTP 接口**，而是在系统提示词 + 用户消息约束下返回**纯文本**，由 `parse_llm_result_json` 解析入库。

### 4.1 输出形态

1. **首选**：JSON 数组，可直接 `json.loads`
2. 支持 markdown 代码块包裹：\`\`\`json ... \`\`\`
3. 支持外层对象包装，自动提取以下键之一：`results`、`predictions`、`annotations`、`data`
4. 单条结果对象（含 `from_name` + `to_name`）会自动包装为数组

**错误示例**（无法入库）：

- 纯自然语言说明、无 JSON
- JSON 对象但无上述可识别键且不是单条 region
- 数组元素非 object

### 4.2 提示词要求摘要

系统提示词由任务配置阶段生成（`pre_annotate_system_prompt`），核心约束：

| 要求 | 说明 |
| --- | --- |
| 输出格式 | JSON 数组，可直接被 Label Studio 导入 |
| `score` | **每条 result 顶层必填**，0~1 浮点，保留 2~4 位小数 |
| 图像坐标 | 相对全图 **百分比** 0~100 |
| 文本 span | `start` 含 / `end` 不含；`text` 与原文切片一致 |
| `BrushLabels` | 返回 `points` + `brushlabels`，不直接生成 `rle` |
| 字段名 | `from_name`、`to_name`、`type` 与标注界面一致 |

各控制标签完整示例模板见 `pre_annotate/prompt_generator.py`（如 `RECTANGLE_LABELS_FORMAT`、`LABELS_FORMAT` 等）。

### 4.3 平台侧后处理（大模型结果）

| 步骤 | 函数 | 作用 |
| --- | --- | --- |
| JSON 解析 | `parse_llm_result_json` | 去 markdown、提取数组 |
| 分数归一化 | `normalize_prediction_result_scores` | `score` 限制在 0~1，非法则移除 |
| Taxonomy 修正 | `normalize_taxonomy_result_values` | 扁平列表转路径数组 |
| 文本 span 校正 | `normalize_text_span_offsets` | 按源文本重算 start/end |
| 掩码校验 | `_sanitize_prediction_results` | 校验/转换 brushlabels |
| 大图坐标还原 | `_restore_prediction_to_original_image_coords` | preview 图推理时还原到原图尺寸 |

### 4.4 输入数据说明

Worker 从 `task.data` 按 `label_config` 解析输入：

| `input_kind` | 来源 | 大模型调用方式 |
| --- | --- | --- |
| `image` | `Image`/`Video` 等对象字段 | 图片转 URL/base64 送入 VL 模型 |
| `text` | `Text`/`HyperText`/`Chat` 等 | 文本拼入 user 消息 |

图片路径解析优先级见 `predictor._resolve_image_to_url`（`local-storage://` 优先读本地转 base64）。

---

## 5. 小模型服务 API（`POST /predict`）

平台作为**调用方**，向任务配置中的小模型地址发起推理。小模型开发者须实现 Label Studio ML Backend 兼容接口。

### 5.1 端点与超时

| 项 | 说明 |
| --- | --- |
| 方法 | `POST` |
| 路径 | `{api_url}/predict` 或 `{api_url}/predict/` |
| URL 兼容 | 若 `api_url` 已含 `/predict`，不重复拼接；否则依次尝试带/不带尾斜杠 |
| 超时 | 默认 **10s**；可通过环境变量 `PRE_ANNOTATE_SMALL_MODEL_TIMEOUT_SEC` 或任务配置 `preannotation_small_model_timeout_sec` 覆盖 |
| Content-Type | `application/json` |

### 5.2 请求体

```json
{
  "tasks": [
    {
      "id": 12345,
      "data": {
        "image": "/abs/path/to/image.jpg"
      }
    }
  ],
  "label_config": "<View>...</View>",
  "project": {
    "id": 100
  },
  "params": {
    "confidence_threshold": 50,
    "model_score_threshold": 0.5
  }
}
```

| 字段 | 说明 |
| --- | --- |
| `tasks` | 当前实现**每次 1 条**；`data` 字段与 Label Studio task 一致 |
| `label_config` | 项目标注界面 XML；平台可能注入 `model_score_threshold` 属性 |
| `project.id` | 项目 ID |
| `params.confidence_threshold` | 任务配置阈值，**0~100** 整数（百分制） |
| `params.model_score_threshold` | 同上转换的 **0~1** 浮点，供后端读取 |

**`tasks[].data` 媒体路径预处理**（平台发起请求前已完成）：

| 原始值 | 传给 small model 的值 |
| --- | --- |
| `local-storage://...` | 本地绝对路径（优先 `preview` 尺寸变体） |
| `sftp/ftp/minio-storage://...` | 下载到临时本地文件路径 |
| `http(s)://...` | 原样传递 |
| 缺失的对象字段 | 按 `label_config` 自动补齐同源媒体路径 |

**`label_config` 增强**（仅请求体，不回写项目）：

- 未配置 `predicted_values` 的标签自动回填同名映射
- YOLO 类型额外尝试中文标签 → COCO 英文映射

### 5.3 响应体（三种兼容格式）

**格式 A — 标准 ML Backend（推荐）**

```json
{
  "results": [
    {
      "result": [
        {
          "from_name": "label",
          "to_name": "image",
          "type": "rectanglelabels",
          "score": 0.91,
          "value": {
            "x": 10.0,
            "y": 20.0,
            "width": 30.0,
            "height": 25.0,
            "rectanglelabels": ["person"]
          }
        }
      ],
      "score": 0.91,
      "model_version": "yolo"
    }
  ]
}
```

**格式 B — 直接预测数组**

```json
[
  {
    "result": [ "...region..." ],
    "score": 0.91,
    "model_version": "yolo"
  }
]
```

**格式 C — 直接 region 数组**

```json
[
  {
    "from_name": "label",
    "to_name": "image",
    "type": "rectanglelabels",
    "score": 0.91,
    "value": { "...": "..." }
  }
]
```

平台归一化逻辑：

1. 若响应为 dict，取 `results` 或 `predictions`
2. 若元素含 `result` 数组，**下沉提取** region 列表
3. 若元素本身为 region dict，直接追加
4. 合并后进入与大模型相同的后处理流水线（第 4.3 节）

### 5.4 置信度阈值

任务配置 `confidence_threshold`（0~100）会：

1. 写入 `params.confidence_threshold`（百分制）
2. 转换为 `params.model_score_threshold`（0~1）
3. 注入 `label_config` 控制标签的 `model_score_threshold` 属性（0~1）

小模型服务应过滤低于阈值的检测框（参考内置 YOLO：`score < model_score_threshold` 则跳过）。

### 5.5 HTTP 错误与降级

| 场景 | 平台行为 |
| --- | --- |
| 响应体含 `No suitable control tags` | 视为**空结果**（不中断整批预标注） |
| 404 / 405 | 尝试备用 `/predict/` 路径 |
| 超时 / 5xx / 其他 HTTP 错误 | 记为失败，参与重试；大模型仍启用则可能部分成功 |
| 空 region 列表 | 仍创建空 Prediction，`pre_annotate_status=success` |

### 5.6 内置 YOLO 参考实现

路径：`label_studio/ml_backend/label_studio_ml/examples/yolo/`

- 单任务返回 `ModelResponse(predictions=[{result, score, model_version}])`
- 检测框坐标：`xywhn` 转百分比左上角格式（见 `rectangle_labels.py`）
- 每项 region 顶层含 `score`（0~1）
- 支持控制标签：`RectangleLabels`、`PolygonLabels`、`KeyPointLabels`、`Choices`/`Taxonomy`、`VideoRectangle`、`TimelineLabels` 等

---

## 6. 双模型合并与入库时序

```
1. pending → processing（原子抢占，防并发重复）
2. 调用大模型（若启用）→ llm_result[]
3. 调用小模型（若启用）→ small_result[]
4. result = llm_result + small_result（数组拼接）
5. normalize_prediction_result_scores
6. normalize_text_span_offsets（仅 text 任务）
7. _sanitize_prediction_results
8. _restore_prediction_to_original_image_coords（仅 image 任务）
9. 事务写入：Prediction + TaskOperationLog + task.pre_annotate_*
```

| 合并场景 | 行为 |
| --- | --- |
| 两路均成功 | region 数组拼接 |
| 一路成功一路失败 | 保留成功侧，warning 日志 |
| 两路均失败 | 重试；耗尽后 `pre_annotate_status=failed` |
| 合并后为空 | 写入空 Prediction，状态仍 `success` |

---

## 7. 开发自检清单

### 7.1 大模型提示词

- [ ] 明确要求只输出 JSON 数组，无多余说明文字
- [ ] 每条 region 含 `from_name`、`to_name`、`type`、`score`、`value`
- [ ] 图像任务使用 0~100 百分比坐标
- [ ] 文本任务说明 span 规则（start 含 / end 不含）
- [ ] `BrushLabels` 使用 `points` 而非 `rle`
- [ ] 标签值限定在模板允许列表内

### 7.2 小模型服务

- [ ] 实现 `POST /predict`，Content-Type `application/json`
- [ ] 接受 `tasks` + `label_config` + `params`
- [ ] 响应兼容 `{"results":[{result:[...]}]}` 或直接 region 数组
- [ ] region 结构与第 3 节一致，含 `score`
- [ ] 支持本地文件路径作为 `tasks[].data.image`（YOLO 场景）
- [ ] 按 `model_score_threshold` / `confidence_threshold` 过滤低分框
- [ ] 控制标签类型与 `inference_task` 匹配（如检测 → `RectangleLabels`）

### 7.3 联调验证

1. 任务配置开启预标注，启动任务进入「预标注」状态
2. 查看子任务 `pre_annotate_status` 是否变为 `success`
3. 查询 `prediction` 表：`model_version=pre_annotate` 且 `result` 非空
4. 数据列表 / 标注界面能否展示预标注框与置信度
5. 失败时检查 `task.pre_annotate_error` 与预标注服务日志 `[预标注]` 前缀

---

## 8. 关联代码与文档

| 类型 | 路径 |
| --- | --- |
| 入库逻辑 | `pre_annotate/worker.py` → `_save_pre_annotation_result` |
| 大模型推理 | `pre_annotate/predictor.py` |
| JSON 解析 | `pre_annotate/model_routing.py` → `parse_llm_result_json` |
| 结果归一化 | `pre_annotate/result_utils.py` |
| 提示词模板 | `pre_annotate/prompt_generator.py` |
| 小模型请求 | `pre_annotate/worker.py` → `_predict_with_small_model` |
| YOLO 范例 | `ml_backend/label_studio_ml/examples/yolo/` |
| 业务流程设计 | `doc/02-dr/06 预标注/预标注业务流程设计.md` |
| 结果展示设计 | `doc/02-dr/06 预标注/06.01 预标注结果展示设计.md` |
| LLM 运维配置 | `doc/99-ops/大模型LLM服务配置说明.md` |

---

## 9. 版本说明

| 版本 | 日期 | 说明 |
| --- | --- | --- |
| v1.0 | 2026-06-13 | 初始版本：梳理大模型 JSON 输出与小模型 `/predict` 入库契约 |
