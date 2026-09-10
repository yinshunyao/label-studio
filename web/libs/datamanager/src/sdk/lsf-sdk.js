import {
  FF_DEV_1752,
  FF_DEV_2186,
  FF_DEV_2887,
  FF_DEV_3034,
  FF_LSDV_4620_3_ML,
  FF_REGION_VISIBILITY_FROM_URL,
  isFF,
} from "../utils/feature-flags";
import { isDefined } from "../utils/utils";
import { Modal } from "../components/Common/Modal/Modal";
import { CommentsSdk } from "./comments-sdk";
// import { LSFHistory } from "./lsf-history";
import { annotationToServer, taskToLSFormat } from "./lsf-utils";
import { when } from "mobx";
import {
  getActiveTextInfoEditContent,
  mergeActiveMarkdownIntoSerializedResults,
} from "../../../editor/src/utils/textInfoEdit";
import { reloadCurrentViewTaskList } from "../utils/classificationBatchSubmit";

const DEFAULT_INTERFACES = [
  "basic",
  "controls",
  "submit",
  "update",
  "predictions",
  "topbar",
  "predictions:menu", // right menu with prediction items
  "annotations:menu", // right menu with annotation items
  "annotations:current",
  "annotations:history",
  "side-column", // entity
  "edit-history", // undo/redo
];

let LabelStudioDM;

const resolveLabelStudio = () => {
  if (LabelStudioDM) {
    return LabelStudioDM;
  }
  if (window.LabelStudio) {
    return (LabelStudioDM = window.LabelStudio);
  }
};

// Returns true to suppress (swallow) the error, false to bubble to global handler.
// We allow 403 PAUSED to bubble so the app-level ApiProvider can show the paused modal
const errorHandlerAllowPaused = (result) => {
  const isPaused =
    result?.status === 403 &&
    typeof result?.response === "object" &&
    result?.response?.display_context?.reason === "PAUSED";
  return !isPaused;
};

// Support portal URL constants used to construct error reporting links
// These are used in showOperationToast() to create support links with request IDs
// for better error tracking and customer support
export const SUPPORT_URL = "https://support.humansignal.com/hc/en-us/requests/new";
export const SUPPORT_URL_REQUEST_ID_PARAM = "tf_37934448633869"; // request_id field ID in ZD

export class LSFWrapper {
  /** @type {HTMLElement} */
  root = null;

  /** @type {DataManager} */
  datamanager = null;

  /** @type {Task} */
  task = null;

  /** @type {Annotation} */
  initialAnnotation = null;

  /** @type {LabelStudio} */
  lsf = null;

  /** @type {number} 并发 loadTask 世代号，防止旧请求 finally 关掉新请求的加载态 */
  _loadingSeq = 0;

  /** @type {LSFHistory} */
  // history = null;

  /** @type {boolean} */
  labelStream = false;

  /** @type {boolean} */
  isInteractivePreannotations = false;

  /** @type {function} */
  interfacesModifier = (interfaces) => interfaces;

  /**
   *
   * @param {DataManager} dm
   * @param {HTMLElement} element
   * @param {LSFOptions} options
   */
  constructor(dm, element, options) {
    // we need to pass the rest of the options to LSF below
    const {
      task,
      preload,
      isLabelStream,
      annotation,
      interfacesModifier,
      isInteractivePreannotations,
      user,
      keymap,
      messages,
      isQualityCheckMode: optionsQualityCheck,
      ...restOptions
    } = options;

    this.datamanager = dm;
    this.store = dm.store;
    this.root = element;
    this.task = task;
    this.preload = preload;
    this.labelStream = isLabelStream ?? false;
    this.isQualityCheckMode =
      optionsQualityCheck === true ||
      (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("quality_check") === "1");
    this.initialAnnotation = annotation;
    this.interfacesModifier = interfacesModifier;
    this.isInteractivePreannotations = isInteractivePreannotations ?? false;

    let interfaces = [...DEFAULT_INTERFACES];

    if (this.project.enable_empty_annotation === false) {
      interfaces.push("annotations:deny-empty");
    }

    if (window.APP_SETTINGS.annotator_reviewer_firewall_enabled && this.labelStream) {
      interfaces.push("annotations:hide-info");
    }

    if (this.labelStream) {
      interfaces.push("infobar");
      if (!window.APP_SETTINGS.label_stream_navigation_disabled) interfaces.push("topbar:prevnext");
      if (FF_DEV_2186 && this.project.review_settings?.require_comment_on_reject) {
        interfaces.push("comments:update");
      }
      if (this.project.show_skip_button) {
        interfaces.push("skip");
      }
    } else {
      interfaces.push(
        "infobar",
        "annotations:add-new",
        "annotations:view-all",
        "annotations:delete",
        "annotations:tabs",
        "predictions:tabs",
      );
      if (isFF(FF_REGION_VISIBILITY_FROM_URL)) {
        interfaces.push("annotations:copy-link");
      }
    }

    if (this.datamanager.hasInterface("instruction")) {
      interfaces.push("instruction");
    }

    if (!this.labelStream && this.datamanager.hasInterface("groundTruth")) {
      interfaces.push("ground-truth");
    }

    if (this.datamanager.hasInterface("autoAnnotation")) {
      interfaces.push("auto-annotation");
    }

    if (isFF(FF_DEV_2887)) {
      interfaces.push("annotations:comments");
      interfaces.push("comments:resolve-any");
    }

    if (this.project.review_settings?.require_comment_on_reject) {
      interfaces.push("comments:reject");
    }

    if (this.interfacesModifier) {
      interfaces = this.interfacesModifier(interfaces, this.labelStream);
    }

    if (!this.shouldLoadNext()) {
      interfaces = interfaces.filter((item) => {
        return !["topbar:prevnext", "skip"].includes(item);
      });
    }

    const isQC = this.isQualityCheckMode === true;
    // 质检模式：进度「已质检数+1 / 总任务数」只使用 next_task 返回的 qcProgress 更新；初始化时不用 project 旧值，避免显示错误的 3/3 等
    const queueTotal = isQC
      ? 0
      : (dm.store.project.reviewer_queue_total || dm.store.project.queue_total);
    const queueDone = dm.store.project.queue_done;
    const queueLeft = dm.store.project.queue_left;
    const queuePosition = isQC
      ? 1
      : queueDone
        ? queueDone + 1
        : queueLeft
          ? queueTotal - queueLeft + 1
          : 1;
    const commentClassificationConfig = dm.store.project.comment_classification_config;

    const qcManualCheckPercentage =
      isQC && dm.store.project?.manual_check_percentage != null
        ? dm.store.project.manual_check_percentage
        : null;
    const lsfProperties = {
      user: options.user,
      config: this.lsfConfig,
      task: taskToLSFormat(this.task),
      description: this.instruction,
      interfaces,
      users: dm.store.users.map((u) => u.toJSON()),
      keymap: options.keymap,
      forceAutoAnnotation: this.isInteractivePreannotations,
      forceAutoAcceptSuggestions: this.isInteractivePreannotations,
      messages: options.messages,
      queueTotal,
      queuePosition,
      qcManualCheckPercentage,
      commentClassificationConfig,

      /* EVENTS */
      onSubmitDraft: this.onSubmitDraft,
      onLabelStudioLoad: this.onLabelStudioLoad,
      onTaskLoad: this.onTaskLoad,
      onPresignUrlForProject: this.onPresignUrlForProject,
      onStorageInitialized: this.onStorageInitialized,
      onSubmitAnnotation: this.onSubmitAnnotation,
      onUpdateAnnotation: this.onUpdateAnnotation,
      onDeleteAnnotation: this.onDeleteAnnotation,
      onSkipTask: this.onSkipTask,
      onUnskipTask: this.onUnskipTask,
      onGroundTruth: this.onGroundTruth,
      onEntityCreate: this.onEntityCreate,
      onEntityDelete: this.onEntityDelete,
      onSelectAnnotation: this.onSelectAnnotation,
      onNextTask: this.onNextTask,
      onPrevTask: this.onPrevTask,
      onNavigateToDataList: () => {
        this.datamanager.store?.closeLabeling?.();
      },

      ...restOptions,
    };

    this.initLabelStudio(lsfProperties);
  }

