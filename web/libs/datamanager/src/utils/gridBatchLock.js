/** 并行标注模式下卡片标注视图批次锁定 */

const DEFAULT_HEARTBEAT_MS = 60_000;

export function isParallelAnnotationProject(project) {
  const taskConfig = project?.task_config || project?.task_config_draft || {};
  const count = taskConfig.annotator_count_per_task ?? project?.maximum_annotations ?? 1;
  return Number.parseInt(count, 10) > 1;
}

function apiBase() {
  return window.APP_SETTINGS?.hostname || "";
}

/**
 * @param {number|string} projectId
 * @param {'acquire'|'release'|'heartbeat'} action
 * @param {(string|number)[]} taskIds
 * @param {{ replace?: boolean }} [options]
 */
export async function callGridBatchLockApi(projectId, action, taskIds, options = {}) {
  const body = { action, task_ids: taskIds.map((id) => Number(id)) };
  if (action === "acquire" && options.replace !== undefined) {
    body.replace = options.replace;
  }

  const response = await fetch(`${apiBase()}/api/tasks-center/${projectId}/grid-batch-lock/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(body),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "批次锁定请求失败");
  }
  return data;
}

export function formatGridLockBadge(gridLock) {
  if (!gridLock?.locked) return null;
  if (gridLock.is_mine) return "已锁定(我)";
  const name = gridLock.locked_by_name || gridLock.locked_by_email || "其他标注员";
  return `已锁定(${name})`;
}

export { DEFAULT_HEARTBEAT_MS };
