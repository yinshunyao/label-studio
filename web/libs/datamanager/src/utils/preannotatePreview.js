/**
 * 解析任务在数据列表/卡片中用于叠加绘制的标注或预标注结果。
 */

import { extractFilenameFromDataFile } from "./helpers";

const PREANNOTATE_MODEL_VERSIONS = new Set(["pre_annotate", "import"]);

/** 卡片视图下 data_file 文本列与图像叠字重复，不再单独占行 */
export function isDataFileLabelValue(value) {
  if (value === undefined || value === null) return false;
  const str = typeof value === "string" ? value : String(value);
  if (!str) return false;
  return (
    str.startsWith("local-storage://") ||
    str.includes("/api/data-sources/local-storage/preview") ||
    str.startsWith("data-sources/") ||
    (/\.(jpe?g|png|gif|webp|bmp|mp4|avi|mov)$/i.test(str) && str.includes("/"))
  );
}

/**
 * @param {object} task
 * @param {string} [imageSrc]
 * @returns {string}
 */
export function getTaskImageFilename(task, imageSrc) {
  const fromData = task?.data?.data_file;
  if (typeof fromData === "string") {
    const name = extractFilenameFromDataFile(fromData);
    if (name) return name;
  }
  if (typeof imageSrc === "string") {
    const name = extractFilenameFromDataFile(imageSrc);
    if (name) return name;
  }
  return "";
}

/**
 * @param {number|null|undefined} score
 * @returns {string|null}
 */
export function formatPreannotateScore(score) {
  if (typeof score !== "number" || Number.isNaN(score)) return null;
  return score.toFixed(2);
}

/**
 * @param {string|string[]|null|undefined} labels
 * @param {number|null|undefined} score
 * @returns {string}
 */
export function formatPreannotateLabel(labels, score) {
  const labelText = Array.isArray(labels) ? labels.filter(Boolean).join(", ") : labels ? String(labels) : "";
  const scoreText = formatPreannotateScore(score);
  if (!labelText && !scoreText) return "";
  if (!scoreText) return labelText;
  if (!labelText) return scoreText;
  return `${labelText} ${scoreText}`;
}

function normalizeResultItems(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function normalizeAnnotationLike(source) {
  if (!source || typeof source !== "object") return null;
  const result = normalizeResultItems(source.result ?? source.results);
  if (!result.length) return null;
  return { ...source, result };
}

function isClassificationItem(item) {
  const type = String(item?.type ?? "").toLowerCase();
  return type === "choices" || type === "taxonomy";
}

function hasClassificationItems(source) {
  return Boolean(source?.result?.some(isClassificationItem));
}

function sortPredictionsByPreference(predictions) {
  return [...predictions].sort((a, b) => {
    const av = String(a?.model_version ?? "").trim();
    const bv = String(b?.model_version ?? "").trim();
    const aPref = PREANNOTATE_MODEL_VERSIONS.has(av) ? 0 : 1;
    const bPref = PREANNOTATE_MODEL_VERSIONS.has(bv) ? 0 : 1;
    return aPref - bPref;
  });
}

/**
 * @param {object} task
 * @returns {{ result: object[] }|null}
 */
export function getTaskPreviewAnnotation(task) {
  if (!task || typeof task !== "object") return null;

  const candidates = [];

  const annotations = task.annotations;
  if (Array.isArray(annotations)) {
    annotations.forEach((ann) => {
      const normalized = normalizeAnnotationLike(ann);
      if (normalized) candidates.push(normalized);
    });
  }

  const predictions = task.predictions;
  if (Array.isArray(predictions) && predictions.length > 0) {
    sortPredictionsByPreference(predictions).forEach((pred) => {
      const normalized = normalizeAnnotationLike(pred);
      if (normalized) candidates.push(normalized);
    });
  }

  if (!candidates.length) return null;

  const withClassification = candidates.find(hasClassificationItems);
  if (withClassification) return withClassification;

  return candidates[0];
}

/**
 * @param {object} task
 * @returns {boolean}
 */
export function taskHasPreviewResult(task) {
  const preview = getTaskPreviewAnnotation(task);
  return Boolean(preview && Array.isArray(preview.result) && preview.result.length > 0);
}

function getPredictionLevelScore(task) {
  const predictions = task?.predictions;
  if (!Array.isArray(predictions) || !predictions.length) return undefined;

  const preferred =
    predictions.find((p) => PREANNOTATE_MODEL_VERSIONS.has(String(p?.model_version ?? "").trim())) ??
    predictions[0];

  const score = preferred?.score;
  return typeof score === "number" && !Number.isNaN(score) ? score : undefined;
}

/**
 * 图像分类：右下角展示的分类名 + 置信度（不含检测框标签）。
 * @param {object} task
 * @returns {string[]}
 */
export function getClassificationCornerLines(task) {
  const preview = getTaskPreviewAnnotation(task);
  if (!preview?.result?.length) return [];

  const fallbackScore = getPredictionLevelScore(task);
  const lines = [];

  preview.result.forEach((item) => {
    if (!item?.value || !item?.type) return;
    if (!isClassificationItem(item)) return;

    const value = item.value;
    const score =
      typeof item.score === "number" && !Number.isNaN(item.score) ? item.score : fallbackScore;
    const labels = value.choices || value.taxonomy || [];
    const flat = Array.isArray(labels)
      ? labels.map((p) => (Array.isArray(p) ? p.join(" / ") : p)).filter(Boolean)
      : [];

    flat.forEach((label) => {
      const line = formatPreannotateLabel(label, score);
      if (line) lines.push(line);
    });
  });

  return lines;
}
