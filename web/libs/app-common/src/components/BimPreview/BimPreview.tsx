import { useEffect, useRef, useState } from "react";

import styles from "./BimPreview.module.scss";

type PreviewStatus = "pending" | "uploading" | "converting" | "ready" | "failed" | "cleanup_pending";

interface PreviewAsset {
  asset_id: number;
  data_source_id: number;
  source_path: string;
  status: PreviewStatus;
  progress: number;
  error?: string;
}

interface PreviewInfo {
  asset_id: number;
  file_name: string;
  data_set: Record<string, unknown> & {
    dataSetId: string;
    resourcesAddress: string;
  };
}

interface SystemInfo {
  workerjsPath: string;
  renderWidth: number;
  renderHieght: number;
  commonUrl: string;
  userName: string;
  passWord: string;
  mainWndName: string;
}

interface BlackHoleSdk {
  canvas?: HTMLCanvasElement;
  RealBIMWeb?: unknown;
  RESysInfo: new () => SystemInfo;
  initEngineSys: (info: SystemInfo) => void;
  releaseEngine: (force?: boolean) => void;
  m_re_em_window_width?: number;
  m_re_em_window_height?: number;
  Common?: {
    setUseWebCache?: (enabled: boolean) => void;
    setMaxResMemMB?: (size: number) => void;
    setExpectMaxInstMemMB?: (size: number) => void;
    setExpectMaxInstDrawFaceNum?: (count: number) => void;
    setPageLoadLev?: (level: number) => void;
  };
  Graphics?: {
    setSysUIPanelVisible?: (visible: boolean) => void;
    setSysUIWgtVisible?: (name: string, visible: boolean) => void;
    setGeoCoordVisible?: (visible: boolean) => void;
    setViewCubeVisible?: (visible: boolean) => void;
  };
  Model: {
    loadDataSet: (dataSets: Array<Record<string, unknown>>, resetView: boolean) => void;
    unloadAllDataSet?: () => void;
  };
  Camera?: {
    setCamLocateToDataSet?: (dataSetId: string, mode: number) => void;
    resetCamLocate?: () => void;
  };
}

declare global {
  interface Window {
    APP_SETTINGS?: { hostname?: string };
    BlackHole3D?: BlackHoleSdk;
    CreateBlackHoleWebSDK?: (sdk: Partial<BlackHoleSdk>) => BlackHoleSdk;
  }
}

const SDK_BASE = "/static/blackhole-sdk/1.0.0";
const SDK_SCRIPTS = ["RealBIMWeb.preload.js", "RealBIMWeb.js", "BlackHole3D.js"];
let sdkLoader: Promise<NonNullable<Window["CreateBlackHoleWebSDK"]>> | undefined;

const apiBase = () => (window.APP_SETTINGS?.hostname || window.location.origin).replace(/\/$/, "");

const csrfToken = () => {
  const item = document.cookie.split(";").find((cookie) => cookie.trim().startsWith("csrftoken="));
  return item ? decodeURIComponent(item.trim().slice("csrftoken=".length)) : "";
};

const requestJson = async <T,>(path: string, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set("Accept", "application/json");
  if (init?.body) headers.set("Content-Type", "application/json");
  const csrf = csrfToken();
  if (csrf) headers.set("X-CSRFToken", csrf);
  const response = await fetch(`${apiBase()}${path}`, {
    ...init,
    credentials: "include",
    headers,
  });
  const body = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(body.error || `BIM 预览请求失败（HTTP ${response.status}）`);
  return body;
};

export const prepareBimPreview = (dataSourceId: number | string, sourcePath: string) =>
  requestJson<PreviewAsset>("/api/data-sources/bim-preview/prepare/", {
    method: "POST",
    body: JSON.stringify({ data_source_id: dataSourceId, source_path: sourcePath }),
  });

export const getBimPreviewStatus = (assetId: number) =>
  requestJson<PreviewAsset>(`/api/data-sources/bim-preview/assets/${assetId}/`);

export const getBimPreviewInfo = (assetId: number) =>
  requestJson<PreviewInfo>(`/api/data-sources/bim-preview/assets/${assetId}/info/`);

export const resolveBimPreviewSource = (rawSource: unknown, fallbackDataSourceId: number | string | null = null) => {
  const source = String(rawSource || "").trim();
  if (!source) return null;

  let sourcePath = source;
  let dataSourceId = fallbackDataSourceId == null ? "" : String(fallbackDataSourceId);
  try {
    const parsed = new URL(source, window.location.origin);
    const queryPath = parsed.searchParams.get("path");
    if (queryPath) sourcePath = queryPath;
    dataSourceId = dataSourceId || parsed.searchParams.get("data_source_id") || "";
  } catch {
    // Protocol-style storage paths are intentionally handled below.
  }

  if (!dataSourceId) {
    const match = sourcePath.match(
      /^(?:minio-storage|sftp-storage|ftp-storage):\/\/(\d+)\/|^(?:local-storage:\/\/)?data-sources\/(\d+)\//,
    );
    dataSourceId = match?.[1] || match?.[2] || "";
  }

  return dataSourceId ? { dataSourceId, sourcePath } : null;
};

