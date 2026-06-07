import React, { useState, useEffect, useCallback } from "react";
import { Button, Typography, DataTable, Select } from "@humansignal/ui";
import { cn } from "../../utils/bem";
import { Input } from "../../components/Form";
import { ApiContext } from "../../providers/ApiProvider";
import { useAbortController } from "@humansignal/core";
import { DataSourcePreviewSelect } from "./DataSourcePreviewSelect";
import "./DataSourceSelectModal.scss";

const rootClass = cn("data-source-select-modal");

export const DataSourceSelectModal = ({ onClose, onSelect }) => {
  const api = React.useContext(ApiContext);
  const abortController = useAbortController();
  const [dataSources, setDataSources] = useState([]);
  const [networkState, setNetworkState] = useState("loading");
  const [selectedDataSource, setSelectedDataSource] = useState(null);
  const [statusFilter, setStatusFilter] = useState("all"); // 状态筛选
  const [groupFilter, setGroupFilter] = useState("all"); // 关联分组筛选
  const [searchValue, setSearchValue] = useState("");
  const [showPreview, setShowPreview] = useState(false); // 是否显示预览选择
  const [previewDataSource, setPreviewDataSource] = useState(null); // 预览的数据源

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

  // 获取存储类型显示文本
  const getStorageTypeDisplay = (storageType) => {
    const storageTypeMap = {
      local: "服务器文件存储",
      minio: "MinIO对象存储",
      s3: "AWS S3",
      oss: "阿里云 OSS",
      cos: "腾讯云 COS",
      sftp: "SFTP",
      ftp: "FTP",
      webdav: "WebDAV",
      mysql: "MySQL",
      postgresql: "PostgreSQL",
      client: "客户端上传",
    };
    return storageTypeMap[storageType] || storageType || "-";
  };

  // 格式化数据量
  const formatDataCount = (count) => {
    if (!count && count !== 0) return "-";
    return count.toLocaleString("zh-CN");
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

  // 获取连接状态显示文本
  const getConnectionStatusText = (status) => {
    const statusMap = {
      not_tested: "未测试",
      success: "已连接",
      failed: "未连接",
    };
    return statusMap[status] || status || "未测试";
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

      if (data && typeof data === "object") {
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
            {url && <div className={rootClass.elem("url-text")}>{url}</div>}
          </div>
        );
      },
    },
    {
      accessorKey: "data_count",
      header: "数据量",
      cell: ({ row }) => {
        const ds = row.original;
        if (!ds) return "-";
        return formatDataCount(ds.data_count);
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
        if (!ds) return "-";
        return ds?.storage_type_display || getStorageTypeDisplay(ds.storage_type);
      },
    },
    {
      accessorKey: "is_enabled",
      header: "启用状态",
      cell: ({ row }) => {
        const ds = row.original;
        if (!ds) return "-";
        return ds?.is_enabled ? "已启用" : "未启用";
      },
    },
  ];

  // 处理行点击选择 - 切换到预览模式（数据为空的数据源不允许选择）
  const handleRowClick = (row) => {
    const dataSource = row.original;
    if (!dataSource) return;
    if (!dataSource.data_count || dataSource.data_count <= 0) {
      window.alert("\u8be5\u6570\u636e\u6e90\u6682\u65e0\u6570\u636e\uff0c\u8bf7\u5148\u5728\u6570\u636e\u8d44\u4ea7\u4e2d\u914d\u7f6e\u6570\u636e\u540e\u518d\u9009\u62e9\u3002");
      return;
    }
    if (dataSource.storage_type === "local" || dataSource.storage_type === "client") {
      // 如果是本地存储或客户端上传，进入预览选择模式
      setPreviewDataSource(dataSource);
      setShowPreview(true);
    } else {
      // 其他存储类型，直接选择数据源
      setSelectedDataSource(dataSource);
    }
  };

  // 处理预览选择确认
  const handlePreviewConfirm = (selectedItems) => {
    if (previewDataSource) {
      // 将选中的数据条目和数据源一起返回
      onSelect({
        dataSource: previewDataSource,
        selectedItems: selectedItems,
      });
    }
  };

  // 处理预览选择取消/关闭
  const handlePreviewClose = () => {
    setShowPreview(false);
    setPreviewDataSource(null);
  };

  // 处理确定（非预览模式，数据为空的数据源不允许选择）
  const handleConfirm = () => {
    if (selectedDataSource) {
      if (!selectedDataSource.data_count || selectedDataSource.data_count <= 0) {
        window.alert("\u8be5\u6570\u636e\u6e90\u6682\u65e0\u6570\u636e\uff0c\u8bf7\u5148\u5728\u6570\u636e\u8d44\u4ea7\u4e2d\u914d\u7f6e\u6570\u636e\u540e\u518d\u9009\u62e9\u3002");
        return;
      }
      onSelect({
        dataSource: selectedDataSource,
        selectedItems: [],
      });
    }
  };

  // 如果显示预览选择，渲染预览组件
  if (showPreview && previewDataSource) {
    return (
      <div className={rootClass.elem("overlay")}>
        <div className={rootClass.elem("modal")} style={{ width: "90vw", maxWidth: "1200px" }}>
          <DataSourcePreviewSelect
            dataSource={previewDataSource}
            onClose={handlePreviewClose}
            onConfirm={handlePreviewConfirm}
          />
        </div>
      </div>
    );
  }

  return (
    <div className={rootClass.elem("overlay")}>
      <div className={rootClass.elem("modal")}>
        <div className={rootClass.elem("header")}>
          <Typography variant="h3">数据源查询</Typography>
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
                    { value: "bim", label: "BIM类数据集" },
                    { value: "construction_safety", label: "施工安全类" },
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
              selectable={false}
              onRowClick={handleRowClick}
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
