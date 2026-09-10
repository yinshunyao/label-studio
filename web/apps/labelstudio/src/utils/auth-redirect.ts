import { absoluteURL } from "./helpers";

export const REDIRECT_MESSAGE_KEY = "redirectMessage";
export const AUTH_REDIRECT_MESSAGE = "登录状态已失效，请重新登录";

let authRedirectLocked = false;

export const redirectToLoginOnce = (message = AUTH_REDIRECT_MESSAGE) => {
  if (authRedirectLocked) return;
  if (typeof location !== "undefined" && location.pathname.startsWith("/user/login")) return;
  authRedirectLocked = true;
  sessionStorage.setItem(REDIRECT_MESSAGE_KEY, message);
  const next = `${location.pathname}${location.search || ""}`;
  const loginUrl = `/user/login/${next && next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`;
  location.href = absoluteURL(loginUrl);
};
