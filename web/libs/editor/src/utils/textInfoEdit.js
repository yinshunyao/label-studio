/** Helpers for text_info markdown/plain/code edit mode. */
import { walk } from "mobx-state-tree";
import Tree from "../core/Tree";

export function cleanTagName(name) {
  if (name == null) return "";
  return Tree.cleanUpId(String(name));
}

export function buildTextContentDataPatch(dataObj, content) {
  const next = dataObj ? { ...dataObj } : {};
  const renderType = getTextInfoRenderType(next);

  next.text = content;
  next.data_file_content = content;
  if (renderType === "markdown") next.markdown_text = content;
  if (renderType === "code") next.code_text = content;

  return next;
}

export function getTextInfoRenderType(dataObj) {
  return String(dataObj?.text_render_type || "")
    .trim()
    .toLowerCase();
}

export function labelConfigEnablesMarkdownEditor(configXml) {
  const xml = String(configXml || "");
  if (!xml) return false;
  return /<Text\b[^>]*\bmarkdownEditor\s*=\s*["']?true["']?/i.test(xml);
}

/** Parse `<Text ... markdownEditor="true" name="...">` from label config. */
export function resolveMarkdownTextTagName(configXml) {
  const xml = String(configXml || "");
  const match = xml.match(/<Text\b[^>]*\bmarkdownEditor\s*=\s*["']?true["']?[^>]*\bname\s*=\s*["']([^"']+)["']/i);
  if (match?.[1]) return match[1];
  const alt = xml.match(/<Text\b[^>]*\bname\s*=\s*["']([^"']+)["'][^>]*\bmarkdownEditor\s*=\s*["']?true["']?/i);
  return alt?.[1] || "markdown_source";
}

export function resolveMarkdownBodyControlName(configXml, textTagName = null) {
  const xml = String(configXml || "");
  const toName = textTagName || resolveMarkdownTextTagName(xml);
  const re = new RegExp(
    `<TextArea\\b[^>]*\\btoName\\s*=\\s*["']${toName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["'][^>]*\\bname\\s*=\\s*["']([^"']+)["']`,
    "i",
  );
  const match = xml.match(re);
  if (match?.[1]) return match[1];
  const alt = new RegExp(
    `<TextArea\\b[^>]*\\bname\\s*=\\s*["']([^"']+)["'][^>]*\\btoName\\s*=\\s*["']${toName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["']`,
    "i",
  );
  const altMatch = xml.match(alt);
  return altMatch?.[1] || "markdown_body";
}

export function labelConfigHasMarkdownBodyControl(configXml, textTagName = null) {
  const fromName = resolveMarkdownBodyControlName(configXml, textTagName);
  const xml = String(configXml || "");
  return new RegExp(`<TextArea\\b[^>]*\\bname\\s*=\\s*["']${fromName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["']`, "i").test(
    xml,
  );
}

export function taskDataHasPdfReference(dataObj) {
  if (!dataObj || typeof dataObj !== "object") return false;
  return Boolean(dataObj.pdf || dataObj.pdf_data_file);
}

export function taskDataHasMarkdownContent(dataObj) {
  if (!dataObj || typeof dataObj !== "object") return false;
  const renderType = getTextInfoRenderType(dataObj);
  if (renderType === "markdown") return true;
  for (const key of ["markdown_text", "text", "data_file_content"]) {
    const value = dataObj[key];
    if (typeof value === "string" && value.trim()) return true;
  }
  return false;
}

/** PDF + Markdown dual-pane with template-declared markdown editor. */
export function isPdfMarkdownEditorTask(store) {
  const dataObj = store?.task?.dataObj;
  if (!taskDataHasPdfReference(dataObj)) return false;
  if (!taskDataHasMarkdownContent(dataObj)) return false;
  return labelConfigEnablesMarkdownEditor(store?.config);
}

export function readMarkdownTextFromResultValue(value) {
  if (!value || typeof value !== "object") return "";
  const textValue = value.text ?? value;
  if (Array.isArray(textValue) && textValue.length > 0) {
    const joined = textValue.filter(Boolean).join("\n").trim();
    if (joined) return joined;
  }
  if (typeof textValue === "string" && textValue.trim()) {
    return textValue.trim();
  }
  return "";
}

export function extractMarkdownFromResultList(resultList, configXml = "") {
  if (!Array.isArray(resultList)) return "";

  const config = String(configXml || "");
  const preferPdfMd = labelConfigEnablesMarkdownEditor(config);

  for (const item of resultList) {
    if (!item || typeof item !== "object") continue;
    const type = String(item.type || "").toLowerCase();
    if (type !== "textarea" && type !== "text") continue;

    if (preferPdfMd) {
      if (isMarkdownBodyResultItem(item, config)) {
        const text = readMarkdownTextFromResultValue(item.value);
        if (text) return text;
      }
      continue;
    }

    const text = readMarkdownTextFromResultValue(item.value);
    if (text) return text;
  }

  if (preferPdfMd) {
    const textTagName = resolveMarkdownTextTagName(config);
    for (const item of resultList) {
      if (!item || typeof item !== "object") continue;
      const type = String(item.type || "").toLowerCase();
      if (type !== "textarea" && type !== "text") continue;
      if (cleanTagName(item.to_name) === textTagName) {
        const text = readMarkdownTextFromResultValue(item.value);
        if (text) return text;
      }
    }
  }

  return "";
}

export function resolveRawTaskAnnotations(store = null) {
  const candidates = [];

  try {
    const cached = store?._rawTaskAnnotations;
    if (Array.isArray(cached) && cached.length > 0) {
      candidates.push(cached);
    }
  } catch (_) {
    // ignore
  }

  try {
    const dmTask = window.Htx?.SDK?.datamanager?.store?.taskStore?.selected;
    if (Array.isArray(dmTask?.annotations) && dmTask.annotations.length > 0) {
      candidates.push(dmTask.annotations);
    }
  } catch (_) {
    // ignore
  }

  try {
    const sdkTask = window.Htx?.SDK?.task;
    if (Array.isArray(sdkTask?.annotations) && sdkTask.annotations.length > 0) {
      candidates.push(sdkTask.annotations);
    }
  } catch (_) {
    // ignore
  }

  return candidates[0] ?? [];
}

export function cacheRawTaskAnnotations(store, annotations = []) {
  if (!store || !Array.isArray(annotations)) return;

  store._rawTaskAnnotations = annotations.map((ann) => ({
    id: ann?.pk ?? ann?.id,
    pk: ann?.pk ?? ann?.id,
    result: ann?.result,
    draft: ann?.draft,
  }));
}

export function extractMarkdownFromRawAnnotationEntity(rawEntity, configXml = "") {
  if (!rawEntity || typeof rawEntity !== "object") return "";
  return extractMarkdownFromResultList(rawEntity.result, configXml);
}

export function extractMarkdownFromRawSelectedAnnotation(store) {
  if (!store) return "";

  const selected = store.annotationStore?.selected;
  if (!selected) return "";

  const configXml = store.config || "";
  const pk = selected.pk != null ? String(selected.pk) : null;
  const annotations = resolveRawTaskAnnotations(store);

  for (const ann of annotations) {
    const annPk = ann.id != null ? String(ann.id) : ann.pk != null ? String(ann.pk) : null;
    if (pk && annPk && annPk === pk) {
      const text = extractMarkdownFromRawAnnotationEntity(ann, configXml);
      if (text) return text;
    }
  }

  return "";
}

export function getPreAnnotationSourceContent(dataObj) {
  if (!dataObj || typeof dataObj !== "object") return "";
  const fromData =
    dataObj.markdown_text || dataObj.code_text || dataObj.text || dataObj.data_file_content || "";
  return typeof fromData === "string" ? fromData : "";
}

export function extractMarkdownFromEntity(entity, configXml = "") {
  if (!entity) return "";

  if (Array.isArray(entity?.results)) {
    for (const result of entity.results) {
      const type = String(result?.type || result?.resultType || "").toLowerCase();
      if (type !== "textarea" && type !== "text") continue;
      const value = result?.value ?? result?.mainValue?.toJSON?.() ?? result?.mainValue;
      const text = readMarkdownTextFromResultValue(value);
      if (text) return text;
    }
  }

  try {
    const serialized = entity?.serializeAnnotation?.({ fast: true });
    const list = Array.isArray(serialized) ? serialized : serialized?.result ?? [];
    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      const type = String(item.type || "").toLowerCase();
      if (type !== "textarea" && type !== "text") continue;
      const text = readMarkdownTextFromResultValue(item.value);
      if (text) return text;
    }
  } catch (_) {
    // ignore serialization errors during preload
  }

  if (Array.isArray(entity?.versions?.draft)) {
    const fromDraft = extractMarkdownFromResultList(entity.versions.draft, configXml);
    if (fromDraft) return fromDraft;
  }
  if (Array.isArray(entity?.versions?.result)) {
    const fromResult = extractMarkdownFromResultList(entity.versions.result, configXml);
    if (fromResult) return fromResult;
  }

  return "";
}

export function extractMarkdownFromAnnotationResults(store, { entity = null, includePredictions = true } = {}) {
  const configXml = store?.config || "";
  const target = entity ?? store?.annotationStore?.selected;

  if (target) {
    // API payload on annotation record is authoritative after page refresh
    if (Array.isArray(target.versions?.draft)) {
      const fromDraft = extractMarkdownFromResultList(target.versions.draft, configXml);
      if (fromDraft) return fromDraft;
    }
    if (Array.isArray(target.versions?.result)) {
      const fromSaved = extractMarkdownFromResultList(target.versions.result, configXml);
      if (fromSaved) return fromSaved;
    }

    const fromEntity = extractMarkdownFromEntity(target, configXml);
    if (fromEntity) return fromEntity;
  }

  if (!entity) {
    const fromRaw = extractMarkdownFromRawSelectedAnnotation(store);
    if (fromRaw) return fromRaw;
  }

  if (entity) return "";

  const entities = includePredictions
    ? [...(store?.annotationStore?.annotations ?? []), ...(store?.annotationStore?.predictions ?? [])]
    : [...(store?.annotationStore?.annotations ?? [])];

  for (const item of entities) {
    if (item === target) continue;
    const text = extractMarkdownFromEntity(item, configXml);
    if (text) return text;
  }

  return "";
}

export function getTextInfoEditableContent(dataObj, store = null) {
  if (store) {
    const fromResults = extractMarkdownFromAnnotationResults(store);
    if (fromResults) return fromResults;

    // PDF-MD: submitted annotation exists — do not fall back to shared pre-annotation source
    if (isPdfMarkdownEditorTask(store)) {
      const selected = store.annotationStore?.selected;
      if (selected?.pk) {
        return "";
      }
    }
  }

  return getPreAnnotationSourceContent(dataObj);
}

export function isTextInfoEditableTask(store) {
  const dataObj = store?.task?.dataObj;
  if (!dataObj) return false;

  const renderType = getTextInfoRenderType(dataObj);
  if (renderType === "pdf") return false;

  const content = getTextInfoEditableContent(dataObj, store);
  if (typeof content === "string" && content.length > 0) return true;

  return ["markdown", "plain_text", "code", "text"].includes(renderType);
}

export function canAnnotatorEditTextInfo(store) {
  if (!isTextInfoEditableTask(store)) return false;

  const entity = store?.annotationStore?.selected;
  if (entity?.isReadOnly?.()) return false;

  if (!store?.hasInterface?.("controls")) return false;

  const status = String(store.task?.task_status || "").trim();
  if (status && !["标注中", "整改中"].includes(status)) return false;

  return true;
}

export function shouldAutoOpenMarkdownEditor(store) {
  return canAnnotatorEditTextInfo(store) && isPdfMarkdownEditorTask(store);
}

/** In-memory preview for Text tag; does not persist to task.data API. */
export function applyAnnotationMarkdownPreview(store, content) {
  applyTextContentToStore(store, content);
}

export function applyTextContentToStore(store, content) {
  if (!store?.task) return;

  if (typeof store.applyTaskTextContentPreview === "function") {
    store.applyTaskTextContentPreview(content);
    return;
  }

  if (typeof store.task.updateTextContentData === "function") {
    store.task.updateTextContentData(content);
  } else {
    console.warn("applyTextContentToStore: no MST action available to update task data");
    return;
  }

  const root = store.annotationStore?.selected?.root;
  if (!root) return;

  walk(root, (node) => {
    if (typeof node.updateValue === "function") {
      try {
        node.updateValue(store);
      } catch (e) {
        console.warn("updateValue failed", e);
      }
    }
  });
}

export function syncMarkdownToTextAreaControls(store, content) {
  const root = store?.annotationStore?.selected?.root;
  if (!root || typeof content !== "string") return;

  walk(root, (node) => {
    if (node.type !== "textarea" || node.perregion || node.peritem) return;
    if (typeof node.setValue !== "function") return;

    node.setValue(content);
    if (node.regions?.length > 0) {
      const region = node.regions[0];
      if (region && typeof region.setValue === "function") {
        region.setValue(content);
      }
      if (typeof node.onChange === "function") node.onChange();
      return;
    }
    if (typeof node.addText === "function") {
      node.addText(content);
    }
  });
}

export function syncMarkdownToAnnotationResult(store, content) {
  stageMarkdownResultForSubmit(store, content);
}

export function buildMarkdownResultItem(configXml, content) {
  if (typeof content !== "string") return null;

  const textTagName = resolveMarkdownTextTagName(configXml);
  const fromName = resolveMarkdownBodyControlName(configXml, textTagName);

  return {
    from_name: fromName,
    to_name: textTagName,
    type: "textarea",
    value: { text: [content] },
  };
}

export function isMarkdownBodyResultItem(result, configXml = null) {
  if (!result || typeof result !== "object") return false;

  const textTagName = resolveMarkdownTextTagName(configXml || "");
  const bodyControlName = resolveMarkdownBodyControlName(configXml || "", textTagName);
  const type = String(result.type || "").toLowerCase();
  if (type !== "textarea" && type !== "text") return false;

  const fromName = cleanTagName(result.from_name);
  const toName = cleanTagName(result.to_name);

  if (toName !== textTagName) return false;
  return fromName === bodyControlName || fromName === textTagName || type === "text";
}

/**
 * Legacy PDF-MD saves used invalid result type "text" on the Text object tag.
 * Remap to textarea + markdown_body before MST deserialization.
 */
export function normalizeLegacyMarkdownResultItem(obj, tagNames, toNames, configXml = "") {
  if (!obj || typeof obj !== "object") return obj;

  const textTagName = resolveMarkdownTextTagName(configXml);
  const bodyControlName = resolveMarkdownBodyControlName(configXml, textTagName);
  const type = String(obj.type || "").toLowerCase();
  const toName = cleanTagName(obj.to_name);
  const fromName = cleanTagName(obj.from_name);

  if (type !== "text" && type !== "textarea") return obj;
  if (toName !== textTagName && !tagNames?.has?.(obj.to_name)) return obj;

  const toTag = tagNames?.get?.(obj.to_name) ?? tagNames?.get?.(toName);
  const isTextObjectTarget = toTag && (toTag.type === "text" || toTag.type === "richtext");
  const isLegacyMarkdownBody =
    type === "text" || fromName === toName || fromName === textTagName || fromName === bodyControlName;

  if (!isTextObjectTarget || !isLegacyMarkdownBody) return obj;

  const next = { ...obj, type: "textarea", to_name: toTag?.name ?? textTagName };
  const textVal = next.value?.text;

  if (typeof textVal === "string") {
    next.value = { ...(next.value || {}), text: [textVal] };
  } else if (textVal != null && !Array.isArray(textVal)) {
    next.value = { ...(next.value || {}), text: [String(textVal)] };
  }

  const states = toNames?.get?.(next.to_name);
  const textareaControl = states?.find?.((s) => s.type === "textarea");
  if (textareaControl) {
    next.from_name = textareaControl.name;
  } else if (tagNames?.has?.(bodyControlName)) {
    next.from_name = bodyControlName;
  } else {
    // Config missing hidden TextArea: drop invalid payload instead of crashing MST
    return null;
  }

  return next;
}

export function mergeMarkdownResultItems(results, item, configXml = null) {
  if (!item) return Array.isArray(results) ? results : [];

  const list = Array.isArray(results) ? [...results] : [];
  const next = list.filter((r) => !isMarkdownBodyResultItem(r, configXml));
  next.push(item);
  return next;
}

export function getActiveTextInfoEditContent(store) {
  if (typeof store?._textInfoEditContent === "string") {
    return store._textInfoEditContent;
  }
  return getTextInfoEditableContent(store?.task?.dataObj, store);
}

export function hasStagedMarkdownAnnotationPayload(store) {
  if (store?._pendingMarkdownResult) return true;
  const content = getActiveTextInfoEditContent(store);
  return isPdfMarkdownEditorTask(store) && typeof content === "string" && content.trim().length > 0;
}

export function stageMarkdownResultForSubmit(store, content) {
  if (!store || typeof content !== "string") return;

  const item = buildMarkdownResultItem(store.config, content);
  if (!item) return;

  store._pendingMarkdownResult = item;

  const annotation = store.annotationStore?.selected;
  if (annotation && typeof annotation.setLocalUpdate === "function") {
    annotation.setLocalUpdate(true);
  }
}

/** Merge staged markdown result into serialized annotation payload (called from LSF SDK prepareData). */
export function applyPendingMarkdownResult(store, results) {
  return mergeActiveMarkdownIntoSerializedResults(store, results);
}

/** Merge editor markdown into serialized annotation payload before submit/update/draft save. */
export function mergeActiveMarkdownIntoSerializedResults(store, serializedResult) {
  if (!store) return Array.isArray(serializedResult) ? serializedResult : [];

  let markdownItem = store._pendingMarkdownResult;
  if (!markdownItem && isPdfMarkdownEditorTask(store)) {
    const content = getActiveTextInfoEditContent(store);
    if (typeof content === "string" && content.trim()) {
      markdownItem = buildMarkdownResultItem(store.config, content);
    }
  }

  if (!markdownItem) return Array.isArray(serializedResult) ? serializedResult : [];

  if (store._pendingMarkdownResult) delete store._pendingMarkdownResult;

  const pendingToName = markdownItem.to_name;
  const list = (Array.isArray(serializedResult) ? serializedResult : []).filter((r) => {
    if (!r || typeof r !== "object") return true;
    const type = String(r.type || "").toLowerCase();
    if (type !== "textarea" && type !== "text") return true;
    const toName = String(r.to_name || "").replace(/@[^@]+$/, "");
    return toName !== pendingToName && r.to_name !== pendingToName;
  });
  list.push(markdownItem);
  return list;
}

export function refreshTextInfoContentForSelectedAnnotation(store) {
  if (!store?.task) return "";
  const next = getTextInfoEditableContent(store.task.dataObj, store);
  if (next) {
    applyAnnotationMarkdownPreview(store, next);
  }
  return next;
}

export function syncMarkdownEditorBeforeSubmit(store, content) {
  if (!store || typeof content !== "string") return;
  applyAnnotationMarkdownPreview(store, content);
  syncMarkdownToTextAreaControls(store, content);
  syncMarkdownToAnnotationResult(store, content);
}

export function syncMarkdownEditorOnSave(store, content) {
  if (!store || typeof content !== "string") return;
  syncMarkdownToTextAreaControls(store, content);
  stageMarkdownResultForSubmit(store, content);
}

/** PDF-MD: save annotator draft to annotation.result via LSF draft API, not task.data. */
export async function savePdfMdAnnotationDraft(store, content) {
  if (!store || typeof content !== "string") {
    throw new Error("缺少标注上下文");
  }

  syncMarkdownEditorOnSave(store, content);
  applyAnnotationMarkdownPreview(store, content);

  const annotation = store.annotationStore?.selected;
  if (!annotation) {
    throw new Error("未选中标注");
  }

  if (typeof annotation.setLocalUpdate === "function") {
    annotation.setLocalUpdate(true);
  }

  if (typeof store.submitDraft !== "function") {
    throw new Error("当前环境不支持标注草稿保存");
  }

  await store.submitDraft(annotation, { useToast: true });

  window.dispatchEvent(
    new CustomEvent("pdf-md-annotation-draft-saved", {
      detail: { content, annotationId: annotation.pk },
    }),
  );
}

/** Resolve project/task IDs when LSF store.project is unset (e.g. DataManager embed). */
export function resolveEditorProjectTaskIds(store) {
  let taskId = null;
  let projectId = null;

  if (typeof window !== "undefined") {
    const urlParams = new URLSearchParams(window.location.search);
    const taskParam = urlParams.get("task");
    if (taskParam) {
      const parsed = Number.parseInt(taskParam, 10);
      if (Number.isFinite(parsed)) taskId = parsed;
    }

    const pathMatch = window.location.pathname.match(/\/projects\/(\d+)/);
    if (pathMatch?.[1]) {
      const parsed = Number.parseInt(pathMatch[1], 10);
      if (Number.isFinite(parsed)) projectId = parsed;
    }
  }

  if (!taskId) {
    taskId = store?.task?.id ?? store?.task?.pk ?? null;
  }
  if (!projectId) {
    projectId = store?.project?.id ?? store?.project?.pk ?? null;
  }

  if ((!taskId || !projectId) && typeof window !== "undefined") {
    try {
      const dmStore = window.Htx?.SDK?.datamanager?.store;
      if (!projectId) {
        projectId = dmStore?.project?.id ?? dmStore?.project?.pk ?? null;
      }
      if (!taskId) {
        taskId = dmStore?.taskStore?.selected?.id ?? dmStore?.taskStore?.selected?.pk ?? null;
      }
    } catch (_) {
      // ignore
    }
  }

  return { projectId, taskId };
}

export async function saveTextInfoContent(store, content) {
  if (isPdfMarkdownEditorTask(store)) {
    return savePdfMdAnnotationDraft(store, content);
  }

  const { projectId, taskId } = resolveEditorProjectTaskIds(store);
  if (!projectId || !taskId) {
    throw new Error("缺少项目或任务 ID");
  }

  const api = window.APP_SETTINGS?.hostname || "";
  const response = await fetch(`${api}/api/tasks-center/${projectId}/files/${taskId}/text-content/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ content }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload?.error || `保存失败 (${response.status})`);
  }

  applyTextContentToStore(store, content);
  syncMarkdownToTextAreaControls(store, content);
  syncMarkdownEditorOnSave(store, content);
  window.dispatchEvent(new CustomEvent("text-info-content-saved", { detail: { projectId, taskId } }));
  return payload;
}
