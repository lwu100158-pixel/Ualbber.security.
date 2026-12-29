import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  UserCircle2,
  ShieldCheck,
  KeyRound,
  Mail,
  Smartphone,
  Laptop,
  Users,
  Search,
  Check,
  ArrowRight,
  ChevronLeft,
  Camera,
  Upload,
  RotateCcw,
  Calendar,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Copy,
  RefreshCw,
  Link2,
  UserPlus,
  MapPin,
  Cpu,
} from "lucide-react";
import QRCode from "qrcode";
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  isSignInWithEmailLink,
  multiFactor,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendSignInLinkToEmail,
  TotpMultiFactorGenerator,
  TotpSecret,
} from "firebase/auth";
import { auth } from "../firebase";
import { User, TimeLimitCycle, TimeLimitConfig, TrustedDevice } from "../types";
import {
  compressImage,
  validateTimeLimitMinutes,
  getTimeLimitBounds,
  PRESET_AVATARS,
  formatHandle,
} from "../utils";
import {
  SENSITIVE_VERIFIED_EVENT_KEY,
  buildSensitiveVerifyActionCodeSettings,
  clearPendingSensitiveVerify,
  formatFirebaseEmailLinkError,
  savePendingSensitiveVerify,
} from "../lib/firebaseEmailLink";
import {
  DetailedDeviceSnapshot,
  detectDetailedDeviceSnapshot,
} from "../lib/securitySession";
import { showToast } from "../lib/appDialog";

export interface AccountSetupCompletionPayload {
  name: string;
  username: string;
  avatar: string;
  bio: string;
  birthDate: string | null;
  timeLimit: TimeLimitConfig;
  trustedDevices: TrustedDevice[];
  knownDeviceIds: string[];
  device2faEnabled: boolean;
  email2faEnabled: boolean;
  selectedFriendIds: string[];
}

interface AccountSetupWizardProps {
  isOpen: boolean;
  initialEmail: string;
  initialDisplayName: string;
  initialUsername: string;
  initialAvatar: string;
  defaultAvatarSvg: string;
  suggestedUsers: User[];
  currentUserId?: string;
  onComplete: (payload: AccountSetupCompletionPayload) => Promise<void> | void;
  onCancel?: () => void;
}

type WizardStep = "profile" | "security" | "friends" | "success";
type SecuritySubFlow = "choose" | "totp" | "email" | "device";

