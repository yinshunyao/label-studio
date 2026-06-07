import { useCallback, useEffect, useRef } from "react";
import { getCardGridAnnotateMode } from "../utils/classificationQuickLabel";
import {
  callGridBatchLockApi,
  DEFAULT_HEARTBEAT_MS,
  isParallelAnnotationProject,
} from "../utils/gridBatchLock";
import { isGridListRefreshInFlight } from "../utils/classificationBatchSubmit";
import { isAnnotatorRole } from "../utils/userRole";

/**
 * 并行标注 + 标注视图：锁定当前页批次；翻页/退出/提交时释放或续期。
 * @param {object} params
 * @param {import("../stores/AppStore").AppStore} params.store
 * @param {(string|number)[]} params.pageIds
 * @param {string} params.annotateMode
 */
export function useGridBatchLock({ store, pageIds, annotateMode }) {
  const project = store?.project;
  const projectId = project?.id;
  const enabled =
    isAnnotatorRole({ store }) &&
    annotateMode === "annotate" &&
    isParallelAnnotationProject(project);
  const pageIdsKey = pageIds.join(",");
  const timerRef = useRef(null);

  const releaseAll = useCallback(async () => {
    if (!projectId || !isAnnotatorRole({ store })) return;
    try {
      await callGridBatchLockApi(projectId, "release", []);
    } catch (e) {
      console.warn("grid batch lock release failed", e);
    }
  }, [projectId, store]);

  const syncBatch = useCallback(async () => {
    if (!enabled || !projectId || pageIds.length === 0) return;
    try {
      const result = await callGridBatchLockApi(projectId, "acquire", pageIds, { replace: true });
      if (result.skipped?.length) {
        store?.currentView?.dataStore?.reload?.({ interaction: "refresh" });
      }
    } catch (e) {
      console.warn("grid batch lock acquire failed", e);
    }
  }, [enabled, projectId, pageIds, store]);

  const dataLoading = store?.currentView?.dataStore?.loading;

  useEffect(() => {
    if (!enabled) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    if (dataLoading || isGridListRefreshInFlight()) return;

    syncBatch();

    timerRef.current = setInterval(() => {
      if (pageIds.length === 0) return;
      callGridBatchLockApi(projectId, "heartbeat", pageIds).catch((e) => {
        console.warn("grid batch lock heartbeat failed", e);
      });
    }, DEFAULT_HEARTBEAT_MS);

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [enabled, projectId, pageIdsKey, syncBatch, dataLoading]);

  useEffect(() => {
    if (annotateMode === "browse" && isAnnotatorRole({ store }) && isParallelAnnotationProject(project)) {
      releaseAll();
    }
  }, [annotateMode, releaseAll, store, project]);

  useEffect(() => {
    const onModeChanged = (e) => {
      if (e.detail === "browse") releaseAll();
    };
    window.addEventListener("dm:card-grid-mode:changed", onModeChanged);
    return () => window.removeEventListener("dm:card-grid-mode:changed", onModeChanged);
  }, [releaseAll]);

  useEffect(() => {
    if (!enabled || !projectId) return;

    const onPageHide = () => {
      const url = `${window.APP_SETTINGS?.hostname || ""}/api/tasks-center/${projectId}/grid-batch-lock/`;
      fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: "release", task_ids: [] }),
        keepalive: true,
      }).catch(() => {});
    };

    window.addEventListener("pagehide", onPageHide);
    return () => window.removeEventListener("pagehide", onPageHide);
  }, [enabled, projectId]);

  return { releaseAll, syncBatch };
}
