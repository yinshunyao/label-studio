/**
 * This panel is used with FF_1170 + FF_3873 in new interface,
 * but it's also used in old interface with FF_3873, but without FF_1170.
 * Only this component should get interface updates, other versions should be removed.
 */

import { getEnv } from "mobx-state-tree";
import { observer } from "mobx-react";
import type React from "react";
import { useCallback, useState, useEffect } from "react";

import { Button, ButtonGroup, type ButtonProps } from "@humansignal/ui";
import { IconBan, IconChevronDown } from "@humansignal/icons";
import { Dropdown } from "@humansignal/ui";
import type { CustomButtonType } from "../../stores/CustomButton";
import { cn } from "../../utils/bem";
import { FF_REVIEWER_FLOW, isFF } from "../../utils/feature-flags";
import { isDefined, toArray } from "../../utils/utilities";
import {
  AcceptButton,
  ButtonTooltip,
  controlsInjector,
  RejectButtonDefinition,
  SkipButton,
  UnskipButton,
} from "./buttons";

import "./Controls.scss";

// these buttons can be reused inside custom buttons or can be replaces with custom buttons
type SupportedInternalButtons = "accept" | "reject";
// special places for custom buttons — before, after or instead of internal buttons
type SpecialPlaces = "_before" | "_after" | "_replace";
// @todo should be Instance<typeof AppStore>["customButtons"] but it doesn't fit to itself
type CustomButtonsField = Map<
  SpecialPlaces | SupportedInternalButtons,
  CustomButtonType | SupportedInternalButtons | Array<CustomButtonType | SupportedInternalButtons>
>;
type ControlButtonProps = {
  button: CustomButtonType;
  disabled: boolean;
  variant?: ButtonProps["variant"];
  look?: ButtonProps["look"];
  onClick: (e: React.MouseEvent) => void;
};

export const EMPTY_SUBMIT_TOOLTIP = "此项目不允许空标注";

/**
 * Custom action button component, rendering buttons from store.customButtons
 */
const ControlButton = observer(({ button, disabled, onClick, variant, look }: ControlButtonProps) => {
  return (
    <Button
      {...button.props}
      variant={button.variant ?? variant}
      look={button.look ?? look}
      tooltip={button.tooltip}
      className="w-[150px]"
      aria-label={button.ariaLabel}
      disabled={button.disabled || disabled}
      onClick={onClick}
    >
      {button.title}
    </Button>
  );
});