  /** @private */
  initLabelStudio(settings) {
    try {
      const LSF = resolveLabelStudio();

      this.lsfInstance = new LSF(this.root, settings);

      this.lsfInstance.on("presignUrlForProject", this.onPresignUrlForProject);

      const names = Array.from(this.datamanager.callbacks.keys()).filter((k) => k.startsWith("lsf:"));

      names.forEach((name) => {
        this.datamanager.getEventCallbacks(name).forEach((clb) => {
          this.lsfInstance.on(name.replace(/^lsf:/, ""), clb);
        });
      });

      if (isFF(FF_DEV_2887)) {
        new CommentsSdk(this.lsfInstance, this.datamanager);
      }

      this.datamanager.invoke("lsfInit", this, this.lsfInstance);
      this.attachEditorSdkRef();
    } catch (err) {
      console.error("Failed to initialize LabelStudio", settings);
      console.error(err);
    }
  }

  /**
   * 将 LSFWrapper 挂到编辑器全局 store，供 Controls 等组件调用 refreshAfterQualityCheck。
   * window.Htx 为编辑器 AppStore，本身不含 SDK；DM 集成时由本方法注入。
   */
  attachEditorSdkRef() {
    if (typeof window !== "undefined" && window.Htx) {
      window.Htx.SDK = this;
    }
  }

  /** @private */
  async preloadTask() {
    const { comment: commentId, task: taskID } = this.preload;
    const api = this.datamanager.api;
    const params = { taskID };

    if (commentId) {
      params.with_comment = commentId;
    }

    if (params) {
      const task = await api.call("task", { params });
      const noData = !task || (!task.annotations?.length && !task.drafts?.length);
      const body = `未找到任务 #${taskID}${commentId ? `（含评论 #${commentId}）` : ""}！`;

      if (noData) {
        Modal.modal({
          title: "找不到任务",
          body,
        });
        return false;
      }

      // for preload it's good to always load the first one
      const annotation = task.annotations[0];

      this.selectTask(task, annotation?.id, true);
    }

    return false;
  }

