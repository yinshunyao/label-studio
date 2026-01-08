import React, { useState, useEffect, useCallback } from "react";
import { Button, Typography, DataTable, Select } from "@humansignal/ui";
import { cn } from "../../utils/bem";
import { Input } from "../../components/Form";
import { ApiContext } from "../../providers/ApiProvider";
import { useAbortController } from "@humansignal/core";
import "./DataStandardSelectModal.scss";

const rootClass = cn("data-standard-select-modal");

export const DataStandardSelectModal = ({ onClose, onSelect }) => {
  const api = React.useContext(ApiContext);
  const abortController = useAbortController();
  const [dataStandards, setDataStandards] = useState([]);
  const [networkState, setNetworkState] = useState("loading");
  const [selectedStandard, setSelectedStandard] = useState(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [searchValue, setSearchValue] = useState("");

  // 获取数据标准列表
  const fetchDataStandards = useCallback(async () => {
    setNetworkState("loading");
    abortController.renew();

    try {
      const params = {};
      
      if (searchValue.trim()) {
        params.search = searchValue.trim();
      }
      
      if (statusFilter !== "all") {
        params.status = statusFilter;
      }
      
      if (categoryFilter !== "all") {
        params.category = categoryFilter;
      }

      const data = await api.callApi("dataStandardsList", {
        params,
        signal: abortController.controller.current.signal,
        errorFilter: (e) => e.error && e.error.includes("aborted"),
      });

      if (data && typeof data === 'object') {
        setDataStandards(data.results || (Array.isArray(data) ? data : []));
      } else {
        setDataStandards([]);
      }
      setNetworkState("loaded");
    } catch (error) {
      console.error("Failed to fetch data standards:", error);
      setNetworkState("error");
    }
  }, [api, abortController, searchValue, statusFilter, categoryFilter]);

  useEffect(() => {
    fetchDataStandards();
  }, [fetchDataStandards]);

  // 处理搜索
  const handleSearch = () => {
    fetchDataStandards();
  };

  // 获取状态显示文本
  const getStatusText = (status) => {
    const statusMap = {
      draft: "草案",
      active: "已生效",
      deprecated: "已废止",
    };
    return statusMap[status] || status || "-";
  };

  // 表格列定义
  const columns = [
    {
      accessorKey: "name",
      header: "标准名称",
      cell: ({ row }) => row.original?.name || "-",
    },
    {
      accessorKey: "category",
      header: "标准分类",
      cell: ({ row }) => {
        const standard = row.original;
        const categoryMap = {
          business: "业务类",
          technical: "技术类",
        };
        return categoryMap[standard?.category] || standard?.category || "-";
      },
    },
    {
      accessorKey: "status",
      header: "标准状态",
      cell: ({ row }) => {
        const standard = row.original;
        return getStatusText(standard?.status);
      },
    },
    {
      accessorKey: "version",
      header: "版本",
      cell: ({ row }) => row.original?.version || "-",
    },
  ];

  // 处理行点击选择
  const handleRowClick = (row) => {
    setSelectedStandard(row.original);
  };

  // 处理确定
  const handleConfirm = () => {
    if (selectedStandard) {
      onSelect(selectedStandard);
    }
  };

  return (
    <div className={rootClass.elem("overlay")}>
      <div className={rootClass.elem("modal")}>
        <div className={rootClass.elem("header")}>
          <Typography variant="h3">数据标准列表</Typography>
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
                    { value: "draft", label: "草案" },
                    { value: "active", label: "已生效" },
                    { value: "deprecated", label: "已废止" },
                  ]}
                />
              </div>
              
              <div className={rootClass.elem("filter-select")}>
                <Select
                  value={categoryFilter}
                  onChange={setCategoryFilter}
                  options={[
                    { value: "all", label: "全部分类" },
                    { value: "business", label: "业务类" },
                    { value: "technical", label: "技术类" },
                  ]}
                />
              </div>
              
              <div className={rootClass.elem("search-input")}>
                <Input
                  placeholder="搜索数据标准名称"
                  value={searchValue}
                  onChange={(e) => setSearchValue(e.target.value)}
                  onKeyPress={(e) => {
                    if (e.key === "Enter") {
                      fetchDataStandards();
                    }
                  }}
                />
              </div>
            </div>
          </div>

          {/* 数据标准列表 */}
          <div className={rootClass.elem("table-container")}>
            <DataTable
              data={dataStandards}
              columns={columns}
              selectable={true}
              rowSelection={selectedStandard ? { [selectedStandard.id]: true } : {}}
              onRowSelectionChange={(updater) => {
                const newSelection = typeof updater === "function" ? updater({}) : updater;
                const selectedId = Object.keys(newSelection).find(key => newSelection[key]);
                if (selectedId) {
                  const selected = dataStandards.find(std => std.id === parseInt(selectedId));
                  if (selected) {
                    setSelectedStandard(selected);
                  }
                }
              }}
              isLoading={networkState === "loading"}
              emptyState={{
                title: "暂无数据标准",
                description: "请先创建数据标准",
              }}
            />
          </div>
        </div>

        <div className={rootClass.elem("footer")}>
          <div className={rootClass.elem("footer-right")}>
            <Button variant="primary" onClick={handleConfirm} disabled={!selectedStandard}>
              确定
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

