const CREATE_OPTION_VALUE = "__classification_create_label__";

export function isClassificationCreateOption(value) {
  return value === CREATE_OPTION_VALUE;
}

export function buildClassificationCreateOption(labelName) {
  const name = String(labelName ?? "").trim();
  return {
    value: CREATE_OPTION_VALUE,
    label: `添加标签「${name}」`,
    createLabel: name,
    isCreate: true,
  };
}

/**
 * 向任务（项目）级分类标签列表追加标签。
 * @param {number|string} projectId
 * @param {string} label
 */
export async function addClassificationLabelToProject(projectId, label) {
  const api = window.APP_SETTINGS?.hostname || "";
  const response = await fetch(`${api}/api/tasks-center/${projectId}/classification-labels/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ label }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || data.detail || "添加标签失败");
  }
  return data;
}
