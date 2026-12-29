export type SensitiveVerifyActionType =
  | "delete_account"
  | "disable_2fa"
  | "revoke_other_sessions"
  | "setup_email_2fa"
  | "login_email_2fa";

export const PENDING_SENSITIVE_VERIFY_KEY = "ualbber_pending_sensitive_verify";
export const SENSITIVE_VERIFIED_EVENT_KEY = "ualbber_sensitive_verified_event";

export interface PendingSensitiveVerifyPayload {
  actionType: SensitiveVerifyActionType;
  email: string;
  createdAt: number;
}

export const buildSensitiveVerifyActionCodeSettings = (
  actionType: SensitiveVerifyActionType
) => {
  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  const url = `${baseUrl}?sensitiveVerify=${encodeURIComponent(actionType)}`;
  return {
    url,
    handleCodeInApp: true,
  };
};

export const getPendingSensitiveVerify = (): PendingSensitiveVerifyPayload | null => {
  try {
    const raw = window.localStorage.getItem(PENDING_SENSITIVE_VERIFY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingSensitiveVerifyPayload;
    if (!parsed?.actionType || !parsed?.email) return null;
    // Expire pending local state after 1 hour
    if (Date.now() - (parsed.createdAt || 0) > 60 * 60 * 1000) {
      window.localStorage.removeItem(PENDING_SENSITIVE_VERIFY_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
};

export const savePendingSensitiveVerify = (
  payload: PendingSensitiveVerifyPayload
) => {
  try {
    window.localStorage.setItem(
      PENDING_SENSITIVE_VERIFY_KEY,
      JSON.stringify(payload)
    );
  } catch {
    // Ignore storage quota errors
  }
};

export const clearPendingSensitiveVerify = () => {
  try {
    window.localStorage.removeItem(PENDING_SENSITIVE_VERIFY_KEY);
  } catch {
    // Ignore
  }
};

export const broadcastSensitiveVerifiedEvent = (
  actionType: SensitiveVerifyActionType,
  email: string
) => {
  try {
    window.localStorage.setItem(
      SENSITIVE_VERIFIED_EVENT_KEY,
      JSON.stringify({
        actionType,
        email,
        verifiedAt: Date.now(),
      })
    );
  } catch {
    // Ignore
  }
};

export const formatFirebaseEmailLinkError = (err: any): string => {
  const code = err?.code || "";
  if (code === "auth/operation-not-allowed") {
    return "系統目前尚未開放電子郵件連結驗證功能，請改用其他方式驗證或聯繫管理員。";
  }
  if (code === "auth/unauthorized-domain") {
    return "目前網址尚未取得驗證授權，請稍後再試或切換至官方網址。";
  }
  if (code === "auth/invalid-email") {
    return "電子郵件格式不正確，請重新確認。";
  }
  if (
    code === "auth/invalid-action-code" ||
    code === "auth/expired-action-code"
  ) {
    return "此無密碼驗證連結已過期或已被使用，請重新寄送。";
  }
  if (code === "auth/user-mismatch") {
    return "此驗證連結對應的信箱與目前登入的帳號不相符，請確認後重試。";
  }
  if (code === "auth/invalid-credential") {
    return "無法使用此連結完成驗證（可能此帳號未綁定信箱連結登入）。若您使用 Google 登入，請切換至「Google 快速驗證」。";
  }
  if (
    code === "auth/multi-factor-auth-required" ||
    code === "auth/multi-factor-required"
  ) {
    return "此帳戶已啟用兩步驟驗證，系統需要您輸入驗證器 App 的 6 位數動態驗證碼才能繼續。";
  }
  if (code === "auth/too-many-requests") {
    return "寄送或驗證次數過於頻繁，請稍候幾分鐘再試。";
  }
  return err?.message || "信箱驗證失敗，請稍後再試。";
};
