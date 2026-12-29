export type ThemeMode = "system" | "light" | "dark";

const THEME_STORAGE_KEY = "ualbber_theme_mode";

let mediaQuery: MediaQueryList | null = null;
let listeners = new Set<(mode: ThemeMode, resolved: "light" | "dark") => void>();

export function getThemeMode(): ThemeMode {
  if (typeof window === "undefined") return "system";
  const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (saved === "light" || saved === "dark" || saved === "system") {
    return saved;
  }
  return "system";
}

export function resolveTheme(mode: ThemeMode): "light" | "dark" {
  if (mode === "dark") return "dark";
  if (mode === "light") return "light";
  if (typeof window !== "undefined" && window.matchMedia) {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return "light";
}

export function applyTheme(mode: ThemeMode) {
  if (typeof document === "undefined") return;
  const resolved = resolveTheme(mode);
  const root = document.documentElement;
  if (resolved === "dark") {
    root.classList.add("dark");
    root.style.colorScheme = "dark";
  } else {
    root.classList.remove("dark");
    root.style.colorScheme = "light";
  }

  const metaThemeColor = document.querySelector('meta[name="theme-color"]');
  if (metaThemeColor) {
    metaThemeColor.setAttribute("content", resolved === "dark" ? "#0b1117" : "#10b981");
  }

  listeners.forEach((cb) => cb(mode, resolved));
}

export function setThemeMode(mode: ThemeMode) {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode);
  }
  applyTheme(mode);
}

export function subscribeTheme(
  callback: (mode: ThemeMode, resolved: "light" | "dark") => void
): () => void {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

let isInitialized = false;

export function initTheme() {
  if (typeof window === "undefined") return;
  const current = getThemeMode();
  applyTheme(current);

  if (!isInitialized && window.matchMedia) {
    isInitialized = true;
    mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleSystemChange = () => {
      if (getThemeMode() === "system") {
        applyTheme("system");
      }
    };
    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener("change", handleSystemChange);
    } else {
      mediaQuery.addListener(handleSystemChange);
    }
  }
}
