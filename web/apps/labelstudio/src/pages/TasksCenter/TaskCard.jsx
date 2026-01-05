import React, { useState } from "react";
import { NavLink } from "react-router-dom";
import { Button, Typography } from "@humansignal/ui";
import { cn } from "../../utils/bem";
import { TaskConfigWizard } from "./TaskConfigWizard";

/**
 * 任务卡片组件
 * 根据不同用户角色显示不同的任务信息
 */
export const TaskCard = ({ task, userRole }) => {
  const [wizardOpen, setWizardOpen] = useState(false);
  
  // 调试信息
  if (process.env.NODE_ENV === "development") {
    console.log("[TaskCard] Rendering - task:", task);
    console.log("[TaskCard] Rendering - userRole:", userRole);
  }
  
  const renderTaskContent = () => {
    if (userRole === "annotator") {
      // 标注员视图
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
                {task.state || "待标注"}
              </span>
            </div>
          </div>
          <div className={cn("task-card").elem("body").toClassName()}>
            <div className={cn("task-card").elem("info-item").toClassName()}>
              <span className={cn("task-card").elem("label").toClassName()}>任务类型：</span>
              <span>{task.task_type || "标注任务"}</span>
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
          </div>
          <div className={cn("task-card").elem("actions").toClassName()}>
            <Button
              as={NavLink}
              to={`/projects/${task.id}/data?labeling=1`}
              size="small"
              className={cn("task-card").elem("action-btn").toClassName()}
            >
              进入标注
            </Button>
            <Button
              as={NavLink}
              to={`/projects/${task.id}/data`}
              size="small"
              look="outlined"
              className={cn("task-card").elem("action-btn").toClassName()}
            >
              进入查看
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
              <span className={cn("task-card").elem("label").toClassName()}>状态：</span>
              <span className={cn("task-card").elem("status").toClassName()}>
                {task.state || "未知"}
              </span>
            </div>
            <div className={cn("task-card").elem("info-item").toClassName()}>
              <span className={cn("task-card").elem("label").toClassName()}>进度：</span>
              <span>
                {task.finished_task_number || 0} / {task.task_number || 0}
              </span>
            </div>
          </div>
          <div className={cn("task-card").elem("actions").toClassName()}>
            <Button
              onClick={() => setWizardOpen(true)}
              size="small"
              look="outlined"
              className={cn("task-card").elem("action-btn").toClassName()}
            >
              配置任务
            </Button>
            <Button
              as={NavLink}
              to={`/projects/${task.id}/data`}
              size="small"
              className={cn("task-card").elem("action-btn").toClassName()}
            >
              查看详情
            </Button>
          </div>
        </div>
      );
    }
  };

  return (
    <>
      {renderTaskContent()}
      <TaskConfigWizard
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        taskId={task.id}
        onSuccess={() => {
          setWizardOpen(false);
          window.location.reload(); // 刷新页面以更新数据
        }}
      />
    </>
  );
};

