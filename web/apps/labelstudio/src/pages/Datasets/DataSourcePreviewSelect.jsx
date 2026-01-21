import React, { useState, useEffect, useCallback } from "react";
import { Button, Typography } from "@humansignal/ui";
import { cn } from "../../utils/bem";
import { ApiContext } from "../../providers/ApiProvider";
import { useAbortController } from "@humansignal/core";
import "./DataSourcePreviewSelect.scss";

const rootClass = cn("data-source-preview-select");

export const DataSourcePreviewSelect = ({ dataSource, onClose, onConfirm }) => {
  const api = React.useContext(ApiContext);
  const abortController = useAbortController();
  const [currentPath, setCurrentPath] = useState("");
  const [directories, setDirectories] = useState([]);
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedItems, setSelectedItems] = useState(new Set()); // 存储选中项的relative_path
  const [pathHistory, setPathHistory] = useState([]); // 路径历史，用于返回

  // 浏览目录
  const browseDirectory = useCallback(
    async (path = "") => {
      if (!dataSource || dataSource.storage_type !== "local") {
        return;
      }

      setLoading(true);
      abortController.renew();

      try {
        const result = await api.callApi("localStorageBrowse", {
          params: path ? { path } : {},
          signal: abortController.controller.current.signal,
          errorFilter: (e) => e.error && e.error.includes("aborted"),
        });

        if (result.success) {
          setCurrentPath(result.path || "");
          setDirectories(result.directories || []);
          setFiles(result.files || []);
        } else {
          alert(result.error || "浏览目录失败");
        }
      } catch (error) {
        console.error("Failed to browse directory:", error);
        alert("浏览目录失败，请稍后重试");
      } finally {
        setLoading(false);
      }
    },
    [api, abortController, dataSource],
  );

  // 初始化时加载根目录
  useEffect(() => {
    if (dataSource) {
      const config = dataSource.connection_config || {};
      const initialPath = config.server_path || "";
      browseDirectory(initialPath);
      if (initialPath) {
        setPathHistory([initialPath]);
      }
    }
  }, [dataSource, browseDirectory]);

  // 进入子目录
  const handleEnterDirectory = (dirName) => {
    const newPath = currentPath ? `${currentPath}/${dirName}` : dirName;
    setPathHistory([...pathHistory, currentPath]);
    browseDirectory(newPath);
  };

  // 返回上级目录
  const handleGoBack = () => {
    if (pathHistory.length > 0) {
      const previousPath = pathHistory[pathHistory.length - 1];
      setPathHistory(pathHistory.slice(0, -1));
      browseDirectory(previousPath);
    } else {
      browseDirectory("");
    }
  };

  // 切换选中状态
  const handleToggleSelect = (item) => {
    const newSelected = new Set(selectedItems);
    const itemKey =
      item.relative_path || (item.type === "directory" ? `${currentPath}/${item.name}` : `${currentPath}/${item.name}`);

    if (newSelected.has(itemKey)) {
      newSelected.delete(itemKey);
    } else {
      newSelected.add(itemKey);
    }
    setSelectedItems(newSelected);
  };

  // 全选当前目录
  const handleSelectAll = () => {
    const newSelected = new Set(selectedItems);
    const allItems = [...directories, ...files];

    allItems.forEach((item) => {
      const itemKey =
        item.relative_path ||
        (item.type === "directory" ? `${currentPath}/${item.name}` : `${currentPath}/${item.name}`);
      newSelected.add(itemKey);
    });

    setSelectedItems(newSelected);
  };

  // 取消全选当前目录
  const handleDeselectAll = () => {
    const newSelected = new Set(selectedItems);
    const allItems = [...directories, ...files];

    allItems.forEach((item) => {
      const itemKey =
        item.relative_path ||
        (item.type === "directory" ? `${currentPath}/${item.name}` : `${currentPath}/${item.name}`);
      newSelected.delete(itemKey);
    });

    setSelectedItems(newSelected);
  };

  // 确认选择
  const handleConfirm = () => {
    const selectedData = Array.from(selectedItems).map((path) => ({
      relative_path: path,
      type: files.some((f) => (f.relative_path || `${currentPath}/${f.name}`) === path) ? "file" : "directory",
    }));

    onConfirm(selectedData);
  };

  // 检查是否选中
  const isSelected = (item) => {
    const itemKey =
      item.relative_path || (item.type === "directory" ? `${currentPath}/${item.name}` : `${currentPath}/${item.name}`);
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
          <Typography variant="body2">当前路径: {currentPath || "(根目录)"}</Typography>
        </div>
        <div className={rootClass.elem("toolbar-actions")}>
          <Button variant="ghost" size="small" onClick={handleSelectAll}>
            全选
          </Button>
          <Button variant="ghost" size="small" onClick={handleDeselectAll}>
            取消全选
          </Button>
          {pathHistory.length > 0 && (
            <Button variant="ghost" size="small" onClick={handleGoBack}>
              返回上级
            </Button>
          )}
        </div>
      </div>

      <div className={rootClass.elem("content")}>
        {loading ? (
          <div className={rootClass.elem("loading")}>加载中...</div>
        ) : (
          <div className={rootClass.elem("file-list")}>
            {/* 目录列表 */}
            {directories.map((dir) => {
              const itemKey = dir.relative_path || `${currentPath}/${dir.name}`;
              const selected = isSelected(dir);
              return (
                <div
                  key={itemKey}
                  className={rootClass.elem("file-item").mod({ selected, directory: true }).toClassName()}
                  onClick={() => handleToggleSelect(dir)}
                  onDoubleClick={() => handleEnterDirectory(dir.name)}
                >
                  <div className={rootClass.elem("file-checkbox")}>
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => handleToggleSelect(dir)}
                      onClick={(e) => e.stopPropagation()}
                    />
                  </div>
                  <div className={rootClass.elem("file-icon")}>📁</div>
                  <div className={rootClass.elem("file-name")}>{dir.name}</div>
                  <div className={rootClass.elem("file-type")}>目录</div>
                </div>
              );
            })}

            {/* 文件列表 */}
            {files.map((file) => {
              const itemKey = file.relative_path || `${currentPath}/${file.name}`;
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
                  <div className={rootClass.elem("file-size")}>{formatFileSize(file.size)}</div>
                </div>
              );
            })}

            {directories.length === 0 && files.length === 0 && (
              <div className={rootClass.elem("empty")}>当前目录为空</div>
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
