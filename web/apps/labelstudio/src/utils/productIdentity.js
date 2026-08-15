/**
 * 产品展示名与品牌图标。
 * 仅读取后端下发的 window.APP_SETTINGS；前端不设编译期/启动环境变量。
 */
import archiLogo from "../assets/images/archilabel-logo.png";
import archiMark from "../assets/images/chengshang-mark.png";
import yiLogo from "../assets/images/yishu-logo.png";
import yiMark from "../assets/images/yishu-mark.png";
import { showCorporateBranding } from "./showCorporateBranding";

function readSetting(key) {
  if (typeof window === "undefined" || !window.APP_SETTINGS) return undefined;
  return window.APP_SETTINGS[key];
}

export function getProductName() {
  const name = readSetting("product_name");
  return name && String(name).trim() ? String(name).trim() : "ArchiLabel";
}

export function getProductBrand() {
  return String(readSetting("product_brand") || "").toLowerCase() === "yi" ? "yi" : "archi";
}

export function getProductMarkUrl() {
  const url = readSetting("product_mark_url");
  if (url) return String(url);
  return getProductBrand() === "yi" ? yiMark : archiMark;
}

export function getProductLogoUrl() {
  const url = readSetting("product_logo_url");
  if (url) return String(url);
  return getProductBrand() === "yi" ? yiLogo : archiLogo;
}

export function getProductFaviconUrl() {
  const url = readSetting("product_favicon_url");
  if (url) return String(url);
  return getProductMarkUrl();
}

/** 屹数产品标始终展示；Archi 仍跟随企业品牌开关（城熵标）。 */
export function showProductMark() {
  if (getProductBrand() === "yi") return true;
  return showCorporateBranding();
}

export function applyProductFavicon() {
  if (typeof document === "undefined") return;
  const href = getProductFaviconUrl();
  if (href) {
    const links = document.querySelectorAll("link[rel='shortcut icon'], link[rel='icon'], link[rel='apple-touch-icon']");
    if (!links.length) {
      const link = document.createElement("link");
      link.rel = "icon";
      link.type = "image/png";
      link.href = href;
      document.head.appendChild(link);
    } else {
      links.forEach((link) => {
        link.type = "image/png";
        link.href = href;
      });
    }
  }
  const mark = getProductMarkUrl();
  if (mark) {
    document.documentElement.style.setProperty("--product-brand-mark-url", `url("${mark}")`);
  }
}
