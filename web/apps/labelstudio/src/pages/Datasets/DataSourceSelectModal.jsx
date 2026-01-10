import React, { useState, useEffect, useCallback } from "react";
import { Button, Typography, DataTable, Select } from "@humansignal/ui";
import { cn } from "../../utils/bem";
import { Input } from "../../components/Form";
import { ApiContext } from "../../providers/ApiProvider";
import { useAbortController } from "@humansignal/core";
import "./DataSourceSelectModal.scss";

const rootClass = cn("data-source-select-modal");

export const DataSourceSelectModal = ({ onClose, onSelect }) => {
  const api = React.useContext(ApiContext);
  const abortController = useAbortController();
  const [dataSources, setDataSources] = useState([]);
  const [networkState, setNetworkState] = useState("loading");
  const [selectedDataSource, setSelectedDataSource] = useState(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [groupFilter, setGroupFilter] = useState("all");
  const [searchValue, setSearchValue] = useState("");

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
    
    return "";
  };

  // 获取数据源列表
  const fetchDataSources = useCallback(async () => {
    setNetworkState("loading");
    abortController.renew();

    try {
      const params = {};
      
      if (searchValue.trim()) {
        params.search = searchValue.trim();
      }
      
      if (statusFilter !== "all") {
        params.is_enabled = statusFilter === "enabled";
      }
      
      if (groupFilter !== "all") {
        params.group = groupFilter;
      }

      const data = await api.callApi("dataSourcesList", {
        params,
        signal: abortController.controller.current.signal,
        errorFilter: (e) => e.error && e.error.includes("aborted"),
      });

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

  // 表格列定义
  const columns = [
    {
      accessorKey: "name",
      header: "数据源名称（地址）",
      cell: ({ row }) => {
        const ds = row.original;
        if (!ds) return "-";
        const url = getDataSourceUrl(ds);
        return (
          <div className={rootClass.elem("name-cell")}>
            <div className={rootClass.elem("name-text")}>{ds.name || "-"}</div>
            {url && (
              <div className={rootClass.elem("url-text")}>{url}</div>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: "group",
      header: "分组",
      cell: ({ row }) => {
        const ds = row.original;
        return ds?.group_display || ds?.group || "-";
      },
    },
    {
      accessorKey: "storage_type",
      header: "存储类型",
      cell: ({ row }) => {
        const ds = row.original;
        return ds?.storage_type_display || ds?.storage_type || "-";
      },
    },
    {
      accessorKey: "data_count",
      header: "数据量",
      cell: ({ row }) => {
        const ds = row.original;
        const count = ds?.data_count ?? 0;
        return count.toLocaleString('zh-CN');
      },
    },
    {
      accessorKey: "is_enabled",
      header: "启用状态",
      cell: ({ row }) => {
        const ds = row.original;
        return ds?.is_enabled ? "已启用" : "未启用";
      },
    },
  ];

  // 处理行点击选择
  const handleRowClick = (row) => {
    setSelectedDataSource(row.original);
  };

  // 处理确定
  const handleConfirm = () => {
    if (selectedDataSource) {
      onSelect(selectedDataSource);
    }
  };

  return (
    <div className={rootClass.elem("overlay")}>
      <div className={rootClass.elem("modal")}>
        <div className={rootClass.elem("header")}>
          <Typography variant="h3">数据源列表</Typography>
          <Button variant="ghost" size="small" onClick={onClose}>
            ×
          </Button>
        </div>

        <div className={rootClass.elem("content")}>
          {/* 搜索和筛选 */}
          <div className={rootClass.elem("search-bar")}>
            <div className={rootClass.elem("search-left")}>
              <div className={rootClass.elem("filter-select")}>
                <Select
                  value={statusFilter}
                  onChange={setStatusFilter}
                  options={[
                    { value: "all", label: "全部状态" },
                    { value: "enabled", label: "已启用" },
                    { value: "disabled", label: "未启用" },
                  ]}
                />
              </div>
              
              <div className={rootClass.elem("filter-select")}>
                <Select
                  value={groupFilter}
                  onChange={setGroupFilter}
                  options={[
                    { value: "all", label: "全部分组" },
                    { value: "safety", label: "施工安全类" },
                    { value: "general", label: "通用类" },
                  ]}
                />
              </div>
              
              <div className={rootClass.elem("search-input")}>
                <Input
                  placeholder="搜索数据源名称"
                  value={searchValue}
                  onChange={(e) => setSearchValue(e.target.value)}
                  onKeyPress={(e) => {
                    if (e.key === "Enter") {
                      fetchDataSources();
                    }
                  }}
                />
              </div>
            </div>
          </div>

          {/* 数据源列表 */}
          <div className={rootClass.elem("table-container")}>
            <DataTable
              data={dataSources}
              columns={columns}
              selectable={true}
              rowSelection={selectedDataSource ? { [selectedDataSource.id]: true } : {}}
              onRowSelectionChange={(updater) => {
                const newSelection = typeof updater === "function" ? updater({}) : updater;
                const selectedId = Object.keys(newSelection).find(key => newSelection[key]);
                if (selectedId) {
                  const selected = dataSources.find(ds => ds.id === parseInt(selectedId));
                  if (selected) {
                    setSelectedDataSource(selected);
                  }
                }
              }}
              isLoading={networkState === "loading"}
              emptyState={{
                title: "暂无数据源",
                description: "请先创建数据源",
              }}
            />
          </div>
        </div>

        <div className={rootClass.elem("footer")}>
          <div className={rootClass.elem("footer-right")}>
            <Button variant="primary" onClick={handleConfirm} disabled={!selectedDataSource}>
              确定
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

