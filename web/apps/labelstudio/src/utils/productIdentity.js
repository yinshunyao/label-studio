/**
 * 产品展示名与品牌图标。
 * 由前端启动/构建环境变量 PRODUCT_NAME 决定（webpack 注入 `__LS_PRODUCT_NAME__`）；不读后端 bootstrap。
 */
/* global __LS_PRODUCT_NAME__ */
import archiFavicon from "../assets/brand/archi/favicon.png";
import archiLogo from "../assets/brand/archi/logo.png";
import archiMark from "../assets/brand/archi/mark.png";
import yiFavicon from "../assets/brand/yi/favicon.png";
import yiLogo from "../assets/brand/yi/logo.png";
import yiMark from "../assets/brand/yi/mark.png";
import yiPartner from "../assets/brand/yi/partner.png";
import yiPicture from "../assets/brand/yi/picture.png";
import { showCorporateBranding } from "./showCorporateBranding";

function readProductName() {
  const injected = typeof __LS_PRODUCT_NAME__ !== "undefined" ? String(__LS_PRODUCT_NAME__) : "";
  const fromEnv = typeof process !== "undefined" && process.env ? String(process.env.PRODUCT_NAME || "") : "";
  const name = (injected || fromEnv).trim();
  return name || "ArchiLabel";
}

export function getProductName() {
  return readProductName();
}

export function inferProductBrand(name) {
  const text = (name || "").trim();
  if (text.toLowerCase().startsWith("yi") || text.startsWith("屹")) return "yi";
  return "archi";
}

export function getProductBrand() {
  return inferProductBrand(getProductName());
}

export function getProductMarkUrl() {
  return getProductBrand() === "yi" ? yiMark : archiMark;
}

export function getProductLogoUrl() {
  return getProductBrand() === "yi" ? yiLogo : archiLogo;
}

export function getProductPartnerLogoUrl() {
  return getProductBrand() === "yi" ? yiPartner : "";
}

export function getProductPictureUrl() {
  return getProductBrand() === "yi" ? yiPicture : "";
}

export function getProductFaviconUrl() {
  return getProductBrand() === "yi" ? yiFavicon : archiFavicon;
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
