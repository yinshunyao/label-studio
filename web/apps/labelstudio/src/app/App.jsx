/* global Sentry */

// 在文件最开始就输出调试信息
console.log("[App.jsx] File is being executed");

import { createBrowserHistory } from "history";
console.log("[App.jsx] Imports started");
import { createRoot } from "react-dom/client";
import { Router } from "react-router-dom";
import { LEAVE_BLOCKER_KEY, leaveBlockerCallback } from "../components/LeaveBlocker/LeaveBlocker";
import { initSentry } from "../config/Sentry";
import { ApiProvider, useAPI } from "../providers/ApiProvider";
import { AppStoreProvider } from "../providers/AppStoreProvider";
import { ConfigProvider } from "../providers/ConfigProvider";
import { MultiProvider } from "../providers/MultiProvider";
import { ProjectProvider } from "../providers/ProjectProvider";
import { RoutesProvider } from "../providers/RoutesProvider";
import { DRAFT_GUARD_KEY, DraftGuard, draftGuardCallback } from "../components/DraftGuard/DraftGuard";
import { AsyncPage } from "./AsyncPage/AsyncPage";
import ErrorBoundary from "./ErrorBoundary";
import { FF_UNSAVED_CHANGES, isFF } from "../utils/feature-flags";
import { TourProvider } from "@humansignal/core";
import { ToastProvider, ToastViewport } from "@humansignal/ui";
import { JotaiProvider, JotaiStore } from "../utils/jotai-store";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@humansignal/core/lib/utils/query-client";
import { RootPage } from "./RootPage";
import { ff } from "@humansignal/core";
import "@humansignal/ui/src/tailwind.css";
import "./App.scss";
import { AuthProvider } from "@humansignal/core/providers/AuthProvider";
import logoImg from "../assets/images/logo.jpg";

// 确保 APP_SETTINGS 存在
console.log("[App.jsx] Setting up APP_SETTINGS...");
if (typeof window !== "undefined") {
  console.log("[App.jsx] window is defined");
  if (!window.APP_SETTINGS) {
    console.log("[App.jsx] Creating new APP_SETTINGS");
    window.APP_SETTINGS = {
      hostname: location.origin,
      feature_flags: {},
    };
  } else {
    console.log("[App.jsx] APP_SETTINGS already exists:", window.APP_SETTINGS);
  }
  // 设置基础页面标题
  window.APP_SETTINGS.page_title = "高质量数据集建设系统";
  console.log("[App.jsx] APP_SETTINGS configured:", window.APP_SETTINGS);
} else {
  console.error("[App.jsx] window is undefined!");
}

// 设置页面标题和 favicon
if (typeof document !== "undefined") {
  document.title = "高质量数据集建设系统";
  
  // 动态设置 favicon
  const setFavicon = (href) => {
    // 移除所有现有的 favicon 链接
    const existingFavicons = document.querySelectorAll('link[rel="icon"], link[rel="shortcut icon"], link[rel="apple-touch-icon"]');
    existingFavicons.forEach(link => link.remove());
    
    // 创建新的 favicon 链接
    const link = document.createElement('link');
    link.rel = 'icon';
    link.type = 'image/jpeg';
    link.href = href;
    document.head.appendChild(link);
    
    // 创建 shortcut icon
    const shortcutLink = document.createElement('link');
    shortcutLink.rel = 'shortcut icon';
    shortcutLink.type = 'image/jpeg';
    shortcutLink.href = href;
    document.head.appendChild(shortcutLink);
    
    // 创建 apple-touch-icon
    const appleLink = document.createElement('link');
    appleLink.rel = 'apple-touch-icon';
    appleLink.href = href;
    document.head.appendChild(appleLink);
  };
  
  // 使用导入的 logo 图片
  setFavicon(logoImg);
}

const baseURL = new URL(window.APP_SETTINGS?.hostname || location.origin);
export const UNBLOCK_HISTORY_MESSAGE = "UNBLOCK_HISTORY";

const browserHistory = createBrowserHistory({
  basename: baseURL.pathname || "/",
  // callback is an async way to confirm or decline going to another page in the context of routing. It accepts `true` or `false`
  getUserConfirmation: (message, callback) => {
    // `history.block` doesn't block events, so in the case of listeners,
    // we need to have some flag that can be checked for preventing related actions
    // `isBlocking` flag is used for this purpose
    browserHistory.isBlocking = true;
    const callbackWrapper = (result) => {
      browserHistory.isBlocking = false;
      callback(result);
      isFF(FF_UNSAVED_CHANGES) && window.postMessage({ source: "label-studio", payload: UNBLOCK_HISTORY_MESSAGE });
    };
    if (message === DRAFT_GUARD_KEY) {
      draftGuardCallback.current = callbackWrapper;
    } else if (isFF(FF_UNSAVED_CHANGES) && message === LEAVE_BLOCKER_KEY) {
      leaveBlockerCallback.current = callbackWrapper;
    } else {
      callbackWrapper(window.confirm(message));
    }
  },
});

window.LSH = browserHistory;

initSentry(browserHistory);

const App = ({ content }) => {
  return (
    <ErrorBoundary>
      <Router history={browserHistory}>
        <MultiProvider
          providers={[
            <QueryClientProvider client={queryClient} key="query" />,
            <JotaiProvider key="jotai" store={JotaiStore} />,
            <AuthProvider key="auth" />,
            <AppStoreProvider key="app-store" />,
            <ToastProvider key="toast" />,
            <ApiProvider key="api" />,
            <ConfigProvider key="config" />,
            <RoutesProvider key="rotes" />,
            <ProjectProvider key="project" />,
            ff.isActive(ff.FF_PRODUCT_TOUR) && <TourProvider useAPI={useAPI} />,
          ].filter(Boolean)}
        >
          <AsyncPage>
            <DraftGuard />
            <RootPage content={content} />
            <ToastViewport />
          </AsyncPage>
        </MultiProvider>
      </Router>
    </ErrorBoundary>
  );
};

const rootElement = document.querySelector(".app-wrapper");
const content = document.querySelector("#main-content");

// 调试信息（生产环境也输出，方便排查问题）
console.log("[App] Initializing application...");
console.log("[App] rootElement:", rootElement);
console.log("[App] content:", content);
console.log("[App] content.innerHTML:", content?.innerHTML);
console.log("[App] APP_SETTINGS:", window.APP_SETTINGS);
console.log("[App] document.readyState:", document.readyState);

if (!rootElement) {
  console.error("[App] .app-wrapper element not found!");
  // 创建一个备用容器
  const fallback = document.createElement("div");
  fallback.className = "app-wrapper";
  document.body.appendChild(fallback);
  const root = createRoot(fallback);
  root.render(<App content={content?.innerHTML || ""} />);
} else if (!content) {
  console.error("[App] #main-content element not found!");
  const root = createRoot(rootElement);
  root.render(<App content="" />);
} else {
  const root = createRoot(rootElement);
  root.render(<App content={content.innerHTML} />);
}

if (module?.hot) {
  module.hot.accept(); // Enable HMR for React components
}
