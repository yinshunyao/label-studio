export const BIM_MODEL_SUFFIXES = [
  "ifc",
  "ifczip",
  "ifcxml",
  "obj",
  "glb",
  "gltf",
  "rvt",
  "rfa",
  "nwd",
  "nwc",
  "fbx",
  "dae",
  "3dm",
  "skp",
];

export const inferSuffixFromSourceUrl = (sourceUrl) => {
  const raw = String(sourceUrl || "").trim();
  if (!raw) return "";

  const direct = raw.match(/\.([a-z0-9]+)(?:$|[?#&])/i);
  if (direct?.[1]) return direct[1].toLowerCase();

  try {
    const parsed = new URL(raw, window.location.origin);
    const encodedPath = parsed.searchParams.get("path") || "";
    if (encodedPath) {
      const decodedPath = decodeURIComponent(encodedPath);
      const fromPath = decodedPath.match(/\.([a-z0-9]+)(?:$|[?#&])/i);
      if (fromPath?.[1]) return fromPath[1].toLowerCase();
    }
  } catch (_err) {
    // ignore URL parse failure
  }

  try {
    const decoded = decodeURIComponent(raw);
    const fallback = decoded.match(/\.([a-z0-9]+)(?:$|[?#&])/i);
    if (fallback?.[1]) return fallback[1].toLowerCase();
  } catch (_err) {
    // ignore decode failure
  }

  return "";
};

export const isBimModelSuffix = (suffix) => BIM_MODEL_SUFFIXES.includes(String(suffix || "").toLowerCase());

export const inferStorageContext = (rawPath, queryStorageType = "", queryDataSourceId = "") => {
  const path = String(rawPath || "").trim();
  if (!path) {
    return {
      path: "",
      storageType: queryStorageType || "local",
      dataSourceId: queryDataSourceId || "",
    };
  }

  const networkPrefixes = [
    { prefix: "minio-storage://", storageType: "minio" },
    { prefix: "sftp-storage://", storageType: "sftp" },
    { prefix: "ftp-storage://", storageType: "ftp" },
  ];

  for (const { prefix, storageType } of networkPrefixes) {
    if (!path.startsWith(prefix)) continue;
    const content = path.slice(prefix.length);
    const slashIndex = content.indexOf("/");
    const inferredId = slashIndex >= 0 ? content.slice(0, slashIndex) : content;
    return {
      path,
      storageType: queryStorageType || storageType,
      dataSourceId: queryDataSourceId || inferredId,
    };
  }

  const normalized = path.replace(/^local-storage:\/\//, "");
  const dataSourceMatch = normalized.match(/^data-sources\/(\d+)\//);
  if (path.startsWith("local-storage://") || dataSourceMatch) {
    return {
      path,
      storageType: queryStorageType || (dataSourceMatch ? "client" : "local"),
      dataSourceId: queryDataSourceId || (dataSourceMatch ? dataSourceMatch[1] : ""),
    };
  }

  return {
    path,
    storageType: queryStorageType || "local",
    dataSourceId: queryDataSourceId || "",
  };
};

export const buildDataSourceFilePreviewApiUrl = ({ path, storageType = "local", dataSourceId = "" } = {}) => {
  if (!path) return "";

  const base = window.APP_SETTINGS?.hostname || window.location.origin;
  const params = new URLSearchParams();
  params.set("path", path);
  if (storageType && storageType !== "local") {
    params.set("storage_type", storageType);
  }
  if (dataSourceId) {
    params.set("data_source_id", String(dataSourceId));
  }
  return `${base}/api/data-sources/files/preview?${params.toString()}`;
};

export const buildBimViewerUrl = (modelSourceUrl) => {
  const resolvedSource = modelSourceUrl || "";
  if (!resolvedSource) return "";

  const hostname = window.APP_SETTINGS?.hostname || window.location.origin;
  const viewerUrl = new URL("/static/bim-viewer/view.html", hostname);
  viewerUrl.searchParams.set("url", resolvedSource);
  viewerUrl.searchParams.set("viewer_version", "20260701_toolbar_fix");
  return viewerUrl.toString();
};

export const buildDataSourcePreviewPageUrl = ({ path, storageType = "local", dataSourceId = "" } = {}) => {
  if (!path) return "";

  const base = window.APP_SETTINGS?.hostname || window.location.origin;
  const params = new URLSearchParams();
  params.set("path", path);
  if (storageType && storageType !== "local") {
    params.set("storage_type", storageType);
  }
  if (dataSourceId) {
    params.set("data_source_id", String(dataSourceId));
  }
  return `${base}/data-sources/preview?${params.toString()}`;
};
