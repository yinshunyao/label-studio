/** 卡片网格每页张数预设：pageSize = rows × cols */
export const GRID_LAYOUT_PRESETS = [
  { pageSize: 2, rows: 1, cols: 2 },
  { pageSize: 6, rows: 2, cols: 3 },
  { pageSize: 8, rows: 2, cols: 4 },
  { pageSize: 15, rows: 3, cols: 5 },
  { pageSize: 24, rows: 4, cols: 6 },
];

/**
 * @param {number} rows
 * @param {number} cols
 * @returns {boolean}
 */
export function matchesGridLayoutPreset(rows, cols) {
  return GRID_LAYOUT_PRESETS.some((p) => p.rows === rows && p.cols === cols);
}

/**
 * 从 DataStore 当前列表解析卡片页任务 id（与 GridView 展示一致）。
 * @param {import("../mixins/DataStore/DataStore").DataStoreInstance} [dataStore]
 * @returns {(string|number)[]}
 */
export function getCurrentPageTaskIds(dataStore) {
  return (dataStore?.list ?? []).map((row) => row?.id).filter((id) => id != null);
}

/**
 * @param {import("../stores/Tabs/tab_selected_items").TabSelectedItems} selected
 * @param {(string|number)[]} pageIds
 */
export function toggleSelectCurrentPage(selected, pageIds) {
  if (!selected || !pageIds?.length) return;

  // 页级全选/取消仅使用 included 列表，不与全局 all 模式混用
  if (selected.all) {
    selected.clear();
  }

  const ids = pageIds.filter((id) => id != null);
  const allPageSelected = ids.every((id) => selected.isSelected(id));

  ids.forEach((id) => {
    if (allPageSelected) {
      if (selected.isSelected(id)) selected.toggleItem(id);
    } else if (!selected.isSelected(id)) {
      selected.toggleItem(id);
    }
  });
}

/**
 * @returns {boolean}
 */
export function isTypingFocusTarget() {
  if (typeof document === "undefined") return false;

  const el = document.activeElement;
  if (!el || el === document.body) return false;

  const tag = el.tagName?.toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") return true;
  if (el.isContentEditable) return true;
  return Boolean(el.closest?.('[contenteditable="true"]'));
}
