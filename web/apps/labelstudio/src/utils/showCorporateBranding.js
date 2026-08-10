/**
 * 企业品牌（城熵图标 / 登录署名）是否展示。
 * 仅读取后端下发的 window.APP_SETTINGS.flags.show_corporate_branding；
 * 前端不设编译期/启动环境变量。未下发或缺失时默认展示（true）。
 */
export function showCorporateBranding() {
  const runtimeFlag =
    typeof window !== "undefined"
      ? window.APP_SETTINGS &&
        window.APP_SETTINGS.flags &&
        window.APP_SETTINGS.flags.show_corporate_branding
      : undefined;
  if (runtimeFlag === undefined || runtimeFlag === null) return true;
  return Boolean(runtimeFlag);
}
