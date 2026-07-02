import { useEffect, useRef, useState } from "react";
import { Typography } from "@humansignal/ui";
import { cn } from "../../utils/bem";
import {
  buildBimViewerUrl,
  buildDataSourceFilePreviewApiUrl,
  inferStorageContext,
  inferSuffixFromSourceUrl,
  isBimModelSuffix,
} from "./filePreviewUtils";
import "./FilePreview.scss";

const rootClass = cn("file-preview");
const POINT_CLOUD_SUFFIXES = ["xyz", "pts", "ply", "pcd", "las", "laz"];
const XYZ_LIKE_SUFFIXES = ["xyz", "pts"];
const PLY_SUFFIX = "ply";
const MAX_RENDER_POINTS = 200000;
let potreeModulePromise = null;

const getQueryParam = (name) => {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get(name) || "";
};

const loadPotreeModule = async () => {
  if (!potreeModulePromise) {
    potreeModulePromise = import("@cognite/potree-core").catch(() => null);
  }
  return potreeModulePromise;
};

const loadThreeModules = async (needPLY) => {
  const [THREE, orbitControlsModule, plyLoaderModule] = await Promise.all([
    import("three"),
    import("three/examples/jsm/controls/OrbitControls.js"),
    needPLY ? import("three/examples/jsm/loaders/PLYLoader.js") : Promise.resolve(null),
  ]);

  THREE.OrbitControls = orbitControlsModule?.OrbitControls;
  if (needPLY) {
    THREE.PLYLoader = plyLoaderModule?.PLYLoader;
  }
  return THREE;
};

const parseXYZText = (text) => {
  const lines = String(text || "").split(/\r?\n/);
  const points = [];
  let parsed = 0;
  let skipped = 0;

  for (const line of lines) {
    const row = line.trim();
    if (!row) continue;
    const parts = row.replaceAll(",", " ").split(/\s+/);
    if (parts.length < 3) {
      skipped += 1;
      continue;
    }
    const x = Number(parts[0]);
    const y = Number(parts[1]);
    const z = Number(parts[2]);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      skipped += 1;
      continue;
    }
    points.push(x, y, z);
    parsed += 1;
    if (parsed >= MAX_RENDER_POINTS) break;
  }

  return {
    positions: new Float32Array(points),
    parsedPoints: parsed,
    skippedLines: skipped,
    truncated: parsed >= MAX_RENDER_POINTS,
  };
};

