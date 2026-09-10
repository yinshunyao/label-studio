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

/** 相对路径或与当前页同源：生产 Nginx `/metric-api`，不探测。 */
export function isDingoApiSameOrigin() {
  const base = getDingoApiUrl();
  if (!base) return true;
  if (base.startsWith("/")) return true;
  try {
    return new URL(base, window.location.href).origin === window.location.origin;
  } catch {
    return false;
  }
}

/**
 * 本机多端口探测 Dingo 是否在听。连接被拒绝 / 超时视为不可达。
 * `no-cors`：只要对端有进程就会成功（opaque），不依赖 CORS。
 */
export async function probeDingoApiReachable(timeoutMs = 400) {
  const base = getDingoApiUrl();
  if (!base) return false;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    await fetch(base, {
      method: "GET",
      mode: "no-cors",
      cache: "no-store",
      credentials: "omit",
      signal: ctrl.signal,
    });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 退出登录：生产同源直接进桥；本机 Dingo 未起则回退当前 origin 的 `/logout`。
 * 回退必须用相对路径，避免 absoluteURL 把 HOSTNAME 拼到 8010/8080 错端口。
 *
 * HMR（8010）没有 Django 的 GET /logout：该路径会被 webpack 回退成 SPA 空白页。
 * 无桥或桥不可达时改为 POST /api/auth/logout 再进登录页。
 */
export async function performSpaLogout() {
  try {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: "{}",
    });
  } catch {
    // 后端不可达仍离开已登录界面
  }
  if (typeof window !== "undefined") {
    if (window.APP_SETTINGS) window.APP_SETTINGS.user = null;
    window.location.replace("/user/login/");
  }
}

export async function navigateLogout(event, _fallback = "/logout") {
  event?.preventDefault?.();
  event?.stopPropagation?.();
  const bridge = getDingoLogoutBridgeUrl();
  if (!bridge) {
    await performSpaLogout();
    return;
  }
  if (isDingoApiSameOrigin()) {
    window.location.replace(bridge);
    return;
  }
  const reachable = await probeDingoApiReachable();
  if (reachable) {
    window.location.replace(bridge);
    return;
  }
  await performSpaLogout();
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
