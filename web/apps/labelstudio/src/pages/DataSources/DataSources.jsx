import React, { useState, useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Button, DataTable, Typography, Select, useToast, ToastType } from "@humansignal/ui";
import { ApiContext } from "../../providers/ApiProvider";
import { useUpdatePageTitle } from "@humansignal/core";
import { useAuth } from "@humansignal/core/providers/AuthProvider";
import { cn } from "../../utils/bem";
import { Input } from "../../components/Form";
import { confirm } from "../../components/Modal/Modal";
import { DataSourceConfigModal } from "./DataSourceConfigModal";
import "./DataSources.scss";

const rootClass = cn("data-sources");

export const DataSourcesPage = () => {
  const api = React.useContext(ApiContext);
  const { user: currentUser } = useAuth();
  const toast = useToast();
  const [dataSources, setDataSources] = useState([]);
  const [networkState, setNetworkState] = useState(null); // 初始为 null，而不是 "loading"
  const [selectedRows, setSelectedRows] = useState({});
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [editingDataSource, setEditingDataSource] = useState(null);

  // 搜索和筛选状态
  const [statusFilter, setStatusFilter] = useState("all");
  const [scenarioFilter, setScenarioFilter] = useState(""); // "" = 全部场景，或 L1-xx / L2-xx-xx
  const [searchValue, setSearchValue] = useState("");
  const [hasSearchConditions, setHasSearchConditions] = useState(false);

  // 业务场景列表（用于筛选下拉）
  const [scenarioList, setScenarioList] = useState([]);
  const [scenarioDropdownOpen, setScenarioDropdownOpen] = useState(false);
  const [scenarioHoverL1, setScenarioHoverL1] = useState(null);
  const [scenarioDropdownRect, setScenarioDropdownRect] = useState(null); // { left, top } 用于 Portal 定位
  const scenarioFilterWrapperRef = useRef(null);
  const scenarioTriggerRef = useRef(null);
  const dataFetchErrorShownRef = useRef(false); // 后端失败时只提示 1 次
  const dataFetchInProgressRef = useRef(false); // 防止并发/循环请求
  const listAbortControllerRef = useRef(null); // 本页自管 AbortController，避免 useAbortController 的 renew 导致 effect 反复触发
  const toastRef = useRef(toast);
  toastRef.current = toast;

  useUpdatePageTitle("数据资产");

  // 加载业务场景列表
  useEffect(() => {
    let cancelled = false;
    api
      .callApi("dataSourceScenarioList", { suppressError: true })
      .then((res) => {
        if (cancelled) return;
        const data = res?.response ?? res ?? [];
        setScenarioList(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (!cancelled) setScenarioList([]);
      });
    return () => { cancelled = true; };
  }, [api]);

  // 打开时测量触发器位置，用于 Portal 定位（与启用状态 Select 一样浮在表格之上）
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

  // 点击外部关闭业务场景下拉
  useEffect(() => {
    if (!scenarioDropdownOpen) return;
    const onMouseDown = (e) => {
      if (scenarioFilterWrapperRef.current && !scenarioFilterWrapperRef.current.contains(e.target)) {
        const portalRoot = document.getElementById("data-sources-scenario-dropdown-portal");
        if (portalRoot && portalRoot.contains(e.target)) return;
        setScenarioDropdownOpen(false);
        setScenarioHoverL1(null);
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [scenarioDropdownOpen]);

  // 检查是否有搜索条件
  useEffect(() => {
    const hasConditions =
      statusFilter !== "all" || scenarioFilter !== "" || searchValue.trim() !== "";
    setHasSearchConditions(hasConditions);
  }, [statusFilter, scenarioFilter, searchValue]);

  // 获取数据源列表（本页自管 AbortController + 仅依赖筛选条件，避免 abortController/toast 引用变化导致 effect 循环请求）
  const fetchDataSourcesRef = useRef(null);
  fetchDataSourcesRef.current = async function fetchDataSources(opts = {}) {
    const { search = searchValue, status = statusFilter, scenario = scenarioFilter } = opts;
    if (dataFetchInProgressRef.current) return;
    dataFetchInProgressRef.current = true;
    if (listAbortControllerRef.current) listAbortControllerRef.current.abort();
    listAbortControllerRef.current = new AbortController();
    const signal = listAbortControllerRef.current.signal;
    setNetworkState("loading");

    try {
      const params = {};
      if ((search ?? searchValue).trim()) params.search = (search ?? searchValue).trim();
      if ((status ?? statusFilter) !== "all") params.is_enabled = (status ?? statusFilter) === "enabled";
      if (scenario ?? scenarioFilter) params.business_scenario = scenario ?? scenarioFilter;

      const data = await api.callApi("dataSourcesList", {
        params,
        signal,
        errorFilter: (e) => e && e.error && String(e.error).includes("aborted"),
      });

      if (data && typeof data === "object") {
        setDataSources(data.results || (Array.isArray(data) ? data : []));
      } else {
        setDataSources([]);
      }
      setNetworkState("loaded");
      dataFetchErrorShownRef.current = false;
    } catch (error) {
      if (error && error.name === "AbortError") return;
      console.error("Failed to fetch data sources:", error);
      setNetworkState("error");
      if (!dataFetchErrorShownRef.current) {
        dataFetchErrorShownRef.current = true;
        toastRef.current?.show({
          message: "加载数据源列表失败，请稍后重试",
          type: ToastType.error,
        });
      }
    } finally {
      dataFetchInProgressRef.current = false;
    }
  };

  // 仅当筛选条件变化时拉取列表（不依赖 fetch 函数引用，避免循环请求）；出错后用户改筛选会再次拉取
  useEffect(() => {
    fetchDataSourcesRef.current?.();
    return () => {
      if (listAbortControllerRef.current) listAbortControllerRef.current.abort();
    };
  }, [statusFilter, scenarioFilter, searchValue]);

  // 处理搜索
  const handleSearch = () => {
    fetchDataSourcesRef.current?.();
  };

  // 处理状态筛选变化（仅改状态，由 effect 根据 statusFilter 变化自动拉取）
  const handleStatusFilterChange = (value) => {
    setStatusFilter(value);
  };

  // 处理业务场景筛选变化（仅改状态，由 effect 根据 scenarioFilter 变化自动拉取）
  const handleScenarioFilterChange = (scenarioId) => {
    setScenarioFilter(scenarioId);
    setScenarioDropdownOpen(false);
    setScenarioHoverL1(null);
  };

  // 清除搜索条件（仅改状态，由 effect 根据筛选条件变化自动拉取）
  const handleClearConditions = () => {
    setStatusFilter("all");
    setScenarioFilter("");
    setSearchValue("");
    setScenarioDropdownOpen(false);
    setScenarioHoverL1(null);
  };

  // 处理新建数据源
  const handleCreateDataSource = () => {
    setEditingDataSource(null);
    setShowConfigModal(true);
  };

  // 处理编辑数据源
  const handleEditDataSource = async (dataSource) => {
    try {
      // 获取数据源详情（包含完整的 connection_config）
      const fullDataSource = await api.callApi("dataSource", {
        params: { id: dataSource.id },
      });
      setEditingDataSource(fullDataSource);
      setShowConfigModal(true);
    } catch (error) {
      console.error("Failed to fetch data source details:", error);
      toast?.show({
        message: "获取数据源详情失败，请稍后重试",
        type: ToastType.error,
      });
    }
  };

  // 处理关闭配置弹窗
  const handleCloseConfigModal = () => {
    setShowConfigModal(false);
    setEditingDataSource(null);
  };

  // 处理保存数据源
  const handleSaveDataSource = async (dataSourceData) => {
    try {
      let result;
      if (editingDataSource) {
        // 编辑：更新数据源
        result = await api.callApi("dataSourceUpdate", {
          params: { id: editingDataSource.id },
          body: dataSourceData,
        });
      } else if (dataSourceData.id) {
        // 新建流程中已提前创建的数据源（如客户端模式在步骤3上传时创建了临时数据源），
        // 只需更新，避免再调 dataSourceCreate 导致「数据源编号已存在」
        result = await api.callApi("dataSourceUpdate", {
          params: { id: dataSourceData.id },
          body: dataSourceData,
        });
      } else {
        // 新建：创建数据源
        result = await api.callApi("dataSourceCreate", {
          body: dataSourceData,
        });
      }
      handleCloseConfigModal();
      fetchDataSourcesRef.current?.();
      return result;
    } catch (error) {
      console.error("Failed to save data source:", error);
      throw error;
    }
  };

  // 处理删除数据源（删除配置及关联文件，不可恢复）
  const handleDeleteDataSource = async (dataSourceId) => {
    try {
      await api.callApi("dataSourceDelete", {
        params: { id: dataSourceId },
      });
      toast?.show({
        message: "数据源已删除",
        type: ToastType.success,
      });
      fetchDataSourcesRef.current?.();
    } catch (error) {
      console.error("Failed to delete data source:", error);
      const errorMessage = error?.response?.error || error?.message || "删除失败，请稍后重试";
      toast?.show({
        message: errorMessage,
        type: ToastType.error,
      });
    }
  };

  // 处理测试连接
  const handleTestConnection = async (dataSourceId) => {
    try {
      const result = await api.callApi("dataSourceTestConnection", {
        params: { id: dataSourceId },
      });

      if (result.success) {
        toast?.show({
          message: "连接测试成功",
          type: ToastType.success,
        });
      } else {
        toast?.show({
          message: `连接测试失败: ${result.error || "未知错误"}`,
          type: ToastType.error,
        });
      }
      fetchDataSourcesRef.current?.();
    } catch (error) {
      console.error("Failed to test connection:", error);
      toast?.show({
        message: "连接测试失败，请稍后重试",
        type: ToastType.error,
      });
    }
  };

  // 处理批量测试连接
  const handleBatchTestConnection = async () => {
    const selectedIds = Object.keys(selectedRows).filter((key) => selectedRows[key]);
    if (selectedIds.length === 0) {
      toast?.show({
        message: "请先选择要测试的数据源",
        type: ToastType.warning,
      });
      return;
    }

    try {
      const result = await api.callApi("dataSourceBatchTest", {
        body: { ids: selectedIds.map((id) => Number.parseInt(id)) },
      });

      const successCount = result.results?.filter((r) => r.success).length || 0;
      toast?.show({
        message: `批量测试完成：成功 ${successCount} 个，失败 ${selectedIds.length - successCount} 个`,
        type: ToastType.info,
      });
      fetchDataSourcesRef.current?.();
    } catch (error) {
      console.error("Failed to batch test connection:", error);
      toast?.show({
        message: "批量测试失败，请稍后重试",
        type: ToastType.error,
      });
    }
  };

  // 处理生成数据集（暂时预留）
  const handleGenerateDataset = (dataSource) => {
    toast?.show({
      message: "生成数据集功能暂未实现",
      type: ToastType.info,
    });
  };

  // 处理启用/重启数据源（都复用 enable 接口）
  const handleEnableDataSource = async (dataSourceId, actionLabel = "启用") => {
    try {
      const isRestart = actionLabel === "重启";
      const result = await api.callApi("dataSourceEnable", {
        params: { id: dataSourceId },
        body: isRestart ? { force_restart: true } : {},
        suppressError: true, // 阻止全局错误处理，我们自己处理错误
      });

      // 检查是否有错误
      if (result?.error) {
        // 优先使用后端返回的具体错误信息（从 response.error 中提取）
        const errorMessage = result.response?.error || result.error || "启用失败，请稍后重试";
        toast?.show({
          message: errorMessage,
          type: ToastType.error,
        });
        return;
      }

      // 检查是否成功
      if (result?.success) {
        toast?.show({
          message: actionLabel === "重启" ? "数据源重启中，正在重新处理文件" : "数据源已启用",
          type: ToastType.success,
        });
        fetchDataSourcesRef.current?.();
      } else {
        // 如果没有明确的成功标志，也检查是否有错误信息
        const errorMessage = result?.response?.error || result?.error || "启用失败，请稍后重试";
        toast?.show({
          message: errorMessage,
          type: ToastType.error,
        });
      }
    } catch (error) {
      console.error("Failed to enable data source:", error);
      // 尝试从错误对象中提取错误信息
      const errorMessage = error?.response?.error || error?.message || "启用失败，请稍后重试";
      toast?.show({
        message: errorMessage,
        type: ToastType.error,
      });
    }
  };

  // 处理停用数据源
  const handleDisableDataSource = async (dataSourceId) => {
    try {
      const result = await api.callApi("dataSourceDisable", {
        params: { id: dataSourceId },
      });

      if (result.success) {
        toast?.show({
          message: "数据源已停用",
          type: ToastType.success,
        });
        fetchDataSourcesRef.current?.();
      } else {
        toast?.show({
          message: result.error || "停用失败，请稍后重试",
          type: ToastType.error,
        });
      }
    } catch (error) {
      console.error("Failed to disable data source:", error);
      toast?.show({
        message: "停用失败，请稍后重试",
        type: ToastType.error,
      });
    }
  };

  // 获取连接状态显示文本
  const getConnectionStatusText = (status) => {
    const statusMap = {
      not_tested: "未测试",
      success: "已连接",
      failed: "未连接",
    };
    return statusMap[status] || status;
  };

  // 获取启用状态显示文本（启用中、已启用、异常、已停用）
  const getEnableStatusText = (status) => {
    const statusMap = {
      scanning: "启用中",
      enabled: "已启用",
      error: "异常",
      disabled: "已停用",
    };
    return statusMap[status] || status;
  };

  // 获取连接状态样式类
  const getConnectionStatusClass = (status) => {
    const classMap = {
      not_tested: "status-not-tested",
      success: "status-connected",
      failed: "status-disconnected",
    };
    return classMap[status] || "";
  };

  const getEnableActionLabel = (enableStatus) => {
    if (enableStatus === "disabled") return "启用";
    if (enableStatus === "enabled" || enableStatus === "scanning") return "重启";
    return "";
  };

  // 获取数据源地址（从连接配置中提取）
  const getDataSourceUrl = (dataSource) => {
    const config = dataSource.connection_config || {};
    const storageType = dataSource.storage_type;

    // 服务器文件存储：显示相对路径
    if (storageType === "local" && config.server_path) {
      return config.server_path;
    }
    if (storageType === "governance_platform" && config.api_url) {
      return config.api_url;
    }

    // 根据不同存储类型提取地址
    if (config.host) {
      return `${config.host}${config.port ? `:${config.port}` : ""}${config.remote_path || config.path || ""}`;
    }
    if (config.endpoint) {
      const bucket = config.bucket_name || config.bucket || "";
      const prefix = config.prefix || "";
      return `${config.endpoint}${bucket ? `/${bucket}` : ""}${prefix ? `/${prefix}` : ""}`;
    }
    if (config.bucket_name || config.bucket) {
      return config.bucket_name || config.bucket;
    }

    // 如果没有找到地址，返回空字符串（不显示 "-"）
    return "";
  };

  const getDataStructureDisplay = (dataStructure) => {
    const mapping = {
      structured: "结构化数据",
      media: "媒体文件",
      time_series: "时间序列",
      time_series_multi: "时间序列（多个）",
      text_info: "文本信息",
      point_matrix_3d: "3D点阵",
    };
    return mapping[dataStructure] || dataStructure || "-";
  };

  // 表格列定义
  const columns = [
    {
      accessorKey: "name",
      header: "数据源名称",
      cell: ({ row }) => {
        const dataSource = row.original;
        if (!dataSource) return null;

        const url = getDataSourceUrl(dataSource);

        return (
          <div className={rootClass.elem("name-cell")}>
            <Typography variant="body1" className={rootClass.elem("name-text")}>
              {dataSource.name || "-"}
            </Typography>
            {url && (
              <div className={rootClass.elem("url-text")} title={url}>
                {url}
              </div>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: "storage_type",
      header: "存储类型",
      cell: ({ row }) => {
        const dataSource = row.original;
        if (!dataSource) return null;

        return (
          <div className={rootClass.elem("protocol-badge")}>
            {dataSource.storage_type_display || dataSource.storage_type || "-"}
          </div>
        );
      },
    },
    {
      accessorKey: "data_structure",
      header: "数据结构",
      cell: ({ row }) => {
        const dataSource = row.original;
        if (!dataSource) return null;
        return <div className={rootClass.elem("protocol-badge")}>{getDataStructureDisplay(dataSource.data_structure)}</div>;
      },
    },
    {
      accessorKey: "data_count",
      header: "数据量",
      size: 100,
      minSize: 80,
      maxSize: 120,
      cell: ({ row }) => {
        const dataSource = row.original;
        if (!dataSource) return null;

        const count = dataSource.data_count || 0;
        return <div className={rootClass.elem("data-count-cell")}>{count}</div>;
      },
    },
    {
      accessorKey: "connection_status",
      header: "连接",
      size: 100,
      minSize: 80,
      maxSize: 120,
      cell: ({ row }) => {
        const dataSource = row.original;
        if (!dataSource) return null;

        // 使用后端返回的中文状态显示
        const statusText =
          dataSource.connection_status_display || getConnectionStatusText(dataSource.connection_status || "not_tested");
        const status = dataSource.connection_status || "not_tested";
        const isConnected = status === "success";
        const isDisconnected = status === "failed";

        return (
          <div className={rootClass.elem("connection-status")}>
            <span
              className={rootClass.elem("connection-status-badge").mod({
                connected: isConnected,
                disconnected: isDisconnected,
                not_tested: !isConnected && !isDisconnected,
              })}
            >
              {statusText}
            </span>
          </div>
        );
      },
    },
    {
      accessorKey: "enable_status",
      header: "状态",
      size: 100,
      minSize: 80,
      maxSize: 120,
      cell: ({ row }) => {
        const dataSource = row.original;
        if (!dataSource) return null;

        // 后端 enable_status: disabled(已停用) | scanning(启用中) | enabled(已启用) | error(异常)
        const status = dataSource.enable_status || "disabled";
        const statusText =
          dataSource.enable_status_display || getEnableStatusText(status);

        return (
          <div className={rootClass.elem("enable-status-cell")}>
            <span
              className={rootClass.elem("enable-status-badge").mod({
                scanning: status === "scanning",
                enabled: status === "enabled",
                error: status === "error",
                disabled: status === "disabled",
              })}
            >
              {statusText}
            </span>
          </div>
        );
      },
    },
    {
      accessorKey: "actions",
      header: "操作",
      cell: ({ row }) => {
        const dataSource = row.original;
        if (!dataSource) return null;
        const enableActionLabel = getEnableActionLabel(dataSource.enable_status || "disabled");

        return (
          <div className={rootClass.elem("actions-cell")}>
            <span
              className={rootClass.elem("action-link")}
              onClick={(e) => {
                e.stopPropagation();
                handleEditDataSource(dataSource);
              }}
            >
              详情
            </span>
            <span className={rootClass.elem("action-separator")}>|</span>
            <span
              className={rootClass.elem("action-link")}
              onClick={(e) => {
                e.stopPropagation();
                handleTestConnection(dataSource.id);
              }}
            >
              测试连接
            </span>
            {enableActionLabel && (
              <>
                <span className={rootClass.elem("action-separator")}>|</span>
                <span
                  className={rootClass.elem("action-link")}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleEnableDataSource(dataSource.id, enableActionLabel);
                  }}
                >
                  {enableActionLabel}
                </span>
              </>
            )}
            <span className={rootClass.elem("action-separator")}>|</span>
            <span
              className={rootClass.elem("action-link").mod({ destructive: true })}
              onClick={(e) => {
                e.stopPropagation();
                confirm({
                  title: "删除不可恢复",
                  body: "确定要删除此数据源吗？删除后配置及关联文件将无法恢复。",
                  okText: "确认",
                  cancelText: "取消",
                  onOk: () => handleDeleteDataSource(dataSource.id),
                });
              }}
            >
              删除
            </span>
            {/* 启用/停用功能已隐藏 */}
            {/* 隐藏"生成数据集"按钮 */}
            {/* <span className={rootClass.elem("action-separator")}>|</span>
            <span
              className={rootClass.elem("action-link")}
              onClick={(e) => {
                e.stopPropagation();
                handleGenerateDataset(dataSource);
              }}
            >
              生成数据集
            </span> */}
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

  // 状态筛选选项
  const statusFilterOptions = [
    { value: "all", label: "全部数据源" },
    { value: "enabled", label: "已启用" },
    { value: "disabled", label: "未启用" },
  ];

  // 业务场景展示名称
  const getScenarioFilterLabel = () => {
    if (!scenarioFilter) return "全部场景";
    const item = scenarioList.find((s) => s.id === scenarioFilter);
    return item ? item.name : scenarioFilter;
  };

  // 获取搜索条件文本
  const getSearchConditionsText = () => {
    const conditions = [];
    if (statusFilter !== "all") {
      const statusLabel = statusFilterOptions.find((opt) => opt.value === statusFilter)?.label;
      conditions.push(`状态: ${statusLabel}`);
    }
    if (scenarioFilter) {
      conditions.push(`业务场景: ${getScenarioFilterLabel()}`);
    }
    if (searchValue.trim()) {
      conditions.push(`名称: ${searchValue.trim()}`);
    }
    return conditions.join(" | ");
  };

  const l1Scenarios = scenarioList.filter((s) => Number(s.level) === 1);
  const l2ScenariosForHover = scenarioHoverL1
    ? scenarioList.filter(
        (s) => Number(s.level) === 2 && String(s.parent_scenario || "") === String(scenarioHoverL1),
      )
    : [];

  // 如果打开了配置向导，显示配置向导而不是数据源列表
  if (showConfigModal) {
    return (
      <div className={rootClass.toClassName()}>
        <DataSourceConfigModal
          dataSource={editingDataSource}
          onClose={handleCloseConfigModal}
          onSave={handleSaveDataSource}
          open={showConfigModal}
        />
      </div>
    );
  }

  return (
    <div
      className={rootClass.toClassName()}
      style={{ display: "block", width: "100%", visibility: "visible", opacity: 1 }}
    >
      {/* 搜索操作栏：第一行筛选+操作，有条件时第二行展示条件 */}
      <div
        className={rootClass.elem("search-bar")}
        style={{
          display: "flex",
          flexDirection: "column",
          visibility: "visible",
          opacity: 1,
          position: "relative",
          zIndex: 1,
        }}
      >
        <div className={rootClass.elem("search-bar-row")}>
        <div className={rootClass.elem("search-left")}>
          <div className={rootClass.elem("filter-select")}>
            <Select value={statusFilter} onChange={handleStatusFilterChange} options={statusFilterOptions} />
          </div>

          {/* 业务场景筛选：用 Portal 渲染到 body，与启用状态 Select 一致，浮在表格之上；一级悬停展示二级 */}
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
                  id="data-sources-scenario-dropdown-portal"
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
                          className={rootClass.elem("scenario-option").mod({ active: !scenarioFilter })}
                          onClick={() => handleScenarioFilterChange("")}
                        >
                          全部场景
                        </button>
                        {l1Scenarios.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            className={rootClass.elem("scenario-option").mod({
                              active: scenarioFilter === s.id,
                              hover: scenarioHoverL1 === s.id,
                            })}
                            onMouseEnter={() => setScenarioHoverL1(s.id)}
                            onMouseOver={() => setScenarioHoverL1(s.id)}
                            onClick={() => handleScenarioFilterChange(s.id)}
                          >
                            {s.name}
                          </button>
                        ))}
                      </div>
                      {/* 二级列始终渲染：有悬停且存在二级时显示列表，否则显示占位 */}
                      {scenarioHoverL1 && l2ScenariosForHover.length > 0 ? (
                        <div className={rootClass.elem("scenario-l2-list")}>
                          {l2ScenariosForHover.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              className={rootClass.elem("scenario-option").mod({ active: scenarioFilter === s.id })}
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
              placeholder="搜索数据源名称"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              onKeyPress={(e) => {
                if (e.key === "Enter") {
                  handleSearch();
                }
              }}
            />
          </div>

          <Button onClick={handleSearch} variant="primary" look="outlined" size="small">
            搜索
          </Button>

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
          <Button
            variant="outlined"
            size="small"
            onClick={handleBatchTestConnection}
            className={rootClass.elem("test-connection-btn")}
          >
            测试连接
          </Button>
          {/* 隐藏"同步至分组"按钮 */}
          {/* <Button
            variant="ghost"
            size="small"
            disabled
            onClick={() => {
              toast?.show({
                message: "同步至分组功能暂未实现",
                type: ToastType.info,
              });
            }}
          >
            同步至分组
          </Button> */}
          <Button variant="primary" size="small" onClick={handleCreateDataSource}>
            添加数据源
          </Button>
          {/* 隐藏"批量添加"按钮 */}
          {/* <Button
            variant="ghost"
            size="small"
            disabled
            onClick={() => {
              toast?.show({
                message: "批量添加功能暂未实现",
                type: ToastType.info,
              });
            }}
          >
            批量添加
          </Button> */}
        </div>
        </div>
        {/* 搜索条件展示行：在搜索栏内部第二行，不单独在表单下面 */}
        {hasSearchConditions && (
          <div className={rootClass.elem("search-conditions")}>
            <Typography variant="body2">{getSearchConditionsText()}</Typography>
          </div>
        )}
      </div>

      {/* 数据源列表 */}
      <div className={rootClass.elem("content")}>
        {networkState === "loading" && <div className={rootClass.elem("loading")}>加载中...</div>}
        {networkState === "error" && <div className={rootClass.elem("error")}>加载失败，请稍后重试</div>}
        {(networkState === "loaded" || networkState === null) && (
          <DataTable
            data={dataSources}
            columns={columns}
            selectable={true}
            rowSelection={selectedRows}
            onRowSelectionChange={handleRowSelectionChange}
            isLoading={networkState === "loading"}
            emptyState={{
              title: "暂无数据源",
              description: '系统中还没有数据源，点击"添加数据源"按钮创建',
            }}
          />
        )}
      </div>
    </div>
  );
};

DataSourcesPage.path = "/data-sources";
DataSourcesPage.exact = true;
DataSourcesPage.title = "数据资产";
