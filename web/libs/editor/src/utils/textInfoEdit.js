/** Helpers for text_info markdown/plain/code edit mode. */
import { walk } from "mobx-state-tree";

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

export function getTextInfoEditableContent(dataObj) {
  if (!dataObj || typeof dataObj !== "object") return "";
  return dataObj.markdown_text || dataObj.code_text || dataObj.text || dataObj.data_file_content || "";
}

export function isTextInfoEditableTask(store) {
  const dataObj = store?.task?.dataObj;
  if (!dataObj) return false;

  const renderType = getTextInfoRenderType(dataObj);
  if (renderType === "pdf") return false;

  const content = getTextInfoEditableContent(dataObj);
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
  window.dispatchEvent(new CustomEvent("text-info-content-saved", { detail: { projectId, taskId } }));
  return payload;
}
