import React, { useState } from "react";
import { NavLink } from "react-router-dom";
import { Button, Typography, useToast, ToastType } from "@humansignal/ui";
import { confirm } from "@humansignal/ui/lib/modal";
import { cn } from "../../utils/bem";
import { ApiContext } from "../../providers/ApiProvider";

/**
 * 任务卡片组件
 * 根据不同用户角色显示不同的任务信息
 */
export const TaskCard = ({ task, userRole, onConfigTask, onTaskStart }) => {
  const api = React.useContext(ApiContext);
  const toast = useToast();
  const [starting, setStarting] = useState(false);
  const [resetting, setResetting] = useState(false);
  
  // 任务类型英文到中文的映射（作为备用，后端应该已经返回中文）
  const getTaskTypeDisplay = (taskType) => {
    if (!taskType) return "标注任务";
    
    // 如果已经是中文，直接返回
    const chineseTypes = [
      '计算机视觉', '自然语言处理', '对话式人工智能', '音频/语音处理',
      '视频', '结构化数据解析', '排名评分', '时间序列分析',
      '生成式人工智能', '自定义模板', '标注任务'
    ];
    if (chineseTypes.includes(taskType)) {
      return taskType;
    }
    
    // 英文到中文的映射
    const taskTypeMapping = {
      'Computer Vision': '计算机视觉',
      'Natural Language Processing': '自然语言处理',
      'Conversational AI': '对话式人工智能',
      'Audio/Speech Processing': '音频/语音处理',
      'Videos': '视频',
      'Structured Data Parsing': '结构化数据解析',
      'Ranking & Scoring': '排名评分',
      'Time Series Analysis': '时间序列分析',
      'Generative AI': '生成式人工智能',
      'Custom Template': '自定义模板',
      'Chat': '对话式人工智能',
    };
    
    return taskTypeMapping[taskType] || taskType || '标注任务';
  };
  
  // 调试信息
  if (process.env.NODE_ENV === "development") {
    console.log("[TaskCard] Rendering - task:", task);
    console.log("[TaskCard] Rendering - userRole:", userRole);
  }
  
  const renderTaskContent = () => {
    if (userRole === "annotator") {
      // 标注员视图
      // 判断任务状态：真实的任务状态
      const taskState = task.state_display || task.state || "";
      // 标注中：可以是"标注中"、"IN_PROGRESS"、"ANNOTATING"等
      const isAnnotating = taskState === "标注中" || 
                          taskState === "IN_PROGRESS" || 
                          taskState === "ANNOTATING" ||
                          taskState === "ANNOTATION_IN_PROGRESS";
      // 整改中
      const isCorrection = taskState === "整改中" || taskState === "CORRECTION";
      // 可以执行的状态：标注中或整改中
      const canExecute = isAnnotating || isCorrection;
      
      return (
        <div className={cn("task-card").toClassName()}>
          <div className={cn("task-card").elem("header").toClassName()}>
            <div className={cn("task-card").elem("id").toClassName()}>
              任务ID：{task.id}
            </div>
          </div>
          <div className={cn("task-card").elem("body").toClassName()}>
            <div className={cn("task-card").elem("info-item").toClassName()}>
              <span className={cn("task-card").elem("label").toClassName()}>任务名称：</span>
              <span>{task.title || "未命名任务"}</span>
            </div>
            <div className={cn("task-card").elem("info-item").toClassName()}>
              <span className={cn("task-card").elem("label").toClassName()}>任务类型：</span>
              <span>{getTaskTypeDisplay(task.task_type)}</span>
            </div>
            <div className={cn("task-card").elem("info-item").toClassName()}>
              <span className={cn("task-card").elem("label").toClassName()}>关联数据集：</span>
              <span>{task.dataset_name || "未关联"}</span>
            </div>
            <div className={cn("task-card").elem("info-item").toClassName()}>
              <span className={cn("task-card").elem("label").toClassName()}>进度：</span>
              <span>
                {task.finished_task_number || 0} / {task.task_number || 0}
              </span>
            </div>
            <div className={cn("task-card").elem("info-item").toClassName()}>
              <span className={cn("task-card").elem("label").toClassName()}>状态：</span>
              <span className={cn("task-card").elem("status").toClassName()}>
                {taskState || "标注中"}
              </span>
            </div>
          </div>
          <div className={cn("task-card").elem("actions").toClassName()}>
            {/* 执行按钮：标注中或整改中状态显示 */}
            {canExecute && (
              <Button
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  // 打开新窗口跳转到 Projects 页面
                  window.open(`/projects/${task.id}/data`, '_blank');
                }}
                size="small"
                variant="primary"
                className={cn("task-card").elem("action-btn").toClassName()}
                style={{
                  backgroundColor: '#1890ff',
                  color: '#ffffff',
                  border: 'none'
                }}
              >
                执行
              </Button>
            )}
            {/* 查看按钮：其他状态显示（暂时不实现跳转） */}
            {!canExecute && (
              <Button
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  // 弹出新的网页，暂时不实现
                  // window.open(`/projects/${task.id}/data`, '_blank');
                }}
                size="small"
                look="outlined"
                className={cn("task-card").elem("action-btn").toClassName()}
                style={{
                  backgroundColor: 'transparent',
                  color: '#595959',
                  border: '1px solid #d9d9d9'
                }}
              >
                查看
              </Button>
            )}
            {/* 配置按钮：只读方式查看任务配置 */}
            <Button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onConfigTask?.(task.id, true);
              }}
              size="small"
              look="outlined"
              className={cn("task-card").elem("action-btn").toClassName()}
              style={{
                backgroundColor: 'transparent',
                color: '#595959',
                border: '1px solid #d9d9d9'
              }}
            >
              配置
            </Button>
          </div>
        </div>
      );
    } else if (userRole === "quality_checker") {
      // 质检员视图
      return (
        <div className={cn("task-card").toClassName()}>
          <div className={cn("task-card").elem("header").toClassName()}>
            <div className={cn("task-card").elem("id").toClassName()}>
              任务ID：{task.id}
            </div>
            <Typography variant="headline" size="small" className={cn("task-card").elem("title").toClassName()}>
              {task.title || "未命名任务"}
            </Typography>
          </div>
          <div className={cn("task-card").elem("body").toClassName()}>
            <div className={cn("task-card").elem("info-item").toClassName()}>
              <span className={cn("task-card").elem("label").toClassName()}>关联任务：</span>
              <span>{task.related_task_name || "未关联"}</span>
            </div>
            <div className={cn("task-card").elem("info-item").toClassName()}>
              <span className={cn("task-card").elem("label").toClassName()}>关联数据集：</span>
              <span>{task.dataset_name || "未关联"}</span>
            </div>
            <div className={cn("task-card").elem("info-item").toClassName()}>
              <span className={cn("task-card").elem("label").toClassName()}>抽检比例：</span>
              <span>{task.sampling_rate || "100%"}%</span>
            </div>
            <div className={cn("task-card").elem("info-item").toClassName()}>
              <span className={cn("task-card").elem("label").toClassName()}>状态：</span>
              <span className={cn("task-card").elem("status").toClassName()}>
                {task.state || "待质检"}
              </span>
            </div>
          </div>
          <div className={cn("task-card").elem("actions").toClassName()}>
            <Button
              as={NavLink}
              to={`/projects/${task.id}/data?quality_check=1`}
              size="small"
              className={cn("task-card").elem("action-btn").toClassName()}
            >
              进入质检
            </Button>
            {task.state === "completed" && (
              <Button
                as={NavLink}
                to={`/projects/${task.id}/reports`}
                size="small"
                look="outlined"
                className={cn("task-card").elem("action-btn").toClassName()}
              >
                查看报告
              </Button>
            )}
          </div>
        </div>
      );
    } else if (userRole === "reviewer") {
      // 审核员视图
      return (
        <div className={cn("task-card").toClassName()}>
          <div className={cn("task-card").elem("header").toClassName()}>
            <div className={cn("task-card").elem("id").toClassName()}>
              任务ID：{task.id}
            </div>
            <div className={cn("task-card").elem("title-row").toClassName()}>
              <Typography variant="headline" size="small" className={cn("task-card").elem("title").toClassName()}>
                {task.title || "未命名任务"}
              </Typography>
              <span className={cn("task-card").elem("status").toClassName()}>
                {task.review_state || "待审核"}
              </span>
            </div>
          </div>
          <div className={cn("task-card").elem("body").toClassName()}>
            <div className={cn("task-card").elem("info-item").toClassName()}>
              <span className={cn("task-card").elem("label").toClassName()}>关联质检任务：</span>
              <span>{task.related_quality_task_name || "未关联"}</span>
            </div>
            <div className={cn("task-card").elem("info-item").toClassName()}>
              <span className={cn("task-card").elem("label").toClassName()}>关联数据集：</span>
              <span>{task.dataset_name || "未关联"}</span>
            </div>
            <div className={cn("task-card").elem("info-item").toClassName()}>
              <span className={cn("task-card").elem("label").toClassName()}>数据集类型：</span>
              <span>{task.dataset_type || "通识数据库"}</span>
            </div>
            <div className={cn("task-card").elem("info-item").toClassName()}>
              <span className={cn("task-card").elem("label").toClassName()}>审核状态：</span>
              <span className={cn("task-card").elem("status").toClassName()}>
                {task.review_state || "待审核"}
              </span>
            </div>
          </div>
          <div className={cn("task-card").elem("actions").toClassName()}>
            <Button
              as={NavLink}
              to={`/projects/${task.id}/data?review=1`}
              size="small"
              className={cn("task-card").elem("action-btn").toClassName()}
            >
              进入审核
            </Button>
            {task.review_state === "reviewing" && (
              <Button
                as={NavLink}
                to={`/projects/${task.id}/data?recheck=1`}
                size="small"
                look="outlined"
                className={cn("task-card").elem("action-btn").toClassName()}
              >
                进入复核
              </Button>
            )}
            {task.review_state === "completed" && (
              <Button
                as={NavLink}
                to={`/projects/${task.id}/reports`}
                size="small"
                look="outlined"
                className={cn("task-card").elem("action-btn").toClassName()}
              >
                查看报告
              </Button>
            )}
          </div>
        </div>
      );
    } else {
      // 管理员或其他角色 - 显示完整信息
      // 如果状态为空或"未知"，默认显示为"草稿"
      const taskState = task.state_display || task.state || "草稿";
      const isDraft = taskState === "草稿" || taskState === "CREATED" || taskState === "" || !taskState;
      const isCompleted = taskState === "已完成" || taskState === "COMPLETED";
      const isInProgress = taskState !== "草稿" && taskState !== "已完成" && taskState !== "CREATED" && taskState !== "COMPLETED" && taskState !== "" && taskState;
      
      return (
        <div className={cn("task-card").toClassName()}>
          <div className={cn("task-card").elem("header").toClassName()}>
            <div className={cn("task-card").elem("id").toClassName()}>
              任务ID：{task.id}
            </div>
          </div>
          <div className={cn("task-card").elem("body").toClassName()}>
            <div className={cn("task-card").elem("info-item").toClassName()}>
              <span className={cn("task-card").elem("label").toClassName()}>任务名称：</span>
              <span>{task.title || "未命名任务"}</span>
            </div>
            <div className={cn("task-card").elem("info-item").toClassName()}>
              <span className={cn("task-card").elem("label").toClassName()}>任务类型：</span>
              <span>{getTaskTypeDisplay(task.task_type)}</span>
            </div>
            <div className={cn("task-card").elem("info-item").toClassName()}>
              <span className={cn("task-card").elem("label").toClassName()}>关联数据集：</span>
              <span>{task.dataset_name || "未关联"}</span>
            </div>
            <div className={cn("task-card").elem("info-item").toClassName()}>
              <span className={cn("task-card").elem("label").toClassName()}>进度：</span>
              <span>
                {task.finished_task_number || 0} / {task.task_number || 0}
              </span>
            </div>
            <div className={cn("task-card").elem("info-item").toClassName()}>
              <span className={cn("task-card").elem("label").toClassName()}>状态：</span>
              <span className={cn("task-card").elem("status").toClassName()}>
                {taskState || "草稿"}
              </span>
            </div>
          </div>
          <div className={cn("task-card").elem("actions").toClassName()}>
            {/* 配置按钮：仅草稿状态可编辑，其他状态只读 */}
            {isDraft ? (
              <Button
                onClick={() => onConfigTask?.(task.id)}
                size="small"
                look="outlined"
                className={cn("task-card").elem("action-btn").toClassName()}
                style={{
                  backgroundColor: 'transparent',
                  color: '#1890ff',
                  border: '1px solid #1890ff'
                }}
              >
                配置
              </Button>
            ) : (
              <Button
                onClick={() => onConfigTask?.(task.id, true)}
                size="small"
                look="outlined"
                className={cn("task-card").elem("action-btn").toClassName()}
                style={{
                  backgroundColor: 'transparent',
                  color: '#1890ff',
                  border: '1px solid #1890ff'
                }}
              >
                配置
              </Button>
            )}
            {/* 启动按钮：仅草稿状态显示 */}
            {isDraft && (
              <Button
                onClick={async (e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (starting) return;
                  setStarting(true);
                  try {
                    const result = await api.callApi("tasks-center-start", {
                      params: { pk: task.id },
                      suppressError: true, // 禁用全局错误处理，手动处理错误
                    });
                    if (result?.error) {
                      // 优先使用后端返回的error字段，如果没有则使用默认消息
                      const errorMessage = result?.response?.error || result?.error || '启动任务失败，请稍后重试';
                      toast?.show({
                        message: errorMessage,
                        type: ToastType.error,
                        duration: 5000,
                      });
                    } else if (result) {
                      // 成功
                      if (onTaskStart) {
                        onTaskStart(task.id);
                      }
                    }
                  } catch (error) {
                    console.error('启动任务失败:', error);
                    // 优先使用后端返回的error字段，如果没有则使用默认消息
                    const errorMessage = error?.response?.error || error?.error || '启动任务失败，请稍后重试';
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
                style={{
                  backgroundColor: '#1890ff',
                  color: '#ffffff',
                  border: 'none'
                }}
                disabled={starting}
              >
                {starting ? '启动中...' : '启动'}
              </Button>
            )}
            {/* 重置按钮：非草稿状态显示 */}
            {!isDraft && (
              <Button
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (resetting) return;
                  
                  // 显示确认弹窗
                  confirm({
                    title: '确认重置任务',
                    body: '确定要将任务状态重置为草稿吗？此操作会将任务状态切换回草稿状态。',
                    okText: '确认重置',
                    cancelText: '取消',
                    onOk: async () => {
                      setResetting(true);
                      try {
                        const result = await api.callApi("tasks-center-reset", {
                          params: { pk: task.id },
                          suppressError: true, // 禁用全局错误处理，手动处理错误
                        });
                        if (result?.error) {
                          // 优先使用后端返回的error字段，如果没有则使用默认消息
                          const errorMessage = result?.response?.error || result?.error || '重置任务失败，请稍后重试';
                          toast?.show({
                            message: errorMessage,
                            type: ToastType.error,
                            duration: 5000,
                          });
                        } else if (result) {
                          // 成功
                          if (onTaskStart) {
                            onTaskStart(task.id);
                          }
                        }
                      } catch (error) {
                        console.error('重置任务失败:', error);
                        // 优先使用后端返回的error字段，如果没有则使用默认消息
                        const errorMessage = error?.response?.error || error?.error || '重置任务失败，请稍后重试';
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
                style={{
                  backgroundColor: '#1890ff',
                  color: '#ffffff',
                  border: 'none'
                }}
                disabled={resetting}
              >
                {resetting ? '重置中...' : '重置'}
              </Button>
            )}
            {/* 查看按钮：预留，暂时不显示 */}
            {/* <Button
              onClick={() => onConfigTask?.(task.id, true)}
              size="small"
              look="outlined"
              className={cn("task-card").elem("action-btn").toClassName()}
              style={{
                backgroundColor: 'transparent',
                color: '#595959',
                border: '1px solid #d9d9d9'
              }}
            >
              查看
            </Button> */}
          </div>
        </div>
      );
    }
  };

  return renderTaskContent();
};

