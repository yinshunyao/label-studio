import React, { useState, useEffect, useCallback, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Button, DataTable, Typography, Select, useToast, ToastType } from "@humansignal/ui";
import { ApiContext } from "../../providers/ApiProvider";
import { useAbortController, useUpdatePageTitle } from "@humansignal/core";
import { cn } from "../../utils/bem";
import { confirm } from "../../components/Modal/Modal";
import { Input } from "../../components/Form";
import "./Datasets.scss";

const rootClass = cn("datasets");

export const DatasetsPage = () => {
  const api = React.useContext(ApiContext);
  const toast = useToast();
  const abortController = useAbortController();
  const [datasets, setDatasets] = useState([]);
  const [networkState, setNetworkState] = useState(null);
  const [scenarioList, setScenarioList] = useState([]);
  const [scenarioFilter, setScenarioFilter] = useState("all");
  const [scenarioDropdownOpen, setScenarioDropdownOpen] = useState(false);
  const [scenarioHoverL1, setScenarioHoverL1] = useState(null);
  const [scenarioDropdownRect, setScenarioDropdownRect] = useState(null);
  const scenarioFilterWrapperRef = useRef(null);
  const scenarioTriggerRef = useRef(null);
  const [nameFilter, setNameFilter] = useState("");

  const [showImportModal, setShowImportModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [detailDataset, setDetailDataset] = useState(null);
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportDataset, setExportDataset] = useState(null);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [configDataset, setConfigDataset] = useState(null);

  useUpdatePageTitle("高质量数据集 > 数据集库");

  const l1Scenarios = scenarioList.filter((s) => Number(s.level) === 1);
  const l2ScenariosForHover = scenarioHoverL1
    ? scenarioList.filter((s) => Number(s.level) === 2 && String(s.parent_scenario || "") === String(scenarioHoverL1))
    : [];

  // 获取数据集列表
  const fetchDatasets = useCallback(async () => {
    setNetworkState("loading");
    abortController.renew();

    try {
      const params = {};
      if (scenarioFilter !== "all") params.business_scenario = scenarioFilter;
      if (nameFilter.trim()) params.name = nameFilter.trim();

      const data = await api.callApi("datasetsList", {
        params,
        signal: abortController.controller.current.signal,
        errorFilter: (e) => {
          if (e.error && e.error.includes("aborted")) {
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
      console.error("Failed to fetch datasets:", error);
      setNetworkState("error");
    }
  }, [api, abortController, scenarioFilter, nameFilter]);

  useEffect(() => {
    fetchDatasets();
  }, [fetchDatasets]);

  useEffect(() => {
    api
      .callApi("dataSourceScenarioList", { suppressError: true })
      .then((res) => {
        const data = res?.response ?? res ?? [];
        setScenarioList(Array.isArray(data) ? data : []);
      })
      .catch(() => setScenarioList([]));
  }, [api]);

  useLayoutEffect(() => {
    if (!scenarioDropdownOpen || !scenarioTriggerRef.current) {
      setScenarioDropdownRect(null);
      return;
    }
    const updateRect = () => {
      if (scenarioTriggerRef.current) {
        const rect = scenarioTriggerRef.current.getBoundingClientRect();
        setScenarioDropdownRect({ left: rect.left, top: rect.bottom + 4 });
      }
    };
    updateRect();
    window.addEventListener("scroll", updateRect, true);
    window.addEventListener("resize", updateRect);
    return () => {
      window.removeEventListener("scroll", updateRect, true);
      window.removeEventListener("resize", updateRect);
    };
  }, [scenarioDropdownOpen]);

  useEffect(() => {
    if (!scenarioDropdownOpen) return;
    const onMouseDown = (e) => {
      if (scenarioFilterWrapperRef.current && !scenarioFilterWrapperRef.current.contains(e.target)) {
        const portalRoot = document.getElementById("datasets-scenario-dropdown-portal");
        if (portalRoot && portalRoot.contains(e.target)) return;
        setScenarioDropdownOpen(false);
        setScenarioHoverL1(null);
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [scenarioDropdownOpen]);

  const handleSearch = () => {
    fetchDatasets();
  };

  const handleScenarioFilterChange = (value) => {
    setScenarioFilter(value);
    setScenarioDropdownOpen(false);
    setScenarioHoverL1(null);
  };

  const getScenarioFilterLabel = () => {
    if (!scenarioFilter || scenarioFilter === "all") return "全部场景";
    const byId = scenarioList.find((s) => String(s.id) === String(scenarioFilter));
    if (byId) return byId.name;
    const byCode = scenarioList.find((s) => String(s.code || "") === String(scenarioFilter));
    return byCode ? byCode.name : String(scenarioFilter);
  };

  const handleDeleteDataset = async (dataset) => {
    const confirmed = await new Promise((resolve) => {
      confirm({
        title: "确认删除",
        body: `确定要删除数据集 "${dataset.name}" 吗？删除后将标记为已删除，不可再查询。`,
        onOk: () => resolve(true),
        onCancel: () => resolve(false),
      });
    });

    if (!confirmed) return;

    try {
      await api.callApi("datasetDelete", {
        params: { id: dataset.id },
      });
      fetchDatasets();
      toast?.show({
        message: "删除成功",
        type: ToastType.success,
      });
    } catch (error) {
      console.error("Failed to delete dataset:", error);
      toast?.show({
        message: "删除失败，请稍后重试",
        type: ToastType.error,
      });
    }
  };

  const formatPercent = (value) => {
    if (value === null || value === undefined || Number.isNaN(Number(value))) return "-";
    return `${Number(value).toFixed(2)}%`;
  };

  const formatStatus = (status) => {
    if (status === "draft") return "草稿";
    if (status === "published") return "已发布";
    return status || "-";
  };

  const resolveScenarioNames = (ids = []) => {
    if (!Array.isArray(ids) || ids.length === 0) return "-";
    return ids
      .map((id) => scenarioList.find((s) => String(s.id) === String(id))?.name || id)
      .join(" / ");
  };

  const columns = [
    {
      accessorKey: "name",
      header: "数据集名称",
      size: 220,
      cell: ({ row }) => {
        const dataset = row.original;
        return dataset?.name || "-";
      },
    },
    {
      accessorKey: "protocol_type",
      header: "协议/类型",
      size: 150,
      cell: ({ row }) => {
        const dataset = row.original;
        if (!dataset) return "-";
        const protocol = dataset.protocol_type || "-";
        const dataType = dataset.data_source_category || "-";
        return `${protocol}/${dataType}`;
      },
    },
    {
      accessorKey: "data_count",
      header: "数据量",
      size: 88,
      cell: ({ row }) => <span className={rootClass.elem("compact-number-cell")}>{row.original?.data_count ?? 0}</span>,
    },
    {
      accessorKey: "business_scenario_ids",
      header: "业务场景",
      size: 120,
      cell: ({ row }) => {
        const text = resolveScenarioNames(row.original?.business_scenario_ids || []);
        return (
          <span className={rootClass.elem("scenario-cell")} title={text}>
            {text}
          </span>
        );
      },
    },
    {
      accessorKey: "quality_score",
      header: "质量评分(%)",
      size: 110,
      cell: ({ row }) => (
        <span className={rootClass.elem("compact-number-cell")}>{formatPercent(row.original?.quality_score)}</span>
      ),
    },
    {
      accessorKey: "accuracy_score",
      header: "准确率(%)",
      size: 110,
      cell: ({ row }) => (
        <span className={rootClass.elem("compact-number-cell")}>{formatPercent(row.original?.accuracy_score)}</span>
      ),
    },
    {
      accessorKey: "status",
      header: "状态",
      size: 72,
      cell: ({ row }) => <span className={rootClass.elem("status-cell")}>{formatStatus(row.original?.status)}</span>,
    },
    {
      accessorKey: "actions",
      header: "操作",
      size: 230,
      cell: ({ row }) => {
        const dataset = row.original;
        if (!dataset) return "-";
        const sourceProjectId = dataset?.source_project?.id;

        return (
          <div className={rootClass.elem("actions-cell")}>
            <span
              className={rootClass.elem("action-link")}
              onClick={(e) => {
                e.stopPropagation();
                setConfigDataset(dataset);
                setShowConfigModal(true);
              }}
            >
              配置
            </span>
            <span
              className={rootClass.elem("action-link")}
              onClick={(e) => {
                e.stopPropagation();
                setDetailDataset(dataset);
                setShowDetailModal(true);
              }}
            >
              详情
            </span>
            <span
              className={rootClass.elem("action-link")}
              onClick={(e) => {
                e.stopPropagation();
                if (!sourceProjectId) {
                  toast?.show({ message: "该数据集未关联标注任务，无法预览", type: ToastType.warning });
                  return;
                }
                window.open(`/projects/${sourceProjectId}/data?view=1`, "_blank");
              }}
            >
              预览
            </span>
            <span
              className={rootClass.elem("action-link")}
              onClick={(e) => {
                e.stopPropagation();
                if (!sourceProjectId) {
                  toast?.show({ message: "该数据集未关联标注任务，无法导出", type: ToastType.warning });
                  return;
                }
                setExportDataset(dataset);
                setShowExportModal(true);
              }}
            >
              导出
            </span>
            <span
              className={rootClass.elem("action-link")}
              onClick={(e) => {
                e.stopPropagation();
                handleDeleteDataset(dataset);
              }}
            >
              删除
            </span>
          </div>
        );
      },
    },
  ];

  return (
    <div className={rootClass.toClassName()}>
      <div className={rootClass.elem("search-bar")}>
        <div className={rootClass.elem("search-left")}>
          <div className={rootClass.elem("scenario-filter-wrapper")} ref={scenarioFilterWrapperRef}>
            <button
              ref={scenarioTriggerRef}
              type="button"
              className={rootClass.elem("scenario-filter-trigger")}
              onClick={() => setScenarioDropdownOpen((v) => !v)}
            >
              {getScenarioFilterLabel()}
            </button>
            {scenarioDropdownOpen &&
              scenarioDropdownRect &&
              createPortal(
                <div
                  id="datasets-scenario-dropdown-portal"
                  className={rootClass.elem("scenario-dropdown-portal")}
                  style={{
                    position: "fixed",
                    left: scenarioDropdownRect.left,
                    top: scenarioDropdownRect.top,
                    zIndex: 1050,
                  }}
                >
                  <div
                    className={rootClass.elem("scenario-dropdown")}
                    onMouseLeave={() => setScenarioHoverL1(null)}
                    role="listbox"
                  >
                    <div className={rootClass.elem("scenario-dropdown-inner")}>
                      <div className={rootClass.elem("scenario-l1-list")}>
                        <button
                          type="button"
                          className={rootClass.elem("scenario-option").mod({
                            active: scenarioFilter === "all",
                          })}
                          onClick={() => handleScenarioFilterChange("all")}
                        >
                          全部场景
                        </button>
                        {l1Scenarios.map((s) => {
                          const l1Value = s.code || s.id;
                          return (
                            <button
                              key={s.id}
                              type="button"
                              className={rootClass.elem("scenario-option").mod({
                                active: String(scenarioFilter) === String(l1Value),
                                hover: scenarioHoverL1 === s.id,
                              })}
                              onMouseEnter={() => setScenarioHoverL1(s.id)}
                              onMouseOver={() => setScenarioHoverL1(s.id)}
                              onClick={() => handleScenarioFilterChange(l1Value)}
                            >
                              {s.name}
                            </button>
                          );
                        })}
                      </div>
                      {scenarioHoverL1 && l2ScenariosForHover.length > 0 ? (
                        <div className={rootClass.elem("scenario-l2-list")}>
                          {l2ScenariosForHover.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              className={rootClass.elem("scenario-option").mod({
                                active: String(scenarioFilter) === String(s.id),
                              })}
                              onClick={() => handleScenarioFilterChange(s.id)}
                            >
                              {s.name}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className={rootClass.elem("scenario-l2-placeholder")}>
                          {scenarioList.length > 0 ? "悬停左侧一级场景显示二级" : "加载中..."}
                        </div>
                      )}
                    </div>
                  </div>
                </div>,
                document.body,
              )}
          </div>
          <div className={rootClass.elem("search-input-wrapper")}>
            <Input
              value={nameFilter}
              onChange={(e) => setNameFilter(e.target.value)}
              placeholder="数据集名称模糊搜索"
              onKeyPress={(e) => {
                if (e.key === "Enter") handleSearch();
              }}
            />
          </div>
          <Button variant="primary" size="small" look="outlined" onClick={handleSearch}>
            搜索
          </Button>
        </div>

        <div className={rootClass.elem("search-right")}>
          <Button variant="primary" size="small" onClick={() => setShowImportModal(true)}>
            导入生成数据集
          </Button>
        </div>
      </div>

      <div className={rootClass.elem("content")}>
        {networkState === "loading" && <div className={rootClass.elem("loading")}>加载中...</div>}
        {networkState === "error" && <div className={rootClass.elem("error")}>加载失败，请稍后重试</div>}
        {(networkState === "loaded" || networkState === null) && (
          <DataTable
            data={datasets}
            columns={columns}
            isLoading={networkState === "loading"}
            emptyState={{
              title: "暂无数据集库数据",
              description: '点击"导入生成数据集"创建',
            }}
          />
        )}
      </div>

      {showImportModal && (
        <DatasetImportConfigModal
          api={api}
          mode="create"
          scenarios={scenarioList}
          onClose={() => setShowImportModal(false)}
          onSuccess={() => {
            setShowImportModal(false);
            fetchDatasets();
          }}
        />
      )}

      {showDetailModal && detailDataset && (
        <DatasetDetailModal
          dataset={detailDataset}
          scenarios={scenarioList}
          onClose={() => {
            setShowDetailModal(false);
            setDetailDataset(null);
          }}
        />
      )}

      {showExportModal && exportDataset && (
        <ExportFormatModal
          api={api}
          dataset={exportDataset}
          onClose={() => {
            setShowExportModal(false);
            setExportDataset(null);
          }}
        />
      )}

      {showConfigModal && configDataset && (
        <DatasetImportConfigModal
          api={api}
          mode="config"
          dataset={configDataset}
          scenarios={scenarioList}
          onClose={() => {
            setShowConfigModal(false);
            setConfigDataset(null);
          }}
          onSuccess={() => {
            setShowConfigModal(false);
            setConfigDataset(null);
            fetchDatasets();
          }}
        />
      )}
    </div>
  );
};

// 页面配置
DatasetsPage.title = "数据集库";
DatasetsPage.path = "/hq-dataset";
DatasetsPage.exact = true;

const DatasetImportConfigModal = ({ api, mode = "create", dataset = null, scenarios, onClose, onSuccess }) => {
  const toast = useToast();
  const isConfigMode = mode === "config";
  const editable = !isConfigMode || dataset?.status === "draft";
  const [sourceType, setSourceType] = useState(dataset?.source_type || "annotation_task");
  const [datasetName, setDatasetName] = useState(dataset?.name || "");
  const [taskSearch, setTaskSearch] = useState("");
  const [taskScenario, setTaskScenario] = useState("all");
  const [taskScenarioDropdownOpen, setTaskScenarioDropdownOpen] = useState(false);
  const [taskScenarioHoverL1, setTaskScenarioHoverL1] = useState(null);
  const [taskScenarioDropdownRect, setTaskScenarioDropdownRect] = useState(null);
  const taskScenarioFilterWrapperRef = useRef(null);
  const taskScenarioTriggerRef = useRef(null);
  const [taskLoading, setTaskLoading] = useState(false);
  const [tasks, setTasks] = useState([]);
  const [selectedTaskId, setSelectedTaskId] = useState(dataset?.source_project?.id ?? null);
  const [saving, setSaving] = useState(false);

  const taskL1Scenarios = scenarios.filter((s) => Number(s.level) === 1);
  const taskL2ScenariosForHover = taskScenarioHoverL1
    ? scenarios.filter((s) => Number(s.level) === 2 && String(s.parent_scenario || "") === String(taskScenarioHoverL1))
    : [];

  useEffect(() => {
    if (!isConfigMode || !dataset) return;
    setSourceType(dataset?.source_type || "annotation_task");
    setDatasetName(dataset?.name || "");
    setSelectedTaskId(dataset?.source_project?.id ?? null);
  }, [isConfigMode, dataset]);

  useLayoutEffect(() => {
    if (!taskScenarioDropdownOpen || !taskScenarioTriggerRef.current) {
      setTaskScenarioDropdownRect(null);
      return;
    }
    const updateRect = () => {
      if (taskScenarioTriggerRef.current) {
        const rect = taskScenarioTriggerRef.current.getBoundingClientRect();
        setTaskScenarioDropdownRect({ left: rect.left, top: rect.bottom + 4 });
      }
    };
    updateRect();
    window.addEventListener("scroll", updateRect, true);
    window.addEventListener("resize", updateRect);
    return () => {
      window.removeEventListener("scroll", updateRect, true);
      window.removeEventListener("resize", updateRect);
    };
  }, [taskScenarioDropdownOpen]);

  useEffect(() => {
    if (!taskScenarioDropdownOpen) return;
    const onMouseDown = (e) => {
      if (taskScenarioFilterWrapperRef.current && !taskScenarioFilterWrapperRef.current.contains(e.target)) {
        const portalRoot = document.getElementById("datasets-import-task-scenario-dropdown-portal");
        if (portalRoot && portalRoot.contains(e.target)) return;
        setTaskScenarioDropdownOpen(false);
        setTaskScenarioHoverL1(null);
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [taskScenarioDropdownOpen]);

  const loadTasks = useCallback(async () => {
    setTaskLoading(true);
    try {
      const params = {};
      if (taskSearch.trim()) params.search = taskSearch.trim();
      if (taskScenario !== "all") params.business_scenario = taskScenario;
      if (isConfigMode && dataset?.source_project?.id) params.include_project_id = dataset.source_project.id;
      const data = await api.callApi("datasetsImportableTasks", { params });
      setTasks(data?.results || []);
    } catch (error) {
      setTasks([]);
      toast?.show({ message: "加载可导入任务失败", type: ToastType.error });
    } finally {
      setTaskLoading(false);
    }
  }, [api, taskSearch, taskScenario, toast, isConfigMode, dataset]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const selectedTask = tasks.find((item) => String(item.id) === String(selectedTaskId));

  const getTaskScenarioFilterLabel = () => {
    if (!taskScenario || taskScenario === "all") return "全部场景";
    const byId = scenarios.find((s) => String(s.id) === String(taskScenario));
    if (byId) return byId.name;
    const byCode = scenarios.find((s) => String(s.code || "") === String(taskScenario));
    return byCode ? byCode.name : String(taskScenario);
  };

  const handleTaskScenarioFilterChange = (value) => {
    setTaskScenario(value);
    setTaskScenarioDropdownOpen(false);
    setTaskScenarioHoverL1(null);
  };

  const taskColumns = [
    { accessorKey: "title", header: "任务名称" },
    { accessorKey: "project_status", header: "状态" },
    { accessorKey: "data_count", header: "数据量" },
    {
      accessorKey: "business_scenario_ids",
      header: "业务场景",
      cell: ({ row }) => {
        const ids = row.original?.business_scenario_ids || [];
        if (!ids.length) return "-";
        return ids.map((id) => scenarios.find((s) => String(s.id) === String(id))?.name || id).join(" / ");
      },
    },
    {
      accessorKey: "quality_score",
      header: "质量评分(%)",
      cell: ({ row }) =>
        row.original?.quality_score === null || row.original?.quality_score === undefined
          ? "-"
          : `${Number(row.original.quality_score).toFixed(2)}%`,
    },
    {
      accessorKey: "accuracy_score",
      header: "准确率(%)",
      cell: ({ row }) =>
        row.original?.accuracy_score === null || row.original?.accuracy_score === undefined
          ? "-"
          : `${Number(row.original.accuracy_score).toFixed(2)}%`,
    },
  ];

  const doImport = async (saveAsDraft) => {
    if (!editable) {
      toast?.show({ message: "已发布数据集仅支持查看配置", type: ToastType.warning });
      return;
    }
    if (!selectedTask) {
      toast?.show({ message: "请先选择标注任务", type: ToastType.warning });
      return;
    }
    if (sourceType !== "annotation_task") {
      toast?.show({ message: "当前仅支持从标注任务导入", type: ToastType.warning });
      return;
    }
    setSaving(true);
    try {
      const body = {
        source_type: sourceType,
        source_project_id: selectedTask.id,
        name: datasetName.trim() || undefined,
        save_as_draft: saveAsDraft,
      };
      if (isConfigMode) {
        await api.callApi("datasetsConfigureFromTask", {
          body: {
            dataset_id: dataset?.id,
            ...body,
          },
        });
      } else {
        await api.callApi("datasetsImportFromTask", { body });
      }
      toast?.show({
        message: saveAsDraft ? "草稿保存成功" : "数据集发布成功",
        type: ToastType.success,
      });
      onSuccess?.();
    } catch (error) {
      toast?.show({ message: error?.error || "导入生成失败", type: ToastType.error });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={rootClass.elem("overlay")}>
      <div className={rootClass.elem("modal").mod({ import: true })}>
        <div className={rootClass.elem("modal-header")}>
          <div>
            <Typography variant="h4">{isConfigMode ? "配置数据集" : "导入生成数据集"}</Typography>
            <div className={rootClass.elem("modal-subtitle")}>
              {isConfigMode
                ? editable
                  ? "复用导入页面修改配置，支持保存草稿或发布"
                  : "当前数据集已发布，仅支持查看配置"
                : "从已完成标注任务创建高质量数据集"}
            </div>
          </div>
          <Button variant="ghost" size="small" onClick={onClose}>
            ×
          </Button>
        </div>
        <div className={rootClass.elem("modal-body").mod({ import: true })}>
          <div className={rootClass.elem("modal-section")}>
            <div className={rootClass.elem("modal-section-title")}>第1部分：导入方式</div>
            <div className={rootClass.elem("modal-section-hint")}>本期仅支持从标注任务导入，数据平台入口预留。</div>
            <Select
              value={sourceType}
              onChange={(value) => {
                if (!editable) return;
                setSourceType(value);
              }}
              disabled={!editable}
              triggerClassName={rootClass.elem("source-type-select-trigger").toClassName()}
              options={[
                { value: "annotation_task", label: "从标注任务" },
                { value: "data_platform", label: "从数据平台（预留）" },
              ]}
            />
          </div>

          <div className={rootClass.elem("modal-section")}>
            <div className={rootClass.elem("modal-section-title")}>第2部分：选取数据</div>
            <div className={rootClass.elem("modal-section-hint")}>仅展示状态为“已完成”的标注任务。</div>
            <div className={rootClass.elem("inline-filters")}>
              <div className={rootClass.elem("scenario-filter-wrapper")} ref={taskScenarioFilterWrapperRef}>
                <button
                  ref={taskScenarioTriggerRef}
                  type="button"
                  className={rootClass.elem("scenario-filter-trigger")}
                  onClick={() => editable && setTaskScenarioDropdownOpen((v) => !v)}
                  disabled={!editable}
                >
                  {getTaskScenarioFilterLabel()}
                </button>
                {taskScenarioDropdownOpen &&
                  taskScenarioDropdownRect &&
                  createPortal(
                    <div
                      id="datasets-import-task-scenario-dropdown-portal"
                      className={rootClass.elem("scenario-dropdown-portal")}
                      style={{
                        position: "fixed",
                        left: taskScenarioDropdownRect.left,
                        top: taskScenarioDropdownRect.top,
                        zIndex: 1060,
                      }}
                    >
                      <div
                        className={rootClass.elem("scenario-dropdown")}
                        onMouseLeave={() => setTaskScenarioHoverL1(null)}
                        role="listbox"
                      >
                        <div className={rootClass.elem("scenario-dropdown-inner")}>
                          <div className={rootClass.elem("scenario-l1-list")}>
                            <button
                              type="button"
                              className={rootClass.elem("scenario-option").mod({
                                active: taskScenario === "all",
                              })}
                              onClick={() => handleTaskScenarioFilterChange("all")}
                            >
                              全部场景
                            </button>
                            {taskL1Scenarios.map((s) => {
                              const l1Value = s.code || s.id;
                              return (
                                <button
                                  key={s.id}
                                  type="button"
                                  className={rootClass.elem("scenario-option").mod({
                                    active: String(taskScenario) === String(l1Value),
                                    hover: taskScenarioHoverL1 === s.id,
                                  })}
                                  onMouseEnter={() => setTaskScenarioHoverL1(s.id)}
                                  onMouseOver={() => setTaskScenarioHoverL1(s.id)}
                                  onClick={() => handleTaskScenarioFilterChange(l1Value)}
                                >
                                  {s.name}
                                </button>
                              );
                            })}
                          </div>
                          {taskScenarioHoverL1 && taskL2ScenariosForHover.length > 0 ? (
                            <div className={rootClass.elem("scenario-l2-list")}>
                              {taskL2ScenariosForHover.map((s) => (
                                <button
                                  key={s.id}
                                  type="button"
                                  className={rootClass.elem("scenario-option").mod({
                                    active: String(taskScenario) === String(s.id),
                                  })}
                                  onClick={() => handleTaskScenarioFilterChange(s.id)}
                                >
                                  {s.name}
                                </button>
                              ))}
                            </div>
                          ) : (
                            <div className={rootClass.elem("scenario-l2-placeholder")}>
                              {scenarios.length > 0 ? "悬停左侧一级场景显示二级" : "加载中..."}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>,
                    document.body,
                  )}
              </div>
              <Input
                value={taskSearch}
                onChange={(e) => editable && setTaskSearch(e.target.value)}
                disabled={!editable}
                placeholder="任务名称搜索"
                onKeyPress={(e) => {
                  if (editable && e.key === "Enter") loadTasks();
                }}
              />
              <Button variant="ghost" size="small" onClick={loadTasks} disabled={!editable}>
                搜索
              </Button>
            </div>

            <div className={rootClass.elem("table-wrap")}>
              <DataTable
                data={tasks}
                columns={taskColumns}
                selectable={editable}
                rowSelection={selectedTaskId ? { [selectedTaskId]: true } : {}}
                onRowSelectionChange={(next) => {
                  if (!editable) return;
                  const selected = typeof next === "function" ? next({}) : next;
                  const first = Object.keys(selected).find((k) => selected[k]);
                  setSelectedTaskId(first ? Number(first) : null);
                }}
                onRowClick={(row) => {
                  if (!editable) return;
                  setSelectedTaskId(row.original?.id);
                }}
                isLoading={taskLoading}
                emptyState={{
                  title: "没有可导入的标注任务",
                  description: "请检查筛选条件或确保有已完成的标注任务。",
                }}
              />
            </div>
          </div>

          <div className={rootClass.elem("modal-section")}>
            <div className={rootClass.elem("modal-section-title")}>第3部分：数据集命名</div>
            <div className={rootClass.elem("field-label")}>数据集名称（可选）</div>
            <div className={rootClass.elem("field-help")}>不填写时默认使用所选任务名称。</div>
            <div className={rootClass.elem("table-wrap")}>
              <Input
                value={datasetName}
                onChange={(e) => editable && setDatasetName(e.target.value)}
                disabled={!editable}
                placeholder="数据集名称（可选，默认使用任务名称）"
              />
            </div>
          </div>
        </div>
        <div className={rootClass.elem("modal-footer")}>
          <Button variant="ghost" onClick={onClose}>
            {editable ? "取消" : "关闭"}
          </Button>
          {editable && (
            <>
              <Button variant="ghost" onClick={() => doImport(true)} disabled={saving}>
                保存草稿
              </Button>
              <Button variant="primary" onClick={() => doImport(false)} disabled={saving}>
                {isConfigMode ? "发布" : "立即发布"}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

const SOURCE_TYPE_LABELS = {
  annotation_task: "从标注任务",
  data_platform: "从数据平台",
};

const DATASET_STATUS_LABELS = {
  draft: "草稿",
  published: "已发布",
};

const DatasetDetailModal = ({ dataset, scenarios, onClose }) => {
  const formatMetricPercent = (value) => {
    if (value === null || value === undefined || Number.isNaN(Number(value))) return "-";
    return `${Number(value).toFixed(2)}%`;
  };

  const sourceTypeText = SOURCE_TYPE_LABELS[dataset?.source_type] || dataset?.source_type || "-";
  const statusText = DATASET_STATUS_LABELS[dataset?.status] || dataset?.status || "-";
  const protocolTypeText = `${dataset?.protocol_type || "-"}/${dataset?.data_source_category || "-"}`;
  const scenarioText = (() => {
    const ids = dataset?.business_scenario_ids || [];
    if (!ids.length) return "-";
    return ids.map((id) => scenarios.find((s) => String(s.id) === String(id))?.name || id).join(" / ");
  })();

  return (
    <div className={rootClass.elem("overlay")}>
      <div className={rootClass.elem("modal").mod({ detail: true })}>
        <div className={rootClass.elem("modal-header")}>
          <div>
            <Typography variant="h4">数据集详情</Typography>
            <div className={rootClass.elem("detail-subtitle")}>{dataset?.name || "-"}</div>
          </div>
          <Button variant="ghost" size="small" onClick={onClose}>
            ×
          </Button>
        </div>
        <div className={rootClass.elem("modal-body").mod({ detail: true })}>
          <div className={rootClass.elem("detail-metrics")}>
            <div className={rootClass.elem("detail-metric-card")}>
              <div className={rootClass.elem("detail-metric-label")}>数据量</div>
              <div className={rootClass.elem("detail-metric-value")}>{dataset?.data_count ?? 0}</div>
            </div>
            <div className={rootClass.elem("detail-metric-card")}>
              <div className={rootClass.elem("detail-metric-label")}>质量评分</div>
              <div className={rootClass.elem("detail-metric-value").mod({ highlight: true })}>
                {formatMetricPercent(dataset?.quality_score)}
              </div>
            </div>
            <div className={rootClass.elem("detail-metric-card")}>
              <div className={rootClass.elem("detail-metric-label")}>准确率</div>
              <div className={rootClass.elem("detail-metric-value").mod({ highlight: true })}>
                {formatMetricPercent(dataset?.accuracy_score)}
              </div>
            </div>
          </div>

          <div className={rootClass.elem("detail-section")}>
            <div className={rootClass.elem("detail-section-title")}>基本信息</div>
            <div className={rootClass.elem("detail-grid")}>
              <div className={rootClass.elem("detail-item")}>
                <div className={rootClass.elem("detail-item-label")}>数据集名称</div>
                <div className={rootClass.elem("detail-item-value")}>{dataset?.name || "-"}</div>
              </div>
              <div className={rootClass.elem("detail-item")}>
                <div className={rootClass.elem("detail-item-label")}>导入方式</div>
                <div className={rootClass.elem("detail-item-value")}>{sourceTypeText}</div>
              </div>
              <div className={rootClass.elem("detail-item")}>
                <div className={rootClass.elem("detail-item-label")}>生成状态</div>
                <div className={rootClass.elem("detail-item-value")}>{statusText}</div>
              </div>
            </div>
          </div>

          <div className={rootClass.elem("detail-section")}>
            <div className={rootClass.elem("detail-section-title")}>来源信息</div>
            <div className={rootClass.elem("detail-grid")}>
              <div className={rootClass.elem("detail-item")}>
                <div className={rootClass.elem("detail-item-label")}>来源任务</div>
                <div className={rootClass.elem("detail-item-value")}>{dataset?.source_project?.title || "-"}</div>
              </div>
              <div className={rootClass.elem("detail-item")}>
                <div className={rootClass.elem("detail-item-label")}>任务状态</div>
                <div className={rootClass.elem("detail-item-value")}>{dataset?.source_project?.project_status || "-"}</div>
              </div>
              <div className={rootClass.elem("detail-item")}>
                <div className={rootClass.elem("detail-item-label")}>数据源名称</div>
                <div className={rootClass.elem("detail-item-value")}>{dataset?.data_source_name || "-"}</div>
              </div>
              <div className={rootClass.elem("detail-item")}>
                <div className={rootClass.elem("detail-item-label")}>协议/类型</div>
                <div className={rootClass.elem("detail-item-value")}>{protocolTypeText}</div>
              </div>
            </div>
          </div>

          <div className={rootClass.elem("detail-section")}>
            <div className={rootClass.elem("detail-section-title")}>业务信息</div>
            <div className={rootClass.elem("detail-grid")}>
              <div className={rootClass.elem("detail-item")}>
                <div className={rootClass.elem("detail-item-label")}>业务场景</div>
                <div className={rootClass.elem("detail-item-value")}>{scenarioText}</div>
              </div>
            </div>
          </div>
        </div>
        <div className={rootClass.elem("modal-footer")}>
          <Button variant="primary" onClick={onClose}>
            关闭
          </Button>
        </div>
      </div>
    </div>
  );
};

const ExportFormatModal = ({ api, dataset, onClose }) => {
  const toast = useToast();
  const sourceProjectId = dataset?.source_project?.id;
  const sourceProjectTitle = dataset?.source_project?.title || "-";
  const sourceTemplateName = dataset?.source_project?.template_id || "-";
  const sourceTemplateType = dataset?.source_project?.template_category || "-";
  const templateTypeToChinese = {
    "Computer Vision": "计算机视觉",
    "Natural Language Processing": "自然语言处理",
    "Conversational AI": "对话式AI",
    Audio: "音频",
    TimeSeries: "时序",
  };
  const sourceTemplateTypeLabel =
    sourceTemplateType === "-" ? "-" : templateTypeToChinese[sourceTemplateType] || sourceTemplateType;
  const dataSourceCategory = String(dataset?.data_source_category || "").toLowerCase();
  const [formats, setFormats] = useState([]);
  const [selectedFormat, setSelectedFormat] = useState("");
  const [exporting, setExporting] = useState(false);

  const getPreferredFormatKeywords = useCallback((templateType, templateName) => {
    const type = String(templateType || "").toLowerCase();
    const name = String(templateName || "").toLowerCase();

    if (
      type.includes("computer vision") ||
      type.includes("图像") ||
      type.includes("video") ||
      type.includes("视觉") ||
      name.includes("bbox") ||
      name.includes("polygon") ||
      name.includes("object detection")
    ) {
      return ["coco", "yolo", "voc", "pascal", "label me", "json"];
    }

    if (
      type.includes("natural language") ||
      type.includes("nlp") ||
      type.includes("文本") ||
      name.includes("text")
    ) {
      return ["json", "csv", "conll", "tsv"];
    }

    if (type.includes("audio") || type.includes("语音") || name.includes("audio")) {
      return ["json", "csv"];
    }

    if (type.includes("time") || type.includes("时序") || name.includes("time series")) {
      return ["json", "csv"];
    }

    return ["json"];
  }, []);

  const sortFormatsByTemplate = useCallback(
    (formatList) => {
      const keywords = getPreferredFormatKeywords(sourceTemplateType, sourceTemplateName);
      if (!Array.isArray(formatList) || formatList.length <= 1 || keywords.length === 0) return formatList || [];

      return formatList
        .map((item, index) => {
          const text = `${item?.name || ""} ${item?.title || ""}`.toLowerCase();
          const hitIndex = keywords.findIndex((kw) => text.includes(kw));
          return { item, index, hitIndex };
        })
        .sort((a, b) => {
          const aHit = a.hitIndex >= 0;
          const bHit = b.hitIndex >= 0;
          if (aHit !== bHit) return aHit ? -1 : 1;
          if (aHit && bHit && a.hitIndex !== b.hitIndex) return a.hitIndex - b.hitIndex;
          return a.index - b.index;
        })
        .map((x) => x.item);
    },
    [getPreferredFormatKeywords, sourceTemplateName, sourceTemplateType],
  );

  const filterFormatsByCompatibility = useCallback(
    (formatList) => {
      const list = Array.isArray(formatList) ? formatList : [];
      if (list.length === 0) return [];

      const templateTypeText = String(sourceTemplateType || "").toLowerCase();
      const templateNameText = String(sourceTemplateName || "").toLowerCase();
      const isLikelyImageTask =
        dataSourceCategory.includes("图像") ||
        dataSourceCategory.includes("image") ||
        templateTypeText.includes("computer vision") ||
        templateTypeText.includes("视觉") ||
        templateTypeText.includes("image") ||
        templateNameText.includes("bbox") ||
        templateNameText.includes("polygon") ||
        templateNameText.includes("object detection");

      if (isLikelyImageTask) return list;

      const imageOnlyKeywords = ["yolo", "coco", "voc", "pascal", "brush", "png"];
      const filtered = list.filter((item) => {
        const text = `${item?.name || ""} ${item?.title || ""}`.toLowerCase();
        return !imageOnlyKeywords.some((kw) => text.includes(kw));
      });

      return filtered.length > 0 ? filtered : list;
    },
    [dataSourceCategory, sourceTemplateName, sourceTemplateType],
  );

  useEffect(() => {
    if (!sourceProjectId) return;
    api
      .callApi("exportFormats", { params: { pk: sourceProjectId } })
      .then((data) => {
        const list = Array.isArray(data) ? data : [];
        const compatible = filterFormatsByCompatibility(list);
        const sorted = sortFormatsByTemplate(compatible);
        setFormats(sorted);
        setSelectedFormat((prev) => {
          if (prev && sorted.some((item) => item?.name === prev)) return prev;
          return sorted[0]?.name || "";
        });
      })
      .catch(() => {
        setFormats([]);
      });
  }, [api, sourceProjectId, sortFormatsByTemplate, filterFormatsByCompatibility]);

  const downloadBlob = (blob, filename) => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename || "dataset-export.json";
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const doExport = async () => {
    if (!sourceProjectId || !selectedFormat) return;
    setExporting(true);
    try {
      const query = new URLSearchParams({
        exportType: selectedFormat,
        full: "1",
      });
      if (String(selectedFormat || "").toUpperCase().endsWith("_WITH_IMAGES")) {
        query.set("download_resources", "true");
      }
      const response = await fetch(`${window.APP_SETTINGS.hostname}/api/projects/${sourceProjectId}/export?${query}`, {
        credentials: "include",
      });
      if (!response.ok) {
        throw new Error("export failed");
      }
      const blob = await response.blob();
      const filename = response.headers.get("filename") || `${dataset.name || "dataset"}-${selectedFormat}.json`;
      downloadBlob(blob, filename);
      toast?.show({ message: "导出成功", type: ToastType.success });
      onClose?.();
    } catch (error) {
      toast?.show({ message: "导出失败，请稍后重试", type: ToastType.error });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className={rootClass.elem("overlay")}>
      <div className={rootClass.elem("modal").mod({ export: true })}>
        <div className={rootClass.elem("modal-header")}>
          <div>
            <Typography variant="h4">选择导出格式</Typography>
            <div className={rootClass.elem("modal-subtitle")}>{dataset?.name || "-"}</div>
          </div>
          <Button variant="ghost" size="small" onClick={onClose}>
            ×
          </Button>
        </div>
        <div className={rootClass.elem("modal-body").mod({ export: true })}>
          <div className={rootClass.elem("modal-section")}>
            <div className={rootClass.elem("modal-section-title")}>导出对象</div>
            <div className={rootClass.elem("detail-grid")}>
              <div className={rootClass.elem("detail-item")}>
                <div className={rootClass.elem("detail-item-label")}>数据集</div>
                <div className={rootClass.elem("detail-item-value")}>{dataset?.name || "-"}</div>
              </div>
              <div className={rootClass.elem("detail-item")}>
                <div className={rootClass.elem("detail-item-label")}>来源任务</div>
                <div className={rootClass.elem("detail-item-value")}>{sourceProjectTitle}</div>
              </div>
              <div className={rootClass.elem("detail-item")}>
                <div className={rootClass.elem("detail-item-label")}>标注模板名称</div>
                <div className={rootClass.elem("detail-item-value")}>{sourceTemplateName}</div>
              </div>
              <div className={rootClass.elem("detail-item")}>
                <div className={rootClass.elem("detail-item-label")}>标注模板类型</div>
                <div className={rootClass.elem("detail-item-value")}>{sourceTemplateTypeLabel}</div>
              </div>
            </div>
          </div>
          <div className={rootClass.elem("modal-section")}>
            <div className={rootClass.elem("modal-section-title")}>导出配置</div>
            <div className={rootClass.elem("field-label")}>导出格式</div>
            <Select
              value={selectedFormat}
              onChange={setSelectedFormat}
              triggerClassName={rootClass.elem("export-format-select-trigger").toClassName()}
              options={formats.map((item) => ({
                value: item.name,
                label: item.title || item.name,
              }))}
            />
            {formats.length === 0 && <div className={rootClass.elem("field-help")}>暂无可用导出格式</div>}
          </div>
        </div>
        <div className={rootClass.elem("modal-footer")}>
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button variant="primary" onClick={doExport} disabled={exporting || !selectedFormat}>
            {exporting ? "导出中..." : "导出"}
          </Button>
        </div>
      </div>
    </div>
  );
};