const loadScript = (src: string) =>
  new Promise<void>((resolve, reject) => {
    const selector = `script[data-blackhole-sdk-src="${src}"]`;
    const existing = document.querySelector<HTMLScriptElement>(selector);
    if (existing?.dataset.loaded === "true") {
      resolve();
      return;
    }
    const script = existing || document.createElement("script");
    const handleLoad = () => {
      script.dataset.loaded = "true";
      resolve();
    };
    const handleError = () => reject(new Error(`黑洞 SDK 加载失败：${src.split("/").pop()}`));
    script.addEventListener("load", handleLoad, { once: true });
    script.addEventListener("error", handleError, { once: true });
    if (!existing) {
      script.src = src;
      script.async = false;
      script.dataset.blackholeSdkSrc = src;
      document.head.appendChild(script);
    }
  });

export const loadBlackHoleSdk = () => {
  if (!sdkLoader) {
    sdkLoader = (async () => {
      for (const fileName of SDK_SCRIPTS) {
        await loadScript(`${SDK_BASE}/${fileName}`);
      }
      if (!window.CreateBlackHoleWebSDK) throw new Error("黑洞 Web SDK 工厂未加载");
      return window.CreateBlackHoleWebSDK;
    })().catch((error) => {
      sdkLoader = undefined;
      throw error;
    });
  }
  return sdkLoader;
};

export interface BimPreviewProps {
  dataSourceId: number | string;
  sourcePath: string;
  height?: number | string;
  className?: string;
}

const stageLabel = (asset?: PreviewAsset) => {
  if (!asset) return "正在准备 BIM 预览";
  if (asset.status === "uploading") return "正在上传模型";
  if (asset.status === "converting" || asset.status === "pending") return "正在解析模型";
  if (asset.status === "ready") return "正在加载模型资源";
  return "BIM 预览处理失败";
};