export const AccountSetupWizard: React.FC<AccountSetupWizardProps> = ({
  isOpen,
  initialEmail,
  initialDisplayName,
  initialUsername,
  initialAvatar,
  defaultAvatarSvg,
  suggestedUsers,
  currentUserId,
  onComplete,
  onCancel,
}) => {
  const [step, setStep] = useState<WizardStep>("profile");
  const [securitySubFlow, setSecuritySubFlow] =
    useState<SecuritySubFlow>("choose");

  // Step 1: Profile & Safety Settings
  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [username, setUsername] = useState(initialUsername);
  const [avatarUrl, setAvatarUrl] = useState(initialAvatar);
  const [bio, setBio] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [isCompressing, setIsCompressing] = useState(false);
  const [timeLimitEnabled, setTimeLimitEnabled] = useState(true);
  const [timeLimitCycle, setTimeLimitCycle] = useState<TimeLimitCycle>("1h");
  const [timeLimitMinutes, setTimeLimitMinutes] = useState<number>(30);
  const [profileError, setProfileError] = useState("");

  // Step 2: 2FA Setup state
  const [trustedDevices, setTrustedDevices] = useState<TrustedDevice[]>([]);
  const [device2faEnabled, setDevice2faEnabled] = useState(false);
  const [email2faEnabled, setEmail2faEnabled] = useState(false);
  const [totpBoundSuccess, setTotpBoundSuccess] = useState(false);
  const [securityError, setSecurityError] = useState("");
  const [securityLoading, setSecurityLoading] = useState(false);

  // TOTP subflow
  const [totpSecretObj, setTotpSecretObj] = useState<TotpSecret | null>(null);
  const [totpQrDataUrl, setTotpQrDataUrl] = useState("");
  const [totpVerifyCode, setTotpVerifyCode] = useState("");
  const [copiedSecret, setCopiedSecret] = useState(false);

  // Email 2FA subflow (Firebase official email link)
  const [emailLinkSent, setEmailLinkSent] = useState(false);
  const [emailLinkSentAt, setEmailLinkSentAt] = useState(0);
  const [pastedEmailLink, setPastedEmailLink] = useState("");
  const handledEmailCrossTabRef = useRef(false);

  // This Device subflow
  const [deviceSnapshot, setDeviceSnapshot] =
    useState<DetailedDeviceSnapshot | null>(null);

  // Step 3: Friend suggestions
  const [friendSearch, setFriendSearch] = useState("");
  const [selectedFriendIds, setSelectedFriendIds] = useState<string[]>([]);
  const [isSubmittingFinal, setIsSubmittingFinal] = useState(false);

  // Step 4: Animated completion check + text reveal + auto enter
  const [showCheckmark, setShowCheckmark] = useState(false);
  const [showCompleteText, setShowCompleteText] = useState(false);
  const hasAutoEnteredRef = useRef(false);

  useEffect(() => {
    if (!isOpen) return;
    setDisplayName(initialDisplayName);
    setUsername(initialUsername);
    setAvatarUrl(initialAvatar);
    setBio("");
  }, [isOpen, initialDisplayName, initialUsername, initialAvatar]);

  // Listen for cross-tab Firebase email link confirmation when binding Email 2FA
  useEffect(() => {
    if (!isOpen || step !== "security" || securitySubFlow !== "email" || !emailLinkSent) {
      return;
    }
    const cleanEmail = initialEmail.trim().toLowerCase();
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== SENSITIVE_VERIFIED_EVENT_KEY || !event.newValue) return;
      if (handledEmailCrossTabRef.current) return;
      try {
        const payload = JSON.parse(event.newValue);
        if (
          payload?.actionType === "setup_email_2fa" &&
          payload?.email?.toLowerCase() === cleanEmail &&
          payload?.verifiedAt >= emailLinkSentAt
        ) {
          handledEmailCrossTabRef.current = true;
          clearPendingSensitiveVerify();
          setEmail2faEnabled(true);
          setSecuritySubFlow("choose");
          setStep("friends");
        }
      } catch {
        // ignore malformed storage payload
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [isOpen, step, securitySubFlow, emailLinkSent, emailLinkSentAt, initialEmail]);

  const filteredFriendSuggestions = useMemo(() => {
    const q = friendSearch.trim().toLowerCase();
    const candidates = (suggestedUsers || []).filter((u) => {
      if (!u || !u.id || u.isGuest) return false;
      if (currentUserId && u.id === currentUserId) return false;
      if (
        initialEmail &&
        u.email &&
        u.email.toLowerCase() === initialEmail.toLowerCase()
      ) {
        return false;
      }
      return true;
    });

    if (!q) return candidates.slice(0, 18);
    return candidates
      .filter(
        (u) =>
          (u.name || "").toLowerCase().includes(q) ||
          (u.username || "").toLowerCase().includes(q) ||
          (u.bio || "").toLowerCase().includes(q)
      )
      .slice(0, 24);
  }, [suggestedUsers, friendSearch, currentUserId, initialEmail]);

  if (!isOpen) return null;

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showToast("請上傳圖片格式檔案（JPG、PNG 或 WebP）", "warning");
      e.target.value = "";
      return;
    }
    try {
      setIsCompressing(true);
      const compressed = await compressImage(file, 400, 400, 0.85);
      setAvatarUrl(compressed);
    } catch {
      showToast("圖片讀取失敗，請換一張圖片重試", "error");
    } finally {
      setIsCompressing(false);
      e.target.value = "";
    }
  };

  const handleProfileNext = (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError("");

    const cleanName = displayName.trim();
    const cleanUsername = username.trim().replace(/^@+/, "");
    if (!cleanName || !cleanUsername) {
      setProfileError("請填寫顯示暱稱與帳號名稱。");
      return;
    }
    if (timeLimitEnabled) {
      const limitErr = validateTimeLimitMinutes(
        timeLimitCycle,
        Number(timeLimitMinutes)
      );
      if (limitErr) {
        setProfileError(`時限設定有誤：${limitErr}`);
        return;
      }
    }
    setStep("security");
    setSecuritySubFlow("choose");
    setSecurityError("");
  };

  // Subflow A: Start TOTP Authenticator setup
  const handleStartTotp = async () => {
    setSecuritySubFlow("totp");
    setSecurityError("");
    if (!auth.currentUser) {
      setSecurityError("無法取得目前登入狀態，請重新整理後再試。");
      return;
    }
    setSecurityLoading(true);
    try {
      const mfaUser = multiFactor(auth.currentUser);
      const session = await mfaUser.getSession();
      const secret = await TotpMultiFactorGenerator.generateSecret(session);
      const accountName =
        initialEmail || auth.currentUser.email || username || "ualbber";
      const qrUri = secret.generateQrCodeUrl(accountName, "ualbber");
      const dataUrl = await QRCode.toDataURL(qrUri, {
        width: 210,
        margin: 1,
        color: { dark: "#0f172a", light: "#ffffff" },
      });
      setTotpSecretObj(secret);
      setTotpQrDataUrl(dataUrl);
      setTotpVerifyCode("");
    } catch (err: any) {
      const code = err?.code || "";
      if (code === "auth/requires-recent-login") {
        setSecurityError(
          "為保障帳戶安全，綁定驗證器需要最新登入驗證，請先點下方按鈕重新確認或選擇其他驗證方式。"
        );
      } else if (code === "auth/operation-not-allowed") {
        setSecurityError(
          "目前尚未開放驗證器多重驗證，請先改用「使用郵件」與「使用此裝置」。"
        );
      } else {
        setSecurityError(err?.message || "無法產生驗證器金鑰，請稍後再試。");
      }
    } finally {
      setSecurityLoading(false);
    }
  };

  const handleGoogleReauthForTotp = async () => {
    if (!auth.currentUser) return;
    setSecurityLoading(true);
    setSecurityError("");
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await reauthenticateWithPopup(auth.currentUser, provider);
      await handleStartTotp();
    } catch (err: any) {
      setSecurityError(err?.message || "Google 重新驗證失敗");
    } finally {
      setSecurityLoading(false);
    }
  };

  const handleConfirmTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser || !totpSecretObj) return;
    const cleanCode = totpVerifyCode.replace(/\D/g, "");
    if (cleanCode.length !== 6) {
      setSecurityError("請輸入驗證器顯示的 6 位數驗證碼。");
      return;
    }
    setSecurityLoading(true);
    setSecurityError("");
    try {
      const assertion = TotpMultiFactorGenerator.assertionForEnrollment(
        totpSecretObj,
        cleanCode
      );
      await multiFactor(auth.currentUser).enroll(
        assertion,
        "Authenticator 驗證器"
      );
      setTotpBoundSuccess(true);
      setSecuritySubFlow("choose");
      setStep("friends");
    } catch (err: any) {
      if (err?.code === "auth/invalid-verification-code") {
        setSecurityError("驗證碼不正確或已過期，請確認驗證器 App 最新 6 位數。");
      } else {
        setSecurityError(err?.message || "驗證器綁定失敗，請重試。");
      }
    } finally {
      setSecurityLoading(false);
    }
  };

  // Subflow B: Firebase official email verification link
  const handleStartEmail2fa = () => {
    setSecuritySubFlow("email");
    setSecurityError("");
    setEmailLinkSent(false);
    setPastedEmailLink("");
    handledEmailCrossTabRef.current = false;
  };

  const handleSendSetupEmailLink = async () => {
    const cleanEmail = (initialEmail || auth.currentUser?.email || "")
      .trim()
      .toLowerCase();
    if (!cleanEmail) {
      setSecurityError("找不到可用的註冊信箱，請選擇其他驗證方式。");
      return;
    }
    setSecurityLoading(true);
    setSecurityError("");
    try {
      const settings = buildSensitiveVerifyActionCodeSettings("setup_email_2fa");
      await sendSignInLinkToEmail(auth, cleanEmail, settings);
      const now = Date.now();
      savePendingSensitiveVerify({
        actionType: "setup_email_2fa",
        email: cleanEmail,
        createdAt: now,
      });
      setEmailLinkSentAt(now);
      setEmailLinkSent(true);
    } catch (err: any) {
      setSecurityError(formatFirebaseEmailLinkError(err));
    } finally {
      setSecurityLoading(false);
    }
  };

  const handleVerifyPastedSetupLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = (initialEmail || auth.currentUser?.email || "")
      .trim()
      .toLowerCase();
    const trimmed = pastedEmailLink.trim();
    if (!trimmed || !isSignInWithEmailLink(auth, trimmed)) {
      setSecurityError("貼上的網址不是有效的信箱驗證連結，請複製信中完整連結。");
      return;
    }
    if (!auth.currentUser) {
      setSecurityError("登入階段已過期，請重新登入後再試。");
      return;
    }
    setSecurityLoading(true);
    setSecurityError("");
    try {
      const credential = EmailAuthProvider.credentialWithLink(cleanEmail, trimmed);
      await reauthenticateWithCredential(auth.currentUser, credential);
      clearPendingSensitiveVerify();
      setEmail2faEnabled(true);
      setSecuritySubFlow("choose");
      setStep("friends");
    } catch (err: any) {
      setSecurityError(formatFirebaseEmailLinkError(err));
    } finally {
      setSecurityLoading(false);
    }
  };

  // Subflow C: Mark current device directly as Trusted Authorizer Device
  const handleStartDeviceBind = async () => {
    setSecuritySubFlow("device");
    setSecurityError("");
    setSecurityLoading(true);
    try {
      const snap = await detectDetailedDeviceSnapshot();
      setDeviceSnapshot(snap);
    } finally {
      setSecurityLoading(false);
    }
  };

  const handleConfirmTrustedDevice = () => {
    if (!deviceSnapshot) return;
    const newTrusted: TrustedDevice = {
      id: deviceSnapshot.deviceId,
      label: deviceSnapshot.deviceLabel,
      os: deviceSnapshot.os,
      browser: deviceSnapshot.browser,
      ...(deviceSnapshot.ip ? { ip: deviceSnapshot.ip } : {}),
      hardware: deviceSnapshot.hardware,
      location: deviceSnapshot.location,
      timezone: deviceSnapshot.timezone,
      addedAt: new Date().toISOString(),
    };
    setTrustedDevices((prev) => {
      const filtered = prev.filter(
        (d) =>
          d.id !== newTrusted.id &&
          !(
            Boolean(newTrusted.ip) &&
            Boolean(d.ip) &&
            d.ip === newTrusted.ip &&
            d.os === newTrusted.os &&
            d.browser === newTrusted.browser
          )
      );
      return [newTrusted, ...filtered];
    });
    setDevice2faEnabled(true);
    setSecuritySubFlow("choose");
    setStep("friends");
  };

  const toggleFriendSelection = (targetId: string) => {
    setSelectedFriendIds((prev) =>
      prev.includes(targetId)
        ? prev.filter((id) => id !== targetId)
        : [...prev, targetId]
    );
  };

  const handleFinishWizard = async () => {
    if (isSubmittingFinal || hasAutoEnteredRef.current) return;
    setIsSubmittingFinal(true);

    const payload: AccountSetupCompletionPayload = {
      name: displayName.trim() || username.trim() || "ualbber 會員",
      username: username.trim().replace(/^@+/, "") || "ualbber_user",
      avatar: avatarUrl || defaultAvatarSvg,
      bio: bio.trim(),
      birthDate: birthDate ? birthDate : null,
      timeLimit: {
        enabled: timeLimitEnabled,
        cycle: timeLimitCycle,
        limitMinutes: timeLimitEnabled ? Number(timeLimitMinutes) : 0,
        usedMinutes: 0,
        cycleStartTime: new Date().toISOString(),
      },
      trustedDevices,
      knownDeviceIds: trustedDevices.map((d) => d.id),
      device2faEnabled,
      email2faEnabled,
      selectedFriendIds,
    };

    // Switch to full-screen animated completion stage
    setStep("success");
    setShowCheckmark(false);
    setShowCompleteText(false);

    window.setTimeout(() => setShowCheckmark(true), 80);
    window.setTimeout(() => setShowCompleteText(true), 560);
    window.setTimeout(() => {
      if (hasAutoEnteredRef.current) return;
      hasAutoEnteredRef.current = true;
      void onComplete(payload);
    }, 1900);
  };

  const stepIndex =
    step === "profile" ? 1 : step === "security" ? 2 : step === "friends" ? 3 : 4;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="設定您的 ualbber 帳戶"
      className="fixed inset-0 z-[900] bg-[#FAF9F6] dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-y-auto flex flex-col"
    >
      {/* Subtle Top Progress Header (Hidden on final celebration state) */}
      {step !== "success" && (
        <header className="sticky top-0 z-10 bg-[#FAF9F6]/90 dark:bg-slate-950/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-4 sm:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {step !== "profile" ? (
              <button
                type="button"
                onClick={() => {
                  if (step === "security" && securitySubFlow !== "choose") {
                    setSecuritySubFlow("choose");
                    setSecurityError("");
                  } else if (step === "security") {
                    setStep("profile");
                  } else if (step === "friends") {
                    setStep("security");
                  }
                }}
                className="p-2 -ml-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                aria-label="返回上一步"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            ) : onCancel ? (
              <button
                type="button"
                onClick={onCancel}
                className="text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                取消
              </button>
            ) : (
              <span className="text-sm font-black tracking-tight text-emerald-700 dark:text-emerald-400">
                ualbber
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  idx === stepIndex
                    ? "w-8 bg-emerald-600 dark:bg-emerald-400"
                    : idx < stepIndex
                    ? "w-4 bg-emerald-400 dark:bg-emerald-600"
                    : "w-4 bg-slate-200 dark:bg-slate-800"
                }`}
              />
            ))}
          </div>

          <span className="text-xs font-bold text-slate-400 dark:text-slate-500 tabular-nums">
            步驟 {stepIndex} / 3
          </span>
        </header>
      )}

      {/* Main Centered Stage */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        {/* STEP 1: ACCOUNT PROFILE & HEALTH SETTINGS */}
        {step === "profile" && (
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 sm:p-9 shadow-xl shadow-slate-900/5 dark:shadow-black/40 space-y-6 animate-fadeIn">
            <div className="text-center space-y-3">
              <div className="w-16 h-16 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/70 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center">
                <UserCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
                  設定您的 ualbber 帳戶
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed max-w-md mx-auto">
                  完成您的帳戶設定有助於提升您的帳戶安全，並為您量身打造個人化社群探索、適齡內容守護與健康瀏覽提醒。
                </p>
              </div>
            </div>

            {profileError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{profileError}</span>
              </div>
            )}

            <form onSubmit={handleProfileNext} className="space-y-5">
              {/* Avatar Block */}
              <div className="flex flex-col items-center space-y-3 p-4 rounded-2xl bg-[#FAF9F6] dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                  <Camera className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>個人頭像設定</span>
                </div>

                <div className="relative">
                  <div className="w-20 h-20 rounded-full border-2 border-emerald-500 p-0.5 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
                    <img
                      src={avatarUrl || defaultAvatarSvg}
                      alt="個人頭像預覽"
                      className="w-full h-full object-cover rounded-full"
                    />
                  </div>
                  <label
                    className="absolute bottom-0 right-0 p-1.5 bg-slate-900 dark:bg-emerald-600 text-white rounded-full shadow-md cursor-pointer hover:bg-emerald-700 transition-transform active:scale-95"
                    title="上傳本地照片"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                {isCompressing && (
                  <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 animate-pulse">
                    正在優化並壓縮頭像圖片...
                  </p>
                )}

                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 dark:bg-slate-700 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer transition-colors">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{isCompressing ? "處理中..." : "上傳圖片"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarUpload}
                      className="hidden"
                    />
                  </label>
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => setAvatarUrl("")}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>重置</span>
                    </button>
                  )}
                </div>

                <div className="w-full pt-2.5 border-t border-slate-200/70 dark:border-slate-700/70">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 text-center mb-2">
                    或選擇預設頭像
                  </p>
                  <div className="flex items-center justify-center gap-2 overflow-x-auto py-1">
                    {PRESET_AVATARS.map((url, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setAvatarUrl(url)}
                        className={`w-9 h-9 rounded-full overflow-hidden border-2 transition-all cursor-pointer shrink-0 ${
                          avatarUrl === url
                            ? "border-emerald-500 ring-2 ring-emerald-300/40 scale-110"
                            : "border-slate-200 dark:border-slate-700 opacity-80 hover:opacity-100"
                        }`}
                      >
                        <img
                          src={url}
                          alt={`預設頭像 ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Display Name & Username */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    社群顯示暱稱
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="輸入您的暱稱"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    帳號名稱 (Handle)
                  </label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ""))}
                    placeholder="例如：alex_lin"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                </div>
              </div>

              {/* Bio (Optional) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="wizard-bio"
                    className="block text-xs font-bold text-slate-700 dark:text-slate-300"
                  >
                    自我介紹 / 個人簡介
                  </label>
                  <span className="text-[11px] font-medium text-slate-400">
                    可跳過，選填
                  </span>
                </div>
                <textarea
                  id="wizard-bio"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  rows={2}
                  maxLength={200}
                  placeholder="寫點關於你自己的介紹..."
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40 resize-none"
                />
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>未填寫將預設為「分享生活的點滴」</span>
                  <span className="tabular-nums">{bio.length} / 200</span>
                </div>
              </div>

              {/* Birthday (Skippable) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>生日 / 年齡保護設定</span>
                  </label>
                  <span className="text-[11px] font-medium text-slate-400">
                    可跳過，選填
                  </span>
                </div>
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
                {!birthDate ? (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                    <p className="font-bold flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>略過生日設定提醒</span>
                    </p>
                    <p className="text-[11px] opacity-90 leading-relaxed">
                      略過生日可能會顯示超出您年齡層的內容；您日後在個人檔案補設定時無需人工審查即可生效。
                    </p>
                  </div>
                ) : (
                  <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>已設定生日，系統將自動套用適齡安全保護。</span>
                  </div>
                )}
              </div>

              {/* Time Limit Toggle */}
              <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      健康使用時限提醒
                    </span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={timeLimitEnabled}
                      onChange={(e) => setTimeLimitEnabled(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-slate-200 dark:bg-slate-700 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600" />
                  </label>
                </div>

                {timeLimitEnabled && (
                  <div className="p-3.5 rounded-2xl bg-[#FAF9F6] dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 space-y-3">
                    <div className="grid grid-cols-3 gap-2">
                      {(["1h", "3h", "1d"] as TimeLimitCycle[]).map((cycle) => {
                        const bounds = getTimeLimitBounds(cycle);
                        return (
                          <button
                            key={cycle}
                            type="button"
                            onClick={() => {
                              setTimeLimitCycle(cycle);
                              setTimeLimitMinutes(Math.round(bounds.total * 0.5));
                            }}
                            className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                              timeLimitCycle === cycle
                                ? "bg-slate-900 dark:bg-emerald-600 text-white border-slate-900 dark:border-emerald-600"
                                : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                            }`}
                          >
                            {cycle === "1h" ? "1 小時" : cycle === "3h" ? "3 小時" : "1 天"}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={getTimeLimitBounds(timeLimitCycle).minMinutes}
                        max={getTimeLimitBounds(timeLimitCycle).maxMinutes}
                        value={timeLimitMinutes}
                        onChange={(e) => setTimeLimitMinutes(Number(e.target.value))}
                        className="flex-1 px-3 py-2 text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl tabular-nums text-slate-900 dark:text-white"
                      />
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                        分鐘 / 週期
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={isCompressing}
                className="w-full py-3.5 bg-slate-950 dark:bg-emerald-600 hover:bg-emerald-700 dark:hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-bold rounded-2xl transition-all cursor-pointer flex items-center justify-center gap-2 shadow-lg shadow-slate-900/10"
              >
                <span>下一步</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}

        {/* STEP 2: 2-STEP VERIFICATION SETUP (SKIPPABLE) */}
        {step === "security" && (
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 sm:p-9 shadow-xl shadow-slate-900/5 dark:shadow-black/40 space-y-6 animate-fadeIn">
            <div className="text-center space-y-3">
              <div className="w-16 h-16 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/70 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center">
                <ShieldCheck className="w-8 h-8" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
                  啟用 2 步驟驗證
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed max-w-md mx-auto">
                  選擇您偏好的雙重防護方式，在陌生裝置登入或進行帳戶敏感變更時為您把關。
                </p>
              </div>
            </div>

            {securityError && (
              <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-xs font-bold text-rose-700 dark:text-rose-300 space-y-2">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{securityError}</span>
                </div>
                {securityError.includes("最新登入驗證") &&
                  auth.currentUser?.providerData?.some(
                    (p) => p.providerId === "google.com"
                  ) && (
                    <button
                      type="button"
                      onClick={handleGoogleReauthForTotp}
                      className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-rose-200 dark:border-rose-700 rounded-lg text-xs font-bold text-rose-700 dark:text-rose-300 cursor-pointer"
                    >
                      點此進行 Google 重新確認
                    </button>
                  )}
              </div>
            )}

            {/* Main 3 Method Buttons */}
            {securitySubFlow === "choose" && (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={handleStartTotp}
                  className="w-full p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-800/60 hover:border-emerald-500 dark:hover:border-emerald-500/70 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/30 transition-all text-left flex items-center justify-between gap-4 cursor-pointer group"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <KeyRound className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <span>使用第三方驗證器</span>
                        {totpBoundSuccess && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        搭配 Google Authenticator、Apple 密碼或 1Password 產生動態驗證碼
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 shrink-0 transition-colors" />
                </button>

                <button
                  type="button"
                  onClick={handleStartEmail2fa}
                  className="w-full p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-800/60 hover:border-emerald-500 dark:hover:border-emerald-500/70 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/30 transition-all text-left flex items-center justify-between gap-4 cursor-pointer group"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <Mail className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <span>使用郵件</span>
                        {email2faEnabled && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        透過官方無密碼信箱驗證連結完成身份二次確認
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 shrink-0 transition-colors" />
                </button>

                <button
                  type="button"
                  onClick={handleStartDeviceBind}
                  className="w-full p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#FAF9F6] dark:bg-slate-800/60 hover:border-emerald-500 dark:hover:border-emerald-500/70 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/30 transition-all text-left flex items-center justify-between gap-4 cursor-pointer group"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <Smartphone className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <span>使用此裝置</span>
                        {device2faEnabled && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        將目前瀏覽器直接標記為受信任授權裝置，新裝置登入時即時彈窗授權
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 shrink-0 transition-colors" />
                </button>

                <div className="pt-3 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setStep("friends")}
                    className="w-full py-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                  >
                    略過此步驟（稍後再設定）
                  </button>
                </div>
              </div>
            )}

            {/* Subflow 2A: TOTP Setup */}
            {securitySubFlow === "totp" && (
              <div className="space-y-4">
                {securityLoading && !totpQrDataUrl ? (
                  <div className="py-10 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
                    正在產生專屬驗證器安全金鑰...
                  </div>
                ) : (
                  totpSecretObj &&
                  totpQrDataUrl && (
                    <form onSubmit={handleConfirmTotp} className="space-y-4">
                      <div className="p-4 rounded-2xl bg-[#FAF9F6] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row items-center gap-4">
                        <div className="bg-white p-2.5 rounded-2xl border border-slate-200 shrink-0">
                          <img
                            src={totpQrDataUrl}
                            alt="驗證器 QR Code"
                            className="w-36 h-36 object-contain"
                          />
                        </div>
                        <div className="flex-1 min-w-0 space-y-2 text-xs">
                          <p className="font-bold text-slate-900 dark:text-white">
                            使用驗證器 App 掃描左側 QR Code
                          </p>
                          <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                            或點擊複製下方設定金鑰貼入驗證器：
                          </p>
                          <div className="flex items-center gap-2">
                            <code className="flex-1 px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-[11px] truncate select-all">
                              {totpSecretObj.secretKey}
                            </code>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText?.(
                                  totpSecretObj.secretKey
                                );
                                setCopiedSecret(true);
                                setTimeout(() => setCopiedSecret(false), 2000);
                              }}
                              className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                            >
                              <Copy className="w-3 h-3" />
                              <span>{copiedSecret ? "已複製" : "複製"}</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                          輸入驗證器顯示的 6 位數驗證碼
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={totpVerifyCode}
                          onChange={(e) =>
                            setTotpVerifyCode(e.target.value.replace(/\D/g, ""))
                          }
                          placeholder="000000"
                          className="w-full px-4 py-3 bg-[#FAF9F6] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-center font-mono text-lg font-black tracking-[0.35em] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                        />
                      </div>

                      <div className="flex gap-2.5">
                        <button
                          type="button"
                          onClick={() => setSecuritySubFlow("choose")}
                          className="px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          返回選擇
                        </button>
                        <button
                          type="submit"
                          disabled={securityLoading || totpVerifyCode.length !== 6}
                          className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold rounded-xl cursor-pointer"
                        >
                          {securityLoading ? "綁定中..." : "確認綁定並繼續"}
                        </button>
                      </div>
                    </form>
                  )
                )}
              </div>
            )}

            {/* Subflow 2B: Firebase Official Email Link */}
            {securitySubFlow === "email" && (
              <form onSubmit={handleVerifyPastedSetupLink} className="space-y-4">
                <div className="p-4 rounded-2xl bg-[#FAF9F6] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      將啟用官方無密碼信箱驗證保護
                    </p>
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate mt-0.5">
                      {initialEmail || auth.currentUser?.email || "目前註冊信箱"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSendSetupEmailLink}
                    disabled={securityLoading}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${securityLoading ? "animate-spin" : ""}`}
                    />
                    <span>{emailLinkSent ? "重新寄送" : "寄送驗證連結"}</span>
                  </button>
                </div>

                {emailLinkSent ? (
                  <div className="space-y-3">
                    <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 text-xs font-semibold text-emerald-800 dark:text-emerald-300 leading-relaxed">
                      已寄送官方驗證連結！點擊信件中的連結後此頁面將自動進入下一步，或將完整連結貼到下方確認：
                    </div>
                    <div className="relative">
                      <Link2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="url"
                        value={pastedEmailLink}
                        onChange={(e) => setPastedEmailLink(e.target.value)}
                        placeholder="貼上信箱驗證連結（選填）"
                        className="w-full pl-10 pr-3.5 py-2.5 bg-[#FAF9F6] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed bg-[#FAF9F6] dark:bg-slate-800/40 p-3.5 rounded-xl border border-slate-200/70 dark:border-slate-700/70">
                    點擊「寄送驗證連結」後，系統會發送一封一次性官方驗證信至您的信箱，確認後即自動為您的帳戶開啟郵件雙重保護。
                  </p>
                )}

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSecuritySubFlow("choose")}
                    className="px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    返回選擇
                  </button>
                  <button
                    type="submit"
                    disabled={securityLoading || !pastedEmailLink.trim()}
                    className="flex-1 py-3 bg-slate-950 dark:bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold rounded-xl cursor-pointer"
                  >
                    {securityLoading ? "驗證中..." : "確認完成郵件綁定"}
                  </button>
                </div>
              </form>
            )}

            {/* Subflow 2C: Trusted Device Bind */}
            {securitySubFlow === "device" && (
              <div className="space-y-4">
                <div className="p-4 sm:p-5 rounded-2xl bg-[#FAF9F6] dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <Laptop className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {deviceSnapshot?.deviceLabel || "正在偵測裝置資訊..."}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        此瀏覽器／裝置將立即登錄為您的受信任授權裝置
                      </p>
                    </div>
                  </div>

                  {deviceSnapshot && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-700/70 text-xs">
                      <div className="flex items-start gap-2 text-slate-600 dark:text-slate-300">
                        <MapPin className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <span>{deviceSnapshot.location}</span>
                      </div>
                      <div className="flex items-start gap-2 text-slate-600 dark:text-slate-300">
                        <Cpu className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <span>{deviceSnapshot.hardware}</span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSecuritySubFlow("choose")}
                    className="px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    返回選擇
                  </button>
                  <button
                    type="button"
                    disabled={!deviceSnapshot}
                    onClick={handleConfirmTrustedDevice}
                    className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold rounded-xl cursor-pointer flex items-center justify-center gap-2"
                  >
                    <Check className="w-4 h-4" />
                    <span>將此裝置設為受信任裝置並繼續</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 3: FRIEND SUGGESTIONS + SEARCH BOX */}
        {step === "friends" && (
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 sm:p-9 shadow-xl shadow-slate-900/5 dark:shadow-black/40 space-y-5 animate-fadeIn">
            <div className="text-center space-y-2">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/70 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center">
                <Users className="w-7 h-7" />
              </div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white">
                建議的好友列表
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                搜尋或直接加入感興趣的社群夥伴，也可直接點擊下方「完成」進入首頁。
              </p>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={friendSearch}
                onChange={(e) => setFriendSearch(e.target.value)}
                placeholder="搜尋好友暱稱、@帳號或簡介..."
                className="w-full pl-10 pr-4 py-3 bg-[#FAF9F6] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            </div>

            {/* Suggested Friends List */}
            <div className="max-h-72 overflow-y-auto space-y-2.5 pr-1">
              {filteredFriendSuggestions.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400 dark:text-slate-500">
                  找不到符合條件的使用者，您可以直接點擊「完成」開始探索社群。
                </div>
              ) : (
                filteredFriendSuggestions.map((candidate) => {
                  const isSelected = selectedFriendIds.includes(candidate.id);
                  return (
                    <div
                      key={candidate.id}
                      className="p-3 rounded-2xl bg-[#FAF9F6] dark:bg-slate-800/55 border border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={candidate.avatar || defaultAvatarSvg}
                          alt={candidate.name}
                          className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                            {candidate.name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {formatHandle(candidate.username)}
                            {candidate.bio ? ` · ${candidate.bio}` : ""}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleFriendSelection(candidate.id)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 flex items-center gap-1.5 ${
                          isSelected
                            ? "bg-emerald-600 text-white"
                            : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-500"
                        }`}
                      >
                        {isSelected ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>已選擇</span>
                          </>
                        ) : (
                          <>
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>加為好友</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <button
              type="button"
              onClick={handleFinishWizard}
              disabled={isSubmittingFinal}
              className="w-full py-3.5 bg-slate-950 dark:bg-emerald-600 hover:bg-emerald-700 dark:hover:bg-emerald-500 text-white text-sm font-bold rounded-2xl transition-all cursor-pointer shadow-lg shadow-slate-900/10 flex items-center justify-center gap-2"
            >
              <span>
                {selectedFriendIds.length > 0
                  ? `完成（將同時送出 ${selectedFriendIds.length} 則好友邀請）`
                  : "完成"}
              </span>
            </button>
          </div>
        )}

        {/* STEP 4: LARGE CHECKMARK POP + SEQUENTIAL COMPLETION TEXT + AUTO ENTER */}
        {step === "success" && (
          <div className="flex flex-col items-center justify-center text-center space-y-6 py-12 px-6">
            <div
              className={`w-28 h-28 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-2xl shadow-emerald-500/35 transition-all duration-500 ease-out ${
                showCheckmark ? "scale-100 opacity-100" : "scale-50 opacity-0"
              }`}
            >
              <Check className="w-14 h-14 stroke-[3.2]" />
            </div>

            <div
              className={`space-y-2 transition-all duration-500 ease-out ${
                showCompleteText
                  ? "opacity-100 translate-y-0"
                  : "opacity-0 translate-y-4"
              }`}
            >
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white">
                您的帳戶已設定完成
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium">
                正在為您自動進入 ualbber 社群空間...
              </p>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
