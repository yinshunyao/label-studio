# pdf2md-opendataloader — PDF 转 Markdown 模型服务模板

> 通用开发流程、打包上传与 API 说明见上级目录 [`自定义模型模板开发说明.md`](../自定义模型模板开发说明.md)。本文仅描述本模板的环境与用法。

基于 [opendataloader-pdf](https://github.com/opendataloader-project/opendataloader-pdf) 的 Label Studio ML Backend 范例，与平台内 `data_sources/pdf_conversion.py` 使用相同的 `convert()` 调用方式。

上传安装后，在 **模板管理 → 模型模板管理** 上传 zip（模板标识如 `pdf2md_opendataloader`），然后在 **任务管理 → 模型服务管理 → 新增模型服务** 中选择该类型。

## 目录结构

```
pdf2md-opendataloader/
├── model.py                  # 推理：PDF → Markdown
├── _wsgi.py                  # ML Backend 启动入口（安装校验必需）
├── requirements.txt          # 额外依赖（opendataloader-pdf）
├── config.json               # 可选初始化参数
├── label_config_example.xml  # 推荐标注界面配置示例
└── README.md
```

## 打包上传

在 **本目录的上一级** 执行（保证 zip 内为「单一顶层目录」或根级含 `model.py`）：

```bash
cd ls/label-studio/说明文档
zip -r pdf2md_opendataloader.zip pdf2md-opendataloader \
  -x "*.DS_Store" -x "*__MACOSX*"
```

| 字段 | 建议值 |
|:---|:---|
| 模板标识 | `pdf2md_opendataloader`（勿与已有 `examples/` 目录重名） |
| 压缩包 | `pdf2md_opendataloader.zip` |

安装成功后**无需重启 Django**，刷新 discover 即可创建模型服务。

## 创建模型服务

| 配置项 | 建议 |
|:---|:---|
| 模型类型 | `pdf2md_opendataloader` |
| 推理任务 | `pdf_to_markdown` 或 `custom` |
| 数据类型 | `text` |
| 运行方式 | `local`（与 Django 同 Python 环境） |

### 运行环境

1. **Python 包**：`pip install opendataloader-pdf`（平台 `ls/doc/99-ops/requirments.txt` 已列出时可跳过）
2. **JVM**：opendataloader-pdf 每次 `convert()` 会启动 JVM，需本机已安装 Java 8+
3. **与 Django 同环境启动**时，模型服务子进程继承当前 Python，无需单独 venv

### 推荐环境变量

| 变量 | 说明 | 默认 |
|:---|:---|:---|
| `PDF_OUTPUT_FORMAT` | 传给 `convert(format=...)` | `markdown` |
| `DATA_ROOT_DIR` | 解析 `local-storage://` 路径；与 Django `DATA_ROOT_DIR` 一致 | 空 |
| `PDF_HYBRID` | 如 `docling-fast` 启用混合模式 | 空 |
| `PDF_HYBRID_MODE` | 混合模式参数 | 空 |
| `PDF_PASSWORD` | 加密 PDF 密码 | 空 |
| `LOG_LEVEL` | 日志级别 | `INFO` |

平台启动 Django 时若已设置 `DATA_ROOT_DIR`，创建模型服务时可在 **运行环境** 中同步注入，便于解析数据源 `local-storage://` 形式的 PDF 路径。

## 标注配置

见 `label_config_example.xml`：PDF 走 `HyperText`/`Text` 对象标签，Markdown 输出到 `TextArea`。

任务 `data` 示例：

```json
{
  "pdf": "/data/upload/1/demo.pdf"
}
```

或（文本数据源转换场景）：

```json
{
  "pdf": "local-storage://data-sources/12/files/report.pdf"
}
```

## 本地试跑

在已安装 `label-studio-ml` 与 `opendataloader-pdf` 的环境中：

```bash
cd pdf2md-opendataloader
python _wsgi.py --check
python _wsgi.py -p 9099
```

健康检查：`GET http://127.0.0.1:9099/health`

### predict 请求示例

```bash
curl -X POST http://127.0.0.1:9099/predict \
  -H 'Content-Type: application/json' \
  -d '{
    "tasks": [{
      "id": 1,
      "data": { "pdf": "/absolute/path/to/demo.pdf" }
    }],
    "label_config": "<View><HyperText name=\"pdf\" value=\"$pdf\"/><TextArea name=\"markdown\" toName=\"pdf\"/></View>"
  }'
```

## 与任务中心 PDF 转换的关系

| 能力 | 任务中心 `file_conversion_tool=opendataloader_pdf` | 本 ML Backend 服务 |
|:---|:---|:---|
| 触发时机 | 任务启动时批量转换数据源 PDF | 预标注 `predict` 按任务调用 |
| 输出 | 合并为 text_info 数据项（MD 路径） | 直接返回 Markdown 文本到标注控件 |
| 实现 | `pdf_conversion.py` | 本目录 `model.py` |

二者可并存：批量入库用任务配置；交互式/按需预标注用本模型服务。

## 参考

- 平台试跑脚本：`ls/test/pdf2md.py`
- opendataloader 文档：https://opendataloader.org/docs/quick-start-python
