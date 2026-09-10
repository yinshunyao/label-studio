import { applyProductFavicon, getProductName } from "./productIdentity";

const HOTKEY_PREFIX = /^(annotation|timeseries|audio|regions|video|image_gallery|tools):(.*)/;

function liveSettings() {
  if (typeof window === "undefined") return {};
  if (!window.APP_SETTINGS) {
    window.APP_SETTINGS = { hostname: "", feature_flags: {}, user: null };
  }
  return window.APP_SETTINGS;
}

export function lookupHotkey(lookup) {
  const settings = liveSettings();
  const custom = settings.user?.customHotkeys;
  if (custom && lookup in custom) {
    const hotkeyValue = custom[lookup];
    if (hotkeyValue && hotkeyValue.active === false) {
      return { ...hotkeyValue, key: null };
    }
    return hotkeyValue;
  }
  if (window.DEFAULT_HOTKEYS && lookup in window.DEFAULT_HOTKEYS) {
    return window.DEFAULT_HOTKEYS[lookup];
  }
  return null;
}

export function attachLookupHotkey() {
  liveSettings().lookupHotkey = lookupHotkey;
}

export function mapWhoAmIToAppUser(who) {
  if (!who || typeof who !== "object") return null;
  const roleCode = who.role_code || (typeof who.role === "string" ? who.role : who.role?.code) || null;
  return {
    id: who.id,
    username: who.username || "",
    firstName: who.first_name || who.firstName || "",
    lastName: who.last_name || who.lastName || "",
    initials: who.initials || "?",
    email: who.email || "",
    customHotkeys: who.custom_hotkeys || who.customHotkeys || {},
    allow_newsletters: who.allow_newsletters ?? null,
    avatar: who.avatar,
    role_code: roleCode,
    role: roleCode,
  };
}

export function applyBootstrap(data) {
  const settings = liveSettings();
  const previousUser = settings.user;
  Object.assign(settings, data || {});
  if (data && Object.prototype.hasOwnProperty.call(data, "user")) {
    settings.user = data.user ? mapWhoAmIToAppUser(data.user) || data.user : previousUser;
    if (data.user === null) settings.user = null;
  }
  if (typeof settings.hostname !== "string") settings.hostname = "";
  attachLookupHotkey();
}

export async function ensureAppSettings() {
  const settings = liveSettings();
  attachLookupHotkey();

  if (!settings.version) {
    try {
      const res = await fetch("/api/bootstrap", {
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      });
      if (res.ok) {
        applyBootstrap(await res.json());
      }
    } catch (err) {
      console.warn("[appSettings] bootstrap failed", err);
    }
  }

  try {
    const res = await fetch("/api/current-user/whoami", {
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    });
    if (res.ok) {
      liveSettings().user = mapWhoAmIToAppUser(await res.json());
    } else if (res.status === 401) {
      liveSettings().user = null;
    }
  } catch (err) {
    console.warn("[appSettings] whoami failed", err);
  }

  if (!liveSettings().page_title) {
    liveSettings().page_title = getProductName();
  }
  applyProductFavicon();
  if (typeof document !== "undefined" && liveSettings().page_title) {
    document.title = liveSettings().page_title;
  }
}

export function isLoggedIn() {
  return Boolean(liveSettings().user?.id);
}

export function safeNextPath(raw, fallback = "/tasks-center/") {
  if (!raw || typeof raw !== "string") return fallback;
  if (!raw.startsWith("/") || raw.startsWith("//")) return fallback;
  const path = raw.split("?")[0];
  if (path === "/logout" || path === "/logout/" || path === "/user/login" || path === "/user/login/") {
    return fallback;
  }
  return raw;
}
