/**
 * 卡片视图分类任务快速标注：解析 label_config、预标注默认标签、待提交缓存。
 */

import { getTaskPreviewAnnotation } from "./preannotatePreview";
import { getUserRoleCode, isAnnotatorRole as checkAnnotatorRole } from "./userRole";

const DETECTION_TAGS = [
  "RectangleLabels",
  "PolygonLabels",
  "BrushLabels",
  "KeyPointLabels",
  "EllipseLabels",
  "TimeSeriesLabels",
  "VideoRectangle",
];

const DETECTION_TYPES = new Set([
  "rectanglelabels",
  "polygonlabels",
  "brushlabels",
  "keypointlabels",
  "ellipselabels",
  "timeserieslabels",
  "videorectangle",
]);

const CLASSIFICATION_TAGS = ["Choices", "Taxonomy"];

/** @type {Map<number, string[]>} */
const pendingLabelsByTaskId = new Map();

const CARD_GRID_MODE_STORAGE_KEY = "dm:card-grid-mode";

export function isAnnotatorRole(explicitOrStore) {
  return checkAnnotatorRole(explicitOrStore);
}

/** @returns {'browse' | 'annotate'} */
export function getCardGridAnnotateMode() {
  if (typeof window === "undefined") return "browse";
  const stored = sessionStorage.getItem(CARD_GRID_MODE_STORAGE_KEY);
  return stored === "annotate" ? "annotate" : "browse";
}

/** @param {'browse' | 'annotate'} mode */
export function setCardGridAnnotateMode(mode) {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(CARD_GRID_MODE_STORAGE_KEY, mode === "annotate" ? "annotate" : "browse");
  window.dispatchEvent(new CustomEvent("dm:card-grid-mode:changed", { detail: mode }));
}

export function shouldPassGridAnnotateModeToApi(explicitOrStore) {
  return isAnnotatorRole(explicitOrStore) && getCardGridAnnotateMode() === "annotate";
}

/** 标注视图下可展示的子任务状态 */
const ANNOTATABLE_TASK_STATUSES = new Set([
  "标注中",
  "整改中",
  "ANNOTATING",
  "IN_PROGRESS",
  "ANNOTATION_IN_PROGRESS",
  "CORRECTION",
]);

const CORRECTION_TASK_STATUSES = new Set(["整改中", "CORRECTION"]);

/**
 * 当前用户是否在该子任务上已有有效标注（与后端 filter_annotator_grid_annotate_tasks 一致）。
 * @param {object} task
 * @param {number|string} [userId]
 */
export function taskHasMyValidAnnotation(task, userId) {
  const uid = userId ?? window.APP_SETTINGS?.user?.id;
  if (uid == null || !Array.isArray(task?.annotations)) return false;

  return task.annotations.some(
    (ann) =>
      !ann?.was_cancelled &&
      (Number(ann.completed_by) === Number(uid) ||
        Number(ann.completed_by_id) === Number(uid) ||
        Number(ann.completed_by?.id) === Number(uid)),
  );
}

/**
 * 标注员标注视图：仅保留本人待处理任务（浏览视图返回原列表）。
 * 与后端 `filter_annotator_grid_annotate_tasks` 对齐：
 * - 标注中：排除本人已有有效标注；
 * - 整改中：仅保留本人已有有效标注（待整改）。
 * @param {object[]} tasks
 * @param {object} [store]
 */
export function filterTasksForAnnotatorGridView(tasks, store) {
  if (!Array.isArray(tasks)) return [];
  if (!isAnnotatorRole({ store }) || getCardGridAnnotateMode() !== "annotate") {
    return tasks;
  }
  return tasks.filter((row) => {
    const status = row?.task_status;
    if (!ANNOTATABLE_TASK_STATUSES.has(status)) return false;

    const hasMine = taskHasMyValidAnnotation(row);
    if (CORRECTION_TASK_STATUSES.has(status)) {
      return hasMine;
    }
    return !hasMine;
  });
}

/** 标注员在卡片「标注视图」下展示全部标注/全部撤销等批量写操作。 */
export function shouldShowAnnotatorBatchWriteToolbar(explicitOrStore) {
  return isAnnotatorRole(explicitOrStore) && getCardGridAnnotateMode() === "annotate";
}

/** 标注员卡片「浏览视图」下禁止勾选/选择卡片。 */
export function canSelectInCardGrid(explicitOrStore) {
  return !(isAnnotatorRole(explicitOrStore) && getCardGridAnnotateMode() === "browse");
}

/**
 * 非查看/非质检模式下可使用卡片快速标注（不限于标注员角色，管理员标注任务时同样需要）。
 * 标注员须在卡片「标注视图」下才可快速标注与提交。
 */
