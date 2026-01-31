import React, { useState, useEffect, useCallback } from "react";
import { Button, DataTable, Typography, Select, useToast, ToastType } from "@humansignal/ui";
import { ApiContext } from "../../providers/ApiProvider";
import { useAbortController, useUpdatePageTitle } from "@humansignal/core";
import { useAuth } from "@humansignal/core/providers/AuthProvider";
import { cn } from "../../utils/bem";
import { confirm } from "../../components/Modal/Modal";
import { DatasetConfigModal } from "./DatasetConfigModal";
import { TaskListModal } from "./TaskListModal";
import "./Datasets.scss";

const rootClass = cn("datasets");

export const DatasetsPage = () => {
  const api = React.useContext(ApiContext);
  const { user: currentUser } = useAuth();
  const toast = useToast();
  const abortController = useAbortController();
  const [datasets, setDatasets] = useState([]);
  const [networkState, setNetworkState] = useState(null);
  const [selectedRows, setSelectedRows] = useState({});
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [editingDataset, setEditingDataset] = useState(null);
  const [showTaskListModal, setShowTaskListModal] = useState(false);
  const [taskListModalMode, setTaskListModalMode] = useState("filter"); // "filter" or "view"

  // 搜索和筛选状态
  const [groupFilter, setGroupFilter] = useState("all");
  const [qualityFilter, setQualityFilter] = useState("all");
  const [taskFilter, setTaskFilter] = useState("all");
  const [selectedTask, setSelectedTask] = useState(null);
  const [hasSearchConditions, setHasSearchConditions] = useState(false);

  // 使用 ref 标记是否正在请求，避免重复请求
  const isFetchingRef = React.useRef(false);
  const apiNotImplementedRef = React.useRef(false);

  useUpdatePageTitle("数据资产 > 数据集管理");

  // 分组筛选选项
  const groupFilterOptions = [
    { value: "all", label: "全部分组" },
    { value: "bim", label: "BIM类数据集" },
    { value: "safety", label: "施工安全类" },
    { value: "general", label: "通用类" },
  ];

  // 质量筛选选项
  const qualityFilterOptions = [
    { value: "all", label: "全部质量" },
    { value: "excellent", label: "优秀" },
    { value: "good", label: "良好" },
    { value: "needs_improvement", label: "待整改" },
  ];

  // 检查是否有搜索条件
  useEffect(() => {
    const hasConditions = groupFilter !== "all" || qualityFilter !== "all" || taskFilter !== "all";
    setHasSearchConditions(hasConditions);
  }, [groupFilter, qualityFilter, taskFilter]);

  // 获取数据集列表
  const fetchDatasets = useCallback(async () => {
    if (apiNotImplementedRef.current) {
      setDatasets([]);
      setNetworkState("loaded");
      return;
    }

    if (isFetchingRef.current) {
      return;
    }

    isFetchingRef.current = true;
    setNetworkState("loading");
    abortController.renew();

    try {
      const params = {};

      if (groupFilter !== "all") {
        params.group = groupFilter;
      }

      if (qualityFilter !== "all") {
        params.quality = qualityFilter;
      }

      if (taskFilter !== "all" && selectedTask) {
        params.task_id = selectedTask.id;
      }

      const data = await api.callApi("datasetsList", {
        params,
        signal: abortController.controller.current.signal,
        errorFilter: (e) => {
          if (e.error && e.error.includes("aborted")) {
            return true;
          }
          if (e.error && (e.error.includes("not found") || e.error.includes("404"))) {
            console.warn("Datasets API not implemented yet, returning empty list");
            apiNotImplementedRef.current = true;
            return true;
          }
          return false;
        },
      });

      if (data && typeof data === "object") {
        setDatasets(data.results || (Array.isArray(data) ? data : []));
      } else {
        setDatasets([]);
      }
      setNetworkState("loaded");
    } catch (error) {
      if (error.message && (error.message.includes("not found") || error.message.includes("404"))) {
        console.warn("Datasets API not implemented yet, showing empty list");
        setDatasets([]);
        setNetworkState("loaded");
        apiNotImplementedRef.current = true;
      } else {
        console.error("Failed to fetch datasets:", error);
        setNetworkState("error");
      }
    } finally {
      isFetchingRef.current = false;
    }
  }, [api, abortController, groupFilter, qualityFilter, taskFilter, selectedTask]);

  useEffect(() => {
    fetchDatasets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupFilter, qualityFilter, taskFilter, selectedTask]);

  // 处理分组筛选变化
  const handleGroupFilterChange = (value) => {
    setGroupFilter(value);
  };

  // 处理质量筛选变化
  const handleQualityFilterChange = (value) => {
    setQualityFilter(value);
  };

  // 处理任务筛选 - 打开任务列表弹窗
  const handleTaskFilterClick = () => {
    setTaskListModalMode("filter");
    setShowTaskListModal(true);
  };

  // 处理任务选择（从弹窗返回）
  const handleTaskSelect = (task) => {
    if (task) {
      setSelectedTask(task);
      setTaskFilter(task.id.toString());
    } else {
      setSelectedTask(null);
      setTaskFilter("all");
    }
    setShowTaskListModal(false);
  };

  // 清除搜索条件
  const handleClearConditions = () => {
    setGroupFilter("all");
    setQualityFilter("all");
    setTaskFilter("all");
    setSelectedTask(null);
  };

  // 处理新建数据集
  const handleCreateDataset = () => {
    setEditingDataset(null);
    setShowConfigModal(true);
  };

  // 处理编辑数据集
  const handleEditDataset = async (dataset) => {
    try {
      const fullDataset = await api.callApi("dataset", {
        params: { id: dataset.id },
      });
      setEditingDataset(fullDataset);
      setShowConfigModal(true);
    } catch (error) {
      console.error("Failed to fetch dataset details:", error);
      toast?.show({
        message: "获取数据集详情失败，请稍后重试",
        type: ToastType.error,
      });
    }
  };

  // 处理关闭配置弹窗
  const handleCloseConfigModal = () => {
    setShowConfigModal(false);
    setEditingDataset(null);
  };

  // 处理保存数据集
  const handleSaveDataset = async (datasetData) => {
    try {
      if (editingDataset) {
        await api.callApi("datasetUpdate", {
          params: { id: editingDataset.id },
          body: datasetData,
        });
      } else {
        await api.callApi("datasetCreate", {
          body: datasetData,
        });
      }
      handleCloseConfigModal();
      fetchDatasets();
      toast?.show({
        message: editingDataset ? "数据集更新成功" : "数据集创建成功",
        type: ToastType.success,
      });
    } catch (error) {
      console.error("Failed to save dataset:", error);
      throw error;
    }
  };

  // 处理删除数据集
  const handleDeleteDatasets = async () => {
    const selectedIds = Object.keys(selectedRows).filter((key) => selectedRows[key]);
    if (selectedIds.length === 0) {
      toast?.show({
        message: "请先选择要删除的数据集",
        type: ToastType.warning,
      });
      return;
    }

    const result = await confirm({
      title: "确认删除",
      body: `确定要删除选中的 ${selectedIds.length} 个数据集吗？此操作不可恢复。`,
    });

    if (result) {
      try {
        await api.callApi("datasetsBatchDelete", {
          body: { ids: selectedIds.map((id) => Number.parseInt(id)) },
        });
        setSelectedRows({});
        fetchDatasets();
        toast?.show({
          message: `成功删除 ${selectedIds.length} 个数据集`,
          type: ToastType.success,
        });
      } catch (error) {
        console.error("Failed to delete datasets:", error);
        toast?.show({
          message: "删除失败，请稍后重试",
          type: ToastType.error,
        });
      }
    }
  };

  // 获取质量等级和颜色
  const getQualityInfo = (score) => {
    if (score >= 90) {
      return { level: "优秀", color: "#2e7d32", bgColor: "#e8f5e9" };
    } else if (score >= 80) {
      return { level: "良好", color: "#1976d2", bgColor: "#e3f2fd" };
    } else {
      return { level: "待整改", color: "#c62828", bgColor: "#ffebee" };
    }
  };

  // 格式化数据量
  const formatDataCount = (count) => {
    if (!count) return "0";
    return count.toLocaleString("zh-CN");
  };

  // 表格列定义
  const columns = [
    {
      accessorKey: "name",
      header: "数据集名称",
      cell: ({ row }) => {
        const dataset = row.original;
        if (!dataset) return null;

        // 使用数据集的数据量（根据选择的数据条目数量决定）
        const dataCount = dataset.data_count !== undefined && dataset.data_count !== null ? dataset.data_count : 0;

        return (
          <div className={rootClass.elem("name-cell")}>
            <Typography variant="body1" className={rootClass.elem("name-text")}>
              {dataset.name || "-"}
            </Typography>
            {dataCount !== undefined && dataCount !== null && (
              <div className={rootClass.elem("data-count")}>数据量：{formatDataCount(dataCount)}条</div>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: "group",
      header: "关联分组",
      cell: ({ row }) => {
        const dataset = row.original;
        if (!dataset) return null;

        const group = dataset.group_display || dataset.group || "-";
        return <div className={rootClass.elem("group-badge")}>{group}</div>;
      },
    },
    {
      accessorKey: "quality_score",
      header: "质量评分",
      cell: ({ row }) => {
        const dataset = row.original;
        if (!dataset) return null;

        const score = dataset.quality_score || 0;
        const qualityInfo = getQualityInfo(score);

        return (
          <div className={rootClass.elem("quality-cell")}>
            <span className={rootClass.elem("quality-score")} style={{ color: qualityInfo.color }}>
              {score}分
            </span>
            <span
              className={rootClass.elem("quality-level")}
              style={{ color: qualityInfo.color, backgroundColor: qualityInfo.bgColor }}
            >
              {qualityInfo.level}
            </span>
          </div>
        );
      },
    },
    {
      accessorKey: "tasks",
      header: "关联任务",
      cell: ({ row }) => {
        const dataset = row.original;
        if (!dataset) return null;

        const tasks = dataset.tasks || [];
        if (tasks.length === 0) {
          return <span>-</span>;
        }

        const displayTasks = tasks.slice(0, 2);
        const remainingCount = tasks.length - 2;

        const openTaskList = (e) => {
          e.stopPropagation();
          setEditingDataset(dataset);
          setTaskListModalMode("view");
          setShowTaskListModal(true);
        };

        return (
          <div className={rootClass.elem("tasks-cell")}>
            {displayTasks.map((task, index) => (
              <span
                key={task.id || index}
                className={rootClass.elem("task-badge")}
                onClick={openTaskList}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openTaskList(e);
                  }
                }}
              >
                {task.name || task.task_name || "-"}
              </span>
            ))}
            {remainingCount > 0 && (
              <span
                className={rootClass.elem("task-more")}
                onClick={openTaskList}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openTaskList(e);
                  }
                }}
              >
                +{remainingCount}
              </span>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: "actions",
      header: "操作",
      cell: ({ row }) => {
        const dataset = row.original;
        if (!dataset) return null;

        return (
          <div className={rootClass.elem("actions-cell")}>
            <span
              className={rootClass.elem("action-link")}
              onClick={(e) => {
                e.stopPropagation();
                handleEditDataset(dataset);
              }}
            >
              详情
            </span>
            <span className={rootClass.elem("action-sep")}> </span>
            <span
              className={rootClass.elem("action-link")}
              onClick={(e) => {
                e.stopPropagation();
                handleEditDataset(dataset);
              }}
            >
              配置
            </span>
          </div>
        );
      },
    },
  ];

  // 处理行选择变化
  const handleRowSelectionChange = (updater) => {
    setSelectedRows((prev) => {
      const newSelection = typeof updater === "function" ? updater(prev) : updater;
      return newSelection;
    });
  };

  // 获取搜索条件文本
  const getSearchConditionsText = () => {
    const conditions = [];
    if (groupFilter !== "all") {
      const groupLabel = groupFilterOptions.find((opt) => opt.value === groupFilter)?.label;
      conditions.push(`分组: ${groupLabel}`);
    }
    if (qualityFilter !== "all") {
      const qualityLabel = qualityFilterOptions.find((opt) => opt.value === qualityFilter)?.label;
      conditions.push(`质量: ${qualityLabel}`);
    }
    if (taskFilter !== "all" && selectedTask) {
      conditions.push(`任务: ${selectedTask.name || selectedTask.task_name || "-"}`);
    }
    return conditions.join(" | ");
  };

  // 如果打开了配置页面，显示配置页面而不是数据集列表
  if (showConfigModal) {
    return (
      <div className={rootClass.toClassName()}>
        <DatasetConfigModal
          dataset={editingDataset}
          onClose={handleCloseConfigModal}
          onSave={handleSaveDataset}
          open={true}
        />
      </div>
    );
  }

  return (
    <>
      {/* 搜索操作栏 */}
      <div className={rootClass.elem("search-bar")}>
        <div className={rootClass.elem("search-left")}>
          <div className={rootClass.elem("filter-select")}>
            <Select value={groupFilter} onChange={handleGroupFilterChange} options={groupFilterOptions} />
          </div>

          <div className={rootClass.elem("filter-select")}>
            <Select value={qualityFilter} onChange={handleQualityFilterChange} options={qualityFilterOptions} />
          </div>

          <div className={rootClass.elem("filter-select")}>
            <Button
              variant="ghost"
              size="small"
              onClick={handleTaskFilterClick}
              className={rootClass.elem("task-filter-btn")}
            >
              {selectedTask ? selectedTask.name || selectedTask.task_name || "已选择任务" : "全部任务"}
            </Button>
          </div>

          {hasSearchConditions && (
            <Button
              variant="ghost"
              size="small"
              onClick={handleClearConditions}
              className={rootClass.elem("clear-btn")}
            >
              × 清除条件
            </Button>
          )}
        </div>

        <div className={rootClass.elem("search-right")}>
          <Button variant="primary" size="small" onClick={handleCreateDataset}>
            新增数据集
          </Button>
          <Button variant="ghost" size="small" onClick={handleDeleteDatasets}>
            删除
          </Button>
        </div>
      </div>

      {/* 搜索条件展示行 */}
      {hasSearchConditions && (
        <div className={rootClass.elem("search-conditions")}>
          <Typography variant="body2">{getSearchConditionsText()}</Typography>
        </div>
      )}

      {/* 数据集列表 */}
      <div className={rootClass.elem("content")}>
        {networkState === "loading" && <div className={rootClass.elem("loading")}>加载中...</div>}
        {networkState === "error" && <div className={rootClass.elem("error")}>加载失败，请稍后重试</div>}
        {(networkState === "loaded" || networkState === null) && (
          <DataTable
            data={datasets}
            columns={columns}
            selectable={true}
            rowSelection={selectedRows}
            onRowSelectionChange={handleRowSelectionChange}
            isLoading={networkState === "loading"}
            emptyState={{
              title: "暂无数据集",
              description: '点击"新增数据集"按钮创建',
            }}
          />
        )}
      </div>

      {/* 任务列表弹窗 */}
      {showTaskListModal && (
        <TaskListModal
          mode={taskListModalMode}
          selectedTask={selectedTask}
          onClose={() => {
            if (taskListModalMode === "view") {
              setShowTaskListModal(false);
            } else {
              handleTaskSelect(null);
            }
          }}
          onSelect={handleTaskSelect}
        />
      )}
    </>
  );
};

// 页面配置
DatasetsPage.title = "数据集管理";
DatasetsPage.path = "/datasets";
DatasetsPage.exact = true;
