import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { showCorporateBranding } from "../../utils/showCorporateBranding";
import { getProductName, getProductBrand, getProductPartnerLogoUrl, getProductPictureUrl } from "../../utils/productIdentity";
import { safeNextPath } from "../../utils/appSettings";
import { LoginVisualCanvas } from "./LoginVisualCanvas";
import "./Login.scss";

const CorporateMark = () => (
  <svg width="42" height="42" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M50 90C27.9086 90 10 72.0914 10 50C10 32.7849 20.8719 18.1136 36 12.2882V24.5C26 29.5 20 40 20 50C20 66.5685 33.4315 80 50 80C56.6262 80 62.7506 77.8488 67.7554 74.2215L74.826 81.2921C67.8932 86.7214 59.3444 90 50 90Z" fill="url(#login-logo-gradient)"/>
    <path d="M15 25H20V30H15V25Z" fill="#0052D4"/>
    <path d="M22 18H27V23H22V18Z" fill="#4364F7"/>
    <path d="M30 12H35V17H30V12Z" fill="#6FB1FC"/>
    <path d="M12 35H17V40H12V35Z" fill="#0052D4"/>
    <path d="M25 28H30V33H25V28Z" fill="#4364F7"/>
    <rect x="35" y="45" width="8" height="35" fill="#0052D4"/>
    <rect x="47" y="32" width="8" height="48" fill="#0052D4"/>
    <rect x="59" y="40" width="8" height="40" fill="#0052D4"/>
    <path d="M20 65C35 85 55 85 80 65C65 75 45 75 20 65Z" fill="#0052D4"/>
    <defs>
      <linearGradient id="login-logo-gradient" x1="10" y1="50" x2="75" y2="50" gradientUnits="userSpaceOnUse">
        <stop stopColor="#0052D4" />
        <stop offset="0.5" stopColor="#4364F7" />
        <stop offset="1" stopColor="#6FB1FC" />
      </linearGradient>
    </defs>
  </svg>
);

export const LoginPage = () => {
  const location = useLocation();
  const productName = getProductName();
  const isYi = getProductBrand() === "yi";
  const partnerLogo = getProductPartnerLogoUrl();
  const pictureUrl = getProductPictureUrl();
  const showCorporate = showCorporateBranding() && !isYi;
  const nextPath = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return safeNextPath(params.get("next"));
  }, [location.search]);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [persistSession, setPersistSession] = useState(true);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    document.documentElement.classList.add("login-page-active");
    document.body.classList.add("login-page-active");
    return () => {
      document.documentElement.classList.remove("login-page-active");
      document.body.classList.remove("login-page-active");
    };
  }, []);

  const onSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          username,
          password,
          persist_session: persistSession,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.detail || "用户名或密码错误。");
        setSubmitting(false);
        return;
      }
      window.location.assign(nextPath);
    } catch (_err) {
      setError("无法连接服务器，请稍后重试。");
      setSubmitting(false);
    }
  };

  return (
    <div className="login_page_new_ui">
      <div className="login-background" aria-hidden="true">
        <div className="login-background__glow" />
        <div className="login-background__grid" />
        <LoginVisualCanvas />
      </div>
      <main className="login-shell">
        <section className="login-card" aria-labelledby="login-title">
          <div className="login-card__header">
            {isYi ? (
              <div className="login-brand-stack">
                {partnerLogo ? <img className="login-partner-logo" src={partnerLogo} alt="bmedi" /> : null}
                <div className="login-product-lockup">
                  {pictureUrl ? <img className="login-product-picture" src={pictureUrl} alt="" /> : null}
                  <h1 id="login-title">{productName}</h1>
                </div>
              </div>
            ) : (
              <h1 id="login-title">{productName}</h1>
            )}
            <p>智能数据标注管理平台</p>
          </div>
          <form id="login-form" className="login-form" onSubmit={onSubmit}>
            <div className="input-wrapper">
              <label htmlFor="email">用户名</label>
              <input
                type="text"
                className="lsf-input-ls"
                name="email"
                id="email"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="请输入用户名"
                autoComplete="username"
              />
            </div>
            <div className="input-wrapper">
              <label htmlFor="password">密码</label>
              <input
                type="password"
                className="lsf-input-ls"
                name="password"
                id="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="请输入密码"
                autoComplete="current-password"
              />
            </div>
            {error ? <p className="error">{error}</p> : null}
            <div className="form-group">
              <input
                type="checkbox"
                id="persist_session"
                name="persist_session"
                className="lsf-checkbox-ls"
                checked={persistSession}
                onChange={(e) => setPersistSession(e.target.checked)}
              />
              <label htmlFor="persist_session">保持登录状态</label>
            </div>
            <button type="submit" aria-label="登录" className="login-button" disabled={submitting}>
              {submitting ? "登录中…" : "登录"}
            </button>
          </form>
          {showCorporate ? (
            <div className="login-signature" aria-label="城熵科技 Chengshang Technology">
              <CorporateMark />
              <div>
                <strong>城熵科技</strong>
                <span>Chengshang Technology</span>
              </div>
            </div>
          ) : null}
        </section>
      </main>
    </div>
  );
};
