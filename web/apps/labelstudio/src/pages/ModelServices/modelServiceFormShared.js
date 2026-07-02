export const DATA_TYPE_OPTIONS = [
  { value: "image", label: "图像" },
  { value: "text", label: "文本" },
  { value: "audio", label: "音频" },
  { value: "video", label: "视频" },
  { value: "table", label: "表格" },
  { value: "point_cloud", label: "点云" },
];

export const RUNTIME_MODE_OPTIONS = [
  { value: "local", label: "本地进程（默认，与 Django 同 Python 环境）" },
  { value: "docker", label: "Docker（官方 docker-compose，独立依赖环境）" },
];

export const SERVICE_STATUS_LABELS = {
  starting: "初始化中",
  running: "运行中",
  stopped: "已停止",
  error: "异常",
};

export const MODEL_STARTUP_PHASE_LABELS = {
  preparing_runtime: "准备运行环境",
  warming_weights: "加载/下载模型权重",
  launching_server: "启动推理接口",
  waiting_health: "等待接口就绪",
  ready: "服务已就绪",
  failed: "启动失败",
};

export const INFERENCE_TASK_LABELS = {
  object_detection: "目标检测（边界框）",
  instance_segmentation: "实例分割",
  image_segmentation: "语义分割（多边形）",
  keypoint_detection: "关键点标注",
  image_classification: "图像分类",
  video_tracking: "视频目标跟踪",
  text_classification: "文本分类",
  ner: "命名实体识别",
  text_generation: "文本生成",
  custom: "自定义",
};

export const MODEL_TYPE_TASK_FALLBACK = {
  yolo: ["object_detection", "image_segmentation", "keypoint_detection", "image_classification", "video_tracking"],
  "mmdetection-3": ["object_detection", "instance_segmentation"],
  detectron2: ["object_detection", "instance_segmentation"],
  huggingface: ["text_classification", "ner", "text_generation", "image_classification"],
  huggingface_ner: ["ner"],
  huggingface_llm: ["text_generation"],
  spacy: ["ner", "text_classification"],
  stanfordnlp: ["ner"],
  opencv: ["object_detection", "image_classification"],
  pytorch: ["object_detection", "image_classification", "keypoint_detection", "instance_segmentation", "custom"],
  tensorflow: ["object_detection", "image_classification", "keypoint_detection", "instance_segmentation", "custom"],
  custom: ["custom"],
  bert_classifier: ["text_classification"],
  sklearn_text_classifier: ["text_classification"],
  easyocr: ["object_detection", "custom"],
  gliner: ["ner"],
  flair: ["ner"],
  nemo_asr: ["custom"],
  deepgram: ["custom"],
  segment_anything_model: ["image_segmentation", "instance_segmentation"],
  segment_anything_2_image: ["image_segmentation", "instance_segmentation"],
  segment_anything_2_video: ["video_tracking", "instance_segmentation"],
  timeseries_segmenter: ["custom"],
  langchain_search_agent: ["text_generation"],
  llm_interactive: ["text_generation"],
  watsonx_llm: ["text_generation"],
  interactive_substring_matching: ["ner", "custom"],
};

const YOLO_MODEL_SIZE_SUFFIXES = ["n", "s", "m", "l", "x"];
const YOLO_MODEL_FAMILIES = ["yolov8", "yolo11", "yolo26"];
const YOLO_TASK_SUFFIX = {
  object_detection: "",
  video_tracking: "",
  image_segmentation: "-seg",
  instance_segmentation: "-seg",
  keypoint_detection: "-pose",
  image_classification: "-cls",
};

/** 与后端 model_services.api._build_yolo_model_options 保持一致 */
export function buildYoloModelOptions(inferenceTask) {
  const task = String(inferenceTask || "object_detection").trim().toLowerCase();
  const suffix = YOLO_TASK_SUFFIX[task];
  if (suffix === undefined) {
    return ["all", "custom"];
  }
  const options = ["all", "custom"];
  for (const family of YOLO_MODEL_FAMILIES) {
    for (const size of YOLO_MODEL_SIZE_SUFFIXES) {
      options.push(`${family}${size}${suffix}`);
    }
  }
  return [...new Set(options)];
}

export function formatModelNameOptionLabel(value) {
  if (value === "all") return "全部模型（兼容模式）";
  if (value === "custom") return "自定义（需上传模型文件）";
  return value;
}

/**
 * 按模型类型 + 推理任务解析具体模型下拉项（优先 discover API，否则 YOLO 全量列表）。
 */
export function resolveModelNameOptions(modelType, inferenceTask, typeMeta) {
  const fromDiscover = typeMeta?.modelOptions?.find((item) => item.task === inferenceTask)?.models;
  if (Array.isArray(fromDiscover) && fromDiscover.length > 0) {
    return fromDiscover.map((value) => ({
      value,
      label: formatModelNameOptionLabel(value),
    }));
  }
  if (modelType === "yolo") {
    return buildYoloModelOptions(inferenceTask).map((value) => ({
      value,
      label: formatModelNameOptionLabel(value),
    }));
  }
  const fallback = MODEL_OPTIONS_FALLBACK[modelType]?.[inferenceTask] || ["default", "custom"];
  const unique = [...new Set([...fallback, "custom"])];
  return unique.map((value) => ({
    value,
    label: formatModelNameOptionLabel(value),
  }));
}

