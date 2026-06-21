/**
 * 子任务状态标签组件
 * 在质检模式下显示在"设置"和操作按钮中间
 */

import { useState, useEffect, useRef } from "react";
import { observer } from "mobx-react";
import { cn } from "../../utils/bem";
import "./TaskStatusTag.scss";

export const TaskStatusTag = observer(({ store }) => {
  const [taskState, setTaskState] = useState<string | null>(null);
  const loadingRef = useRef(false);
  const fetchedRef = useRef(false);

  // 状态值现在直接是中文，不需要映射
  // 保留映射仅用于兼容旧的英文状态值（如果有的话）
  const stateMapping: Record<string, string> = {
    // 兼容旧的英文状态值（如果有遗留数据）
    IN_PROGRESS: "标注中",
    ANNOTATING: "标注中",
    ANNOTATION_IN_PROGRESS: "标注中",
    CORRECTION: "整改中",
    QUALITY_CHECKING: "质检中",
    RECHECK: "复检中",
    REVIEWING: "审核中",
    RECHECKING: "复核中",
    COMPLETED: "已完成",
    // 中文状态值（直接使用）
    标注中: "标注中",
    整改中: "整改中",
    质检中: "质检中",
    复检中: "复检中",
    审核中: "审核中",
    复核中: "复核中",
    已完成: "已完成",
    草稿: "草稿",
    启动中: "启动中",
  };

  // 质检状态映射
  const qualityStatusMapping: Record<string, string> = {
    pending: "待质检",
    passed: "已通过",
    rejected: "已驳回",
    modified_passed: "修改接受",
  };

  // 获取task和project的ID，避免对象引用变化导致的重新执行
  const taskId = store.task?.id;
  const projectId = store.project?.id;
  // 优先从 task 获取状态（子任务状态）；Task 模型已支持 task_status，DM 传入
  const taskStateDisplay =
    store.task?.task_status ||
    (store.task as any)?.project_status ||
    (store.task as any)?.project_state ||
    (store.task as any)?.state;
  const projectStateDisplay =
    (store.project as any)?.project_status || (store.project as any)?.state || (store.project as any)?.current_state;

  // 跟踪上次的taskId和projectId，如果变化则重置fetchedRef
  const lastTaskIdRef = useRef<number | undefined>(undefined);
  const lastProjectIdRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    // 如果taskId或projectId变化，重置fetchedRef，允许重新获取状态
    if (taskId !== lastTaskIdRef.current || projectId !== lastProjectIdRef.current) {
      fetchedRef.current = false;
      setTaskState(null); // 重置状态
      lastTaskIdRef.current = taskId;
      lastProjectIdRef.current = projectId;
    }

    // 如果 taskStateDisplay 变化了，说明 task.task_status 被更新了，需要重新获取
    // 检查当前 taskState 是否与 taskStateDisplay 不一致
    if (taskStateDisplay && taskState !== taskStateDisplay) {
      fetchedRef.current = false; // 重置，允许重新获取
      setTaskState(null); // 重置状态
    }

    // 如果已经获取过状态且状态没有变化，不再重复获取
    if (fetchedRef.current && taskState === taskStateDisplay) {
      return;
    }

    const fetchTaskState = async () => {
      // 子任务状态就是项目状态（标注中、整改中、质检中、复检中、审核中、复核中、已完成）
      let state: string | null = null;

      // 1. 首先尝试从task对象获取task_status（子任务状态）
      if (taskStateDisplay) {
        state = taskStateDisplay;
      }
      // 2. 如果task中没有，尝试从store.project获取项目状态
      else if (projectStateDisplay) {
        state = projectStateDisplay;
      }
      // 3. 如果项目状态不可用，尝试从API获取任务详情（包含项目状态）
      else if (typeof window !== "undefined" && !loadingRef.current) {
        const urlParams = new URLSearchParams(window.location.search);
        const taskParam = urlParams.get("task");
        const pathMatch = window.location.pathname.match(/\/projects\/(\d+)/);
        const currentProjectId = pathMatch ? pathMatch[1] : null;

        if (taskParam && currentProjectId) {
          loadingRef.current = true;
          try {
            const api = (window as any)?.APP_SETTINGS?.hostname || "";
            const response = await fetch(`${api}/api/tasks/${taskParam}/?project=${currentProjectId}`, {
              method: "GET",
              headers: {
                "Content-Type": "application/json",
              },
              credentials: "include",
            });

            if (response.ok) {
              const taskData = await response.json();
              // 优先使用 task_status（子任务状态）
              state = taskData.task_status || taskData.project_status || taskData.project_state || null;
            }
          } catch (error) {
            console.error("Failed to fetch task state:", error);
          } finally {
            loadingRef.current = false;
          }
        }
      }

      // 4. 如果还是没有，尝试从API获取项目状态
      if (!state && typeof window !== "undefined" && !loadingRef.current) {
        const pathMatch = window.location.pathname.match(/\/projects\/(\d+)/);
        const currentProjectId = pathMatch ? pathMatch[1] : null;

        if (currentProjectId) {
          loadingRef.current = true;
          try {
            const api = (window as any)?.APP_SETTINGS?.hostname || "";
            const response = await fetch(`${api}/api/projects/${currentProjectId}/`, {
              method: "GET",
              headers: {
                "Content-Type": "application/json",
              },
              credentials: "include",
            });

            if (response.ok) {
              const projectData = await response.json();
              state =
                projectData.project_status ||
                projectData.state ||
                projectData.current_state ||
                projectData._current_state ||
                null;
            }
          } catch (error) {
            console.error("Failed to fetch project state:", error);
          } finally {
            loadingRef.current = false;
          }
        }
      }

      // 5. 如果获取到了状态，设置它
      if (state) {
        setTaskState(state);
        fetchedRef.current = true;
      }
    };

    fetchTaskState();
  }, [taskId, projectId, taskStateDisplay, projectStateDisplay, taskState]);

  // 调试日志（只在状态变化时输出，避免无限循环）
  useEffect(() => {
    if (typeof window !== "undefined" && process.env.NODE_ENV === "development" && taskState) {
      console.log("TaskStatusTag debug:", {
        taskState,
        taskId,
        projectId,
        hasState: !!taskState,
      });
    }
  }, [taskState, taskId, projectId]);

  // 优先使用 store 上的即时值（如 task_status），否则用异步 fetch 的 taskState
  const effectiveState = taskStateDisplay || taskState;

  // 若仍无状态，显示占位符 "—"，避免第一行「子任务状态」位为空
  if (!effectiveState) {
    return (
      <div className={cn("task-status-tag").toClassName()}>
        <span className={cn("task-status-tag").elem("label").mod({ placeholder: true }).toClassName()}>—</span>
      </div>
    );
  }

  // 获取显示文本（子任务状态应该是项目状态，不是质检状态）
  const isQualityStatus = Object.keys(qualityStatusMapping).includes(effectiveState);
  if (isQualityStatus) {
    console.warn("TaskStatusTag: 获取到质检状态而非项目状态:", effectiveState);
    return (
      <div className={cn("task-status-tag").toClassName()}>
        <span className={cn("task-status-tag").elem("label").mod({ placeholder: true }).toClassName()}>—</span>
      </div>
    );
  }

  const displayText = stateMapping[effectiveState] || stateMapping[effectiveState?.toUpperCase()] || effectiveState;

  return (
    <div className={cn("task-status-tag").toClassName()}>
      <span className={cn("task-status-tag").elem("label").toClassName()}>{displayText}</span>
    </div>
  );
});
