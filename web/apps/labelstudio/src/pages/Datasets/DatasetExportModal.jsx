import React, { useEffect, useState, useCallback } from "react";
import { Button, Typography, ToastType } from "@humansignal/ui";
import { Space } from "../../components/Space/Space";
import { cn } from "../../utils/bem";
import "../ExportPage/ExportPage.scss";

const FORMAT_TITLE_ZH_BY_NAME = {
  JSON: "JSON",
  JSON_MIN: "JSON-MIN",
  CSV: "CSV",
  TSV: "TSV",
  COCO: "COCO",
  COCO_WITH_IMAGES: "COCO（含图片）",
  YOLO: "YOLO",
  YOLO_WITH_IMAGES: "YOLO（含图片）",
  YOLO_OBB: "YOLOv8 OBB",
  YOLO_OBB_WITH_IMAGES: "YOLOv8 OBB（含图片）",
  CONLL2003: "CONLL2003",
  VOC: "Pascal VOC XML",
  BRUSH_TO_NUMPY: "画刷标注转 NumPy",
  BRUSH_TO_PNG: "画刷标注转 PNG",
  BRUSH_TO_COCO: "画刷标注转 COCO",
  ASR_MANIFEST: "ASR 清单",
  MD: "Markdown 文件（含附件）",
  JSONL: "JSON Lines（一行一条任务）",
};

const FORMAT_DESCRIPTION_ZH_BY_NAME = {
  JSON: "原始 JSON 格式，数据和标注保存在同一个 JSON 文件中。适用于导出完整数据集。",
  JSON_MIN: '仅导出标注相关字段（如 "from_name"、"to_name"），用于只导出数据集标注结果。',
  CSV: '以逗号分隔值保存结果，列名由 "from_name" 和 "to_name" 对应字段确定。',
  TSV: '以制表符分隔的表格文件保存结果，列名由 "from_name" 和 "to_name" 对应字段确定。',
  COCO: "常用的 COCO 数据集格式，适用于目标检测与图像分割（多边形、矩形）任务。",
  COCO_WITH_IMAGES: "COCO 格式，并同时下载图片资源。",
  YOLO: "每张图片对应一个 TXT 标注文件，包含类别、坐标、高度和宽度等信息。",
  YOLO_WITH_IMAGES: "YOLO 格式，并同时下载图片资源。",
  YOLO_OBB: "YOLO OBB 旋转框格式，使用四个角点（0-1 归一化坐标）描述目标，可导出旋转目标。",
  YOLO_OBB_WITH_IMAGES: "YOLOv8 OBB 格式，并同时下载图片资源。",
  CONLL2003: "用于 CoNLL-2003 命名实体识别任务的常用导出格式。",
  VOC: "常用的 Pascal VOC XML 格式，适用于目标检测与多边形图像分割任务。",
  BRUSH_TO_NUMPY: "将画刷标注导出为 NumPy 二维数组，每个标签输出为一张图像。",
  BRUSH_TO_PNG: "将画刷标注导出为 PNG 图像，每个标签输出为一张图像。",
  BRUSH_TO_COCO: "将画刷标注导出为 COCO 分割格式（RLE 掩码转换为 COCO 多边形）。",
  ASR_MANIFEST: "将语音转写标注导出为 NVIDIA NeMo 模型使用的 JSON Manifest 格式。",
  MD: "将每条样本导出为 Markdown 文件，并将正文引用的图片等附件一并打入 zip 压缩包，便于离线阅读与下游文档消费。",
  JSONL: "UTF-8 JSON Lines：每一行是一条质检通过任务的完整 JSON 对象，便于质量评测（Dingo）直接读取。",
};

const TAG_ZH_BY_VALUE = {
  "image segmentation": "图像分割",
  "object detection": "目标检测",
  keypoints: "关键点",
  "sequence labeling": "序列标注",
  "text tagging": "文本标注",
  "named entity recognition": "命名实体识别",
  "speech recognition": "语音识别",
  "brush annotations": "画刷标注",
};

const localizeFormat = (format) => ({
  title: FORMAT_TITLE_ZH_BY_NAME[format.name] ?? format.title,
  description: FORMAT_DESCRIPTION_ZH_BY_NAME[format.name] ?? format.description,
  tags: format.tags?.map?.((tag) => TAG_ZH_BY_VALUE[tag] ?? tag),
});

const EXPORT_EXTENSION_BY_FORMAT = {
  JSON: ".json",
  JSON_MIN: ".json",
  JSONL: ".jsonl",
  CSV: ".csv",
  TSV: ".tsv",
  ASR_MANIFEST: ".json",
};

const parseContentDispositionFilename = (disposition) => {
  if (!disposition) return null;
  const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim());
    } catch {
      return utf8Match[1].trim();
    }
  }
  const quotedMatch = disposition.match(/filename="([^"]+)"/i);
  if (quotedMatch?.[1]) return quotedMatch[1];
  const plainMatch = disposition.match(/filename=([^;]+)/i);
  return plainMatch?.[1]?.trim() || null;
};

const resolveTrainingExportFilename = (response, datasetName, exportFormat) => {
  const fromCustomHeader = response?.headers?.get?.("filename");
  const fromDisposition = parseContentDispositionFilename(response?.headers?.get?.("content-disposition"));
  const resolved = (fromCustomHeader || fromDisposition || "").trim();
  if (resolved) return resolved;

  const safeBase = (datasetName || "dataset").trim() || "dataset";
  const ext = EXPORT_EXTENSION_BY_FORMAT[exportFormat] || ".zip";
  return `${safeBase}_${exportFormat}${ext}`;
};

const downloadBlob = (blob, filename) => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename || "export.zip";
  link.click();
  URL.revokeObjectURL(link.href);
};

