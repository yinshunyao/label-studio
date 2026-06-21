import React, { useState, useEffect, useCallback } from "react";
import { Button, Typography } from "@humansignal/ui";
import { cn } from "../../utils/bem";
import { ApiContext } from "../../providers/ApiProvider";
import { useAbortController } from "@humansignal/core";
import "./DataSourcePreviewSelect.scss";

const rootClass = cn("data-source-preview-select");

// 从已选条目（如 formData.selected_data_items）解析为 Set<relative_path>，用于“查看已选文件（可新增）”场景
const getInitialSelectedSet = (items) => {
  if (!items || !items.length) return new Set();
  return new Set(
    items.map((i) =>
      typeof i === "object" && i !== null && "relative_path" in i ? i.relative_path : String(i)
    )
  );
};

export const DataSourcePreviewSelect = ({ dataSource, onClose, onConfirm, initialSelectedItems }) => {
  const api = React.useContext(ApiContext);
  const abortController = useAbortController();
  const [currentPath, setCurrentPath] = useState("");
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedItems, setSelectedItems] = useState(() =>
    getInitialSelectedSet(initialSelectedItems)
  ); // 存储选中项的 relative_path；支持初始已选（查看/管理已选文件可新增）

  // 从 data_source_files 表加载文件列表（用于数据集创建预览）
  const loadFilesFromTable = useCallback(async () => {
    if (!dataSource) {
      return;
    }

    setLoading(true);
    try {
      // 使用新的 list_files API，从 data_source_files 表读取文件
      const result = await api.callApi("dataSourceListFiles", {
        params: { id: dataSource.id, limit: 1000 },
        signal: abortController.controller.current.signal,
        errorFilter: (e) => e.error && e.error.includes("aborted"),
      });

      if (result.success) {
        const fileList = result.files || [];
        
        // 转换为文件列表格式，仅显示文件名
        const formattedFiles = fileList.map((file) => ({
          name: file.name, // 仅显示文件名
          file_type: file.file_type,
          relative_path: file.relative_path, // 保留完整路径用于选择
          type: 'file',
        }));

        setCurrentPath("数据源文件");
        setFiles(formattedFiles);
      } else {
        alert(result.message || result.error || "加载文件列表失败");
        setFiles([]);
      }
    } catch (error) {
      console.error("Failed to load files from table:", error);
      if (!error.message || !error.message.includes("aborted")) {
        alert("加载文件列表失败，请稍后重试");
      }
      setFiles([]);
    } finally {
      setLoading(false);
    }
  }, [api, abortController, dataSource]);


  // 初始化时加载文件列表
  useEffect(() => {
    if (dataSource) {
      // 数据集创建时，统一从 data_source_files 表加载文件列表
      // 根据"数据集管理"设计，预览需要根据 data_source_files 表的数据源文件进行展示，仅展示文件名称
      loadFilesFromTable();
    }
  }, [dataSource, loadFilesFromTable]);


  // 切换选中状态
  const handleToggleSelect = (item) => {
    const newSelected = new Set(selectedItems);
    const itemKey = item.relative_path || item.name;

    if (newSelected.has(itemKey)) {
      newSelected.delete(itemKey);
    } else {
      newSelected.add(itemKey);
    }
    setSelectedItems(newSelected);
  };

  // 全选当前文件
  const handleSelectAll = () => {
    const newSelected = new Set(selectedItems);
    
    files.forEach((item) => {
      const itemKey = item.relative_path || item.name;
      newSelected.add(itemKey);
    });

    setSelectedItems(newSelected);
  };

  // 取消全选当前文件
  const handleDeselectAll = () => {
    const newSelected = new Set(selectedItems);
    
    files.forEach((item) => {
      const itemKey = item.relative_path || item.name;
      newSelected.delete(itemKey);
    });

    setSelectedItems(newSelected);
  };

  // 确认选择
  const handleConfirm = () => {
    const selectedData = Array.from(selectedItems).map((path) => ({
      relative_path: path,
      type: "file", // 数据集预览只选择文件
    }));

    onConfirm(selectedData);
  };

  // 检查是否选中
  const isSelected = (item) => {
    const itemKey = item.relative_path || item.name;
    return selectedItems.has(itemKey);
  };

  // 格式化文件大小
  const formatFileSize = (bytes) => {
    if (!bytes) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + " " + sizes[i];
  };

  return (
    <div className={rootClass.elem("container")}>
      <div className={rootClass.elem("header")}>
        <div className={rootClass.elem("header-left")}>
          <Typography variant="h4">数据源预览选择</Typography>
          <Typography variant="body2" className={rootClass.elem("data-source-name")}>
            数据源：{dataSource?.name || "-"}
          </Typography>
        </div>
        <Button variant="ghost" size="small" onClick={onClose}>
          ×
        </Button>
      </div>

      <div className={rootClass.elem("toolbar")}>
        <div className={rootClass.elem("path-info")}>
          <Typography variant="body2">{currentPath || "数据源文件列表"}</Typography>
        </div>
        <div className={rootClass.elem("toolbar-actions")}>
          <Button variant="ghost" size="small" onClick={handleSelectAll}>
            全选
          </Button>
          <Button variant="ghost" size="small" onClick={handleDeselectAll}>
            取消全选
          </Button>
        </div>
      </div>

      <div className={rootClass.elem("content")}>
        {loading ? (
          <div className={rootClass.elem("loading")}>加载中...</div>
        ) : (
          <div className={rootClass.elem("file-list")}>
            {/* 文件列表（仅显示文件，不显示目录） */}
            {files.map((file) => {
              const itemKey = file.relative_path || file.name;
              const selected = isSelected(file);
              return (
                <div
                  key={itemKey}
                  className={rootClass.elem("file-item").mod({ selected }).toClassName()}
                  onClick={() => handleToggleSelect(file)}
                >
                  <div className={rootClass.elem("file-checkbox")}>
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => handleToggleSelect(file)}
                      onClick={(e) => e.stopPropagation()}
                    />
                  </div>
                  <div className={rootClass.elem("file-icon")}>📄</div>
                  <div className={rootClass.elem("file-name")}>{file.name}</div>
                  <div className={rootClass.elem("file-type")}>{file.file_type || "文件"}</div>
                </div>
              );
            })}

            {files.length === 0 && (
              <div className={rootClass.elem("empty")}>
                暂无文件。请确保数据源已启用并完成文件扫描。
              </div>
            )}
          </div>
        )}
      </div>

      <div className={rootClass.elem("footer")}>
        <div className={rootClass.elem("footer-info")}>
          <Typography variant="body2">已选择 {selectedItems.size} 项</Typography>
        </div>
        <div className={rootClass.elem("footer-actions")}>
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button variant="primary" onClick={handleConfirm} disabled={selectedItems.size === 0}>
            确定
          </Button>
        </div>
      </div>
    </div>
  );
};