export function canUseClassificationQuickLabel() {
  if (typeof window === "undefined") return false;
  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get("view") === "1") return false;
  if (urlParams.get("quality_check") === "1") return false;
  const userRole = window.APP_SETTINGS?.user?.role_code || window.APP_SETTINGS?.user?.role;
  if (userRole === "quality_inspector" || userRole === "quality_checker" || userRole === "qc") {
    return false;
  }
  if (isAnnotatorRole() && getCardGridAnnotateMode() !== "annotate") {
    return false;
  }
  return true;
}

function parseFromXml(labelConfig) {
  if (!labelConfig || typeof labelConfig !== "string" || !labelConfig.trim()) {
    return null;
  }

  let doc;
  try {
    doc = new DOMParser().parseFromString(labelConfig, "text/xml");
    if (doc.querySelector("parsererror")) {
      return null;
    }
  } catch {
    return null;
  }

  if (DETECTION_TAGS.some((tag) => doc.querySelector(tag))) {
    return null;
  }

  let controlEl = null;
  let type = null;
  for (const tag of CLASSIFICATION_TAGS) {
    controlEl = doc.querySelector(tag);
    if (controlEl) {
      type = tag === "Taxonomy" ? "taxonomy" : "choices";
      break;
    }
  }

  if (!controlEl || !type) {
    return null;
  }

  const fromName = controlEl.getAttribute("name") || "";
  const toName = controlEl.getAttribute("toName") || controlEl.getAttribute("toname") || "";
  const choiceAttr = (controlEl.getAttribute("choice") || "single").toLowerCase();
  const multiple = choiceAttr === "multiple";

  const labels = [];
  controlEl.querySelectorAll("Choice, Label").forEach((el) => {
    const value = el.getAttribute("value");
    if (value) labels.push(value);
  });

  return { fromName, toName, type, labels, multiple, choiceMode: choiceAttr };
}

function parseFromParsedLabelConfig(parsed) {
  if (!parsed || typeof parsed !== "object") {
    return null;
  }

  for (const info of Object.values(parsed)) {
    const t = String(info?.type ?? "").toLowerCase();
    if (DETECTION_TYPES.has(t)) {
      return null;
    }
  }

  for (const [fromName, info] of Object.entries(parsed)) {
    const t = String(info?.type ?? "").toLowerCase();
    if (t !== "choices" && t !== "taxonomy") continue;

    let labels = [];
    if (Array.isArray(info.labels)) {
      labels = info.labels.filter(Boolean).map(String);
    } else if (info.labels && typeof info.labels === "object") {
      labels = Object.keys(info.labels);
    } else if (info.labels_attrs && typeof info.labels_attrs === "object") {
      labels = Object.values(info.labels_attrs)
        .map((a) => a?.value)
        .filter(Boolean)
        .map(String);
    }

    const toNameRaw = info.to_name;
    const toName = Array.isArray(toNameRaw) ? toNameRaw[0] : toNameRaw;

    return {
      fromName: fromName || "",
      toName: toName ? String(toName) : "",
      type: t === "taxonomy" ? "taxonomy" : "choices",
      labels,
      multiple: false,
      choiceMode: "single",
    };
  }

  return null;
}

/**
 * 将下拉返回值规范为标签字符串数组。
 * @param {*} raw
 * @returns {string[]}
 */
export function normalizeLabelsFromSelectValue(raw) {
  if (raw == null || raw === "") return [];
  const parts = Array.isArray(raw) ? raw : [raw];
  return parts
    .map((v) => {
      if (v == null) return "";
      if (typeof v === "object") return v.value ?? v.label ?? v.name ?? "";
      return String(v);
    })
    .filter(Boolean);
}

function labelsFromTaskConfig(taskConfig) {
  if (!taskConfig || typeof taskConfig !== "object") return [];
  const raw = taskConfig.labels;
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (typeof item === "string") return item;
      if (item && typeof item === "object") return item.value || item.name || "";
      return "";
    })
    .filter(Boolean);
}

/**
 * @param {object} [project]
 * @returns {{ isClassificationOnly: boolean, control: object|null }}
 */
