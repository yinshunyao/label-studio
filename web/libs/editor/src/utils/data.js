import { escapeHtml, isString } from "./utilities";
import get from "lodash/get";

/**
 * Extract path parameter from data source preview URL
 * @param {string} url - URL string like "/api/data-sources/local-storage/preview/?path=time/ts_data_10.json"
 * @returns {string|null} - Extracted path value or null if not found
 */
const extractPathFromPreviewURL = (url) => {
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
 * Simple way to retrieve linked data in `value` param from task
 * Works only for prefixed values ($image); non-prefixed values left as is
 * It's possible to add some text which will be left untouched; that's useful for
 * visual Text tags to display some additional info ("Title: $title")
 * @param {string} value param
 * @param {object} task
 */
export const parseValue = (value, task) => {
  const reVar = /\$[\w[\].{}]+/gi;

  if (!value) return "";

  // value can refer to structures, not only texts, so just replace wouldn't be enough
  if (value.match(reVar)?.[0] === value) {
    const result = get(task, value.slice(1));
    // 如果数据未定义，返回"待输入"而不是空字符串
    if (result === undefined || result === null) return "待输入";
    
    // If result is a data source preview URL, extract and return the path parameter
    if (typeof result === "string" && result.includes("/api/data-sources/local-storage/preview")) {
      const path = extractPathFromPreviewURL(result);
      if (path) {
        return path;
      }
    }
    
    return result;
  }

  return value.replace(reVar, (v) => {
    const result = get(task, v.slice(1));
    // 如果数据未定义，返回"待输入"而不是空字符串
    if (result === undefined || result === null) return "待输入";
    
    // If result is a data source preview URL, extract and return the path parameter
    if (typeof result === "string" && result.includes("/api/data-sources/local-storage/preview")) {
      const path = extractPathFromPreviewURL(result);
      if (path) {
        return path;
      }
    }
    
    return result;
  });
};

/**
 * Parse CSV
 * Accepts only numbers as a data
 * Returns hash with names (or indexed hash for headless csv) as a keys
 * and arrays of numbers as a values
 * @param {string} text
 * @returns {{ [string]: number[] }}
 */
export const parseCSV = (text, separator = "auto") => {
  // @todo iterate over newlines for better performance
  const lines = text.split("\n");
  let names;

  if (separator !== "auto" && !lines[0].includes(separator)) {
    throw new Error([`Cannot find provided separator "${separator}".`, `Row 1: ${lines[0]}`].join("\n"));
  }

  // detect separator (2nd line is definitely with data)
  if (separator === "auto" && lines.length > 1) {
    const candidates = lines[1].trim().match(/[,;\s\t]/g);

    if (!candidates.length) throw new Error("No separators found");
    if (candidates.some((c) => c !== candidates[0])) {
      const list = Array.from(new Set(candidates))
        .map(escapeHtml)
        .map((s) => `"${s}"`)
        .join(", ");

      throw new Error(
        [
          `More than one possible separator found: ${list}`,
          'You can provide correct one with <Timeseries sep=",">',
        ].join("\n"),
      );
    }
    separator = candidates[0];
    if (lines[0].split(separator).length !== lines[1].split(separator).length)
      throw new Error(
        [
          "Different amount of elements in rows.",
          `Row 1: ${lines[0]}`,
          `Row 2: ${lines[1]}`,
          `Guessed separator: ${separator}`,
          'You can provide correct one with <Timeseries sep=",">',
        ].join("\n"),
      );
  }

  const re = new RegExp(
    [
      '"(?:""|[^"])*"', // quoted text with possible quoted quotes inside it ("not a ""value""")
      `[^"${separator}]+`, // usual value, no quotes, between separators
      `(?=${separator}(?:${separator}|$))`, // empty value in the middle or at the end of string
      `^(?=${separator})`, // empty value at the start of the string
    ].join("|"),
    "g",
  );
  const split = (text) => text.trim().match(re);

  // detect header; if it is omitted, use indices as a header names
  names = split(lines[0]);
  const secondLine = split(lines[1]);
  // assume that we have at least one column with numbers
  // and name of this column is not number :)
  // so we have different types for values in first and second rows

  if (!names.every((n, i) => isNaN(n) === isNaN(secondLine[i]))) {
    lines.shift();
    names = names.map((n) => n.toLowerCase());
  } else {
    names = names.map((_, i) => String(i));
  }

  const result = {};

  for (const name of names) result[name] = [];

  if (names.length !== split(lines[0]).length) {
    throw new Error(
      [
        "Column names count differs from data columns count.",
        `Columns: ${names.join(", ")};`,
        `Data: ${lines[0]};`,
        `Separator: "${separator}".`,
      ].join("\n"),
    );
  }

  let row;
  let i;

  for (const line of lines) {
    // skip empty lines including the last line
    if (!line.trim()) continue;
    row = split(line);
    for (i = 0; i < row.length; i++) {
      const val = +row[i];

      result[names[i]].push(isNaN(val) ? row[i] : val);
    }
  }

  return [result, names];
};

/**
 * Internal helper to check if string is JSON
 * @param {string} value
 * @returns {object|false}
 */
export const tryToParseJSON = (value) => {
  if (isString(value) && value[0] === "{") {
    try {
      return JSON.parse(value);
    } catch (e) {
      // somthing went wrong
    }
  }

  return false;
};

/**
 * Parse value type
 * Accept value type as a parameter
 * Returns type, seperator and options object by analyzing valueType
 */
export const parseTypeAndOption = (valueType) => {
  const [, type, sep] = valueType.match(/^(\w+)(.)?/) ?? [];
  const options = {};

  if (sep) {
    const pairs = valueType.split(sep).slice(1);

    pairs.forEach((pair) => {
      const [k, v] = pair.split("=", 2);

      options[k] = v ?? true; // options without values are `true`
    });
  }

  return { type, sep, options };
};

/**
 * Extract all $ variables from label config template
 * @param {string} labelConfig - Label configuration XML string
 * @returns {Set<string>} - Set of variable names (without $ prefix)
 */
export const extractTemplateVariables = (labelConfig) => {
  const variables = new Set();

  if (!labelConfig) {
    return variables;
  }

  try {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(labelConfig, "text/xml");

    // Find all tags with value attributes
    const tagsWithValue = xmlDoc.querySelectorAll("[value]");

    tagsWithValue.forEach((tag) => {
      const valueAttr = tag.getAttribute("value");
      if (valueAttr) {
        // Extract all $variable patterns
        const matches = valueAttr.match(/\$(\w+)/g);
        if (matches) {
          matches.forEach((match) => {
            variables.add(match.substring(1)); // Remove $ prefix
          });
        }
      }
    });
  } catch (e) {
    console.warn("Failed to parse label config for variables:", e);
  }

  return variables;
};

/**
 * Expand JSON file fields from API URLs
 * When a field value is an API URL pointing to a JSON file (e.g., /api/data-sources/local-storage/preview/?path=xxx.json),
 * fetch the JSON content and extract all fields needed by template variables into the task data.
 *
 * @param {object} taskData - Task data object
 * @param {string} labelConfig - Label configuration XML string (optional, for extracting template variables)
 * @returns {Promise<object>} - Task data with expanded JSON fields
 */
export const expandJsonFileFields = async (taskData, labelConfig) => {
  if (!taskData || typeof taskData !== "object") {
    return taskData;
  }

  const data = { ...taskData };

  // Extract all template variables (e.g., $nid, $max_depth, $ts_data)
  const templateVariables = extractTemplateVariables(labelConfig);

  // Find fields that need to be expanded (those pointing to JSON files and needed by template)
  const jsonFields = new Set();

  // First, identify which fields in task data are JSON file URLs
  for (const [fieldName, fieldValue] of Object.entries(data)) {
    if (typeof fieldValue === "string" && fieldValue.includes("/api/data-sources/local-storage/preview")) {
      try {
        const urlObj = new URL(fieldValue, window.location.origin);
        const pathParam = urlObj.searchParams.get("path");

        if (pathParam && pathParam.endsWith(".json")) {
          jsonFields.add(fieldName);
        }
      } catch (e) {
        // Invalid URL, skip
      }
    }
  }

  // Process each JSON field URL - collect all JSON contents first
  const expandPromises = [];
  for (const fieldName of jsonFields) {
    const fieldValue = data[fieldName];

    try {
      const urlObj = new URL(fieldValue, window.location.origin);
      const pathParam = urlObj.searchParams.get("path");

      if (pathParam && pathParam.endsWith(".json")) {
        // Fetch JSON file content
        const expandPromise = fetch(fieldValue)
          .then((response) => {
            if (response.ok) {
              return response.json();
            }
            return null;
          })
          .then((jsonContent) => {
            return { fieldName, jsonContent };
          })
          .catch((e) => {
            console.warn(`Failed to expand JSON field ${fieldName} from URL ${fieldValue}:`, e);
            return { fieldName, jsonContent: null };
          });

        expandPromises.push(expandPromise);
      }
    } catch (e) {
      console.warn(`Invalid URL for field ${fieldName}:`, e);
    }
  }

  // Wait for all expansions to complete and merge results
  if (expandPromises.length > 0) {
    const results = await Promise.all(expandPromises);

    // Merge all JSON contents into data
    for (const { fieldName, jsonContent } of results) {
      if (jsonContent && typeof jsonContent === "object") {
        // Extract all fields from JSON that are needed by template variables
        // or are the field itself (e.g., ts_data)
        for (const [key, value] of Object.entries(jsonContent)) {
          // Add field if:
          // 1. It's needed by a template variable (e.g., nid, max_depth)
          // 2. It's the field name itself (e.g., ts_data)
          // 3. It doesn't exist in data yet
          if (templateVariables.has(key) || key === fieldName || !(key in data)) {
            data[key] = value;
          }
        }

        // If the field name exists in JSON, update it with the actual JSON object
        if (fieldName in jsonContent) {
          data[fieldName] = jsonContent[fieldName];
        }
      }
    }
  }

  return data;
};
