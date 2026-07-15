import React, { useState, useEffect, useCallback, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Button, DataTable, Typography, Select, useToast, ToastType } from "@humansignal/ui";
import { ApiContext } from "../../providers/ApiProvider";
import { useAbortController, useUpdatePageTitle } from "@humansignal/core";
import { cn } from "../../utils/bem";
import { confirm } from "../../components/Modal/Modal";
import { Input } from "../../components/Form";
import "./Datasets.scss";
import { DatasetExportModal } from "./DatasetExportModal";
import { getDingoFrontUrl, openDingoWorkbenchWithToken } from "../../utils/dingoUrl";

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
  const [openingWorkbench, setOpeningWorkbench] = useState(false);

  const [showDetailModal, setShowDetailModal] = useState(false);
  const [detailDataset, setDetailDataset] = useState(null);
  const [exportModalDataset, setExportModalDataset] = useState(null);
  const [configPanelState, setConfigPanelState] = useState({
    visible: false,
    mode: "create",
    dataset: null,
  });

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

  const buildDatasetExportLink = (datasetId, secretKey, page = 1, size = 100) => {
    const host = window.APP_SETTINGS?.hostname || window.location.origin;
    const query = new URLSearchParams({
      datasetId: String(datasetId),
      secretKey: String(secretKey),
      page: String(page),
      size: String(size),
    });
    return `${host}/api/datasets/export-dataset?${query.toString()}`;
  };

  const copyToClipboard = async (text) => {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand("copy");
    document.body.removeChild(textarea);
    if (!copied) {
      throw new Error("copy failed");
    }
  };

  const handleCopyExportLink = async (dataset) => {
    if (!dataset?.id) {
      toast?.show({ message: "数据集信息异常，无法生成导出链接", type: ToastType.warning });
      return;
    }
    if (!dataset?.export_secret_key) {
      toast?.show({ message: "数据集缺少导出密钥，无法生成导出链接", type: ToastType.warning });
      return;
    }
    const exportLink = buildDatasetExportLink(dataset.id, dataset.export_secret_key);
    try {
      await copyToClipboard(exportLink);
      toast?.show({ message: "导出链接已复制", type: ToastType.success });
    } catch (error) {
      toast?.show({ message: "复制失败，请手动复制链接", type: ToastType.error });
    }
  };

  const formatSourceType = (sourceType) => SOURCE_TYPE_LABELS[sourceType] || sourceType || "-";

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
      size: 190,
      cell: ({ row }) => {
        const dataset = row.original;
        const name = dataset?.name || "-";
        return (
          <span className={rootClass.elem("dataset-name-cell")} title={name}>
            {name}
          </span>
        );
      },
    },
    {
      accessorKey: "source_type",
      header: "导入方式",
      size: 96,
      cell: ({ row }) => formatSourceType(row.original?.source_type),
    },
    {
      accessorKey: "data_source_storage_type",
      header: "存储类型",
      size: 130,
      cell: ({ row }) => row.original?.data_source_storage_type || "-",
    },
    {
      accessorKey: "data_source_category",
      header: "数据结构",
      size: 110,
      cell: ({ row }) => row.original?.data_source_category || "-",
    },
    {
      accessorKey: "data_count",
      header: "数据量",
      size: 68,
      cell: ({ row }) => <span className={rootClass.elem("compact-number-cell")}>{row.original?.data_count ?? 0}</span>,
    },
    {
      accessorKey: "business_scenario_ids",
      header: "业务场景",
      size: 100,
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
      size: 96,
      cell: ({ row }) => (
        <span className={rootClass.elem("compact-number-cell")}>{formatPercent(row.original?.quality_score)}</span>
      ),
    },
    {
      accessorKey: "actions",
      header: "操作",
      size: 220,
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
                openConfigPanel(dataset);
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
                setExportModalDataset(dataset);
              }}
            >
              导出
            </span>
            <span
              className={rootClass.elem("action-link")}
              onClick={(e) => {
                e.stopPropagation();
                handleCopyExportLink(dataset);
              }}
            >
              导出链接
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

  const openCreatePanel = () => {
    setConfigPanelState({
      visible: true,
      mode: "create",
      dataset: null,
    });
  };

  const openDingoWorkbench = useCallback(async () => {
    if (!getDingoFrontUrl()) {
      toast.show({
        message: "未配置 DINGO_FRONT_URL，请在 Django 环境变量中设置数衡前端地址",
        type: ToastType.error,
      });
      return;
    }
    setOpeningWorkbench(true);
    try {
      // Prefer short-lived JWT (org Legacy Token is disabled by default).
      const data = await api.callApi("meDingoBridgeToken", { errorFilter: () => false });
      const token = data?.token || data?.key || data?.detail;
      const lsToken = typeof token === "string" ? token : token?.key;
      if (!lsToken) {
        const detail =
          (typeof data?.detail === "string" && data.detail) ||
          "未能获取跳转凭证，请确认组织已启用 JWT API Token";
        throw new Error(detail);
      }
      openDingoWorkbenchWithToken(lsToken);
    } catch (error) {
      console.error("Open Dingo workbench failed:", error);
      toast.show({
        message: error?.message || "打开数据质检工作台失败",
        type: ToastType.error,
      });
    } finally {
      setOpeningWorkbench(false);
    }
  }, [api, toast]);

  const openConfigPanel = (dataset) => {
    setConfigPanelState({
      visible: true,
      mode: "config",
      dataset,
    });
  };

  const closeConfigPanel = () => {
    setConfigPanelState({
      visible: false,
      mode: "create",
      dataset: null,
    });
  };

  return (
    <div className={rootClass.toClassName()}>
      {configPanelState.visible ? (
        <div className={rootClass.elem("import-page")}>
          <DatasetImportConfigPanel
            api={api}
            mode={configPanelState.mode}
            dataset={configPanelState.dataset}
            scenarios={scenarioList}
            onBack={closeConfigPanel}
            onSuccess={() => {
              closeConfigPanel();
              fetchDatasets();
            }}
          />
        </div>
      ) : (
        <>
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
              <Button
                variant="primary"
                size="small"
                look="outlined"
                waiting={openingWorkbench}
                disabled={openingWorkbench}
                onClick={openDingoWorkbench}
              >
                数据质检工作台
              </Button>
              <Button variant="primary" size="small" onClick={openCreatePanel}>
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
        </>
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

      {exportModalDataset && (
        <DatasetExportModal
          dataset={exportModalDataset}
          api={api}
          toast={toast}
          rootClass={rootClass}
          onClose={() => setExportModalDataset(null)}
        />
      )}

    </div>
  );
};

// 页面配置
DatasetsPage.title = "数据集库";
DatasetsPage.path = "/hq-dataset";
DatasetsPage.exact = true;

const DatasetImportConfigPanel = ({ api, mode = "create", dataset = null, scenarios, onBack, onSuccess }) => {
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
  const [offlineFormats, setOfflineFormats] = useState([]);
  const [offlineFormat, setOfflineFormat] = useState(dataset?.offline_format || "");
  const [offlineZipFile, setOfflineZipFile] = useState(null);
  const [platformApiUrl, setPlatformApiUrl] = useState(
    dataset?.data_source?.connection_config?.api_url || "http://203.83.234.27:8098/data-service/api/zlyj",
  );
  const [platformStartTime, setPlatformStartTime] = useState(dataset?.data_source?.connection_config?.start_time || "");
  const [platformLastTime, setPlatformLastTime] = useState(dataset?.data_source?.connection_config?.last_time || "");
  const [platformSize, setPlatformSize] = useState(dataset?.data_source?.connection_config?.size || 100);
  const [platformPreviewLoading, setPlatformPreviewLoading] = useState(false);
  const [platformPreviewRows, setPlatformPreviewRows] = useState([]);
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
    setOfflineFormat(dataset?.offline_format || "");
  }, [isConfigMode, dataset]);

  const formatDateYmd = (dateObj) => {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const d = String(dateObj.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  };

  useEffect(() => {
    if (sourceType !== "data_platform") return;
    if (platformStartTime && platformLastTime) return;
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const monthAgo = new Date(yesterday);
    monthAgo.setMonth(monthAgo.getMonth() - 1);
    setPlatformStartTime((prev) => prev || formatDateYmd(monthAgo));
    setPlatformLastTime((prev) => prev || formatDateYmd(yesterday));
  }, [sourceType, platformStartTime, platformLastTime]);

  const applyPlatformRange = (rangeType) => {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    let start = new Date(yesterday);
    if (rangeType === "month") start.setMonth(start.getMonth() - 1);
    if (rangeType === "half_year") start.setMonth(start.getMonth() - 6);
    if (rangeType === "year") start.setMonth(start.getMonth() - 12);
    if (rangeType === "week") start.setDate(start.getDate() - 7);
    if (rangeType === "day") start = new Date(yesterday);
    setPlatformStartTime(formatDateYmd(start));
    setPlatformLastTime(formatDateYmd(yesterday));
  };

  const previewPlatformData = async () => {
    setPlatformPreviewLoading(true);
    try {
      const res = await api.callApi("datasetsPreviewFromDataPlatform", {
        body: {
          api_url: platformApiUrl,
          start_time: platformStartTime,
          last_time: platformLastTime,
          size: platformSize,
        },
      });
      setPlatformPreviewRows(res?.results || []);
    } catch (error) {
      setPlatformPreviewRows([]);
      toast?.show({ message: error?.error || "预览失败", type: ToastType.error });
    } finally {
      setPlatformPreviewLoading(false);
    }
  };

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
    if (sourceType !== "annotation_task") return;
    loadTasks();
  }, [loadTasks, sourceType]);

  useEffect(() => {
    if (sourceType !== "offline_dataset") return;
    api
      .callApi("datasetsOfflineImportFormats")
      .then((res) => {
        const list = Array.isArray(res) ? res : [];
        setOfflineFormats(list);
        setOfflineFormat((prev) => {
          if (prev && list.some((item) => item?.name === prev)) return prev;
          return list[0]?.name || "";
        });
      })
      .catch(() => {
        setOfflineFormats([]);
      });
  }, [api, sourceType]);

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
    const trimmedDatasetName = datasetName.trim();
    if (!trimmedDatasetName) {
      toast?.show({ message: "请先填写数据集名称", type: ToastType.warning });
      return;
    }
    setSaving(true);
    try {
      if (sourceType === "annotation_task") {
        if (!selectedTask) {
          toast?.show({ message: "请先选择标注任务", type: ToastType.warning });
          return;
        }
        const body = {
          source_type: sourceType,
          source_project_id: selectedTask.id,
          name: trimmedDatasetName,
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
      } else if (sourceType === "offline_dataset") {
        if (!offlineFormat) {
          toast?.show({ message: "请选择数据集格式", type: ToastType.warning });
          return;
        }
        if (!saveAsDraft && !offlineZipFile && !dataset?.offline_zip) {
          toast?.show({ message: "立即发布需要上传压缩包", type: ToastType.warning });
          return;
        }

        const formData = new FormData();
        formData.append("source_type", sourceType);
        formData.append("offline_format", offlineFormat);
        formData.append("save_as_draft", String(saveAsDraft));
        formData.append("name", trimmedDatasetName);
        if (offlineZipFile) formData.append("offline_zip", offlineZipFile);
        if (isConfigMode) formData.append("dataset_id", String(dataset?.id));

        if (isConfigMode) {
          await api.callApi("datasetsConfigureFromOffline", { body: formData });
        } else {
          await api.callApi("datasetsImportFromOffline", { body: formData });
        }
      } else if (sourceType === "data_platform") {
        if (!platformApiUrl.trim()) {
          toast?.show({ message: "请填写数据治理平台网址", type: ToastType.warning });
          return;
        }
        if (!platformStartTime || !platformLastTime) {
          toast?.show({ message: "请设置同步日期范围", type: ToastType.warning });
          return;
        }
        const body = {
          source_type: sourceType,
          name: trimmedDatasetName,
          save_as_draft: saveAsDraft,
          api_url: platformApiUrl.trim(),
          start_time: platformStartTime,
          last_time: platformLastTime,
          size: Number(platformSize || 100),
        };
        if (isConfigMode) {
          await api.callApi("datasetsConfigureFromDataPlatform", {
            body: {
              dataset_id: dataset?.id,
              ...body,
            },
          });
        } else {
          await api.callApi("datasetsImportFromDataPlatform", { body });
        }
      } else {
        toast?.show({ message: "当前导入方式暂未开放", type: ToastType.warning });
        return;
      }
      toast?.show({
        message: saveAsDraft ? "草稿保存成功" : sourceType === "offline_dataset" ? "已开始导入" : "数据集发布成功",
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
    <div className={rootClass.elem("import-panel")}>
      <div className={rootClass.elem("import-panel-header")}>
        <div>
          <Typography variant="h4">{isConfigMode ? "配置数据集" : "导入生成数据集"}</Typography>
          <div className={rootClass.elem("modal-subtitle")}>
            {isConfigMode
              ? editable
                ? "复用导入页面修改配置，支持保存草稿或发布"
                : "当前数据集已发布，仅支持查看配置"
              : "按导入方式配置参数并创建高质量数据集"}
          </div>
        </div>
        <Button
          variant="ghost"
          size="small"
          className={rootClass.elem("import-back-btn").toClassName()}
          onClick={onBack}
        >
          返回到数据集列表
        </Button>
      </div>
      <div className={rootClass.elem("import-panel-body")}>
          <div className={rootClass.elem("modal-section")}>
            <div className={rootClass.elem("modal-section-title")}>1. 数据集名称</div>
            <div className={rootClass.elem("modal-section-hint")}>数据集名称为必填项，提交前必须填写。</div>
            <div className={rootClass.elem("field-label")}>数据集名称（必填）</div>
            <div className={rootClass.elem("table-wrap")}>
              <Input
                value={datasetName}
                onChange={(e) => editable && setDatasetName(e.target.value)}
                disabled={!editable}
                placeholder="请输入数据集名称"
              />
            </div>
          </div>
          <div className={rootClass.elem("modal-section")}>
            <div className={rootClass.elem("modal-section-title")}>2. 导入方式</div>
            <div className={rootClass.elem("modal-section-hint")}>支持标注任务、离线数据集和数据治理平台三种导入方式。</div>
            <Select
              value={sourceType}
              onChange={(value) => {
                if (!editable) return;
                setSourceType(value);
              }}
              disabled={!editable}
              triggerClassName={rootClass.elem("source-type-select-trigger").toClassName()}
              options={[
                { value: "annotation_task", label: "标注任务" },
                { value: "offline_dataset", label: "离线数据集" },
                { value: "data_platform", label: "数据治理平台" },
              ]}
            />
          </div>

          {sourceType === "annotation_task" && (
          <div className={rootClass.elem("modal-section")}>
            <div className={rootClass.elem("modal-section-title")}>3. 选取数据</div>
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
          )}

          {sourceType === "offline_dataset" && (
            <div className={rootClass.elem("modal-section")}>
              <div className={rootClass.elem("modal-section-title")}>3. 格式和压缩包</div>
              <div className={rootClass.elem("modal-section-hint")}>选择离线数据集格式并上传 zip 压缩包。</div>
              <div className={rootClass.elem("field-label")}>数据集格式</div>
              <Select
                value={offlineFormat}
                onChange={(value) => editable && setOfflineFormat(value)}
                disabled={!editable}
                triggerClassName={rootClass.elem("offline-format-select-trigger").toClassName()}
                options={offlineFormats.map((item) => ({
                  value: item.name,
                  label: item.title || item.name,
                }))}
              />
              <div className={rootClass.elem("field-label")} style={{ marginTop: 12 }}>压缩包文件（zip）</div>
              <input
                type="file"
                accept=".zip,application/zip"
                disabled={!editable}
                onChange={(e) => {
                  if (!editable) return;
                  const file = e?.target?.files?.[0] || null;
                  setOfflineZipFile(file);
                }}
              />
              {isConfigMode && dataset?.offline_zip && !offlineZipFile && (
                <div className={rootClass.elem("field-help")}>未重传时将继续使用现有压缩包。</div>
              )}
            </div>
          )}

          {sourceType === "data_platform" && (
            <div className={rootClass.elem("modal-section")}>
              <div className={rootClass.elem("modal-section-title")}>3. 参数配置与搜索预览</div>
              <div className={rootClass.elem("modal-section-hint")}>预览固定使用 page=1 且 size=10。</div>
              <div className={rootClass.elem("field-label")}>网址</div>
              <Input
                value={platformApiUrl}
                onChange={(e) => editable && setPlatformApiUrl(e.target.value)}
                disabled={!editable}
                placeholder="http://203.83.234.27:8098/data-service/api/zlyj"
              />
              <div className={rootClass.elem("field-label")} style={{ marginTop: 12 }}>开始日期</div>
              <Input
                type="date"
                value={platformStartTime}
                onChange={(e) => editable && setPlatformStartTime(e.target.value)}
                disabled={!editable}
              />
              <div className={rootClass.elem("field-label")} style={{ marginTop: 12 }}>结束日期</div>
              <Input
                type="date"
                value={platformLastTime}
                onChange={(e) => editable && setPlatformLastTime(e.target.value)}
                disabled={!editable}
              />
              <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                <Button variant="ghost" size="small" onClick={() => applyPlatformRange("month")} disabled={!editable}>
                  最近1个月
                </Button>
                <Button
                  variant="ghost"
                  size="small"
                  onClick={() => applyPlatformRange("half_year")}
                  disabled={!editable}
                >
                  最近半年
                </Button>
                <Button variant="ghost" size="small" onClick={() => applyPlatformRange("year")} disabled={!editable}>
                  最近1年
                </Button>
                <Button variant="ghost" size="small" onClick={() => applyPlatformRange("week")} disabled={!editable}>
                  最近1周
                </Button>
                <Button variant="ghost" size="small" onClick={() => applyPlatformRange("day")} disabled={!editable}>
                  最近1天
                </Button>
              </div>
              <div className={rootClass.elem("field-label")} style={{ marginTop: 12 }}>每次请求条数（size）</div>
              <Input
                type="number"
                min={1}
                max={100}
                value={platformSize}
                onChange={(e) => editable && setPlatformSize(Math.min(100, Math.max(1, Number(e.target.value) || 100)))}
                disabled={!editable}
              />
              <div style={{ marginTop: 12 }}>
                <Button variant="ghost" size="small" onClick={previewPlatformData} disabled={!editable || platformPreviewLoading}>
                  {platformPreviewLoading ? "搜索中..." : "搜索预览"}
                </Button>
              </div>
              <div className={rootClass.elem("table-wrap")} style={{ marginTop: 12 }}>
                <DataTable
                  data={platformPreviewRows}
                  columns={[
                    { accessorKey: "name", header: "文件名" },
                    { accessorKey: "image_url", header: "图片地址" },
                    { accessorKey: "risk_desc", header: "图像描述" },
                  ]}
                  isLoading={platformPreviewLoading}
                  emptyState={{
                    title: "暂无预览数据",
                    description: "请先配置参数并点击“搜索预览”",
                  }}
                />
              </div>
            </div>
          )}

      </div>
      {editable && (
        <div className={rootClass.elem("import-panel-footer")}>
          <Button variant="ghost" onClick={() => doImport(true)} disabled={saving}>
            保存草稿
          </Button>
          <Button variant="primary" onClick={() => doImport(false)} disabled={saving}>
            {isConfigMode ? "发布" : "立即发布"}
          </Button>
        </div>
      )}
    </div>
  );
};

const SOURCE_TYPE_LABELS = {
  annotation_task: "标注任务",
  offline_dataset: "离线数据集",
  data_platform: "数据治理平台",
};

const DATASET_STATUS_LABELS = {
  draft: "草稿",
  importing: "导入中",
  published: "已发布",
  exception: "异常",
};

const DatasetDetailModal = ({ dataset, scenarios, onClose }) => {
  const formatMetricPercent = (value) => {
    if (value === null || value === undefined || Number.isNaN(Number(value))) return "-";
    return `${Number(value).toFixed(2)}%`;
  };

  const sourceTypeText = SOURCE_TYPE_LABELS[dataset?.source_type] || dataset?.source_type || "-";
  const statusText = DATASET_STATUS_LABELS[dataset?.status] || dataset?.status || "-";
  const storageTypeText = dataset?.data_source_storage_type || "-";
  const dataStructureText = dataset?.data_source_category || "-";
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
                <div className={rootClass.elem("detail-item-label")}>存储类型</div>
                <div className={rootClass.elem("detail-item-value")}>{storageTypeText}</div>
              </div>
              <div className={rootClass.elem("detail-item")}>
                <div className={rootClass.elem("detail-item-label")}>数据结构</div>
                <div className={rootClass.elem("detail-item-value")}>{dataStructureText}</div>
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
