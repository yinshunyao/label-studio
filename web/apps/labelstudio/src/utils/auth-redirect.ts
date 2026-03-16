import { absoluteURL } from "./helpers";

export const REDIRECT_MESSAGE_KEY = "redirectMessage";
export const AUTH_REDIRECT_MESSAGE = "登录状态已失效，请重新登录";

let authRedirectLocked = false;

export const redirectToLoginOnce = (message = AUTH_REDIRECT_MESSAGE) => {
  if (authRedirectLocked) return;
  authRedirectLocked = true;
  sessionStorage.setItem(REDIRECT_MESSAGE_KEY, message);
  location.href = absoluteURL("/");
};
