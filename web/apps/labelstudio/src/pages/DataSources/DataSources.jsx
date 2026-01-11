import React, { useState, useEffect, useCallback } from "react";
import { Button, DataTable, Typography, Select, useToast, ToastType } from "@humansignal/ui";
import { ApiContext } from "../../providers/ApiProvider";
import { useAbortController, useUpdatePageTitle } from "@humansignal/core";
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
  const abortController = useAbortController();
  const [dataSources, setDataSources] = useState([]);
  const [networkState, setNetworkState] = useState(null); // 初始为 null，而不是 "loading"
  const [selectedRows, setSelectedRows] = useState({});
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [editingDataSource, setEditingDataSource] = useState(null);

  // 搜索和筛选状态
  const [statusFilter, setStatusFilter] = useState("all");
  const [groupFilter, setGroupFilter] = useState("all");
  const [searchValue, setSearchValue] = useState("");
  const [hasSearchConditions, setHasSearchConditions] = useState(false);

  useUpdatePageTitle("数据资产");

  // 检查是否有搜索条件
  useEffect(() => {
    const hasConditions =
      statusFilter !== "all" || groupFilter !== "all" || searchValue.trim() !== "";
    setHasSearchConditions(hasConditions);
  }, [statusFilter, groupFilter, searchValue]);

  // 获取数据源列表
  const fetchDataSources = useCallback(async () => {
    setNetworkState("loading");
    abortController.renew();

    try {
      const params = {};
      
      // 添加搜索参数
      if (searchValue.trim()) {
        params.search = searchValue.trim();
      }
      
      // 添加状态筛选参数
      if (statusFilter !== "all") {
        params.is_enabled = statusFilter === "enabled";
      }
      
      // 添加分组筛选参数
      if (groupFilter !== "all") {
        params.group = groupFilter;
      }

      const data = await api.callApi("dataSourcesList", {
        params,
        signal: abortController.controller.current.signal,
        errorFilter: (e) => e.error && e.error.includes("aborted"),
      });

      // 安全处理响应数据
      if (data && typeof data === 'object') {
        setDataSources(data.results || (Array.isArray(data) ? data : []));
      } else {
        setDataSources([]);
      }
      setNetworkState("loaded");
    } catch (error) {
      console.error("Failed to fetch data sources:", error);
      setNetworkState("error");
    }
  }, [api, abortController, searchValue, statusFilter, groupFilter]);

  useEffect(() => {
    fetchDataSources();
  }, [fetchDataSources]);

  // 处理搜索
  const handleSearch = () => {
    fetchDataSources();
  };

  // 处理状态筛选变化
  const handleStatusFilterChange = (value) => {
    setStatusFilter(value);
    // 选择即生效查询
    setTimeout(() => {
      fetchDataSources();
    }, 0);
  };

  // 处理分组筛选变化
  const handleGroupFilterChange = (value) => {
    setGroupFilter(value);
    // 选择即生效查询
    setTimeout(() => {
      fetchDataSources();
    }, 0);
  };

  // 清除搜索条件
  const handleClearConditions = () => {
    setStatusFilter("all");
    setGroupFilter("all");
    setSearchValue("");
    setTimeout(() => {
      fetchDataSources();
    }, 0);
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
      if (editingDataSource) {
        // 更新数据源
        await api.callApi("dataSourceUpdate", {
          params: { id: editingDataSource.id },
          body: dataSourceData,
        });
      } else {
        // 创建数据源
        await api.callApi("dataSourceCreate", {
          body: dataSourceData,
        });
      }
      handleCloseConfigModal();
      fetchDataSources();
    } catch (error) {
      console.error("Failed to save data source:", error);
      throw error;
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
      fetchDataSources();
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
    const selectedIds = Object.keys(selectedRows).filter(key => selectedRows[key]);
    if (selectedIds.length === 0) {
      toast?.show({
        message: "请先选择要测试的数据源",
        type: ToastType.warning,
      });
      return;
    }

    try {
      const result = await api.callApi("dataSourceBatchTest", {
        body: { ids: selectedIds.map(id => parseInt(id)) },
      });
      
      const successCount = result.results?.filter(r => r.success).length || 0;
      toast?.show({
        message: `批量测试完成：成功 ${successCount} 个，失败 ${selectedIds.length - successCount} 个`,
        type: ToastType.info,
      });
      fetchDataSources();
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

  // 处理启用数据源
  const handleEnableDataSource = async (dataSourceId) => {
    try {
      const result = await api.callApi("dataSourceEnable", {
        params: { id: dataSourceId },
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
          message: "数据源已启用",
          type: ToastType.success,
        });
        fetchDataSources();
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
        fetchDataSources();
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

  // 获取连接状态样式类
  const getConnectionStatusClass = (status) => {
    const classMap = {
      not_tested: "status-not-tested",
      success: "status-connected",
      failed: "status-disconnected",
    };
    return classMap[status] || "";
  };

  // 获取数据源地址（从连接配置中提取）
  const getDataSourceUrl = (dataSource) => {
    const config = dataSource.connection_config || {};
    const storageType = dataSource.storage_type;
    
    // 服务器文件存储：显示相对路径
    if (storageType === "local" && config.server_path) {
      return config.server_path;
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

  // 获取协议（根据存储类型映射）
  const getProtocol = (storageType) => {
    const protocolMap = {
      local: "HTTP", // 服务器文件存储对应 HTTP
      minio: "MinIO", // MinIO对象存储对应MinIO
    };
    // 其他存储类型都直接对应其名称
    return protocolMap[storageType] || storageType || "-";
  };

  // 获取数据类型显示文本
  const getCategoryDisplay = (category) => {
    const categoryMap = {
      image: "图片",
      text: "文本",
      audio: "音频",
      video: "视频",
      table: "表格",
      point_cloud: "点云",
    };
    return categoryMap[category] || category || "-";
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
      header: "协议/类型",
      cell: ({ row }) => {
        const dataSource = row.original;
        if (!dataSource) return null;
        
        const protocol = getProtocol(dataSource.storage_type);
        const category = getCategoryDisplay(dataSource.category);
        return (
          <div className={rootClass.elem("protocol-badge")}>
            {protocol}/{category}
          </div>
        );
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
        return (
          <div className={rootClass.elem("data-count-cell")}>
            {count}
          </div>
        );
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
        const statusText = dataSource.connection_status_display || getConnectionStatusText(dataSource.connection_status || "not_tested");
        const status = dataSource.connection_status || "not_tested";
        const isConnected = status === "success";
        const isDisconnected = status === "failed";
        
        return (
          <div className={rootClass.elem("connection-status")}>
            <span className={rootClass.elem("connection-status-badge").mod({ 
              connected: isConnected, 
              disconnected: isDisconnected,
              not_tested: !isConnected && !isDisconnected
            })}>
              {statusText}
            </span>
          </div>
        );
      },
    },
    {
      accessorKey: "group",
      header: "关联分组",
      size: 110,
      minSize: 90,
      maxSize: 130,
      cell: ({ row }) => {
        const dataSource = row.original;
        if (!dataSource) return null;
        
        const group = dataSource.group_display || dataSource.group || "-";
        return (
          <div className={rootClass.elem("group-badge")}>
            {group}
          </div>
        );
      },
    },
    {
      accessorKey: "is_enabled",
      header: "状态",
      size: 100,
      minSize: 80,
      maxSize: 120,
      cell: ({ row }) => {
        const dataSource = row.original;
        if (!dataSource) return null;
        
        const isEnabled = dataSource.is_enabled;
        return (
          <div className={rootClass.elem("status-cell")}>
            <span className={rootClass.elem("status-badge").mod({ enabled: isEnabled, disabled: !isEnabled })}>
              {isEnabled ? "已启用" : "未启用"}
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
        
        // 判断是否显示启用/停用按钮
        // 只根据是否已启用的状态来判断，不再检查连接状态
        const isEnabled = dataSource.is_enabled;
        
        // 确保 isEnabled 是布尔值
        const isEnabledBool = Boolean(isEnabled);
        
        // 调试信息
        console.log("[DataSources] Action cell - dataSource:", {
          id: dataSource.id,
          name: dataSource.name,
          is_enabled: isEnabled,
          isEnabledBool: isEnabledBool,
        });
        console.log("[DataSources] Will render button:", !isEnabledBool ? "启用" : "停用");
        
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
            {/* 启用/停用按钮：根据是否已启用状态显示 */}
            {!isEnabledBool && (
              <>
                <span className={rootClass.elem("action-separator")}>|</span>
                <span
                  className={rootClass.elem("action-link")}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleEnableDataSource(dataSource.id);
                  }}
                >
                  启用
                </span>
              </>
            )}
            {isEnabledBool && (
              <>
                <span className={rootClass.elem("action-separator")}>|</span>
                <span
                  className={rootClass.elem("action-link")}
                  onClick={(e) => {
                    e.stopPropagation();
                    // 使用系统统一的确认对话框
                    confirm({
                      title: "确认停用",
                      body: "确定要停用此数据源吗？",
                      okText: "确认",
                      cancelText: "取消",
                      onOk: () => {
                        handleDisableDataSource(dataSource.id);
                      },
                    });
                  }}
                >
                  停用
                </span>
              </>
            )}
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

  // 分组筛选选项
  const groupFilterOptions = [
    { value: "all", label: "全部分组" },
    { value: "bim", label: "BIM类数据集" },
    { value: "construction_safety", label: "施工安全类" },
    { value: "general", label: "通用类" },
  ];

  // 获取搜索条件文本
  const getSearchConditionsText = () => {
    const conditions = [];
    if (statusFilter !== "all") {
      const statusLabel = statusFilterOptions.find(opt => opt.value === statusFilter)?.label;
      conditions.push(`状态: ${statusLabel}`);
    }
    if (groupFilter !== "all") {
      const groupLabel = groupFilterOptions.find(opt => opt.value === groupFilter)?.label;
      conditions.push(`分组: ${groupLabel}`);
    }
    if (searchValue.trim()) {
      conditions.push(`名称: ${searchValue.trim()}`);
    }
    return conditions.join(" | ");
  };

  // 调试信息
  if (process.env.NODE_ENV === "development") {
    console.log("[DataSources] Rendering - networkState:", networkState);
    console.log("[DataSources] dataSources.length:", dataSources?.length);
  }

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
    <div className={rootClass.toClassName()} style={{ display: 'block', width: '100%', visibility: 'visible', opacity: 1 }}>
      {/* 搜索操作栏 - 始终显示 */}
      <div 
        className={rootClass.elem("search-bar")}
        style={{ 
          display: 'flex', 
          visibility: 'visible', 
          opacity: 1,
          position: 'relative',
          zIndex: 1
        }}
      >
        <div className={rootClass.elem("search-left")}>
          <div className={rootClass.elem("filter-select")}>
            <Select
              value={statusFilter}
              onChange={handleStatusFilterChange}
              options={statusFilterOptions}
            />
          </div>
          
          <div className={rootClass.elem("filter-select")}>
            <Select
              value={groupFilter}
              onChange={handleGroupFilterChange}
              options={groupFilterOptions}
            />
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
          
          <Button 
            onClick={handleSearch} 
            variant="primary"
            look="outlined"
            size="small"
          >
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
          <Button
            variant="primary"
            size="small"
            onClick={handleCreateDataSource}
          >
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

      {/* 搜索条件展示行 */}
      {hasSearchConditions && (
        <div className={rootClass.elem("search-conditions")}>
          <Typography variant="body2">
            {getSearchConditionsText()}
          </Typography>
        </div>
      )}

      {/* 数据源列表 */}
      <div className={rootClass.elem("content")}>
        {networkState === "loading" && (
          <div className={rootClass.elem("loading")}>加载中...</div>
        )}
        {networkState === "error" && (
          <div className={rootClass.elem("error")}>加载失败，请稍后重试</div>
        )}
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
                  description: "系统中还没有数据源，点击\"添加数据源\"按钮创建",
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
