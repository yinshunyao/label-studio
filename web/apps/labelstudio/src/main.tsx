// 最早执行的调试信息
console.log("[main.tsx] Script loaded and executing...");
console.log("[main.tsx] document.readyState:", typeof document !== "undefined" ? document.readyState : "N/A");
console.log("[main.tsx] window.APP_SETTINGS:", typeof window !== "undefined" ? window.APP_SETTINGS : "N/A");

// 抑制无害的 ResizeObserver 循环错误（常见于 Select/下拉等 UI 组件），避免误报
if (typeof window !== "undefined") {
  window.addEventListener(
    "error",
    (e: ErrorEvent) => {
      if (
        e.message === "ResizeObserver loop completed with undelivered notifications." ||
        e.message === "ResizeObserver loop limit exceeded"
      ) {
        e.stopImmediatePropagation();
        e.preventDefault();
        return true;
      }
      return false;
    },
    { capture: true }
  );
}

import { registerAnalytics } from "@humansignal/core";
console.log("[main.tsx] About to register analytics...");
registerAnalytics();
console.log("[main.tsx] Analytics registered");

console.log("[main.tsx] About to import App...");
import "./app/App";
console.log("[main.tsx] App imported");

import "./utils/service-worker";
import "./utils/state-registry-lso";
console.log("[main.tsx] All imports completed");
