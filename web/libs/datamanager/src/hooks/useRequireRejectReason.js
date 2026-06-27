import { useEffect, useState } from "react";

function readRequireRejectReasonFromProject(project) {
  const taskConfig = project?.task_config;
  if (taskConfig && taskConfig.require_reject_reason !== undefined) {
    return Boolean(taskConfig.require_reject_reason);
  }
  return undefined;
}

/**
 * 读取任务质量配置：驳回时是否必须填写整改原因（默认 true，与后端一致）。
 */
export function useRequireRejectReason(projectId, project) {
  const fromProject = readRequireRejectReasonFromProject(project);
  const [requireRejectReason, setRequireRejectReason] = useState(
    fromProject !== undefined ? fromProject : true,
  );

  useEffect(() => {
    const cached = readRequireRejectReasonFromProject(project);
    if (cached !== undefined) {
      setRequireRejectReason(cached);
    }
  }, [project?.task_config?.require_reject_reason]);

  useEffect(() => {
    if (!projectId) return;

    const cached = readRequireRejectReasonFromProject(project);
    if (cached !== undefined) return;

    const api = window.APP_SETTINGS?.hostname || "";
    fetch(`${api}/api/tasks-center/config/${projectId}/retrieve/`, {
      method: "GET",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.task_config?.require_reject_reason !== undefined) {
          setRequireRejectReason(Boolean(data.task_config.require_reject_reason));
        } else if (data?.require_reject_reason !== undefined) {
          setRequireRejectReason(Boolean(data.require_reject_reason));
        }
      })
      .catch(() => {});
  }, [projectId, project?.task_config?.require_reject_reason]);

  return requireRejectReason;
}
