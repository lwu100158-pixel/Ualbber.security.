import {
  ref,
  set,
  update,
  onValue,
  onDisconnect,
  get,
  goOnline,
  serverTimestamp,
} from "firebase/database";
import { auth, rtdb } from "../firebase";
import {
  detectDetailedDeviceSnapshot,
  detectDeviceEnvironment,
} from "./securitySession";

export type DeviceApprovalPurpose = "login" | "new_device" | "sensitive_action";

export interface DeviceAuthRequest {
  id: string;
  userId: string;
  purpose: DeviceApprovalPurpose;
  actionLabel: string;
  requesterDeviceId: string;
  deviceLabel: string;
  os: string;
  browser: string;
  hardware: string;
  location: string;
  timezone: string;
  status: "pending" | "approved" | "denied" | "cancelled";
  createdAt: number;
  expiresAt: number;
  respondedByDeviceId?: string;
  respondedAt?: number;
}

export interface DevicePresenceRecord {
  deviceId: string;
  sessionId: string;
  deviceLabel: string;
  os: string;
  browser: string;
  online: boolean;
  loggedIn: boolean;
  lastSeen: number;
}

const sanitizeRtdbKey = (key: string): string =>
  (key || "unknown").replace(/[.#$\[\]/]/g, "_");

const REQUEST_TTL_MS = 5 * 60 * 1000;
const PRESENCE_PATH_SEGMENT = "_presence";

/**
 * Always resolve the RTDB owner key to match database.rules.json
 * ($uid === auth.uid || $uid === 'google_' + auth.uid).
 * Preferring auth.currentUser.uid guarantees cross-login consistency between
 * Google sign-in (google_<uid>) and passwordless email sign-in (<uid>)
 * as well as legacy Firestore IDs.
 */
export function resolveRtdbAuthKey(userId?: string): string {
  const authUid = auth.currentUser?.uid;
  if (authUid) return sanitizeRtdbKey(authUid);
  return sanitizeRtdbKey(userId || "");
}

export function isTrustedDeviceOnlineAndLoggedIn(
  record?: DevicePresenceRecord | null
): boolean {
  if (!record) return false;
  return record.loggedIn === true && record.online === true;
}

export function ensureRtdbConnection(): void {
  try {
    if (rtdb) goOnline(rtdb);
  } catch {
    // ignore connection errors
  }
}

export function formatDeviceVerificationError(err: any): string {
  const msg = String(err?.message || err?.code || "");
  if (/PERMISSION_DENIED|permission_denied/i.test(msg)) {
    return "無法存取裝置驗證服務，請確認您的帳號已完成信箱驗證並重新登入後再試。";
  }
  if (/NETWORK|disconnected|offline/i.test(msg)) {
    return "即時連線暫時中斷，請確認網路狀態後重試。";
  }
  if (/not_authenticated/i.test(msg)) {
    return "尚未偵測到有效的登入狀態，請先完成登入再試。";
  }
  return "無法建立裝置授權請求，請確認網路連線或改用其他驗證方式。";
}

async function ensureVerifiedAuthSession(): Promise<string> {
  const fbUser = auth.currentUser;
  if (!fbUser) {
    throw new Error("not_authenticated");
  }
  if (!fbUser.emailVerified) {
    try {
      await fbUser.reload();
    } catch {
      // keep existing state
    }
  }
  if (!auth.currentUser?.emailVerified) {
    throw new Error("PERMISSION_DENIED");
  }
  try {
    await auth.currentUser.getIdToken(false);
  } catch {
    // ignore transient token check failure
  }
  ensureRtdbConnection();
  return sanitizeRtdbKey(auth.currentUser.uid);
}

/**
 * Register the current logged-in browser/device in Realtime Database.
 * Uses onDisconnect so abrupt tab closes flip `online` to false automatically.
 */
export function registerTrustedDevicePresenceRtdb(
  userId: string,
  deviceId: string,
  sessionId: string
): () => void {
  const fbUser = auth.currentUser;
  if (!rtdb || !fbUser || !fbUser.emailVerified || !deviceId || !sessionId) {
    return () => {};
  }

  ensureRtdbConnection();
  const safeUid = resolveRtdbAuthKey(userId);
  const safeDeviceId = sanitizeRtdbKey(deviceId);
  const env = detectDeviceEnvironment();
  const presenceRef = ref(
    rtdb,
    `device_auth_requests/${safeUid}/${PRESENCE_PATH_SEGMENT}/${safeDeviceId}`
  );
  const connectedRef = ref(rtdb, ".info/connected");

  const writeOnlineState = () => {
    const activeUser = auth.currentUser;
    if (!activeUser || !activeUser.emailVerified) return;
    onDisconnect(presenceRef)
      .update({
        online: false,
        lastSeen: serverTimestamp(),
      })
      .catch(() => {});
    set(presenceRef, {
      deviceId,
      sessionId,
      deviceLabel: env.deviceLabel,
      os: env.os,
      browser: env.browser,
      online: true,
      loggedIn: true,
      lastSeen: serverTimestamp(),
    }).catch(() => {});
  };

  const unsubConnected = onValue(
    connectedRef,
    (snap) => {
      if (snap.val() === true) {
        writeOnlineState();
      }
    },
    () => {
      // ignore transient connectivity listener error
    }
  );

  const handleVisibility = () => {
    if (document.visibilityState === "visible") {
      ensureRtdbConnection();
      writeOnlineState();
    }
  };
  document.addEventListener("visibilitychange", handleVisibility);

  return () => {
    document.removeEventListener("visibilitychange", handleVisibility);
    unsubConnected();
  };
}

/**
 * Mark a specific device explicitly logged out & offline in RTDB.
 * MUST be awaited before signOut(auth) so the auth token is still valid.
 */
export async function markTrustedDeviceOfflineRtdb(
  userId: string,
  deviceId: string,
  sessionId?: string
): Promise<void> {
  const fbUser = auth.currentUser;
  if (!rtdb || !fbUser || !fbUser.emailVerified || !deviceId) return;

  const safeUid = resolveRtdbAuthKey(userId);
  const safeDeviceId = sanitizeRtdbKey(deviceId);
  const presenceRef = ref(
    rtdb,
    `device_auth_requests/${safeUid}/${PRESENCE_PATH_SEGMENT}/${safeDeviceId}`
  );

  try {
    await onDisconnect(presenceRef).cancel().catch(() => {});
    await update(presenceRef, {
      online: false,
      loggedIn: false,
      ...(sessionId ? { sessionId } : {}),
      lastSeen: serverTimestamp(),
    });
  } catch {
    // ignore if connection is already closed
  }
}

export function subscribeTrustedDevicePresence(
  userId: string,
  onUpdate: (presenceByDeviceId: Record<string, DevicePresenceRecord>) => void,
  onError?: (err: Error) => void
): () => void {
  const fbUser = auth.currentUser;
  if (!rtdb || !fbUser || !fbUser.emailVerified) {
    onUpdate({});
    return () => {};
  }

  ensureRtdbConnection();
  const safeUid = resolveRtdbAuthKey(userId);
  const listRef = ref(
    rtdb,
    `device_auth_requests/${safeUid}/${PRESENCE_PATH_SEGMENT}`
  );

  return onValue(
    listRef,
    (snap) => {
      if (!snap.exists()) {
        onUpdate({});
        return;
      }
      const raw = snap.val() as Record<string, DevicePresenceRecord>;
      const map: Record<string, DevicePresenceRecord> = {};
      for (const [k, item] of Object.entries(raw || {})) {
        if (item && typeof item === "object") {
          const resolvedId = item.deviceId || k;
          map[resolvedId] = {
            ...item,
            deviceId: resolvedId,
            online: item.online === true,
            loggedIn: item.loggedIn === true,
            lastSeen: typeof item.lastSeen === "number" ? item.lastSeen : 0,
          };
        }
      }
      onUpdate(map);
    },
    (err) => {
      onUpdate({});
      onError?.(err);
    }
  );
}

export async function createDeviceApprovalRequest(
  userId: string,
  purpose: DeviceApprovalPurpose,
  actionLabel: string
): Promise<DeviceAuthRequest> {
  const safeUid = await ensureVerifiedAuthSession();
  const snapshot = await detectDetailedDeviceSnapshot();
  const reqId = `req_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
  const now = Date.now();

  const payload: DeviceAuthRequest = {
    id: reqId,
    userId: auth.currentUser?.uid || userId,
    purpose,
    actionLabel: actionLabel || "帳戶安全驗證",
    requesterDeviceId: snapshot.deviceId || "unknown_device",
    deviceLabel: snapshot.deviceLabel || "未知裝置",
    os: snapshot.os || "未知系統",
    browser: snapshot.browser || "瀏覽器",
    hardware: snapshot.hardware || "標準瀏覽器環境",
    location: snapshot.location || "未識別位置",
    timezone: snapshot.timezone || "Asia/Taipei",
    status: "pending",
    createdAt: now,
    expiresAt: now + REQUEST_TTL_MS,
  };

  await set(ref(rtdb, `device_auth_requests/${safeUid}/${reqId}`), payload);
  return payload;
}

export function subscribeDeviceApprovalRequest(
  userId: string,
  requestId: string,
  onUpdate: (req: DeviceAuthRequest | null) => void,
  onError?: (err: Error) => void
): () => void {
  const fbUser = auth.currentUser;
  if (!rtdb || !fbUser || !fbUser.emailVerified || !requestId) {
    return () => {};
  }
  const safeUid = resolveRtdbAuthKey(userId);
  const reqRef = ref(rtdb, `device_auth_requests/${safeUid}/${requestId}`);
  return onValue(
    reqRef,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(snap.val() as DeviceAuthRequest);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export function subscribeIncomingDeviceApprovals(
  userId: string,
  currentDeviceId: string,
  onPendingList: (requests: DeviceAuthRequest[]) => void,
  onError?: (err: Error) => void
): () => void {
  const fbUser = auth.currentUser;
  if (!rtdb || !fbUser || !fbUser.emailVerified) {
    onPendingList([]);
    return () => {};
  }
  ensureRtdbConnection();
  const safeUid = resolveRtdbAuthKey(userId);
  const listRef = ref(rtdb, `device_auth_requests/${safeUid}`);
  return onValue(
    listRef,
    (snap) => {
      if (!snap.exists()) {
        onPendingList([]);
        return;
      }
      const raw = snap.val() as Record<string, any>;
      const now = Date.now();
      const pending = Object.entries(raw || {})
        .filter(([key]) => key !== PRESENCE_PATH_SEGMENT)
        .map(([, item]) => item as DeviceAuthRequest)
        .filter(
          (item) =>
            item &&
            typeof item.id === "string" &&
            typeof item.purpose === "string" &&
            item.status === "pending" &&
            item.requesterDeviceId !== currentDeviceId &&
            typeof item.expiresAt === "number" &&
            item.expiresAt > now
        )
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      onPendingList(pending);
    },
    (err) => {
      onPendingList([]);
      onError?.(err);
    }
  );
}

export async function respondDeviceApprovalRequest(
  userId: string,
  requestId: string,
  status: "approved" | "denied" | "cancelled",
  responderDeviceId: string
): Promise<void> {
  const safeUid = await ensureVerifiedAuthSession();
  const reqRef = ref(rtdb, `device_auth_requests/${safeUid}/${requestId}`);
  try {
    const snap = await get(reqRef);
    if (!snap.exists()) return;
  } catch {
    // Proceed with direct update fallback
  }
  await update(reqRef, {
    status,
    respondedByDeviceId: responderDeviceId,
    respondedAt: Date.now(),
  });
}
