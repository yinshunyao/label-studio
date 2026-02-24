import { flow, getRoot, getSnapshot, types } from "mobx-state-tree";
import { DataStore, DataStoreItem } from "../../mixins/DataStore";
import { getAnnotationSnapshot } from "../../sdk/lsf-utils";
import { isDefined } from "../../utils/utils";
import { Assignee } from "../Assignee";
import { DynamicModel, registerModel } from "../DynamicModel";
import { CustomJSON } from "../types";
import { FF_DEV_2536, FF_DISABLE_GLOBAL_USER_FETCHING, FF_LOPS_E_3, isFF } from "../../utils/feature-flags";

const SIMILARITY_UPPER_LIMIT_PRECISION = 1000;
const fileAttributes = types.model({
  certainty: types.optional(types.maybeNull(types.number), 0),
  distance: types.optional(types.maybeNull(types.number), 0),
  id: types.optional(types.maybeNull(types.string), ""),
});

const exportedModel = types.model({
  project_id: types.optional(types.maybeNull(types.number), null),
  created_at: types.optional(types.maybeNull(types.string), ""),
});

export const create = (columns) => {
  const TaskModelBase = DynamicModel("TaskModelBase", columns, {
    ...(isFF(FF_DEV_2536) ? { comment_authors: types.optional(types.array(Assignee), []) } : {}),
    annotators: types.optional(types.array(Assignee), []),
    reviewers: types.optional(types.array(Assignee), []),
    quality_inspector: types.optional(types.array(Assignee), []),
    annotations: types.optional(types.array(CustomJSON), []),
    predictions: types.optional(types.array(CustomJSON), []),
    drafts: types.frozen(),
    source: types.maybeNull(types.string),
    was_cancelled: false,
    assigned_task: false,
    queue: types.optional(types.maybeNull(types.string), null),
    // annotation to select on rejected queue
    default_selected_annotation: types.maybeNull(types.number),
    allow_postpone: types.maybeNull(types.boolean),
    allow_skip: types.optional(types.maybeNull(types.boolean), true),
    unique_lock_id: types.maybeNull(types.string),
    updated_by: types.optional(types.array(Assignee), []),
    // 质检模式：next_task 返回的进度，供 LSF 显示「已质检+1 / 总任务数」（保留在 task 上作 fallback）
    quality_progress: types.optional(types.maybeNull(types.number), null),
    total_tasks: types.optional(types.maybeNull(types.number), null),
    manual_check_percentage: types.optional(types.maybeNull(types.number), null),
    ...(isFF(FF_DISABLE_GLOBAL_USER_FETCHING)
      ? {
          annotators_count: types.optional(types.maybeNull(types.number), 0),
          reviewers_count: types.optional(types.maybeNull(types.number), 0),
          comment_authors_count: types.optional(types.maybeNull(types.number), 0),
        }
      : {}),
    ...(isFF(FF_LOPS_E_3)
      ? {
          _additional: types.optional(fileAttributes, {}),
          candidate_task_id: types.optional(types.string, ""),
          project: types.union(types.number, types.optional(types.array(exportedModel), [])), //number for Projects, array of exportedModel for Datasets
        }
      : {}),
  })
    .views((self) => ({
      get lastAnnotation() {
        return self.annotations[this.annotations.length - 1];
      },
    }))
    .actions((self) => ({
      mergeAnnotations(annotations) {
        // skip drafts, they'll be added later
        self.annotations = annotations
          .filter((a) => a.pk)
          .map((c) => {
            const existingAnnotation = self.annotations.find((ec) => ec.id === Number(c.pk));

            if (existingAnnotation) {
              return existingAnnotation;
            }
            return {
              id: c.id,
              pk: c.pk,
              draftId: c.draftId,
              result: c.serializeAnnotation(),
              leadTime: c.leadTime,
              userGenerate: !!c.userGenerate,
              sentUserGenerate: !!c.sentUserGenerate,
            };
          });
      },

      updateAnnotation(annotation) {
        const existingAnnotation = self.annotations.find((c) => {
          return c.id === Number(annotation.pk) || c.pk === annotation.pk;
        });

        if (existingAnnotation) {
          Object.assign(existingAnnotation, getAnnotationSnapshot(annotation));
        } else {
          self.annotations.push(getAnnotationSnapshot(annotation));
        }
      },

      deleteAnnotation(annotation) {
        const index = self.annotations.findIndex((c) => {
          return c.id === Number(annotation.pk) || c.pk === annotation.pk;
        });

        if (index >= 0) self.annotations.splice(index, 1);
      },

      deleteDraft(id) {
        if (!self.drafts) return;
        const index = self.drafts.findIndex((d) => d.id === id);

        if (index >= 0) self.drafts.splice(index, 1);
      },

      loadAnnotations: flow(function* () {
        const annotations = yield Promise.all([getRoot(self).apiCall("annotations", { taskID: self.id })]);

        self.annotations = annotations[0];
      }),
    }));

  const TaskModel = types.compose("TaskModel", TaskModelBase, DataStoreItem);
  const AssociatedType = types.model("AssociatedModelBase", {
    id: types.identifierNumber,
    title: types.string,
    workspace: types.optional(types.array(types.string), []),
  });

  registerModel("TaskModel", TaskModel);

  return DataStore("TasksStore", {
    apiMethod: "tasks",
    listItemType: TaskModel,
    associatedItemType: AssociatedType,
    properties: {
      totalAnnotations: 0,
      totalPredictions: 0,
    },
  })
    .actions((self) => ({
      loadTaskHistory: flow(function* (props) {
        let taskHistory = yield self.root.apiCall("taskHistory", props);

        taskHistory = taskHistory.map((task) => {
          return {
            taskId: task.taskId,
            annotationId: task.annotationId?.toString(),
          };
        });

        return taskHistory;
      }),
      loadTask: flow(function* (taskID, { select = true } = {}) {
        if (!isDefined(taskID)) {
          console.warn("Task ID must be provided");
          return;
        }

        self.setLoading(taskID);

        // Pass label stream mode context to the backend API call
        const isLabelStream = getRoot(self).SDK?.mode === "labelstream";
        const taskParams = { taskID };
        if (isLabelStream) {
          taskParams.interaction = "labelstream";
        }

        const taskData = yield self.root.apiCall("task", taskParams);

        if (taskData.status === 404) {
          self.finishLoading(taskID);
          getRoot(self).SDK.invoke("crash", {
            error: `Task ID: ${taskID} does not exist or is no longer available`,
            redirect: true,
          });
          return null;
        }
        const task = self.applyTaskSnapshot(taskData, taskID);

        if (select !== false) self.setSelected(task);

        self.finishLoading(taskID);

        return task;
      }),

      loadNextTask: flow(function* ({ select = true } = {}) {
        const raw = yield self.root.invokeAction("next_task", {
          reload: false,
        });
        // 明确使用后端 /api/dm/actions?id=next_task 返回的 quality_progress、total_tasks、annotation_progress（顶层或 raw.data）
        const apiQualityProgress = raw?.quality_progress ?? raw?.data?.quality_progress;
        const apiTotalTasks = raw?.total_tasks ?? raw?.data?.total_tasks;
        const apiManualCheckPct = raw?.manual_check_percentage ?? raw?.data?.manual_check_percentage;
        const apiAnnotationProgress = raw?.annotation_progress ?? raw?.data?.annotation_progress;
        // 兼容 API 包装：next_task 可能返回 { data, $meta } 或直接返回 body
        // 当 raw.data 是任务的 data 字段（非完整任务对象）时，需要从 raw 取回顶层字段
        const isWrapped = raw?.data != null && raw.data.id != null;
        const body = isWrapped ? raw.data : raw;
        const taskData = isWrapped
          ? { ...body, quality_progress: body.quality_progress ?? apiQualityProgress, total_tasks: body.total_tasks ?? apiTotalTasks, manual_check_percentage: body.manual_check_percentage ?? apiManualCheckPct, annotation_progress: body.annotation_progress ?? apiAnnotationProgress }
          : { ...body, quality_progress: body?.quality_progress ?? apiQualityProgress, total_tasks: body?.total_tasks ?? apiTotalTasks, manual_check_percentage: body?.manual_check_percentage ?? apiManualCheckPct, annotation_progress: body?.annotation_progress ?? apiAnnotationProgress };

        if (raw?.$meta?.status === 404 || taskData?.noTask === true) {
          const noTaskQualityProgress = apiQualityProgress ?? taskData?.quality_progress;
          const noTaskTotalTasks = apiTotalTasks ?? taskData?.total_tasks;
          const noTaskManualCheckPct = apiManualCheckPct ?? taskData?.manual_check_percentage;
          if (
            (noTaskQualityProgress != null || noTaskTotalTasks != null) &&
            typeof getRoot(self).setProjectQcProgress === "function"
          ) {
            getRoot(self).setProjectQcProgress(
              noTaskQualityProgress ?? 0,
              noTaskTotalTasks ?? 0,
              noTaskManualCheckPct,
            );
          }
          getRoot(self).SDK.invoke("labelStreamFinished");

          if (taskData?.dailyLimitReached) {
            return {
              task: null,
              dailyLimitReached: true,
              completedToday: Number(taskData.completed_today ?? 0),
              maxDailyTasks: Number(taskData.max_daily_tasks ?? 0),
            };
          }

          // 无任务时也返回 qcProgress，供完成页依据 quality_progress/total_tasks 与抽样检查比例比较
          if (noTaskQualityProgress != null && noTaskTotalTasks != null) {
            return {
              task: null,
              qcProgress: {
                quality_progress: Number(noTaskQualityProgress),
                total_tasks: Number(noTaskTotalTasks),
                manual_check_percentage: noTaskManualCheckPct != null ? Number(noTaskManualCheckPct) : null,
              },
            };
          }
          return null;
        }

        const labelStreamModeChanged =
          self.selected && self.selected.assigned_task !== taskData.assigned_task && taskData.assigned_task === false;

        const task = self.applyTaskSnapshot(taskData);

        if (select !== false) self.setSelected(task);

        // 质检模式：用 next_task 返回的进度更新 project，供 TopBar 显示「已质检 / 总子任务」（通过 action 修改以符合 MST）
        if (
          (apiQualityProgress != null || taskData?.quality_progress != null) &&
          (apiTotalTasks != null || taskData?.total_tasks != null) &&
          typeof getRoot(self).setProjectQcProgress === "function"
        ) {
          getRoot(self).setProjectQcProgress(
            apiQualityProgress ?? taskData.quality_progress,
            apiTotalTasks ?? taskData.total_tasks,
            apiManualCheckPct ?? taskData.manual_check_percentage,
          );
        }

        if (labelStreamModeChanged) {
          getRoot(self).SDK.invoke("assignedStreamFinished");
        }

        const isLabelStream = getRoot(self).SDK?.mode === "labelstream";
        if (isLabelStream) {
          const selectedAnnotationID = getRoot(self).annotationStore.selected?.id;
          console.log(
            `[LABEL STREAM] ${task.queue}, task ${task.id}, project ${getRoot(self)?.SDK?.project?.id}, user ${getRoot(self).LSF.lsf.user.id}${selectedAnnotationID ? `, annotation ${selectedAnnotationID}` : ""}`,
          );
        }

        // 质检模式：始终用接口返回的 quality_progress、total_tasks 返回 qcProgress，供 LSF 显示「已质检数+1 / 总任务数」
        const qcQualityProgress = apiQualityProgress ?? taskData?.quality_progress;
        const qcTotalTasks = apiTotalTasks ?? taskData?.total_tasks;
        if (qcQualityProgress != null && qcTotalTasks != null) {
          return {
            task,
            qcProgress: {
              quality_progress: Number(qcQualityProgress),
              total_tasks: Number(qcTotalTasks),
              manual_check_percentage: apiManualCheckPct != null ? Number(apiManualCheckPct) : (taskData?.manual_check_percentage != null ? Number(taskData.manual_check_percentage) : null),
            },
          };
        }
        // 标注模式：用接口返回的 annotation_progress、total_tasks 返回 annotationProgress，供 LSF 显示「已标注数+1 / 任务总数」
        const annProgress = apiAnnotationProgress ?? taskData?.annotation_progress;
        const annTotal = apiTotalTasks ?? taskData?.total_tasks;
        if (annProgress != null && annTotal != null) {
          return {
            task,
            annotationProgress: {
              annotation_progress: Number(annProgress),
              total_tasks: Number(annTotal),
            },
          };
        }
        return task;
      }),

      applyTaskSnapshot(taskData, taskID) {
        let task;

        if (taskData && !taskData?.error) {
          const id = taskID ?? taskData.id;
          const snapshot = self.mergeSnapshot(id, taskData);

          // Expand JSON file fields from API URLs if needed
          // Note: We process this asynchronously after task creation to avoid blocking
          // The actual expansion will happen when TimeSeries component loads the data
          // This avoids MobX State Tree errors when objects are removed during async operations

          task = self.updateItem(id, {
            ...snapshot,
            source: JSON.stringify(taskData),
          });
        }

        return task;
      },

      mergeSnapshot(taskID, taskData) {
        const task = self.list.find(({ id }) => id === taskID);
        const snapshot = task ? { ...getSnapshot(task) } : {};

        // Deep merge `data` to preserve existing keys (e.g. data_file)
        // that may not be present in every API response
        if (
          snapshot.data && taskData.data &&
          typeof snapshot.data === "object" && !Array.isArray(snapshot.data) &&
          typeof taskData.data === "object" && !Array.isArray(taskData.data)
        ) {
          taskData = { ...taskData, data: { ...snapshot.data, ...taskData.data } };
        }

        Object.assign(snapshot, taskData);

        if (snapshot.predictions) {
          snapshot.predictions.forEach((p) => {
            p.created_by = (p.model_version?.trim() ?? "") || p.created_by;
          });
        }

        return snapshot;
      },

      unsetTask() {
        self.unset();
      },

      postProcessData(data) {
        const { total_annotations, total_predictions, similarity_score_upper_limit } = data;

        if (total_annotations !== null) self.totalAnnotations = total_annotations;
        if (total_predictions !== null) self.totalPredictions = total_predictions;
        if (!isNaN(similarity_score_upper_limit))
          self.similarityUpperLimit =
            Math.ceil(similarity_score_upper_limit * SIMILARITY_UPPER_LIMIT_PRECISION) /
            SIMILARITY_UPPER_LIMIT_PRECISION;
      },
    }))
    .preProcessSnapshot((snapshot) => {
      const { total_annotations, total_predictions, similarity_score_upper_limit, ...sn } = snapshot;

      return {
        ...sn,
        reviewers: (sn.reviewers ?? []).map((r) => ({
          id: r,
          annotated: false,
          review: null,
        })),
        totalAnnotations: total_annotations,
        totalPredictions: total_predictions,
        similarityUpperLimit: similarity_score_upper_limit,
      };
    });
};
