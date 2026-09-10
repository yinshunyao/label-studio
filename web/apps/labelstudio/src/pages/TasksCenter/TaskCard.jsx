import React, { useRef, useState } from "react";
import { Button, useToast, ToastType, Tooltip, IconFileCopy } from "@humansignal/ui";
import { IconPieChart, IconSettings } from "@humansignal/icons";
import { confirm } from "@humansignal/ui/lib/modal";
import { cn } from "../../utils/bem";
import { ApiContext } from "../../providers/ApiProvider";
import { translateAnnotationTemplateDisplayToZh, translateTemplateTitleToZh } from "./templateLocalization";
import { TaskStatsPopover, useStatsHover } from "./TaskStatsPopover";

/**
 * 任务卡片组件
 * 根据不同用户角色显示不同的任务信息和操作按钮
 */
export const TaskCard = ({ task, userRole, onConfigTask, onTaskStart, onTaskDeleted, onTaskCloned }) => {
  const api = React.useContext(ApiContext);
  const toast = useToast();
  const [starting, setStarting] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [cloning, setCloning] = useState(false);
  const statsBtnRef = useRef(null);
  const { open: statsOpen, onKeepOpen: onStatsKeepOpen, onRequestClose: onStatsClose } = useStatsHover();

  // 获取任务状态
  const taskState = task.project_status || task.state || "草稿";
  const isDraft = taskState === "草稿" || taskState === "CREATED";

  // 判断是否为管理员、超级管理员或项目管理员（任务卡片管理操作）
  const isAdmin = userRole === "admin" || userRole === "super_admin" || userRole === "general_admin";

  // 任务类型显示
  const taskType = task.task_type || "标注任务";
  const templateName =
    task.template_name || task.task_config?.template_name || task.task_config?.template_id || task.template_id || "-";
  const rawDisplay = task.annotation_template_display || `${taskType}/${templateName || "-"}`;
  const annotationTemplateDisplay =
    task.annotation_template_display != null
      ? translateAnnotationTemplateDisplayToZh(rawDisplay)
      : `${taskType}/${translateTemplateTitleToZh(templateName || "-")}`;

  // 进度信息
  const annotationProgress = Number(task.annotation_progress ?? 0); // 已标注的子任务数
  const qualityProgress = Number(task.quality_progress ?? 0); // 已质检的子任务数
  const totalTasks = Number(task.total_tasks ?? task.task_number ?? 0); // 总子任务数
  const qualityScore = task.quality_score; // 质量分数（未启动质检为 null/undefined）
  const minQualityScore = task.min_quality_score; // 最低质量分数
  const showQualityScore = qualityProgress > 0 && qualityScore != null;
  const qualityScorePass = showQualityScore && (minQualityScore == null || qualityScore >= minQualityScore);

  // 渲染右上角配置/克隆按钮
  const renderTopRightButtons = () => {
    // 草稿状态且是管理员：可以编辑，其他情况：只读
    const readOnly = !(isDraft && isAdmin);

    return (
      <>
        {isAdmin && (
          <Tooltip title="克隆">
            <Button
              onClick={async (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (cloning) return;
                setCloning(true);
                try {
                  const result = await api.callApi("tasks-center-clone", {
                    params: { pk: task.id },
                    suppressError: true,
                  });
                  if (result?.error) {
                    const errorMessage = result?.response?.error || result?.error || "克隆任务失败，请稍后重试";
                    toast?.show({
                      message: errorMessage,
                      type: ToastType.error,
                      duration: 5000,
                    });
                  } else {
                    toast?.show({
                      message: "任务克隆成功，已创建草稿",
                      type: ToastType.success,
                      duration: 3000,
                    });
                    onTaskCloned?.();
                  }
                } catch (error) {
                  console.error("克隆任务失败:", error);
                  const errorMessage = error?.response?.error || error?.error || "克隆任务失败，请稍后重试";
                  toast?.show({
                    message: errorMessage,
                    type: ToastType.error,
                    duration: 5000,
                  });
                } finally {
                  setCloning(false);
                }
              }}
              size="small"
              variant="neutral"
              look="string"
              className={cn("task-card").elem("config-btn").toClassName()}
              style={{
                position: "absolute",
                top: "12px",
                right: "12px",
                padding: "4px",
                minWidth: "auto",
                width: "24px",
                height: "24px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
              disabled={cloning}
              aria-label="克隆"
            >
              <IconFileCopy />
            </Button>
          </Tooltip>
        )}
        <Tooltip title="配置">
          <Button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onConfigTask?.(task.id, readOnly);
            }}
            size="small"
            variant="neutral"
            look="string"
            className={cn("task-card").elem("config-btn").toClassName()}
            style={{
              position: "absolute",
              top: "12px",
              right: isAdmin ? "44px" : "12px",
              padding: "4px",
              minWidth: "auto",
              width: "24px",
              height: "24px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
            aria-label="配置"
          >
            <IconSettings />
          </Button>
        </Tooltip>
        <span
          ref={statsBtnRef}
          onMouseEnter={onStatsKeepOpen}
          onMouseLeave={onStatsClose}
          style={{
            position: "absolute",
            top: "12px",
            right: isAdmin ? "76px" : "44px",
          }}
        >
          <Button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            size="small"
            variant="neutral"
            look="string"
            className={cn("task-card").elem("config-btn").toClassName()}
            style={{
              padding: "4px",
              minWidth: "auto",
              width: "24px",
              height: "24px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
            aria-label="统计"
            title="统计"
          >
            <IconPieChart />
          </Button>
        </span>
        <TaskStatsPopover
          taskId={task.id}
          anchorRef={statsBtnRef}
          open={statsOpen}
          onKeepOpen={onStatsKeepOpen}
          onRequestClose={onStatsClose}
        />
      </>
    );
  };

  // 通用任务信息展示
  const renderTaskInfo = () => {
    return (
      <div className={cn("task-card").elem("body").toClassName()}>
        <div className={cn("task-card").elem("info-item").toClassName()}>
          <span className={cn("task-card").elem("label").toClassName()}>任务名称：</span>
          <span>{task.title || "未命名任务"}</span>
        </div>
        <div className={cn("task-card").elem("info-item").toClassName()}>
          <span className={cn("task-card").elem("label").toClassName()}>任务类型：</span>
          <span>{taskType}</span>
        </div>
        <div className={cn("task-card").elem("info-item").toClassName()}>
          <span className={cn("task-card").elem("label").toClassName()}>标注模板：</span>
          <span>{annotationTemplateDisplay}</span>
        </div>
        <div className={cn("task-card").elem("info-item").toClassName()}>
          <span className={cn("task-card").elem("label").toClassName()}>关联数据源：</span>
          <span>{task.data_source_name || task.dataset_name || "未关联"}</span>
        </div>
        <div className={cn("task-card").elem("info-item").toClassName()}>
          <span className={cn("task-card").elem("label").toClassName()}>数据结构：</span>
          <span>{task.data_structure_display || "-"}</span>
        </div>
        <div className={cn("task-card").elem("info-item").toClassName()}>
          <span className={cn("task-card").elem("label").toClassName()}>标注进度：</span>
          <span>
            {annotationProgress} / {totalTasks}
          </span>
        </div>
        <div className={cn("task-card").elem("info-item").toClassName()}>
          <span className={cn("task-card").elem("label").toClassName()}>质检进度：</span>
          <span>
            {qualityProgress} / {totalTasks}
          </span>
        </div>
        <div className={cn("task-card").elem("info-item").toClassName()}>
          <span className={cn("task-card").elem("label").toClassName()}>状态：</span>
          <span className={cn("task-card").elem("status").toClassName()}>{taskState}</span>
        </div>
      </div>
    );
  };

  // 管理员/超级管理员操作栏
  const renderAdminActions = () => {
    const isAnnotatingLikeState =
      taskState === "标注中" ||
      taskState === "ANNOTATING" ||
      taskState === "整改中" ||
      taskState === "CORRECTION";
    const canAdminSubmit = isAnnotatingLikeState && annotationProgress > 0;

    // 报告按钮显示条件：审核中、复核中、已完成
    const canShowReport =
      taskState === "审核中" ||
      taskState === "复核中" ||
      taskState === "已完成" ||
      taskState === "REVIEWING" ||
      taskState === "RECHECKING" ||
      taskState === "COMPLETED";

    return (
      <div className={cn("task-card").elem("actions").toClassName()}>
        {/* 启动/重置按钮 */}
        {isDraft ? (
          <>
            <Button
              onClick={async (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (starting) return;
                setStarting(true);
                try {
                  const result = await api.callApi("tasks-center-start", {
                    params: { pk: task.id },
                    suppressError: true,
                  });
                  if (result?.error) {
                    const errorMessage = result?.response?.error || result?.error || "启动任务失败，请稍后重试";
                    toast?.show({
                      message: errorMessage,
                      type: ToastType.error,
                      duration: 5000,
                    });
                  } else if (result) {
                    const startup = result?.model_service_startup || result?.response?.model_service_startup;
                    const phaseLabel = startup?.startup_phase_label || startup?.startup_message;
                    if (phaseLabel) {
                      toast?.show({
                        message: `任务启动中；小模型：${phaseLabel}`,
                        type: ToastType.info,
                        duration: 6000,
                      });
                    }
                    if (onTaskStart) {
                      onTaskStart(task.id);
                    }
                  }
                } catch (error) {
                  console.error("启动任务失败:", error);
                  const errorMessage = error?.response?.error || error?.error || "启动任务失败，请稍后重试";
                  toast?.show({
                    message: errorMessage,
                    type: ToastType.error,
                    duration: 5000,
                  });
                } finally {
                  setStarting(false);
                }
              }}
              size="small"
              variant="primary"
              className={cn("task-card").elem("action-btn").toClassName()}
              disabled={starting}
            >
              {starting ? "启动中..." : "启动"}
            </Button>
            {/* 删除按钮：仅管理员和超级管理员可见（草稿状态） */}
            <Button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (deleting) return;
                confirm({
                  title: "确认删除任务",
                  body: "确定要删除该任务吗？删除后将清理该任务及其关联的 project、task 等数据，此操作不可恢复。",
                  okText: "确认删除",
                  cancelText: "取消",
                  onOk: async () => {
                    setDeleting(true);
                    try {
                      const result = await api.callApi("tasks-center-delete", {
                        params: { pk: task.id },
                        suppressError: true,
                      });
                      if (result?.error) {
                        const errorMessage =
                          result?.response?.error || result?.error || "删除任务失败，请稍后重试";
                        toast?.show({
                          message: errorMessage,
                          type: ToastType.error,
                          duration: 5000,
                        });
                      } else {
                        toast?.show({
                          message: "任务已删除",
                          type: ToastType.success,
                          duration: 3000,
                        });
                        onTaskDeleted?.();
                      }
                    } catch (error) {
                      console.error("删除任务失败:", error);
                      const errorMessage =
                        error?.response?.error || error?.error || "删除任务失败，请稍后重试";
                      toast?.show({
                        message: errorMessage,
                        type: ToastType.error,
                        duration: 5000,
                      });
                    } finally {
                      setDeleting(false);
                    }
                  },
                });
              }}
              size="small"
              look="outlined"
              className={cn("task-card").elem("action-btn").toClassName()}
              disabled={deleting}
              style={{ color: "#ff4d4f", borderColor: "#ff4d4f" }}
            >
              {deleting ? "删除中..." : "删除"}
            </Button>
          </>
        ) : (
          <>
            <Button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (resetting) return;
                confirm({
                  title: "确认重置任务",
                  body: "确定要将任务状态重置为草稿吗？此操作会将任务状态切换回草稿状态。",
                  okText: "确认重置",
                  cancelText: "取消",
                  onOk: async () => {
                    setResetting(true);
                    try {
                      const result = await api.callApi("tasks-center-reset", {
                        params: { pk: task.id },
                        suppressError: true,
                      });
                      if (result?.error) {
                        const errorMessage = result?.response?.error || result?.error || "重置任务失败，请稍后重试";
                        toast?.show({
                          message: errorMessage,
                          type: ToastType.error,
                          duration: 5000,
                        });
                      } else if (result) {
                        if (onTaskStart) {
                          onTaskStart(task.id);
                        }
                      }
                    } catch (error) {
                      console.error("重置任务失败:", error);
                      const errorMessage = error?.response?.error || error?.error || "重置任务失败，请稍后重试";
                      toast?.show({
                        message: errorMessage,
                        type: ToastType.error,
                        duration: 5000,
                      });
                    } finally {
                      setResetting(false);
                    }
                  },
                });
              }}
              size="small"
              variant="primary"
              className={cn("task-card").elem("action-btn").toClassName()}
              disabled={resetting}
            >
              {resetting ? "重置中..." : "重置"}
            </Button>
            {/* 查看按钮 */}
            <Button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                window.open(`/projects/${task.id}/data?view=1`, "_blank");
              }}
              size="small"
              look="outlined"
              className={cn("task-card").elem("action-btn").toClassName()}
            >
              查看
            </Button>
            {/* 提交按钮（管理员）：标注中/整改中可见，至少1条已标注才可提交 */}
            {isAnnotatingLikeState && (
              <Button
                onClick={async (e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (submitting || !canAdminSubmit) return;
                  setSubmitting(true);
                  try {
                    const result = await api.callApi("tasks-center-submit", {
                      params: { pk: task.id },
                      suppressError: true,
                    });
                    if (result?.error) {
                      const errorMessage = result?.response?.error || result?.error || "提交任务失败，请稍后重试";
                      toast?.show({
                        message: errorMessage,
                        type: ToastType.error,
                        duration: 5000,
                      });
                    } else if (result) {
                      toast?.show({
                        message: "任务已提交，状态已切换为质检中",
                        type: ToastType.success,
                        duration: 3000,
                      });
                      if (onTaskStart) {
                        onTaskStart(task.id);
                      }
                    }
                  } catch (error) {
                    console.error("提交任务失败:", error);
                    const errorMessage = error?.response?.error || error?.error || "提交任务失败，请稍后重试";
                    toast?.show({
                      message: errorMessage,
                      type: ToastType.error,
                      duration: 5000,
                    });
                  } finally {
                    setSubmitting(false);
                  }
                }}
                size="small"
                variant="primary"
                className={cn("task-card").elem("action-btn").toClassName()}
                disabled={submitting || !canAdminSubmit}
                title={!canAdminSubmit ? "至少1个子任务完成标注后才可提交" : undefined}
              >
                {submitting ? "提交中..." : "提交"}
              </Button>
            )}
            {/* 报告按钮 */}
            {canShowReport && (
              <Button
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  window.open(`/projects/${task.id}/quality-report`, "_blank");
                }}
                size="small"
                look="outlined"
                className={cn("task-card").elem("action-btn").toClassName()}
              >
                报告
              </Button>
            )}
            {/* 删除按钮：仅管理员和超级管理员可见 */}
            <Button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (deleting) return;
                confirm({
                  title: "确认删除任务",
                  body: "确定要删除该任务吗？删除后将清理该任务及其关联的 project、task 等数据，此操作不可恢复。",
                  okText: "确认删除",
                  cancelText: "取消",
                  onOk: async () => {
                    setDeleting(true);
                    try {
                      const result = await api.callApi("tasks-center-delete", {
                        params: { pk: task.id },
                        suppressError: true,
                      });
                      if (result?.error) {
                        const errorMessage =
                          result?.response?.error || result?.error || "删除任务失败，请稍后重试";
                        toast?.show({
                          message: errorMessage,
                          type: ToastType.error,
                          duration: 5000,
                        });
                      } else {
                        toast?.show({
                          message: "任务已删除",
                          type: ToastType.success,
                          duration: 3000,
                        });
                        onTaskDeleted?.();
                      }
                    } catch (error) {
                      console.error("删除任务失败:", error);
                      const errorMessage =
                        error?.response?.error || error?.error || "删除任务失败，请稍后重试";
                      toast?.show({
                        message: errorMessage,
                        type: ToastType.error,
                        duration: 5000,
                      });
                    } finally {
                      setDeleting(false);
                    }
                  },
                });
              }}
              size="small"
              look="outlined"
              className={cn("task-card").elem("action-btn").toClassName()}
              disabled={deleting}
              style={{ color: "#ff4d4f", borderColor: "#ff4d4f" }}
            >
              {deleting ? "删除中..." : "删除"}
            </Button>
          </>
        )}
      </div>
    );
  };

  // 标注员操作栏
  const renderAnnotatorActions = () => {
    const isAnnotating = taskState === "标注中" || taskState === "ANNOTATING";
    const isQualityCheckingWithCorrection =
      (taskState === "质检中" || taskState === "QUALITY_CHECKING" ||
       taskState === "复检中" || taskState === "RECHECK") &&
      (task.has_correction_tasks > 0);
    const canAnnotate = isAnnotating || isQualityCheckingWithCorrection;
    const canSubmit = isAnnotating; // 标注中状态展示提交按钮
    const isAnnotationCompleted = totalTasks > 0 && annotationProgress >= totalTasks;

    // 报告按钮显示条件：审核中、复核中、已完成
    const canShowReport =
      taskState === "审核中" ||
      taskState === "复核中" ||
      taskState === "已完成" ||
      taskState === "REVIEWING" ||
      taskState === "RECHECKING" ||
      taskState === "COMPLETED";

    return (
      <div className={cn("task-card").elem("actions").toClassName()}>
        {/* 标注/查看按钮 */}
        {canAnnotate ? (
          <Button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              window.open(`/projects/${task.id}/data`, "_blank");
            }}
            size="small"
            variant="primary"
            className={cn("task-card").elem("action-btn").toClassName()}
          >
            标注
          </Button>
        ) : (
          <Button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              window.open(`/projects/${task.id}/data?view=1`, "_blank");
            }}
            size="small"
            look="outlined"
            className={cn("task-card").elem("action-btn").toClassName()}
          >
            查看
          </Button>
        )}
        {/* 提交按钮 */}
        {canSubmit && (
          <Button
            onClick={async (e) => {
              e.preventDefault();
              e.stopPropagation();
              if (submitting || !canSubmit) return;
              if (!isAnnotationCompleted) {
                toast?.show({
                  message: `标注进度未达到100%，请先完成所有标注子任务（当前 ${annotationProgress}/${totalTasks}）`,
                  type: ToastType.error,
                  duration: 4000,
                });
                return;
              }
              setSubmitting(true);
              try {
                const result = await api.callApi("tasks-center-submit", {
                  params: { pk: task.id },
                  suppressError: true,
                });
                if (result?.error) {
                  const errorMessage = result?.response?.error || result?.error || "提交任务失败，请稍后重试";
                  toast?.show({
                    message: errorMessage,
                    type: ToastType.error,
                    duration: 5000,
                  });
                } else if (result) {
                  toast?.show({
                    message: "任务已提交，状态已切换为质检中",
                    type: ToastType.success,
                    duration: 3000,
                  });
                  if (onTaskStart) {
                    onTaskStart(task.id);
                  }
                }
              } catch (error) {
                console.error("提交任务失败:", error);
                const errorMessage = error?.response?.error || error?.error || "提交任务失败，请稍后重试";
                toast?.show({
                  message: errorMessage,
                  type: ToastType.error,
                  duration: 5000,
                });
              } finally {
                setSubmitting(false);
              }
            }}
            size="small"
            variant="primary"
            className={cn("task-card").elem("action-btn").toClassName()}
            disabled={submitting || !canSubmit || !isAnnotationCompleted}
            title={!isAnnotationCompleted ? "标注进度达到100%后才可提交" : undefined}
          >
            {submitting ? "提交中..." : "提交"}
          </Button>
        )}
        {/* 报告按钮 */}
        {canShowReport && (
          <Button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              window.open(`/projects/${task.id}/quality-report`, "_blank");
            }}
            size="small"
            variant="primary"
            className={cn("task-card").elem("action-btn").toClassName()}
          >
            报告
          </Button>
        )}
      </div>
    );
  };

  // 质检员操作栏
  const renderQualityInspectorActions = () => {
    const isQualityChecking = taskState === "质检中" || taskState === "QUALITY_CHECKING";
    const isRechecking = taskState === "复检中" || taskState === "RECHECK";
    const isReviewWindow =
      taskState === "审核中" ||
      taskState === "REVIEWING" ||
      taskState === "复核中" ||
      taskState === "RECHECKING";
    const canQualityCheck = isQualityChecking || isRechecking || isReviewWindow;

    return (
      <div className={cn("task-card").elem("actions").toClassName()}>
        {/* 质检/复检/查看按钮 */}
        {canQualityCheck ? (
          <Button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              window.open(`/projects/${task.id}/data?quality_check=1`, "_blank");
            }}
            size="small"
            variant="primary"
            className={cn("task-card").elem("action-btn").toClassName()}
          >
            {isRechecking && !isQualityChecking ? "复检" : "质检"}
          </Button>
        ) : (
          <Button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              window.open(`/projects/${task.id}/data?view=1`, "_blank");
            }}
            size="small"
            look="outlined"
            className={cn("task-card").elem("action-btn").toClassName()}
          >
            查看
          </Button>
        )}
        {/* 报告按钮 */}
        <Button
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            window.open(`/projects/${task.id}/quality-report`, "_blank");
          }}
          size="small"
          variant="primary"
          className={cn("task-card").elem("action-btn").toClassName()}
        >
          报告
        </Button>
      </div>
    );
  };

  // 审核员操作栏
  const renderReviewerActions = () => {
    return (
      <div className={cn("task-card").elem("actions").toClassName()}>
        {/* 查看按钮 */}
        <Button
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            window.open(`/projects/${task.id}/data?view=1`, "_blank");
          }}
          size="small"
          look="outlined"
          className={cn("task-card").elem("action-btn").toClassName()}
        >
          查看
        </Button>
        {/* 报告按钮 */}
        <Button
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            window.open(`/projects/${task.id}/quality-report`, "_blank");
          }}
          size="small"
          variant="primary"
          className={cn("task-card").elem("action-btn").toClassName()}
        >
          报告
        </Button>
      </div>
    );
  };

  // 根据角色渲染操作栏
  const renderActions = () => {
    if (isAdmin) {
      return renderAdminActions();
    } else if (userRole === "annotator") {
      return renderAnnotatorActions();
    } else if (userRole === "quality_inspector" || userRole === "quality_checker" || userRole === "qc") {
      return renderQualityInspectorActions();
    } else if (userRole === "reviewer") {
      return renderReviewerActions();
    }
    return null;
  };

  return (
    <div className={cn("task-card").toClassName()} style={{ position: "relative" }}>
      {renderTopRightButtons()}
      <div
        className={cn("task-card").elem("header").toClassName()}
        style={{ display: "flex", alignItems: "center" }}
      >
        <div className={cn("task-card").elem("id").toClassName()} style={{ flex: 1, textAlign: "left" }}>
          任务ID：{task.id}
        </div>
        {showQualityScore && (
          <div
            className={cn("task-card").elem("id").toClassName()}
            style={{
              flex: 1,
              textAlign: "center",
              color: qualityScorePass ? "#52c41a" : "#ff4d4f",
              whiteSpace: "nowrap",
            }}
            title={minQualityScore != null ? `最低要求 ${minQualityScore}%` : undefined}
          >
            质量分数：{Number(qualityScore).toFixed(2)}%
          </div>
        )}
        <div style={{ flex: 1 }} />
      </div>
      {renderTaskInfo()}
      {renderActions()}
    </div>
  );
};
