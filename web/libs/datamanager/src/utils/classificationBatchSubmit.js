import {
  clearPendingClassificationLabels,
  getPendingClassificationLabels,
  getClassificationLabelsFromTask,
  parseClassificationLabelConfig,
} from "./classificationQuickLabel";
import { fetchGridPage } from "./gridPagination";
import { callGridBatchLockApi, isParallelAnnotationProject } from "./gridBatchLock";
import { getSelectedTaskIds } from "./getSelectedTaskIds";
import { isAnnotatorRole } from "./userRole";

/** 提交/刷新进行中：阻止 GridView useEffect / useGridBatchLock 发起竞态 grid-page 请求。 */
let gridListRefreshInFlight = false;

export function isGridListRefreshInFlight() {
  return gridListRefreshInFlight;
}

/**
 * 刷新当前视图任务列表（卡片网格走 fetchGridPage，与 GridView 分页一致）。
 * @param {import("../stores/Tabs/tab").Tab} view
 * @param {string} [interaction]
 */
export async function reloadCurrentViewTaskList(view, interaction = "refresh") {
  const dataStore = view?.dataStore;
  if (!dataStore) return;

  if (view.type === "grid") {
    const page = view.gridPage ?? 1;
    await fetchGridPage(view, dataStore, { page, interaction, reload: true });
    return;
  }

  if (view.saved && view.id != null) {
    await dataStore.reload({ id: view.id, interaction });
    return;
  }
  if (view.virtual && view.query) {
    await dataStore.reload({ query: view.query, interaction });
    return;
  }
  if (view.id != null) {
    await dataStore.reload({ id: view.id, interaction });
    return;
  }
  await dataStore.reload({ interaction });
}

/**
 * 提交/手动刷新后：释放批次锁、拉取项目配置、按当前网格页全量替换列表。
 * @param {import("../stores/AppStore").AppStore} store
 */
export async function refreshAnnotatorGridAfterSubmit(store) {
  const view = store?.currentView;
  const dataStore = view?.dataStore;
  if (!view || !dataStore) return;

  gridListRefreshInFlight = true;
  view.clearSelection?.();
  dataStore.beginListReload?.();

  try {
    if (isAnnotatorRole({ store }) && isParallelAnnotationProject(store?.project)) {
      try {
        await callGridBatchLockApi(store.project.id, "release", []);
      } catch (e) {
        console.warn("grid batch lock release after submit failed", e);
      }
    }

    if (store.fetchProject) {
      await store.fetchProject({ force: true, interaction: "refresh" });
    }

    await reloadCurrentViewTaskList(view, "refresh");
  } finally {
    gridListRefreshInFlight = false;
  }

  window.dispatchEvent(new CustomEvent("dm:card-grid-submit:success"));
}

/**
 * 批量提交已选卡片的分类标注。
 * @param {import("../stores/AppStore").AppStore} store
 * @returns {Promise<boolean>}
 */
export async function batchSubmitSelectedClassification(store) {
  const { isClassificationOnly } = parseClassificationLabelConfig(store?.project);
  if (!isClassificationOnly || !store?.project?.id) {
    alert("当前任务不支持卡片批量提交");
    return false;
  }

  const selectedIds = getSelectedTaskIds(store);
  if (selectedIds.length === 0) {
    alert("请先选择要提交的文件（可在卡片上选择标签，卡片会自动勾选）");
    return false;
  }

  const taskList = store.currentView?.dataStore?.list ?? [];
  const submissions = [];
  const skipped = [];

  selectedIds.forEach((taskId) => {
    const pending = getPendingClassificationLabels(taskId);
    if (pending !== undefined && pending.length > 0) {
      submissions.push({ task_id: taskId, labels: pending });
      return;
    }

    const task = taskList.find((t) => Number(t.id) === taskId);
    const labels = task ? getClassificationLabelsFromTask(task) : [];
    if (!labels.length) {
      skipped.push(taskId);
      return;
    }
    submissions.push({ task_id: taskId, labels });
  });

  if (!submissions.length) {
    alert("所选文件没有可提交的标签，请在卡片下拉框中选择分类或使用带预标注的任务");
    return false;
  }

  const api = store.SDK?.apiGateway || window.APP_SETTINGS?.hostname;
  const response = await fetch(`${api}/api/tasks-center/${store.project.id}/files/batch-annotate/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({
      action: "submit_selected",
      submissions,
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (response.ok) {
    const submittedIds = submissions.map((s) => s.task_id);
    clearPendingClassificationLabels(submittedIds);
    await refreshAnnotatorGridAfterSubmit(store);
    return true;
  }

  alert(data.error || "提交失败");
  return false;
}