export function parseClassificationLabelConfig(project) {
  const labelConfig =
    (typeof project === "string" ? project : null) ??
    project?.label_config_line ??
    project?.label_config ??
    "";
  const parsedLabelConfig =
    typeof project === "object" && project !== null ? project.parsed_label_config : null;
  const taskConfig =
    typeof project === "object" && project !== null
      ? project.task_config || project.task_config_draft
      : null;

  const xmlControl = parseFromXml(labelConfig);
  const parsedControl = parseFromParsedLabelConfig(parsedLabelConfig);
  let control = xmlControl || parsedControl;

  if (!control) {
    return { isClassificationOnly: false, control: null };
  }

  // 单选/多选以 XML 模板 choice 为准（parsed 无该字段时回退）
  if (xmlControl) {
    control = {
      ...control,
      multiple: xmlControl.multiple,
      choiceMode: xmlControl.choiceMode,
    };
  }

  if (!control.labels?.length) {
    const fromTaskConfig = labelsFromTaskConfig(taskConfig);
    if (fromTaskConfig.length) {
      control = { ...control, labels: fromTaskConfig };
    }
  }

  return {
    isClassificationOnly: true,
    control,
  };
}

/**
 * @param {object} control
 * @param {object[]} [tasks]
 * @returns {{ value: string, label: string }[]}
 */
export function getClassificationChoiceItems(control, tasks) {
  const items = new Set(control?.labels || []);
  (tasks || []).forEach((task) => {
    getClassificationLabelsFromTask(task).forEach((l) => items.add(l));
  });
  return [...items].map((label) => ({ value: label, label }));
}

/**
 * 在 task_config 中追加分类标签（纯函数，不修改 store）。
 * @param {object} [taskConfig]
 * @param {string} label
 * @returns {object}
 */
export function buildTaskConfigWithNewLabel(taskConfig, label) {
  const name = String(label ?? "").trim();
  if (!name) return taskConfig || {};

  const base = taskConfig && typeof taskConfig === "object" ? { ...taskConfig } : {};
  if (labelsFromTaskConfig(base).includes(name)) return base;

  const list = Array.isArray(base.labels) ? [...base.labels] : [];
  list.push({ value: name, background: "" });
  return { ...base, labels: list };
}

/**
 * @param {object[]} result
 * @returns {string[]}
 */
function labelsFromResultItems(result) {
  if (!Array.isArray(result)) return [];
  const labels = [];
  result.forEach((item) => {
    const itemType = String(item?.type ?? "").toLowerCase();
    if (itemType !== "choices" && itemType !== "taxonomy") return;
    const value = item.value || {};
    const choices = value.choices || [];
    if (Array.isArray(choices)) {
      choices.forEach((c) => {
        if (c) labels.push(String(c));
      });
    }
    const taxonomy = value.taxonomy || [];
    if (Array.isArray(taxonomy)) {
      taxonomy.forEach((path) => {
        if (Array.isArray(path) && path.length) {
          labels.push(String(path[path.length - 1]));
        } else if (path) {
          labels.push(String(path));
        }
      });
    }
  });
  return [...new Set(labels.filter(Boolean))];
}

/**
 * @param {object} task
 * @param {number|string} [userId]
 * @returns {string[]}
 */
export function getClassificationLabelsFromTask(task, userId) {
  const uid = userId ?? window.APP_SETTINGS?.user?.id;
  const annotations = task?.annotations;
  if (Array.isArray(annotations) && uid != null) {
    const mine = annotations.find(
      (ann) =>
        !ann?.was_cancelled &&
        (Number(ann.completed_by) === Number(uid) ||
          Number(ann.completed_by_id) === Number(uid) ||
          Number(ann.completed_by?.id) === Number(uid)),
    );
    if (mine?.result?.length) {
      const fromMine = labelsFromResultItems(mine.result);
      if (fromMine.length) return fromMine;
    }
  }

  const preview = getTaskPreviewAnnotation(task);
  if (!preview?.result?.length) return [];

  return labelsFromResultItems(preview.result);
}

/**
 * @param {number|string} taskId
 * @param {string[]} labels
 */
export function setPendingClassificationLabels(taskId, labels) {
  const id = Number(taskId);
  if (!Number.isFinite(id)) return;
  pendingLabelsByTaskId.set(id, Array.isArray(labels) ? [...labels] : []);
}

/**
 * @param {number|string} taskId
 * @returns {string[]|undefined}
 */
export function getPendingClassificationLabels(taskId) {
  const id = Number(taskId);
  return pendingLabelsByTaskId.get(id);
}

/**
 * @param {number|string} taskId
 * @returns {boolean}
 */
export function hasPendingClassificationLabels(taskId) {
  const id = Number(taskId);
  return pendingLabelsByTaskId.has(id);
}

/**
 * @param {number[]} taskIds
 */
export function clearPendingClassificationLabels(taskIds) {
  (taskIds || []).forEach((id) => pendingLabelsByTaskId.delete(Number(id)));
}

/**
 * @param {number|string} taskId
 * @param {object} task
 * @returns {string[]}
 */
export function resolveLabelsForSubmit(taskId, task) {
  const pending = getPendingClassificationLabels(taskId);
  if (pending !== undefined) return pending;
  return getClassificationLabelsFromTask(task);
}
