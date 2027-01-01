import React, { useState, useEffect, useRef } from "react";
import { User, TimeLimitConfig, TimeLimitCycle } from "../types";
import {
  ArrowLeft,
  X,
  Settings,
  User as UserIcon,
  Clock,
  Shield,
  Calendar,
  MessageSquarePlus,
  LogOut,
  Trash2,
  AlertTriangle,
  Lock,
  Check,
  Upload,
  ChevronRight,
  Sparkles,
  ShieldCheck,
  Smartphone,
  Monitor,
  KeyRound,
  Mail,
  UserX,
  UserCheck,
  Copy,
  Crown,
} from "lucide-react";
import QRCode from "qrcode";
import {
  multiFactor,
  TotpMultiFactorGenerator,
  TotpSecret,
  GoogleAuthProvider,
  reauthenticateWithPopup,
} from "firebase/auth";
import { auth } from "../firebase";
import {
  deduplicateSecuritySessions,
  deduplicateTrustedDevices,
  detectDetailedDeviceSnapshot,
  detectDeviceEnvironment,
  getCachedClientIp,
  getCurrentSessionId,
  getOrCreateDeviceId,
} from "../lib/securitySession";
import { AccountVerifyPage } from "./AccountVerifyPage";
import { SensitiveActionType } from "./SensitiveActionVerifyModal";
import {
  DevicePresenceRecord,
  isTrustedDeviceOnlineAndLoggedIn,
  subscribeTrustedDevicePresence,
} from "../lib/deviceVerification";
import {
  validateTimeLimitMinutes,
  getTimeLimitBounds,
  PRESET_AVATARS,
  compressImage,
  formatHandle,
} from "../utils";
import { hasPlanTier, getResolvedProfileTheme } from "../lib/planConfig";
import { SettingsThemeSelector } from "./ThemeToggle";

export type SettingsTab = "overview" | "profile" | "timelimit" | "personalization" | "account";

interface AccountSettingsPageProps {
  isOpen: boolean;
  user: User;
  allUsers?: User[];
  blockedUserIds?: string[];
  membershipEnabled?: boolean;
  initialTab?: SettingsTab;
  onClose: () => void;
  onUpdateProfile?: (updated: {
    name: string;
    username: string;
    avatar: string;
    bio: string;
    banner?: string;
  }) => void;
  onUpdateBio: (newBio: string) => void;
  onUpdateTimeLimit?: (newConfig: TimeLimitConfig) => void;
  personalizationEnabled?: boolean;
  onTogglePersonalization?: (enabled: boolean) => void;
  onResetPersonalization?: () => void;
  onToggleBlock?: (userId: string) => void;
  onUpdateLoginAlert?: (enabled: boolean) => void;
  onRevokeSession?: (sessionId: string) => void;
  onRevokeOtherSessions?: () => void;
  onUpdateUserSecurity?: (patch: Partial<User>) => Promise<void> | void;
  onOpenPlanPage?: () => void;
  onOpenBirthDateChange: () => void;
  onOpenFeedbackModal?: () => void;
  onLogout: () => void;
  onDeleteAccount?: () => void;
}