export const FilePreview = () => {
  // 从 URL 查询参数获取文件路径
  const getPathFromURL = () => {
    if (typeof window === "undefined") return null;
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get("path");
  };

  const [path] = useState(() => getPathFromURL());
  const [queryStorageType] = useState(() => getQueryParam("storage_type"));
  const [queryDataSourceId] = useState(() => getQueryParam("data_source_id"));
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pointCloudMeta, setPointCloudMeta] = useState(null);
  const [pointCloudState, setPointCloudState] = useState({
    loading: false,
    error: "",
    parsedPoints: 0,
    truncated: false,
  });
  const pointCloudContainerRef = useRef(null);
  const pointCloudCleanupRef = useRef(() => {});
  const storageContext = inferStorageContext(path, queryStorageType, queryDataSourceId);
  const normalizedSuffix = inferSuffixFromSourceUrl(path);
  const isBimModelFile = isBimModelSuffix(normalizedSuffix);
  const isVideoFile = ["mp4", "webm", "avi", "mov", "mkv", "m4v", "wmv", "flv"].includes(normalizedSuffix);
  const isPointCloudFile = POINT_CLOUD_SUFFIXES.includes(normalizedSuffix);
  const isXYZLike = XYZ_LIKE_SUFFIXES.includes(normalizedSuffix);
  const isPLY = normalizedSuffix === PLY_SUFFIX;
  const previewUrl = path
    ? buildDataSourceFilePreviewApiUrl({
        path: storageContext.path,
        storageType: storageContext.storageType,
        dataSourceId: storageContext.dataSourceId,
      })
    : "";
  const bimViewerUrl = isBimModelFile ? buildBimViewerUrl(previewUrl) : "";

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

  useEffect(() => {
    if (!path || !isPointCloudFile) return;

    let cancelled = false;

    const loadPointCloudMeta = async () => {
      try {
        setLoading(true);
        setError(null);
        const base = window.APP_SETTINGS?.hostname || window.location.origin;
        const url = `${base}/api/data-sources/files/point-cloud-meta?path=${encodeURIComponent(path)}`;
        const response = await fetch(url, { credentials: "include" });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || data?.success === false) {
          throw new Error(data?.error || "点云元数据加载失败");
        }
        if (!cancelled) {
          setPointCloudMeta(data);
          setLoading(false);
        }
      } catch (e) {
        if (!cancelled) {
          setLoading(false);
          setError(e?.message || "点云元数据加载失败");
        }
      }
    };

    loadPointCloudMeta();
    return () => {
      cancelled = true;
    };
  }, [path, isPointCloudFile]);

  useEffect(() => {
    if (!isPointCloudFile || (!isXYZLike && !isPLY) || !path) return;
    if (!pointCloudMeta || loading || error) return;

    let disposed = false;
    let animationFrame = null;
    let resizeObserver = null;

    const cleanup = () => {
      if (animationFrame) cancelAnimationFrame(animationFrame);
      if (resizeObserver) resizeObserver.disconnect();
      pointCloudCleanupRef.current?.();
      pointCloudCleanupRef.current = () => {};
    };

    const renderPointCloud = async () => {
      try {
        setPointCloudState({ loading: true, error: "", parsedPoints: 0, truncated: false });
        pointCloudCleanupRef.current?.();

        await loadPotreeModule();
        const THREE = await loadThreeModules(isPLY);

        if (disposed) return;
        if (!THREE || !THREE.OrbitControls) {
          throw new Error("three.js 加载失败");
        }

        const response = await fetch(previewUrl, { credentials: "include" });
        if (!response.ok) {
          throw new Error("点云文件读取失败");
        }
        if (disposed) return;

        const container = pointCloudContainerRef.current;
        if (!container) return;

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x111827);

        const width = Math.max(container.clientWidth || 0, 320);
        const height = Math.max(container.clientHeight || 0, 320);
        const camera = new THREE.PerspectiveCamera(60, width / height, 0.01, 100000);

        const renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height);
        container.innerHTML = "";
        container.appendChild(renderer.domElement);

        let parsedPoints = 0;
        let truncated = false;
        let geometry = null;
        if (isXYZLike) {
          const rawText = await response.text();
          const parsed = parseXYZText(rawText);
          if (!parsed.parsedPoints) {
            throw new Error("未解析到有效点坐标");
          }
          geometry = new THREE.BufferGeometry();
          geometry.setAttribute("position", new THREE.BufferAttribute(parsed.positions, 3));
          parsedPoints = parsed.parsedPoints;
          truncated = parsed.truncated;
        } else if (isPLY) {
          const buffer = await response.arrayBuffer();
          const loader = new THREE.PLYLoader();
          geometry = loader.parse(buffer);
          parsedPoints = geometry?.getAttribute?.("position")?.count || 0;
          if (!parsedPoints) {
            throw new Error("PLY 文件未解析到点");
          }
        }
        if (!geometry) throw new Error("点云几何体初始化失败");
        geometry.computeBoundingBox();
        const bbox = geometry.boundingBox;
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        bbox.getSize(size);
        bbox.getCenter(center);

        const material = new THREE.PointsMaterial({
          size: Math.max(size.length() / 600, 0.02),
          color: 0x60a5fa,
          sizeAttenuation: true,
        });
        const points = new THREE.Points(geometry, material);
        scene.add(points);

        const axes = new THREE.AxesHelper(Math.max(size.length() * 0.25, 1));
        scene.add(axes);

        const controls = new THREE.OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.target.copy(center);
        const distance = Math.max(size.length() * 1.5, 5);
        camera.position.set(center.x + distance, center.y + distance, center.z + distance);
        camera.lookAt(center);
        controls.update();

        const onResize = () => {
          const nextWidth = Math.max(container.clientWidth || 0, 320);
          const nextHeight = Math.max(container.clientHeight || 0, 320);
          camera.aspect = nextWidth / nextHeight;
          camera.updateProjectionMatrix();
          renderer.setSize(nextWidth, nextHeight);
        };

        resizeObserver = new ResizeObserver(onResize);
        resizeObserver.observe(container);

        const animate = () => {
          if (disposed) return;
          controls.update();
          renderer.render(scene, camera);
          animationFrame = requestAnimationFrame(animate);
        };
        animate();

        pointCloudCleanupRef.current = () => {
          controls.dispose();
          geometry.dispose();
          material.dispose();
          renderer.dispose();
          container.innerHTML = "";
        };

        setPointCloudState({
          loading: false,
          error: "",
          parsedPoints,
          truncated,
        });
      } catch (e) {
        if (!disposed) {
          setPointCloudState({
            loading: false,
            error: e?.message || "点云渲染失败",
            parsedPoints: 0,
            truncated: false,
          });
        }
      }
    };

    renderPointCloud();

    return () => {
      disposed = true;
      cleanup();
    };
  }, [isPointCloudFile, isXYZLike, isPLY, path, pointCloudMeta, loading, error, previewUrl]);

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

  const handlePreviewLoad = () => {
    setLoading(false);
    setError(null);
  };

  const handlePreviewError = () => {
    setLoading(false);
    if (isBimModelFile) {
      setError("BIM 模型加载失败");
      return;
    }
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
        {isPointCloudFile ? (
          <div className={rootClass.elem("point-cloud")} style={{ display: loading || error ? "none" : "block" }}>
            <Typography variant="body1" style={{ marginBottom: 12 }}>
              点云预览：已接入 Potree 迁移适配层，当前对 xyz/pts/ply 提供 3D 渲染与交互。
            </Typography>
            {pointCloudMeta && (
              <div>
                <Typography variant="body2">文件名：{pointCloudMeta.file_name || "-"}</Typography>
                <Typography variant="body2">格式：{pointCloudMeta.suffix || "-"}</Typography>
                <Typography variant="body2">大小：{pointCloudMeta.size_bytes || 0} bytes</Typography>
                <Typography variant="body2">
                  估算点数：{pointCloudMeta.estimated_points ?? "-"}
                </Typography>
                <Typography variant="body2">
                  边界框：
                  {pointCloudMeta.bounds
                    ? `[${pointCloudMeta.bounds.min?.join(", ")}] ~ [${pointCloudMeta.bounds.max?.join(", ")}]`
                    : "-"}
                </Typography>
                {Array.isArray(pointCloudMeta.warnings) && pointCloudMeta.warnings.length > 0 && (
                  <Typography variant="body2" style={{ marginTop: 8 }}>
                    提示：{pointCloudMeta.warnings.join("；")}
                  </Typography>
                )}
              </div>
            )}
            {isXYZLike || isPLY ? (
              <div style={{ marginTop: 12 }}>
                {pointCloudState.loading && <Typography variant="body2">3D 场景加载中...</Typography>}
                {pointCloudState.error && (
                  <Typography variant="body2" style={{ color: "#d93025" }}>
                    {pointCloudState.error}
                  </Typography>
                )}
                {!pointCloudState.loading && !pointCloudState.error && (
                  <Typography variant="body2" style={{ marginBottom: 8 }}>
                    已渲染 {pointCloudState.parsedPoints} 个点
                    {pointCloudState.truncated ? `（超过 ${MAX_RENDER_POINTS} 已截断）` : ""}
                  </Typography>
                )}
                <div
                  ref={pointCloudContainerRef}
                  style={{
                    width: "100%",
                    height: 520,
                    borderRadius: 8,
                    border: "1px solid #e5e7eb",
                    overflow: "hidden",
                    background: "#111827",
                  }}
                />
              </div>
            ) : (
              <Typography variant="body2" style={{ marginTop: 12 }}>
                当前格式 `{normalizedSuffix}` 暂未接入 Potree 渲染链路，当前仅提供元数据预览。
              </Typography>
            )}
          </div>
        ) : isBimModelFile ? (
          <iframe
            src={bimViewerUrl}
            title="BIM 模型预览"
            onLoad={handlePreviewLoad}
            className={rootClass.elem("bim-viewer")}
            style={{
              display: loading || error ? "none" : "block",
              width: "100%",
              height: "760px",
              border: "1px solid #e5e7eb",
              borderRadius: 8,
              background: "#0f172a",
            }}
          />
        ) : isVideoFile ? (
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
