const normalizeKey = (value) => String(value || "").trim().toLowerCase().replace(/\s+/g, " ");

// 模板标题英文 -> 中文映射（来源：Label Studio 内置模板标题）
// 说明：这里只做“界面展示”层的翻译，不改变后端存储的 template_name/template_id。
const TEMPLATE_TITLE_TO_ZH = {
  // 计算机视觉
  "Image Classification": "图像分类",
  "Object Detection with Bounding Boxes": "目标检测（边界框）",
  "Semantic Segmentation with Polygons": "语义分割（多边形）",
  "Semantic Segmentation with Masks": "语义分割（掩码）",
  "Keypoint Labeling": "关键点标注",
  "Image Captioning": "图像描述",
  "Visual Genome": "视觉基因组",
  "Medical Image Classification with Bounding Boxes": "医学图像分类（边界框）",
  "OCR Labeling for Images": "图像 OCR 标注",
  "OCR Labeling for PDFs": "PDF 光学字符识别",
  "Multi-page document annotation": "多页文档标注",
  "Inventory Tracking": "库存跟踪",
  "Video Classification": "视频分类",
  "Video Object Tracking": "视频目标跟踪",
  "Video Frame Classification": "视频帧分类",
  "Video Keypoint Labeling": "视频关键点标注",
  "Video Captioning": "视频描述",
  "Video Shot Detection": "视频镜头检测",
  "Audio Classification": "音频分类",
  "Audio Transcription": "音频转写",
  "Speaker Segmentation": "说话人分割",
  "Audio Events": "音频事件标注",

  // 自然语言处理
  "Text Classification": "文本分类",
  "Named Entity Recognition": "命名实体识别",
  "Text Summarization": "文本摘要",
  "Text Translation": "文本翻译",
  "Text Generation": "文本生成",
  "Sentiment Analysis": "情感分析",
  "Relation Extraction": "关系抽取",
  "Question Answering": "问答",
  "Text Annotation": "文本标注",
  "Document Classification": "文档分类",

  // 对话式 AI
  "Chatbot Conversation": "聊天机器人对话",
  "Conversational Analysis": "对话分析",
  "Dialog Intent Classification": "对话意图分类",
  "Dialog Named Entity Recognition": "对话实体识别",
  "Dialog Slot Filling": "对话槽位填充",

  // 时间序列
  "Time Series Forecasting": "时间序列预测",
  "Time Series Segmentation": "时间序列分割",
  "Time Series Classification": "时间序列分类",

  // 排序与推荐
  "Search Relevance (Ranking)": "搜索相关性（排序）",
  "Product Recommendations": "商品推荐",

  // 多模态
  "Multimodal Assistant": "多模态助手",
  "Multimodal Classification": "多模态分类",
  "Multimodal Information Extraction": "多模态信息抽取",

  // 结构化数据
  "Tabular Classification": "表格分类",
  "Tabular Regression": "表格回归",

  // 其他（兼容常见变体）
  "Object detection with bounding boxes": "目标检测（边界框）",
};

const NORMALIZED_TEMPLATE_TITLE_TO_ZH = Object.entries(TEMPLATE_TITLE_TO_ZH).reduce((acc, [k, v]) => {
  const nk = normalizeKey(k);
  if (nk) acc[nk] = v;
  return acc;
}, {});

export const translateTemplateTitleToZh = (value) => {
  if (!value) return value;
  const raw = String(value).trim();
  if (!raw) return raw;
  if (TEMPLATE_TITLE_TO_ZH[raw]) return TEMPLATE_TITLE_TO_ZH[raw];
  const normalized = NORMALIZED_TEMPLATE_TITLE_TO_ZH[normalizeKey(raw)];
  return normalized || raw;
};

// 兼容 tasks-center 后端字段 `annotation_template_display` 的 "分类/模板名" 展示
export const translateAnnotationTemplateDisplayToZh = (display) => {
  const raw = String(display || "").trim();
  if (!raw) return raw;

  const parts = raw.split("/");
  if (parts.length < 2) return translateTemplateTitleToZh(raw);

  const prefix = parts.slice(0, -1).join("/");
  const title = parts[parts.length - 1];
  const translatedTitle = translateTemplateTitleToZh(title);
  return `${prefix}/${translatedTitle}`;
};

