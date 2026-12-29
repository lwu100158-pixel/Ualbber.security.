import { ref, set, update, onValue, get } from "firebase/database";
import { rtdb } from "../firebase";
import { detectDetailedDeviceSnapshot } from "./securitySession";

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

const sanitizeRtdbKey = (key: string): string =>
  (key || "unknown").replace(/[.#$\[\]/]/g, "_");

const REQUEST_TTL_MS = 5 * 60 * 1000;

export async function createDeviceApprovalRequest(
  userId: string,
  purpose: DeviceApprovalPurpose,
  actionLabel: string
): Promise<DeviceAuthRequest> {
  const snapshot = await detectDetailedDeviceSnapshot();
  const safeUid = sanitizeRtdbKey(userId);
  const reqId = `req_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
  const now = Date.now();

  const payload: DeviceAuthRequest = {
    id: reqId,
    userId,
    purpose,
    actionLabel,
    requesterDeviceId: snapshot.deviceId,
    deviceLabel: snapshot.deviceLabel,
    os: snapshot.os,
    browser: snapshot.browser,
    hardware: snapshot.hardware,
    location: snapshot.location,
    timezone: snapshot.timezone,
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
  onUpdate: (req: DeviceAuthRequest | null) => void
): () => void {
  const safeUid = sanitizeRtdbKey(userId);
  const reqRef = ref(rtdb, `device_auth_requests/${safeUid}/${requestId}`);
  return onValue(reqRef, (snap) => {
    if (!snap.exists()) {
      onUpdate(null);
      return;
    }
    onUpdate(snap.val() as DeviceAuthRequest);
  });
}

export function subscribeIncomingDeviceApprovals(
  userId: string,
  currentDeviceId: string,
  onPendingList: (requests: DeviceAuthRequest[]) => void
): () => void {
  const safeUid = sanitizeRtdbKey(userId);
  const listRef = ref(rtdb, `device_auth_requests/${safeUid}`);
  return onValue(
    listRef,
    (snap) => {
      if (!snap.exists()) {
        onPendingList([]);
        return;
      }
      const raw = snap.val() as Record<string, DeviceAuthRequest>;
      const now = Date.now();
      const pending = Object.values(raw || {})
        .filter(
          (item) =>
            item &&
            item.status === "pending" &&
            item.requesterDeviceId !== currentDeviceId &&
            (item.expiresAt || 0) > now
        )
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      onPendingList(pending);
    },
    () => {
      onPendingList([]);
    }
  );
}

export async function respondDeviceApprovalRequest(
  userId: string,
  requestId: string,
  status: "approved" | "denied" | "cancelled",
  responderDeviceId: string
): Promise<void> {
  const safeUid = sanitizeRtdbKey(userId);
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
