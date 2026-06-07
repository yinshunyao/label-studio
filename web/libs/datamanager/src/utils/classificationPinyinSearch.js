import { pinyin } from "pinyin-pro";

const searchKeysCache = new Map();

function buildSearchKeys(label) {
  const text = String(label ?? "").trim();
  if (!text) {
    return { text: "", full: "", first: "" };
  }
  const cached = searchKeysCache.get(text);
  if (cached) return cached;

  const full = pinyin(text, { toneType: "none", type: "array" }).join("").toLowerCase();
  const first = pinyin(text, { pattern: "first", toneType: "none", type: "array" }).join("").toLowerCase();
  const keys = { text: text.toLowerCase(), full, first };
  searchKeysCache.set(text, keys);
  return keys;
}

/**
 * 分类标签下拉：支持中文、全拼、拼音首字母匹配。
 * @param {string} label
 * @param {string} query
 */
export function matchClassificationLabel(label, query) {
  const q = String(query ?? "").trim().toLowerCase();
  if (!q) return true;

  const keys = buildSearchKeys(label);
  if (!keys.text) return false;

  return keys.text.includes(q) || keys.full.includes(q) || keys.first.includes(q);
}
