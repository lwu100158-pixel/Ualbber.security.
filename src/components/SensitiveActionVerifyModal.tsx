import React, { useState, useEffect, useRef } from "react";
import {
  ShieldAlert,
  KeyRound,
  Mail,
  X,
  CheckCircle2,
  AlertTriangle,
  Lock,
  RefreshCw,
  Link2,
} from "lucide-react";
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  isSignInWithEmailLink,
  multiFactor,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendSignInLinkToEmail,
} from "firebase/auth";
import { auth } from "../firebase";
import {
  SENSITIVE_VERIFIED_EVENT_KEY,
  SensitiveVerifyActionType,
  buildSensitiveVerifyActionCodeSettings,
  clearPendingSensitiveVerify,
  formatFirebaseEmailLinkError,
  savePendingSensitiveVerify,
} from "../lib/firebaseEmailLink";

export type SensitiveActionType = SensitiveVerifyActionType;

interface SensitiveActionVerifyModalProps {
  isOpen: boolean;
  actionType: SensitiveActionType;
  userEmail?: string;
  onClose: () => void;
  onVerified: () => void | Promise<void>;
}

const ACTION_META: Record<
  SensitiveActionType,
  { title: string; desc: string; confirmLabel: string; tone: "rose" | "amber" }
> = {
  delete_account: {
    title: "永久刪除帳戶 · 二次身份確認",
    desc: "此操作將永久移除您的個人檔案與所有資料且無法復原，請先完成身份二次驗證。",
    confirmLabel: "驗證並永久刪除帳戶",
    tone: "rose",
  },
  disable_2fa: {
    title: "停用兩步驟驗證 · 二次身份確認",
    desc: "停用兩步驟驗證會降低帳戶安全性，請先完成身份二次驗證。",
    confirmLabel: "驗證並停用兩步驟驗證",
    tone: "amber",
  },
  revoke_other_sessions: {
    title: "登出所有其他裝置 · 二次身份確認",
    desc: "即將強制中斷其他已登入裝置的工作階段，請先確認為本人操作。",
    confirmLabel: "驗證並踢除其他裝置",
    tone: "amber",
  },
  setup_email_2fa: {
    title: "啟用電子郵件兩步驟驗證 · 身份確認",
    desc: "系統將透過官方驗證連結確認您的信箱與目前裝置的受信任狀態。",
    confirmLabel: "驗證並啟用郵件兩步驟驗證",
    tone: "amber",
  },
  login_email_2fa: {
    title: "電子郵件登入驗證 · 身份確認",
    desc: "請透過官方信箱驗證連結完成登入身分與裝置信任驗證。",
    confirmLabel: "驗證並允許此裝置登入",
    tone: "amber",
  },
};

export const SensitiveActionVerifyModal: React.FC<
  SensitiveActionVerifyModalProps
