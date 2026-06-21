import camelCase from "lodash/camelCase";

export const formDataToJPO = (formData: FormData) => {
  if (formData instanceof FormData) {
    const entries = formData.entries();

    return Array.from(entries).reduce((res, [key, value]) => {
      return { ...res, [key]: value };
    }, {});
  }

  return formData;
};

/**
 * Hydrate JSON values that are large integers to strings.
 */
export const jsonReviverWithBigInt = (_key: any, value: any, context?: any) => {
  if (typeof value === "number" && context?.source !== undefined && Math.abs(value) > Number.MAX_SAFE_INTEGER) {
    // If the number would overflow the JS number precision, retain it to a string
    // from the original source string.
    // Leaving as a string and not a BigInt to avoid issues with JSON.stringify or other cases downstream.
    return context.source;
  }
  return value;
};
/**
 * Parse a JSON string and convert big integers to strings.
 * We convert only big integers that are still integers within the JSON string
 * to avoid JS number precision issues when displaying them in the UI.
 * This is a workaround for the fact that JSON.parse does not directly support big integers and will
 * immediately convert them to numbers (losing precision).
 *
 * ex. { "id": 12345678901234567890 } => { "id": "12345678901234567890" }
 *     { "id": -12345678901234567890 } => { "id": "-12345678901234567890" }
 *     { "meta": { "id": 12345678901234567890 } } => { "meta": { "id": "12345678901234567890" } }
 *     { "meta": { "id": -12345678901234567890 } } => { "meta": { "id": "-12345678901234567890" } }
 **/
export const parseJson = <T = any>(jsonString: string): T => {
  return JSON.parse(jsonString, jsonReviverWithBigInt) as T;
};

export const objectToMap = <T extends Record<string, any>>(object: T) => {
  return new Map(Object.entries(object ?? {}));
};

export const mapToObject = <T extends Map<any, any>>(map: T) => {
  return Object.fromEntries(map);
};

export const filename = (string: string) => {
  if (string) {
    return (
      string
        .split("/")
        .slice(-1)[0]
        .match(/([^?]+)/g)?.[0] ?? string
    );
  }
};

/**
 * Extract path parameter from data source preview URL
 * @param {string} url - URL string like "/api/data-sources/local-storage/preview/?path=time/ts_data_10.json"
 * @returns {string|null} - Extracted path value or null if not found
 */
export const extractPathFromPreviewURL = (url: string): string | null => {
  if (!url || typeof url !== "string") return null;
  
  try {
    // Handle both absolute and relative URLs
    const urlObj = new URL(url, window.location.origin);
    const pathParam = urlObj.searchParams.get("path");
    return pathParam;
  } catch (e) {
    // If URL parsing fails, try regex extraction as fallback
    const match = url.match(/[?&]path=([^&]+)/);
    if (match) {
      return decodeURIComponent(match[1]);
    }
    return null;
  }
};

/**
 * Extract filename from data_file field value
 * Handles both formats:
 * - local-storage://time/ts_data_1.json -> ts_data_1.json
 * - /api/data-sources/local-storage/preview/?path=time/ts_data_1.json -> ts_data_1.json
 * @param {string} value - data_file field value
 * @returns {string|null} - Extracted filename or null if not found
 */
