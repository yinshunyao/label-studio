/**
 * 解析当前登录用户角色（数据管理/卡片视图与工具栏共用）。
 * 优先级：显式传入 > DataManager SDK.role > APP_SETTINGS.user
 */

function normalizeRoleCode(raw) {
  if (raw == null || raw === "") return "";
  if (typeof raw === "object") {
    const code = raw.code ?? raw.role_code ?? raw.role;
    return normalizeRoleCode(code);
  }
  const s = String(raw).trim().toLowerCase();
  if (s === "an") return "annotator";
  if (s === "qc") return "quality_inspector";
  if (s.includes("标注")) return "annotator";
  if (s.includes("质检")) return "quality_inspector";
  if (s.includes("审核") && !s.includes("复核")) return "reviewer";
  return s;
}

/**
 * @param {string|object} [explicitOrStore] 角色字符串，或 inject 的 `{ store }`（读取 SDK.role）
 * @returns {string}
 */
export function getUserRoleCode(explicitOrStore) {
  if (typeof explicitOrStore === "string") {
    return normalizeRoleCode(explicitOrStore);
  }

  const store =
    explicitOrStore && typeof explicitOrStore === "object" && "store" in explicitOrStore
      ? explicitOrStore.store
      : null;
  const sdkRole = store?.SDK?.role;
  if (sdkRole) return normalizeRoleCode(sdkRole);

  if (typeof window === "undefined") return "";
  const u = window.APP_SETTINGS?.user;
  if (!u) return "";
  return normalizeRoleCode(u.role_code ?? u.role);
}

/**
 * @param {string|object} [explicitOrStore]
 */
export function isAnnotatorRole(explicitOrStore) {
  return getUserRoleCode(explicitOrStore) === "annotator";
}

export function isQualityInspectorRole(explicitOrStore) {
  const code = getUserRoleCode(explicitOrStore);
  return code === "quality_inspector" || code === "quality_checker";
}