  /** @private */
  async loadTask(taskID, annotationID, fromHistory = false) {
    if (!this.lsf) {
      return console.error("Make sure that LSF was properly initialized");
    }

    const nextAction = async () => {
      const tasks = this.datamanager.store.taskStore;
      const loadingToken = ++this._loadingSeq;

      this.setLoading(true);
      try {
        let nextTask;
        let qcProgress;
        let annotationProgress;

        if (!isDefined(taskID)) {
          const raw = await tasks.loadNextTask();
          console.log("[LSF loadTask] loadNextTask 返回", {
            rawIsNull: raw == null,
            hasTask: raw && "task" in raw,
            taskValue: raw?.task,
            hasQcProgress: !!(raw?.qcProgress),
          });
          // 每日任务量限制：返回 { task: null, dailyLimitReached, completedToday, maxDailyTasks }
          if (raw && typeof raw === "object" && raw.dailyLimitReached) {
            nextTask = null;
            const lsfStoreForDailyLimit = typeof window !== "undefined" ? (window.Htx ?? this.lsf?.store ?? this.lsf) : (this.lsf?.store ?? this.lsf);
            if (lsfStoreForDailyLimit && typeof lsfStoreForDailyLimit.setDailyLimit === "function") {
              lsfStoreForDailyLimit.setDailyLimit(raw.completedToday ?? 0, raw.maxDailyTasks ?? 0);
            }
          // 质检模式可能返回 { task, qcProgress }；标注模式可能返回 { task, annotationProgress }
          } else if (raw && typeof raw === "object" && "task" in raw && raw.qcProgress) {
            nextTask = raw.task;
            qcProgress = raw.qcProgress;
          } else if (raw && typeof raw === "object" && "task" in raw && raw.annotationProgress) {
            nextTask = raw.task;
            annotationProgress = raw.annotationProgress;
          } else {
            nextTask = raw;
          }
        } else {
          nextTask = await tasks.loadTask(taskID);
        }

        /**
         * If we're in label stream and there's no task – end the stream
         * Otherwise allow user to continue exploring tasks after finished labelling
         */
        const noTask = this.labelStream && !nextTask;

        const lsfStoreForFlags = typeof window !== "undefined" ? (window.Htx ?? this.lsf?.store ?? this.lsf) : (this.lsf?.store ?? this.lsf);
        if (lsfStoreForFlags && typeof lsfStoreForFlags.setFlags === "function") {
          lsfStoreForFlags.setFlags({ noTask });
        } else {
          this.lsf?.setFlags?.({ noTask });
        }
        if (noTask) {
          console.log("[LSF noTask] 无下一任务，已 setFlags({ noTask: true })", {
            lsfStoreForFlags: !!lsfStoreForFlags,
            windowHtx: !!window.Htx,
            taskValue: nextTask,
          });
          // 强制触发 LSF 重绘，确保完成页（renderNothingToLabel）能显示
          if (lsfStoreForFlags && typeof lsfStoreForFlags.renderApp === "function") {
            lsfStoreForFlags.renderApp();
          }
        }

        // 质检模式无任务时：用接口返回的 qcProgress（或 project）更新 LSF，完成页依据 quality_progress/total_tasks 与抽样检查比例比较
        const isQCNoTask = this.isQualityCheckMode === true;
        if (noTask && isQCNoTask) {
          const p = this.datamanager.store?.project;
          const noTaskProgress = qcProgress ?? (p?.quality_progress != null && p?.total_tasks != null
            ? { quality_progress: p.quality_progress, total_tasks: p.total_tasks, manual_check_percentage: p.manual_check_percentage }
            : null);
          const lsfStoreForNoTask = typeof window !== "undefined" ? (window.Htx ?? this.lsf?.store ?? this.lsf) : (this.lsf?.store ?? this.lsf);
          if (noTaskProgress?.quality_progress != null && noTaskProgress?.total_tasks != null && lsfStoreForNoTask && typeof lsfStoreForNoTask.setQueueProgress === "function") {
            lsfStoreForNoTask.setQueueProgress(Number(noTaskProgress.quality_progress), Number(noTaskProgress.total_tasks));
          }
          if (noTaskProgress?.manual_check_percentage != null && lsfStoreForNoTask && typeof lsfStoreForNoTask.setQcManualCheckPercentage === "function") {
            lsfStoreForNoTask.setQcManualCheckPercentage(Number(noTaskProgress.manual_check_percentage));
          }
        }

        const newTask = nextTask;
        const isQC = this.isQualityCheckMode === true;
        const lsfStore = typeof window !== "undefined" ? (window.Htx ?? this.lsf?.store ?? this.lsf) : (this.lsf?.store ?? this.lsf);
        // 质检模式有任务时：更新「已质检数+1 / 总任务数」；无任务时已在回调内设为「已质检数 / 总任务数」，此处不再覆盖
        if (isQC && newTask && lsfStore && typeof lsfStore.setQueueProgress === "function") {
          const progress = qcProgress ?? (newTask?.quality_progress != null && newTask?.total_tasks != null
            ? { quality_progress: newTask.quality_progress, total_tasks: newTask.total_tasks }
            : null);
          if (progress?.quality_progress != null && progress?.total_tasks != null) {
            lsfStore.setQueueProgress(Number(progress.quality_progress) + 1, Number(progress.total_tasks));
          }
        }
        // 标注模式有任务时：用接口返回的 annotation_progress、total_tasks 更新「已标注数+1 / 任务总数」
        if (!isQC && newTask && annotationProgress && lsfStore && typeof lsfStore.setQueueProgress === "function") {
          const pos = annotationProgress.annotation_progress != null ? Number(annotationProgress.annotation_progress) + 1 : 1;
          const total = annotationProgress.total_tasks != null ? Number(annotationProgress.total_tasks) : 0;
          if (total > 0) lsfStore.setQueueProgress(pos, total);
        }
        // 须等 JSON/preview 展开完成后再结束加载态，避免误显示「没有更多标注」
        if (newTask) await this.selectTask(newTask, annotationID, fromHistory, qcProgress, annotationProgress);
      } catch (err) {
        console.error("[LSF] loadTask failed", err);
        // 失败时必须结束加载态，否则会永久停在「数据加载等待标注」
        if (loadingToken === this._loadingSeq) {
          this.setLoading(false);
        }
        throw err;
      } finally {
        // 并发 loadTask 时，旧请求不得关掉新请求的加载态
        if (loadingToken === this._loadingSeq) {
          if (this.lsf?.noTask || this._isAnnotationRootReady()) {
            this.setLoading(false);
          }
        }
      }
    };

    if (isFF(FF_DEV_2887) && this.lsf?.commentStore?.hasUnsaved) {
      Modal.confirm({
        title: "您有未保存的更改",
        body: "存在尚未保存的评论，请先提交标注。继续操作将丢弃这些评论。",
        onOk() {
          nextAction();
        },
        okText: "放弃并继续",
      });
      return;
    }

    await nextAction();
  }

  exitStream() {
    this.datamanager.invoke("navigate", "projects");
  }

  async selectTask(task, annotationID, fromHistory = false, qcProgress = null, annotationProgress = null) {
    const needsAnnotationsMerge = task && this.task?.id === task.id;
    const annotations = needsAnnotationsMerge ? [...this.annotations] : [];

    this.task = task;

    if (needsAnnotationsMerge) {
      this.task.mergeAnnotations(annotations);
    }

    this.loadUserLabels();

    await this.setLSFTask(task, annotationID, fromHistory, false, qcProgress, annotationProgress);
  }

