const MAX_PDF_PAGES = 100;
const PDF_RENDER_SCALE = 2;
const PDFJS_VERSION = "4.10.38";
const PDFJS_CDN_BASE = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/legacy/build`;

let pdfjsModulePromise = null;

async function getPdfjs() {
  if (!pdfjsModulePromise) {
    // Load from CDN at runtime — no npm install required.
    pdfjsModulePromise = import(
      /* webpackIgnore: true */
      `${PDFJS_CDN_BASE}/pdf.mjs`
    ).then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = `${PDFJS_CDN_BASE}/pdf.worker.min.mjs`;
      return pdfjs;
    });
  }
  return pdfjsModulePromise;
}

export function isMissingTaskValue(value) {
  if (value === undefined || value === null) return true;
  if (value === "待输入") return true;
  if (typeof value === "string" && value.trim() === "") return true;
  if (Array.isArray(value)) {
    return value.length === 0 || value.every((item) => isMissingTaskValue(item));
  }
  return false;
}

export function resolvePdfUrl(dataObj) {
  if (!dataObj || typeof dataObj !== "object") return null;

  const candidates = [dataObj.pdf, dataObj.data_file];
  for (const candidate of candidates) {
    if (typeof candidate !== "string") continue;
    const normalized = candidate.trim();
    if (!normalized || normalized === "待输入") continue;
    if (/\.pdf($|[?#])/i.test(normalized) || dataObj.text_render_type === "pdf") {
      return normalized;
    }
  }
  return null;
}

export function isPdfTaskData(dataObj) {
  if (!dataObj || typeof dataObj !== "object") return false;
  if (String(dataObj.text_render_type || "").toLowerCase() === "pdf") return true;
  return !!resolvePdfUrl(dataObj);
}

/** Resolve task PDF path to a browser-loadable URL for pdf.js */
export function resolvePdfLoadUrl(url) {
  if (!url || typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed === "待输入") return null;

  if (trimmed.startsWith("data:") || trimmed.startsWith("blob:")) {
    return trimmed;
  }
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("//")) {
    return trimmed;
  }

  const hostname =
    (typeof window !== "undefined" && (window.APP_SETTINGS?.hostname || window.location.origin)) || "";

  if (trimmed.startsWith("local-storage://")) {
    const path = trimmed.slice("local-storage://".length);
    return `${hostname}/api/data-sources/local-storage/preview?path=${encodeURIComponent(path)}`;
  }

  if (trimmed.includes("/api/data-sources/") && trimmed.includes("preview")) {
    return trimmed.startsWith("/") ? `${hostname}${trimmed}` : trimmed;
  }

  if (trimmed.startsWith("/")) {
    return `${hostname}${trimmed}`;
  }

  return `${hostname}/api/data-sources/local-storage/preview?path=${encodeURIComponent(trimmed)}`;
}

export async function renderPdfToPageUrls(pdfUrl, { maxPages = MAX_PDF_PAGES, scale = PDF_RENDER_SCALE } = {}) {
  const loadUrl = resolvePdfLoadUrl(pdfUrl) || pdfUrl;
  if (!loadUrl) return [];

  const pdfjs = await getPdfjs();
  const loadingTask = pdfjs.getDocument({
    url: loadUrl,
    withCredentials: true,
  });
  const pdf = await loadingTask.promise;
  const pageCount = Math.min(pdf.numPages, maxPages);
  const urls = [];

  for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");

    canvas.width = viewport.width;
    canvas.height = viewport.height;

    await page.render({
      canvasContext: context,
      viewport,
    }).promise;

    urls.push(canvas.toDataURL("image/jpeg", 0.92));
  }

  return urls;
}
