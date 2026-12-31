import React, { useState, useEffect, useRef } from "react";
import {
  ShieldCheck,
  ShieldAlert,
  KeyRound,
  Mail,
  Smartphone,
  Lock,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Link2,
  ArrowRight,
  LogOut,
  Check,
  Laptop,
  MapPin,
  Cpu,
} from "lucide-react";
import {
  EmailAuthProvider,
  getMultiFactorResolver,
  GoogleAuthProvider,
  isSignInWithEmailLink,
  MultiFactorResolver,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendSignInLinkToEmail,
  TotpMultiFactorGenerator,
} from "firebase/auth";
import { auth } from "../firebase";
import { TrustedDevice } from "../types";
import {
  SENSITIVE_VERIFIED_EVENT_KEY,
  SensitiveVerifyActionType,
  buildSensitiveVerifyActionCodeSettings,
  clearPendingSensitiveVerify,
  formatFirebaseEmailLinkError,
  savePendingSensitiveVerify,
} from "../lib/firebaseEmailLink";
import {
  DeviceApprovalPurpose,
  DeviceAuthRequest,
  DevicePresenceRecord,
  createDeviceApprovalRequest,
  ensureRtdbConnection,
  formatDeviceVerificationError,
  isTrustedDeviceOnlineAndLoggedIn,
  respondDeviceApprovalRequest,
  subscribeDeviceApprovalRequest,
  subscribeTrustedDevicePresence,
} from "../lib/deviceVerification";
import { getOrCreateDeviceId } from "../lib/securitySession";

export type VerifyContextKind =
  | "login_2fa"
  | "new_device"
  | "delete_account"
  | "disable_2fa"
  | "revoke_other_sessions"
  | "setup_email_2fa";

interface AccountVerifyPageProps {
  isOpen: boolean;
  context: VerifyContextKind;
  userId?: string;
  userEmail?: string;
  trustedDevices?: TrustedDevice[];
  email2faEnabled?: boolean;
  device2faEnabled?: boolean;
  // Optional Firebase native MFA resolver (when verifying TOTP before login completes)
  totpResolver?: MultiFactorResolver | null;
  onResolveTotp?: (code: string) => Promise<void>;
  onVerified: () => Promise<void> | void;
  onCancel: () => void;
  cancelLabel?: string;
}

type ActiveMethod = "choose" | "totp" | "device" | "email" | "google";

const CONTEXT_META: Record<
  VerifyContextKind,
  { subtitle: string; actionLabel: string; purpose: DeviceApprovalPurpose }
> = {
  login_2fa: {
    subtitle: "偵測到您的帳戶已開啟兩步驟驗證，請選擇可用的驗證方式確認本人身分。",
    actionLabel: "登入兩步驟驗證",
    purpose: "login",
  },
  new_device: {
    subtitle: "偵測到從未紀錄的新裝置或瀏覽器登入您的帳戶，請完成安全驗證。",
    actionLabel: "新裝置安全登入授權",
    purpose: "new_device",
  },
  delete_account: {
    subtitle: "即將永久刪除您的 ualbber 帳戶與所有資料，請先完成身份安全驗證。",
    actionLabel: "永久刪除帳戶授權",
    purpose: "sensitive_action",
  },
  disable_2fa: {
    subtitle: "停用兩步驟驗證將降低帳戶防護強度，請先完成身份驗證確認。",
    actionLabel: "停用兩步驟驗證授權",
    purpose: "sensitive_action",
  },
  revoke_other_sessions: {
    subtitle: "即將遠端登出所有其他裝置的工作階段，請先確認為本人操作。",
    actionLabel: "踢除其他裝置授權",
    purpose: "sensitive_action",
  },
  setup_email_2fa: {
    subtitle: "啟用兩步驟驗證前，將透過官方無密碼信箱驗證連結確認您的信箱與身分。",
    actionLabel: "啟用兩步驟驗證授權",
    purpose: "sensitive_action",
  },
};