/** 是否允许在「具体模型」中手动输入（非 YOLO 下拉项不足时） */
export function allowsManualModelNameInput(modelType, typeMeta) {
  if (typeMeta?.modelNameAllowCustomInput === false) return false;
  if (modelType === "yolo") return true;
  return typeMeta?.modelNameAllowCustomInput !== false;
}

export function pickDefaultModelName(modelType, inferenceTask, typeMeta) {
  const options = resolveModelNameOptions(modelType, inferenceTask, typeMeta);
  const task = String(inferenceTask || "").trim().toLowerCase();
  const defaultByTask = {
    image_classification: "yolov8n-cls",
    image_segmentation: "yolov8n-seg",
    instance_segmentation: "yolov8n-seg",
    keypoint_detection: "yolov8n-pose",
  };
  const preferredId = defaultByTask[task] || "yolov8n";
  const preferred = options.find((item) => item.value === preferredId);
  return preferred?.value
    || options.find((item) => !["all", "custom"].includes(item.value))?.value
    || options[0]?.value
    || preferredId;
}

export const MODEL_OPTIONS_FALLBACK = {
  yolo: {
    object_detection: buildYoloModelOptions("object_detection"),
    image_segmentation: buildYoloModelOptions("image_segmentation"),
    instance_segmentation: buildYoloModelOptions("instance_segmentation"),
    keypoint_detection: buildYoloModelOptions("keypoint_detection"),
    image_classification: buildYoloModelOptions("image_classification"),
    video_tracking: buildYoloModelOptions("video_tracking"),
  },
};

export const MODEL_TYPE_ALLOWED_DATA_TYPES = {
  huggingface: ["image", "text", "audio", "video"],
  huggingface_ner: ["text"],
  huggingface_llm: ["text"],
  yolo: ["image", "video"],
  detectron2: ["image"],
  "mmdetection-3": ["image"],
  spacy: ["text"],
  stanfordnlp: ["text"],
  opencv: ["image", "video"],
  pytorch: DATA_TYPE_OPTIONS.map((item) => item.value),
  tensorflow: DATA_TYPE_OPTIONS.map((item) => item.value),
  custom: DATA_TYPE_OPTIONS.map((item) => item.value),
  bert_classifier: ["text"],
  sklearn_text_classifier: ["text"],
  easyocr: ["image"],
  gliner: ["text"],
  flair: ["text"],
  nemo_asr: ["audio"],
  deepgram: ["audio"],
  segment_anything_model: ["image"],
  segment_anything_2_image: ["image"],
  segment_anything_2_video: ["video"],
  timeseries_segmenter: ["table"],
  langchain_search_agent: ["text"],
  llm_interactive: ["text"],
  watsonx_llm: ["text"],
  interactive_substring_matching: ["text"],
};

export function parseLabelValuesFromConfig(labelConfig) {
  const values = [];
  const re = /<Label[^>]*\bvalue=["']([^"']+)["']/gi;
  let match = re.exec(labelConfig || "");
  while (match) {
    values.push(match[1]);
    match = re.exec(labelConfig || "");
  }
  return [...new Set(values)];
}

export function formatServiceOptionLabel(item) {
  const status = SERVICE_STATUS_LABELS[item?.service_status] || item?.service_status || "";
  const shared = item?.is_shared ? "共享" : "本任务";
  const api = item?.api_url ? ` ${item.api_url}` : "";
  return `${item?.name || "未命名"} [${shared}/${status}]${api}`;
}

/** 任务配置是否启用置信度阈值（与后端 task_config_applies_confidence_threshold 一致） */
export function taskConfigAppliesConfidenceThreshold(formData) {
  if (!formData?.preannotation_enabled) return false;
  if (formData.confidence_threshold_enabled != null) {
    return !!formData.confidence_threshold_enabled;
  }
  const threshold = formData.confidence_threshold;
  return threshold != null && threshold !== "";
}

export function buildDefaultWizardForm(discoveredModelTypes, templateCategory) {
  const first = discoveredModelTypes[0];
  const modelType = first?.value || "yolo";
  const task = first?.inferenceTasks?.[0]?.value || MODEL_TYPE_TASK_FALLBACK[modelType]?.[0] || "object_detection";
  const modelName = pickDefaultModelName(modelType, task, first);
  const dataType = templateCategory === "Natural Language Processing" ? "text" : "image";
  return {
    name: "",
    model_type: modelType,
    inference_task: task,
    model_name: modelName,
    data_type: dataType,
    model_file: null,
    is_shared: false,
    device: "cpu",
    runtime_mode: "local",
  };
}

export function resolveDefaultRuntimeMode(typeMeta, discoveredDefault = "local") {
  if (typeMeta?.supports_docker) {
    return discoveredDefault === "docker" ? "docker" : "local";
  }
  return "local";
}