> = ({ isOpen, actionType, userEmail, onClose, onVerified }) => {
  const [method, setMethod] = useState<"google" | "email_link">("email_link");
  const [linkSent, setLinkSent] = useState(false);
  const [sentAt, setSentAt] = useState<number>(0);
  const [pastedLink, setPastedLink] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [infoMsg, setInfoMsg] = useState("");
  const hasHandledCrossTabRef = useRef(false);

  const fbUser = auth.currentUser;
  const hasGoogleProvider = Boolean(
    fbUser?.providerData?.some((p) => p.providerId === "google.com")
  );
  const effectiveEmail = (userEmail || fbUser?.email || "").trim().toLowerCase();
  const has2FA = Boolean(
    fbUser && multiFactor(fbUser).enrolledFactors.length > 0
  );

  const onVerifiedRef = useRef(onVerified);
  onVerifiedRef.current = onVerified;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    setMethod(hasGoogleProvider ? "google" : "email_link");
    setLinkSent(false);
    setSentAt(0);
    setPastedLink("");
    setErrorMsg("");
    setInfoMsg("");
    setIsSending(false);
    setIsVerifying(false);
    hasHandledCrossTabRef.current = false;
  }, [isOpen, hasGoogleProvider]);

  // Listen for cross-tab completion when the user clicks the Firebase email link in another tab
  useEffect(() => {
    if (!isOpen || !linkSent) return;

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== SENSITIVE_VERIFIED_EVENT_KEY || !event.newValue) return;
      if (hasHandledCrossTabRef.current) return;
      try {
        const payload = JSON.parse(event.newValue);
        if (
          payload?.actionType === actionType &&
          payload?.email?.toLowerCase() === effectiveEmail &&
          payload?.verifiedAt >= sentAt
        ) {
          hasHandledCrossTabRef.current = true;
          clearPendingSensitiveVerify();
          setInfoMsg("已完成無密碼信箱驗證，正在執行操作...");
          void (async () => {
            try {
              await onVerifiedRef.current();
              onCloseRef.current();
            } catch (err: any) {
              setErrorMsg(err?.message || "執行操作失敗，請重試");
              hasHandledCrossTabRef.current = false;
            }
          })();
        }
      } catch {
        // Ignore malformed storage event
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [isOpen, linkSent, actionType, effectiveEmail, sentAt]);

  if (!isOpen) return null;

  const meta = ACTION_META[actionType];

  const handleSendVerificationLink = async () => {
    if (!effectiveEmail) {
      setErrorMsg("找不到可收信的電子郵件地址，請改用 Google 快速驗證。");
      return;
    }
    setIsSending(true);
    setErrorMsg("");
    setInfoMsg("");
    try {
      const actionCodeSettings = buildSensitiveVerifyActionCodeSettings(actionType);
      await sendSignInLinkToEmail(auth, effectiveEmail, actionCodeSettings);
      const now = Date.now();
      savePendingSensitiveVerify({
        actionType,
        email: effectiveEmail,
        createdAt: now,
      });
      setSentAt(now);
      setLinkSent(true);
      setInfoMsg(
        `已寄出無密碼驗證連結至 ${effectiveEmail}。點擊信中連結即可自動完成驗證，或將連結貼回下方。`
      );
    } catch (err: any) {
      setErrorMsg(formatFirebaseEmailLinkError(err));
    } finally {
      setIsSending(false);
    }
  };

  const handleVerifyGoogle = async () => {
    if (!auth.currentUser) {
      setErrorMsg("請先確認目前處於登入狀態，或改用無密碼信箱驗證。");
      return;
    }
    setIsVerifying(true);
    setErrorMsg("");
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await reauthenticateWithPopup(auth.currentUser, provider);
      await onVerified();
      onClose();
    } catch (err: any) {
      if (err?.code === "auth/popup-closed-by-user") {
        setErrorMsg("您已關閉 Google 驗證視窗，若需繼續請再試一次。");
      } else if (err?.code === "auth/user-mismatch") {
        setErrorMsg("選擇的 Google 帳號與目前登入帳號不相符，請重新選擇。");
      } else {
        setErrorMsg(err?.message || "Google 重新驗證失敗，請改用無密碼信箱驗證。");
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const handleVerifyPastedLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedLink = pastedLink.trim();
    if (!effectiveEmail) {
      setErrorMsg("找不到可驗證的電子郵件地址。");
      return;
    }
    if (!trimmedLink || !isSignInWithEmailLink(auth, trimmedLink)) {
      setErrorMsg("貼上的網址不是有效的無密碼驗證連結，請從信件複製完整連結。");
      return;
    }
    if (!auth.currentUser) {
      setErrorMsg("找不到目前的登入狀態，請重新登入後再試。");
      return;
    }

    setIsVerifying(true);
    setErrorMsg("");
    try {
      const credential = EmailAuthProvider.credentialWithLink(
        effectiveEmail,
        trimmedLink
      );
      await reauthenticateWithCredential(auth.currentUser, credential);
      clearPendingSensitiveVerify();
      await onVerified();
      onClose();
    } catch (err: any) {
      setErrorMsg(formatFirebaseEmailLinkError(err));
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[70] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn"
    >
      <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-5 animate-scaleUp">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                meta.tone === "rose"
                  ? "bg-rose-100 text-rose-600"
                  : "bg-amber-100 text-amber-600"
              }`}
            >
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-900">
                {meta.title}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                {meta.desc}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Method Tabs */}
        <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
          {hasGoogleProvider && (
            <button
              type="button"
              onClick={() => {
                setMethod("google");
                setErrorMsg("");
              }}
              className={`py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                method === "google"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <Lock className="w-3.5 h-3.5 text-emerald-600" />
              <span>Google 快速驗證</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setMethod("email_link");
              setErrorMsg("");
            }}
            className={`${
              hasGoogleProvider ? "" : "col-span-2"
            } py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              method === "email_link"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <Mail className="w-3.5 h-3.5 text-emerald-600" />
            <span>無密碼信箱驗證</span>
          </button>
        </div>

        {has2FA && actionType === "disable_2fa" && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] text-emerald-900 flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>您已啟用兩步驟驗證，完成本人重新驗證後即可安全變更安全設定。</span>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-bold text-rose-700 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{errorMsg}</span>
          </div>
        )}

        {infoMsg && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-800 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            <span className="leading-relaxed">{infoMsg}</span>
          </div>
        )}

        {method === "google" && hasGoogleProvider ? (
          <div className="space-y-3">
            <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-200/80">
              點擊下方按鈕重新登入您的 Google 帳號（{effectiveEmail || "目前帳號"}）即可完成敏感操作授權。
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleVerifyGoogle}
                disabled={isVerifying}
                className={`px-4 py-2.5 text-xs font-bold text-white rounded-xl cursor-pointer shadow-xs disabled:opacity-50 ${
                  meta.tone === "rose"
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-slate-900 hover:bg-emerald-700"
                }`}
              >
                {isVerifying ? "正在開啟驗證..." : meta.confirmLabel}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleVerifyPastedLink} className="space-y-4">
            <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-slate-500">驗證信箱</p>
                <p className="text-xs font-bold text-slate-800 truncate">
                  {effectiveEmail || "未設定信箱"}
                </p>
              </div>
              <button
                type="button"
                onClick={handleSendVerificationLink}
                disabled={isSending || !effectiveEmail}
                className="px-3 py-1.5 bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-bold cursor-pointer shrink-0 flex items-center gap-1 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSending ? "animate-spin" : ""}`} />
                <span>{linkSent ? "重新寄送" : "寄送驗證連結"}</span>
              </button>
            </div>

            {linkSent ? (
              <div className="space-y-2.5">
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  您可以直接點擊信中的連結（將自動完成驗證），或將信中完整連結貼到下方立即驗證：
                </p>
                <div className="relative">
                  <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="url"
                    value={pastedLink}
                    onChange={(e) => setPastedLink(e.target.value)}
                    placeholder="貼上信箱驗證連結（選填）"
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-400"
                  />
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-slate-500 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-200/70">
                改用官方無密碼登入連結驗證身分，免記密碼與繁瑣設定，更安全也更穩定。
              </p>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={isVerifying || !pastedLink.trim()}
                className={`px-4 py-2.5 text-xs font-bold text-white rounded-xl cursor-pointer shadow-xs disabled:opacity-50 ${
                  meta.tone === "rose"
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-slate-900 hover:bg-emerald-700"
                }`}
              >
                {isVerifying ? "驗證中..." : meta.confirmLabel}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
