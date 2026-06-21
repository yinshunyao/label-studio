const MARKDOWN_IMAGE_REF_PATTERN = /!\[([^\]]*)\]\(\<?([^>)]+)\>?\)/g;
const FILES_PREVIEW_MARKER = "/api/data-sources/files/preview";
const LOCAL_PREVIEW_MARKER = "/api/data-sources/local-storage/preview";

function stripWrappers(value) {
  return String(value || "")
    .trim()
    .replace(/^<|>$/g, "");
}

function isPreviewUrl(value) {
  const raw = stripWrappers(value);
  return raw.includes(FILES_PREVIEW_MARKER) || raw.includes(LOCAL_PREVIEW_MARKER);
}

function normalizeToLocalStorageUri(value) {
  let raw = stripWrappers(value);
  if (!raw) return null;

  if (raw.startsWith("local-storage://")) {
    const inner = raw.slice("local-storage://".length);
    if (/^https?:\/?\/?/i.test(inner)) return normalizeToLocalStorageUri(inner);
    return raw;
  }

  if (/^https?:\/?\/?/i.test(raw)) {
    const normalizedHttp = raw.replace(/^http:\/(?!\/)/, "http://").replace(/^https:\/(?!\/)/, "https://");
    try {
      const url = new URL(normalizedHttp, window.location.origin);
      const pathParam = url.searchParams.get("path");
      if (pathParam) return normalizeToLocalStorageUri(decodeURIComponent(pathParam));
    } catch {
      return null;
    }
    return null;
  }

  if (raw.startsWith("/api/")) {
    try {
      const url = new URL(raw, window.location.origin);
      const pathParam = url.searchParams.get("path");
      if (pathParam) return normalizeToLocalStorageUri(decodeURIComponent(pathParam));
    } catch {
      return null;
    }
    return null;
  }

  if (raw.startsWith("data-sources/")) {
    return `local-storage://${raw.replace(/^\/+/, "")}`;
  }

  return null;
}

function markdownBaseDir(fileRef) {
  const localUri = normalizeToLocalStorageUri(fileRef);
  if (!localUri) return "";
  const rel = localUri.replace(/^local-storage:\/\//, "");
  const idx = rel.lastIndexOf("/");
  return idx >= 0 ? rel.slice(0, idx) : "";
}

function resolveMarkdownAssetStoragePath(fileRef, assetPath) {
  const raw = stripWrappers(assetPath);
  if (!raw) return null;

  const normalized = normalizeToLocalStorageUri(raw);
  if (normalized) return normalized;

  if (raw.startsWith("/api/") || /^https?:\/\//i.test(raw)) return null;

  const baseDir = markdownBaseDir(fileRef);
  const joined = baseDir ? `${baseDir}/${raw.replace(/^\/+/, "")}` : raw.replace(/^\/+/, "");
  return joined.startsWith("data-sources/") ? `local-storage://${joined}` : null;
}

export function buildDataSourcePreviewUrl(path, dataSourceId, storageType = "client") {
  const normalized = normalizeToLocalStorageUri(path);
  if (!normalized || !dataSourceId) return path;
  const params = new URLSearchParams({
    path: normalized,
    storage_type: storageType || "client",
    data_source_id: String(dataSourceId),
  });
  return `${FILES_PREVIEW_MARKER}?${params.toString()}`;
}

export function resolveMarkdownImageSrc(src, dataObj) {
  const raw = stripWrappers(src);
  if (!raw) return raw;

  if (isPreviewUrl(raw) && raw.includes(FILES_PREVIEW_MARKER) && !raw.includes("local-storage%3A%2F%2Fhttp")) {
    return raw.startsWith("/") ? raw : `/${raw.replace(/^\/+/, "")}`;
  }

  const dataSourceId =
    dataObj?.text_info_data_source_id ??
    (() => {
      const match = String(dataObj?.data_file || "").match(/data-sources\/(\d+)\//);
      return match ? Number(match[1]) : null;
    })();
  if (!dataSourceId) return raw;

  const storageType = dataObj?.text_info_storage_type || "client";
  const storagePath = resolveMarkdownAssetStoragePath(dataObj?.data_file || "", raw);
  if (!storagePath) return raw;
  return buildDataSourcePreviewUrl(storagePath, dataSourceId, storageType);
}

export function rewriteMarkdownImageUrls(markdown, dataObj) {
  if (!markdown || typeof markdown !== "string") return markdown;
  return markdown.replace(MARKDOWN_IMAGE_REF_PATTERN, (match, alt, asset) => {
    const resolved = resolveMarkdownImageSrc(asset, dataObj);
    if (!resolved || resolved === stripWrappers(asset)) return match;
    return `![${alt}](${resolved})`;
  });
}