  async setLSFTask(task, annotationID, fromHistory, selectPrediction = false, qcProgress = null, annotationProgress = null) {
    if (!this.lsf) return;

    const hasChangedTasks = this.lsf?.task?.id !== task?.id && task?.id;

    this.setLoading(true, hasChangedTasks);
    let lsfTask = taskToLSFormat(task);

    // Expand JSON file fields in labeling/review interface
    // Extract all $ variables from template and expand JSON fields if needed
    if (lsfTask && lsfTask.data && this.lsf.config) {
      try {
        const { expandJsonFileFields, clearResourceFetchCache } = await import("../../../editor/src/utils/data");
        if (hasChangedTasks) {
          clearResourceFetchCache();
        }
        lsfTask = {
          ...lsfTask,
          data: await expandJsonFileFields(lsfTask.data, this.lsf.config),
        };
      } catch (e) {
        console.warn("Failed to expand JSON file fields:", e);
      }
    }

    const isRejectedQueue = isDefined(task.default_selected_annotation);
    const taskList = this.datamanager.store.taskStore.list;
    // annotations are set in LSF only and order in DM only, so combine them
    const taskHistory = taskList
      .map((task) => this.taskHistory.find((item) => item.taskId === task.id))
      .filter(Boolean);

    const extracted = taskHistory.find((item) => item.taskId === task.id);

    if (!fromHistory && extracted) {
      taskHistory.splice(taskHistory.indexOf(extracted), 1);
      taskHistory.push(extracted);
    }

    if (!extracted) {
      taskHistory.push({ taskId: task.id, annotationId: null });
    }

    if (isRejectedQueue && !annotationID) {
      annotationID = task.default_selected_annotation;
    }

    if (hasChangedTasks) {
      this.lsf.resetState();
    } else {
      this.lsf.resetAnnotationStore();
    }

    // Initial idea to show counter for Manual assignment only
    // But currently we decided to hide it for any stream
    // const distribution = this.project.assignment_settings.label_stream_task_distribution;
    // const isManuallyAssigned = distribution === "assigned_only";

    // undefined or true for backward compatibility
    this.lsf.toggleInterface("postpone", this.task.allow_postpone !== false);
    this.lsf.toggleInterface("topbar:task-counter", true);
    this.lsf.assignTask(lsfTask);
    this.lsf.initializeStore(lsfTask);
    // 质检模式：用 next_task 的进度更新「已质检+1 / 总任务数」，优先 window.Htx（当前显示的 store）
    const isQCLSF = this.isQualityCheckMode === true;
    const fromTask =
      isQCLSF &&
      task?.quality_progress != null &&
      task?.total_tasks != null &&
      { quality_progress: task.quality_progress, total_tasks: task.total_tasks, manual_check_percentage: task.manual_check_percentage };
    const progress = qcProgress || fromTask || (isQCLSF ? this.datamanager.store?.project : null);
    const lsfStoreForTask = typeof window !== "undefined" ? (window.Htx ?? this.lsf?.store ?? this.lsf) : (this.lsf?.store ?? this.lsf);
    if (
      isQCLSF &&
      progress?.quality_progress != null &&
      progress?.total_tasks != null &&
      lsfStoreForTask &&
      typeof lsfStoreForTask.setQueueProgress === "function"
    ) {
      lsfStoreForTask.setQueueProgress(Number(progress.quality_progress) + 1, Number(progress.total_tasks));
    }
    if (isQCLSF && progress?.manual_check_percentage != null && lsfStoreForTask && typeof lsfStoreForTask.setQcManualCheckPercentage === "function") {
      lsfStoreForTask.setQcManualCheckPercentage(Number(progress.manual_check_percentage));
    }
    // 标注模式：用 next_task 返回的 annotation_progress、total_tasks 更新「已标注数+1 / 任务总数」
    if (!isQCLSF && annotationProgress && lsfStoreForTask && typeof lsfStoreForTask.setQueueProgress === "function") {
      const pos = annotationProgress.annotation_progress != null ? Number(annotationProgress.annotation_progress) + 1 : 1;
      const total = annotationProgress.total_tasks != null ? Number(annotationProgress.total_tasks) : 0;
      if (total > 0) lsfStoreForTask.setQueueProgress(pos, total);
    }
    this.setAnnotation(annotationID, fromHistory || isRejectedQueue, selectPrediction);
    // expandJson 已结束且 setAnnotation 已选中标注树；此处结束加载。
    // 若仍无 root，App 层会因 hasAssignedTask 继续显示加载占位，而不是「没有更多标注」。
    this.setLoading(false);
  }

  /** @private */
  setAnnotation(annotationID, selectAnnotation = false, selectPrediction = false) {
    const id = annotationID ? annotationID.toString() : null;
    const { annotationStore: cs } = this.lsf;
    let annotation;
    const activeDrafts = cs.annotations.map((a) => a.draftId).filter(Boolean);

    if (this.task.drafts) {
      for (const draft of this.task.drafts) {
        if (activeDrafts.includes(draft.id)) continue;
        let c;

        if (draft.annotation) {
          // Annotation existed - add draft to existed annotation
          const draftAnnotationPk = String(draft.annotation);

          c = cs.annotations.find((c) => c.pk === draftAnnotationPk);
          if (c) {
            c.history.freeze();
            c.addVersions({ draft: draft.result });
            c.deleteAllRegions({ deleteReadOnly: true });
          } else {
            // that shouldn't happen
            console.error(`No annotation found for pk=${draftAnnotationPk}`);
            continue;
          }
        } else {
          // Annotation not found - restore annotation from draft
          c = cs.addAnnotation({
            draft: draft.result,
            userGenerate: true,
            comment_count: draft.comment_count,
            unresolved_comment_count: draft.unresolved_comment_count,
            createdBy: draft.created_username,
            createdAgo: draft.created_ago,
            createdDate: draft.created_at,
          });
        }
        cs.selectAnnotation(c.id);
        c.deserializeResults(draft.result);
        c.setDraftId(draft.id);
        c.setDraftSaved(draft.created_at);
        c.history.safeUnfreeze();
        c.history.reinit();
      }
    }
    const first = this.annotations?.length ? this.annotations[0] : null;
    // if we have annotations created automatically, we don't need to create another one
    // automatically === created here and haven't saved yet, so they don't have pk
    // @todo because of some weird reason pk may be string uid, so check flags then
    const hasAutoAnnotations = !!first && (!first.pk || (first.userGenerate && first.sentUserGenerate === false));
    const showPredictions = this.project.show_collab_predictions === true;

    if (this.labelStream) {
      if (first?.draftId) {
        // not submitted draft, most likely from previous labeling session
        annotation = first;
      } else if (isDefined(annotationID) && selectAnnotation) {
        annotation = this.annotations.find(({ pk }) => pk === annotationID);
      } else if (this.annotations?.length > 0 && hasAutoAnnotations) {
        // In label stream, auto-copied pre-annotation draft should be reused directly.
        // Creating a new blank annotation here would drop classification info in the "Info" tab.
        annotation = first;
      } else if (
        this.annotations?.length > 0 &&
        first?.pk &&
        !hasAutoAnnotations
      ) {
        // 质检模式等：任务已有 annotations（后端返回），选中第一个已有标注以便 PATCH 提交，避免 PATCH /api/annotations/null
        annotation = first;
      } else if (this.predictions.length > 0 && !this.isInteractivePreannotations) {
        // 平台导入/预标注结果（model_version=import|pre_annotate）也必须自动拷入当前标注草稿，
        // 不能仅依赖 show_collab_predictions（关闭 ML 协作预测时否则会 createAnnotation 空草稿，
        // Choices 不勾选；TextArea 若配置了 value="$field" 却仍有字，造成“半导入”假象）。
        const pickPrediction =
          (showPredictions && this.predictions.find((p) => p.createdBy === this.project.model_version)) ||
          this.predictions.find((p) => ["import", "pre_annotate"].includes(String(p.createdBy || "").trim())) ||
          this.predictions[0];
        annotation = cs.addAnnotationFromPrediction(pickPrediction);
      } else {
        annotation = cs.createAnnotation();
      }
    } else {
      if (selectPrediction) {
        annotation = this.predictions.find((p) => p.pk === id);
        annotation ??= first; // if prediction not found, select first annotation and resume existing behaviour
      } else if (this.annotations.length === 0 && this.predictions.length > 0 && !this.isInteractivePreannotations) {
        const predictionByModelVersion = this.predictions.find((p) => p.createdBy === this.project.model_version);
        const platformPrediction = this.predictions.find((p) =>
          ["import", "pre_annotate"].includes(String(p.createdBy || "").trim()),
        );
        annotation = cs.addAnnotationFromPrediction(
          predictionByModelVersion ?? platformPrediction ?? this.predictions[0],
        );
      } else if (this.annotations.length > 0 && id && id !== "auto") {
        annotation = this.annotations.find((c) => c.pk === id || c.id === id);
      } else if (this.annotations.length > 0 && (id === "auto" || hasAutoAnnotations)) {
        annotation = first;
      } else {
        annotation = cs.createAnnotation();
      }
    }

    if (annotation) {
      // We want to be sure this is explicitly understood to be a prediction and the
      // user wants to select it directly
      if (selectPrediction && annotation.type === "prediction") {
        cs.selectPrediction(annotation.id);
      } else {
        // Otherwise we default the behaviour to being as was before
        cs.selectAnnotation(annotation.id);
      }
      this.datamanager.invoke("annotationSet", annotation);
    }
  }

