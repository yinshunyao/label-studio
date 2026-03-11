import { useEffect, useState } from "react";
import { Typography } from "@humansignal/ui";
import { cn } from "../../utils/bem";
import "./FilePreview.scss";

const rootClass = cn("file-preview");

export const FilePreview = () => {
  // 从 URL 查询参数获取文件路径
  const getPathFromURL = () => {
    if (typeof window === "undefined") return null;
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get("path");
  };

  const [path] = useState(() => getPathFromURL());
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const normalizedSuffix = String(path || "")
    .split("?")[0]
    .toLowerCase()
    .match(/\.([a-z0-9]+)$/)?.[1] || "";
  const isVideoFile = ["mp4", "webm", "avi", "mov", "mkv", "m4v", "wmv", "flv"].includes(normalizedSuffix);

  useEffect(() => {
    // 设置页面标题
    document.title = "预览";

    // 设置favicon（如果有的话）
    const link = document.querySelector("link[rel~='icon']") || document.createElement("link");
    link.rel = "icon";
    link.href = "/static/images/favicon.ico"; // 使用默认图标
    if (!document.querySelector("link[rel~='icon']")) {
      document.getElementsByTagName("head")[0].appendChild(link);
    }
  }, []);

  if (!path) {
    return (
      <div className={rootClass}>
        <div className={rootClass.elem("error")}>
          <Typography variant="h4">预览</Typography>
          <Typography variant="body1">缺少文件路径参数</Typography>
        </div>
      </div>
    );
  }

  const previewUrl = `${window.APP_SETTINGS?.hostname || window.location.origin}/api/data-sources/local-storage/preview?path=${encodeURIComponent(path)}`;

  const handlePreviewLoad = () => {
    setLoading(false);
    setError(null);
  };

  const handlePreviewError = () => {
    setLoading(false);
    setError(isVideoFile ? "视频加载失败" : "图片加载失败");
  };

  return (
    <div className={rootClass}>
      <div className={rootClass.elem("header")}>
        <Typography variant="h4">预览</Typography>
      </div>
      <div className={rootClass.elem("content")}>
        {loading && (
          <div className={rootClass.elem("loading")}>
            <Typography variant="body1">加载中...</Typography>
          </div>
        )}
        {error && (
          <div className={rootClass.elem("error")}>
            <Typography variant="body1">{error}</Typography>
          </div>
        )}
        {isVideoFile ? (
          <video
            src={previewUrl}
            controls
            preload="metadata"
            onLoadedData={handlePreviewLoad}
            onError={handlePreviewError}
            className={rootClass.elem("video")}
            style={{ display: loading || error ? "none" : "block" }}
          />
        ) : (
          <img
            src={previewUrl}
            alt="预览"
            onLoad={handlePreviewLoad}
            onError={handlePreviewError}
            className={rootClass.elem("image")}
            style={{ display: loading || error ? "none" : "block" }}
          />
        )}
      </div>
    </div>
  );
};

FilePreview.path = "/data-sources/preview";
FilePreview.exact = true;
FilePreview.title = "预览";