export const AccountSettingsPage: React.FC<AccountSettingsPageProps> = ({
  isOpen,
  user,
  allUsers = [],
  blockedUserIds = [],
  membershipEnabled = false,
  initialTab = "overview",
  onClose,
  onUpdateProfile,
  onUpdateBio,
  onUpdateTimeLimit,
  personalizationEnabled = true,
  onTogglePersonalization,
  onResetPersonalization,
  onToggleBlock,
  onUpdateLoginAlert,
  onRevokeSession,
  onRevokeOtherSessions,
  onUpdateUserSecurity,
  onOpenPlanPage,
  onOpenBirthDateChange,
  onOpenFeedbackModal,
  onLogout,
  onDeleteAccount,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);

  // Profile form state
  const [editName, setEditName] = useState(user?.name || "");
  const [editUsername, setEditUsername] = useState(user?.username || "");
  const [editAvatar, setEditAvatar] = useState(user?.avatar || "");
  const [editBio, setEditBio] = useState(user?.bio || "");
  const [editBanner, setEditBanner] = useState(user?.banner || "");
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isUploadingBanner, setIsUploadingBanner] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profileSaved, setProfileSaved] = useState(false);

  // Time Limit form state
  const [tlEnabled, setTlEnabled] = useState(user?.timeLimit?.enabled ?? false);
  const [tlCycle, setTlCycle] = useState<TimeLimitCycle>(
    user?.timeLimit?.cycle ?? "1h"
  );
  const [tlMinutes, setTlMinutes] = useState<number>(
    user?.timeLimit?.limitMinutes || 30
  );
  const [timeLimitSaved, setTimeLimitSaved] = useState(false);

  // Personalization reset state
  const [isConfirmingResetPersonalization, setIsConfirmingResetPersonalization] = useState(false);
  const [personalizationResetDone, setPersonalizationResetDone] = useState(false);

  // Danger Zone delete confirmation & Sensitive action verification
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [sensitiveActionModal, setSensitiveActionModal] = useState<
    SensitiveActionType | "reauth_totp_2fa" | null
  >(null);

  // Firebase Native TOTP 2FA State
  const [enrolledFactors, setEnrolledFactors] = useState<
    Array<{ uid: string; factorId: string; displayName?: string | null }>
  >([]);
  const [totpSecretObj, setTotpSecretObj] = useState<TotpSecret | null>(null);
  const [totpQrDataUrl, setTotpQrDataUrl] = useState<string>("");
  const [totpVerifyCode, setTotpVerifyCode] = useState("");
  const [totpFriendlyName, setTotpFriendlyName] = useState("Authenticator 驗證器");
  const [is2faLoading, setIs2faLoading] = useState(false);
  const [twoFaError, setTwoFaError] = useState("");
  const [twoFaSuccess, setTwoFaSuccess] = useState("");
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [trustedPresenceMap, setTrustedPresenceMap] = useState<
    Record<string, DevicePresenceRecord>
  >({});

  useEffect(() => {
    if (!isOpen || !user?.id || user.isGuest || !auth.currentUser?.emailVerified) {
      return;
    }
    const unsub = subscribeTrustedDevicePresence(user.id, (map) => {
      setTrustedPresenceMap(map);
    });
    return () => unsub();
  }, [isOpen, user?.id, user?.isGuest]);

  const startTotpEnrollRef = useRef<(() => Promise<void>) | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const refreshMfaFactors = () => {
    try {
      const next = auth.currentUser
        ? (multiFactor(auth.currentUser).enrolledFactors || []).map((f) => ({
            uid: f.uid,
            factorId: f.factorId,
            displayName: f.displayName,
          }))
        : [];
      setEnrolledFactors((prev) => {
        if (
          prev.length === next.length &&
          prev.every(
            (p, idx) =>
              p.uid === next[idx].uid &&
              p.factorId === next[idx].factorId &&
              p.displayName === next[idx].displayName
          )
        ) {
          return prev;
        }
        return next;
      });
    } catch {
      setEnrolledFactors((prev) => (prev.length === 0 ? prev : []));
    }
  };

  // Reset tab and transient UI states only when the settings modal opens (or initialTab changes)
  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setProfileError("");
    setProfileSaved(false);
    setTimeLimitSaved(false);
    setIsConfirmingResetPersonalization(false);
    setPersonalizationResetDone(false);
    setIsConfirmingDelete(false);
    setTwoFaError("");
    setTwoFaSuccess("");
    setTotpSecretObj(null);
    setTotpQrDataUrl("");
    setTotpVerifyCode("");
    refreshMfaFactors();
  }, [isOpen, initialTab]);

  // Keep form fields synced when relevant user profile/time-limit fields update in the background
  useEffect(() => {
    if (!isOpen) return;
    setEditName(user?.name || "");
    setEditUsername(user?.username || "");
    setEditAvatar(user?.avatar || "");
    setEditBio(user?.bio || "");
    setEditBanner(user?.banner || "");
    setTlEnabled(user?.timeLimit?.enabled ?? false);
    setTlCycle(user?.timeLimit?.cycle ?? "1h");
    setTlMinutes(user?.timeLimit?.limitMinutes || 30);
    refreshMfaFactors();
  }, [
    isOpen,
    user?.id,
    user?.name,
    user?.username,
    user?.avatar,
    user?.bio,
    user?.banner,
    user?.timeLimit?.enabled,
    user?.timeLimit?.cycle,
    user?.timeLimit?.limitMinutes,
  ]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  if (!isOpen) return null;

  const remainingMins =
    (user.timeLimit?.limitMinutes || 0) - (user.timeLimit?.usedMinutes || 0);
  const isTimeLimitLocked = !!(
    user.timeLimit?.enabled &&
    remainingMins <= 10 &&
    remainingMins >= 0
  );

  const cycleLabel =
    user.timeLimit?.cycle === "1h"
      ? "1 小時"
      : user.timeLimit?.cycle === "3h"
      ? "3 小時"
      : "1 天";

  const handleAvatarFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setIsUploadingAvatar(true);
      setProfileError("");
      const compressed = await compressImage(file, 400, 400, 0.85);
      setEditAvatar(compressed);
    } catch (err) {
      console.error("Avatar upload failed:", err);
      setProfileError("圖片讀取失敗，請重新選擇");
    } finally {
      setIsUploadingAvatar(false);
      e.target.value = "";
    }
  };

  const canEditBanner = hasPlanTier(user, "pro");
  const resolvedProfileTheme = getResolvedProfileTheme(user);

  const handleBannerFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!canEditBanner) {
      setProfileError("升級至 pro 或 max 方案即可自訂帳戶橫幅");
      e.target.value = "";
      return;
    }
    try {
      setIsUploadingBanner(true);
      setProfileError("");
      const compressed = await compressImage(file, 1000, 380, 0.78);
      if (compressed.length > 260000) {
        const smaller = await compressImage(file, 800, 300, 0.65);
        setEditBanner(smaller);
      } else {
        setEditBanner(compressed);
      }
    } catch (err) {
      console.error("Banner upload failed:", err);
      setProfileError("橫幅圖片讀取失敗，請重新選擇");
    } finally {
      setIsUploadingBanner(false);
      e.target.value = "";
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError("");

    if (!editName.trim()) {
      setProfileError("顯示名稱不能為空！");
      return;
    }
    if (!editUsername.trim()) {
      setProfileError("用戶名不能為空！");
      return;
    }

    if (onUpdateProfile) {
      onUpdateProfile({
        name: editName.trim(),
        username: editUsername.trim().replace(/^@+/, ""),
        avatar: editAvatar.trim(),
        bio: editBio.trim(),
        ...(canEditBanner ? { banner: editBanner.trim() } : {}),
      });
    } else {
      onUpdateBio(editBio.trim());
    }

    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 2500);
  };

  const handleSaveTimeLimit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isTimeLimitLocked) return;

    if (tlEnabled) {
      const err = validateTimeLimitMinutes(tlCycle, Number(tlMinutes));
      if (err) return;
    }

    const updatedConfig: TimeLimitConfig = {
      enabled: tlEnabled,
      cycle: tlCycle,
      limitMinutes: tlEnabled ? Number(tlMinutes) : 0,
      usedMinutes: user.timeLimit?.usedMinutes || 0,
      cycleStartTime:
        user.timeLimit?.cycleStartTime || new Date().toISOString(),
    };

    if (onUpdateTimeLimit) {
      onUpdateTimeLimit(updatedConfig);
    }

    setTimeLimitSaved(true);
    setTimeout(() => setTimeLimitSaved(false), 2500);
  };

  const navItems: {
    id: SettingsTab;
    label: string;
    mobileLabel: string;
    icon: React.FC<{ className?: string }>;
  }[] = [
    { id: "overview", label: "總覽與快速設定", mobileLabel: "總覽", icon: Settings },
    { id: "profile", label: "個人資料", mobileLabel: "個人資料", icon: UserIcon },
    { id: "timelimit", label: "健康使用時限", mobileLabel: "使用時限", icon: Clock },
    { id: "personalization", label: "個人化推薦", mobileLabel: "個人化", icon: Sparkles },
    { id: "account", label: "隱私與帳戶管理", mobileLabel: "帳戶安全", icon: Shield },
  ];

  const timeLimitBounds = getTimeLimitBounds(tlCycle);
  const timeLimitErr = tlEnabled
    ? validateTimeLimitMinutes(tlCycle, tlMinutes)
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="帳號與隱私設定"
      className="fixed inset-0 z-40 bg-slate-50 text-slate-900 flex flex-col w-screen h-screen overflow-hidden animate-fadeIn"
    >
      {/* Full-Screen Top Header */}
      <header className="bg-white border-b border-slate-200/80 px-4 sm:px-8 py-3.5 shrink-0">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
              aria-label="返回個人主頁"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">返回個人主頁</span>
            </button>

            <div className="h-5 w-px bg-slate-200 hidden sm:block shrink-0" />

            <div className="min-w-0">
              <h1 className="font-bold text-slate-900 text-base sm:text-lg leading-tight truncate">
                帳號與隱私設定
              </h1>
              <p className="text-xs text-slate-500 truncate mt-0.5">
                {formatHandle(user.username)} · 個人設定中心
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full hover:bg-slate-100 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            aria-label="關閉設定頁面"
            title="關閉設定頁面"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Mobile Horizontal Tabs */}
      <nav
        aria-label="設定分類"
        className="md:hidden bg-white border-b border-slate-200/80 px-3 shrink-0 overflow-x-auto"
      >
        <div className="flex items-center gap-2 min-w-max">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-3 px-2.5 text-xs font-bold border-b-2 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 min-h-[44px] cursor-pointer ${
                  isActive
                    ? "border-emerald-600 text-emerald-700"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Main Full-Screen Workspace */}
      <div className="flex-1 max-w-5xl mx-auto w-full flex overflow-hidden">
        {/* Desktop Left Navigation Sidebar */}
        <aside className="hidden md:flex md:flex-col w-64 shrink-0 border-r border-slate-200/80 bg-white/60 dark:bg-[#101822] p-5 justify-between overflow-y-auto">
          <nav aria-label="設定選單" className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full px-3.5 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-3 transition-colors cursor-pointer whitespace-nowrap min-h-[42px] ${
                    isActive
                      ? "bg-emerald-50 text-emerald-800 border border-emerald-200/80"
                      : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 border border-transparent"
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? "text-emerald-600" : "text-slate-400"
                    }`}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* User Summary & Quick Logout in Sidebar Footer */}
          <div className="pt-4 border-t border-slate-200/80 space-y-3">
            <div className="flex items-center gap-3 px-1">
              <img
                src={
                  user?.avatar ||
                  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80"
                }
                alt={user?.name || "User"}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-xl object-cover border border-slate-200 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 truncate">
                  {user.name}
                </p>
                <p className="text-[11px] text-slate-500 truncate">
                  {formatHandle(user.username)}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onLogout();
              }}
              className="w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200/80 flex items-center justify-center gap-2 transition-colors cursor-pointer min-h-[40px]"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>登出帳號</span>
            </button>
          </div>
        </aside>

        {/* Scrollable Content Pane */}
        <main className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 sm:py-8">
          <div className="max-w-2xl mx-auto space-y-6 pb-10">
            {/* TAB 1: Overview */}
            {activeTab === "overview" && (
              <div className="space-y-6">
                <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <img
                      src={
                        user?.avatar ||
                        "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80"
                      }
                      alt={user?.name || "User"}
                      referrerPolicy="no-referrer"
                      className="w-14 h-14 rounded-2xl object-cover border border-slate-200 shrink-0"
                    />
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-slate-900 truncate">
                        {user.name}
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {formatHandle(user.username)}
                        {user.email ? ` · ${user.email}` : ""}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("profile")}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
                  >
                    編輯個人資料
                  </button>
                </div>

                {/* Appearance Theme Selector */}
                <SettingsThemeSelector />

                {/* Settings Directory */}
                <section aria-label="設定項目列表" className="space-y-2">
                  <h2 className="text-xs font-bold text-slate-500 px-1">
                    帳號與偏好設定
                  </h2>
                  <div className="bg-white border border-slate-200/80 rounded-2xl divide-y divide-slate-100 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setActiveTab("profile")}
                      className="w-full px-5 py-4 flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <UserIcon className="w-5 h-5 text-emerald-600 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-800">
                            個人資料與頭像
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            {canEditBanner
                              ? "修改顯示名稱、帳號 Handle、大頭貼、橫幅與自我介紹 · 即時生效"
                              : "修改顯示名稱、帳號 Handle、大頭貼與自我介紹 · 即時生效"}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab("timelimit")}
                      className="w-full px-5 py-4 flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <Clock className="w-5 h-5 text-indigo-600 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-800">
                            健康使用時限設定
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5 tabular-nums truncate">
                            {user.timeLimit?.enabled
                              ? `已開啟 · ${user.timeLimit.limitMinutes} 分鐘 / ${cycleLabel}`
                              : "目前未開啟使用時間限制"}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {isTimeLimitLocked && (
                          <Lock className="w-4 h-4 text-amber-600" />
                        )}
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab("personalization")}
                      className="w-full px-5 py-4 flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <Sparkles className="w-5 h-5 text-emerald-600 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-800">
                            個人化推薦演算法
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            {personalizationEnabled
                              ? "已開啟 · 依興趣、閱讀停留時間與探索偏好排序"
                              : "已關閉 · 使用純時間順序並停止累積個人化資料"}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={onOpenBirthDateChange}
                      className="w-full px-5 py-4 flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <Calendar className="w-5 h-5 text-emerald-600 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-800">
                            {!user.birthDate
                              ? "補設定生日年齡 (免待審查)"
                              : "申請變更生日 (經系統審核)"}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            目前設定：{user.birthDate ? user.birthDate : "尚未設定"}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenFeedbackModal?.()}
                      className="w-full px-5 py-4 flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <MessageSquarePlus className="w-5 h-5 text-purple-600 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-800">
                            意見與錯誤反饋
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            回報系統問題或提供功能建議 · 專人處理
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  </div>
                </section>

                {/* Session & Danger Actions */}
                <section aria-label="帳號管理" className="space-y-2">
                  <h2 className="text-xs font-bold text-slate-500 px-1">
                    安全與登入狀態
                  </h2>
                  <div className="bg-white border border-slate-200/80 rounded-2xl divide-y divide-slate-100 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onLogout();
                      }}
                      className="w-full px-5 py-4 flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3.5">
                        <LogOut className="w-5 h-5 text-slate-600 shrink-0" />
                        <div>
                          <p className="text-sm font-bold text-slate-800">
                            登出帳號
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            結束目前裝置的登入工作階段
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab("account");
                        setIsConfirmingDelete(true);
                      }}
                      className="w-full px-5 py-4 flex items-center justify-between gap-4 hover:bg-rose-50/70 transition-colors text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3.5">
                        <Trash2 className="w-5 h-5 text-rose-600 shrink-0" />
                        <div>
                          <p className="text-sm font-bold text-rose-600">
                            刪除帳戶
                          </p>
                          <p className="text-xs text-rose-500/90 mt-0.5">
                            永久抹除雲端與本機個人資料，無法復原
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-rose-400 shrink-0" />
                    </button>
                  </div>
                </section>
              </div>
            )}

            {/* TAB 2: Profile Edit */}
            {activeTab === "profile" && (
              <form
                onSubmit={handleSaveProfile}
                className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-7 space-y-6"
              >
                <div className="border-b border-slate-100 pb-4">
                  <h2 className="text-base font-bold text-slate-900">
                    編輯個人資料
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    {canEditBanner
                      ? "更新您的顯示名稱、帳號 Handle、大頭貼、帳戶橫幅與自我介紹"
                      : "更新您的顯示名稱、帳號 Handle、大頭貼與自我介紹"}
                  </p>
                </div>

                {/* Custom Account Banner (PRO / MAX only) */}
                {canEditBanner && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block text-xs font-bold text-slate-700">
                        帳戶橫幅圖片（pro / max 專屬）
                      </label>
                      {editBanner && (
                        <button
                          type="button"
                          onClick={() => setEditBanner("")}
                          className="text-xs font-bold text-rose-500 hover:text-rose-600 cursor-pointer whitespace-nowrap"
                        >
                          恢復預設橫幅
                        </button>
                      )}
                    </div>
                    <div
                      className={`relative h-28 sm:h-32 rounded-2xl overflow-hidden border border-slate-200 bg-gradient-to-r ${resolvedProfileTheme.bannerClass} flex items-center justify-center`}
                    >
                      {editBanner ? (
                        <img
                          src={editBanner}
                          alt="帳戶橫幅預覽"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-xs font-semibold text-slate-600/80 bg-white/75 backdrop-blur-xs px-3 py-1 rounded-full">
                          目前使用主題漸層橫幅
                        </span>
                      )}
                      <label className="absolute bottom-2.5 right-2.5 px-3 py-1.5 bg-white/95 hover:bg-white text-slate-700 rounded-xl text-xs font-bold cursor-pointer shadow-sm border border-slate-200 flex items-center gap-1.5">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{isUploadingBanner ? "處理中..." : "上傳橫幅"}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleBannerFileUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                    <input
                      id="settings-banner-url"
                      type="text"
                      value={editBanner}
                      onChange={(e) => setEditBanner(e.target.value)}
                      placeholder="或貼上橫幅圖片網址 (https://...)"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                    />
                  </div>
                )}

                {/* Avatar Upload & Presets */}
                <div className="space-y-3">
                  <label className="block text-xs font-bold text-slate-700">
                    個人大頭貼
                  </label>
                  <div className="flex items-center gap-4">
                    <img
                      src={editAvatar || user.avatar}
                      alt="大頭貼預覽"
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-2xl object-cover border border-slate-200 shrink-0"
                    />
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <label className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-xl text-xs font-bold cursor-pointer transition-colors border border-emerald-200 min-h-[40px]">
                        <Upload className="w-3.5 h-3.5" />
                        <span>
                          {isUploadingAvatar ? "上傳圖片中..." : "上傳本地照片"}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleAvatarFileUpload}
                          className="hidden"
                        />
                      </label>
                      <p className="text-[11px] text-slate-400">
                        支援 JPG、PNG，系統將自動壓縮以保持載入流暢
                      </p>
                    </div>
                  </div>

                  <div>
                    <span className="text-xs font-medium text-slate-500 block mb-2">
                      或選擇預設頭像：
                    </span>
                    <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                      {PRESET_AVATARS.map((url, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setEditAvatar(url)}
                          aria-label={`預設頭像 ${idx + 1}`}
                          className={`w-10 h-10 rounded-xl overflow-hidden border-2 transition-all cursor-pointer shrink-0 ${
                            editAvatar === url
                              ? "border-emerald-500 ring-2 ring-emerald-200"
                              : "border-slate-200 hover:border-slate-400"
                          }`}
                        >
                          <img
                            src={url}
                            alt={`預設頭像 ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="settings-avatar-url"
                      className="block text-xs font-medium text-slate-500 mb-1"
                    >
                      或貼上頭像圖片網址
                    </label>
                    <input
                      id="settings-avatar-url"
                      type="text"
                      value={editAvatar}
                      onChange={(e) => setEditAvatar(e.target.value)}
                      placeholder="https://..."
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                    />
                  </div>
                </div>

                {/* Display Name & Username */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="settings-display-name"
                      className="block text-xs font-bold text-slate-700"
                    >
                      顯示名稱
                    </label>
                    <input
                      id="settings-display-name"
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      placeholder="輸入顯示名稱..."
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="settings-username"
                      className="block text-xs font-bold text-slate-700"
                    >
                      帳號 Handle (用戶名)
                    </label>
                    <div className="relative flex items-center">
                      <span className="absolute left-3.5 text-sm font-bold text-slate-400">
                        @
                      </span>
                      <input
                        id="settings-username"
                        type="text"
                        value={editUsername}
                        onChange={(e) => setEditUsername(e.target.value)}
                        placeholder="ualbber_user"
                        className="w-full pl-8 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                        required
                      />
                    </div>
                  </div>
                </div>

                {/* Bio */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="settings-bio"
                    className="block text-xs font-bold text-slate-700"
                  >
                    個人簡介
                  </label>
                  <textarea
                    id="settings-bio"
                    value={editBio}
                    onChange={(e) => setEditBio(e.target.value)}
                    rows={3}
                    placeholder="寫點關於你自己的介紹..."
                    className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-400 resize-none"
                  />
                </div>

                {profileError && (
                  <p className="text-xs font-bold text-rose-600 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{profileError}</span>
                  </p>
                )}

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
                  {profileSaved ? (
                    <span className="text-xs font-bold text-emerald-700 flex items-center gap-1.5">
                      <Check className="w-4 h-4" />
                      <span>已儲存個人資料變更</span>
                    </span>
                  ) : (
                    <span className="text-xs text-slate-400">
                      儲存後立即套用至您的個人主頁與貼文
                    </span>
                  )}

                  <button
                    type="submit"
                    className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold rounded-xl cursor-pointer transition-colors whitespace-nowrap shrink-0 min-h-[42px]"
                  >
                    儲存個人資料
                  </button>
                </div>
              </form>
            )}

            {/* TAB 3: Health Time Limit */}
            {activeTab === "timelimit" && (
              <form
                onSubmit={handleSaveTimeLimit}
                className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-7 space-y-6"
              >
                <div className="border-b border-slate-100 pb-4">
                  <h2 className="text-base font-bold text-slate-900">
                    健康使用時限設定
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    管控每個週期的使用時間上限，培養健康的社群瀏覽習慣
                  </p>
                </div>

                {isTimeLimitLocked && (
                  <div className="bg-amber-50 border border-amber-200/80 rounded-xl p-4 text-amber-900 text-xs space-y-1">
                    <p className="font-bold flex items-center gap-1.5 text-amber-800">
                      <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>最後 10 分鐘保護鎖定中</span>
                    </p>
                    <p className="text-amber-800/90 leading-relaxed">
                      您的時限剩餘時間不足 10 分鐘，系統已自動進入防護鎖定狀態。在此期間暫時無法修改或關閉時限。
                    </p>
                  </div>
                )}

                <div className="flex items-center justify-between p-4 bg-slate-50 border border-slate-200/80 rounded-xl gap-4">
                  <div>
                    <span className="block text-sm font-bold text-slate-800">
                      開啟使用時間限制
                    </span>
                    <span className="block text-xs text-slate-500 mt-0.5">
                      達到設定上限時提醒您適度休息
                    </span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      aria-label="開啟使用時間限制"
                      disabled={isTimeLimitLocked}
                      checked={tlEnabled}
                      onChange={(e) => setTlEnabled(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600 peer-disabled:opacity-50" />
                  </label>
                </div>

                {!tlEnabled ? (
                  <div className="bg-rose-50 border border-rose-200/80 rounded-xl p-4 text-rose-900 text-xs space-y-1">
                    <p className="font-bold flex items-center gap-1.5 text-rose-700">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>關閉時限提醒</span>
                    </p>
                    <p className="text-rose-800/90 leading-relaxed">
                      關閉使用時限後，系統將無法為您提醒使用時間，這可能無法讓您的使用時間受到健康有效的管控。
                    </p>
                  </div>
                ) : (
                  <div className="p-4 sm:p-5 bg-slate-50 border border-slate-200/80 rounded-xl space-y-5">
                    <div>
                      <span className="block text-xs font-bold text-slate-700 mb-2">
                        選擇更新週期
                      </span>
                      <div className="grid grid-cols-3 gap-2.5">
                        {(["1h", "3h", "1d"] as TimeLimitCycle[]).map((c) => {
                          const bounds = getTimeLimitBounds(c);
                          return (
                            <button
                              key={c}
                              type="button"
                              disabled={isTimeLimitLocked}
                              onClick={() => {
                                setTlCycle(c);
                                setTlMinutes(Math.round(bounds.total * 0.5));
                              }}
                              className={`py-2.5 px-3 rounded-xl text-xs font-bold transition-all border cursor-pointer disabled:opacity-50 min-h-[42px] whitespace-nowrap ${
                                tlCycle === c
                                  ? "bg-indigo-600 text-white border-indigo-600"
                                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                              }`}
                            >
                              {c === "1h"
                                ? "1 小時"
                                : c === "3h"
                                ? "3 小時"
                                : "1 天"}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <label
                          htmlFor="settings-tl-minutes"
                          className="font-bold text-slate-700"
                        >
                          使用時限 (分鐘)
                        </label>
                        <span className="text-xs font-medium text-slate-500 tabular-nums">
                          允許範圍：{timeLimitBounds.minMinutes} ~{" "}
                          {timeLimitBounds.maxMinutes} 分鐘
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <input
                          id="settings-tl-minutes"
                          type="number"
                          disabled={isTimeLimitLocked}
                          min={timeLimitBounds.minMinutes}
                          max={timeLimitBounds.maxMinutes}
                          value={tlMinutes}
                          onChange={(e) => setTlMinutes(Number(e.target.value))}
                          className={`w-full px-3.5 py-2.5 text-sm font-bold tabular-nums bg-white border rounded-xl focus:outline-none focus:ring-2 disabled:opacity-50 ${
                            timeLimitErr
                              ? "border-red-400 focus:ring-red-400 text-red-600"
                              : "border-slate-200 focus:ring-indigo-500 text-slate-800"
                          }`}
                        />
                        <span className="text-xs font-bold text-slate-500 shrink-0">
                          分鐘
                        </span>
                      </div>
                      {timeLimitErr && (
                        <p className="text-xs font-bold text-red-600 flex items-center gap-1 pt-0.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>{timeLimitErr}</span>
                        </p>
                      )}
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
                  {timeLimitSaved ? (
                    <span className="text-xs font-bold text-emerald-700 flex items-center gap-1.5">
                      <Check className="w-4 h-4" />
                      <span>已儲存健康時限設定</span>
                    </span>
                  ) : (
                    <span className="text-xs text-slate-400 tabular-nums">
                      本週期已使用 {user.timeLimit?.usedMinutes || 0} 分鐘
                    </span>
                  )}

                  <button
                    type="submit"
                    disabled={isTimeLimitLocked || !!timeLimitErr}
                    className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-xs sm:text-sm rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[42px]"
                  >
                    儲存時限設定
                  </button>
                </div>
              </form>
            )}

            {/* TAB 4: Personalization Algorithm Settings */}
            {activeTab === "personalization" && (
              <div className="space-y-6">
                <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-7 space-y-6">
                  <div className="border-b border-slate-100 pb-4">
                    <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-emerald-600" />
                      <span>個人化設定</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                      控制首頁動態牆是否啟用個人化推薦演算法，或清除已累積的個人化資料
                    </p>
                  </div>

                  {/* Personalization Toggle */}
                  <div className="flex items-center justify-between p-4 bg-slate-50 border border-slate-200/80 rounded-xl gap-4">
                    <div className="space-y-1">
                      <span className="block text-sm font-bold text-slate-800">
                        啟用個人化演算法推薦
                      </span>
                      <span className="block text-xs text-slate-500 leading-relaxed">
                        {personalizationEnabled
                          ? "系統會依您的按讚互動、貼文停留閱讀時間、熱度與新鮮度、好友與探索多樣性排列動態牆。"
                          : "已關閉個人化功能：首頁動態牆改為純時間順序顯示，並立即停止累積任何興趣與停留資料。"}
                      </span>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        aria-label="啟用個人化演算法推薦"
                        checked={personalizationEnabled}
                        onChange={(e) => onTogglePersonalization?.(e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600" />
                    </label>
                  </div>

                  {/* Clear Personalization Data */}
                  <div className="pt-2 border-t border-slate-100 space-y-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        刪除個人化資料
                      </h3>
                      <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                        清除已累積的興趣標籤、互動與停留紀錄，並將探索專一性與頻道偏好重置為初始狀態。
                      </p>
                    </div>

                    {personalizationResetDone && (
                      <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-700 flex items-center gap-2">
                        <Check className="w-4 h-4 shrink-0" />
                        <span>已刪除所有個人化資料並重置推薦偏好</span>
                      </div>
                    )}

                    {isConfirmingResetPersonalization ? (
                      <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-3">
                        <div className="flex items-start gap-2 text-amber-900 text-xs font-bold leading-relaxed">
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                          <span>確定要刪除所有已累積的個人化資料嗎？清除後將重新學習您的偏好。</span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => setIsConfirmingResetPersonalization(false)}
                            className="px-4 py-2 bg-white border border-slate-200 text-slate-700 font-bold text-xs rounded-xl hover:bg-slate-50 cursor-pointer min-h-[38px]"
                          >
                            取消
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onResetPersonalization?.();
                              setIsConfirmingResetPersonalization(false);
                              setPersonalizationResetDone(true);
                              setTimeout(() => setPersonalizationResetDone(false), 3000);
                            }}
                            className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl cursor-pointer min-h-[38px]"
                          >
                            確認刪除
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setIsConfirmingResetPersonalization(true)}
                        className="px-4 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer min-h-[40px]"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>刪除個人化資料</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 5: Privacy & Account Security Management */}
            {activeTab === "account" && (() => {
              const currentSessionId = getCurrentSessionId();
              const currentDeviceId = getOrCreateDeviceId();
              const cachedIp = getCachedClientIp();
              const currentEnv = detectDeviceEnvironment();
              const sessions = deduplicateSecuritySessions(user.securitySessions || []);
              const trustedDeviceList = deduplicateTrustedDevices(user.trustedDevices || []);
              const isSameTrustedDevice = (d: { id: string; ip?: string; os?: string; browser?: string }) =>
                d.id === currentDeviceId ||
                (Boolean(cachedIp) &&
                  Boolean(d.ip) &&
                  d.ip === cachedIp &&
                  d.os === currentEnv.os &&
                  d.browser === currentEnv.browser);
              const otherSessionsCount = sessions.filter(
                (s) => s.id !== currentSessionId && s.deviceId !== currentDeviceId
              ).length;
              const isEmailVerified = Boolean(auth.currentUser?.emailVerified);
              const is2faEnabled = enrolledFactors.length > 0;
              const effectiveBlockedIds = Array.from(
                new Set([...(blockedUserIds || []), ...(user.blockedUserIds || [])])
              );
              const blockedUsersList = effectiveBlockedIds.map((id) => {
                const found = allUsers.find((u) => u.id === id);
                return (
                  found || {
                    id,
                    name: "已封鎖使用者",
                    username: id.slice(0, 10),
                    avatar:
                      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=100&q=80",
                  }
                );
              });

              const handleStartTotpEnroll = async () => {
                if (!auth.currentUser) {
                  setTwoFaError("請先完成帳號登入驗證後再設定兩步驟驗證。");
                  return;
                }
                setIs2faLoading(true);
                setTwoFaError("");
                setTwoFaSuccess("");
                try {
                  const mfaUser = multiFactor(auth.currentUser);
                  const session = await mfaUser.getSession();
                  const secret = await TotpMultiFactorGenerator.generateSecret(session);
                  const accountName =
                    user.email || auth.currentUser.email || user.username || "ualbber";
                  const qrUri = secret.generateQrCodeUrl(accountName, "ualbber");
                  const dataUrl = await QRCode.toDataURL(qrUri, {
                    width: 220,
                    margin: 1,
                    color: { dark: "#0f172a", light: "#ffffff" },
                  });
                  setTotpSecretObj(secret);
                  setTotpQrDataUrl(dataUrl);
                } catch (err: any) {
                  const code = err?.code || "";
                  if (code === "auth/requires-recent-login") {
                    const usesGoogle = Boolean(
                      auth.currentUser?.providerData?.some((p) => p.providerId === "google.com")
                    );
                    const hasEmail = Boolean((user.email || auth.currentUser?.email || "").trim());
                    if (!usesGoogle && hasEmail) {
                      setSensitiveActionModal("reauth_totp_2fa");
                    } else {
                      setTwoFaError(
                        "為確保安全，設定兩步驟驗證前需要重新驗證目前登入身分。"
                      );
                    }
                  } else if (code === "auth/operation-not-allowed") {
                    setTwoFaError(
                      "系統目前尚未開啟驗證器多重驗證功能，請先改用受信任裝置或信箱驗證。"
                    );
                  } else {
                    setTwoFaError(err?.message || "無法產生驗證器金鑰，請稍後再試。");
                  }
                } finally {
                  setIs2faLoading(false);
                }
              };
              startTotpEnrollRef.current = handleStartTotpEnroll;

              const handleGoogleReauthFor2fa = async () => {
                if (!auth.currentUser) return;
                setIs2faLoading(true);
                setTwoFaError("");
                try {
                  const provider = new GoogleAuthProvider();
                  provider.setCustomParameters({ prompt: "select_account" });
                  await reauthenticateWithPopup(auth.currentUser, provider);
                  setTwoFaSuccess("已完成重新驗證，請再次點擊「啟用兩步驟驗證」。");
                } catch (err: any) {
                  setTwoFaError(err?.message || "Google 重新驗證失敗");
                } finally {
                  setIs2faLoading(false);
                }
              };

              const handleConfirmTotpEnroll = async (e: React.FormEvent) => {
                e.preventDefault();
                if (!auth.currentUser || !totpSecretObj) return;
                const cleanCode = totpVerifyCode.replace(/\D/g, "");
                if (cleanCode.length !== 6) {
                  setTwoFaError("請輸入 Authenticator App 上的 6 位數驗證碼。");
                  return;
                }
                setIs2faLoading(true);
                setTwoFaError("");
                try {
                  const assertion =
                    TotpMultiFactorGenerator.assertionForEnrollment(
                      totpSecretObj,
                      cleanCode
                    );
                  await multiFactor(auth.currentUser).enroll(
                    assertion,
                    totpFriendlyName.trim() || "Authenticator 驗證器"
                  );
                  refreshMfaFactors();
                  setTotpSecretObj(null);
                  setTotpQrDataUrl("");
                  setTotpVerifyCode("");
                  setTwoFaSuccess("已成功啟用驗證器兩步驟驗證！");
                } catch (err: any) {
                  if (err?.code === "auth/invalid-verification-code") {
                    setTwoFaError("驗證碼不正確或已過期，請確認驗證器 App 最新 6 位數。");
                  } else {
                    setTwoFaError(err?.message || "綁定兩步驟驗證失敗，請重試。");
                  }
                } finally {
                  setIs2faLoading(false);
                }
              };

              const executeDisable2fa = async () => {
                if (!auth.currentUser || enrolledFactors.length === 0) return;
                setIs2faLoading(true);
                setTwoFaError("");
                try {
                  const mfaUser = multiFactor(auth.currentUser);
                  for (const f of mfaUser.enrolledFactors) {
                    await mfaUser.unenroll(f);
                  }
                  refreshMfaFactors();
                  setTwoFaSuccess("已安全停用兩步驟驗證。");
                } catch (err: any) {
                  setTwoFaError(err?.message || "停用兩步驟驗證失敗");
                } finally {
                  setIs2faLoading(false);
                }
              };

              return (
                <div className="space-y-6">
                  {/* 1. 安全狀態總覽列 */}
                  <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                        <ShieldCheck className="w-5 h-5 text-emerald-600" />
                        <span>帳戶安全狀態總覽</span>
                      </h2>
                      <span
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${
                          is2faEnabled && isEmailVerified
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-amber-50 text-amber-700 border-amber-200"
                        }`}
                      >
                        {is2faEnabled && isEmailVerified ? "高強度防護中" : "建議強化保護"}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                        <p className="text-[11px] font-semibold text-slate-500">Email 身份驗證</p>
                        <p className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              isEmailVerified ? "bg-emerald-500" : "bg-amber-500"
                            }`}
                          />
                          {isEmailVerified ? "已完成驗證" : "待驗證"}
                        </p>
                      </div>

                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                        <p className="text-[11px] font-semibold text-slate-500">兩步驟驗證</p>
                        <p className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              is2faEnabled || user.device2faEnabled || user.email2faEnabled
                                ? "bg-emerald-500"
                                : "bg-slate-400"
                            }`}
                          />
                          {is2faEnabled || user.device2faEnabled || user.email2faEnabled
                            ? "已啟用多重防護"
                            : "尚未啟用"}
                        </p>
                      </div>

                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                        <p className="text-[11px] font-semibold text-slate-500">受信任授權裝置</p>
                        <p className="text-xs font-black text-slate-900 tabular-nums">
                          {trustedDeviceList.length} 台授權裝置 / {Math.max(1, sessions.length)} 台在線
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Membership Quick Banner when enabled */}
                  {membershipEnabled && (
                    <div className="bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0">
                          <Crown className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-slate-900">
                            {user.isPlus ? "Ualbber Plus 會員方案使用中" : "探索 ualbber plan 會員方案"}
                          </h3>
                          <p className="text-xs text-slate-600 mt-0.5">
                            {user.isPlus
                              ? "享有每日 30 次 AI 使用、+25MB 檔案上傳與免廣告體驗"
                              : "升級 Ualbber Plus 解鎖更高 AI 權限、更大上傳容量與無廣告體驗"}
                          </p>
                        </div>
                      </div>
                      {onOpenPlanPage && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenPlanPage();
                          }}
                          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                        >
                          查看方案
                        </button>
                      )}
                    </div>
                  )}

                  {/* 2. 官方兩步驟驗證 (驗證器) */}
                  <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                          <KeyRound className="w-4 h-4 text-emerald-600" />
                          <span>兩步驟驗證 (驗證器 App)</span>
                        </h3>
                        <p className="text-xs text-slate-500 leading-relaxed">
                          使用 Google Authenticator、1Password 或 Apple 密碼產生 6 位數動態驗證碼，全面保護您的帳戶登入流程。
                        </p>
                      </div>

                      {!is2faEnabled && !totpSecretObj && (
                        <button
                          type="button"
                          onClick={handleStartTotpEnroll}
                          disabled={is2faLoading}
                          className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                        >
                          {is2faLoading ? "準備中..." : "啟用兩步驟驗證"}
                        </button>
                      )}

                      {is2faEnabled && (
                        <button
                          type="button"
                          onClick={() => setSensitiveActionModal("disable_2fa")}
                          disabled={is2faLoading}
                          className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                        >
                          停用兩步驟驗證
                        </button>
                      )}
                    </div>

                    {twoFaError && (
                      <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-semibold space-y-2">
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>{twoFaError}</span>
                        </div>
                        {twoFaError.includes("重新驗證") && (
                          <div className="flex flex-wrap items-center gap-2">
                            {auth.currentUser?.providerData?.some(
                              (p) => p.providerId === "google.com"
                            ) && (
                              <button
                                type="button"
                                onClick={handleGoogleReauthFor2fa}
                                className="px-3 py-1.5 bg-white border border-rose-200 text-rose-700 rounded-lg text-xs font-bold hover:bg-rose-100 cursor-pointer"
                              >
                                使用 Google 快速重新驗證
                              </button>
                            )}
                            {(user.email || auth.currentUser?.email) && (
                              <button
                                type="button"
                                onClick={() => setSensitiveActionModal("reauth_totp_2fa")}
                                className="px-3 py-1.5 bg-white border border-rose-200 text-rose-700 rounded-lg text-xs font-bold hover:bg-rose-100 cursor-pointer"
                              >
                                使用官方無密碼信箱重新驗證
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {twoFaSuccess && (
                      <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-800 flex items-center gap-2">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>{twoFaSuccess}</span>
                      </div>
                    )}

                    {is2faEnabled && (
                      <div className="p-3.5 bg-emerald-50/70 border border-emerald-200/80 rounded-xl space-y-1.5">
                        {enrolledFactors.map((f) => (
                          <div key={f.uid} className="flex items-center justify-between text-xs">
                            <span className="font-bold text-emerald-900">
                              已綁定裝置：{f.displayName || "Authenticator 驗證器"}
                            </span>
                            <span className="text-[11px] font-semibold text-emerald-700">已啟用驗證器</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {totpSecretObj && totpQrDataUrl && (
                      <form
                        onSubmit={handleConfirmTotpEnroll}
                        className="p-4 sm:p-5 bg-slate-50 border border-slate-200 rounded-2xl space-y-4 animate-fadeIn"
                      >
                        <div className="flex flex-col sm:flex-row items-center gap-5">
                          <div className="bg-white p-2.5 rounded-2xl border border-slate-200 shrink-0">
                            <img
                              src={totpQrDataUrl}
                              alt="2FA Authenticator QR Code"
                              className="w-40 h-40 object-contain"
                            />
                          </div>
                          <div className="space-y-2.5 flex-1 min-w-0 text-xs">
                            <p className="font-bold text-slate-900">
                              步驟 1：使用驗證器 App 掃描左側 QR Code
                            </p>
                            <p className="text-slate-600 leading-relaxed">
                              若無法掃描，可點擊下方複製手動設定金鑰貼入驗證器 App：
                            </p>
                            <div className="flex items-center gap-2">
                              <code className="flex-1 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-mono text-[11px] text-slate-800 truncate select-all">
                                {totpSecretObj.secretKey}
                              </code>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard?.writeText?.(totpSecretObj.secretKey);
                                  setCopiedSecret(true);
                                  setTimeout(() => setCopiedSecret(false), 2000);
                                }}
                                className="px-2.5 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-[11px] font-bold text-slate-700 cursor-pointer flex items-center gap-1 shrink-0"
                              >
                                <Copy className="w-3 h-3" />
                                <span>{copiedSecret ? "已複製" : "複製"}</span>
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200/80">
                          <div className="space-y-1">
                            <label className="block text-[11px] font-bold text-slate-700">
                              步驟 2：輸入驗證器顯示的 6 位數驗證碼
                            </label>
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={6}
                              value={totpVerifyCode}
                              onChange={(e) => setTotpVerifyCode(e.target.value.replace(/\D/g, ""))}
                              placeholder="000000"
                              className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl font-mono text-sm font-black tracking-[0.3em] text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="block text-[11px] font-bold text-slate-700">
                              驗證器裝置備註名稱
                            </label>
                            <input
                              type="text"
                              value={totpFriendlyName}
                              onChange={(e) => setTotpFriendlyName(e.target.value)}
                              placeholder="Authenticator 驗證器"
                              className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setTotpSecretObj(null);
                              setTotpQrDataUrl("");
                              setTotpVerifyCode("");
                            }}
                            className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-200/70 rounded-xl cursor-pointer"
                          >
                            取消設定
                          </button>
                          <button
                            type="submit"
                            disabled={is2faLoading || totpVerifyCode.length !== 6}
                            className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl cursor-pointer"
                          >
                            {is2faLoading ? "綁定中..." : "確認並啟用兩步驟驗證"}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>

                  {/* 2B. 受信任授權裝置與郵件雙重保護 */}
                  <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                          <Smartphone className="w-4 h-4 text-emerald-600" />
                          <span>受信任授權裝置與跨裝置驗證</span>
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          當新裝置登入時，已授權的受信任裝置將跳出即時確認畫面（包含系統、硬體與免定位位置資訊）。
                        </p>
                      </div>
                      {!trustedDeviceList.some((d) => isSameTrustedDevice(d)) && (
                        <button
                          type="button"
                          onClick={async () => {
                            const snap = await detectDetailedDeviceSnapshot();
                            const nextTrusted = deduplicateTrustedDevices([
                              {
                                id: snap.deviceId,
                                label: snap.deviceLabel,
                                os: snap.os,
                                browser: snap.browser,
                                ...(snap.ip ? { ip: snap.ip } : {}),
                                hardware: snap.hardware,
                                location: snap.location,
                                timezone: snap.timezone,
                                addedAt: new Date().toISOString(),
                              },
                              ...trustedDeviceList.filter(
                                (d) =>
                                  d.id !== snap.deviceId &&
                                  !(
                                    Boolean(snap.ip) &&
                                    Boolean(d.ip) &&
                                    d.ip === snap.ip &&
                                    d.os === snap.os &&
                                    d.browser === snap.browser
                                  )
                              ),
                            ]);
                            const nextKnown = Array.from(
                              new Set([...(user.knownDeviceIds || []), snap.deviceId])
                            );
                            await onUpdateUserSecurity?.({
                              trustedDevices: nextTrusted,
                              knownDeviceIds: nextKnown,
                              device2faEnabled: true,
                            });
                          }}
                          className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                        >
                          將此裝置設為受信任裝置
                        </button>
                      )}
                    </div>

                    {trustedDeviceList.length === 0 ? (
                      <p className="text-xs text-slate-400 py-2">
                        尚未登錄任何受信任授權裝置，點擊右上按鈕即可直接將目前瀏覽器標記為授權裝置。
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {trustedDeviceList.map((dev) => {
                          const isThisDevice = isSameTrustedDevice(dev);
                          const presenceRec = trustedPresenceMap[dev.id];
                          const isLiveOnline =
                            isThisDevice ||
                            isTrustedDeviceOnlineAndLoggedIn(presenceRec);
                          return (
                            <div
                              key={dev.id}
                              className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <p className="text-xs font-bold text-slate-900 truncate">
                                    {dev.label}
                                    {isThisDevice ? "（目前這台裝置）" : ""}
                                  </p>
                                  <span
                                    className={`inline-flex items-center gap-1 text-[10px] font-bold ${
                                      isLiveOnline
                                        ? "text-emerald-600"
                                        : "text-slate-400"
                                    }`}
                                  >
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full ${
                                        isLiveOnline
                                          ? "bg-emerald-500"
                                          : "bg-slate-300"
                                      }`}
                                    />
                                    {isLiveOnline ? "在線・已登入" : "已登出／離線"}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-500 truncate mt-0.5">
                                  {dev.location || dev.timezone || "未知位置"}
                                  {dev.ip ? ` · IP ${dev.ip}` : ""} ·{" "}
                                  {dev.hardware || "標準瀏覽器"}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={async () => {
                                  const nextTrusted = trustedDeviceList.filter(
                                    (d) => d.id !== dev.id
                                  );
                                  await onUpdateUserSecurity?.({
                                    trustedDevices: nextTrusted,
                                    device2faEnabled: nextTrusted.length > 0 ? user.device2faEnabled : false,
                                  });
                                }}
                                className="px-3 py-1.5 bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 hover:border-rose-200 rounded-lg text-xs font-bold cursor-pointer shrink-0"
                              >
                                移除信任
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-bold text-slate-800">
                          使用受信任裝置進行兩步驟驗證
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          開啟後，未知新裝置登入時需獲得受信任裝置點選授權才可進入
                        </p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          aria-label="啟用受信任裝置兩步驟驗證"
                          checked={Boolean(user.device2faEnabled)}
                          onChange={(e) =>
                            void onUpdateUserSecurity?.({
                              device2faEnabled: e.target.checked,
                            })
                          }
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-slate-200 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600" />
                      </label>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-bold text-slate-800">
                          使用官方無密碼信箱驗證連結進行兩步驟驗證
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          啟用時將透過官方無密碼信箱連結完成確認，之後在新裝置登入時需額外驗證信箱
                        </p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          aria-label="啟用郵件兩步驟驗證"
                          checked={Boolean(user.email2faEnabled)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              if (!(user.email || auth.currentUser?.email || "").trim()) {
                                setTwoFaError("找不到可用的註冊信箱，無法啟用無密碼信箱兩步驟驗證。");
                                return;
                              }
                              setSensitiveActionModal("setup_email_2fa");
                            } else {
                              void onUpdateUserSecurity?.({
                                email2faEnabled: false,
                              });
                            }
                          }}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-slate-200 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600" />
                      </label>
                    </div>
                  </div>

                  {/* 3. 新裝置登入 Email 提醒開關 */}
                  <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 flex items-center justify-between gap-4">
                    <div className="space-y-1">
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <Mail className="w-4 h-4 text-emerald-600" />
                        <span>新裝置登入 Email 安全提醒</span>
                      </h3>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        當您的帳號從未紀錄過的新裝置或新瀏覽器登入時，自動寄發通知信至 {user.email || "您的註冊信箱"}。
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        aria-label="新裝置登入 Email 安全提醒"
                        checked={user.loginAlertEnabled !== false}
                        onChange={(e) => onUpdateLoginAlert?.(e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600" />
                    </label>
                  </div>

                  {/* 4. 登入紀錄與遠端踢除裝置 */}
                  <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                          <Monitor className="w-4 h-4 text-emerald-600" />
                          <span>登入紀錄與已登入裝置管理</span>
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          可隨時檢視並遠端中斷其他裝置的登入狀態
                        </p>
                      </div>
                      {otherSessionsCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setSensitiveActionModal("revoke_other_sessions")}
                          className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          登出所有其他裝置 ({otherSessionsCount})
                        </button>
                      )}
                    </div>

                    {sessions.length === 0 ? (
                      <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl flex items-center justify-between text-xs">
                        <div className="flex items-center gap-3">
                          <Smartphone className="w-4 h-4 text-emerald-600" />
                          <div>
                            <p className="font-bold text-slate-900">目前正在使用的裝置</p>
                            <p className="text-[11px] text-slate-500">登入狀態安全有效</p>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                          目前裝置
                        </span>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {sessions.map((sess) => {
                          const isCurrent =
                            sess.id === currentSessionId ||
                            sess.deviceId === currentDeviceId ||
                            (Boolean(cachedIp) &&
                              Boolean(sess.ip) &&
                              sess.ip === cachedIp &&
                              sess.os === currentEnv.os);
                          return (
                            <div
                              key={sess.id}
                              className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                                isCurrent
                                  ? "bg-emerald-50/50 border-emerald-200"
                                  : "bg-slate-50 border-slate-200/80"
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0">
                                  {/iOS|Android/i.test(sess.os) ? (
                                    <Smartphone className="w-4 h-4 text-slate-700" />
                                  ) : (
                                    <Monitor className="w-4 h-4 text-slate-700" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-xs font-bold text-slate-900 truncate">
                                      {sess.deviceLabel}
                                    </span>
                                    {isCurrent && (
                                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                        目前裝置
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                                    {sess.loginMethod === "google"
                                      ? "Google 登入"
                                      : sess.loginMethod === "email"
                                      ? "信箱登入"
                                      : "帳號登入"}{" "}
                                    {sess.ip ? `· IP ${sess.ip} ` : ""}· 登入於{" "}
                                    {new Date(sess.createdAt).toLocaleString("zh-TW", { hour12: false })}
                                  </p>
                                </div>
                              </div>

                              {!isCurrent && (
                                <button
                                  type="button"
                                  onClick={() => onRevokeSession?.(sess.id)}
                                  className="px-3 py-1.5 bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 hover:border-rose-200 rounded-lg text-xs font-bold cursor-pointer shrink-0"
                                >
                                  踢除裝置
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* 5. 已封鎖名單管理 */}
                  <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                          <UserX className="w-4 h-4 text-amber-600" />
                          <span>已封鎖名單管理</span>
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          封鎖名單中的使用者無法與您互動，您可在這裡隨時解除封鎖
                        </p>
                      </div>
                      <span className="text-xs font-bold text-slate-500 tabular-nums">
                        {blockedUsersList.length} 人
                      </span>
                    </div>

                    {blockedUsersList.length === 0 ? (
                      <p className="text-xs text-slate-400 text-center py-4">
                        目前沒有任何已封鎖的使用者
                      </p>
                    ) : (
                      <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                        {blockedUsersList.map((bUser) => (
                          <div
                            key={bUser.id}
                            className="p-3 bg-slate-50 border border-slate-200/80 rounded-xl flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <img
                                src={
                                  bUser.avatar ||
                                  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=100&q=80"
                                }
                                alt={bUser.name}
                                className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-900 truncate">
                                  {bUser.name}
                                </p>
                                <p className="text-[11px] text-slate-500 truncate">
                                  {formatHandle(bUser.username)}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => onToggleBlock?.(bUser.id)}
                              className="px-3 py-1.5 bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1 shrink-0"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>解除封鎖</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Quick Links & Logout */}
                  <div className="bg-white border border-slate-200/80 rounded-2xl divide-y divide-slate-100 overflow-hidden">
                    <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          {!user.birthDate
                            ? "補設定生日年齡 (免待審查)"
                            : "申請變更生日"}
                        </h3>
                        <p className="text-xs text-slate-500 mt-1 tabular-nums">
                          目前記錄：{user.birthDate ? user.birthDate : "尚未設定"} · 用於適齡保護驗證
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={onOpenBirthDateChange}
                        className="px-4 py-2.5 bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
                      >
                        {!user.birthDate ? "立即補設定" : "申請變更生日"}
                      </button>
                    </div>

                    <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          意見與錯誤反饋
                        </h3>
                        <p className="text-xs text-slate-500 mt-1">
                          遇到功能異常或想建議新功能，歡迎直接送出反饋給團隊
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenFeedbackModal?.()}
                        className="px-4 py-2.5 bg-slate-100 hover:bg-purple-50 text-slate-700 hover:text-purple-700 border border-slate-200 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
                      >
                        填寫意見反饋
                      </button>
                    </div>

                    <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          登出目前帳號
                        </h3>
                        <p className="text-xs text-slate-500 mt-1">
                          登出後將返回登入首頁，您的個人資料會保留於帳號中
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onLogout();
                        }}
                        className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
                      >
                        登出帳號
                      </button>
                    </div>
                  </div>

                  {/* Danger Zone (Protected by SensitiveActionVerifyModal) */}
                  <div className="bg-white border border-rose-200 rounded-2xl p-5 sm:p-6 space-y-4">
                    <div>
                      <h3 className="text-sm font-bold text-rose-700">
                        危險區域 · 永久刪除帳戶
                      </h3>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        刪除帳戶後，系統將從雲端與本機永久清除您的個人檔案、發布的貼文、留言與建立的粉專資料且無法復原，執行前須完成二次身份確認。
                      </p>
                    </div>

                    {isConfirmingDelete ? (
                      <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl space-y-3">
                        <div className="flex items-start gap-2 text-rose-700 text-xs font-bold leading-relaxed">
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                          <span>
                            確定要永久刪除帳戶嗎？此操作無法復原，下一步將要求二次驗證。
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => setIsConfirmingDelete(false)}
                            className="px-4 py-2 bg-white border border-slate-200 text-slate-700 font-bold text-xs rounded-xl hover:bg-slate-50 cursor-pointer min-h-[40px]"
                          >
                            取消
                          </button>
                          <button
                            type="button"
                            onClick={() => setSensitiveActionModal("delete_account")}
                            className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl cursor-pointer min-h-[40px]"
                          >
                            前往二次確認並刪除
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setIsConfirmingDelete(true)}
                        className="px-4 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer min-h-[40px]"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>刪除帳戶 (永久抹除資料)</span>
                      </button>
                    )}
                  </div>

                  {/* Full-Screen Unified Verification Page for Sensitive Operations */}
                  <AccountVerifyPage
                    isOpen={!!sensitiveActionModal}
                    context={
                      sensitiveActionModal === "reauth_totp_2fa"
                        ? "setup_email_2fa"
                        : sensitiveActionModal === "login_email_2fa"
                        ? "login_2fa"
                        : sensitiveActionModal || "delete_account"
                    }
                    userId={user.id}
                    userEmail={user.email}
                    trustedDevices={user.trustedDevices}
                    email2faEnabled={user.email2faEnabled}
                    device2faEnabled={user.device2faEnabled}
                    onCancel={() => setSensitiveActionModal(null)}
                    cancelLabel="取消並返回設定"
                    onVerified={async () => {
                      const action = sensitiveActionModal;
                      setSensitiveActionModal(null);
                      if (action === "delete_account") {
                        onClose();
                        onDeleteAccount?.();
                      } else if (action === "disable_2fa") {
                        await executeDisable2fa();
                      } else if (action === "revoke_other_sessions") {
                        onRevokeOtherSessions?.();
                      } else if (action === "setup_email_2fa") {
                        await onUpdateUserSecurity?.({
                          email2faEnabled: true,
                        });
                        setTwoFaSuccess("已完成官方無密碼信箱驗證，並成功啟用郵件兩步驟驗證！");
                      } else if (action === "reauth_totp_2fa") {
                        await startTotpEnrollRef.current?.();
                      }
                    }}
                  />
                </div>
              );
            })()}
          </div>
        </main>
      </div>
    </div>
  );
};
