import { SecuritySession, TrustedDevice, User } from "../types";

const DEVICE_ID_KEY = "ualbber_device_id";
const SESSION_ID_KEY = "ualbber_current_session_id";
const SESSION_CREATED_AT_KEY = "ualbber_current_session_created_at";
const CACHED_IP_KEY = "ualbber_client_ip_cache";
const IP_CACHE_TTL_MS = 15 * 60 * 1000;

let memoryCachedIp: string | null = null;

export function getCachedClientIp(): string | undefined {
  if (memoryCachedIp) return memoryCachedIp;
  try {
    const raw = localStorage.getItem(CACHED_IP_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { ip?: string; ts?: number };
    if (
      parsed?.ip &&
      typeof parsed.ip === "string" &&
      Date.now() - (parsed.ts || 0) < IP_CACHE_TTL_MS
    ) {
      memoryCachedIp = parsed.ip;
      return parsed.ip;
    }
  } catch {
    // ignore storage errors
  }
  return undefined;
}

export function setCachedClientIp(ip: string | null | undefined): void {
  const clean = typeof ip === "string" ? ip.trim() : "";
  if (!clean) return;
  memoryCachedIp = clean;
  try {
    localStorage.setItem(
      CACHED_IP_KEY,
      JSON.stringify({ ip: clean, ts: Date.now() })
    );
  } catch {
    // ignore storage errors
  }
}

export async function fetchClientNetworkInfo(): Promise<{
  ip?: string;
  location?: string;
}> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    const res = await fetch("/api/security/device-location", {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return { ip: getCachedClientIp() };
    const data = await res.json();
    const ip =
      typeof data?.ip === "string" && data.ip.trim() ? data.ip.trim() : undefined;
    if (ip) setCachedClientIp(ip);
    const location =
      typeof data?.location === "string" && data.location.trim()
        ? data.location.trim()
        : undefined;
    return { ip: ip || getCachedClientIp(), location };
  } catch {
    return { ip: getCachedClientIp() };
  }
}

export function getOrCreateDeviceId(): string {
  try {
    let existing = localStorage.getItem(DEVICE_ID_KEY);
    if (!existing) {
      existing = `dev_${Date.now().toString(36)}_${Math.random()
        .toString(36)
        .slice(2, 10)}`;
      localStorage.setItem(DEVICE_ID_KEY, existing);
    }
    return existing;
  } catch {
    return `dev_${Date.now().toString(36)}`;
  }
}

export function getCurrentSessionId(): string {
  try {
    let existing = localStorage.getItem(SESSION_ID_KEY);
    if (!existing) {
      existing = `sess_${Date.now().toString(36)}_${Math.random()
        .toString(36)
        .slice(2, 10)}`;
      localStorage.setItem(SESSION_ID_KEY, existing);
      localStorage.setItem(SESSION_CREATED_AT_KEY, new Date().toISOString());
    } else if (!localStorage.getItem(SESSION_CREATED_AT_KEY)) {
      localStorage.setItem(SESSION_CREATED_AT_KEY, new Date().toISOString());
    }
    return existing;
  } catch {
    return `sess_fallback`;
  }
}

export function getCurrentSessionCreatedAt(): number {
  try {
    const raw = localStorage.getItem(SESSION_CREATED_AT_KEY);
    if (!raw) return 0;
    const ms = new Date(raw).getTime();
    return Number.isFinite(ms) ? ms : 0;
  } catch {
    return 0;
  }
}

export function rotateCurrentSessionId(): string {
  const nextId = `sess_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 10)}`;
  try {
    localStorage.setItem(SESSION_ID_KEY, nextId);
    localStorage.setItem(SESSION_CREATED_AT_KEY, new Date().toISOString());
  } catch {
    // ignore storage errors
  }
  return nextId;
}

export function detectDeviceEnvironment(): {
  browser: string;
  os: string;
  deviceLabel: string;
} {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  let browser = "瀏覽器";
  if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = "Chrome";
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = "Safari";
  else if (/Firefox\//i.test(ua)) browser = "Firefox";

  let os = "桌面裝置";
  if (/iPhone|iPad|iPod/i.test(ua)) os = "iOS";
  else if (/Android/i.test(ua)) os = "Android";
  else if (/Mac OS X|Macintosh/i.test(ua)) os = "macOS";
  else if (/Windows/i.test(ua)) os = "Windows";
  else if (/Linux/i.test(ua)) os = "Linux";

  return {
    browser,
    os,
    deviceLabel: `${os} · ${browser}`,
  };
}

export function buildCurrentSecuritySession(
  loginMethod: "google" | "email" | "other",
  forceRotate = false,
  ipOverride?: string
): SecuritySession {
  const deviceId = getOrCreateDeviceId();
  const sessionId = forceRotate
    ? rotateCurrentSessionId()
    : getCurrentSessionId();
  const env = detectDeviceEnvironment();
  const now = new Date().toISOString();
  const resolvedIp = (ipOverride || getCachedClientIp() || "").trim();
  return {
    id: sessionId,
    deviceId,
    deviceLabel: env.deviceLabel,
    browser: env.browser,
    os: env.os,
    ...(resolvedIp ? { ip: resolvedIp } : {}),
    loginMethod,
    createdAt: now,
    lastActiveAt: now,
  };
}

export function isSameDeviceSession(
  existing: SecuritySession,
  incoming: SecuritySession
): boolean {
  if (!existing || !incoming) return false;
  if (existing.id === incoming.id) return true;
  if (
    existing.deviceId &&
    incoming.deviceId &&
    existing.deviceId === incoming.deviceId
  ) {
    return true;
  }
  return false;
}

export function deduplicateSecuritySessions(
  sessions: SecuritySession[]
): SecuritySession[] {
  const result: SecuritySession[] = [];
  for (const s of sessions || []) {
    if (!s || !s.id) continue;
    const alreadyExists = result.some((kept) => isSameDeviceSession(kept, s));
    if (!alreadyExists) {
      result.push(s);
    }
  }
  return result;
}

export function deduplicateTrustedDevices(
  devices: TrustedDevice[]
): TrustedDevice[] {
  const result: TrustedDevice[] = [];
  for (const d of devices || []) {
    if (!d || !d.id) continue;
    const alreadyExists = result.some((kept) => kept.id === d.id);
    if (!alreadyExists) {
      result.push(d);
    }
  }
  return result;
}

export function isCurrentSessionRevoked(user: Partial<User> | null | undefined): boolean {
  if (!user) return false;
  const sessionId = getCurrentSessionId();
  if (Array.isArray(user.revokedSessionIds) && user.revokedSessionIds.includes(sessionId)) {
    return true;
  }
  if (user.sessionRevokedBefore && Array.isArray(user.securitySessions)) {
    const cutoff = new Date(user.sessionRevokedBefore).getTime();
    if (isNaN(cutoff)) return false;

    const currentSess = user.securitySessions.find((s) => s.id === sessionId);
    if (currentSess) {
      const sessTime = new Date(currentSess.createdAt).getTime();
      if (!isNaN(sessTime) && sessTime < cutoff) {
        return true;
      }
      return false;
    }

    // If currentSess hasn't synced to Firestore yet, compare local session creation time
    const localCreatedAt = getCurrentSessionCreatedAt();
    if (localCreatedAt > 0 && localCreatedAt >= cutoff) {
      return false;
    }
    return true;
  }
  return false;
}

export interface DetailedDeviceSnapshot {
  deviceId: string;
  deviceLabel: string;
  os: string;
  browser: string;
  ip?: string;
  hardware: string;
  location: string;
  timezone: string;
}

const formatTimezoneDisplay = (tz: string): string => {
  const offsetMin = -new Date().getTimezoneOffset();
  const sign = offsetMin >= 0 ? "+" : "-";
  const absH = Math.floor(Math.abs(offsetMin) / 60);
  const absM = Math.abs(offsetMin) % 60;
  const utcTag = absM > 0 ? `UTC${sign}${absH}:${String(absM).padStart(2, "0")}` : `UTC${sign}${absH}`;

  if (tz.includes("Taipei")) return `台灣 · 台北 (${utcTag})`;
  if (tz.includes("Tokyo")) return `日本 · 東京 (${utcTag})`;
  if (tz.includes("Hong_Kong")) return `香港 (${utcTag})`;
  if (tz.includes("Singapore")) return `新加坡 (${utcTag})`;
  if (tz.includes("Seoul")) return `韓國 · 首爾 (${utcTag})`;
  if (tz.includes("Los_Angeles")) return `美國 · 洛杉磯 (${utcTag})`;
  if (tz.includes("New_York")) return `美國 · 紐約 (${utcTag})`;
  if (tz.includes("London")) return `英國 · 倫敦 (${utcTag})`;

  const city = tz.split("/").pop()?.replace(/_/g, " ") || tz;
  return `${city} (${utcTag})`;
};

export async function detectDetailedDeviceSnapshot(): Promise<DetailedDeviceSnapshot> {
  const deviceId = getOrCreateDeviceId();
  const env = detectDeviceEnvironment();
  const tz =
    typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Taipei"
      : "Asia/Taipei";
  const tzLabel = formatTimezoneDisplay(tz);

  const nav = typeof navigator !== "undefined" ? (navigator as any) : {};
  const screenInfo =
    typeof window !== "undefined" && window.screen
      ? `${window.screen.width}×${window.screen.height}`
      : "";
  const cores = typeof nav.hardwareConcurrency === "number" ? `${nav.hardwareConcurrency} 核心` : "";
  const memory = typeof nav.deviceMemory === "number" ? `${nav.deviceMemory}GB RAM` : "";
  const deviceType = /Mobi|Android|iPhone|iPad/i.test(nav.userAgent || "")
    ? "行動裝置"
    : "桌面電腦";

  const hwParts = [deviceType, cores, memory, screenInfo].filter(Boolean);
  const hardware = hwParts.join(" · ") || "標準瀏覽器環境";

  const network = await fetchClientNetworkInfo();
  const ipLocation = network.location || null;

  return {
    deviceId,
    deviceLabel: env.deviceLabel,
    os: env.os,
    browser: env.browser,
    ...(network.ip ? { ip: network.ip } : {}),
    hardware,
    location: ipLocation ? `${ipLocation}（${tzLabel}）` : tzLabel,
    timezone: tz,
  };
}
