/**
 * 数衡 / Dingo 地址（Django APP_SETTINGS）
 *
 * - dingo_api_url / DINGO_API_URL：后端入口（退出桥等）
 * - dingo_front_url / DINGO_FRONT_URL：前端工作台（页面跳转 + 自动换票）
 */

function trimUrl(raw) {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return trimmed.replace(/\/+$/, "");
}

/** @deprecated 兼容旧字段；优先用 getDingoApiUrl */
export function getDingoUrl() {
  return getDingoApiUrl();
}

export function getDingoApiUrl() {
  return trimUrl(window.APP_SETTINGS?.dingo_api_url || window.APP_SETTINGS?.dingo_url);
}

export function getDingoFrontUrl() {
  return trimUrl(window.APP_SETTINGS?.dingo_front_url);
}

/**
 * L1：跳 Dingo 后端 /api/v1/auth/logout-bridge（带 next 回本站 /logout）
 *
 * next 必须用当前页 origin 的绝对 URL。本机多端口时若传相对 /logout，
 * bridge 在 Dingo:8090 上执行 location.replace('/logout') 会落到 8090/logout 404。
 */
export function getDingoLogoutBridgeUrl() {
  const base = getDingoApiUrl();
  if (!base) return null;
  const lsLogout =
    typeof window !== "undefined" && window.location?.origin
      ? `${window.location.origin}/logout`
      : "/logout";
  const next = encodeURIComponent(lsLogout);
  return `${base}/api/v1/auth/logout-bridge?next=${next}`;
}

export function getDingoLogoutHref(fallback = "/logout") {
  return getDingoLogoutBridgeUrl() || fallback;
}

/**
 * 打开数衡工作台：携带 LS legacy token，由 Dingo 前端自动换票登录
 * @param {string} lsToken
 * @param {{ target?: string }} [options]
 */
export function openDingoWorkbenchWithToken(lsToken, options = {}) {
  const front = getDingoFrontUrl();
  if (!front) {
    throw new Error("未配置 DINGO_FRONT_URL，无法打开数据质检工作台");
  }
  if (!lsToken) {
    throw new Error("缺少 Label Studio Access Token");
  }
  const url = `${front}/?from_ls=1&ls_token=${encodeURIComponent(lsToken)}`;
  const target = options.target || "_blank";
  window.open(url, target, "noopener,noreferrer");
}
