/**
 * 用户角色权限管理
 * 根据用户角色控制菜单和页面访问权限
 */

// 角色代码定义（必须与后端角色表 code 字段一致）
export const ROLE_CODES = {
  ADMIN: "admin",
  SUPER_ADMIN: "super_admin",
  ANNOTATOR: "annotator",
  QUALITY_INSPECTOR: "quality_inspector",
  REVIEWER: "reviewer",
  EXTERNAL: "other",
  EXPERT: "expert",
};

// 菜单权限配置
export const MENU_PERMISSIONS = {
  // 任务中心
  TASKS_CENTER: [ROLE_CODES.ADMIN, ROLE_CODES.SUPER_ADMIN, ROLE_CODES.ANNOTATOR, ROLE_CODES.QUALITY_INSPECTOR, ROLE_CODES.REVIEWER, ROLE_CODES.EXPERT],
  // 数据资产
  DATA_ASSETS: [ROLE_CODES.ADMIN, ROLE_CODES.SUPER_ADMIN],
  // 高质量数据集
  HQ_DATASET: [ROLE_CODES.ADMIN, ROLE_CODES.SUPER_ADMIN],
  // 系统设置
  SYSTEM_SETTINGS: [ROLE_CODES.ADMIN, ROLE_CODES.SUPER_ADMIN],
  // 审核发布
  REVIEW_PUBLISH: [ROLE_CODES.ADMIN, ROLE_CODES.SUPER_ADMIN, ROLE_CODES.REVIEWER],
  // 资源库
  RESOURCE_LIBRARY: [ROLE_CODES.EXTERNAL],
};

/**
 * 检查用户是否有权限访问指定菜单
 * @param {string} userRoleCode - 用户角色代码
 * @param {string[]} allowedRoles - 允许的角色列表
 * @returns {boolean}
 */
export const hasMenuPermission = (userRoleCode, allowedRoles) => {
  if (!userRoleCode || !allowedRoles) return false;
  const normalized = String(userRoleCode).trim().toLowerCase();
  return allowedRoles.some((r) => String(r).toLowerCase() === normalized);
};

/**
 * 检查用户是否有管理员权限
 * @param {string} userRoleCode - 用户角色代码
 * @returns {boolean}
 */
export const isAdmin = (userRoleCode) => {
  return userRoleCode === ROLE_CODES.ADMIN || userRoleCode === ROLE_CODES.SUPER_ADMIN;
};

/**
 * 检查用户是否可以访问任务中心
 * @param {string} userRoleCode - 用户角色代码
 * @returns {boolean}
 */
export const canAccessTasksCenter = (userRoleCode) => {
  return hasMenuPermission(userRoleCode, MENU_PERMISSIONS.TASKS_CENTER);
};

/**
 * 检查用户是否可以访问数据资产
 * @param {string} userRoleCode - 用户角色代码
 * @returns {boolean}
 */
export const canAccessDataAssets = (userRoleCode) => {
  return hasMenuPermission(userRoleCode, MENU_PERMISSIONS.DATA_ASSETS);
};

/**
 * 检查用户是否可以访问高质量数据集
 * @param {string} userRoleCode - 用户角色代码
 * @returns {boolean}
 */
export const canAccessHQDataset = (userRoleCode) => {
  return hasMenuPermission(userRoleCode, MENU_PERMISSIONS.HQ_DATASET);
};

/**
 * 检查用户是否可以访问系统设置
 * @param {string} userRoleCode - 用户角色代码
 * @returns {boolean}
 */
export const canAccessSystemSettings = (userRoleCode) => {
  return hasMenuPermission(userRoleCode, MENU_PERMISSIONS.SYSTEM_SETTINGS);
};

/**
 * 检查用户是否可以访问审核发布
 * @param {string} userRoleCode - 用户角色代码
 * @returns {boolean}
 */
export const canAccessReviewPublish = (userRoleCode) => {
  return hasMenuPermission(userRoleCode, MENU_PERMISSIONS.REVIEW_PUBLISH);
};

/**
 * 检查用户是否可以访问资源库
 * @param {string} userRoleCode - 用户角色代码
 * @returns {boolean}
 */
export const canAccessResourceLibrary = (userRoleCode) => {
  return hasMenuPermission(userRoleCode, MENU_PERMISSIONS.RESOURCE_LIBRARY);
};

/**
 * 获取用户可访问的菜单列表
 * @param {string} userRoleCode - 用户角色代码
 * @returns {Object} 包含各菜单访问权限的对象
 */
export const getUserMenuPermissions = (userRoleCode) => {
  return {
    tasksCenter: canAccessTasksCenter(userRoleCode),
    dataAssets: canAccessDataAssets(userRoleCode),
    hqDataset: canAccessHQDataset(userRoleCode),
    systemSettings: canAccessSystemSettings(userRoleCode),
    reviewPublish: canAccessReviewPublish(userRoleCode),
    resourceLibrary: canAccessResourceLibrary(userRoleCode),
  };
};
