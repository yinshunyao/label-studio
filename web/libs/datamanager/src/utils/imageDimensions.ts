import { resolveImagePreviewURL } from "./helpers";

export type ImagePixelSize = { width: number; height: number };

const sizeCache = new Map<string, ImagePixelSize | null>();

const previewApiPath = "/api/data-sources/local-storage/preview";

export const formatImagePixelSize = (width: number, height: number): string => `${width} × ${height}`;

const buildDimensionsApiUrl = (previewUrl: string): string | null => {
  try {
    const url = new URL(previewUrl, window.location.origin);
    if (!url.pathname.includes(previewApiPath)) return null;
    url.searchParams.delete("image_mode");
    url.searchParams.set("image_dimensions", "1");
    return url.toString();
  } catch {
    return null;
  }
};

const usesPreviewVariant = (url: string): boolean => {
  try {
    const mode = new URL(url, window.location.origin).searchParams.get("image_mode");
    return mode === "preview" || mode === "minimal";
  } catch {
    return false;
  }
};

export const fetchLocalImagePixelSize = async (imageSrc: string): Promise<ImagePixelSize | null> => {
  const base = resolveImagePreviewURL(imageSrc);
  if (!base) return null;

  const apiUrl = buildDimensionsApiUrl(base);
  if (!apiUrl) return null;

  if (sizeCache.has(apiUrl)) {
    return sizeCache.get(apiUrl) ?? null;
  }

  try {
    const res = await fetch(apiUrl, { credentials: "include" });
    if (!res.ok) {
      sizeCache.set(apiUrl, null);
      return null;
    }
    const data = (await res.json()) as { width?: number; height?: number };
    const width = Number(data?.width);
    const height = Number(data?.height);
    if (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) {
      const size = { width: Math.round(width), height: Math.round(height) };
      sizeCache.set(apiUrl, size);
      return size;
    }
  } catch {
    // ignore
  }

  sizeCache.set(apiUrl, null);
  return null;
};

/** Resolve original pixel size for card overlay; prefers lightweight API for local-storage images. */
export const resolveImagePixelDimensions = async (
  imageSrc: string,
  loadedNatural?: { width: number; height: number } | null,
): Promise<ImagePixelSize | null> => {
  const fromApi = await fetchLocalImagePixelSize(imageSrc);
  if (fromApi) return fromApi;

  if (loadedNatural && loadedNatural.width > 0 && loadedNatural.height > 0 && !usesPreviewVariant(imageSrc)) {
    return {
      width: Math.round(loadedNatural.width),
      height: Math.round(loadedNatural.height),
    };
  }

  return null;
};