export const BimPreview = ({ dataSourceId, sourcePath, height = 760, className = "" }: BimPreviewProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [asset, setAsset] = useState<PreviewAsset>();
  const [previewInfo, setPreviewInfo] = useState<PreviewInfo>();
  const [engineProgress, setEngineProgress] = useState(0);
  const [engineReady, setEngineReady] = useState(false);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;

    const finishWhenReady = async (nextAsset: PreviewAsset) => {
      if (nextAsset.status === "failed" || nextAsset.status === "cleanup_pending") {
        throw new Error(nextAsset.error || "BIM 模型处理失败");
      }
      if (nextAsset.status === "ready") {
        const info = await getBimPreviewInfo(nextAsset.asset_id);
        if (!cancelled) setPreviewInfo(info);
        return;
      }
      timer = window.setTimeout(async () => {
        try {
          const status = await getBimPreviewStatus(nextAsset.asset_id);
          if (cancelled) return;
          setAsset(status);
          await finishWhenReady(status);
        } catch (reason) {
          if (!cancelled) setError(reason instanceof Error ? reason.message : "BIM 预览状态查询失败");
        }
      }, 1500);
    };

    const prepare = async () => {
      setAsset(undefined);
      setPreviewInfo(undefined);
      setEngineProgress(0);
      setEngineReady(false);
      setError("");
      try {
        const prepared = await prepareBimPreview(dataSourceId, sourcePath);
        if (cancelled) return;
        setAsset(prepared);
        await finishWhenReady(prepared);
      } catch (reason) {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "BIM 预览准备失败");
      }
    };

    void prepare();
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [dataSourceId, sourcePath, retryKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    const dataSet = previewInfo?.data_set;
    if (!canvas || !container || !dataSet) return;

    let disposed = false;
    let sdk: BlackHoleSdk | undefined;
    let engineInitialized = false;
    let dataSetRequested = false;

    const syncCanvasSize = () => {
      const width = Math.max(1, container.clientWidth);
      const currentHeight = Math.max(1, container.clientHeight);
      canvas.width = width;
      canvas.height = currentHeight;
      if (sdk) {
        sdk.m_re_em_window_width = width;
        sdk.m_re_em_window_height = currentHeight;
      }
    };

    const handleSystemReady = () => {
      if (disposed || engineInitialized) return;
      sdk = window.BlackHole3D;
      if (!sdk) return;
      engineInitialized = true;
      syncCanvasSize();
      const sysInfo = new sdk.RESysInfo();
      sysInfo.workerjsPath = new URL(`${SDK_BASE}/RealBIMWeb_Worker.js`, window.location.origin).href;
      sysInfo.renderWidth = container.clientWidth;
      sysInfo.renderHieght = container.clientHeight;
      sysInfo.commonUrl = "";
      sysInfo.userName = "";
      sysInfo.passWord = "";
      sysInfo.mainWndName = previewInfo.file_name;
      sdk.initEngineSys(sysInfo);
      sdk.Common?.setUseWebCache?.(true);
    };

    const handleEngineCreated = (event: Event) => {
      if (disposed || dataSetRequested) return;
      if ((event as CustomEvent<{ succeed?: boolean }>).detail?.succeed === false) {
        setError("黑洞三维引擎初始化失败");
        return;
      }
      sdk = window.BlackHole3D;
      if (!sdk) return;
      dataSetRequested = true;
      sdk.Graphics?.setSysUIPanelVisible?.(true);
      sdk.Graphics?.setSysUIWgtVisible?.("BuiltIn_Wnd_Logo", false);
      sdk.Graphics?.setGeoCoordVisible?.(true);
      sdk.Graphics?.setViewCubeVisible?.(true);
      // Keep the complete viewDataSetModel object, especially resourcesAddress.
      sdk.Model.loadDataSet([dataSet], true);
      sdk.Common?.setMaxResMemMB?.(5500);
      sdk.Common?.setExpectMaxInstMemMB?.(4500);
      sdk.Common?.setExpectMaxInstDrawFaceNum?.(20_000_000);
      sdk.Common?.setPageLoadLev?.(2);
    };

    const handleLoadProgress = (event: Event) => {
      const progress = (event as CustomEvent<{ progress?: number }>).detail?.progress;
      if (!disposed && typeof progress === "number" && Number.isFinite(progress)) {
        setEngineProgress(Math.min(99, Math.max(0, Math.round(progress))));
      }
    };

    const handleLoadFinish = (event: Event) => {
      if (disposed) return;
      if ((event as CustomEvent<{ succeed?: boolean }>).detail?.succeed === false) {
        setError("黑洞模型资源加载失败，请检查转换结果和资源地址");
        return;
      }
      setEngineProgress(100);
      setEngineReady(true);
      window.setTimeout(() => {
        if (!disposed) {
          sdk?.Camera?.setCamLocateToDataSet?.(String(dataSet.dataSetId), 1);
          canvas.focus();
        }
      }, 200);
    };

    document.addEventListener("RESystemReady", handleSystemReady);
    document.addEventListener("RESystemEngineCreated", handleEngineCreated);
    document.addEventListener("REDataSetLoadProgress", handleLoadProgress);
    document.addEventListener("REDataSetLoadFinish", handleLoadFinish);
    const resizeObserver = new ResizeObserver(syncCanvasSize);
    resizeObserver.observe(container);

    const initialize = async () => {
      try {
        const createSdk = await loadBlackHoleSdk();
        if (disposed) return;
        const currentSdk = window.BlackHole3D || ({} as BlackHoleSdk);
        currentSdk.canvas = canvas;
        sdk = currentSdk;
        if (typeof currentSdk.RealBIMWeb === "undefined") {
          sdk = createSdk(currentSdk);
          window.BlackHole3D = sdk;
        } else {
          handleSystemReady();
        }
      } catch (reason) {
        if (!disposed) setError(reason instanceof Error ? reason.message : "黑洞三维引擎加载失败");
      }
    };

    syncCanvasSize();
    void initialize();
    return () => {
      disposed = true;
      resizeObserver.disconnect();
      document.removeEventListener("RESystemReady", handleSystemReady);
      document.removeEventListener("RESystemEngineCreated", handleEngineCreated);
      document.removeEventListener("REDataSetLoadProgress", handleLoadProgress);
      document.removeEventListener("REDataSetLoadFinish", handleLoadFinish);
      try {
        sdk?.Model.unloadAllDataSet?.();
        sdk?.releaseEngine(true);
      } catch {
        // The SDK can throw when teardown races with WASM initialization.
      }
    };
  }, [previewInfo]);

  const progress = previewInfo ? engineProgress : asset?.progress || 0;
  return (
    <div className={`${styles.root} ${className}`.trim()} style={{ height }} ref={containerRef}>
      <canvas
        aria-label="黑洞 BIM 三维预览画布"
        className={styles.canvas}
        onContextMenu={(event) => event.preventDefault()}
        ref={canvasRef}
        tabIndex={0}
      />
      {!engineReady && !error && (
        <div className={styles.overlay} aria-live="polite">
          <span className={styles.spinner} aria-hidden="true" />
          <strong>{stageLabel(asset)}</strong>
          {progress > 0 && <span>{progress}%</span>}
        </div>
      )}
      {error && (
        <div className={`${styles.overlay} ${styles.error}`} role="alert">
          <strong>BIM 模型预览失败</strong>
          <span>{error}</span>
          <button type="button" onClick={() => setRetryKey((value) => value + 1)}>
            重试
          </button>
        </div>
      )}
      {engineReady && (
        <button className={styles.reset} type="button" onClick={() => window.BlackHole3D?.Camera?.resetCamLocate?.()}>
          适应窗口
        </button>
      )}
    </div>
  );
};
