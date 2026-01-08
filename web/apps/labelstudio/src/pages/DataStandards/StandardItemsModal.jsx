import React, { useState, useEffect, useCallback } from "react";
import { Button, Typography, DataTable } from "@humansignal/ui";
import { cn } from "../../utils/bem";
import { Input } from "../../components/Form";
import { ApiContext } from "../../providers/ApiProvider";
import { useAbortController } from "@humansignal/core";
import { useAuth } from "@humansignal/core/providers/AuthProvider";
import { StandardItemForm } from "./StandardItemForm";
import "./StandardItemsModal.scss";

const rootClass = cn("standard-items-modal");

export const StandardItemsModal = ({ series, onClose, onItemsChange }) => {
  const api = React.useContext(ApiContext);
  const { user: currentUser } = useAuth();
  const abortController = useAbortController();
  const [items, setItems] = useState([]);
  const [networkState, setNetworkState] = useState(null);
  const [selectedRows, setSelectedRows] = useState({});
  const [showItemForm, setShowItemForm] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [searchName, setSearchName] = useState("");
  const [searchCode, setSearchCode] = useState("");

  // 获取标准条目列表
  const fetchItems = useCallback(async () => {
    setNetworkState("loading");
    abortController.renew();

    try {
      const params = {
        seriesId: series.id,
      };
      if (searchName.trim()) {
        params.name = searchName.trim();
      }
      if (searchCode.trim()) {
        params.code = searchCode.trim();
      }

      const data = await api.callApi("standardItemsList", {
        params,
        signal: abortController.controller.current.signal,
        errorFilter: (e) => {
          if (e.error && e.error.includes("aborted")) {
            return true;
          }
          if (e.error && e.error.includes("not found")) {
            return true;
          }
          return false;
        },
      });

      let itemsList = [];
      if (data && typeof data === 'object') {
        itemsList = data.results || (Array.isArray(data) ? data : []);
      }
      setItems(itemsList);
      setNetworkState("loaded");
      // 通知父组件更新条目数量
      if (onItemsChange) {
        onItemsChange(itemsList.length);
      }
    } catch (error) {
      if (error.message && error.message.includes("not found")) {
        setItems([]);
        setNetworkState("loaded");
      } else {
        console.error("Failed to fetch standard items:", error);
        setNetworkState("error");
      }
    }
  }, [api, abortController, series, searchName, searchCode]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  // 处理查询
  const handleSearch = () => {
    fetchItems();
  };

  // 处理新增标准条目
  const handleAddItem = () => {
    setEditingItem(null);
    setShowItemForm(true);
  };

  // 处理编辑标准条目
  const handleEditItem = (item) => {
    setEditingItem(item);
    setShowItemForm(true);
  };

  // 处理删除标准条目
  const handleDeleteItem = async (item) => {
    if (!window.confirm(`确定要删除标准条目"${item.name}"吗？`)) {
      return;
    }
    try {
      await api.callApi("standardItemDelete", {
        params: { id: item.id },
        errorFilter: (e) => {
          if (e.error && e.error.includes("not found")) {
            // 如果API未实现，从本地列表中删除
            setItems((prev) => prev.filter((i) => i.id !== item.id));
            return true;
          }
          return false;
        },
      });
      fetchItems();
      // 通知父组件更新条目数量
      if (onItemsChange) {
        const newCount = items.length - 1;
        onItemsChange(newCount);
      }
    } catch (error) {
      if (error.message && error.message.includes("not found")) {
        // 如果API未实现，从本地列表中删除
        setItems((prev) => {
          const newItems = prev.filter((i) => i.id !== item.id);
          if (onItemsChange) {
            onItemsChange(newItems.length);
          }
          return newItems;
        });
      } else {
        console.error("Failed to delete standard item:", error);
        alert("删除失败，请稍后重试");
      }
    }
  };

  // 处理批量删除
  const handleBatchDelete = async () => {
    const selectedIds = Object.keys(selectedRows).filter((key) => selectedRows[key]);
    if (selectedIds.length === 0) {
      alert("请选择要删除的标准条目");
      return;
    }
    if (!window.confirm(`确定要删除选中的 ${selectedIds.length} 个标准条目吗？`)) {
      return;
    }
    try {
      await api.callApi("standardItemsBatchDelete", {
        body: { ids: selectedIds.map((id) => parseInt(id)) },
        errorFilter: (e) => {
          if (e.error && e.error.includes("not found")) {
            // 如果API未实现，从本地列表中删除
            setItems((prev) => prev.filter((i) => !selectedIds.includes(String(i.id))));
            return true;
          }
          return false;
        },
      });
      setSelectedRows({});
      fetchItems();
      // 通知父组件更新条目数量
      if (onItemsChange) {
        const newCount = items.length - selectedIds.length;
        onItemsChange(newCount);
      }
    } catch (error) {
      if (error.message && error.message.includes("not found")) {
        setItems((prev) => {
          const newItems = prev.filter((i) => !selectedIds.includes(String(i.id)));
          if (onItemsChange) {
            onItemsChange(newItems.length);
          }
          return newItems;
        });
        setSelectedRows({});
      } else {
        console.error("Failed to batch delete standard items:", error);
        alert("批量删除失败，请稍后重试");
      }
    }
  };

  // 处理标准条目保存
  const handleItemSave = async (itemData) => {
    try {
      // 检查系列ID是否是临时ID（大于1000000000000的通常是Date.now()生成的临时ID）
      // 如果是临时ID，说明系列还没有保存到数据库，无法保存标准条目
      if (series.id && series.id > 1000000000000) {
        alert("请先保存数据标准，然后再添加标准条目");
        return;
      }
      
      if (editingItem) {
        // 更新
        await api.callApi("standardItemUpdate", {
          params: { id: editingItem.id },
          body: {
            name: itemData.name,
            code: itemData.code || "",
            description: itemData.description || "",
            series: series.id, // 确保关联到正确的系列
          },
          errorFilter: (e) => {
            if (e.error && e.error.includes("not found")) {
              console.warn("Standard item update API not implemented yet");
              return true;
            }
            return false;
          },
        });
      } else {
        // 新增
        await api.callApi("standardItemCreate", {
          body: {
            name: itemData.name,
            code: itemData.code || "",
            description: itemData.description || "",
            series: series.id,
          },
          errorFilter: (e) => {
            if (e.error && e.error.includes("not found")) {
              console.warn("Standard item create API not implemented yet");
              return true;
            }
            return false;
          },
        });
      }
      
      // 保存成功后刷新列表
      await fetchItems();
      setShowItemForm(false);
      setEditingItem(null);
    } catch (error) {
      console.error("Failed to save standard item:", error);
      alert("保存失败，请稍后重试");
      throw error;
    }
  };

  // 处理行选择变化
  const handleRowSelectionChange = (updater) => {
    setSelectedRows((prev) => {
      const newSelection = typeof updater === "function" ? updater(prev) : updater;
      return newSelection;
    });
  };

  // 表格列定义
  const columns = [
    {
      accessorKey: "name",
      header: "标准名称",
    },
    {
      accessorKey: "code",
      header: "标准编码",
      cell: ({ row }) => row.original.code || "-",
    },
    {
      accessorKey: "description",
      header: "标准描述",
      cell: ({ row }) => row.original.description || "-",
    },
    {
      accessorKey: "creator",
      header: "创建者",
      cell: ({ row }) => row.original.creator || "-",
    },
    {
      accessorKey: "createTime",
      header: "创建时间",
      cell: ({ row }) => {
        if (!row.original.createTime) return "-";
        return new Date(row.original.createTime).toLocaleString("zh-CN");
      },
    },
    {
      accessorKey: "actions",
      header: "操作",
      cell: ({ row }) => {
        const item = row.original;
        return (
          <div className={rootClass.elem("actions-cell")}>
            <Button
              variant="ghost"
              size="small"
              onClick={() => handleEditItem(item)}
              className={rootClass.elem("action-link")}
            >
              修改
            </Button>
            <span className={rootClass.elem("action-separator")}>|</span>
            <Button
              variant="ghost"
              size="small"
              onClick={() => handleDeleteItem(item)}
              className={rootClass.elem("action-link")}
              style={{ color: "#f44336" }}
            >
              删除
            </Button>
          </div>
        );
      },
    },
  ];

  const selectedCount = Object.keys(selectedRows).filter((key) => selectedRows[key]).length;

  return (
    <div className={rootClass.elem("overlay")}>
      <div className={rootClass.elem("modal")}>
        <div className={rootClass.elem("header")}>
          <Typography variant="h3">{series.chineseName} - 标准条目</Typography>
          <Button variant="ghost" size="small" onClick={onClose}>
            ×
          </Button>
        </div>

        {/* 搜索和操作栏 */}
        <div className={rootClass.elem("toolbar")}>
          <div className={rootClass.elem("search-left")}>
            <Input
              value={searchName}
              onChange={(e) => setSearchName(e.target.value)}
              placeholder="标准名称"
              style={{ width: "200px" }}
            />
            <Input
              value={searchCode}
              onChange={(e) => setSearchCode(e.target.value)}
              placeholder="标准编码"
              style={{ width: "200px" }}
            />
            <Button variant="primary" size="small" onClick={handleSearch}>
              查询
            </Button>
          </div>
          <div className={rootClass.elem("toolbar-right")}>
            <Button variant="primary" size="small" onClick={handleAddItem}>
              新增
            </Button>
            <Button variant="ghost" size="small" onClick={() => alert("批量上传功能暂未实现")}>
              批量上传
            </Button>
            <Button
              variant="ghost"
              size="small"
              onClick={handleBatchDelete}
              disabled={selectedCount === 0}
              style={{ color: selectedCount > 0 ? "#f44336" : undefined }}
            >
              删除
            </Button>
          </div>
        </div>

        {/* 标准条目列表 */}
        <div className={rootClass.elem("content")}>
          {networkState === "loading" && (
            <div className={rootClass.elem("loading")}>加载中...</div>
          )}
          {networkState === "error" && (
            <div className={rootClass.elem("error")}>加载失败，请稍后重试</div>
          )}
          {(networkState === "loaded" || networkState === null) && (
            <DataTable
              data={items}
              columns={columns}
              selectable={true}
              rowSelection={selectedRows}
              onRowSelectionChange={handleRowSelectionChange}
              isLoading={networkState === "loading"}
              emptyState={{
                title: "暂无标准条目",
                description: '点击"新增"按钮添加标准条目',
              }}
            />
          )}
        </div>
      </div>

      {/* 标准条目表单弹窗 */}
      {showItemForm && (
        <StandardItemForm
          item={editingItem}
          seriesId={series.id}
          onClose={() => {
            setShowItemForm(false);
            setEditingItem(null);
          }}
          onSave={handleItemSave}
        />
      )}
    </div>
  );
};