export const Controls = controlsInjector<{ annotation: MSTAnnotation }>(
  observer(({ store, history, annotation }) => {
    const isReview = store.hasInterface("review") || annotation.canBeReviewed;
    const isNotQuickView = store.hasInterface("topbar:prevnext");
    const historySelected = isDefined(store.annotationStore.selectedHistory);
    const { userGenerate, sentUserGenerate, versions, results, editable: annotationEditable } = annotation;
    const dropdownTrigger = cn("dropdown").elem("trigger").toClassName();
    const customButtons: CustomButtonsField = store.customButtons;
    const buttons: React.ReactNode[] = [];

    const [isInProgress, setIsInProgress] = useState(false);
    const [showRejectModal, setShowRejectModal] = useState(false);
    const [rejectReason, setRejectReason] = useState("");
    const [requireRejectReason, setRequireRejectReason] = useState(false);
    const disabled = !annotationEditable || store.isSubmitting || historySelected || isInProgress;
    const submitDisabled = store.hasInterface("annotations:deny-empty") && results.length === 0;

    // 检测 URL 模式：查看(view=1)、标注(annotation=1)、质检(quality_check=1)
    const urlParams = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
    const isViewMode = urlParams.get("view") === "1";
    const isQualityCheckMode = urlParams.get("quality_check") === "1";

    // 获取用户角色
    const userRole = (window as any)?.APP_SETTINGS?.user?.role_code || (window as any)?.APP_SETTINGS?.user?.role;
    const isQualityInspector = userRole === "quality_inspector" || userRole === "quality_checker" || userRole === "qc";

    // 获取项目状态（用于显示）
    const project = store.project;
    const task = store.task;

    // 加载项目配置：是否需要填写整改原因
    useEffect(() => {
      if (!isQualityCheckMode && !isQualityInspector) return;
      let projectId: number | null = null;
      if (typeof window !== "undefined") {
        const pathMatch = window.location.pathname.match(/\/projects\/(\d+)/);
        if (pathMatch?.[1]) projectId = Number.parseInt(pathMatch[1], 10);
      }
      if (!projectId) projectId = store.project?.id || (store.project as any)?.pk || null;
      if (!projectId) return;

      const api = (window as any)?.APP_SETTINGS?.hostname || "";
      fetch(`${api}/api/tasks-center/config/${projectId}/retrieve/`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.task_config?.require_reject_reason !== undefined) {
            setRequireRejectReason(data.task_config.require_reject_reason);
          } else if (data?.require_reject_reason !== undefined) {
            setRequireRejectReason(data.require_reject_reason);
          }
        })
        .catch(() => {});
    }, [isQualityCheckMode, isQualityInspector]);

    // 质检按钮可用性判断：必须基于 task.task_status 字段
    // 只有 task.task_status 为 "质检中" 或 "复检中" 时，按钮才可操作
    // 状态值现在直接使用中文，同时兼容旧的英文值

    // 从多个来源获取 task_status：
    // 1. 直接从 task.task_status（如果 TaskStore 支持）
    // 2. 从 task.source（JSON 字符串）中解析
    // 3. 从 DataManager 的 taskStore 中获取（如果可用）
    let taskStatus = (task as any)?.task_status;

    // 如果 taskStatus 不存在，尝试从 task.source 中解析
    if (!taskStatus && (task as any)?.source) {
      try {
        const sourceData = JSON.parse((task as any).source);
        taskStatus = sourceData?.task_status;
      } catch (e) {
        // 忽略解析错误
      }
    }

    // 如果还是不存在，尝试从 DataManager 的 taskStore 中获取
    if (!taskStatus && typeof window !== "undefined") {
      try {
        // 尝试从全局的 DataManager store 获取
        const datamanagerStore = (window as any)?.Htx?.SDK?.datamanager?.store;
        if (datamanagerStore?.taskStore?.selected) {
          const selectedTask = datamanagerStore.taskStore.selected;
          taskStatus = (selectedTask as any)?.task_status;

          // 如果还是没有，尝试从 source 中解析
          if (!taskStatus && (selectedTask as any)?.source) {
            try {
              const sourceData = JSON.parse((selectedTask as any).source);
              taskStatus = sourceData?.task_status;
            } catch (e) {
              // 忽略解析错误
            }
          }
        }
      } catch (e) {
        // 忽略错误
      }
    }

    // 如果 taskStatus 不存在，使用 useEffect 从 API 异步获取
    const [fetchedTaskStatus, setFetchedTaskStatus] = useState<string | null>(null);
    const taskId = task?.id || (task as any)?.pk;

    useEffect(() => {
      // 如果已经有 taskStatus，不需要从 API 获取
      if (taskStatus || !taskId) {
        setFetchedTaskStatus(null);
        return;
      }

      // 从 API 获取 task_status
      const fetchTaskStatus = async () => {
        try {
          const urlParams = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
          const taskParam = urlParams.get("task");
          const pathMatch = typeof window !== "undefined" ? window.location.pathname.match(/\/projects\/(\d+)/) : null;
          const currentProjectId = pathMatch ? pathMatch[1] : null;
          const currentTaskId = taskParam || taskId;

          if (currentTaskId && currentProjectId) {
            const api = (window as any)?.APP_SETTINGS?.hostname || "";
            const response = await fetch(`${api}/api/tasks/${currentTaskId}/?project=${currentProjectId}`, {
              method: "GET",
              headers: {
                "Content-Type": "application/json",
              },
              credentials: "include",
            });

            if (response.ok) {
              const taskData = await response.json();
              const status = taskData?.task_status;
              if (status) {
                setFetchedTaskStatus(status);
                // 同时更新 task 对象（如果可能）
                if (task && status) {
                  try {
                    // 尝试多种方式更新 task 对象
                    (task as any).task_status = status;
                    // 如果 task 有 update 方法，调用它
                    if (typeof (task as any).update === "function") {
                      (task as any).update({ task_status: status });
                    }
                    // 如果 task 是 MobX 对象，尝试使用 set
                    if (typeof (task as any).set === "function") {
                      (task as any).set({ task_status: status });
                    }
                  } catch (e) {
                    console.warn("[Controls] 更新 task 对象失败:", e);
                  }
                }
              }
            }
          }
        } catch (error) {
          console.error("[Controls] Failed to fetch task_status from API:", error);
        }
      };

      fetchTaskStatus();
    }, [taskId, taskStatus, task]);

    // 当 fetchedTaskStatus 更新时，同步更新 task 对象
    useEffect(() => {
      if (fetchedTaskStatus && task && !taskStatus) {
        try {
          // 尝试多种方式更新 task 对象
          (task as any).task_status = fetchedTaskStatus;
          // 如果 task 有 update 方法，调用它
          if (typeof (task as any).update === "function") {
            (task as any).update({ task_status: fetchedTaskStatus });
          }
          // 如果 task 是 MobX 对象，尝试使用 set
          if (typeof (task as any).set === "function") {
            (task as any).set({ task_status: fetchedTaskStatus });
          }
          console.log("[Controls] 已更新 task 对象的 task_status:", fetchedTaskStatus);
        } catch (e) {
          console.warn("[Controls] 更新 task 对象失败:", e);
        }
      }
    }, [fetchedTaskStatus, task, taskStatus]);

    // 重新从 task 对象读取 task_status（可能已经被更新）
    // 这样可以确保 taskStatus 反映最新的值
    const currentTaskStatus = (task as any)?.task_status || taskStatus;

    // 使用获取到的状态（优先使用从 task 对象读取的，其次使用从 API 获取的）
    const finalTaskStatus = currentTaskStatus || fetchedTaskStatus;

    // 更新 taskStatus 为最终获取到的值（用于调试和显示）
    const effectiveTaskStatus = finalTaskStatus;

    const projectState =
      (project as any)?.project_status ||
      (project as any)?.state ||
      (project as any)?.current_state ||
      (project as any)?._current_state;
    // 使用最终状态
    const currentState = finalTaskStatus;

    // 质检中/复检中状态列表（支持中文和英文状态值）
    const allowedTaskStatuses = [
      // 中文状态值（新系统使用）
      "质检中",
      "复检中",
      // 英文状态值（兼容旧数据）
      "QUALITY_CHECKING",
      "RECHECK",
      // 兼容小写和混合大小写
      "quality_checking",
      "recheck",
      "QualityChecking",
      "Recheck",
    ];

    // 判断状态是否为质检中或复检中
    const statusToCheck = finalTaskStatus;

    // 状态匹配函数：更健壮的匹配逻辑
    const isStatusMatch = (statusValue: string | null | undefined, allowedStatuses: string[]): boolean => {
      if (!statusValue) return false;

      const statusStr = String(statusValue).trim();

      // 遍历允许的状态列表进行匹配
      for (const allowedStatus of allowedStatuses) {
        const allowedStr = String(allowedStatus).trim();

        // 精确匹配（中文状态需要精确匹配）
        if (statusStr === allowedStr) return true;

        // 对于英文值，忽略大小写匹配
        if (statusStr.toLowerCase() === allowedStr.toLowerCase()) return true;

        // 对于中文状态，也尝试忽略大小写（虽然中文通常不需要，但为了健壮性）
        // 检查是否包含关键字符
        if (statusStr.includes("质检") && allowedStr.includes("质检")) return true;
        if (statusStr.includes("复检") && allowedStr.includes("复检")) return true;
      }

      return false;
    };

    // 整任务处于审核/复检窗口时，允许对「待审核/待复核」子任务补充质检（与后端 quality_check_policy 一致）
    const supplementalProjectStatuses = ["审核中", "复核中", "复检中", "REVIEWING", "RECHECKING", "RECHECK"];
    const psNorm = String(projectState || "").trim();
    const projectAllowsSupplementalQc = supplementalProjectStatuses.some(
      (s) => psNorm === s || psNorm.toUpperCase() === s.toUpperCase(),
    );
    const supplementalTaskStatuses = ["审核中", "复核中", "REVIEWING", "RECHECKING"];
    const isSupplementalQcTask = isStatusMatch(statusToCheck, supplementalTaskStatuses);

    const isTaskInQualityCheckState =
      isStatusMatch(statusToCheck, allowedTaskStatuses) ||
      (projectAllowsSupplementalQc && isSupplementalQcTask);

    // 调试日志（始终输出，方便排查问题）
    console.log("[Controls] 状态检测:", {
      taskStatus: taskStatus, // 从 task 对象直接获取（初始值）
      currentTaskStatus: currentTaskStatus, // 重新从 task 对象读取（可能已更新）
      fetchedTaskStatus: fetchedTaskStatus, // 从 API 获取的状态
      finalTaskStatus: finalTaskStatus, // 最终使用的状态
      effectiveTaskStatus: effectiveTaskStatus, // 有效的状态值（用于显示）
      taskProjectStatus: (task as any)?.project_status,
      taskProjectState: (task as any)?.project_state,
      projectStatus: (project as any)?.project_status,
      projectState: (project as any)?.state,
      currentState, // 当前状态（等于 finalTaskStatus）
      statusToCheck, // 实际用于判断的状态值
      isTaskInQualityCheckState, // 基于状态的判断结果
      isQualityCheckMode,
      isQualityInspector,
      taskObject: task, // 完整的 task 对象，用于调试
      taskSource: (task as any)?.source ? "exists" : "missing", // 是否有 source 字段
      taskId: taskId, // 任务ID
      taskTaskStatus: (task as any)?.task_status, // task 对象当前的 task_status 值
    });

    // 使用状态来判断是否为质检中/复检中状态
    const isQualityChecking = isTaskInQualityCheckState;

    // 标注员可以操作的状态列表
    // 根据需求：
    // - "标注中"、"整改中"、"质检中"、"复检中" 状态允许标注员操作
    // - "标注中" 可以提交（会变为"质检中"）
    // - "整改中"、"质检中"、"复检中" 可以更新（"整改中"会变为"复检中"，其他状态不变）
    const allowedAnnotationStatuses = [
      // 中文状态值（新系统使用）
      "标注中",
      "整改中",
      "质检中",
      "复检中",
    ];

    // 判断状态是否为标注员可操作的状态（用于控制提交/更新按钮）
    const isTaskInAnnotationState = isStatusMatch(statusToCheck, allowedAnnotationStatuses);

    // 判断是否为"标注中"状态（用于决定显示"提交"还是"更新"按钮）
    const isAnnotatingStatus = isStatusMatch(statusToCheck, ["标注中"]);

    // 根据任务状态控制标注的可编辑性
    // 查看模式(view=1)：所有标注只读，不可操作
    // 标注员：在"标注中"、"整改中"、"质检中"、"复检中"状态时可以编辑
    // 质检员：只有在"质检中"或"复检中"状态时才能编辑
    // 其他状态：不允许编辑
    useEffect(() => {
      if (!annotation) return;

      // 查看模式：强制只读，标注框不可移动，按钮不展示
      if (isViewMode) {
        if (typeof annotation.setReadonly === "function") {
          annotation.setReadonly(true);
        }
        if (typeof annotation.setEditable === "function") {
          annotation.setEditable(false);
        }
        return;
      }

      const currentStatus = finalTaskStatus || statusToCheck;
      if (!currentStatus) {
        // 如果状态未知，保持当前的可编辑性，不修改
        return;
      }

      // 在 useEffect 内部重新计算状态判断，确保使用最新的状态值
      const ps = String(
        (project as any)?.project_status ||
          (project as any)?.state ||
          (project as any)?.current_state ||
          (project as any)?._current_state ||
          "",
      ).trim();
      const pSup = supplementalProjectStatuses.some(
        (s) => ps === s || ps.toUpperCase() === s.toUpperCase(),
      );
      const tSup = isStatusMatch(currentStatus, supplementalTaskStatuses);
      const currentIsQualityChecking =
        isStatusMatch(currentStatus, allowedTaskStatuses) || (pSup && tSup);
      const currentIsTaskInAnnotationState = isStatusMatch(currentStatus, allowedAnnotationStatuses);

      // 判断当前用户是否可以编辑
      let shouldBeEditable = false;

      if (isQualityCheckMode || isQualityInspector) {
        // 质检员：只有在"质检中"或"复检中"状态时才能编辑
        shouldBeEditable = currentIsQualityChecking;
      } else {
        // 标注员：只有在"标注中"或"整改中"状态时才能编辑
        shouldBeEditable = currentIsTaskInAnnotationState;
      }

      // 根据判断结果设置 annotation 的可编辑性
      // 使用 setReadonly 来控制，因为 readonly 的优先级更高
      if (typeof annotation.setReadonly === "function") {
        annotation.setReadonly(!shouldBeEditable);
      }

      // 同时设置 editable 属性（双重保险）
      if (typeof annotation.setEditable === "function") {
        annotation.setEditable(shouldBeEditable);
      }

      // 调试日志
      console.log("[Controls] 设置标注可编辑性:", {
        currentStatus,
        isQualityCheckMode,
        isQualityInspector,
        currentIsQualityChecking,
        currentIsTaskInAnnotationState,
        shouldBeEditable,
        annotationEditable: annotation.editable,
        annotationReadonly: annotation.readonly,
      });
    }, [
      finalTaskStatus,
      statusToCheck,
      isViewMode,
      isQualityCheckMode,
      isQualityInspector,
      annotation,
      allowedTaskStatuses,
      allowedAnnotationStatuses,
      supplementalProjectStatuses,
      supplementalTaskStatuses,
      project,
    ]);

    // 调试日志（始终输出，方便排查问题）
    console.log("[Controls] 质检状态判断:", {
      taskStatus: taskStatus, // 从 task 对象获取的状态
      finalTaskStatus: finalTaskStatus, // 最终使用的状态
      effectiveTaskStatus: effectiveTaskStatus, // 有效的状态值
      currentState, // 当前状态
      statusToCheck, // 用于判断的状态值
      isQualityChecking, // 是否为质检中/复检中
      allowedTaskStatuses, // 允许的状态列表
      isTaskInQualityCheckState, // 状态匹配结果
      isTaskInAnnotationState, // 是否为标注中/整改中
    });

    // 检测是否有修改（用于判断是否显示"修改接受"）
    // 在质检模式下，检测质检员是否修改了标注结果（相对于原始标注）
    // 检测方式（按优先级）：
    // 1. history.canUndo - 如果有可撤销的操作，说明当前标注与原始标注有差异（最可靠）
    // 2. annotation.draftId - 如果有草稿ID，说明有未提交的修改
    // 3. annotation.versions?.draft - 草稿标记
    // 注意：不使用 annotation.results 或 annotation.pk 来判断，因为这些只是表示有标注结果，不代表有修改
    const hasHistoryChanges = history?.canUndo === true;
    const hasLocalUpdate = annotation?.localUpdate === true;
    const hasDraftId = annotation.draftId !== null && annotation.draftId !== undefined && annotation.draftId !== "";
    const hasDraftVersion = annotation.versions?.draft === true;

    // 在质检模式下，检测是否有修改
    // 优先使用 history.canUndo，因为它最准确地反映是否有编辑操作
    // 如果有草稿，也可能表示有修改，但需要谨慎判断（草稿可能是加载时的状态）
    const hasChanges = hasHistoryChanges || hasLocalUpdate || (hasDraftId && !annotation.pk) || hasDraftVersion;

    // 调试日志（开发环境，仅在质检模式下输出）
    if (
      typeof window !== "undefined" &&
      process.env.NODE_ENV === "development" &&
      (isQualityCheckMode || isQualityInspector)
    ) {
      console.log("[Controls] 修改检测:", {
        hasHistoryChanges,
        hasLocalUpdate,
        hasDraftId,
        hasDraftVersion,
        hasChanges,
        canUndo: history?.canUndo,
        draftId: annotation.draftId,
        draftVersion: annotation.versions?.draft,
        annotationPk: annotation.pk,
        annotationId: annotation.id,
        resultsLength: annotation.results?.length,
        userGenerate: annotation.userGenerate,
        sentUserGenerate: annotation.sentUserGenerate,
      });
    }

    // 质检操作状态
    const [qualityCheckProcessing, setQualityCheckProcessing] = useState(false);

    /** Check all things related to comments and then call the action if all is good */
    const handleActionWithComments = useCallback(
      async (e: React.MouseEvent, callback: () => any, errorMessage: string) => {
        const { addedCommentThisSession, currentComment, commentFormSubmit } = store.commentStore;
        const comment = currentComment[annotation.id];
        // accept both old and new comment formats
        const commentText = (comment?.text ?? comment)?.trim();

        if (isInProgress) return;
        setIsInProgress(true);

        const selected = store.annotationStore?.selected;

        if (addedCommentThisSession) {
          selected?.submissionInProgress();
          callback();
        } else if (commentText) {
          e.preventDefault();
          selected?.submissionInProgress();
          await commentFormSubmit();
          callback();
        } else {
          store.commentStore.setTooltipMessage(errorMessage || "请先输入评论");
        }
        setIsInProgress(false);
      },
      [
        store.rejectAnnotation,
        store.skipTask,
        store.commentStore.currentComment,
        store.commentStore.commentFormSubmit,
        store.commentStore.addedCommentThisSession,
        isInProgress,
      ],
    );

    if (annotation.isNonEditableDraft) return <></>;

    // 处理质检操作
    const handleQualityCheckAction = useCallback(
      async (action: "approve" | "reject", rejectReasonText?: string) => {
        // 调试日志：记录函数被调用
        console.log("[handleQualityCheckAction] 函数被调用:", {
          action,
          qualityCheckProcessing,
          isQualityChecking,
          isQualityCheckMode,
          isQualityInspector,
        });

        // 检查是否正在处理中
        if (qualityCheckProcessing) {
          console.log("[handleQualityCheckAction] 正在处理中，忽略本次点击");
          return;
        }

        // 必须检查 task.task_status，只有为 QUALITY_CHECKING 或 RECHECK 时才允许操作
        // 即使是在质检模式下（quality_check=1），也需要检查状态
        if (!isQualityChecking) {
          console.log("[handleQualityCheckAction] task.task_status 不是质检中或复检中，不允许操作", {
            taskStatus: (store.task as any)?.task_status,
            isQualityChecking,
            currentState,
          });
          return;
        }

        // 从多个来源获取任务ID和项目ID
        let taskId: number | null = null;
        let projectId: number | null = null;

        // 1. 尝试从URL参数获取任务ID
        if (typeof window !== "undefined") {
          const urlParams = new URLSearchParams(window.location.search);
          const taskParam = urlParams.get("task");
          if (taskParam) {
            taskId = Number.parseInt(taskParam, 10);
          }

          // 2. 尝试从URL路径获取项目ID（/projects/3/data -> 3）
          const pathMatch = window.location.pathname.match(/\/projects\/(\d+)/);
          if (pathMatch && pathMatch[1]) {
            projectId = Number.parseInt(pathMatch[1], 10);
          }
        }

        // 3. 如果URL中没有，尝试从store获取
        if (!taskId) {
          taskId = store.task?.id || (store.task as any)?.pk || null;
        }
        if (!projectId) {
          projectId = store.project?.id || (store.project as any)?.pk || project?.id || (project as any)?.pk || null;
        }

        // 调试日志
        console.log("Quality check action:", {
          action,
          taskId,
          projectId,
          taskFromStore: store.task,
          projectFromStore: store.project,
          projectFromVar: project,
          url: typeof window !== "undefined" ? window.location.href : "N/A",
        });

        if (!taskId || !projectId) {
          console.error("无法获取任务或项目信息", {
            taskId,
            projectId,
            task: store.task,
            project: store.project,
            projectVar: project,
          });
          alert(`无法获取任务或项目信息。任务ID: ${taskId || "未找到"}, 项目ID: ${projectId || "未找到"}`);
          return;
        }

        // 如果是接受操作，检查是否有修改
        const isApproveAction = action === "approve";
        const hasModification = isApproveAction && hasChanges;

        // 如果接受且有修改，需要先保存标注结果，然后调用质检接口
        // 对于"修改接受"，需要先提交质检员的标注结果（update掉标注员的标注结果），然后再调用质检接口
        if (isApproveAction && hasModification) {
          // 先保存标注结果（这会更新标注员的标注结果）
          setQualityCheckProcessing(true); // 先设置处理中状态，避免重复点击

          try {
            const selected = store.annotationStore?.selected;
            if (!selected) {
              throw new Error("无法获取当前标注");
            }

            selected.submissionInProgress();

            // 先提交注释（如果有）
            await store.commentStore.commentFormSubmit();

            // 判断应该使用 submitAnnotation 还是 updateAnnotation
            // 如果标注已经存在（有pk），使用 updateAnnotation；否则使用 submitAnnotation
            const hasExistingAnnotation = selected.pk !== null && selected.pk !== undefined;
            const annotationExists = hasExistingAnnotation || annotation.userGenerate || annotation.sentUserGenerate;

            console.log("保存标注结果:", {
              hasExistingAnnotation,
              annotationExists,
              annotationPk: selected.pk,
              userGenerate: annotation.userGenerate,
              sentUserGenerate: annotation.sentUserGenerate,
              annotationId: annotation.id,
            });

            // 提交标注结果（这会覆盖原始标注）
            // 注意：这些方法可能返回 Promise 也可能不返回，需要处理两种情况
            if (annotationExists) {
              // 如果标注已存在，使用 updateAnnotation
              const updateResult = store.updateAnnotation();
              // 如果返回 Promise，等待它；否则等待一小段时间
              if (updateResult && typeof updateResult.then === "function") {
                await updateResult;
              } else {
                await new Promise((resolve) => setTimeout(resolve, 500));
              }
            } else {
              // 如果标注不存在，使用 submitAnnotation
              const submitResult = store.submitAnnotation();
              // 如果返回 Promise，等待它；否则等待一小段时间
              if (submitResult && typeof submitResult.then === "function") {
                await submitResult;
              } else {
                await new Promise((resolve) => setTimeout(resolve, 500));
              }
            }

            // 额外等待一小段时间确保后端处理完成并更新数据
            await new Promise((resolve) => setTimeout(resolve, 800));

            console.log("标注结果已保存，准备调用质检接口");
          } catch (error) {
            console.error("Failed to save annotation before quality check:", error);
            alert(`保存标注结果失败: ${error instanceof Error ? error.message : "未知错误"}，请稍后重试`);
            setQualityCheckProcessing(false);
            return;
          }
        } else {
          // 如果没有修改，直接设置处理中状态
          setQualityCheckProcessing(true);
        }
        try {
          const api = (window as any)?.APP_SETTINGS?.hostname || "";
          // 与当前页 URL 查询参数对齐（含 entry=data_list），供后端区分「数据列表指定样本」与队列分发
          const pageSearch =
            typeof window !== "undefined" && window.location.search ? window.location.search : "";
          const apiUrl = `${api}/api/tasks-center/${projectId}/files/${taskId}/quality-check/${pageSearch}`;

          console.log("Sending quality check request:", {
            url: apiUrl,
            action: action,
            hasModification,
            taskId,
            projectId,
          });

          // 根据是否有修改，设置正确的 action
          // 对于"修改接受"，后端需要知道这是修改后的接受
          const finalAction = hasModification ? "approve_with_modification" : action;

          const response = await fetch(apiUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            credentials: "include",
            body: JSON.stringify({
              action: finalAction,
              has_modification: hasModification,
              reject_reason: action === "reject" ? (rejectReasonText || "") : "",
            }),
          });

          console.log("Quality check response:", {
            ok: response.ok,
            status: response.status,
            statusText: response.statusText,
          });

          if (response.ok) {
            const data = await response.json();
            const actionText = action === "approve" ? (hasModification ? "修改接受" : "接受") : "驳回";
            console.log("质检操作成功:", {
              action: action,
              hasModification,
              actionText,
              data,
            });

            // 操作成功后，查询最新的任务信息并更新本地数据
            try {
              const urlParams = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
              const taskParam = urlParams.get("task");
              const pathMatch =
                typeof window !== "undefined" ? window.location.pathname.match(/\/projects\/(\d+)/) : null;
              const currentProjectId = pathMatch ? pathMatch[1] : null;
              const currentTaskId = taskParam || taskId;

              if (currentTaskId && currentProjectId) {
                const api = (window as any)?.APP_SETTINGS?.hostname || "";
                const taskResponse = await fetch(`${api}/api/tasks/${currentTaskId}/?project=${currentProjectId}`, {
                  method: "GET",
                  headers: {
                    "Content-Type": "application/json",
                  },
                  credentials: "include",
                });

                if (taskResponse.ok) {
                  const taskData = await taskResponse.json();
                  console.log("获取到最新任务信息:", taskData);

                  // 更新本地 task 对象
                  if (task && taskData) {
                    try {
                      // 更新 task_status
                      if (taskData.task_status !== undefined) {
                        (task as any).task_status = taskData.task_status;
                      }
                      // 更新其他可能变化的字段
                      if (taskData.quality_status !== undefined) {
                        (task as any).quality_status = taskData.quality_status;
                      }
                      // 如果 task 对象有更新方法，调用它
                      if (typeof (task as any).update === "function") {
                        (task as any).update(taskData);
                      }
                    } catch (e) {
                      console.warn("更新 task 对象失败:", e);
                    }
                  }

                  // 尝试更新 DataManager 的 taskStore（如果存在）
                  if (typeof window !== "undefined") {
                    try {
                      const datamanagerStore = (window as any)?.Htx?.SDK?.datamanager?.store;
                      if (datamanagerStore?.taskStore?.selected) {
                        const selectedTask = datamanagerStore.taskStore.selected;
                        if (taskData.task_status !== undefined) {
                          (selectedTask as any).task_status = taskData.task_status;
                        }
                        if (taskData.quality_status !== undefined) {
                          (selectedTask as any).quality_status = taskData.quality_status;
                        }
                        // 触发更新
                        if (datamanagerStore.taskStore.updateTask) {
                          datamanagerStore.taskStore.updateTask(currentTaskId, taskData);
                        }
                      }
                    } catch (e) {
                      console.warn("更新 DataManager taskStore 失败:", e);
                    }
                  }

                  console.log("任务状态已更新:", {
                    task_status: taskData.task_status,
                    quality_status: taskData.quality_status,
                  });
                }
              }
            } catch (error) {
              console.error("获取最新任务信息失败:", error);
              // 即使获取失败，也不影响操作成功的提示
            }

            // 队列入口（质检所有任务）：成功后自动拉取下一任务或显示质检完成页（抽样比例已满时无下一任务）。
            // 数据列表入口（entry=data_list）：指定样本查看/质检，不得走 next_task，否则比例已满时会误显示「队列中没有更多任务」。
            const isDataListEntry =
              typeof window !== "undefined" &&
              new URLSearchParams(window.location.search).get("entry") === "data_list";
            if (!isDataListEntry) {
              try {
                const env = getEnv(store);
                if (env?.events?.invoke) {
                  env.events.invoke("nextTask", undefined, undefined);
                }
              } catch (e) {
                console.warn("质检后跳转下一任务失败:", e);
              }
            }

            console.log(`${actionText}成功`, data.message);
          } else {
            const errorData = await response
              .json()
              .catch(() => ({ error: `HTTP ${response.status}: ${response.statusText}` }));
            console.error("Quality check error:", {
              status: response.status,
              statusText: response.statusText,
              errorData,
            });
            alert(errorData.error || errorData.message || `操作失败 (HTTP ${response.status})`);
          }
        } catch (error) {
          console.error("Quality check failed:", error);
          alert("操作失败，请稍后重试");
        } finally {
          setQualityCheckProcessing(false);
        }
      },
      [
        isQualityChecking,
        qualityCheckProcessing,
        store.task,
        store.project,
        project,
        hasChanges,
        annotation,
        history,
        task,
      ],
    );

    // 查看模式(view=1)：不展示任何操作按钮，仅由父级 BottomBar 展示子任务状态；标注已通过 useEffect 设为只读
    if (isViewMode) {
      return <div className={cn("controls").toClassName()} />;
    }

    // 如果是质检模式，显示质检按钮
    // 只有在 task.task_status 为"质检中"（QUALITY_CHECKING）或"复检中"（RECHECK）时，按钮才可操作
    // 其他状态时按钮灰化禁用
    if (isQualityCheckMode || isQualityInspector) {
      // 按钮禁用条件：
      // 1. 必须检查 task.task_status，只有为"质检中"或"复检中"时才允许操作
      // 2. 正在处理中时禁用（避免重复点击）
      // 注意：在质检中/复检中状态下，按钮应该可以操作，不检查 annotationEditable 等其他条件
      // 因为质检员需要能够接受或驳回标注，即使标注本身不可编辑
      const buttonsDisabled = !isQualityChecking || qualityCheckProcessing;
      const acceptButtonText = hasChanges ? "修改接受" : "接受";

      // 调试日志（始终输出，方便排查问题）
      console.log("[Controls] 质检按钮状态:", {
        isQualityCheckMode,
        isQualityInspector,
        isQualityChecking,
        taskStatus: taskStatus, // 从 task 对象获取的状态
        finalTaskStatus: finalTaskStatus, // 最终使用的状态
        effectiveTaskStatus: effectiveTaskStatus, // 有效的状态值
        qualityCheckProcessing,
        disabled,
        buttonsDisabled,
        currentState,
        hasChanges,
        acceptButtonText,
        annotationEditable,
        submitDisabled,
        isInProgress,
      });

      buttons.push(
        <Button
          key="quality-reject"
          variant="negative"
          look="outlined"
          className="w-[150px]"
          disabled={buttonsDisabled}
          onClick={(e) => {
            console.log("[Button] 驳回按钮被点击", {
              buttonsDisabled,
              isQualityChecking,
              currentState,
              isQualityCheckMode,
              isQualityInspector,
              event: e,
            });
            // 即使按钮被禁用，也尝试执行（用于调试）
            if (buttonsDisabled) {
              console.warn("[Button] 驳回按钮被禁用，但仍然尝试执行", {
                taskStatus: taskStatus,
                finalTaskStatus: finalTaskStatus,
                effectiveTaskStatus: effectiveTaskStatus,
                isQualityChecking,
                qualityCheckProcessing,
                disabled,
              });
              return;
            }
            if (requireRejectReason) {
              setRejectReason("");
              setShowRejectModal(true);
            } else {
              handleQualityCheckAction("reject").catch((error) => {
                console.error("[Button] 驳回操作失败:", error);
              });
            }
          }}
          tooltip={
            buttonsDisabled
              ? isQualityChecking
                ? "当前不允许驳回"
                : `当前状态不允许驳回 (状态: ${effectiveTaskStatus || currentState || "未知"})`
              : "驳回当前标注"
          }
        >
          驳回
        </Button>,
      );

      buttons.push(
        <Button
          key="quality-approve"
          variant="primary"
          className="w-[150px]"
          disabled={buttonsDisabled}
          onClick={(e) => {
            console.log("[Button] 接受/修改接受按钮被点击", {
              buttonsDisabled,
              isQualityChecking,
              currentState,
              hasChanges,
              acceptButtonText,
              isQualityCheckMode,
              isQualityInspector,
              event: e,
            });
            // 即使按钮被禁用，也尝试执行（用于调试）
            if (buttonsDisabled) {
              console.warn("[Button] 接受按钮被禁用，但仍然尝试执行", {
                taskStatus: taskStatus,
                finalTaskStatus: finalTaskStatus,
                effectiveTaskStatus: effectiveTaskStatus,
                isQualityChecking,
                qualityCheckProcessing,
                disabled,
              });
              return;
            }
            handleQualityCheckAction("approve").catch((error) => {
              console.error("[Button] 接受操作失败:", error);
            });
          }}
          tooltip={
            buttonsDisabled
              ? isQualityChecking
                ? "当前不允许接受"
                : `当前状态不允许接受 (状态: ${effectiveTaskStatus || currentState || "未知"})`
              : hasChanges
                ? "接受修改后的标注结果"
                : "接受当前标注"
          }
        >
          {acceptButtonText}
        </Button>,
      );

      return (
        <div className={cn("controls").toClassName()}>
          {buttons}
          {showRejectModal && (
            <div
              style={{
                position: "fixed",
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor: "rgba(0,0,0,0.5)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                zIndex: 10000,
              }}
              onClick={(e) => {
                if (e.target === e.currentTarget) setShowRejectModal(false);
              }}
            >
              <div
                style={{
                  backgroundColor: "#fff",
                  borderRadius: 8,
                  padding: "24px",
                  width: 480,
                  maxWidth: "90vw",
                  boxShadow: "0 4px 24px rgba(0,0,0,0.15)",
                }}
              >
                <h3 style={{ margin: "0 0 16px 0", fontSize: 16, fontWeight: 600 }}>填写整改原因</h3>
                <textarea
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="请输入驳回原因，说明需要整改的问题..."
                  style={{
                    width: "100%",
                    minHeight: 120,
                    padding: "8px 12px",
                    border: "1px solid #d9d9d9",
                    borderRadius: 6,
                    fontSize: 14,
                    resize: "vertical",
                    boxSizing: "border-box",
                    outline: "none",
                  }}
                  onFocus={(e) => (e.target.style.borderColor = "#1890ff")}
                  onBlur={(e) => (e.target.style.borderColor = "#d9d9d9")}
                />
                {rejectReason.trim().length > 0 && rejectReason.trim().length < 10 && (
                  <div style={{ color: "#dd0000", fontSize: 12, marginTop: 4 }}>整改原因不少于10个字符</div>
                )}
                <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
                  <button
                    type="button"
                    onClick={() => setShowRejectModal(false)}
                    style={{
                      padding: "6px 16px",
                      border: "1px solid #d9d9d9",
                      borderRadius: 6,
                      background: "#fff",
                      cursor: "pointer",
                      fontSize: 14,
                    }}
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    disabled={rejectReason.trim().length < 10}
                    onClick={() => {
                      setShowRejectModal(false);
                      handleQualityCheckAction("reject", rejectReason.trim()).catch((error) => {
                        console.error("[Modal] 驳回操作失败:", error);
                      });
                    }}
                    style={{
                      padding: "6px 16px",
                      border: "none",
                      borderRadius: 6,
                      background: rejectReason.trim().length >= 10 ? "#dd0000" : "#ccc",
                      color: "#fff",
                      cursor: rejectReason.trim().length >= 10 ? "pointer" : "not-allowed",
                      fontSize: 14,
                    }}
                  >
                    确认驳回
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      );
    }

    const buttonsBefore = customButtons.get("_before");
    const buttonsReplacement = customButtons.get("_replace");
    const firstToRender = buttonsReplacement ?? buttonsBefore;

    // either we render _before buttons and then the rest, or we render only _replace buttons
    if (firstToRender) {
      const allButtons = toArray(firstToRender);
      for (const customButton of allButtons) {
        // @todo make a list of all internal buttons and use them here to mix custom buttons with internal ones
        // string buttons is a way to render internal buttons
        if (typeof customButton === "string") {
          if (customButton === "accept") {
            // just an example of internal button usage
            // @todo move buttons to separate components
            buttons.push(<AcceptButton key={customButton} disabled={disabled} history={history} store={store} />);
          }
        } else {
          buttons.push(
            <ControlButton
              key={customButton.name}
              disabled={disabled}
              button={customButton}
              onClick={() => store.handleCustomButton?.(customButton)}
            />,
          );
        }
      }
    }

    if (buttonsReplacement) {
      return <div className={cn("controls").toClassName()}>{buttons}</div>;
    }

    if (isReview) {
      const customRejectButtons = toArray(customButtons.get("reject"));
      const hasCustomReject = customRejectButtons.length > 0;
      const originalRejectButton = RejectButtonDefinition;

      // @todo implement reuse of internal buttons later (they are set as strings)
      const rejectButtons: CustomButtonType[] = hasCustomReject
        ? customRejectButtons.filter((button) => typeof button !== "string")
        : [originalRejectButton];

      rejectButtons.forEach((button) => {
        const action = hasCustomReject ? () => store.handleCustomButton?.(button) : () => store.rejectAnnotation({});

        const onReject = async (e: React.MouseEvent) => {
          const selected = store.annotationStore?.selected;

          if (store.hasInterface("comments:reject")) {
            handleActionWithComments(e, action, "驳回前请先输入评论");
          } else {
            selected?.submissionInProgress();
            await store.commentStore.commentFormSubmit();
            action();
          }
        };

        buttons.push(<ControlButton key={button.name} button={button} disabled={disabled} onClick={onReject} />);
      });
      buttons.push(<AcceptButton key="review-accept" disabled={disabled} history={history} store={store} />);
    } else if (annotation.skipped) {
      buttons.push(
        <div className={cn("controls").elem("skipped-info").toClassName()} key="skipped">
          <IconBan /> 已跳过
        </div>,
      );
      buttons.push(<UnskipButton key="unskip" disabled={disabled} store={store} />);
    } else {
      if (store.hasInterface("skip")) {
        const onSkipWithComment = (e: React.MouseEvent, action: () => any) => {
          handleActionWithComments(e, action, "跳过前请先输入评论");
        };

        buttons.push(<SkipButton key="skip" disabled={disabled} store={store} onSkipWithComment={onSkipWithComment} />);
      }

      // 在标注模式下，只有当 task_status 为 "标注中"、"整改中"、"质检中"、"复检中" 时，才允许提交/更新
      // 如果状态不是这些，禁用提交/更新按钮
      const annotationStatusDisabled = !isTaskInAnnotationState;

      const isDisabled = disabled || submitDisabled || annotationStatusDisabled;

      const useExitOption = !isDisabled && isNotQuickView;

      const SubmitOption = ({
        isUpdate,
        onClickMethod,
      }: {
        isUpdate: boolean;
        onClickMethod: () => any;
      }) => {
        return (
          <div className="p-tighter rounded">
            <Button
              name="submit-option"
              look="string"
              size="small"
              className="w-[150px]"
              onClick={async (event) => {
                event.preventDefault();

                const selected = store.annotationStore?.selected;

                selected?.submissionInProgress();

                if ("URLSearchParams" in window) {
                  const searchParams = new URLSearchParams(window.location.search);

                  searchParams.set("exitStream", "true");
                  const newRelativePathQuery = `${window.location.pathname}?${searchParams.toString()}`;

                  window.history.pushState(null, "", newRelativePathQuery);
                }

                await store.commentStore.commentFormSubmit();
                onClickMethod();
              }}
            >
              {`${isUpdate ? "更新" : "提交"}和退出`}
            </Button>
          </div>
        );
      };

      if (userGenerate || (store.explore && !userGenerate && store.hasInterface("submit"))) {
        // 根据不同的禁用原因显示不同的提示
        let title = "保存结果: [ Ctrl+Enter ]";
        if (submitDisabled) {
          title = "此项目不允许空标注";
        } else if (annotationStatusDisabled) {
          title = `当前状态不允许提交 (状态: ${effectiveTaskStatus || currentState || "未知"})`;
        }

        buttons.push(
          <ButtonTooltip key="submit" title={title}>
            <div className={cn("controls").elem("tooltip-wrapper").toClassName()}>
              <ButtonGroup>
                <Button
                  aria-label="提交当前标注"
                  name="submit"
                  className="w-[150px]"
                  disabled={isDisabled}
                  onClick={async (event) => {
                    if ((event.target as HTMLButtonElement).classList.contains(dropdownTrigger)) return;
                    const selected = store.annotationStore?.selected;

                    selected?.submissionInProgress();
                    await store.commentStore.commentFormSubmit();
                    store.submitAnnotation();
                  }}
                >
                  提交
                </Button>
                {useExitOption ? (
                  <Dropdown.Trigger
                    alignment="top-right"
                    content={
                      <div className="p-tight bg-neutral-surface">
                        <SubmitOption onClickMethod={store.submitAnnotation} isUpdate={false} />
                      </div>
                    }
                  >
                    <Button disabled={isDisabled} aria-label="提交标注">
                      <IconChevronDown />
                    </Button>
                  </Dropdown.Trigger>
                ) : null}
              </ButtonGroup>
            </div>
          </ButtonTooltip>,
        );
      } else if ((userGenerate && sentUserGenerate) || (!userGenerate && store.hasInterface("update"))) {
        const isUpdate = Boolean(isFF(FF_REVIEWER_FLOW) || sentUserGenerate || versions.result);
        // no changes were made over previously submitted version — no drafts, no pending changes
        const noChanges = isFF(FF_REVIEWER_FLOW) && !history.canUndo && !annotation.draftId && !annotation.localUpdate;
        const isUpdateDisabled = isDisabled || noChanges;

        // 根据不同的禁用原因显示不同的提示
        let updateTitle = "更新任务: [ Ctrl+Enter ]";
        if (noChanges) {
          updateTitle = "没有更改";
        } else if (annotationStatusDisabled) {
          updateTitle = `当前状态不允许更新 (状态: ${effectiveTaskStatus || currentState || "未知"})`;
        }

        const button = (
          <ButtonTooltip key="update" title={updateTitle}>
            <ButtonGroup>
              <Button
                aria-label="提交标注"
                name="submit"
                className="w-[150px]"
                disabled={isUpdateDisabled}
                onClick={async (event) => {
                  if ((event.target as HTMLButtonElement).classList.contains(dropdownTrigger)) return;
                  const selected = store.annotationStore?.selected;

                  selected?.submissionInProgress();
                  await store.commentStore.commentFormSubmit();
                  store.updateAnnotation();
                }}
              >
                {isUpdate ? "更新" : "提交"}
              </Button>
              {useExitOption ? (
                <Dropdown.Trigger
                  alignment="top-right"
                  content={<SubmitOption onClickMethod={store.updateAnnotation} isUpdate={isUpdate} />}
                >
                  <Button disabled={isUpdateDisabled} aria-label="更新标注">
                    <IconChevronDown />
                  </Button>
                </Dropdown.Trigger>
              ) : null}
            </ButtonGroup>
          </ButtonTooltip>
        );

        buttons.push(button);
      }
    }

    return <div className={cn("controls").toClassName()}>{buttons}</div>;
  }),
);
