import { useEffect } from "react";
import { Redirect, useLocation } from "react-router-dom";
import { LoginPage } from "../pages/Login/Login";
import { isLoggedIn, safeNextPath } from "../utils/appSettings";
import { performSpaLogout } from "../utils/dingoUrl";

const isLoginPath = (pathname) => pathname === "/user/login" || pathname === "/user/login/";
const isLogoutPath = (pathname) => pathname === "/logout" || pathname === "/logout/";

const LogoutRedirect = () => {
  useEffect(() => {
    performSpaLogout();
  }, []);
  return <p className="logout-redirect">正在退出…</p>;
};

export const AuthGate = ({ children }) => {
  const location = useLocation();
  const loggedIn = isLoggedIn();
  const onLogin = isLoginPath(location.pathname);

  if (isLogoutPath(location.pathname)) {
    return <LogoutRedirect />;
  }

  if (!loggedIn && !onLogin) {
    const next = `${location.pathname}${location.search}`;
    return <Redirect to={`/user/login/?next=${encodeURIComponent(next)}`} />;
  }

  if (loggedIn && onLogin) {
    const params = new URLSearchParams(location.search);
    return <Redirect to={safeNextPath(params.get("next"))} />;
  }

  if (onLogin) {
    return <LoginPage />;
  }

  return children;
};
