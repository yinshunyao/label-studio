/**
 * 卡片视图服务端分页：pageSize = 行 × 列，与 GridView / tab.gridPage 对齐。
 * @param {{ gridHeight?: number, gridWidth?: number }} view
 */
export function getGridPageSize(view) {
  return Math.max(1, (view?.gridHeight ?? 1) * (view?.gridWidth ?? 1));
}

/**
 * @param {import("../stores/Tabs/tab").Tab} view
 * @param {import("../mixins/DataStore/DataStore").DataStoreInstance} dataStore
 * @param {{ page?: number, interaction?: string, reload?: boolean }} [options]
 */
export function fetchGridPage(view, dataStore, { page, interaction = "grid-page", reload = false } = {}) {
  if (!view || !dataStore?.fetch) return Promise.resolve();

  const pageNumber = page ?? view.gridPage ?? 1;
  const pageSize = getGridPageSize(view);
  const forceReload = reload || interaction === "refresh";

  return dataStore.fetch({ pageNumber, pageSize, interaction, reload: forceReload });
}
