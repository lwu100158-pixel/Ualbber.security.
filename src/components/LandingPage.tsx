import React, { useState, useEffect, useRef } from "react";
import { showToast } from "../lib/appDialog";
import {
  LogIn,
  ArrowRight,
  ChevronDown,
  ShieldCheck,
  Clock,
  Lock,
  Upload,
  Camera,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Mail,
  RefreshCw,
  RotateCcw,
  ChevronLeft,
  Sparkles,
  Users,
  Eye,
} from "lucide-react";
import { HappiLogo } from "./HappiLogo";
import { User } from "../types";
import {
  saveUserToFirestore,
  fetchUserFromFirestore,
  fetchAllUsersFromFirestore,
} from "../services/firestoreService";
import {
  sendSignInLinkToEmail,
  isSignInWithEmailLink,
  signInWithEmailLink,
  updateProfile,
  GoogleAuthProvider,
  signInWithPopup,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  inMemoryPersistence,
  getMultiFactorResolver,
  MultiFactorResolver,
  TotpMultiFactorGenerator,
} from "firebase/auth";
import { auth } from "../firebase";
import firebaseConfig from "../../firebase-applet-config.json";
import { TermsModal, TermTab } from "./TermsModal";
import { LegalFooter } from "./LegalFooter";
import { LoadingSpinner } from "./LoadingSpinner";
import { MintProgressBlindsTransition } from "./MintProgressBlindsTransition";
import { LandingStoryAnimation } from "./LandingStoryAnimation";
import { LandingChatShowcase } from "./LandingChatShowcase";
import { ReCaptchaModal } from "./ReCaptchaModal";
import {
  checkFraudDefense,
  loadRecaptchaEnterpriseScript,
  FraudDefenseAction,
} from "../lib/fraudDefense";
import {
  AccountSetupWizard,
  AccountSetupCompletionPayload,
} from "./AccountSetupWizard";
import { AccountVerifyPage } from "./AccountVerifyPage";
import { ensureRtdbConnection } from "../lib/deviceVerification";

interface LandingPageProps {
  onLogin: (
    userProfile?: Partial<User>,
    options?: {
      skipVerification?: boolean;
      initialFriendRequestIds?: string[];
    }
  ) => void;
}

const EMAIL_FOR_SIGN_IN_KEY = "ualbber_email_for_sign_in";
const PENDING_PROFILE_KEY = "ualbber_pending_register_profile";

const DEFAULT_AVATAR_SVG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#10b981"/><stop offset="100%" stop-color="#0f766e"/></linearGradient></defs><rect width="120" height="120" rx="60" fill="url(#g)"/><circle cx="60" cy="46" r="20" fill="#ecfdf5"/><path d="M26 102c5-20 19-30 34-30s29 10 34 30" fill="#ecfdf5"/></svg>`
  );