  saveUserLabels = async () => {
    const body = [];
    const userLabels = this.lsf?.userLabels?.controls;

    if (!userLabels) return;

    for (const from_name in userLabels) {
      for (const label of userLabels[from_name]) {
        body.push({
          value: label.path,
          title: [from_name, JSON.stringify(label.path)].join(":"),
          from_name,
          project: this.project.id,
        });
      }
    }

    if (!body.length) return;

    await this.datamanager.apiCall("saveUserLabels", {}, { body });
  };

  async loadUserLabels() {
    if (!this.lsf?.userLabels) return;

    const userLabels = await this.datamanager.apiCall("userLabelsForProject", {
      project: this.project.id,
      expand: "label",
    });

    if (!userLabels) return;

    const controls = {};

    for (const result of userLabels.results ?? []) {
      // don't trust server's response!
      if (!result?.label?.value?.length) continue;

      const control = result.from_name;

      if (!controls[control]) controls[control] = [];
      controls[control].push(result.label.value);
    }

    this.lsf.userLabels.init(controls);
  }

  onLabelStudioLoad = async (ls) => {
    this.datamanager.invoke("labelStudioLoad", ls);
    this.lsf = ls;
    this.attachEditorSdkRef();

    // 标注流首次进入时尚无 task：保持加载态，直到 loadTask 建好标注树，避免闪「没有更多标注」
    if (!this.lsf.task) this.setLoading(true);

    try {
      const _taskHistory = await this.datamanager.store.taskStore.loadTaskHistory({
        projectId: this.datamanager.store.project.id,
      });

      this.lsf.setTaskHistory(_taskHistory);

      await this.loadUserLabels();

      if (this.canPreloadTask && isFF(FF_DEV_1752)) {
        await this.preloadTask();
      } else if (this.labelStream) {
        await this.loadTask();
      }
    } finally {
      // 标注流由 loadTask 在 root 就绪或 noTask 后结束加载；此处勿强行关掉，否则大 JSON 下载中会露出空态
      if (!this.labelStream || this._isAnnotationRootReady() || this.lsf?.noTask) {
        this.setLoading(false);
      }
    }
  };

  /** @private */
  onTaskLoad = async (...args) => {
    this.datamanager.invoke("onSelectAnnotation", ...args);
  };

  /**
   * Proxy urls to presign them if storage is connected
   * @param {*} _ LS instance
   * @param {string} url http/https are not proxied and returned as is
   */
  onPresignUrlForProject = (_, url) => {
    // if URL is a relative, presigned url (url matches /tasks|projects/:id/resolve/.*) make it absolute
    const presignedUrlPattern = /^\/(?:tasks|projects)\/\d+\/resolve\/?/;
    if (presignedUrlPattern.test(url)) {
      url = new URL(url, document.location.origin).toString();
    }

    const parsedUrl = new URL(url);

    // return same url if http(s)
    if (["http:", "https:"].includes(parsedUrl.protocol)) return url;

    const api = this.datamanager.api;
    const projectId = this.project.id;
    const fileuri = btoa(url);

    return api.createUrl(api.endpoints.presignUrlForProject, { projectId, fileuri }).url;
  };

  onStorageInitialized = async (ls) => {
    this.datamanager.invoke("onStorageInitialized", ls);

    if (this.task && this.labelStream === false) {
      const annotationID =
        this.initialAnnotation?.pk ?? this.task.lastAnnotation?.pk ?? this.task.lastAnnotation?.id ?? "auto";

      this.setAnnotation(annotationID);
    }
  };