const FormatPicker = ({ availableFormats, selected, onSelect }) => (
  <div className={cn("formats").toClassName()}>
    <div className={cn("formats").elem("info").toClassName()}>请选择模型训练常用导出格式（与标注任务导出能力一致）：</div>
    <div className={cn("formats").elem("list").toClassName()}>
      {availableFormats.map((format) => {
        const localized = localizeFormat(format);
        return (
          <div
            key={format.name}
            className={cn("formats")
              .elem("item")
              .mod({
                active: !format.disabled,
                selected: format.name === selected,
              })
              .toClassName()}
            onClick={!format.disabled ? () => onSelect(format.name) : undefined}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (!format.disabled && (e.key === "Enter" || e.key === " ")) {
                e.preventDefault();
                onSelect(format.name);
              }
            }}
          >
            <div className={cn("formats").elem("name").toClassName()}>
              {localized.title}
              <Space size="small">
                {localized.tags?.map?.((tag, index) => (
                  <div key={index} className={cn("formats").elem("tag").toClassName()}>
                    {tag}
                  </div>
                ))}
              </Space>
            </div>
            {localized.description && (
              <div className={cn("formats").elem("description").toClassName()}>{localized.description}</div>
            )}
          </div>
        );
      })}
    </div>
  </div>
);

/**
 * 数据集库「直接导出」训练格式：复用项目 DataExport，多文件自动打 zip。
 */
export const DatasetExportModal = ({ dataset, api, toast, onClose, rootClass }) => {
  const [formats, setFormats] = useState([]);
  const [loadingFormats, setLoadingFormats] = useState(true);
  const [currentFormat, setCurrentFormat] = useState("JSON");
  const [downloading, setDownloading] = useState(false);
  const [longWaitHint, setLongWaitHint] = useState(false);

  const loadFormats = useCallback(async () => {
    if (!dataset?.id) return;
    setLoadingFormats(true);
    try {
      const data = await api.callApi("datasetExportFormats", {
        params: { id: dataset.id },
        suppressError: true,
      });
      const list = Array.isArray(data) ? data : [];
      setFormats(list);
      const firstEnabled = list.find((f) => !f.disabled);
      setCurrentFormat(firstEnabled?.name || list[0]?.name || "JSON");
    } catch (e) {
      setFormats([]);
      toast?.show({ message: e?.error || "加载导出格式失败", type: ToastType.error });
    } finally {
      setLoadingFormats(false);
    }
  }, [api, dataset?.id, toast]);

  useEffect(() => {
    loadFormats();
  }, [loadFormats]);

  const runExport = async () => {
    if (!dataset?.id || !currentFormat) return;
    setDownloading(true);
    const t = setTimeout(() => setLongWaitHint(true), 1200);
    try {
      const response = await api.callApi("datasetExportTrainingRaw", {
        params: {
          id: dataset.id,
          exportType: currentFormat,
        },
      });
      if (response?.ok) {
        const blob = await response.blob();
        const downloadName = resolveTrainingExportFilename(response, dataset.name, currentFormat);
        downloadBlob(blob, downloadName);
        toast?.show({ message: "导出已开始下载", type: ToastType.success });
        onClose?.();
      } else {
        let msg = `导出失败 (${response?.status})`;
        try {
          const errJson = await response.json();
          if (errJson?.detail) msg = errJson.detail;
          else if (errJson?.message) msg = errJson.message;
        } catch {
          /* ignore */
        }
        toast?.show({ message: msg, type: ToastType.error });
      }
    } catch (e) {
      toast?.show({ message: e?.message || "导出失败", type: ToastType.error });
    } finally {
      clearTimeout(t);
      setLongWaitHint(false);
      setDownloading(false);
    }
  };

  const sp = dataset?.source_project;
  const templateLine =
    sp?.template_id || sp?.template_category
      ? [sp?.template_category, sp?.template_id].filter(Boolean).join(" · ")
      : "-";

  return (
    <div className={rootClass.elem("overlay")}>
      <div className={rootClass.elem("modal").mod({ detail: true, export: true })}>
        <div className={rootClass.elem("modal-header")}>
          <div>
            <Typography variant="h4">导出训练数据</Typography>
            <div className={rootClass.elem("modal-subtitle")}>
              导出范围与「导出链接」接口一致：仅含质检通过的样本；多文件将合并为一个压缩包。
            </div>
          </div>
          <Button variant="ghost" size="small" onClick={onClose} disabled={downloading}>
            ×
          </Button>
        </div>
        <div className={rootClass.elem("modal-body").mod({ detail: true, export: true })}>
          <div className={rootClass.elem("export-meta")}>
            <div>
              <span className={rootClass.elem("export-meta-label")}>导出对象</span>
              {sp?.title || "-"}
            </div>
            <div>
              <span className={rootClass.elem("export-meta-label")}>标注模板</span>
              {templateLine}
            </div>
          </div>
          {loadingFormats ? (
            <div className={rootClass.elem("loading")}>加载导出格式…</div>
          ) : formats.length === 0 ? (
            <div className={rootClass.elem("error")}>暂无可用的导出格式</div>
          ) : (
            <FormatPicker availableFormats={formats} selected={currentFormat} onSelect={setCurrentFormat} />
          )}
        </div>
        <div className={rootClass.elem("modal-footer")}>
          {longWaitHint && (
            <span className={rootClass.elem("export-wait-hint")}>文件准备中，请稍候…</span>
          )}
          <Button variant="ghost" onClick={onClose} disabled={downloading}>
            取消
          </Button>
          <Button variant="primary" onClick={runExport} waiting={downloading} disabled={loadingFormats || !formats.length}>
            导出
          </Button>
        </div>
      </div>
    </div>
  );
};