export const LandingPage: React.FC<LandingPageProps> = ({ onLogin }) => {
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<
    | "login"
    | "register"
    | "email_link_sent"
    | "confirm_email_for_link"
    | "profile_setup"
  >("login");
  const [isLightHeader, setIsLightHeader] = useState(false);

  // Fraud Defense (reCAPTCHA Enterprise + Human Verification Challenge)
  const [botHoneypot, setBotHoneypot] = useState("");
  const [fraudModalState, setFraudModalState] = useState<{
    isOpen: boolean;
    action: FraudDefenseAction;
    reason: string;
  }>({
    isOpen: false,
    action: "login",
    reason: "",
  });
  const pendingFraudRetryRef = useRef<((challengeToken: string) => void) | null>(null);

  useEffect(() => {
    if (showAuthModal) {
      loadRecaptchaEnterpriseScript();
    }
  }, [showAuthModal]);

  // Mint Progress & Blinds Transition States
  const [isBlindsActive, setIsBlindsActive] = useState(false);
  const pendingActionRef = useRef<(() => void) | null>(null);

  const triggerBlindsTransition = (action: () => void) => {
    if (isBlindsActive) {
      return;
    }
    pendingActionRef.current = action;
    setIsBlindsActive(true);
  };

  const isAutoAligningRef = useRef(false);
  const autoAlignLockTimerRef = useRef<number | undefined>(undefined);
  const lastScrollYRef = useRef(0);
  const scrollSettleTimerRef = useRef<number | undefined>(undefined);

  const HEADER_OFFSET = 64;

  const lockAutoAlign = (durationMs = 820) => {
    isAutoAligningRef.current = true;
    window.clearTimeout(autoAlignLockTimerRef.current);
    autoAlignLockTimerRef.current = window.setTimeout(() => {
      isAutoAligningRef.current = false;
    }, durationMs);
  };

  const scrollToTop = () => {
    lockAutoAlign();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (!el) return;
    lockAutoAlign();
    const targetTop = Math.max(
      0,
      Math.round(el.getBoundingClientRect().top + window.scrollY - HEADER_OFFSET)
    );
    window.scrollTo({ top: targetTop, behavior: "smooth" });
  };

  // Observe when user scrolls from Dark Hero/Story/Chat stages into the Bright Architecture section
  useEffect(() => {
    const architectureEl = document.getElementById("architecture");
    if (!architectureEl) return;

    const handleScroll = () => {
      const rect = architectureEl.getBoundingClientRect();
      setIsLightHeader(rect.top <= 72);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Form states
  const [email, setEmail] = useState("");
  const [confirmLinkEmail, setConfirmLinkEmail] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [loginError, setLoginError] = useState("");

  // Firebase TOTP 2FA Sign-In Challenge state
  const [mfaChallenge, setMfaChallenge] = useState<{
    resolver: MultiFactorResolver;
    mode: "google" | "email";
    pendingEmail?: string;
  } | null>(null);
  const [suggestedUsers, setSuggestedUsers] = useState<User[]>([]);
  const [pendingSetupUid, setPendingSetupUid] = useState<string>("");
  const [pendingSetupIsGoogle, setPendingSetupIsGoogle] = useState<boolean>(false);

  // Demo user database stored in localStorage
  const getRegisteredUsers = (): any[] => {
    try {
      const saved = localStorage.getItem("ualbber_registered_users");
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }
    return [
      {
        id: "u_demo",
        username: "user",
        email: "user@ualbber.com",
        name: "ualbber 探索者",
        avatar: DEFAULT_AVATAR_SVG,
        birthDate: "2000-01-01",
        isGuest: false,
      },
    ];
  };

  // Verification states
  const [registerError, setRegisterError] = useState("");
  const [registerErrorModalMsg, setRegisterErrorModalMsg] = useState("");

  const cleanErrorMessage = (msg: string): string => {
    return msg || "發生錯誤";
  };

  const triggerRegisterError = (msg: string) => {
    const cleaned = cleanErrorMessage(msg);
    setRegisterError(cleaned);
    if (cleaned) {
      setRegisterErrorModalMsg(cleaned);
    }
  };

  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const [resendStatus, setResendStatus] = useState("");
  const [linkConfirmError, setLinkConfirmError] = useState("");
  const [isCompletingEmailLink, setIsCompletingEmailLink] = useState(false);

  // Terms Agreement states
  const [agreePrivacy, setAgreePrivacy] = useState(false);
  const [agreeDisclaimer, setAgreeDisclaimer] = useState(false);
  const [agreeGuidelines, setAgreeGuidelines] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [termsModalTab, setTermsModalTab] = useState<TermTab>("about");

  // Auto-align from the first Hero screen (#top) smoothly into #story-stage on downward scroll
  useEffect(() => {
    const getStoryTargetTop = () => {
      const storyEl = document.getElementById("story-stage");
      if (!storyEl) return Math.max(0, window.innerHeight - HEADER_OFFSET);
      return Math.max(
        0,
        Math.round(storyEl.getBoundingClientRect().top + window.scrollY - HEADER_OFFSET)
      );
    };

    const handleWheel = (e: WheelEvent) => {
      if (showAuthModal || showTermsModal || isBlindsActive) return;

      if (isAutoAligningRef.current) {
        e.preventDefault();
        return;
      }

      const currentY = window.scrollY;
      const storyTargetTop = getStoryTargetTop();

      // Scrolling down from the first Hero screen -> cleanly align #story-stage
      if (currentY <= storyTargetTop * 0.45 && e.deltaY > 6) {
        e.preventDefault();
        scrollToSection("story-stage");
        return;
      }

      // Scrolling up while aligned at #story-stage -> cleanly return to Hero top
      if (Math.abs(currentY - storyTargetTop) <= 85 && e.deltaY < -6) {
        e.preventDefault();
        scrollToTop();
      }
    };

    const handleScrollAlign = () => {
      if (showAuthModal || showTermsModal || isBlindsActive) {
        lastScrollYRef.current = window.scrollY;
        return;
      }

      const currentY = window.scrollY;
      const prevY = lastScrollYRef.current;
      const scrollingDown = currentY > prevY;
      lastScrollYRef.current = currentY;

      if (isAutoAligningRef.current) return;

      window.clearTimeout(scrollSettleTimerRef.current);
      const storyTargetTop = getStoryTargetTop();

      if (currentY > 28 && currentY < storyTargetTop - 24) {
        scrollSettleTimerRef.current = window.setTimeout(() => {
          if (isAutoAligningRef.current) return;
          const settledY = window.scrollY;
          if (settledY <= 28 || settledY >= storyTargetTop - 24) return;
          if (scrollingDown || settledY >= storyTargetTop * 0.35) {
            scrollToSection("story-stage");
          } else {
            scrollToTop();
          }
        }, 120);
      }
    };

    lastScrollYRef.current = window.scrollY;
    window.addEventListener("wheel", handleWheel, { passive: false });
    window.addEventListener("scroll", handleScrollAlign, { passive: true });

    return () => {
      window.removeEventListener("wheel", handleWheel);
      window.removeEventListener("scroll", handleScrollAlign);
      window.clearTimeout(autoAlignLockTimerRef.current);
      window.clearTimeout(scrollSettleTimerRef.current);
    };
  }, [showAuthModal, showTermsModal, isBlindsActive]);

  const openAuth = (mode: "login" | "register" = "login") => {
    triggerBlindsTransition(() => {
      setAuthMode(mode);
      setShowAuthModal(true);
    });
  };

  const openTermsWithTab = (tab: TermTab) => {
    triggerBlindsTransition(() => {
      setTermsModalTab(tab);
      setShowTermsModal(true);
    });
  };

  const handleAcceptAllTerms = () => {
    setAgreePrivacy(true);
    setAgreeDisclaimer(true);
    setAgreeGuidelines(true);
    setLoginError("");
    setRegisterError("");
  };

  const getEmailLinkActionCodeSettings = () => ({
    url: `${window.location.origin}${window.location.pathname}`,
    handleCodeInApp: true,
  });

  const formatFirebasePasswordlessError = (err: any): string => {
    const code = err?.code || "";
    if (code === "auth/operation-not-allowed") {
      return "目前尚未開放電子郵件連結（無密碼登入）功能，請先使用下方 Google 帳號快速登入。";
    }
    if (code === "auth/unauthorized-domain") {
      return "目前網址尚未取得驗證授權，請稍後再試或使用 Google 帳號登入。";
    }
    if (code === "auth/invalid-email") {
      return "電子郵件格式不正確，請重新確認！";
    }
    if (
      code === "auth/invalid-action-code" ||
      code === "auth/expired-action-code"
    ) {
      return "此無密碼登入連結已過期或已被使用，請重新發送登入連結。";
    }
    if (code === "auth/too-many-requests") {
      return "發送次數過於頻繁，請稍候再試。";
    }
    return err?.message || "發送或驗證失敗，請稍後再試。";
  };

  const finalizeEmailLinkLogin = async (
    fbUser: any,
    cleanEmail: string,
    skipSecondaryVerify = false
  ) => {
    await fbUser.getIdToken(true);
    ensureRtdbConnection();

    window.localStorage.removeItem(EMAIL_FOR_SIGN_IN_KEY);
    window.history.replaceState({}, document.title, window.location.pathname);

    let pendingProfile: { displayName?: string; username?: string } | null = null;
    try {
      const rawPending = window.localStorage.getItem(PENDING_PROFILE_KEY);
      if (rawPending) {
        pendingProfile = JSON.parse(rawPending);
        window.localStorage.removeItem(PENDING_PROFILE_KEY);
      }
    } catch (e) {
      console.warn("Pending profile parse warning:", e);
    }

    const localUsers = getRegisteredUsers();
    let matchedUser = localUsers.find(
      (u) =>
        u.id === fbUser.uid ||
        (u.email && u.email.toLowerCase() === cleanEmail)
    );

    try {
      const ownCloud = await fetchUserFromFirestore(fbUser.uid).catch(() => null);
      if (ownCloud) {
        matchedUser = ownCloud;
      } else {
        const googleCloud = await fetchUserFromFirestore(`google_${fbUser.uid}`).catch(() => null);
        if (googleCloud) {
          matchedUser = googleCloud;
        }
      }
    } catch (cloudErr) {
      console.warn("Fetch cloud user after email link sign-in:", cloudErr);
    }

    if (matchedUser) {
      const userToLogin: Partial<User> = {
        ...matchedUser,
        id: matchedUser.id || fbUser.uid,
        username: matchedUser.username || cleanEmail.split("@")[0],
        email: matchedUser.email || cleanEmail,
        name: matchedUser.name || fbUser.displayName || cleanEmail.split("@")[0],
        avatar: matchedUser.avatar || fbUser.photoURL || DEFAULT_AVATAR_SVG,
        bio: matchedUser.bio || "",
        birthDate: matchedUser.birthDate ?? null,
        timeLimit: matchedUser.timeLimit,
        isGuest: false,
        hasCompletedBirthDatePrompt: true,
      };

      try {
        const updatedLocalList = localUsers.map((u) =>
          u.id === matchedUser.id || u.email?.toLowerCase() === cleanEmail
            ? { ...u, ...userToLogin }
            : u
        );
        localStorage.setItem(
          "ualbber_registered_users",
          JSON.stringify(updatedLocalList)
        );
      } catch (e) {
        console.error("Local user sync error:", e);
      }

      onLogin(
        userToLogin,
        skipSecondaryVerify ? { skipVerification: true } : undefined
      );
    } else {
      setEmail(cleanEmail);
      setDisplayName(
        pendingProfile?.displayName ||
          fbUser.displayName ||
          cleanEmail.split("@")[0]
      );
      setUsername(pendingProfile?.username || cleanEmail.split("@")[0]);
      setAvatarUrl(fbUser.photoURL || "");
      setPendingSetupUid(fbUser.uid || "");
      setPendingSetupIsGoogle(false);
      fetchAllUsersFromFirestore()
        .then((users) => {
          if (Array.isArray(users)) setSuggestedUsers(users);
        })
        .catch(() => {});
      setShowAuthModal(false);
      setAuthMode("profile_setup");
    }
  };

  const completeEmailLinkSignIn = async (targetEmail: string) => {
    const cleanEmail = targetEmail.trim().toLowerCase();
    if (!cleanEmail) {
      setLinkConfirmError("請輸入您接收登入連結的電子郵件地址。");
      return;
    }

    setIsCompletingEmailLink(true);
    setLinkConfirmError("");
    setLoginError("");

    try {
      const result = await signInWithEmailLink(
        auth,
        cleanEmail,
        window.location.href
      );
      await finalizeEmailLinkLogin(result.user, cleanEmail);
    } catch (err: any) {
      if (
        err?.code === "auth/multi-factor-auth-required" ||
        err?.code === "auth/multi-factor-required"
      ) {
        try {
          const resolver = getMultiFactorResolver(auth, err);
          setMfaChallenge({ resolver, mode: "email", pendingEmail: cleanEmail });
          setIsCompletingEmailLink(false);
          return;
        } catch (mfaErr) {
          console.error("Get MFA resolver error:", mfaErr);
        }
      }
      console.error("Email link sign-in error:", err);
      setLinkConfirmError(formatFirebasePasswordlessError(err));
      setShowAuthModal(true);
      setAuthMode("confirm_email_for_link");
    } finally {
      setIsCompletingEmailLink(false);
    }
  };

  // Detect incoming Firebase Email Link on page load (skip sensitive action verification links)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.has("sensitiveVerify")) return;

      if (isSignInWithEmailLink(auth, window.location.href)) {
        setShowAuthModal(true);
        const savedEmail = window.localStorage.getItem(EMAIL_FOR_SIGN_IN_KEY);
        if (savedEmail) {
          setEmail(savedEmail);
          completeEmailLinkSignIn(savedEmail);
        } else {
          setAuthMode("confirm_email_for_link");
        }
      }
    } catch (err) {
      console.warn("isSignInWithEmailLink check warning:", err);
    }
  }, []);

  // Handle Passwordless Login submission
  const handleLoginSubmit = async (
    e?: React.FormEvent,
    verifiedChallengeToken?: string
  ) => {
    e?.preventDefault();
    setLoginError("");
    setResendStatus("");

    const inputEmail = email.trim().toLowerCase();
    if (!inputEmail) {
      setLoginError("請輸入您的電子郵件地址！");
      return;
    }

    if (!agreePrivacy || !agreeDisclaimer || !agreeGuidelines) {
      setLoginError(
        "請先閱讀並勾選同意【隱私權政策】、【服務條款暨免責聲明】與【社群守則】才可繼續！"
      );
      return;
    }

    setIsLoggingIn(true);

    try {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inputEmail)) {
        setLoginError("請輸入有效的電子郵件地址！");
        return;
      }

      const defense = await checkFraudDefense({
        action: "login",
        challengeToken: verifiedChallengeToken,
        honeypot: botHoneypot,
        clientId: inputEmail,
      });

      if (defense.blocked) {
        setLoginError(defense.reason || "偵測到異常操作，請求已遭攔截。");
        return;
      }

      if (defense.requireChallenge) {
        pendingFraudRetryRef.current = (token: string) => {
          void handleLoginSubmit(undefined, token);
        };
        setFraudModalState({
          isOpen: true,
          action: "login",
          reason:
            defense.reason ||
            "系統偵測到高頻登入嘗試或異常風險，請先完成真人驗證。",
        });
        return;
      }

      await sendSignInLinkToEmail(
        auth,
        inputEmail,
        getEmailLinkActionCodeSettings()
      );
      window.localStorage.setItem(EMAIL_FOR_SIGN_IN_KEY, inputEmail);
      setEmail(inputEmail);
      setAuthMode("email_link_sent");
    } catch (err: any) {
      console.error("Passwordless login link error:", err);
      setLoginError(formatFirebasePasswordlessError(err));
    } finally {
      setIsLoggingIn(false);
    }
  };

  // Resend Passwordless Sign-In Link
  const handleResendSignInLink = async () => {
    setResendStatus("");
    setLinkConfirmError("");
    const targetEmail = email.trim().toLowerCase();

    if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      setLinkConfirmError("請先返回輸入有效的電子郵件地址。");
      return;
    }

    try {
      await sendSignInLinkToEmail(
        auth,
        targetEmail,
        getEmailLinkActionCodeSettings()
      );
      window.localStorage.setItem(EMAIL_FOR_SIGN_IN_KEY, targetEmail);
      setResendStatus(
        "無密碼登入連結已重新寄出，請至信箱點擊連結即可自動登入。"
      );
    } catch (err: any) {
      console.error("Resend passwordless link error:", err);
      setLinkConfirmError(formatFirebasePasswordlessError(err));
    }
  };

  // Register Step 1: Send Passwordless Email Link
  const handleRegisterStep1 = async (
    e?: React.FormEvent,
    verifiedChallengeToken?: string
  ) => {
    e?.preventDefault();
    setRegisterError("");
    setLinkConfirmError("");

    const inputEmail = email.trim().toLowerCase();
    if (!inputEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inputEmail)) {
      triggerRegisterError("請輸入有效的電子郵件信箱！");
      return;
    }

    if (!displayName.trim() || !username.trim()) {
      triggerRegisterError("請填寫顯示暱稱與帳號名稱！");
      return;
    }

    if (!agreePrivacy || !agreeDisclaimer || !agreeGuidelines) {
      triggerRegisterError(
        "請先閱讀並勾選同意【隱私權政策】、【服務條款暨免責聲明】與【社群守則】才可送出驗證！"
      );
      return;
    }

    setIsRegistering(true);

    try {
      const defense = await checkFraudDefense({
        action: "register",
        challengeToken: verifiedChallengeToken,
        honeypot: botHoneypot,
        clientId: inputEmail,
      });

      if (defense.blocked) {
        triggerRegisterError(defense.reason || "偵測到異常自動化註冊行為，已攔截。");
        return;
      }

      if (defense.requireChallenge) {
        pendingFraudRetryRef.current = (token: string) => {
          void handleRegisterStep1(undefined, token);
        };
        setFraudModalState({
          isOpen: true,
          action: "register",
          reason:
            defense.reason ||
            "系統偵測到高頻註冊行為，請先完成真人驗證以確認不是機器人。",
        });
        return;
      }

      window.localStorage.setItem(
        PENDING_PROFILE_KEY,
        JSON.stringify({
          email: inputEmail,
          displayName: displayName.trim(),
          username: username.trim().replace(/^@+/, ""),
        })
      );

      await sendSignInLinkToEmail(
        auth,
        inputEmail,
        getEmailLinkActionCodeSettings()
      );
      window.localStorage.setItem(EMAIL_FOR_SIGN_IN_KEY, inputEmail);
      setEmail(inputEmail);
      setAuthMode("email_link_sent");
    } catch (err: any) {
      console.error("Register passwordless link error:", err);
      triggerRegisterError(formatFirebasePasswordlessError(err));
    } finally {
      setIsRegistering(false);
    }
  };

  const [isGoogleLoggingIn, setIsGoogleLoggingIn] = useState(false);

  const processGoogleUserResult = async (
    googleUser: any,
    skipSecondaryVerify = false
  ) => {
    const gEmail = (googleUser.email || "").toLowerCase().trim();

    if (!gEmail) {
      throw new Error("無法從您的 Google 帳號獲取 Email 資訊！");
    }

    const ownGoogleCloud = auth.currentUser
      ? await fetchUserFromFirestore(`google_${googleUser.uid}`).catch(() => null)
      : null;
    const ownDirectCloud = !ownGoogleCloud && auth.currentUser
      ? await fetchUserFromFirestore(googleUser.uid).catch(() => null)
      : null;
    const localUsers = getRegisteredUsers();

    const existingUser =
      ownGoogleCloud ||
      ownDirectCloud ||
      localUsers.find(
        (u) =>
          u.id === `google_${googleUser.uid}` ||
          u.id === googleUser.uid ||
          (u.email && u.email.toLowerCase().trim() === gEmail)
      );

    if (existingUser) {
      const updatedUser: User = {
        ...existingUser,
        avatar:
          existingUser.avatar || googleUser.photoURL || DEFAULT_AVATAR_SVG,
        email: gEmail,
      };

      await saveUserToFirestore(updatedUser);
      const updatedLocalList = localUsers.some((u) => u.id === updatedUser.id)
        ? localUsers.map((u) => (u.id === updatedUser.id ? updatedUser : u))
        : [...localUsers, updatedUser];
      localStorage.setItem(
        "ualbber_registered_users",
        JSON.stringify(updatedLocalList)
      );

      showToast(
        `Google 驗證成功！檢測到網站內已有相同郵箱 (${gEmail}) 的帳戶 (${
          updatedUser.name || updatedUser.username
        })，已為您自動關聯並登入！`,
        "success"
      );
      onLogin(
        updatedUser,
        skipSecondaryVerify ? { skipVerification: true } : undefined
      );
    } else {
      const newUserId = `google_${googleUser.uid}`;
      const newUsername = `g_${googleUser.uid.slice(0, 8)}`;
      const newDisplayName =
        googleUser.displayName || gEmail.split("@")[0] || "Google 用戶";
      const newAvatar = googleUser.photoURL || "";

      setEmail(gEmail);
      setDisplayName(newDisplayName);
      setUsername(newUsername);
      setAvatarUrl(newAvatar);
      setPendingSetupUid(newUserId);
      setPendingSetupIsGoogle(true);
      fetchAllUsersFromFirestore()
        .then((users) => {
          if (Array.isArray(users)) setSuggestedUsers(users);
        })
        .catch(() => {});
      setShowAuthModal(false);
      setAuthMode("profile_setup");
    }
  };

  const handleGoogleLogin = async (verifiedChallengeToken?: string) => {
    if (!agreePrivacy || !agreeDisclaimer || !agreeGuidelines) {
      const msg =
        "請先閱讀並勾選同意【隱私權政策】、【服務條款暨免責聲明】與【社群守則】才可繼續！";
      setLoginError(msg);
      setRegisterError(msg);
      return;
    }
    setIsGoogleLoggingIn(true);
    setLoginError("");
    setRegisterError("");
    try {
      const defense = await checkFraudDefense({
        action: "google_login",
        challengeToken: verifiedChallengeToken,
        honeypot: botHoneypot,
        clientId: "google_oauth",
      });

      if (defense.blocked) {
        const msg = defense.reason || "偵測到異常操作，請求已遭攔截。";
        setLoginError(msg);
        setRegisterError(msg);
        setIsGoogleLoggingIn(false);
        return;
      }

      if (defense.requireChallenge) {
        pendingFraudRetryRef.current = (token: string) => {
          void handleGoogleLogin(token);
        };
        setIsGoogleLoggingIn(false);
        setFraudModalState({
          isOpen: true,
          action: "google_login",
          reason:
            defense.reason ||
            "系統偵測到短時間多次驗證嘗試，請先完成真人驗證以繼續 Google 登入。",
        });
        return;
      }

      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      try {
        try {
          await setPersistence(auth, browserLocalPersistence);
        } catch {
          try {
            await setPersistence(auth, browserSessionPersistence);
          } catch {
            await setPersistence(auth, inMemoryPersistence);
          }
        }
        const result = await signInWithPopup(auth, provider);
        await processGoogleUserResult(result.user);
      } catch (popupErr: any) {
        if (
          popupErr?.code === "auth/multi-factor-auth-required" ||
          popupErr?.code === "auth/multi-factor-required"
        ) {
          const resolver = getMultiFactorResolver(auth, popupErr);
          setMfaChallenge({ resolver, mode: "google" });
          setIsGoogleLoggingIn(false);
          return;
        }
        const rawErrMsg = String(popupErr?.message || "");
        const isStorageClosingErr =
          /database is closing|hidden|indexeddb|idbdatabase/i.test(rawErrMsg);

        if (isStorageClosingErr) {
          try {
            await setPersistence(auth, inMemoryPersistence);
            const retryResult = await signInWithPopup(auth, provider);
            await processGoogleUserResult(retryResult.user);
            return;
          } catch (retryErr: any) {
            if (
              retryErr?.code === "auth/multi-factor-auth-required" ||
              retryErr?.code === "auth/multi-factor-required"
            ) {
              const resolver = getMultiFactorResolver(auth, retryErr);
              setMfaChallenge({ resolver, mode: "google" });
              setIsGoogleLoggingIn(false);
              return;
            }
            throw retryErr;
          }
        }

        const isDomainErr =
          popupErr?.code === "auth/unauthorized-domain" ||
          (popupErr?.message &&
            popupErr.message.includes("requested action is invalid"));

        if (isDomainErr) {
          if (firebaseConfig?.oAuthClientId) {
            try {
              if (!(window as any).google?.accounts) {
                await new Promise<void>((resolve, reject) => {
                  const script = document.createElement("script");
                  script.src = "https://accounts.google.com/gsi/client";
                  script.async = true;
                  script.onload = () => resolve();
                  script.onerror = () =>
                    reject(new Error("無法載入 Google 登入元件"));
                  document.head.appendChild(script);
                });
              }

              const client = (
                window as any
              ).google.accounts.oauth2.initTokenClient({
                client_id: firebaseConfig.oAuthClientId,
                scope: "email profile openid",
                callback: async (tokenResponse: any) => {
                  if (!tokenResponse || tokenResponse.error || !tokenResponse.access_token) {
                    const msg =
                      tokenResponse?.error === "access_denied" ||
                      tokenResponse?.error === "popup_closed_by_user"
                        ? "Google 登入已取消。"
                        : "Google 登入未完成，請再試一次或改用信箱無密碼登入。";
                    setLoginError(msg);
                    setRegisterError(msg);
                    setIsGoogleLoggingIn(false);
                    return;
                  }
                  try {
                    const userInfoRes = await fetch(
                      "https://www.googleapis.com/oauth2/v3/userinfo",
                      {
                        headers: {
                          Authorization: `Bearer ${tokenResponse.access_token}`,
                        },
                      }
                    );
                    if (!userInfoRes.ok) {
                      throw new Error(`無法取得 Google 用戶資訊 (${userInfoRes.status})`);
                    }
                    const googleInfo = await userInfoRes.json();
                    if (googleInfo && googleInfo.email) {
                      await processGoogleUserResult({
                        uid: googleInfo.sub || `g_${Date.now()}`,
                        email: googleInfo.email,
                        displayName:
                          googleInfo.name ||
                          googleInfo.given_name ||
                          "Google 用戶",
                        photoURL: googleInfo.picture,
                      });
                    } else {
                      throw new Error("無法取得 Google 用戶信箱資訊");
                    }
                  } catch (userInfoErr: any) {
                    const msg =
                      userInfoErr?.message ||
                      "無法讀取 Google 帳號資訊，請再試一次或改用信箱無密碼登入。";
                    setLoginError(msg);
                    setRegisterError(msg);
                  } finally {
                    setIsGoogleLoggingIn(false);
                  }
                },
                error_callback: (err: any) => {
                  const msg =
                    err?.type === "popup_closed"
                      ? "Google 登入視窗已關閉，請重試。"
                      : err?.type === "popup_failed_to_open"
                      ? "Google 登入彈窗被瀏覽器攔截，請允許快顯視窗再試。"
                      : "Google 登入失敗，請稍後再試或改用信箱無密碼登入。";
                  setLoginError(msg);
                  setRegisterError(msg);
                  setIsGoogleLoggingIn(false);
                },
              });
              client.requestAccessToken({ prompt: "select_account" });
              return;
            } catch (gsiErr) {
              console.warn("GSI fallback failed:", gsiErr);
            }
          }

          const domainMsg =
            "目前網域尚未完成 Google 登入授權設定，請改用信箱無密碼登入。";
          setLoginError(domainMsg);
          setRegisterError(domainMsg);
          setIsGoogleLoggingIn(false);
          return;
        }
        throw popupErr;
      }
    } catch (err: any) {
      console.error("Google Login Error:", err);
      let errMsg = err?.message || "Google 登入失敗，請稍後再試。";
      if (err?.code === "auth/popup-closed-by-user") {
        errMsg = "Google 登入視窗已關閉，請重試。";
      } else if (err?.code === "auth/popup-blocked") {
        errMsg = "Google 登入彈窗被瀏覽器攔截，請允許快顯視窗再試。";
      } else if (/database is closing|hidden|indexeddb|idbdatabase/i.test(errMsg)) {
        errMsg =
          "瀏覽器暫時限制了背景儲存空間（請改用一般 Safari / Chrome 分頁開啟，或關閉無痕／阻擋跨網站追蹤後重試）。";
      } else if (
        err?.code === "auth/unauthorized-domain" ||
        (err?.message && err.message.includes("requested action is invalid"))
      ) {
        errMsg = "正在進行 Google 驗證，請在出現的授權彈窗中確認！";
      } else if (err?.code === "auth/operation-not-allowed") {
        errMsg = "目前尚未開放 Google 帳號登入功能，請改用信箱無密碼登入。";
      }
      setLoginError(errMsg);
      setRegisterError(errMsg);
      setIsGoogleLoggingIn(false);
    }
  };

  const handleResolveTotpChallenge = async (code: string) => {
    if (!mfaChallenge) return;
    const cleanCode = code.trim();
    if (cleanCode.length !== 6) {
      throw new Error("請輸入 6 位數驗證碼");
    }
    const totpHint =
      mfaChallenge.resolver.hints.find(
        (h) => h.factorId === TotpMultiFactorGenerator.FACTOR_ID
      ) || mfaChallenge.resolver.hints[0];

    if (!totpHint) {
      throw new Error("找不到可用的兩步驟驗證器設定。");
    }

    const assertion = TotpMultiFactorGenerator.assertionForSignIn(
      totpHint.uid,
      cleanCode
    );
    const userCred = await mfaChallenge.resolver.resolveSignIn(assertion);
    const challengeCopy = mfaChallenge;
    setMfaChallenge(null);

    if (challengeCopy.mode === "google") {
      await processGoogleUserResult(userCred.user, true);
    } else {
      await finalizeEmailLinkLogin(
        userCred.user,
        challengeCopy.pendingEmail || userCred.user.email || email,
        true
      );
    }
  };

  const handleWizardComplete = async (payload: AccountSetupCompletionPayload) => {
    const cleanEmail = email.trim().toLowerCase();
    const currentUid =
      pendingSetupUid ||
      (auth.currentUser
        ? pendingSetupIsGoogle
          ? `google_${auth.currentUser.uid}`
          : auth.currentUser.uid
        : `u_${Date.now()}`);

    if (auth.currentUser && payload.avatar) {
      try {
        await updateProfile(auth.currentUser, {
          photoURL: payload.avatar,
          displayName: payload.name,
        });
      } catch (err) {
        console.warn("Update firebase profile warning:", err);
      }
    }

    const newUserObj: User = {
      id: currentUid,
      username: payload.username,
      email: cleanEmail,
      name: payload.name,
      avatar: payload.avatar || DEFAULT_AVATAR_SVG,
      birthDate: payload.birthDate,
      bio: payload.bio.trim() || "分享生活的點滴",
      registeredAt: new Date().toISOString(),
      hasCompletedBirthDatePrompt: true,
      hasCompletedAccountSetup: true,
      isGuest: false,
      timeLimit: payload.timeLimit,
      trustedDevices: payload.trustedDevices,
      knownDeviceIds: payload.knownDeviceIds,
      device2faEnabled: payload.device2faEnabled,
      email2faEnabled: payload.email2faEnabled,
      sentFriendRequests: payload.selectedFriendIds,
    };

    try {
      const existingUsers = getRegisteredUsers();
      existingUsers.push(newUserObj);
      localStorage.setItem(
        "ualbber_registered_users",
        JSON.stringify(existingUsers)
      );
      await saveUserToFirestore(newUserObj);
    } catch (err) {
      console.error("Firestore user save error:", err);
    }

    setAuthMode("login");
    onLogin(newUserObj, {
      skipVerification: true,
      initialFriendRequestIds: payload.selectedFriendIds,
    });
  };

  const scrollToStory = () => {
    scrollToSection("story-stage");
  };

  return (
    <div className="min-h-screen bg-[#070709] text-slate-100 flex flex-col justify-between font-sans selection:bg-emerald-500/30 selection:text-emerald-100">
      {/* Sticky Top Bar (Strict 3-zone contract: Wordmark | 4 Nav Links | 1 Primary CTA) */}
      <header
        className={`fixed top-0 inset-x-0 z-30 transition-colors duration-300 backdrop-blur-xl border-b ${
          isLightHeader
            ? "bg-[#FAF9F6]/90 border-slate-900/10 text-slate-900"
            : "bg-[#070709]/75 border-white/10 text-white"
        }`}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Clean single-element Brand wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              scrollToTop();
            }}
            className="whitespace-nowrap shrink-0 flex items-center"
            aria-label="ualbber 首頁"
          >
            <HappiLogo size="md" light={!isLightHeader} />
          </a>

          {/* Zone 2: 4 clean single-line navigation links */}
          <nav
            aria-label="主頁導覽"
            className={`hidden md:flex items-center gap-7 text-sm font-medium ${
              isLightHeader ? "text-slate-600" : "text-slate-300"
            }`}
          >
            <a
              href="#story-stage"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection("story-stage");
              }}
              className={`whitespace-nowrap shrink-0 hover:underline underline-offset-4 transition-colors ${
                isLightHeader ? "hover:text-slate-950" : "hover:text-white"
              }`}
            >
              貼文旅程
            </a>
            <a
              href="#styled-chat"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection("styled-chat");
              }}
              className={`whitespace-nowrap shrink-0 hover:underline underline-offset-4 transition-colors ${
                isLightHeader ? "hover:text-slate-950" : "hover:text-white"
              }`}
            >
              有風格的聊天
            </a>
            <a
              href="#architecture"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection("architecture");
              }}
              className={`whitespace-nowrap shrink-0 hover:underline underline-offset-4 transition-colors ${
                isLightHeader ? "hover:text-slate-950" : "hover:text-white"
              }`}
            >
              守護設計
            </a>
            <button
              type="button"
              onClick={() => openTermsWithTab("guidelines")}
              className={`whitespace-nowrap shrink-0 hover:underline underline-offset-4 transition-colors cursor-pointer ${
                isLightHeader ? "hover:text-slate-950" : "hover:text-white"
              }`}
            >
              社群守則
            </button>
          </nav>

          {/* Zone 3: 1 Primary CTA */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => openAuth("login")}
              className={`inline-flex items-center gap-1.5 px-5 py-2 text-xs sm:text-sm font-semibold rounded-full transition-all cursor-pointer whitespace-nowrap shrink-0 active:scale-95 ${
                isLightHeader
                  ? "bg-slate-950 text-white hover:bg-emerald-800"
                  : "bg-white text-slate-950 hover:bg-emerald-300"
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>立即登入</span>
            </button>
          </div>
        </div>
      </header>

      {/* SECTION 1: DARK HERO WITH GOOGLE-INSPIRED AURORA GLOW */}
      <section
        id="top"
        className="relative min-h-screen pt-20 pb-12 flex flex-col justify-between items-center bg-[#070709] text-white overflow-hidden"
      >
        {/* Multi-layer Google-style Ambient Aurora Mesh Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          {/* Central top soft emerald/mint halo */}
          <div
            className="animate-aurora-1 absolute -top-28 left-1/2 -translate-x-1/2 w-[780px] h-[440px] rounded-full blur-[110px] opacity-45"
            style={{
              background:
                "radial-gradient(circle, rgba(16,185,129,0.65) 0%, rgba(20,184,166,0.3) 45%, rgba(7,7,9,0) 75%)",
            }}
          />
          {/* Left-upper Google sapphire-cyan mist */}
          <div
            className="animate-aurora-2 absolute top-1/4 -left-32 w-[560px] h-[420px] rounded-full blur-[120px] opacity-35"
            style={{
              background:
                "radial-gradient(circle, rgba(56,189,248,0.55) 0%, rgba(59,130,246,0.22) 50%, rgba(7,7,9,0) 75%)",
            }}
          />
          {/* Right-center indigo-emerald prism */}
          <div
            className="animate-aurora-3 absolute top-1/3 -right-32 w-[540px] h-[420px] rounded-full blur-[120px] opacity-30"
            style={{
              background:
                "radial-gradient(circle, rgba(129,140,248,0.5) 0%, rgba(52,211,153,0.24) 50%, rgba(7,7,9,0) 75%)",
            }}
          />
          {/* Faint architectural radial hairline ring */}
          <div
            className="absolute inset-0 opacity-30"
            style={{
              backgroundImage:
                "radial-gradient(circle at 50% 42%, rgba(255,255,255,0.08) 1px, transparent 1px)",
              backgroundSize: "36px 36px",
              maskImage:
                "radial-gradient(ellipse 65% 55% at 50% 45%, black 20%, transparent 100%)",
              WebkitMaskImage:
                "radial-gradient(ellipse 65% 55% at 50% 45%, black 20%, transparent 100%)",
            }}
          />
        </div>

        <div className="h-4" aria-hidden="true" />

        {/* Focal Centerpiece */}
        <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-8 text-center flex flex-col items-center animate-fadeIn">
          <div className="mb-6">
            <HappiLogo size="2xl" light={true} />
          </div>

          <h1
            className="text-3xl sm:text-5xl md:text-[58px] font-bold tracking-tight text-white leading-[1.12]"
            style={{ textWrap: "balance" }}
          >
            新世代的社群媒體
          </h1>

          <p className="mt-5 text-sm sm:text-lg text-slate-300 tracking-wide max-w-xl leading-relaxed font-normal">
            沒有成癮演算法與喧囂攻擊，以 AI 淨化視野與健康時限守護每一次真誠交流。
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => openAuth("login")}
              className="group inline-flex items-center gap-2 px-8 py-3.5 rounded-full bg-white text-slate-950 hover:bg-emerald-300 font-semibold text-sm shadow-[0_0_50px_rgba(16,185,129,0.28)] transition-all duration-200 cursor-pointer active:scale-95 whitespace-nowrap"
            >
              <span>立即開始</span>
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>
        </div>

        {/* Bottom Anchor: "深入了解" */}
        <button
          type="button"
          onClick={scrollToStory}
          className="relative z-10 group flex flex-col items-center gap-2 text-xs sm:text-sm font-medium tracking-wider text-slate-300 hover:text-white transition-colors cursor-pointer py-2 px-4"
        >
          <span>深入了解</span>
          <span className="animate-landing-chevron inline-flex">
            <ChevronDown className="w-4 h-4 text-emerald-400" />
          </span>
        </button>
      </section>

      {/* SECTION 2: CINEMATIC 3D SCROLL STORY ANIMATION (DARK STAGE) */}
      <LandingStoryAnimation onStartLogin={() => openAuth("login")} />

      {/* SECTION 3: STYLED CHAT ANIMATION SHOWCASE (DARK STAGE) */}
      <LandingChatShowcase />

      {/* SECTION 4: ARCHITECTURAL ASYMMETRIC BENTO GRID */}
      <section
        id="architecture"
        className="scroll-mt-16 pt-20 sm:pt-28 bg-[#FAF9F6] text-slate-900 pb-20 sm:pb-28"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-slate-900/10">
            <div>
              <p className="text-xs font-semibold tracking-wide text-emerald-700">
                03. 秩序與安全設計
              </p>
              <h2
                className="mt-2 text-2xl sm:text-4xl font-bold tracking-tight text-slate-950"
                style={{ textWrap: "balance" }}
              >
                把空間留給對話，而非焦慮。
              </h2>
            </div>
            <p className="text-sm text-slate-600 max-w-sm">
              從帳號驗證、適齡把關到私密通訊，每一處細節都為安靜且長久的交流而設計。
            </p>
          </div>

          {/* Asymmetric Bento Row 1 */}
          <div className="grid grid-cols-1 lg:grid-cols-12 rounded-2xl border border-slate-900/10 overflow-hidden bg-white">
            <div className="lg:col-span-7 p-8 sm:p-10 border-b lg:border-b-0 lg:border-r border-slate-900/10 flex flex-col justify-between gap-8">
              <div className="space-y-3">
                <span className="text-xs font-semibold text-slate-500">
                  01. 更適合你的內容
                </span>
                <h3 className="text-xl sm:text-2xl font-bold text-slate-950 tracking-tight">
                  生成式 AI 雙向內容淨化與適齡分級
                </h3>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
                  每則公開貼文與留言皆經過安全把關，自動過濾人身攻擊並依年齡層隔離不適齡內容；同時保留完整人工覆核申訴機制，不誤傷合理表達。
                </p>
              </div>

              <div className="grid grid-cols-3 gap-4 pt-6 border-t border-slate-900/10 text-xs">
                <div>
                  <div className="font-mono tabular-nums text-lg font-bold text-slate-950">
                    全時
                  </div>
                  <div className="text-slate-500 mt-0.5">貼文與留言即時把關</div>
                </div>
                <div>
                  <div className="font-mono tabular-nums text-lg font-bold text-slate-950">
                    分齡
                  </div>
                  <div className="text-slate-500 mt-0.5">依生日自動分級視野</div>
                </div>
                <div>
                  <div className="font-mono tabular-nums text-lg font-bold text-slate-950">
                    透明
                  </div>
                  <div className="text-slate-500 mt-0.5">專屬人工申訴覆核</div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 p-8 sm:p-10 bg-[#F3F2EE] flex flex-col justify-between gap-8">
              <div className="space-y-3">
                <span className="text-xs font-semibold text-slate-500">
                  02. 更短的使用，更多的自由
                </span>
                <h3 className="text-xl sm:text-2xl font-bold text-slate-950 tracking-tight">
                  彈性使用時限管理
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  可自由設定每 1 小時、3 小時或 1 天重置的使用上限，到點提醒你把時間還給書本、散步與真實世界的人。
                </p>
              </div>
              <div className="flex items-center justify-between pt-5 border-t border-slate-900/10 text-xs text-slate-600">
                <span className="flex items-center gap-1.5 font-medium text-slate-800">
                  <Clock className="w-4 h-4 text-emerald-700" />
                  <span>1 小時 · 3 小時 · 1 天週期</span>
                </span>
                <span className="font-mono tabular-nums text-emerald-700 font-semibold">
                  自主設定
                </span>
              </div>
            </div>
          </div>

          {/* Asymmetric Bento Row 2 */}
          <div className="grid grid-cols-1 lg:grid-cols-12 rounded-2xl border border-slate-900/10 overflow-hidden bg-white">
            <div className="lg:col-span-5 p-8 sm:p-10 bg-[#F3F2EE] border-b lg:border-b-0 lg:border-r border-slate-900/10 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <span className="text-xs font-semibold text-slate-500">
                  03. 端對端資料保護
                </span>
                <h3 className="text-xl sm:text-2xl font-bold text-slate-950 tracking-tight">
                  更安全的私人聊天互動
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  可開啟端對端對話鎖定，並由系統本地規則協助警示個資外洩風險。我們承諾絕不將私人對話交給生成式 AI 訓練或偵測。
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs font-medium text-slate-800 pt-4 border-t border-slate-900/10">
                <Lock className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>無 AI 窺探承諾 · 本地即時防護</span>
              </div>
            </div>

            <div className="lg:col-span-7 p-8 sm:p-10 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <span className="text-xs font-semibold text-slate-500">
                  04. 創作者粉專與夥伴互動
                </span>
                <h3 className="text-xl sm:text-2xl font-bold text-slate-950 tracking-tight">
                  在對的圈子裡與同好及 @ualbber.ai 共鳴
                </h3>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
                  申請專屬於你的創作者粉絲專頁，設定忠實粉絲每日簽到互動；在公開討論中隨時標記 @ualbber.ai 激盪靈感。
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-900/10">
                <div className="flex items-center gap-6 text-xs text-slate-600">
                  <span className="flex items-center gap-1.5 font-medium text-slate-800">
                    <Users className="w-4 h-4 text-emerald-700" />
                    <span>粉專社團與簽到</span>
                  </span>
                  <span className="flex items-center gap-1.5 font-medium text-slate-800">
                    <Eye className="w-4 h-4 text-emerald-700" />
                    <span>無密碼安全驗證登入</span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => openAuth("login")}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-950 hover:text-emerald-700 cursor-pointer"
                >
                  <span>立即體驗</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Closing Conversion Statement */}
          <div className="mt-10 rounded-3xl bg-[#070709] text-white p-8 sm:p-14 relative overflow-hidden border border-slate-900">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-24 -top-24 w-96 h-96 rounded-full blur-[100px] opacity-40"
              style={{
                background:
                  "radial-gradient(circle, rgba(16,185,129,0.7) 0%, rgba(56,189,248,0.2) 55%, rgba(7,7,9,0) 75%)",
              }}
            />
            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-8">
              <div className="space-y-3 max-w-xl">
                <h3
                  className="text-2xl sm:text-4xl font-bold tracking-tight text-white leading-tight"
                  style={{ textWrap: "balance" }}
                >
                  準備好重拾前往社群軟體的初衷了嗎？
                </h3>
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                  使用電子郵件無密碼連結或 Google 帳號，十秒內進入清新健康的 ualbber 社群空間。
                </p>
              </div>
              <div className="shrink-0">
                <button
                  type="button"
                  onClick={() => openAuth("login")}
                  className="inline-flex items-center gap-2 px-8 py-4 rounded-full bg-white text-slate-950 hover:bg-emerald-300 font-semibold text-sm transition-all cursor-pointer active:scale-95 whitespace-nowrap"
                >
                  <span>立即登入 / 加入</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer with Platform Policies */}
      <div className="bg-[#FAF9F6] text-slate-800 px-4 border-t border-slate-900/10">
        <div className="max-w-6xl mx-auto">
          <LegalFooter onOpenTerms={(tab) => openTermsWithTab(tab)} />
        </div>
      </div>

      {/* FULL-SCREEN ARCHITECTURAL AUTH VIEW (Preserves 100% of Firebase Passwordless + Google Auth + Terms) */}
      {showAuthModal && (
        <div className="fixed inset-0 z-50 bg-[#FAF9F6] text-slate-900 overflow-y-auto w-full h-full animate-fadeIn">
          <div className="min-h-full w-full grid grid-cols-1 lg:grid-cols-12">
            {/* Left Editorial Brand Column (Visible on lg+) */}
            <div className="hidden lg:flex lg:col-span-5 bg-[#070709] text-white p-12 flex-col justify-between relative overflow-hidden">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-20 -left-20 w-[440px] h-[440px] rounded-full blur-[110px] opacity-40"
                style={{
                  background:
                    "radial-gradient(circle, rgba(16,185,129,0.65) 0%, rgba(56,189,248,0.25) 50%, rgba(7,7,9,0) 75%)",
                }}
              />
              <div className="relative z-10">
                <HappiLogo size="lg" light={true} />
              </div>

              <div className="relative z-10 space-y-5 max-w-md">
                <h2
                  className="text-3xl xl:text-4xl font-bold tracking-tight leading-tight text-white"
                  style={{ textWrap: "balance" }}
                >
                  在 ualbber 分享你的生活
                </h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  採用無密碼電子郵件驗證與 Google 快速登入，不記憶繁瑣密碼，讓每一次交流都能安靜開始。
                </p>
                <div className="pt-4 border-t border-white/10 space-y-2 text-xs text-slate-400">
                  <p>01. AI 適齡與內容淨化把關</p>
                  <p>02. 自訂 1 小時 / 3 小時 / 1 天健康使用時限</p>
                  <p>03. 端對端安全對話，不使用 AI 窺探私訊</p>
                </div>
              </div>

              <div className="relative z-10 text-xs text-slate-500">
                © {new Date().getFullYear()} ualbber · 新世代的社群媒體
              </div>
            </div>

            {/* Right Clean Form Canvas */}
            <div className="lg:col-span-7 flex flex-col justify-center p-6 sm:p-12 relative">
              <div className="w-full max-w-lg mx-auto space-y-6 my-auto py-4">
                <div className="flex items-center justify-between">
                  <div className="lg:hidden">
                    <HappiLogo size="md" />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      triggerBlindsTransition(() => setShowAuthModal(false))
                    }
                    className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-950 rounded-lg border border-slate-900/10 hover:bg-white transition-colors cursor-pointer"
                    title="返回主頁"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>返回主頁</span>
                  </button>
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-2xl font-bold tracking-tight text-slate-950">
                    {authMode === "login" && "登入 ualbber"}
                    {authMode === "register" && "建立您的 ualbber 帳號"}
                    {authMode === "email_link_sent" && "登入連結已寄出"}
                    {authMode === "confirm_email_for_link" &&
                      "確認電子郵件以完成登入"}
                    {authMode === "profile_setup" && "設定頭像與生日"}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500">
                    {authMode === "login" &&
                      "輸入電子郵件接收一次性登入連結，或直接透過 Google 帳號登入。"}
                    {authMode === "register" &&
                      "填寫基本資料並閱讀同意平台政策，系統將寄送驗證登入連結至您的信箱。"}
                  </p>
                </div>

                {/* EMAIL LINK SENT VIEW */}
                {authMode === "email_link_sent" && (
                  <div className="space-y-4 animate-fadeIn bg-white p-6 rounded-2xl border border-slate-900/10">
                    <div className="w-12 h-12 bg-emerald-50 text-emerald-700 rounded-xl flex items-center justify-center border border-emerald-200">
                      <Mail className="w-6 h-6" />
                    </div>

                    <div className="space-y-1">
                      <h4 className="text-base font-bold text-slate-950">
                        請至信箱點擊登入連結
                      </h4>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        登入驗證連結已發送至：{" "}
                        <strong className="text-emerald-800 font-mono">
                          {email}
                        </strong>
                      </p>
                    </div>

                    <div className="p-4 bg-[#FAF9F6] border border-slate-900/10 rounded-xl space-y-2 text-xs text-slate-700">
                      <div>1. 請打開您的電子郵件信箱（收件匣或垃圾郵件匣）。</div>
                      <div>
                        2. 點擊郵件中的 <strong>登入連結</strong>
                        ，系統將自動完成驗證並為您登入。
                      </div>
                    </div>

                    {linkConfirmError && (
                      <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs font-semibold leading-relaxed flex items-start gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <span>{linkConfirmError}</span>
                      </div>
                    )}

                    {resendStatus && (
                      <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 p-3 rounded-xl border border-emerald-200">
                        {resendStatus}
                      </p>
                    )}

                    <div className="space-y-2 pt-1">
                      <button
                        type="button"
                        onClick={handleResendSignInLink}
                        className="w-full py-3 bg-slate-950 hover:bg-emerald-800 text-white font-semibold text-xs rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>重新發送登入連結</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setResendStatus("");
                          setLinkConfirmError("");
                          setAuthMode("login");
                        }}
                        className="w-full py-2 text-slate-500 hover:text-slate-900 font-semibold text-xs transition-colors cursor-pointer"
                      >
                        更換電子郵件 / 返回登入
                      </button>
                    </div>
                  </div>
                )}

                {/* CONFIRM EMAIL WHEN OPENING LINK ON ANOTHER DEVICE */}
                {authMode === "confirm_email_for_link" && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      completeEmailLinkSignIn(confirmLinkEmail);
                    }}
                    className="space-y-4 animate-fadeIn bg-white p-6 rounded-2xl border border-slate-900/10"
                  >
                    <p className="text-xs text-slate-600 leading-relaxed">
                      偵測到您透過無密碼登入連結進入，為確保帳號安全，請輸入接收此連結的電子郵件以完成驗證登入。
                    </p>

                    {linkConfirmError && (
                      <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-600 text-xs font-semibold leading-relaxed flex items-start gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                        <span>{linkConfirmError}</span>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        電子郵件
                      </label>
                      <input
                        type="email"
                        required
                        placeholder="name@example.com"
                        value={confirmLinkEmail}
                        onChange={(e) => setConfirmLinkEmail(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-slate-900/15 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-700 text-slate-900"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={isCompletingEmailLink}
                      className="w-full py-3 bg-slate-950 hover:bg-emerald-800 disabled:bg-slate-400 text-white font-semibold text-xs rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2"
                    >
                      {isCompletingEmailLink
                        ? "驗證並登入中..."
                        : "完成無密碼驗證並登入"}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        window.history.replaceState(
                          {},
                          document.title,
                          window.location.pathname
                        );
                        setLinkConfirmError("");
                        setAuthMode("login");
                      }}
                      className="w-full py-2 text-slate-500 hover:text-slate-900 font-semibold text-xs transition-colors cursor-pointer"
                    >
                      返回登入
                    </button>
                  </form>
                )}

                {/* PASSWORDLESS LOGIN MODE */}
                {authMode === "login" && (
                  <form
                    onSubmit={(e) => handleLoginSubmit(e)}
                    className="space-y-4 bg-white p-6 rounded-2xl border border-slate-900/10"
                  >
                    {/* Hidden Honeypot Trap */}
                    <input
                      type="text"
                      name="company_website"
                      value={botHoneypot}
                      onChange={(e) => setBotHoneypot(e.target.value)}
                      tabIndex={-1}
                      autoComplete="off"
                      aria-hidden="true"
                      className="hidden"
                    />
                    {loginError && (
                      <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs font-semibold leading-relaxed flex items-start gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                        <span>{loginError}</span>
                      </div>
                    )}

                    {resendStatus && (
                      <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-semibold">
                        {resendStatus}
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        電子郵件
                      </label>
                      <input
                        type="email"
                        required
                        placeholder="name@example.com"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (loginError) setLoginError("");
                        }}
                        className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-slate-900/15 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-700 text-slate-900"
                      />
                    </div>

                    {/* Mandated Terms Checkboxes Section on Login */}
                    <div className="p-4 bg-[#FAF9F6] border border-slate-900/10 rounded-xl space-y-2.5">
                      <div className="flex items-center justify-between pb-1.5 border-b border-slate-900/10">
                        <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                          <span>法規與條款同意 (必選)</span>
                        </span>

                        <button
                          type="button"
                          onClick={handleAcceptAllTerms}
                          className="text-xs text-emerald-700 font-semibold hover:underline cursor-pointer"
                        >
                          一鍵全選同意
                        </button>
                      </div>

                      <div className="flex items-start gap-2 text-xs">
                        <input
                          type="checkbox"
                          id="loginAgreePrivacy"
                          checked={agreePrivacy}
                          onChange={(e) => {
                            setAgreePrivacy(e.target.checked);
                            if (loginError) setLoginError("");
                          }}
                          className="mt-0.5 accent-emerald-700 rounded cursor-pointer shrink-0"
                        />
                        <label
                          htmlFor="loginAgreePrivacy"
                          className="text-slate-600 leading-tight cursor-pointer"
                        >
                          我已閱讀並同意{" "}
                          <button
                            type="button"
                            onClick={() => openTermsWithTab("privacy")}
                            className="text-emerald-700 font-semibold hover:underline underline-offset-2"
                          >
                            【ualbber 隱私權政策】
                          </button>
                          <span className="text-[11px] text-slate-500 block mt-0.5">
                            (包含依生日進行年齡審核與貼文適齡分級投放機制)
                          </span>
                        </label>
                      </div>

                      <div className="flex items-start gap-2 text-xs">
                        <input
                          type="checkbox"
                          id="loginAgreeDisclaimer"
                          checked={agreeDisclaimer}
                          onChange={(e) => {
                            setAgreeDisclaimer(e.target.checked);
                            if (loginError) setLoginError("");
                          }}
                          className="mt-0.5 accent-emerald-700 rounded cursor-pointer shrink-0"
                        />
                        <label
                          htmlFor="loginAgreeDisclaimer"
                          className="text-slate-600 leading-tight cursor-pointer"
                        >
                          我已閱讀並同意{" "}
                          <button
                            type="button"
                            onClick={() => openTermsWithTab("disclaimer")}
                            className="text-emerald-700 font-semibold hover:underline underline-offset-2"
                          >
                            【服務條款暨免責聲明】
                          </button>
                        </label>
                      </div>

                      <div className="flex items-start gap-2 text-xs">
                        <input
                          type="checkbox"
                          id="loginAgreeGuidelines"
                          checked={agreeGuidelines}
                          onChange={(e) => {
                            setAgreeGuidelines(e.target.checked);
                            if (loginError) setLoginError("");
                          }}
                          className="mt-0.5 accent-emerald-700 rounded cursor-pointer shrink-0"
                        />
                        <label
                          htmlFor="loginAgreeGuidelines"
                          className="text-slate-600 leading-tight cursor-pointer"
                        >
                          我已閱讀並同意{" "}
                          <button
                            type="button"
                            onClick={() => openTermsWithTab("guidelines")}
                            className="text-emerald-700 font-semibold hover:underline underline-offset-2"
                          >
                            【ualbber 社群守則】
                          </button>
                        </label>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isLoggingIn}
                      className="w-full py-3 bg-slate-950 hover:bg-emerald-800 disabled:bg-slate-400 text-white font-semibold text-xs sm:text-sm rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2"
                    >
                      <span>{isLoggingIn ? "處理中..." : "繼續"}</span>
                    </button>

                    {/* Google Sign-In Button */}
                    <button
                      type="button"
                      disabled={isGoogleLoggingIn}
                      onClick={() => handleGoogleLogin()}
                      className="w-full py-2.5 bg-white hover:bg-slate-50 border border-slate-900/15 active:scale-98 text-slate-800 font-semibold text-xs rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2"
                    >
                      {isGoogleLoggingIn ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin text-emerald-700" />
                          <span>Google 帳號核對與登入中...</span>
                        </>
                      ) : (
                        <>
                          <svg className="w-4 h-4" viewBox="0 0 24 24">
                            <path
                              fill="#4285F4"
                              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                            />
                            <path
                              fill="#34A853"
                              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                            />
                            <path
                              fill="#FBBC05"
                              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                            />
                            <path
                              fill="#EA4335"
                              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                            />
                          </svg>
                          <span>使用 Google 帳號快速登入 / 驗證</span>
                        </>
                      )}
                    </button>

                    <div className="text-center text-xs text-slate-500 pt-1">
                      沒有帳戶嗎？
                      <button
                        type="button"
                        onClick={() =>
                          triggerBlindsTransition(() => setAuthMode("register"))
                        }
                        className="text-emerald-700 font-semibold ml-1 hover:underline cursor-pointer"
                      >
                        立即註冊
                      </button>
                    </div>

                    <p className="text-[11px] text-slate-400 text-center leading-relaxed pt-1">
                      此網站受自動安全防護保護，適用 Google{" "}
                      <a
                        href="https://policies.google.com/privacy"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-slate-600"
                      >
                        隱私權政策
                      </a>{" "}
                      與{" "}
                      <a
                        href="https://policies.google.com/terms"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-slate-600"
                      >
                        服務條款
                      </a>
                      。
                    </p>
                  </form>
                )}

                {/* REGISTER STEP 1 (PASSWORDLESS) */}
                {authMode === "register" && (
                  <form
                    onSubmit={(e) => handleRegisterStep1(e)}
                    className="space-y-4 bg-white p-6 rounded-2xl border border-slate-900/10"
                  >
                    {/* Hidden Honeypot Trap */}
                    <input
                      type="text"
                      name="company_website_reg"
                      value={botHoneypot}
                      onChange={(e) => setBotHoneypot(e.target.value)}
                      tabIndex={-1}
                      autoComplete="off"
                      aria-hidden="true"
                      className="hidden"
                    />
                    {registerError && (
                      <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 font-semibold flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
                        <span>{registerError}</span>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        真實姓名 / 社群顯示暱稱
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="例如: 王小明 / ualbber 探索者"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-slate-900/15 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-700 text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        帳號 (Username)
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="例如: ualbber_user"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-slate-900/15 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-700 text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        電子郵件
                      </label>
                      <input
                        type="email"
                        required
                        placeholder="name@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-slate-900/15 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-700 text-slate-900"
                      />
                    </div>

                    {/* Mandated Terms Checkboxes Section */}
                    <div className="p-4 bg-[#FAF9F6] border border-slate-900/10 rounded-xl space-y-2.5">
                      <div className="flex items-center justify-between pb-1.5 border-b border-slate-900/10">
                        <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                          <span>法規與條款同意 (必選)</span>
                        </span>

                        <button
                          type="button"
                          onClick={handleAcceptAllTerms}
                          className="text-xs text-emerald-700 font-semibold hover:underline cursor-pointer"
                        >
                          一鍵全選同意
                        </button>
                      </div>

                      <div className="flex items-start gap-2 text-xs">
                        <input
                          type="checkbox"
                          id="agreePrivacy"
                          checked={agreePrivacy}
                          onChange={(e) => setAgreePrivacy(e.target.checked)}
                          className="mt-0.5 accent-emerald-700 rounded cursor-pointer shrink-0"
                        />
                        <label
                          htmlFor="agreePrivacy"
                          className="text-slate-600 leading-tight cursor-pointer"
                        >
                          我已閱讀並同意{" "}
                          <button
                            type="button"
                            onClick={() => openTermsWithTab("privacy")}
                            className="text-emerald-700 font-semibold hover:underline underline-offset-2"
                          >
                            【ualbber 隱私權政策】
                          </button>
                          <span className="text-[11px] text-slate-500 block mt-0.5">
                            (包含依生日進行年齡審核與貼文適齡分級投放機制)
                          </span>
                        </label>
                      </div>

                      <div className="flex items-start gap-2 text-xs">
                        <input
                          type="checkbox"
                          id="agreeDisclaimer"
                          checked={agreeDisclaimer}
                          onChange={(e) => setAgreeDisclaimer(e.target.checked)}
                          className="mt-0.5 accent-emerald-700 rounded cursor-pointer shrink-0"
                        />
                        <label
                          htmlFor="agreeDisclaimer"
                          className="text-slate-600 leading-tight cursor-pointer"
                        >
                          我已閱讀並同意{" "}
                          <button
                            type="button"
                            onClick={() => openTermsWithTab("disclaimer")}
                            className="text-emerald-700 font-semibold hover:underline underline-offset-2"
                          >
                            【服務條款暨免責聲明】
                          </button>
                        </label>
                      </div>

                      <div className="flex items-start gap-2 text-xs">
                        <input
                          type="checkbox"
                          id="agreeGuidelines"
                          checked={agreeGuidelines}
                          onChange={(e) => setAgreeGuidelines(e.target.checked)}
                          className="mt-0.5 accent-emerald-700 rounded cursor-pointer shrink-0"
                        />
                        <label
                          htmlFor="agreeGuidelines"
                          className="text-slate-600 leading-tight cursor-pointer"
                        >
                          我已閱讀並同意{" "}
                          <button
                            type="button"
                            onClick={() => openTermsWithTab("guidelines")}
                            className="text-emerald-700 font-semibold hover:underline underline-offset-2"
                          >
                            【ualbber 社群守則】
                          </button>
                        </label>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isRegistering}
                      className="w-full py-3 bg-slate-950 hover:bg-emerald-800 disabled:bg-slate-400 text-white font-semibold text-xs sm:text-sm rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      {isRegistering ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>發送登入連結中...</span>
                        </>
                      ) : (
                        <>
                          <Mail className="w-4 h-4" />
                          <span>同意條款並發送登入連結</span>
                        </>
                      )}
                    </button>

                    <div className="text-center text-xs text-slate-500 pt-1">
                      已有帳戶？
                      <button
                        type="button"
                        onClick={() =>
                          triggerBlindsTransition(() => setAuthMode("login"))
                        }
                        className="text-emerald-700 font-semibold ml-1 hover:underline cursor-pointer"
                      >
                        立即登入
                      </button>
                    </div>

                    <p className="text-[11px] text-slate-400 text-center leading-relaxed pt-1">
                      此網站受自動安全防護保護，適用 Google{" "}
                      <a
                        href="https://policies.google.com/privacy"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-slate-600"
                      >
                        隱私權政策
                      </a>{" "}
                      與{" "}
                      <a
                        href="https://policies.google.com/terms"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-slate-600"
                      >
                        服務條款
                      </a>
                      。
                    </p>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Account Setup Onboarding Wizard */}
      <AccountSetupWizard
        isOpen={authMode === "profile_setup"}
        initialEmail={email}
        initialDisplayName={displayName}
        initialUsername={username}
        initialAvatar={avatarUrl}
        defaultAvatarSvg={DEFAULT_AVATAR_SVG}
        suggestedUsers={suggestedUsers}
        currentUserId={pendingSetupUid}
        onComplete={handleWizardComplete}
        onCancel={() => {
          setAuthMode("login");
        }}
      />

      {/* Full-Screen Terms & Privacy Modal Overlay */}
      <TermsModal
        isOpen={showTermsModal}
        onClose={() => setShowTermsModal(false)}
        defaultTab={termsModalTab}
        onAcceptAll={showAuthModal ? handleAcceptAllTerms : undefined}
      />

      {/* Register Error Modal */}
      {!!registerErrorModalMsg && (
        <div className="fixed inset-0 z-[999] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-slate-100 space-y-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-500 mx-auto flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 shrink-0" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">註冊提示</h3>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed whitespace-pre-line font-medium">
                {registerErrorModalMsg}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRegisterErrorModalMsg("")}
              className="w-full py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl transition-colors cursor-pointer"
            >
              我知道了，重新檢查
            </button>
          </div>
        </div>
      )}

      {/* Fullscreen Loading Spinners */}
      {isRegistering && authMode === "register" && (
        <LoadingSpinner fullScreen message="正在發送登入連結..." />
      )}
      {isCompletingEmailLink && (
        <LoadingSpinner fullScreen message="正在完成登入驗證..." />
      )}

      {/* Fraud Defense Human Verification Challenge Modal */}
      <ReCaptchaModal
        isOpen={fraudModalState.isOpen}
        action={fraudModalState.action}
        reason={fraudModalState.reason}
        onClose={() => {
          pendingFraudRetryRef.current = null;
          setFraudModalState((prev) => ({ ...prev, isOpen: false }));
        }}
        onVerifySuccess={(challengeToken) => {
          const retryFn = pendingFraudRetryRef.current;
          pendingFraudRetryRef.current = null;
          setFraudModalState((prev) => ({ ...prev, isOpen: false }));
          retryFn?.(challengeToken);
        }}
      />

      {/* Full-Screen Unified 2FA Verification Page (Native Firebase TOTP MFA) */}
      <AccountVerifyPage
        isOpen={!!mfaChallenge}
        context="login_2fa"
        userEmail={mfaChallenge?.pendingEmail || email}
        totpResolver={mfaChallenge?.resolver || null}
        onResolveTotp={handleResolveTotpChallenge}
        onVerified={() => {}}
        onCancel={() => {
          setMfaChallenge(null);
        }}
        cancelLabel="取消並返回登入"
      />

      {/* Mint Green Progress & 3D Venetian Blinds Flip Page Transition Overlay */}
      <MintProgressBlindsTransition
        isActive={isBlindsActive}
        onMidpoint={() => {
          if (pendingActionRef.current) {
            const action = pendingActionRef.current;
            pendingActionRef.current = null;
            action();
          }
        }}
        onComplete={() => {
          setIsBlindsActive(false);
        }}
      />
    </div>
  );
};