  /** @private */
  showOperationToast(status, successMessage, errorAction, result) {
    if (status === 200 || status === 201) {
      this.datamanager.invoke("toast", { message: successMessage, type: "info" });
    } else if (status !== undefined) {
      const requestId = result?.$meta?.headers?.get("x-ls-request-id");
      const supportUrl = requestId ? `${SUPPORT_URL}?${SUPPORT_URL_REQUEST_ID_PARAM}=${requestId}` : SUPPORT_URL;

      this.datamanager.invoke("toast", {
        message: (
          <span>
            {errorAction}，请重试，或{" "}
            <a
              href={supportUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "inherit", textDecoration: "underline" }}
              onClick={(e) => e.stopPropagation()}
            >
              联系我们的团队
            </a>
            ，若问题仍未解决。
          </span>
        ),
        type: "error",
      });
    }
  }

  /** @private */
  onSubmitAnnotation = async () => {
    const exitStream = this.shouldExitStream();
    const loadNext = exitStream ? false : this.shouldLoadNext();
    const result = await this.submitCurrentAnnotation(
      "submitAnnotation",
      async (taskID, body) => {
        return await this.datamanager.apiCall(
          "submitAnnotation",
          { taskID },
          { body },
          // errors are displayed by "toast" event - we don't want to show blocking modal
          { errorHandler: errorHandlerAllowPaused },
        );
      },
      false,
      loadNext,
    );
    const status = result?.$meta?.status;

    this.showOperationToast(status, "标注已保存成功", "标注未保存", result);

    if (exitStream) return this.exitStream();
  };

  /** @private */
  _dispatchAnnotationContentSaved(task, annotation, { lsfStore = null, markdownContent = null } = {}) {
    if (typeof window === "undefined") return;

    const store = lsfStore ?? (typeof window !== "undefined" ? (window.Htx ?? this.lsf?.store ?? this.lsf) : this.lsf?.store ?? this.lsf);
    const content =
      typeof markdownContent === "string" ? markdownContent : getActiveTextInfoEditContent(store);

    window.dispatchEvent(
      new CustomEvent("annotation-content-saved", {
        detail: {
          taskId: task?.id,
          annotationId: annotation?.pk,
          markdownContent: typeof content === "string" ? content : "",
        },
      }),
    );
  }

  /** @private */
  onUpdateAnnotation = async (ls, annotation, extraData) => {
    const { task } = this;
    const lsfStore =
      typeof window !== "undefined" ? (window.Htx ?? this.lsf?.store ?? this.lsf) : (this.lsf?.store ?? this.lsf);
    const markdownContentBeforeSave = getActiveTextInfoEditContent(lsfStore);
    const serializedAnnotation = this.prepareData(annotation);
    const exitStream = this.shouldExitStream();

    Object.assign(serializedAnnotation, extraData);

    await this.saveUserLabels();

    // 若当前标注无 pk（如质检模式未选中已有标注），走 POST 避免 PATCH /api/annotations/null 导致 404
    const hasPk = isDefined(annotation.pk) && annotation.pk !== "" && annotation.pk !== "null";
    const result = await this.withinLoadingState(async () => {
      if (hasPk) {
        return this.datamanager.apiCall(
          "updateAnnotation",
          {
            taskID: task.id,
            annotationID: annotation.pk,
          },
          {
            body: serializedAnnotation,
          },
          { errorHandler: errorHandlerAllowPaused },
        );
      }
      return this.datamanager.apiCall(
        "submitAnnotation",
        { taskID: task.id },
        { body: serializedAnnotation },
        { errorHandler: errorHandlerAllowPaused },
      );
    });
    const status = result?.$meta?.status;

    this.showOperationToast(status, "标注已更新成功", "标注未更新", result);

    this.datamanager.invoke("updateAnnotation", ls, annotation, result);

    if (exitStream) return this.exitStream();

    if (status >= 400) {
      return;
    }

    this.setLoading(true);

    const isRejectedQueue = isDefined(task.default_selected_annotation);

    if (isRejectedQueue) {
      // load next task if that one was updated task from rejected queue
      await this.loadTask();
    } else if (this.labelStream && this.shouldLoadNext()) {
      // 标注模式下更新后尝试加载下一任务，若无下一任务则显示完成页
      await this.loadTask();
    } else {
      await this.loadTask(this.task.id, annotation.pk, true);
    }

    if (typeof window !== "undefined") {
      this._dispatchAnnotationContentSaved(task, annotation, { markdownContent: markdownContentBeforeSave });
    }
  };

  deleteDraft = async (id) => {
    const response = await this.datamanager.apiCall("deleteDraft", {
      draftID: id,
    });

    this.task.deleteDraft(id);
    return response;
  };

  /**@private */
  onDeleteAnnotation = async (ls, annotation) => {
    const { task } = this;
    let response;

    task.deleteAnnotation(annotation);

    if (annotation.userGenerate && annotation.sentUserGenerate === false) {
      if (annotation.draftId) {
        response = await this.deleteDraft(annotation.draftId);
      } else {
        response = { ok: true };
      }
    } else {
      response = await this.withinLoadingState(async () => {
        return this.datamanager.apiCall("deleteAnnotation", {
          taskID: task.id,
          annotationID: annotation.pk,
        });
      });

      // this.task.deleteAnnotation(annotation);
      this.datamanager.invoke("deleteAnnotation", ls, annotation);
    }

    if (response.ok) {
      const lastAnnotation = this.annotations[this.annotations.length - 1] ?? {};
      const annotationID = lastAnnotation.pk ?? undefined;

      this.setAnnotation(annotationID);
    }
  };

  draftToast = (status, result = null) => {
    this.showOperationToast(status, "草稿已保存成功", "草稿未保存", result);
  };

  needsDraftSave = (annotation) => {
    if (annotation.history?.hasChanges && !annotation.draftSaved) return true;
    if (
      annotation.history?.hasChanges &&
      new Date(annotation.history.lastAdditionTime) > new Date(annotation.draftSaved)
    )
      return true;
    return false;
  };

  saveDraft = async (target = null) => {
    const selected = target || this.lsf?.annotationStore?.selected;
    const hasChanges = selected ? this.needsDraftSave(selected) : false;

    if (selected?.isDraftSaving) {
      await when(() => !selected.isDraftSaving);
      this.draftToast(200);
    } else if (hasChanges && selected) {
      const res = await selected?.saveDraftImmediatelyWithResults();

      this.draftToast(res.$meta?.status, res);
    }
  };

  onSubmitDraft = async (studio, annotation, params = {}) => {
    // It should be preserved as soon as possible because each `await` will allow it to be changed
    const taskId = this.task.id;
    const annotationDoesntExist = !annotation.pk;
    const data = { body: this.prepareData(annotation, { isNewDraft: true }) }; // serializedAnnotation
    const hasChanges = this.needsDraftSave(annotation);
    const showToast = params?.useToast && hasChanges;
    // console.log('onSubmitDraft', params?.useToast, hasChanges);

    if (params?.useToast) delete params.useToast;

    Object.assign(data.body, params);

    await this.saveUserLabels();

    if (annotation.draftId > 0) {
      // draft has been already created
      const res = await this.datamanager.apiCall("updateDraft", { draftID: annotation.draftId }, data);

      showToast && this.draftToast(res.$meta?.status, res);
      return res;
    }
    let response;

    if (annotationDoesntExist) {
      response = await this.datamanager.apiCall("createDraftForTask", { taskID: taskId }, data);
    } else {
      response = await this.datamanager.apiCall(
        "createDraftForAnnotation",
        { taskID: taskId, annotationID: annotation.pk },
        data,
      );
    }
    response?.id && annotation.setDraftId(response?.id);
    showToast && this.draftToast(response.$meta?.status, response);

    return response;
  };

  onSkipTask = async (_, { comment } = {}) => {
    // Manager roles that can force-skip unskippable tasks (OW=Owner, AD=Admin, MA=Manager)
    const MANAGER_ROLES = ["OW", "AD", "MA"];
    const task = this.task;
    const taskAllowSkip = task?.allow_skip !== false;
    const userRole = window.APP_SETTINGS?.user?.role;
    const hasForceSkipPermission = MANAGER_ROLES.includes(userRole);
    const canSkip = taskAllowSkip || hasForceSkipPermission;
    if (!canSkip) {
      console.warn("Task cannot be skipped: allow_skip is false and user lacks manager role");
      this.showOperationToast(400, null, "此任务无法跳过", { error: "此任务无法跳过" });
      return;
    }
    const result = await this.submitCurrentAnnotation(
      "skipTask",
      async (taskID, body) => {
        const { id, ...annotation } = body;
        const params = { taskID };
        const options = { body: { ...annotation, was_cancelled: true } };

        if (comment) options.body.comment = comment;

        if (id !== undefined) params.annotationID = id;

        return await this.datamanager.apiCall(
          id === undefined ? "submitAnnotation" : "updateAnnotation",
          params,
          options,
          { errorHandler: errorHandlerAllowPaused },
        );
      },
      true,
      this.shouldLoadNext(),
    );
    const status = result?.$meta?.status;

    this.showOperationToast(status, "任务已成功跳过", "任务未跳过", result);
  };

  onUnskipTask = async () => {
    const { task, currentAnnotation } = this;

    if (!isDefined(currentAnnotation) && !isDefined(currentAnnotation.pk)) {
      console.error("Annotation must be on unskip");
      return;
    }

    await this.withinLoadingState(async () => {
      currentAnnotation.pauseAutosave();

      if (isFF(FF_DEV_3034)) {
        await this.datamanager.apiCall("convertToDraft", {
          annotationID: currentAnnotation.pk,
        });
      } else {
        if (currentAnnotation.draftId > 0) {
          await this.datamanager.apiCall(
            "updateDraft",
            {
              draftID: currentAnnotation.draftId,
            },
            {
              body: { annotation: null },
            },
          );
        } else {
          const annotationData = { body: this.prepareData(currentAnnotation) };

          await this.datamanager.apiCall(
            "createDraftForTask",
            {
              taskID: this.task.id,
            },
            annotationData,
          );
        }

        // Carry over any comments to when the annotation draft is eventually submitted
        if (isFF(FF_DEV_2887) && this.lsf?.commentStore?.toCache) {
          this.lsf.commentStore.toCache(`task.${task.id}`);
        }

        await this.datamanager.apiCall("deleteAnnotation", {
          taskID: task.id,
          annotationID: currentAnnotation.pk,
        });
      }
    });
    await this.loadTask(task.id);
    this.datamanager.invoke("unskipTask");
  };

  shouldLoadNext = () => {
    if (!this.labelStream) return false;

    // validating if URL is from notification, in case of notification it shouldn't load next task
    const urlParam = new URLSearchParams(location.search).get("interaction");

    return urlParam !== "notifications";
  };

  shouldExitStream = () => {
    const paramName = "exitStream";
    const urlParam = new URLSearchParams(location.search).get(paramName);
    const searchParams = new URLSearchParams(window.location.search);

    searchParams.delete(paramName);
    let newRelativePathQuery = window.location.pathname;

    if (searchParams.toString()) newRelativePathQuery += `?${searchParams.toString()}`;
    window.history.pushState(null, "", newRelativePathQuery);
    return !!urlParam;
  };

  // Proxy events that are unused by DM integration
  onEntityCreate = (...args) => this.datamanager.invoke("onEntityCreate", ...args);
  onEntityDelete = (...args) => this.datamanager.invoke("onEntityDelete", ...args);
  onSelectAnnotation = (prevAnnotation, nextAnnotation, options) => {
    if (window.APP_SETTINGS.read_only_quick_view_enabled && !this.labelStream) {
      prevAnnotation?.setEditable(false);
    }
    // 查看模式(view=1)：标注只读，不可操作
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      if (urlParams.get("view") === "1") {
        prevAnnotation?.setReadonly?.(true);
        prevAnnotation?.setEditable?.(false);
        if (nextAnnotation) {
          nextAnnotation.setReadonly?.(true);
          nextAnnotation.setEditable?.(false);
        }
      }
    }
    if (nextAnnotation?.history?.undoIdx) {
      this.saveDraft(nextAnnotation).then(() => {
        this.datamanager.invoke("onSelectAnnotation", prevAnnotation, nextAnnotation, options, this);
      });
    } else {
      this.datamanager.invoke("onSelectAnnotation", prevAnnotation, nextAnnotation, options, this);
    }

    // 加载标注操作日志（FSM 状态历史）；prediction.pk 是预测表主键，不能请求 annotation FSM
    if (this.shouldLoadAnnotationFsmHistory(nextAnnotation)) {
      this.loadAnnotationActionHistory(nextAnnotation.pk);
    }
  };

  /**
   * 仅对已持久化的 Annotation 拉取 FSM 历史（非 prediction / 未保存草稿）。
   */
  shouldLoadAnnotationFsmHistory = (entity) => {
    if (!entity?.pk) return false;
    if (entity.type === "prediction" || entity.type === "history") return false;
    const pk = Number(entity.pk);
    if (!Number.isFinite(pk) || pk <= 0) return false;
    if (entity.userGenerate && entity.sentUserGenerate === false) return false;
    return true;
  };

  /**
   * 从 FSM 状态历史 API 加载标注操作日志，并转换为前端 AnnotationHistory 组件期望的格式
   */
  loadAnnotationActionHistory = async (annotationPk) => {
    try {
      const api = window.APP_SETTINGS?.hostname || "";
      const response = await fetch(
        `${api}/api/fsm/entities/annotation/${annotationPk}/history?ordering=-id`,
        {
          method: "GET",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
        },
      );
      if (!response.ok) return;

      const data = await response.json();
      const results = data.results || [];
      if (!results.length) return;

      const transitionToAction = {
        annotation_pre_annotated: "submitted",
        annotation_submitted: "submitted",
        annotation_updated: "updated",
        annotation_deleted_preannotation: "updated",
      };

      const currentUser = window.APP_SETTINGS?.user;
      const history = results
        .map((record) => {
          const actionType = transitionToAction[record.transition_name];
          if (!actionType) return null;
          const triggeredBy = record.triggered_by || currentUser || {};
          return {
            annotation_id: Number(annotationPk),
            created_by: {
              id: triggeredBy.id,
              email: triggeredBy.email,
              firstName: triggeredBy.first_name || triggeredBy.firstName,
              lastName: triggeredBy.last_name || triggeredBy.lastName,
            },
            created_at: record.created_at,
            action: actionType,
            result: [],
          };
        })
        .filter(Boolean);

      if (history.length > 0) {
        const lsfStore =
          typeof window !== "undefined"
            ? window.Htx ?? this.lsf?.store ?? this.lsf
            : this.lsf?.store ?? this.lsf;
        if (lsfStore && typeof lsfStore.setHistory === "function") {
          lsfStore.setHistory(history);
        }
      }
    } catch (e) {
      console.warn("[LSF] Failed to load annotation action history:", e);
    }
  };

  onNextTask = async (nextTaskId, nextAnnotationId) => {
    this.saveDraft();
    this.loadTask(nextTaskId, nextAnnotationId, true);
  };
  onPrevTask = async (prevTaskId, prevAnnotationId) => {
    this.saveDraft();
    this.loadTask(prevTaskId, prevAnnotationId, true);
  };
  async submitCurrentAnnotation(eventName, submit, includeId = false, loadNext = true) {
    const { taskID, currentAnnotation } = this;
    const unique_id = this.task.unique_lock_id;
    const lsfStore =
      typeof window !== "undefined" ? (window.Htx ?? this.lsf?.store ?? this.lsf) : (this.lsf?.store ?? this.lsf);
    const markdownContentBeforeSave = getActiveTextInfoEditContent(lsfStore);
    const serializedAnnotation = this.prepareData(currentAnnotation, { includeId });

    if (unique_id) {
      serializedAnnotation.unique_id = unique_id;
    }

    this.setLoading(true);

    await this.saveUserLabels();

    const result = await this.withinLoadingState(async () => {
      const result = await submit(taskID, serializedAnnotation);

      return result;
    });

    this.setLoading(true);

    if (result && result.id !== undefined) {
      const annotationId = result.id.toString();

      currentAnnotation.updatePersonalKey(annotationId);

      const eventData = annotationToServer(currentAnnotation);

      this.datamanager.invoke(eventName, this.lsf, eventData, result);

      // Persist any queued comments which are not currently attached to an annotation
      if (
        isFF(FF_DEV_2887) &&
        ["submitAnnotation", "skipTask"].includes(eventName) &&
        this.lsf?.commentStore?.persistQueuedComments
      ) {
        await this.lsf.commentStore.persistQueuedComments();
      }
    }

    if (result?.$meta?.status >= 400) {
      this.setLoading(false);
      // don't reload the task on error to avoid losing the user's changes
      return result;
    }

    if (!loadNext || this.datamanager.isExplorer) {
      await this.loadTask(taskID, currentAnnotation.pk, true);
    } else {
      await this.loadTask();
    }

    if (typeof window !== "undefined") {
      this._dispatchAnnotationContentSaved({ id: taskID }, currentAnnotation, {
        markdownContent: markdownContentBeforeSave,
      });
    }

    return result;
  }

  /**
   * Finds the active draft for the given annotation.
   * @param {Object} annotation - The annotation object.
   * @returns {Object|undefined} The active draft or undefined if no draft is found.
   * @private
   */
  findActiveDraft(annotation) {
    if (isDefined(annotation.draftId)) {
      return this.task.drafts.find((possibleDraft) => possibleDraft.id === annotation.draftId);
    }
    return undefined;
  }

  /**
   * Calculates the startedAt time for an annotation.
   * @param {Object|undefined} currentDraft - The current draft object, if any.
   * @param {Date} loadedDate - The date when the annotation was loaded.
   * @returns {Date} The calculated startedAt time.
   * @private
   */
  calculateStartedAt(currentDraft, loadedDate) {
    if (currentDraft) {
      const draftStartedAt = new Date(currentDraft.created_at);
      const draftLeadTime = Number(currentDraft.lead_time ?? 0);
      const adjustedStartedAt = new Date(Date.now() - draftLeadTime * 1000);

      if (adjustedStartedAt < draftStartedAt) return draftStartedAt;

      return adjustedStartedAt;
    }
    return loadedDate;
  }

  /**
   * Prepare data for draft/submission of annotation
   * @param {Object} annotation - The annotation object.
   * @param {Object} options - The options object.
   * @param {boolean} options.includeId - Whether to include the id in the result.
   * @param {boolean} options.isNewDraft - Whether the draft is new.
   * @returns {Object} The prepared data.
   * @private
   */
  prepareData(annotation, { includeId, isNewDraft } = {}) {
    const userGenerate = !annotation.userGenerate || annotation.sentUserGenerate;
    const currentDraft = this.findActiveDraft(annotation);
    const sessionTime = (Date.now() - annotation.loadedDate.getTime()) / 1000;
    const submittedTime = isNewDraft ? 0 : Number(annotation.leadTime ?? 0);
    const draftTime = Number(currentDraft?.lead_time ?? 0);
    const leadTime = submittedTime + draftTime + sessionTime;
    const startedAt = this.calculateStartedAt(currentDraft, annotation.loadedDate);

    const lsfStore = this.lsf?.store ?? this.lsf;
    let serializedResult = (isNewDraft ? annotation.versions.draft : annotation.serializeAnnotation()) ?? [];
    serializedResult = mergeActiveMarkdownIntoSerializedResults(lsfStore, serializedResult);

    const result = {
      lead_time: leadTime,
      result: serializedResult,
      draft_id: annotation.draftId,
      parent_prediction: annotation.parent_prediction,
      parent_annotation: annotation.parent_annotation,
      is_deleted: annotation.is_deleted === true,
      started_at: startedAt.toISOString(),
    };

    if (!isNewDraft) {
      result.special_tag = annotation.specialTag || annotation.special_tag || null;
    }

    if (includeId && userGenerate) {
      result.id = Number.parseInt(annotation.pk);
    }

    return result;
  }

  /** @private */
  _isAnnotationRootReady() {
    try {
      const store = typeof window !== "undefined" ? (window.Htx ?? this.lsf?.store ?? this.lsf) : (this.lsf?.store ?? this.lsf);
      const as = store?.annotationStore;
      return !!(as?.selected?.root || as?.root);
    } catch {
      return false;
    }
  }

  /** @private */
  setLoading(isLoading, shouldReset = false) {
    if (!this.lsf) return;
    if (isFF(FF_LSDV_4620_3_ML) && shouldReset) this.lsf.clearApp();
    this.lsf.setFlags({ isLoading });
    if (isFF(FF_LSDV_4620_3_ML) && shouldReset) this.lsf.renderApp();
  }

  async withinLoadingState(callback) {
    let result;

    this.setLoading(true);
    if (callback) {
      result = await callback.call(this);
    }
    this.setLoading(false);

    return result;
  }

  destroy() {
    this.lsfInstance?.destroy?.();
    this.lsfInstance = null;
  }

  get taskID() {
    return this.task.id;
  }

  get taskHistory() {
    return this.lsf.taskHistory;
  }

  get currentAnnotation() {
    try {
      return this.lsf.annotationStore.selected;
    } catch {
      return null;
    }
  }

  get annotations() {
    return this.lsf.annotationStore.annotations;
  }

  get predictions() {
    return this.lsf.annotationStore.predictions;
  }

  /** @returns {string|null} */
  get lsfConfig() {
    return this.datamanager.store.labelingConfig;
  }

  /** @returns {Dict} */
  get project() {
    return this.datamanager.store.project;
  }

  /** @returns {string|null} */
  get instruction() {
    return (this.project.instruction ?? this.project.expert_instruction ?? "").trim() || null;
  }

  get canPreloadTask() {
    return Boolean(this.preload?.interaction);
  }

  /**
   * 质检接受/驳回成功后刷新当前任务状态与左侧数据列表，避免仍显示「质检中」需手工刷新页面。
   * @param {number|string} taskID
   */
  async refreshAfterQualityCheck(taskID) {
    if (!isDefined(taskID)) return;

    const annotationID = this.lsf?.annotationStore?.selected?.pk;
    await this.loadTask(taskID, annotationID, true);

    const view = this.datamanager.store?.currentView;
    if (view) {
      await reloadCurrentViewTaskList(view, "refresh");
    }
  }
}