export const extractFilenameFromDataFile = (value: string): string | null => {
  if (!value || typeof value !== "string") return null;
  
  let path: string | null = null;
  
  // Handle local-storage:// format
  if (value.startsWith("local-storage://")) {
    path = value.replace("local-storage://", "");
  }
  // Handle API URL format
  else if (value.includes("/api/data-sources/local-storage/preview")) {
    path = extractPathFromPreviewURL(value);
  }
  // If it's already a path, use it directly
  else {
    path = value;
  }
  
  if (!path) return null;
  
  // Extract filename from path (last part after /)
  const parts = path.split("/");
  const filename = parts[parts.length - 1]?.split(/[?#]/)[0];

  return filename || null;
};

type TaskLike = { data?: Record<string, unknown> } | null | undefined;

/** Whether task data represents a PDF document (not an image preview). */
export const isTaskPdf = (task: TaskLike): boolean => {
  const data = task?.data;
  if (!data || typeof data !== "object") return false;

  if (data.text_info_converted) return false;

  if (String(data.text_render_type ?? "").toLowerCase() === "pdf") return true;
  if (String(data.file_suffix ?? "").toLowerCase() === "pdf") return true;

  const candidates = [data.pdf, data.data_file, data.image];
  return candidates.some(
    (value) => typeof value === "string" && /\.pdf($|[?#])/i.test(value.trim()),
  );
};

/** Extract display filename for a PDF task from data_file / pdf / image fields. */
export const getTaskPdfFilename = (task: TaskLike, fallbackSrc?: string | null): string | null => {
  const data = task?.data;
  const sources = [
    data?.text_info_converted && typeof data?.pdf === "string" ? data.pdf : null,
    typeof data?.data_file === "string" ? data.data_file : null,
    typeof data?.pdf === "string" ? data.pdf : null,
    typeof data?.image === "string" ? data.image : null,
    fallbackSrc ?? null,
  ];

  for (const src of sources) {
    const name = src ? extractFilenameFromDataFile(src) : null;
    if (name) return name;
  }
  return null;
};


/**
 * Resolve image-like values to a browser-loadable preview URL.
 * Supports local-storage://, local preview API paths, data-sources paths, and plain relative paths.
 */
export const resolveImagePreviewURL = (value: string): string | null => {
  if (!value || typeof value !== "string") return null;

  const trimmed = value.trim();
  if (!trimmed) return null;

  // Already fully qualified URLs
  if (/^https?:\/\//i.test(trimmed) || /^\/\//.test(trimmed)) {
    return trimmed;
  }

  // local-storage://time/a.jpg -> /api/data-sources/local-storage/preview/?path=time%2Fa.jpg
  if (trimmed.startsWith("local-storage://")) {
    const path = trimmed.replace("local-storage://", "");
    return absoluteURL(`/api/data-sources/local-storage/preview/?path=${encodeURIComponent(path)}`);
  }

  // Existing local-storage preview endpoint (relative path)
  if (trimmed.includes("/api/data-sources/local-storage/preview")) {
    return absoluteURL(trimmed);
  }

  // data-sources paths and generic relative paths are treated as local preview paths
  if (trimmed.startsWith("data-sources/") || (!trimmed.startsWith("/") && trimmed.includes("/"))) {
    return absoluteURL(`/api/data-sources/local-storage/preview/?path=${encodeURIComponent(trimmed)}`);
  }

  // Other absolute paths
  if (trimmed.startsWith("/")) {
    return absoluteURL(trimmed);
  }

  return absoluteURL(trimmed);
};
type ImageMode = "original" | "preview" | "minimal";

const applyImageMode = (url: string, imageMode?: ImageMode): string => {
  if (!imageMode || imageMode === "original") return url;
  try {
    const u = new URL(url, window.location.origin);
    if (u.pathname.includes("/api/data-sources/local-storage/preview")) {
      u.searchParams.set("image_mode", imageMode);
      return u.toString();
    }
  } catch {
    return url;
  }
  return url;
};

export const resolveImagePreviewURLWithMode = (
  value: string,
  options?: { imageMode?: ImageMode },
): string | null => {
  const base = resolveImagePreviewURL(value);
  if (!base) return null;
  return applyImageMode(base, options?.imageMode);
};

export const isEmptyString = (value: any) => {
  return typeof value === "string" && value.trim().length === 0;
};

export const isEmptyObject = (value: any) => {
  return (typeof value === "object" && !value) || Object.keys(value).length === 0;
};

export const isEmptyArray = (value: any) => {
  return Array.isArray(value) && value.length === 0;
};

export const isEmpty = (value: any) => {
  return isEmptyString(value) || isEmptyObject(value) || isEmptyArray(value);
};

type CamelCase<S extends string> = S extends `${infer P1}_${infer P2}${infer P3}`
  ? `${Lowercase<P1>}${Uppercase<P2>}${CamelCase<P3>}`
  : Lowercase<S>;

type ObjectToCamel<T> = {
  [K in keyof T as CamelCase<string & K>]: T[K] extends Record<string, any> ? KeysToCamelCase<T[K]> : T[K];
};

type KeysToCamelCase<T> = {
  [K in keyof T as CamelCase<string & K>]: T[K] extends Array<any>
    ? KeysToCamelCase<T[K][number]>[]
    : ObjectToCamel<T[K]>;
};

export const camelizeKeys = <T extends AnyObject>(source: T): KeysToCamelCase<T> => {
  type Pair = [string, unknown];

  const split = Object.entries(source);

  const pairs: Pair[] = split.map<Pair>(([key, value]) => {
    if (Object.prototype.toString.call(value) === "[object Object]") {
      return [camelCase(key), camelizeKeys(value as T)];
    }

    return [camelCase(key), value];
  });

  return Object.fromEntries(pairs) as KeysToCamelCase<T>;
};

export const hasProperties = (obj: AnyObject, properties: string[], all?: boolean) => {
  if (!isDefined(obj)) return false;

  return all
    ? properties.reduce((res, prop) => {
        return res && Object.prototype.hasOwnProperty.call(obj, prop);
      }, true)
    : properties.findIndex((prop) => {
        return Object.prototype.hasOwnProperty.call(obj, prop);
      }) >= 0;
};

export const objectClean = <T extends AnyObject>(source: T) => {
  const cleanObject: [keyof T, unknown][] = Object.entries(source).reduce<[keyof T, unknown][]>((res, [key, value]) => {
    const valueIsDefined = isDefined(value) && !isEmptyString(value);

    if (!valueIsDefined) {
      return res;
    }

    if (Object.prototype.toString.call(value) === "[object Object]") {
      return [...res, [key, objectClean(value as AnyObject)]];
    }
    return [...res, [key, value]];
  }, []);

  return Object.fromEntries(cleanObject) as T;
};

export const clamp = (value: number, min: number, max: number) => {
  return Math.max(min, Math.min(value, max));
};

export const absoluteURL = (path = "") => {
  if (path.match(/^https?/) || path.match(/^\/\//)) {
    return path;
  }
  return [APP_SETTINGS.hostname.replace(/([/]+)$/, ""), path.replace(/^([/]+)/, "")].join("/");
};

export const isDefined = <T>(value?: T): value is NonNullable<T> => {
  return value !== null && value !== undefined;
};
