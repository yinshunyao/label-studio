import React, { useState, useEffect, useCallback } from "react";
import { Button, DataTable, Typography, Select } from "@humansignal/ui";
import { ApiContext } from "../../providers/ApiProvider";
import { useAbortController, useUpdatePageTitle } from "@humansignal/core";
import { useAuth } from "@humansignal/core/providers/AuthProvider";
import { cn } from "../../utils/bem";
import { Input } from "../../components/Form";
import { DataStandardConfigModal } from "./DataStandardConfigModal";
import "./DataStandards.scss";

const rootClass = cn("data-standards");

export const DataStandardsPage = () => {
  const api = React.useContext(ApiContext);
  const { user: currentUser } = useAuth();
  const abortController = useAbortController();
  const [dataStandards, setDataStandards] = useState([]);
  const [networkState, setNetworkState] = useState(null);
  const [selectedRows, setSelectedRows] = useState({});
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [editingStandard, setEditingStandard] = useState(null);

  // 搜索和筛选状态
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [hasSearchConditions, setHasSearchConditions] = useState(false);

  // 使用 ref 标记是否正在请求，避免重复请求
  const isFetchingRef = React.useRef(false);
  // 使用 ref 标记 API 是否已确认未实现（404），避免重复请求
  const apiNotImplementedRef = React.useRef(false);

  useUpdatePageTitle("数据资产 > 数据标准管理");

  // 检查是否有搜索条件
  useEffect(() => {
    const hasConditions = statusFilter !== "all" || categoryFilter !== "all";
    setHasSearchConditions(hasConditions);
  }, [statusFilter, categoryFilter]);

  // 获取数据标准列表
  const fetchDataStandards = useCallback(async () => {
    // 如果 API 已确认未实现，直接返回空列表，不再请求
    if (apiNotImplementedRef.current) {
      setDataStandards([]);
      setNetworkState("loaded");
      return;
    }

    // 如果正在请求中，避免重复请求
    if (isFetchingRef.current) {
      return;
    }

    isFetchingRef.current = true;
    setNetworkState("loading");
    abortController.renew();

    try {
      const params = {};
      
      // 添加状态筛选参数
      if (statusFilter !== "all") {
        params.status = statusFilter;
      }
      
      // 添加分类筛选参数
      if (categoryFilter !== "all") {
        params.category = categoryFilter;
      }

      const data = await api.callApi("dataStandardsList", {
        params,
        signal: abortController.controller.current.signal,
        errorFilter: (e) => {
          // 忽略取消请求的错误
          if (e.error && e.error.includes("aborted")) {
            return true;
          }
          // 如果 API 方法不存在或返回 404，标记为未实现并返回空数组
          if (e.error && (e.error.includes("not found") || e.error.includes("404"))) {
            console.warn("Data standards API not implemented yet, returning empty list");
            apiNotImplementedRef.current = true;
            return true;
          }
          return false;
        },
      });

      // 安全处理响应数据
      if (data && typeof data === 'object') {
        setDataStandards(data.results || (Array.isArray(data) ? data : []));
      } else {
        setDataStandards([]);
      }
      setNetworkState("loaded");
    } catch (error) {
      // 如果 API 方法不存在或返回 404，显示空列表而不是错误状态，并标记为未实现
      if (error.message && (error.message.includes("not found") || error.message.includes("404"))) {
        console.warn("Data standards API not implemented yet, showing empty list");
        setDataStandards([]);
        setNetworkState("loaded");
        apiNotImplementedRef.current = true;
      } else {
        console.error("Failed to fetch data standards:", error);
        setNetworkState("error");
      }
    } finally {
      isFetchingRef.current = false;
    }
  }, [api, abortController, statusFilter, categoryFilter]);

  // 只在筛选条件变化时重新请求，避免循环
  useEffect(() => {
    fetchDataStandards();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, categoryFilter]); // 只依赖筛选条件，不依赖 fetchDataStandards，避免循环

  // 处理状态筛选变化
  const handleStatusFilterChange = (value) => {
    setStatusFilter(value);
    setTimeout(() => {
      fetchDataStandards();
    }, 0);
  };

  // 处理分类筛选变化
  const handleCategoryFilterChange = (value) => {
    setCategoryFilter(value);
    setTimeout(() => {
      fetchDataStandards();
    }, 0);
  };

  // 清除搜索条件
  const handleClearConditions = () => {
    setStatusFilter("all");
    setCategoryFilter("all");
    setTimeout(() => {
      fetchDataStandards();
    }, 0);
  };

  // 处理新建数据标准
  const handleCreateStandard = () => {
    setEditingStandard(null);
    setShowConfigModal(true);
  };

  // 处理编辑数据标准
  const handleEditStandard = async (standard) => {
    try {
      const fullStandard = await api.callApi("dataStandard", {
        params: { id: standard.id },
        errorFilter: (e) => {
          if (e.error && e.error.includes("not found")) {
            // API 未实现时，使用当前数据
            return true;
          }
          return false;
        },
      });
      setEditingStandard(fullStandard || standard);
      setShowConfigModal(true);
    } catch (error) {
      // 如果 API 未实现，使用当前数据
      if (error.message && error.message.includes("not found")) {
        setEditingStandard(standard);
        setShowConfigModal(true);
      } else {
        console.error("Failed to fetch data standard details:", error);
        alert("获取数据标准详情失败，请稍后重试");
      }
    }
  };

  // 处理关闭配置弹窗
  const handleCloseConfigModal = () => {
    setShowConfigModal(false);
    setEditingStandard(null);
  };

  // 处理保存数据标准
  const handleSaveStandard = async (standardData, isDraft = false) => {
    try {
      if (editingStandard) {
        // 编辑模式
        if (isDraft) {
          // 保存草稿
          await api.callApi("dataStandardSaveDraft", {
            params: { id: editingStandard.id },
            body: standardData,
            errorFilter: (e) => {
              if (e.error && e.error.includes("not found")) {
                alert("数据标准草稿保存 API 尚未实现");
                return true;
              }
              return false;
            },
          });
        } else {
          // 正常保存
          await api.callApi("dataStandardUpdate", {
            params: { id: editingStandard.id },
            body: standardData,
            errorFilter: (e) => {
              if (e.error && e.error.includes("not found")) {
                alert("数据标准更新 API 尚未实现");
                return true;
              }
              return false;
            },
          });
        }
      } else {
        // 新建模式：直接创建（状态已经在 standardData 中设置好了）
        await api.callApi("dataStandardCreate", {
          body: standardData,
          errorFilter: (e) => {
            if (e.error && e.error.includes("not found")) {
              alert("数据标准创建 API 尚未实现");
              return true;
            }
            return false;
          },
        });
      }
      handleCloseConfigModal();
      fetchDataStandards();
    } catch (error) {
      if (error.message && error.message.includes("not found")) {
        alert("数据标准保存 API 尚未实现，请等待后端开发完成");
        handleCloseConfigModal();
      } else {
        console.error("Failed to save data standard:", error);
        throw error;
      }
    }
  };

  // 处理删除数据标准
  const handleDeleteStandard = async (standard) => {
    if (!window.confirm(`确定要删除数据标准"${standard.name}"吗？`)) {
      return;
    }
    try {
      await api.callApi("dataStandardDelete", {
        params: { id: standard.id },
        errorFilter: (e) => {
          if (e.error && e.error.includes("not found")) {
            alert("数据标准删除 API 尚未实现");
            return true;
          }
          return false;
        },
      });
      fetchDataStandards();
    } catch (error) {
      if (error.message && error.message.includes("not found")) {
        alert("数据标准删除 API 尚未实现，请等待后端开发完成");
      } else {
        console.error("Failed to delete data standard:", error);
        alert("删除失败，请稍后重试");
      }
    }
  };

  // 获取状态显示文本
  const getStatusText = (status) => {
    const statusMap = {
      draft: "草案",
      active: "已生效",
      deprecated: "已废止",
    };
    return statusMap[status] || status;
  };

  // 获取分类显示文本
  const getCategoryText = (category) => {
    const categoryMap = {
      business: "业务类",
      technical: "技术类",
    };
    return categoryMap[category] || category;
  };

  // 格式化日期
  const formatDate = (dateString) => {
    if (!dateString) return "";
    const date = new Date(dateString);
    return date.toLocaleDateString('zh-CN');
  };

  // 表格列定义
  const columns = [
    {
      accessorKey: "name",
      header: "标准名称",
      cell: ({ row }) => {
        const standard = row.original;
        if (!standard) return null;
        
        return (
          <div className={rootClass.elem("name-cell")}>
            <Typography variant="body1" className={rootClass.elem("name-text")}>
              {standard.name || "-"}
            </Typography>
            {standard.updateTime && (
              <div className={rootClass.elem("update-time")}>
                更新时间：{formatDate(standard.updateTime)}
              </div>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: "category",
      header: "标准分类",
      cell: ({ row }) => {
        const standard = row.original;
        if (!standard) return null;
        return (
          <div className={rootClass.elem("category-badge")}>
            {getCategoryText(standard.category)}
          </div>
        );
      },
    },
    {
      accessorKey: "version",
      header: "版本",
      cell: ({ row }) => {
        const standard = row.original;
        return <Typography variant="body1">{standard.version || "-"}</Typography>;
      },
    },
    {
      accessorKey: "datasetCount",
      header: "关联数据集数",
      cell: ({ row }) => {
        const standard = row.original;
        return (
          <Typography variant="body1">
            {standard.datasetCount || 0}
          </Typography>
        );
      },
    },
    {
      accessorKey: "status",
      header: "状态",
      cell: ({ row }) => {
        const standard = row.original;
        if (!standard) return null;
        
        const status = standard.status || "draft";
        const statusText = getStatusText(status);
        
        return (
          <div className={rootClass.elem("status-badge")}>
            {statusText}
          </div>
        );
      },
    },
    {
      accessorKey: "actions",
      header: "操作",
      cell: ({ row }) => {
        const standard = row.original;
        if (!standard) return null;
        
        return (
          <div className={rootClass.elem("actions-cell")}>
            <span
              className={rootClass.elem("action-link")}
              onClick={(e) => {
                e.stopPropagation();
                handleEditStandard(standard);
              }}
            >
              详情
            </span>
            <span className={rootClass.elem("action-separator")}>|</span>
            <span
              className={rootClass.elem("action-link")}
              onClick={(e) => {
                e.stopPropagation();
                alert("关联数据集功能暂未实现");
              }}
            >
              关联数据集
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

  // 状态筛选选项
  const statusFilterOptions = [
    { value: "all", label: "全部状态" },
    { value: "draft", label: "草案" },
    { value: "active", label: "已生效" },
    { value: "deprecated", label: "已废止" },
  ];

  // 分类筛选选项
  const categoryFilterOptions = [
    { value: "all", label: "全部分类" },
    { value: "business", label: "业务类" },
    { value: "technical", label: "技术类" },
  ];

  // 获取搜索条件文本
  const getSearchConditionsText = () => {
    const conditions = [];
    if (statusFilter !== "all") {
      const statusLabel = statusFilterOptions.find(opt => opt.value === statusFilter)?.label;
      conditions.push(`状态：${statusLabel}`);
    }
    if (categoryFilter !== "all") {
      const categoryLabel = categoryFilterOptions.find(opt => opt.value === categoryFilter)?.label;
      conditions.push(`分类：${categoryLabel}`);
    }
    return conditions.join("，");
  };

  // 如果打开了配置页面，显示配置页面而不是数据标准列表
  if (showConfigModal) {
    return (
      <div className={rootClass.toClassName()}>
        <DataStandardConfigModal
          standard={editingStandard}
          onClose={handleCloseConfigModal}
          onSave={handleSaveStandard}
          open={true}
        />
      </div>
    );
  }

  return (
    <div className={rootClass.toClassName()} style={{ display: 'block', width: '100%', visibility: 'visible', opacity: 1 }}>
      {/* 搜索操作栏 */}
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
              value={categoryFilter}
              onChange={handleCategoryFilterChange}
              options={categoryFilterOptions}
            />
          </div>
          
          {hasSearchConditions && (
            <Button
              variant="ghost"
              size="small"
              onClick={handleClearConditions}
              className={rootClass.elem("clear-btn")}
              style={{ background: 'white', color: '#409eff', borderColor: '#409eff' }}
            >
              × 清除条件
            </Button>
          )}
        </div>
        
        <div className={rootClass.elem("search-right")}>
          <Button
            variant="ghost"
            size="small"
            onClick={() => alert("导入/导出功能暂未实现")}
          >
            导入/导出
          </Button>
          <Button
            variant="ghost"
            size="small"
            onClick={handleCreateStandard}
          >
            新增标准
          </Button>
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

      {/* 数据标准列表 */}
      <div className={rootClass.elem("content")}>
        {networkState === "loading" && (
          <div className={rootClass.elem("loading")}>加载中...</div>
        )}
        {networkState === "error" && (
          <div className={rootClass.elem("error")}>加载失败，请稍后重试</div>
        )}
        {(networkState === "loaded" || networkState === null) && (
          <DataTable
            data={dataStandards}
            columns={columns}
            selectable={true}
            rowSelection={selectedRows}
            onRowSelectionChange={handleRowSelectionChange}
            isLoading={networkState === "loading"}
            emptyState={{
              title: "暂无数据标准",
              description: "系统中还没有数据标准，点击\"新增标准\"按钮创建",
            }}
          />
        )}
      </div>
    </div>
  );
};

DataStandardsPage.path = "/data-standards";
DataStandardsPage.exact = true;
DataStandardsPage.title = "数据标准管理";

