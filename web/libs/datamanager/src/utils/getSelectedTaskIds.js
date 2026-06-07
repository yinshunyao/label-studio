/**
 * 从 DataManager 当前视图的 TabSelectedItems 解析已选子任务 ID 列表。
 * selected 为 MST 模型而非数组，不可直接 .map。
 *
 * @param {import("../stores/AppStore").AppStore} store
 * @returns {number[]}
 */
export function getSelectedTaskIds(store) {
  const view = store?.currentView;
  const selected = view?.selected;
  if (!selected) return [];

  const rawList = selected.list;
  const listIds = rawList?.toJSON ? rawList.toJSON() : Array.isArray(rawList) ? rawList : [];

  if (!selected.all) {
    return listIds.map((id) => Number.parseInt(id, 10)).filter((id) => Number.isFinite(id));
  }

  const excluded = new Set(listIds.map((id) => String(id)));
  const tasks = view.dataStore?.list ?? [];
  return tasks
    .map((t) => t?.id)
    .filter((id) => id != null && !excluded.has(String(id)))
    .map((id) => Number.parseInt(id, 10))
    .filter((id) => Number.isFinite(id));
}
