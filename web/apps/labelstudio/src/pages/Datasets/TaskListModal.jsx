import React, { useState, useEffect, useCallback } from "react";
import { Button, Typography, DataTable } from "@humansignal/ui";
import { cn } from "../../utils/bem";
import { ApiContext } from "../../providers/ApiProvider";
import { useAbortController } from "@humansignal/core";
import "./TaskListModal.scss";

const rootClass = cn("task-list-modal");

export const TaskListModal = ({ mode = "filter", selectedTask, onClose, onSelect }) => {
  const api = React.useContext(ApiContext);
  const abortController = useAbortController();
  const [tasks, setTasks] = useState([]);
  const [networkState, setNetworkState] = useState("loading");
  const [currentSelectedTask, setCurrentSelectedTask] = useState(selectedTask);

  // 获取任务列表
  const fetchTasks = useCallback(async () => {
    setNetworkState("loading");
    abortController.renew();

    try {
      // TODO: 使用实际的任务列表API
      const data = await api.callApi("tasksList", {
        params: {},
        signal: abortController.controller.current.signal,
        errorFilter: (e) => {
          if (e.error && e.error.includes("aborted")) {
            return true;
          }
          if (e.error && (e.error.includes("not found") || e.error.includes("404"))) {
            // 如果API未实现，返回空列表
            return true;
          }
          return false;
        },
      });

      if (data && typeof data === 'object') {
        setTasks(data.results || (Array.isArray(data) ? data : []));
      } else {
        setTasks([]);
      }
      setNetworkState("loaded");
    } catch (error) {
      console.error("Failed to fetch tasks:", error);
      setTasks([]);
      setNetworkState("loaded");
    }
  }, [api, abortController]);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  // 表格列定义
  const columns = [
    {
      accessorKey: "name",
      header: "任务名称",
      cell: ({ row }) => row.original?.name || row.original?.task_name || "-",
    },
    {
      accessorKey: "assignee",
      header: "任务负责人",
      cell: ({ row }) => {
        const task = row.original;
        return task?.assignee?.username || task?.assignee?.email || task?.assignee_name || "-";
      },
    },
    {
      accessorKey: "status",
      header: "状态",
      cell: ({ row }) => {
        const task = row.original;
        const statusMap = {
          pending: "待处理",
          in_progress: "进行中",
          completed: "已完成",
          cancelled: "已取消",
        };
        return statusMap[task?.status] || task?.status || "-";
      },
    },
  ];

  // 处理行点击选择（仅在filter模式下）
  const handleRowClick = (row) => {
    if (mode === "filter") {
      setCurrentSelectedTask(row.original);
    }
  };

  // 处理确定（仅在filter模式下）
  const handleConfirm = () => {
    if (mode === "filter" && currentSelectedTask) {
      onSelect(currentSelectedTask);
    }
  };

  const isFilterMode = mode === "filter";

  return (
    <div className={rootClass.elem("overlay")}>
      <div className={rootClass.elem("modal")}>
        <div className={rootClass.elem("header")}>
          <Typography variant="h3">
            {isFilterMode ? "任务列表" : "关联任务"}
          </Typography>
          <Button variant="ghost" size="small" onClick={onClose}>
            ×
          </Button>
        </div>

        <div className={rootClass.elem("content")}>
          <div className={rootClass.elem("table-container")}>
            <DataTable
              data={tasks}
              columns={columns}
              onRowClick={isFilterMode ? handleRowClick : undefined}
              selectable={isFilterMode}
              rowSelection={isFilterMode && currentSelectedTask ? { [currentSelectedTask.id]: true } : {}}
              isLoading={networkState === "loading"}
              emptyState={{
                title: "暂无任务",
                description: "系统中还没有任务",
              }}
            />
          </div>
        </div>

        <div className={rootClass.elem("footer")}>
          <div className={rootClass.elem("footer-right")}>
            <Button variant="ghost" onClick={onClose}>
              {isFilterMode ? "取消" : "关闭"}
            </Button>
            {isFilterMode && (
              <Button variant="primary" onClick={handleConfirm} disabled={!currentSelectedTask}>
                确定
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