export const AccountVerifyPage: React.FC<AccountVerifyPageProps> = ({
  isOpen,
  context,
  userId,
  userEmail,
  trustedDevices = [],
  email2faEnabled = false,
  device2faEnabled = false,
  totpResolver = null,
  onResolveTotp,
  onVerified,
  onCancel,
  cancelLabel,
}) => {
  const [activeMethod, setActiveMethod] = useState<ActiveMethod>("choose");
  const [errorMsg, setErrorMsg] = useState("");
  const [infoMsg, setInfoMsg] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  // TOTP code state
  const [totpCode, setTotpCode] = useState("");
  const [dynamicTotpResolver, setDynamicTotpResolver] =
    useState<MultiFactorResolver | null>(null);
  const activeTotpResolver = totpResolver || dynamicTotpResolver;

  // RTDB Device Approval & Live Presence state
  const [activeRequest, setActiveRequest] = useState<DeviceAuthRequest | null>(null);
  const [devicePresenceMap, setDevicePresenceMap] = useState<
    Record<string, DevicePresenceRecord>
  >({});
  const [presenceLoaded, setPresenceLoaded] = useState(false);
  const deviceHandledRef = useRef(false);

  // Email link state
  const [linkSent, setLinkSent] = useState(false);
  const [sentAt, setSentAt] = useState(0);
  const [pastedLink, setPastedLink] = useState("");
  const emailHandledRef = useRef(false);

  const currentDeviceId = getOrCreateDeviceId();
  const fbUser = auth.currentUser;
  const effectiveEmail = (userEmail || fbUser?.email || "").trim().toLowerCase();
  const hasGoogleProvider = Boolean(
    fbUser?.providerData?.some((p) => p.providerId === "google.com")
  );

  // Filter out the requesting device when checking if another trusted device can approve
  const otherTrustedDevices = (trustedDevices || []).filter(
    (d) => d.id !== currentDeviceId
  );
  const onlineOtherTrustedDevices = otherTrustedDevices.filter((d) =>
    isTrustedDeviceOnlineAndLoggedIn(devicePresenceMap[d.id])
  );
  const onlineAnyOtherDevice = (
    Object.values(devicePresenceMap) as DevicePresenceRecord[]
  ).filter(
    (p) => p.deviceId !== currentDeviceId && isTrustedDeviceOnlineAndLoggedIn(p)
  );
  const availableOnlineCount =
    otherTrustedDevices.length > 0
      ? onlineOtherTrustedDevices.length
      : onlineAnyOtherDevice.length;
  const hasAnyOnlineTrustedDevice = availableOnlineCount > 0;

  const canUseDeviceVerify =
    !totpResolver &&
    Boolean(userId) &&
    (otherTrustedDevices.length > 0 ||
      device2faEnabled ||
      (trustedDevices || []).length > 0);
  const canUseEmailVerify =
    !totpResolver && Boolean(effectiveEmail) && Boolean(fbUser);
  const canUseGoogleVerify = !totpResolver && hasGoogleProvider && Boolean(fbUser);

  const emailActionType: SensitiveVerifyActionType =
    context === "delete_account" ||
    context === "disable_2fa" ||
    context === "revoke_other_sessions" ||
    context === "setup_email_2fa"
      ? context
      : "login_email_2fa";

  const onVerifiedRef = useRef(onVerified);
  onVerifiedRef.current = onVerified;

  useEffect(() => {
    if (!isOpen) return;
    const shouldStartWithPasswordlessEmail =
      !totpResolver &&
      context === "setup_email_2fa" &&
      Boolean(effectiveEmail) &&
      Boolean(fbUser) &&
      !hasGoogleProvider;
    setActiveMethod(
      totpResolver ? "totp" : shouldStartWithPasswordlessEmail ? "email" : "choose"
    );
    setErrorMsg("");
    setInfoMsg("");
    setIsBusy(false);
    setTotpCode("");
    setDynamicTotpResolver(null);
    setActiveRequest(null);
    setLinkSent(false);
    setSentAt(0);
    setPastedLink("");
    deviceHandledRef.current = false;
    emailHandledRef.current = false;
  }, [isOpen, context, totpResolver, effectiveEmail, fbUser, hasGoogleProvider]);

  // Subscribe to live trusted-device logged-in/online presence in RTDB
  useEffect(() => {
    if (!isOpen || !userId || !fbUser?.emailVerified) {
      setDevicePresenceMap({});
      setPresenceLoaded(false);
      return;
    }
    ensureRtdbConnection();
    const unsub = subscribeTrustedDevicePresence(
      userId,
      (map) => {
        setDevicePresenceMap(map);
        setPresenceLoaded(true);
      },
      () => {
        setPresenceLoaded(true);
      }
    );
    return () => unsub();
  }, [isOpen, userId, fbUser?.emailVerified]);

  // Listen to RTDB device approval status
  useEffect(() => {
    if (!isOpen || !userId || !activeRequest?.id) return;
    const unsub = subscribeDeviceApprovalRequest(
      userId,
      activeRequest.id,
      (req) => {
        if (!req) return;
        setActiveRequest(req);
        if (req.status === "approved" && !deviceHandledRef.current) {
          deviceHandledRef.current = true;
          setInfoMsg("已收到受信任裝置的授權確認！正在完成驗證...");
          window.setTimeout(() => {
            void onVerifiedRef.current();
          }, 450);
        } else if (req.status === "denied") {
          setErrorMsg("您的驗證請求已在受信任裝置端遭到拒絕。若非本人操作，建議檢查帳戶登入活動。");
        }
      },
      (err) => {
        setErrorMsg(formatDeviceVerificationError(err));
      }
    );
    return () => unsub();
  }, [isOpen, userId, activeRequest?.id]);

  // Cross-tab listener for Firebase Email Link verification
  useEffect(() => {
    if (!isOpen || activeMethod !== "email" || !linkSent) return;

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== SENSITIVE_VERIFIED_EVENT_KEY || !event.newValue) return;
      if (emailHandledRef.current) return;
      try {
        const payload = JSON.parse(event.newValue);
        if (
          payload?.actionType === emailActionType &&
          payload?.email?.toLowerCase() === effectiveEmail &&
          payload?.verifiedAt >= sentAt
        ) {
          emailHandledRef.current = true;
          clearPendingSensitiveVerify();
          setInfoMsg("已完成無密碼信箱驗證，正在進入下一步...");
          void (async () => {
            try {
              await onVerifiedRef.current();
            } catch (err: any) {
              setErrorMsg(err?.message || "完成驗證時發生錯誤");
              emailHandledRef.current = false;
            }
          })();
        }
      } catch {
        // Ignore malformed event
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [isOpen, activeMethod, linkSent, emailActionType, effectiveEmail, sentAt]);

  if (!isOpen) return null;

  const meta = CONTEXT_META[context];

  const handleSubmitTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (totpCode.length !== 6) return;
    setIsBusy(true);
    setErrorMsg("");
    try {
      if (onResolveTotp && totpResolver) {
        await onResolveTotp(totpCode);
      } else if (dynamicTotpResolver) {
        const totpHint =
          dynamicTotpResolver.hints.find(
            (h) => h.factorId === TotpMultiFactorGenerator.FACTOR_ID
          ) || dynamicTotpResolver.hints[0];
        if (!totpHint) {
          throw new Error("找不到可用的兩步驟驗證器設定。");
        }
        const assertion = TotpMultiFactorGenerator.assertionForSignIn(
          totpHint.uid,
          totpCode.trim()
        );
        await dynamicTotpResolver.resolveSignIn(assertion);
        setDynamicTotpResolver(null);
        await onVerified();
      }
    } catch (err: any) {
      const code = err?.code || "";
      if (code === "auth/invalid-verification-code") {
        setErrorMsg("驗證碼不正確，請確認驗證器 App 顯示的 6 位數代碼。");
      } else if (code === "auth/code-expired") {
        setErrorMsg("驗證碼已過期，請重新輸入最新代碼。");
      } else {
        setErrorMsg(err?.message || "兩步驟驗證失敗，請重試。");
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleStartDeviceApproval = async () => {
    if (!userId) return;
    if (!fbUser) {
      setErrorMsg("尚未偵測到有效的登入狀態，請重新登入後再試。");
      return;
    }
    if (presenceLoaded && !hasAnyOnlineTrustedDevice) {
      setActiveMethod("choose");
      setErrorMsg(
        "目前沒有已登入且在線的受信任裝置。請先在受信任裝置登入帳號，或直接改用郵件驗證連結／Google 快速驗證。"
      );
      return;
    }
    setActiveMethod("device");
    setErrorMsg("");
    setInfoMsg("");
    setIsBusy(true);
    deviceHandledRef.current = false;
    try {
      ensureRtdbConnection();
      const req = await createDeviceApprovalRequest(
        userId,
        meta.purpose,
        meta.actionLabel
      );
      setActiveRequest(req);
    } catch (err: any) {
      setErrorMsg(formatDeviceVerificationError(err));
    } finally {
      setIsBusy(false);
    }
  };

  const handleCancelDeviceRequest = async () => {
    if (userId && activeRequest && activeRequest.status === "pending") {
      await respondDeviceApprovalRequest(
        userId,
        activeRequest.id,
        "cancelled",
        currentDeviceId
      ).catch(() => {});
    }
    setActiveRequest(null);
    setActiveMethod("choose");
    setErrorMsg("");
  };

  const handleSendEmailLink = async () => {
    if (!effectiveEmail) {
      setErrorMsg("找不到可收信的電子郵件地址。");
      return;
    }
    setIsBusy(true);
    setErrorMsg("");
    setInfoMsg("");
    try {
      const settings = buildSensitiveVerifyActionCodeSettings(emailActionType);
      await sendSignInLinkToEmail(auth, effectiveEmail, settings);
      const now = Date.now();
      savePendingSensitiveVerify({
        actionType: emailActionType,
        email: effectiveEmail,
        createdAt: now,
      });
      setSentAt(now);
      setLinkSent(true);
      setInfoMsg(
        `已寄出官方驗證連結至 ${effectiveEmail}，請點擊信中連結（此畫面將自動完成）或將完整連結貼到下方。`
      );
    } catch (err: any) {
      setErrorMsg(formatFirebaseEmailLinkError(err));
    } finally {
      setIsBusy(false);
    }
  };

  const handleVerifyPastedLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = pastedLink.trim();
    if (!effectiveEmail) {
      setErrorMsg("找不到可驗證的信箱。");
      return;
    }
    if (!trimmed || !isSignInWithEmailLink(auth, trimmed)) {
      setErrorMsg("貼上的網址不是有效的無密碼驗證連結，請複製信件完整連結。");
      return;
    }
    if (!auth.currentUser) {
      setErrorMsg("找不到目前登入階段，請重新登入後再試。");
      return;
    }
    setIsBusy(true);
    setErrorMsg("");
    try {
      const credential = EmailAuthProvider.credentialWithLink(
        effectiveEmail,
        trimmed
      );
      await reauthenticateWithCredential(auth.currentUser, credential);
      clearPendingSensitiveVerify();
      await onVerified();
    } catch (err: any) {
      if (
        err?.code === "auth/multi-factor-auth-required" ||
        err?.code === "auth/multi-factor-required"
      ) {
        try {
          const resolver = getMultiFactorResolver(auth, err);
          setDynamicTotpResolver(resolver);
          setActiveMethod("totp");
          setInfoMsg("已確認第一階段信箱驗證，請輸入驗證器 App 的 6 位數驗證碼完成登入。");
          return;
        } catch {
          // fallback to error message
        }
      }
      setErrorMsg(formatFirebaseEmailLinkError(err));
    } finally {
      setIsBusy(false);
    }
  };

  const handleGoogleVerify = async () => {
    if (!auth.currentUser) return;
    setIsBusy(true);
    setErrorMsg("");
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await reauthenticateWithPopup(auth.currentUser, provider);
      await onVerified();
    } catch (err: any) {
      if (
        err?.code === "auth/multi-factor-auth-required" ||
        err?.code === "auth/multi-factor-required"
      ) {
        try {
          const resolver = getMultiFactorResolver(auth, err);
          setDynamicTotpResolver(resolver);
          setActiveMethod("totp");
          setInfoMsg("已確認 Google 身分，請輸入驗證器 App 的 6 位數驗證碼完成安全驗證。");
          return;
        } catch {
          // fallback to error message
        }
      }
      if (err?.code === "auth/popup-closed-by-user") {
        setErrorMsg("您已關閉 Google 驗證視窗，若需繼續請重試。");
      } else if (err?.code === "auth/user-mismatch") {
        setErrorMsg("所選 Google 帳號與目前登入帳戶不相符。");
      } else {
        setErrorMsg(err?.message || "Google 重新驗證失敗，請改用其他方式。");
      }
    } finally {
      setIsBusy(false);
    }
  };

  // Prevent dead-end if somehow no method is flagged on a non-TOTP prompt
  const noMethodListed =
    !totpResolver && !canUseDeviceVerify && !canUseEmailVerify && !canUseGoogleVerify;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="帳戶安全驗證"
      className="fixed inset-0 z-[950] bg-[#FAF9F6] dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-y-auto flex flex-col justify-between p-4 sm:p-8"
    >
      <div className="flex items-center justify-between max-w-xl w-full mx-auto py-2">
        <span className="text-sm font-black tracking-tight text-emerald-700 dark:text-emerald-400">
          ualbber 安全中心
        </span>
        {effectiveEmail && (
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
            {effectiveEmail}
          </span>
        )}
      </div>

      <main className="flex-1 flex items-center justify-center py-6">
        <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 sm:p-9 shadow-xl shadow-slate-900/5 dark:shadow-black/40 space-y-6 animate-fadeIn">
          {/* Top Shield Icon & Unified Required Title */}
          <div className="text-center space-y-3">
            <div className="w-16 h-16 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/70 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center">
              {context === "delete_account" ? (
                <ShieldAlert className="w-8 h-8 text-rose-600 dark:text-rose-400" />
              ) : (
                <ShieldCheck className="w-8 h-8" />
              )}
            </div>
            <div className="space-y-1.5">
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white leading-snug">
                為了保護您的帳戶，我們需要您完成驗證
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed max-w-md mx-auto">
                {meta.subtitle}
              </p>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{infoMsg}</span>
            </div>
          )}

          {/* METHOD LIST VIEW */}
          {activeMethod === "choose" && (
            <div className="space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 px-1">
                可用的兩步驟驗證方式
              </p>

              {canUseDeviceVerify && (
                <button
                  type="button"
                  onClick={handleStartDeviceApproval}
                  className={`w-full p-4 rounded-2xl border transition-all text-left flex items-center justify-between gap-4 cursor-pointer group ${
                    presenceLoaded && !hasAnyOnlineTrustedDevice
                      ? "border-amber-200 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/20 hover:border-amber-400"
                      : "border-slate-200 dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-800/60 hover:border-emerald-500"
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <Smartphone className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                        <span>使用受信任裝置授權</span>
                        {!presenceLoaded ? (
                          <span className="text-[11px] font-bold text-slate-400">
                            檢查狀態中
                          </span>
                        ) : hasAnyOnlineTrustedDevice ? (
                          <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                            即時在線
                          </span>
                        ) : (
                          <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                            裝置目前離線或已登出
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {!presenceLoaded
                          ? "正在確認受信任裝置是否處於登入狀態..."
                          : hasAnyOnlineTrustedDevice
                          ? `向已登入的受信任裝置發送即時確認畫面（${availableOnlineCount} 台在線）`
                          : "請先在受信任裝置登入，或直接改用下方郵件／Google 驗證"}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 shrink-0" />
                </button>
              )}

              {canUseEmailVerify && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveMethod("email");
                    setErrorMsg("");
                  }}
                  className="w-full p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-800/60 hover:border-emerald-500 transition-all text-left flex items-center justify-between gap-4 cursor-pointer group"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <Mail className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <span>使用郵件驗證連結</span>
                        {email2faEnabled && (
                          <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                            官方連結
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        發送無密碼驗證連結至 {effectiveEmail}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 shrink-0" />
                </button>
              )}

              {canUseGoogleVerify && (
                <button
                  type="button"
                  onClick={handleGoogleVerify}
                  disabled={isBusy}
                  className="w-full p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-800/60 hover:border-emerald-500 transition-all text-left flex items-center justify-between gap-4 cursor-pointer group disabled:opacity-50"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <Lock className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        使用 Google 帳號快速驗證
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        重新確認您的 Google 登入身分立即通過
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 shrink-0" />
                </button>
              )}

              {noMethodListed && (
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 space-y-3 text-center">
                  <p>目前未偵測到其他可用的遠端驗證器，可直接確認繼續。</p>
                  <button
                    type="button"
                    onClick={() => void onVerified()}
                    className="px-5 py-2.5 bg-emerald-600 text-white font-bold rounded-xl cursor-pointer"
                  >
                    確認繼續
                  </button>
                </div>
              )}
            </div>
          )}

          {/* NATIVE FIREBASE TOTP CHALLENGE */}
          {activeMethod === "totp" && activeTotpResolver && (
            <form onSubmit={handleSubmitTotp} className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#FAF9F6] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center gap-3">
                <KeyRound className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div className="text-xs">
                  <p className="font-bold text-slate-900 dark:text-white">
                    第三方驗證器 (Authenticator)
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                    請輸入驗證器 App 上顯示的 6 位數動態驗證碼
                  </p>
                </div>
              </div>

              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ""))}
                placeholder="輸入 6 位數驗證碼"
                autoFocus
                className="w-full px-4 py-3.5 bg-[#FAF9F6] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-center font-mono text-xl font-black tracking-[0.4em] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />

              <button
                type="submit"
                disabled={isBusy || totpCode.length !== 6}
                className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-bold rounded-2xl cursor-pointer transition-colors"
              >
                {isBusy ? "驗證中..." : "確認並繼續"}
              </button>
            </form>
          )}

          {/* TWO-DEVICE REALTIME DATABASE APPROVAL WAIT VIEW */}
          {activeMethod === "device" && (
            <div className="space-y-4">
              <div className="p-5 rounded-2xl bg-[#FAF9F6] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        activeRequest?.status === "approved"
                          ? "bg-emerald-500 text-white"
                          : "bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400"
                      }`}
                    >
                      {activeRequest?.status === "approved" ? (
                        <Check className="w-5 h-5" />
                      ) : (
                        <Laptop className="w-5 h-5 animate-pulse" />
                      )}
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {activeRequest?.status === "approved"
                          ? "已獲受信任裝置授權"
                          : activeRequest?.status === "denied"
                          ? "受信任裝置已拒絕請求"
                          : "等待受信任裝置點擊「授權」..."}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {activeRequest?.status === "pending"
                          ? "請開啟另一台已登入此帳號的裝置，在跳出的安全確認畫面上點選授權"
                          : "透過即時連線同步驗證狀態"}
                      </p>
                    </div>
                  </div>
                </div>

                {activeRequest?.status === "pending" &&
                  presenceLoaded &&
                  !hasAnyOnlineTrustedDevice && (
                    <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-[11px] font-bold text-amber-800 dark:text-amber-300 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span className="leading-relaxed">
                        偵測到您的受信任裝置已登出或離線，可能無法即時收到確認畫面。請在該裝置重新登入，或點選下方「更換其他驗證方式」。
                      </span>
                    </div>
                  )}

                {activeRequest && (
                  <div className="pt-3 border-t border-slate-200/70 dark:border-slate-700/70 grid grid-cols-1 gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <div className="flex items-center gap-2">
                      <Smartphone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>送出裝置：{activeRequest.deviceLabel}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>位置推測：{activeRequest.location}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Cpu className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>硬體環境：{activeRequest.hardware}</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleCancelDeviceRequest}
                  className="flex-1 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  更換其他驗證方式
                </button>
                <button
                  type="button"
                  onClick={handleStartDeviceApproval}
                  disabled={isBusy}
                  className="flex-1 py-3 rounded-xl bg-slate-900 dark:bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? "animate-spin" : ""}`} />
                  <span>重新發送請求</span>
                </button>
              </div>
            </div>
          )}

          {/* FIREBASE EMAIL LINK VIEW */}
          {activeMethod === "email" && (
            <form onSubmit={handleVerifyPastedLink} className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#FAF9F6] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    驗證信箱
                  </p>
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {effectiveEmail}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSendEmailLink}
                  disabled={isBusy}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? "animate-spin" : ""}`} />
                  <span>{linkSent ? "重新寄送" : "寄送驗證連結"}</span>
                </button>
              </div>

              {linkSent && (
                <div className="relative">
                  <Link2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="url"
                    value={pastedLink}
                    onChange={(e) => setPastedLink(e.target.value)}
                    placeholder="或貼上信件中的完整驗證連結"
                    className="w-full pl-10 pr-3.5 py-2.5 bg-[#FAF9F6] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white"
                  />
                </div>
              )}

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setActiveMethod("choose");
                    setErrorMsg("");
                  }}
                  className="px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  返回選擇
                </button>
                <button
                  type="submit"
                  disabled={isBusy || !pastedLink.trim()}
                  className="flex-1 py-3 bg-slate-950 dark:bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold rounded-xl cursor-pointer"
                >
                  {isBusy ? "驗證中..." : "完成信箱驗證"}
                </button>
              </div>
            </form>
          )}

          {/* Footer Cancel / Switch Account Action */}
          <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 text-center">
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer py-1"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{cancelLabel || "取消並登出目前帳號"}</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
