// 最早执行的调试信息
console.log("[main.tsx] Script loaded and executing...");
console.log("[main.tsx] document.readyState:", typeof document !== "undefined" ? document.readyState : "N/A");
console.log("[main.tsx] window.APP_SETTINGS:", typeof window !== "undefined" ? window.APP_SETTINGS : "N/A");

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
