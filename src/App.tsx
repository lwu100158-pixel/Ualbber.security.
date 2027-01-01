import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { showToast } from "./lib/appDialog";
import { getAuthHeaders } from "./lib/apiAuth";
import { User, Post, PostDraft, PlanApplication, Comment, Notification, ActiveTab, TimeLimitConfig, FeedbackItem, PostVisibility, CardStyleConfig, AttachmentItem, PollData, FanPage, ReactionType, SharedPostSnippet, PersonalizationProfile, MembershipConfig, SavedFolder, TermsConfig } from "./types";
import {
  INITIAL_USER,
  INITIAL_POSTS,
  INITIAL_NOTIFICATIONS,
  INITIAL_COMMENTS,
  extractHashtags,
  UALBBER_AI_USER,
} from "./data";
import {
  createDefaultPersonalization,
  normalizePersonalization,
  resetPersonalizationData,
  computeCreatorFameMap,
  applyExplicitSignal,
  applyDwellSignal,
  rankFeedPosts,
} from "./lib/feedAlgorithm";
import {
  fetchPostsFromFirestore,
  subscribePosts,
  savePostToFirestore,
  updatePostReactionsInFirestore,
  deletePostFromFirestore,
  subscribeComments,
  saveCommentToFirestore,
  updateCommentReactionsInFirestore,
  deleteCommentFromFirestore,
  updatePostCommentsCountInFirestore,
  subscribeNotifications,
  saveNotificationToFirestore,
  markAllNotificationsReadInFirestore,
  saveUserToFirestore,
  addFriendRequestToTargetUser,
  removeFriendRequestFromTargetUser,
  acceptFriendRequestOnSenderUser,
  removeSelfFromTargetFriends,
  removeFriendAtomic,
  saveReportTicketToFirestore,
  subscribeUser,
  fetchUserFromFirestore,
  deleteUserFromFirestore,
  deleteUserContentFromFirestore,
  subscribeAllUsers,
  subscribeAllFeedback,
  saveFeedbackToFirestore,
  subscribePages,
  savePageToFirestore,
  deletePageFromFirestore,
  subscribeMembershipConfig,
  saveMembershipConfigToFirestore,
  subscribeTermsConfig,
  saveTermsConfigToFirestore,
  savePostDraftToFirestore,
  deletePostDraftFromFirestore,
  subscribePostDrafts,
  savePlanApplicationToFirestore,
  subscribePlanApplications,
  updatePlanApplicationStatusInFirestore,
} from "./services/firestoreService";
import { loadCachedTermsConfig, saveCachedTermsConfig, TERM_LABELS } from "./lib/termsDefaults";
import { auth, db } from "./firebase";
import {
  EmailAuthProvider,
  deleteUser,
  isSignInWithEmailLink,
  multiFactor,
  onAuthStateChanged,
  reauthenticateWithCredential,
  signOut,
  User as FirebaseUser,
} from "firebase/auth";
import { doc } from "firebase/firestore";
import { Header } from "./components/Header";
import { Navigation } from "./components/Navigation";
import { PostCard } from "./components/PostCard";
import { CreatePostPage } from "./components/CreatePostPage";
import { BirthDateModal } from "./components/BirthDateModal";
import { AppealModal } from "./components/AppealModal";
import { NotificationsPage } from "./components/NotificationsPage";
import { ProfilePage } from "./components/ProfilePage";
import { SearchExplorePage } from "./components/SearchExplorePage";
import { PagesPage } from "./components/PagesPage";
import { CreatorInviteModal } from "./components/CreatorInviteModal";
import { PageApplyModal } from "./components/PageApplyModal";
import { PageSettingsModal } from "./components/PageSettingsModal";
import { ReportModal } from "./components/ReportModal";
import { OtherUserProfileModal } from "./components/OtherUserProfileModal";
import { LandingPage } from "./components/LandingPage";
import { LoadingSpinner } from "./components/LoadingSpinner";
import { IntroAnimation } from "./components/IntroAnimation";
import { TermsModal, TermTab } from "./components/TermsModal";
import { TermsUpdateModal } from "./components/TermsUpdateModal";
import { LegalFooter } from "./components/LegalFooter";
import { AdminDashboard } from "./components/AdminDashboard";
import { BlockedUserModal } from "./components/BlockedUserModal";
import { FeedbackModal } from "./components/FeedbackModal";
import { FeedbackChatModal } from "./components/FeedbackChatModal";
import { MintProgressBlindsTransition } from "./components/MintProgressBlindsTransition";
import { LogoutGoodbyeModal, checkAndPreloadLogoutVideo } from "./components/LogoutGoodbyeModal";
import { ChatSystem } from "./components/ChatSystem";
import { ReCaptchaModal } from "./components/ReCaptchaModal";
import { UalbberPlanPage, PlanApplicationPayload } from "./components/UalbberPlanPage";
import { CreatorStudioPanel, StudioTab } from "./components/CreatorStudioPanel";
import { PLAN_DEFINITIONS, PlanTier, getPlanLimits, hasPlanTier } from "./lib/planConfig";
import { UalbberHelpPage, HelpSection } from "./components/UalbberHelpPage";
import { PlusAdPostCard } from "./components/PlusAdPostCard";
import {
  SavedFoldersBar,
  SavedPostFolderChip,
  SAVED_FILTER_ALL,
  SAVED_FILTER_UNSORTED,
} from "./components/SavedFoldersPanel";
import { checkFraudDefense, loadRecaptchaEnterpriseScript } from "./lib/fraudDefense";
import {
  SensitiveVerifyActionType,
  broadcastSensitiveVerifiedEvent,
  clearPendingSensitiveVerify,
  formatFirebaseEmailLinkError,
  getPendingSensitiveVerify,
} from "./lib/firebaseEmailLink";
import {
  buildCurrentSecuritySession,
  deduplicateSecuritySessions,
  deduplicateTrustedDevices,
  detectDeviceEnvironment,
  fetchClientNetworkInfo,
  getCurrentSessionId,
  getOrCreateDeviceId,
  isCurrentSessionRevoked,
  isSameDeviceSession,
  rotateCurrentSessionId,
} from "./lib/securitySession";
import { AccountVerifyPage, VerifyContextKind } from "./components/AccountVerifyPage";
import { DeviceApprovalOverlay } from "./components/DeviceApprovalOverlay";
import {
  DeviceAuthRequest,
  formatDeviceVerificationError,
  markTrustedDeviceOfflineRtdb,
  registerTrustedDevicePresenceRtdb,
  respondDeviceApprovalRequest,
  subscribeIncomingDeviceApprovals,
} from "./lib/deviceVerification";
import { checkIsAdmin, checkIsFriend, checkIsGuest, isReportProtectedTarget, getFeedbackTicketNumber, safeJsonParse } from "./utils";
import {
  registerUserPresenceRtdb,
  setUserOfflineRtdb,
  subscribeUserChatPreviewsRtdb,
} from "./lib/chatRtdb";
import {
  deliverPushNotification,
  hasNotifiedChatMessage,
  isPushNotificationUserEnabled,
  markChatMessageNotified,
} from "./lib/pushNotification";
import { playNotificationSound } from "./lib/audioChime";
import { Sparkles, Hash, LogIn, LogOut, Clock, AlertTriangle, Lock, ShieldCheck, X, Droplets, BookOpen, Coffee, Heart } from "lucide-react";

const FEED_SEGMENT_SIZE = 7;

const stableJsonStringify = (value: unknown): string => {
  const sortValue = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(sortValue);
    if (v && typeof v === "object") {
      const obj = v as Record<string, unknown>;
      const sorted: Record<string, unknown> = {};
      for (const k of Object.keys(obj).sort()) {
        if (obj[k] !== undefined) {
          sorted[k] = sortValue(obj[k]);
        }
      }
      return sorted;
    }
    return v;
  };
  try {
    return JSON.stringify(sortValue(value));
  } catch {
    return "";
  }
};

const SegmentBoundaryTrigger: React.FC<{ onReach: () => void }> = ({ onReach }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const triggeredRef = useRef(false);
  const onReachRef = useRef(onReach);
  onReachRef.current = onReach;

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      if (!triggeredRef.current) {
        triggeredRef.current = true;
        onReachRef.current();
      }
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !triggeredRef.current) {
          triggeredRef.current = true;
          onReachRef.current();
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return <div ref={ref} className="h-2 w-full" aria-hidden="true" />;
};

export default function App() {
  const [termsModalTab, setTermsModalTab] = useState<TermTab | null>(null);

  // Login & Logout Transition states (rendered at root level so page swaps never unmount active blinds)
  const [isLoginBlindsActive, setIsLoginBlindsActive] = useState(false);
  const [isLoginDataLoaded, setIsLoginDataLoaded] = useState(false);
  const pendingLoginActionRef = useRef<(() => void) | null>(null);
  const [isLogoutBlindsActive, setIsLogoutBlindsActive] = useState(false);
  const [isLogoutGoodbyeModalOpen, setIsLogoutGoodbyeModalOpen] = useState(false);
  const [pendingLogoutAction, setPendingLogoutAction] = useState<(() => void) | null>(null);

  // Local storage state initialization
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(() => {
    const saved = localStorage.getItem("ualbber_is_logged_in");
    return safeJsonParse<boolean>(saved, false) === true;
  });

  const [user, setUser] = useState<User>(() => {
    const saved = localStorage.getItem("ualbber_user");
    const parsed = safeJsonParse<User | null>(saved, null);
    return parsed && typeof parsed === "object" && parsed.id ? parsed : INITIAL_USER;
  });

  // Personalization Algorithm State (backed by localStorage + debounced Firestore sync)
  const getPersonalizationStorageKey = (uid: string) => `ualbber_personalization_${uid}`;
  const loadInitialPersonalization = (u: User): PersonalizationProfile => {
    try {
      if (u?.id) {
        const raw = localStorage.getItem(getPersonalizationStorageKey(u.id));
        if (raw) {
          const parsedRaw = safeJsonParse<Partial<PersonalizationProfile> | null>(raw, null);
          if (parsedRaw) {
            const parsed = normalizePersonalization(parsedRaw);
            if (u.personalization?.updatedAt) {
              const localTime = new Date(parsed.updatedAt).getTime();
              const cloudTime = new Date(u.personalization.updatedAt).getTime();
              if (cloudTime > localTime) {
                return normalizePersonalization(u.personalization);
              }
            }
            return parsed;
          }
        }
      }
      if (u?.personalization) {
        return normalizePersonalization(u.personalization);
      }
    } catch (e) {
      console.error("Failed to load personalization:", e);
    }
    return createDefaultPersonalization(true);
  };

  const [personalization, setPersonalization] = useState<PersonalizationProfile>(() =>
    loadInitialPersonalization(user)
  );
  const personalizationRef = useRef<PersonalizationProfile>(personalization);
  personalizationRef.current = personalization;
  const userRef = useRef<User>(user);
  userRef.current = user;
  const sessionSeedRef = useRef<string>(Math.random().toString(36).slice(2, 10));
  const personalizationSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [rankRevision, setRankRevision] = useState(0);

  const [posts, setPosts] = useState<Post[]>(() => {
    const saved = localStorage.getItem("ualbber_posts");
    const parsed = safeJsonParse<Post[] | null>(saved, null);
    return Array.isArray(parsed) ? parsed : INITIAL_POSTS;
  });

  const [comments, setComments] = useState<Comment[]>(() => {
    const saved = localStorage.getItem("ualbber_comments");
    const parsed = safeJsonParse<Comment[] | null>(saved, null);
    return Array.isArray(parsed) ? parsed : INITIAL_COMMENTS;
  });

  const [notifications, setNotifications] = useState<Notification[]>(() => {
    const saved = localStorage.getItem("ualbber_notifications");
    const parsed = safeJsonParse<Notification[] | null>(saved, null);
    return Array.isArray(parsed) ? parsed : INITIAL_NOTIFICATIONS;
  });

  const [isPostsLoading, setIsPostsLoading] = useState<boolean>(false);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(auth.currentUser);
  const [allUsers, setAllUsers] = useState<User[]>([UALBBER_AI_USER]);
  const [feedbacks, setFeedbacks] = useState<FeedbackItem[]>([]);
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);
  const [feedbackModalInitialTab, setFeedbackModalInitialTab] = useState<"create" | "history">("create");
  const [notifFeedbackChatItem, setNotifFeedbackChatItem] = useState<FeedbackItem | null>(null);
  const [pages, setPages] = useState<FanPage[]>(() => {
    const saved = localStorage.getItem("ualbber_pages");
    const parsed = safeJsonParse<FanPage[] | null>(saved, null);
    return Array.isArray(parsed) ? parsed : [];
  });
  const [showCreatorInviteModal, setShowCreatorInviteModal] = useState(false);
  const [showPageApplyModal, setShowPageApplyModal] = useState(false);
  const [pageSettingsModalPage, setPageSettingsModalPage] = useState<FanPage | null>(null);
  const [activePageDetailId, setActivePageDetailId] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>("home");
  const [helpInitialSection, setHelpInitialSection] = useState<HelpSection>("faq");
  const handleOpenHelp = useCallback((section: HelpSection = "faq") => {
    setHelpInitialSection(section);
    setFocusedPostId(null);
    setActiveTab("help");
  }, []);
  const [membershipConfig, setMembershipConfig] = useState<MembershipConfig>(() => {
    try {
      const saved = localStorage.getItem("ualbber_membership_config");
      return saved ? JSON.parse(saved) : { id: "membership", membershipEnabled: false };
    } catch {
      return { id: "membership", membershipEnabled: false };
    }
  });
  const [postDrafts, setPostDrafts] = useState<PostDraft[]>([]);
  const [editingDraft, setEditingDraft] = useState<PostDraft | null>(null);
  const [planApplications, setPlanApplications] = useState<PlanApplication[]>([]);
  const [isStudioOpen, setIsStudioOpen] = useState(false);
  const [studioInitialTab, setStudioInitialTab] = useState<StudioTab>("appearance");
  const [termsConfig, setTermsConfig] = useState<TermsConfig>(() => loadCachedTermsConfig());
  const [hasLoadedTermsConfig, setHasLoadedTermsConfig] = useState(false);
  const [hasLoadedCloudUsers, setHasLoadedCloudUsers] = useState(false);
  const [isTermsAcceptSubmitting, setIsTermsAcceptSubmitting] = useState(false);
  const [loadedSegmentsCount, setLoadedSegmentsCount] = useState<number>(1);
  const [sensitiveVerifyNotice, setSensitiveVerifyNotice] = useState<{
    tone: "emerald" | "rose";
    message: string;
  } | null>(null);
  const [pendingDeleteConfirmModal, setPendingDeleteConfirmModal] = useState(false);
  const [pendingLoginVerification, setPendingLoginVerification] = useState<{
    user: User;
    context: VerifyContextKind;
  } | null>(null);
  const [incomingDeviceRequests, setIncomingDeviceRequests] = useState<DeviceAuthRequest[]>([]);
  const handledSensitiveLinkRef = useRef(false);
  const isHandlingForcedLogoutRef = useRef(false);
  const registeredSessionSyncRef = useRef<string | null>(null);
  const skipNextUserFirestoreSyncRef = useRef(false);
  const pendingLocalCommentIdsRef = useRef<Map<string, number>>(new Map());
  const recentlyRemovedFriendIdsRef = useRef<Map<string, number>>(new Map());
  const processedEndedPollIdsRef = useRef<Set<string>>(new Set());
  const postsRef = useRef<Post[]>(posts);
  postsRef.current = posts;
  const commentsRef = useRef<Comment[]>(comments);
  commentsRef.current = comments;
  const pagesRef = useRef<FanPage[]>(pages);
  pagesRef.current = pages;
  const firebaseUserRef = useRef<FirebaseUser | null>(firebaseUser);
  firebaseUserRef.current = firebaseUser;
  const isLoggedInRef = useRef<boolean>(isLoggedIn);
  isLoggedInRef.current = isLoggedIn;
  const notificationsRef = useRef<Notification[]>(notifications);
  notificationsRef.current = notifications;
  const [isCreatePostPageOpen, setIsCreatePostPageOpen] = useState(false);
  const [createPostPageId, setCreatePostPageId] = useState<string | null>(null);
  const [editingPost, setEditingPost] = useState<Post | null>(null);
  const [quotedPostForCreate, setQuotedPostForCreate] = useState<Post | null>(null);
  const [postFraudChallenge, setPostFraudChallenge] = useState<{
    isOpen: boolean;
    reason: string;
    pendingData: any | null;
  }>({
    isOpen: false,
    reason: "",
    pendingData: null,
  });

  useEffect(() => {
    if (isCreatePostPageOpen) {
      loadRecaptchaEnterpriseScript();
    }
  }, [isCreatePostPageOpen]);
  const [selectedHashtagFilter, setSelectedHashtagFilter] = useState<string | null>(null);
  const [savedFolderFilter, setSavedFolderFilter] = useState<string>(SAVED_FILTER_ALL);
  const [focusedPostId, setFocusedPostId] = useState<string | null>(null);
  const [autoOpenCommentsPostId, setAutoOpenCommentsPostId] = useState<string | null>(null);

  const handleNavigateToPost = useCallback((postId: string, openComments = false) => {
    setIsChatOpen(false);
    setFocusedPostId(postId);
    setAutoOpenCommentsPostId(openComments ? postId : null);
    setSelectedHashtagFilter(null);
    setActiveTab("home");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const handleOpenFeedbackReplyFromNotif = useCallback(
    (notif: Notification) => {
      const userFeedbackList = feedbacks.filter(
        (f) => (user?.id && f.userId === user.id) || (user?.email && f.userEmail === user.email)
      );
      const pool = checkIsAdmin(user) ? feedbacks : userFeedbackList;

      let matched = notif.feedbackId
        ? pool.find((f) => f.id === notif.feedbackId)
        : undefined;

      if (!matched) {
        const ticketMatch = `${notif.title || ""} ${notif.message || ""}`.match(/#\d{3,}/);
        if (ticketMatch) {
          const ticket = ticketMatch[0];
          matched = pool.find((f) => getFeedbackTicketNumber(f, feedbacks) === ticket);
        }
      }

      if (!matched) {
        const titleMatch = `${notif.message || ""}`.match(/「([^」]+)」/);
        if (titleMatch?.[1]) {
          matched = pool.find((f) => (f.title || "").trim() === titleMatch[1].trim());
        }
      }

      if (matched) {
        setNotifFeedbackChatItem(matched);
      } else {
        setFeedbackModalInitialTab("history");
        setIsFeedbackModalOpen(true);
      }
    },
    [feedbacks, user]
  );

  const [isBirthDateModalOpen, setIsBirthDateModalOpen] = useState(false);
  const [appealModalPost, setAppealModalPost] = useState<Post | null>(null);

  // Private Chat & Transition states
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isChatTransitionActive, setIsChatTransitionActive] = useState(false);
  const [isChatDataLoaded, setIsChatDataLoaded] = useState(false);
  const [chatTransitionTarget, setChatTransitionTarget] = useState<"open" | "close">("open");

  const handleOpenChat = () => {
    setChatTransitionTarget("open");
    setIsChatDataLoaded(false);
    setIsChatTransitionActive(true);

    // 模擬與確認擷取系統聊天與用戶數據
    setTimeout(() => {
      setIsChatDataLoaded(true);
    }, 220);
  };

  const handleCloseChat = () => {
    setChatTransitionTarget("close");
    setIsChatDataLoaded(true);
    setIsChatTransitionActive(true);
  };

  // Blocked users & Report Modal states
  const [blockedUserIds, setBlockedUserIds] = useState<string[]>(() => {
    const saved = localStorage.getItem("ualbber_blocked_user_ids");
    const parsed = safeJsonParse<string[] | null>(saved, null);
    return Array.isArray(parsed) ? parsed : [];
  });

  const [reportModalTarget, setReportModalTarget] = useState<{
    user: {
      id: string;
      name: string;
      avatar: string;
      handle?: string;
      email?: string;
      isAdmin?: boolean;
      isPage?: boolean;
      blockHistory?: any[];
    };
    post?: Post;
  } | null>(null);

  const handleOpenReportSafe = useCallback(
    (targetUser: any, targetPost?: Post) => {
      const matchedUser = targetUser?.id
        ? allUsers.find((u) => u.id === targetUser.id)
        : undefined;
      const enrichedTarget = {
        ...targetUser,
        email: targetUser?.email || matchedUser?.email,
        isAdmin: targetUser?.isAdmin ?? matchedUser?.isAdmin,
        username: targetUser?.username || matchedUser?.username,
      };
      if (isReportProtectedTarget(enrichedTarget, targetPost)) {
        showToast("管理員帳號與官方粉專受系統保護，無法提出檢舉。", "warning");
        return;
      }
      setReportModalTarget({ user: enrichedTarget, post: targetPost });
    },
    [allUsers]
  );

  useEffect(() => {
    localStorage.setItem("ualbber_blocked_user_ids", JSON.stringify(blockedUserIds));
  }, [blockedUserIds]);

  useEffect(() => {
    if (user?.blockedUserIds && Array.isArray(user.blockedUserIds)) {
      setBlockedUserIds((prev) => {
        const merged = Array.from(new Set([...prev, ...user.blockedUserIds!]));
        return merged.length !== prev.length ? merged : prev;
      });
    }
  }, [user?.blockedUserIds]);

  // Time limit tracking states (persisted per user & cycleStartTime across reloads)
  const getTimeLimitFlagsKey = (uid: string) => `ualbber_tl_flags_${uid}`;
  const loadTimeLimitFlags = (uid?: string, cycleStart?: string) => {
    if (!uid || !cycleStart) return { warned10: false, exhausted: false };
    const stored = safeJsonParse<{ cycleStartTime?: string; warned10?: boolean; exhausted?: boolean } | null>(
      localStorage.getItem(getTimeLimitFlagsKey(uid)),
      null
    );
    if (!stored || stored.cycleStartTime !== cycleStart) {
      return { warned10: false, exhausted: false };
    }
    return { warned10: Boolean(stored.warned10), exhausted: Boolean(stored.exhausted) };
  };
  const saveTimeLimitFlags = (uid: string, cycleStart: string, flags: { warned10: boolean; exhausted: boolean }) => {
    try {
      localStorage.setItem(getTimeLimitFlagsKey(uid), JSON.stringify({ cycleStartTime: cycleStart, ...flags }));
    } catch {
      // ignore storage errors
    }
  };

  const [hasNotified10Min, setHasNotified10Min] = useState(() =>
    loadTimeLimitFlags(user?.id, user?.timeLimit?.cycleStartTime).warned10
  );
  const [hasNotifiedExhausted, setHasNotifiedExhausted] = useState(() =>
    loadTimeLimitFlags(user?.id, user?.timeLimit?.cycleStartTime).exhausted
  );
  const [showExhaustedModal, setShowExhaustedModal] = useState(false);

  // Sync persisted time-limit notification flags when switching accounts or resetting cycle
  useEffect(() => {
    if (!isLoggedIn || !user?.id || !user?.timeLimit?.enabled) return;
    const cycleStart = user.timeLimit.cycleStartTime;
    const loaded = loadTimeLimitFlags(user.id, cycleStart);
    setHasNotified10Min(loaded.warned10);
    setHasNotifiedExhausted(loaded.exhausted);
    const limit = user.timeLimit.limitMinutes || 30;
    const used = user.timeLimit.usedMinutes || 0;
    if (limit - used <= 0) {
      setShowExhaustedModal(true);
    }
  }, [isLoggedIn, user?.id, user?.timeLimit?.enabled, user?.timeLimit?.cycleStartTime]);

  // Real-time active usage timer & cycle auto-reset monitor
  useEffect(() => {
    if (!user?.timeLimit?.enabled || !isLoggedIn) return;

    // Fast timer (every 3 seconds) for responsive cycle auto-reset detection
    const cycleResetCheckInterval = setInterval(() => {
      const currentUser = userRef.current;
      if (!currentUser?.timeLimit?.enabled) return;

      const cycle = currentUser.timeLimit.cycle || "1h";
      const cycleDurationMs =
        cycle === "1h"
          ? 60 * 60 * 1000
          : cycle === "3h"
          ? 3 * 60 * 60 * 1000
          : 24 * 60 * 60 * 1000;

      const now = Date.now();
      const rawLegacy = currentUser.timeLimit as TimeLimitConfig & {
        usedMinutesToday?: number;
        lastResetTimestamp?: string;
      };
      const rawStartStr = currentUser.timeLimit.cycleStartTime || rawLegacy.lastResetTimestamp;
      const startTime = rawStartStr ? new Date(rawStartStr).getTime() : NaN;

      // Initialize missing/invalid cycleStartTime immediately so countdown/reset actually progresses
      if (!rawStartStr || isNaN(startTime)) {
        const initIso = new Date(now).toISOString();
        const normalizedLimit: TimeLimitConfig = {
          enabled: currentUser.timeLimit.enabled,
          cycle: currentUser.timeLimit.cycle || "1d",
          limitMinutes: currentUser.timeLimit.limitMinutes || 30,
          usedMinutes: currentUser.timeLimit.usedMinutes ?? rawLegacy.usedMinutesToday ?? 0,
          cycleStartTime: initIso,
        };
        setUser((prevUser) =>
          prevUser.timeLimit?.enabled
            ? { ...prevUser, timeLimit: normalizedLimit }
            : prevUser
        );
        return;
      }

      // Check if cycle expired -> Automatically reset usage!
      if (now - startTime >= cycleDurationMs) {
        const nextStartIso = new Date(now).toISOString();
        setHasNotified10Min(false);
        setHasNotifiedExhausted(false);
        setShowExhaustedModal(false);
        if (currentUser.id) {
          saveTimeLimitFlags(currentUser.id, nextStartIso, { warned10: false, exhausted: false });
        }
        setUser((prevUser) => {
          if (!prevUser.timeLimit?.enabled) return prevUser;
          return {
            ...prevUser,
            timeLimit: {
              ...prevUser.timeLimit,
              usedMinutes: 0,
              cycleStartTime: nextStartIso,
            },
          };
        });
      }
    }, 3000);

    // Active usage minute counter (every 60 seconds)
    const usageTimer = setInterval(() => {
      setUser((prevUser) => {
        if (!prevUser.timeLimit?.enabled) return prevUser;

        const limit = prevUser.timeLimit.limitMinutes || 30;
        const currentUsed = prevUser.timeLimit.usedMinutes || 0;

        if (currentUsed < limit) {
          return {
            ...prevUser,
            timeLimit: {
              ...prevUser.timeLimit,
              usedMinutes: currentUsed + 1,
            },
          };
        }

        return prevUser;
      });
    }, 60000);

    return () => {
      clearInterval(cycleResetCheckInterval);
      clearInterval(usageTimer);
    };
  }, [isLoggedIn, user?.timeLimit?.enabled]);

  // Time limit monitor effect
  useEffect(() => {
    if (!user?.timeLimit?.enabled || !isLoggedIn) return;

    const limit = user.timeLimit.limitMinutes || 30;
    const used = user.timeLimit.usedMinutes || 0;
    const remaining = limit - used;
    const cycleStart = user.timeLimit.cycleStartTime || "init";
    const safeCycleKey = cycleStart.replace(/[^a-zA-Z0-9_-]/g, "_");

    // Trigger Rule 1: <= 10 mins remaining
    if (remaining <= 10 && remaining > 0 && !hasNotified10Min) {
      setHasNotified10Min(true);
      saveTimeLimitFlags(user.id, cycleStart, { warned10: true, exhausted: hasNotifiedExhausted });
      const warnId = `n_tl_warn_${user.id}_${safeCycleKey}`;
      if (!notificationsRef.current.some((n) => n.id === warnId)) {
        const newNotif: Notification = {
          id: warnId,
          userId: user.id,
          type: "system",
          title: "健康使用時限提醒",
          message: `您的使用時間僅剩 ${Math.max(1, remaining)} 分鐘，快達到設定的限制了！進入最後 10 分鐘將自動鎖定時限修改功能。`,
          createdAt: new Date().toISOString(),
          read: false,
        };
        void saveNotificationToFirestore(newNotif);
        setNotifications((prev) => (prev.some((n) => n.id === warnId) ? prev : [newNotif, ...prev]));
      }
    }

    // Trigger Rule 2: <= 0 mins remaining (Exhausted)
    if (remaining <= 0 && !hasNotifiedExhausted) {
      setHasNotifiedExhausted(true);
      setShowExhaustedModal(true);
      saveTimeLimitFlags(user.id, cycleStart, { warned10: true, exhausted: true });
      const exId = `n_tl_ex_${user.id}_${safeCycleKey}`;
      if (!notificationsRef.current.some((n) => n.id === exId)) {
        const newNotif: Notification = {
          id: exId,
          userId: user.id,
          type: "system",
          title: "使用時間已達上限",
          message: `您的本週期健康使用時間（${limit} 分鐘）已經達到上限！請適度休息、保護眼睛靈魂之窗。`,
          createdAt: new Date().toISOString(),
          read: false,
        };
        void saveNotificationToFirestore(newNotif);
        setNotifications((prev) => (prev.some((n) => n.id === exId) ? prev : [newNotif, ...prev]));
      }
    }
  }, [user.timeLimit, user.id, isLoggedIn, hasNotified10Min, hasNotifiedExhausted]);

  const handleUpdateTimeLimit = (newConfig: TimeLimitConfig) => {
    const normalizedConfig: TimeLimitConfig = {
      ...newConfig,
      usedMinutes: newConfig.usedMinutes || 0,
      cycleStartTime: newConfig.cycleStartTime || new Date().toISOString(),
    };
    const updatedUser: User = {
      ...user,
      timeLimit: normalizedConfig,
    };
    skipNextUserFirestoreSyncRef.current = true;
    setUser(updatedUser);
    saveUserToFirestore(updatedUser);
    setHasNotified10Min(false);
    setHasNotifiedExhausted(false);
    if (user.id && normalizedConfig.cycleStartTime) {
      saveTimeLimitFlags(user.id, normalizedConfig.cycleStartTime, { warned10: false, exhausted: false });
    }

    const newNotif: Notification = {
      id: "n_tl_upd_" + Date.now(),
      userId: user.id,
      type: "system",
      title: "健康使用時限已更新",
      message: normalizedConfig.enabled
        ? `使用時限已更新：週期【${normalizedConfig.cycle === "1h" ? "1小時" : normalizedConfig.cycle === "3h" ? "3小時" : "1天"}】，限制額度為 ${normalizedConfig.limitMinutes} 分鐘。`
        : "已關閉健康使用時限設定。",
      createdAt: new Date().toISOString(),
      read: false,
    };
    saveNotificationToFirestore(newNotif);
    setNotifications((prev) => [newNotif, ...prev]);
  };

  // Helper functions for testing/simulating time usage
  const handleSimulateUsedMinutes = (minutesToAdd: number) => {
    if (!user.timeLimit) return;
    const limit = user.timeLimit.limitMinutes || 30;
    const currentUsed = user.timeLimit.usedMinutes || 0;
    const newUsed = Math.min(limit, currentUsed + minutesToAdd);

    setUser((prev) => ({
      ...prev,
      timeLimit: {
        ...prev.timeLimit!,
        usedMinutes: newUsed,
      },
    }));
  };

  const handleSimulateJumpTo10MinsRemaining = () => {
    if (!user.timeLimit) return;
    const limit = user.timeLimit.limitMinutes || 30;
    const targetUsed = Math.max(0, limit - 9); // Exactly 9 mins remaining (<= 10 mins)

    setUser((prev) => ({
      ...prev,
      timeLimit: {
        ...prev.timeLimit!,
        usedMinutes: targetUsed,
      },
    }));
  };

  const handleSimulateJumpToExhausted = () => {
    if (!user.timeLimit) return;
    const limit = user.timeLimit.limitMinutes || 30;

    setUser((prev) => ({
      ...prev,
      timeLimit: {
        ...prev.timeLimit!,
        usedMinutes: limit,
      },
    }));
  };

  const handleResetTimeLimitUsage = () => {
    if (!user.timeLimit) return;
    const nextCycleStart = new Date().toISOString();
    setUser((prev) => ({
      ...prev,
      timeLimit: {
        ...prev.timeLimit!,
        usedMinutes: 0,
        cycleStartTime: nextCycleStart,
      },
    }));
    setHasNotified10Min(false);
    setHasNotifiedExhausted(false);
    setShowExhaustedModal(false);
    if (user.id) {
      saveTimeLimitFlags(user.id, nextCycleStart, { warned10: false, exhausted: false });
    }
  };

  // Sync to local storage & Cloud Firestore
  useEffect(() => {
    localStorage.setItem("ualbber_is_logged_in", JSON.stringify(isLoggedIn));
  }, [isLoggedIn]);

  useEffect(() => {
    localStorage.setItem("ualbber_user", JSON.stringify(user));
    if (skipNextUserFirestoreSyncRef.current) {
      skipNextUserFirestoreSyncRef.current = false;
      return;
    }
    if (isLoggedIn && user?.id) {
      saveUserToFirestore(user);
    }
  }, [user, isLoggedIn]);

  // Keep personalization state synced when switching accounts or receiving newer cloud profile
  useEffect(() => {
    if (!user?.id) return;
    const resolved = loadInitialPersonalization(user);
    const currentUpdated = new Date(personalizationRef.current.updatedAt).getTime();
    const resolvedUpdated = new Date(resolved.updatedAt).getTime();
    const userChanged = localStorage.getItem("ualbber_last_personalization_uid") !== user.id;
    if (userChanged || resolvedUpdated > currentUpdated) {
      localStorage.setItem("ualbber_last_personalization_uid", user.id);
      localStorage.setItem(getPersonalizationStorageKey(user.id), JSON.stringify(resolved));
      setPersonalization(resolved);
      setRankRevision((r) => r + 1);
    }
  }, [user.id, user.personalization?.updatedAt]);

  useEffect(() => {
    return () => {
      if (personalizationSyncTimerRef.current) {
        clearTimeout(personalizationSyncTimerRef.current);
      }
    };
  }, []);

  const schedulePersonalizationCloudSync = (nextProfile: PersonalizationProfile) => {
    const currentUser = userRef.current;
    if (!currentUser?.id) return;
    try {
      localStorage.setItem(getPersonalizationStorageKey(currentUser.id), JSON.stringify(nextProfile));
    } catch (e) {
      console.error("Save personalization locally failed:", e);
    }
    if (!isLoggedIn || currentUser.isGuest) return;
    if (personalizationSyncTimerRef.current) {
      clearTimeout(personalizationSyncTimerRef.current);
    }
    personalizationSyncTimerRef.current = setTimeout(() => {
      const latestUser = userRef.current;
      if (latestUser?.id && !latestUser.isGuest) {
        saveUserToFirestore({
          ...latestUser,
          personalization: personalizationRef.current,
        });
      }
    }, 4500);
  };

  useEffect(() => {
    localStorage.setItem("ualbber_posts", JSON.stringify(posts));
  }, [posts]);

  useEffect(() => {
    localStorage.setItem("ualbber_comments", JSON.stringify(comments));
  }, [comments]);

  useEffect(() => {
    localStorage.setItem("ualbber_notifications", JSON.stringify(notifications));
  }, [notifications]);

  // Track Firebase Auth readiness
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
      setAuthReady(true);
    });
    return () => unsubscribeAuth();
  }, []);

  const verifiedAuthEmail = firebaseUser?.emailVerified ? (firebaseUser.email || "") : "";
  const isAdminUser =
    !user.isGuest &&
    (checkIsAdmin(user) ||
      checkIsAdmin(allUsers.find((u) => u.id === user.id)) ||
      (verifiedAuthEmail ? checkIsAdmin({ email: verifiedAuthEmail }) : false));

  // Register live online presence and trusted-device logged-in status in Firebase RTDB
  useEffect(() => {
    if (
      !isLoggedIn ||
      !authReady ||
      !firebaseUser ||
      !firebaseUser.emailVerified ||
      !user.id ||
      user.isGuest ||
      pendingLoginVerification
    ) {
      return;
    }
    const sid = getCurrentSessionId();
    const devId = getOrCreateDeviceId();
    const cleanupChatPresence = registerUserPresenceRtdb(user.id, sid);
    const cleanupDevicePresence = registerTrustedDevicePresenceRtdb(
      user.id,
      devId,
      sid
    );
    return () => {
      cleanupChatPresence();
      cleanupDevicePresence();
    };
  }, [
    isLoggedIn,
    authReady,
    firebaseUser?.uid,
    firebaseUser?.emailVerified,
    user.id,
    user.isGuest,
    pendingLoginVerification,
  ]);

  // Keep refs for global background chat notifications
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;
  const allUsersRef = useRef(allUsers);
  allUsersRef.current = allUsers;
  const globalChatNotifsSeededRef = useRef(false);

  // Register Service Worker & listen globally for incoming chat messages when away
  useEffect(() => {
    if (
      !isLoggedIn ||
      !authReady ||
      !firebaseUser ||
      !firebaseUser.emailVerified ||
      !user.id ||
      user.isGuest ||
      pendingLoginVerification
    ) {
      globalChatNotifsSeededRef.current = false;
      return;
    }

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const unsubGlobalChat = subscribeUserChatPreviewsRtdb(
      user.id,
      (rtdbPreviews) => {
        const isInitialSeed = !globalChatNotifsSeededRef.current;
        Object.values(rtdbPreviews).forEach((msg) => {
          if (
            !msg ||
            !msg.id ||
            msg.receiverId !== user.id ||
            msg.senderId === user.id ||
            msg.senderId === "system" ||
            hasNotifiedChatMessage(msg.id)
          ) {
            return;
          }
          markChatMessageNotified(msg.id);
          if (isInitialSeed) return;

          if (!isPushNotificationUserEnabled()) return;

          const isAwayFromChat =
            document.hidden ||
            !document.hasFocus() ||
            activeTabRef.current !== "chat";
          if (!isAwayFromChat) return;

          try {
            playNotificationSound();
            const sender = allUsersRef.current.find(
              (u) => u.id === msg.senderId
            );
            const senderName = sender ? sender.name : "好友";
            const title = `來自 ${senderName} 的新訊息`;
            void deliverPushNotification(
              title,
              msg.content || "傳送了一則新訊息",
              sender?.avatar || "/favicon.ico"
            );
          } catch {
            // ignore notification errors silently
          }
        });
        globalChatNotifsSeededRef.current = true;
      }
    );

    return () => {
      unsubGlobalChat();
    };
  }, [
    isLoggedIn,
    authReady,
    firebaseUser?.uid,
    firebaseUser?.emailVerified,
    user.id,
    user.isGuest,
    pendingLoginVerification,
  ]);

  // Real-time Cloud Firestore Subscriptions (gated on authenticated & verified Firebase session)
  useEffect(() => {
    if (!isLoggedIn || !authReady || !firebaseUser || !firebaseUser.emailVerified) {
      setIsPostsLoading(false);
      setHasLoadedTermsConfig(false);
      setHasLoadedCloudUsers(false);
      return;
    }

    setIsPostsLoading(true);

    const unsubPosts = subscribePosts((cloudPosts) => {
      if (cloudPosts) {
        setPosts(cloudPosts);
        localStorage.setItem("ualbber_posts", JSON.stringify(cloudPosts));
      }
      setIsPostsLoading(false);
    }, user.id);

    const unsubComments = subscribeComments((cloudComments) => {
      setComments((prevComments) => {
        const now = Date.now();
        // Prune expired pending optimistic local comments (> 15s) or ones already echoed by Firestore
        const cloudMap = new Map<string, Comment>();
        (cloudComments || []).forEach((c) => {
          if (c && c.id) {
            cloudMap.set(c.id, c);
            pendingLocalCommentIdsRef.current.delete(c.id);
          }
        });

        pendingLocalCommentIdsRef.current.forEach((addedAt, cid) => {
          if (now - addedAt > 15000) {
            pendingLocalCommentIdsRef.current.delete(cid);
          }
        });

        // Keep only Firestore-authoritative comments plus fresh pending local comments not yet in snapshot
        const mergedMap = new Map<string, Comment>(cloudMap);
        (prevComments || []).forEach((c) => {
          if (c && c.id && !mergedMap.has(c.id) && pendingLocalCommentIdsRef.current.has(c.id)) {
            mergedMap.set(c.id, c);
          }
        });

        const merged = Array.from(mergedMap.values()).sort(
          (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        );
        return merged;
      });
    });

    const unsubUsers = subscribeAllUsers((cloudUsers) => {
      const uniqueUserMap = new Map<string, User>();
      uniqueUserMap.set("ualbber.ai", UALBBER_AI_USER);

      const hasCloudList = Array.isArray(cloudUsers) && cloudUsers.length > 0;
      if (hasCloudList) {
        // Cloud Firestore is the authoritative source of truth — never resurrect deleted users from localStorage
        setHasLoadedCloudUsers(true);
        cloudUsers.forEach((u) => {
          if (!u) return;
          if (u.id) {
            uniqueUserMap.set(u.id, {
              ...u,
              isMuted: u.isMuted,
              muteReason: u.muteReason,
              mutedUntil: u.mutedUntil,
              isBanned: u.isBanned,
              banReason: u.banReason,
              bannedUntil: u.bannedUntil,
              unbanAppeal: u.unbanAppeal,
              acceptedTermsVersion: u.acceptedTermsVersion,
              acceptedTermsAt: u.acceptedTermsAt,
            });
          }
        });
      } else {
        // Offline / empty fallback only
        const rawLoc = localStorage.getItem("ualbber_registered_users");
        const parsed = safeJsonParse<User[]>(rawLoc, []);
        if (Array.isArray(parsed)) {
          parsed.forEach((u) => {
            if (!u || !u.id) return;
            uniqueUserMap.set(u.id, u);
          });
        }
      }

      const deduplicatedUsers: User[] = [];
      const seenUserIds = new Set<string>();
      uniqueUserMap.forEach((u) => {
        if (u && u.id && !seenUserIds.has(u.id) && !checkIsGuest(u)) {
          seenUserIds.add(u.id);
          deduplicatedUsers.push(u);
        }
      });

      setAllUsers(deduplicatedUsers);
      if (hasCloudList) {
        try {
          const sanitizedCache = deduplicatedUsers.map(({ password: _pw, ...rest }) => rest);
          localStorage.setItem("ualbber_registered_users", JSON.stringify(sanitizedCache));
        } catch {
          // ignore storage errors
        }
      }

      // Sync active user profile from cloud if changed (side effects scheduled cleanly outside updater)
      let pendingSelfHealedUser: User | null = null;
      let pendingCachedUser: User | null = null;
      let shouldForceLogout = false;

      setUser((prev) => {
        if (!prev || !prev.id || !cloudUsers || cloudUsers.length === 0) {
          return prev;
        }
        const matchedCloudUser =
          cloudUsers.find((u) => u && u.id === prev.id) ||
          cloudUsers.find(
            (u) =>
              u &&
              u.email &&
              prev.email &&
              u.email.toLowerCase() === prev.email.toLowerCase()
          );
        if (!matchedCloudUser) return prev;

        // Detect remote device kick / session revocation
        if (!prev.isGuest && isCurrentSessionRevoked(matchedCloudUser) && !isHandlingForcedLogoutRef.current) {
          isHandlingForcedLogoutRef.current = true;
          shouldForceLogout = true;
          return prev;
        }

        // Prune deleted users and self-heal valid friendships from cloudUsers
        const hasOtherCloudUsers = cloudUsers.some((u) => u && u.id && u.id !== prev.id);
        const existingCloudUserIds = new Set(
          cloudUsers.filter((u) => u && u.id).map((u) => u.id)
        );
        existingCloudUserIds.add("ualbber_ai_bot");
        existingCloudUserIds.add("ualbber.ai");

        const isValidFriendId = (fid: string) => {
          if (!fid || fid === prev.id) return false;
          if (!hasOtherCloudUsers) return true;
          if (existingCloudUserIds.has(fid)) return true;
          const lower = fid.toLowerCase();
          return cloudUsers.some(
            (u) =>
              u &&
              ((u.username && u.username.toLowerCase() === lower) ||
                (u.email && u.email.toLowerCase() === lower))
          );
        };

        const nowMs = Date.now();
        recentlyRemovedFriendIdsRef.current.forEach((ts, fid) => {
          if (nowMs - ts > 30000) {
            recentlyRemovedFriendIdsRef.current.delete(fid);
          }
        });

        const friendsInOtherUsers = cloudUsers
          .filter(
            (u) =>
              u &&
              u.id !== prev.id &&
              !recentlyRemovedFriendIdsRef.current.has(u.id) &&
              u.friends?.includes(prev.id)
          )
          .map((u) => u.id);

        const cloudFriendsFiltered = (matchedCloudUser.friends || []).filter(
          (fid) => !recentlyRemovedFriendIdsRef.current.has(fid)
        );
        const mergedFriends = Array.from(
          new Set([
            ...cloudFriendsFiltered,
            ...friendsInOtherUsers,
          ])
        ).filter(isValidFriendId);

        const prevFriendsStr = stableJsonStringify(prev.friends || []);
        const newFriendsStr = stableJsonStringify(mergedFriends);
        const cloudFriendsStr = stableJsonStringify(matchedCloudUser.friends || []);
        const prevSentStr = stableJsonStringify(prev.sentFriendRequests || []);
        const cloudSentStr = stableJsonStringify(matchedCloudUser.sentFriendRequests || []);
        const prevRecStr = stableJsonStringify(prev.receivedFriendRequests || []);
        const cloudRecStr = stableJsonStringify(matchedCloudUser.receivedFriendRequests || []);
        const prevSessionsStr = stableJsonStringify(prev.securitySessions || []);
        const cloudSessionsStr = stableJsonStringify(matchedCloudUser.securitySessions || []);
        const prevRevokedStr = stableJsonStringify(prev.revokedSessionIds || []);
        const cloudRevokedStr = stableJsonStringify(matchedCloudUser.revokedSessionIds || []);
        const prevBlockedStr = stableJsonStringify(prev.blockedUserIds || []);
        const cloudBlockedStr = stableJsonStringify(matchedCloudUser.blockedUserIds || []);
        const prevTrustedStr = stableJsonStringify(prev.trustedDevices || []);
        const cloudTrustedStr = stableJsonStringify(matchedCloudUser.trustedDevices || []);
        const prevKnownStr = stableJsonStringify(prev.knownDeviceIds || []);
        const cloudKnownStr = stableJsonStringify(matchedCloudUser.knownDeviceIds || []);

        const hasDiff =
          prev.name !== matchedCloudUser.name ||
          prev.avatar !== matchedCloudUser.avatar ||
          (prev.banner || "") !== (matchedCloudUser.banner || "") ||
          prev.username !== matchedCloudUser.username ||
          prev.bio !== matchedCloudUser.bio ||
          prev.birthDate !== matchedCloudUser.birthDate ||
          Boolean(prev.isPlus) !== Boolean(matchedCloudUser.isPlus) ||
          (prev.planTier || "free") !== (matchedCloudUser.planTier || "free") ||
          Boolean(prev.isVerifiedOfficial) !== Boolean(matchedCloudUser.isVerifiedOfficial) ||
          (prev.verifiedAt || "") !== (matchedCloudUser.verifiedAt || "") ||
          (prev.avatarFrame || "default") !== (matchedCloudUser.avatarFrame || "default") ||
          (prev.profileThemeColor || "emerald") !== (matchedCloudUser.profileThemeColor || "emerald") ||
          (prev.creatorTag || "") !== (matchedCloudUser.creatorTag || "") ||
          prev.plusPlan !== matchedCloudUser.plusPlan ||
          Boolean(prev.isAdmin) !== Boolean(matchedCloudUser.isAdmin) ||
          Boolean(prev.isMuted) !== Boolean(matchedCloudUser.isMuted) ||
          (prev.muteReason || "") !== (matchedCloudUser.muteReason || "") ||
          (prev.mutedUntil || "") !== (matchedCloudUser.mutedUntil || "") ||
          Boolean(prev.isBanned) !== Boolean(matchedCloudUser.isBanned) ||
          (prev.banReason || "") !== (matchedCloudUser.banReason || "") ||
          (prev.bannedUntil || "") !== (matchedCloudUser.bannedUntil || "") ||
          stableJsonStringify(prev.unbanAppeal || null) !== stableJsonStringify(matchedCloudUser.unbanAppeal || null) ||
          stableJsonStringify(prev.blockHistory || []) !== stableJsonStringify(matchedCloudUser.blockHistory || []) ||
          prev.loginAlertEnabled !== matchedCloudUser.loginAlertEnabled ||
          Boolean(prev.device2faEnabled) !== Boolean(matchedCloudUser.device2faEnabled) ||
          Boolean(prev.email2faEnabled) !== Boolean(matchedCloudUser.email2faEnabled) ||
          Boolean(prev.hasCompletedAccountSetup) !== Boolean(matchedCloudUser.hasCompletedAccountSetup) ||
          prev.sessionRevokedBefore !== matchedCloudUser.sessionRevokedBefore ||
          prev.aiUsageDate !== matchedCloudUser.aiUsageDate ||
          (prev.aiUsageCount || 0) !== (matchedCloudUser.aiUsageCount || 0) ||
          (prev.acceptedTermsVersion || 0) !== (matchedCloudUser.acceptedTermsVersion || 0) ||
          (prev.acceptedTermsAt || "") !== (matchedCloudUser.acceptedTermsAt || "") ||
          prevFriendsStr !== newFriendsStr ||
          prevSentStr !== cloudSentStr ||
          prevRecStr !== cloudRecStr ||
          prevSessionsStr !== cloudSessionsStr ||
          prevRevokedStr !== cloudRevokedStr ||
          prevBlockedStr !== cloudBlockedStr ||
          prevTrustedStr !== cloudTrustedStr ||
          prevKnownStr !== cloudKnownStr;

        if (hasDiff) {
          const localP = personalizationRef.current;
          const cloudP = matchedCloudUser.personalization
            ? normalizePersonalization(matchedCloudUser.personalization)
            : null;
          const mergedPersonalization =
            cloudP && new Date(cloudP.updatedAt).getTime() > new Date(localP.updatedAt).getTime()
              ? cloudP
              : localP;
          const merged: User = {
            ...prev,
            ...matchedCloudUser,
            isMuted: matchedCloudUser.isMuted,
            muteReason: matchedCloudUser.muteReason,
            mutedUntil: matchedCloudUser.mutedUntil,
            isBanned: matchedCloudUser.isBanned,
            banReason: matchedCloudUser.banReason,
            bannedUntil: matchedCloudUser.bannedUntil,
            unbanAppeal: matchedCloudUser.unbanAppeal,
            acceptedTermsVersion: matchedCloudUser.acceptedTermsVersion,
            acceptedTermsAt: matchedCloudUser.acceptedTermsAt,
            friends: mergedFriends,
            personalization: mergedPersonalization,
          };
          pendingCachedUser = merged;
          if (newFriendsStr !== cloudFriendsStr) {
            pendingSelfHealedUser = merged;
          } else {
            skipNextUserFirestoreSyncRef.current = true;
          }
          return merged;
        }
        return prev;
      });

      if (shouldForceLogout) {
        rotateCurrentSessionId();
        window.setTimeout(() => {
          signOut(auth).catch(() => {});
          resetSessionClientState();
          showToast("此裝置的登入工作階段已從其他裝置被遠端登出，請重新登入。", "warning", 6000);
          isHandlingForcedLogoutRef.current = false;
        }, 50);
        return;
      }

      if (pendingCachedUser) {
        try {
          localStorage.setItem("ualbber_user", JSON.stringify(pendingCachedUser));
        } catch {
          // ignore storage errors
        }
      }
      if (pendingSelfHealedUser) {
        void saveUserToFirestore(pendingSelfHealedUser);
      }
    }, { currentUserId: user.id, isAdmin: isAdminUser });

    const unsubFeedbacks = subscribeAllFeedback((cloudFeedbacks) => {
      if (cloudFeedbacks) {
        setFeedbacks(cloudFeedbacks);
      }
    }, user.id, isAdminUser);

    const unsubPages = subscribePages((cloudPages) => {
      if (cloudPages) {
        setPages(cloudPages);
        try {
          localStorage.setItem("ualbber_pages", JSON.stringify(cloudPages));
        } catch (e) {
          console.error("Failed to cache pages:", e);
        }
      }
    });

    const unsubMembership = subscribeMembershipConfig((cfg) => {
      if (cfg) {
        setMembershipConfig(cfg);
        try {
          localStorage.setItem("ualbber_membership_config", JSON.stringify(cfg));
        } catch {
          // ignore
        }
      }
    });

    const unsubTerms = subscribeTermsConfig((cfg) => {
      if (cfg) {
        setTermsConfig(cfg);
        saveCachedTermsConfig(cfg);
        setHasLoadedTermsConfig(true);
      }
    });

    const unsubDrafts = subscribePostDrafts(user.id, (items) => {
      setPostDrafts(items);
    });

    const unsubPlanApps = subscribePlanApplications(
      (apps) => setPlanApplications(apps),
      { userId: user.id, isAdmin: isAdminUser }
    );

    return () => {
      unsubPosts();
      unsubComments();
      unsubUsers();
      unsubFeedbacks();
      unsubPages();
      unsubMembership();
      unsubTerms();
      unsubDrafts();
      unsubPlanApps();
    };
  }, [isLoggedIn, authReady, firebaseUser?.uid, firebaseUser?.emailVerified, user.id, isAdminUser]);

  // 檢查是否需提醒申請粉專（若使用者已建立、已申請、為管理成員或已關閉提醒則不彈出）
  useEffect(() => {
    if (!isLoggedIn || user.isGuest) return;
    const snoozeUntil = localStorage.getItem("ualbber_creator_invite_snooze_until");
    const isSnoozed = snoozeUntil && new Date(snoozeUntil).getTime() > Date.now();
    const hasLocalFlag = localStorage.getItem("ualbber_has_page_" + user.id) === "true";
    const hasMyPage = pages.some(
      (p) =>
        p.ownerId === user.id ||
        (p.ownerName && user.name && p.ownerName === user.name) ||
        p.members?.some((m) => m.userId === user.id)
    );
    if (isSnoozed || hasLocalFlag || hasMyPage) {
      setShowCreatorInviteModal(false);
    }
  }, [isLoggedIn, user.id, user.name, user.isGuest, pages]);

  const isNotifAdmin = isAdminUser;

  useEffect(() => {
    if (!isLoggedIn || !user.id || !authReady || !firebaseUser || !firebaseUser.emailVerified) return;

    const unsubNotifs = subscribeNotifications(
      user.id,
      (cloudNotifs) => {
        setNotifications(cloudNotifs || []);
      },
      isNotifAdmin
    );

    return () => {
      unsubNotifs();
    };
  }, [isLoggedIn, user.id, isNotifAdmin, authReady, firebaseUser?.uid, firebaseUser?.emailVerified]);

  // Intro Animation State (Skip if returning from a Firebase passwordless email sign-in link)
  const [showIntro, setShowIntro] = useState(() => {
    try {
      return !isSignInWithEmailLink(auth, window.location.href);
    } catch {
      return true;
    }
  });

  // 每次使用者進入網站時自動檢查登出影片是否預載於本地 IndexedDB，若未預載則自動下載
  useEffect(() => {
    checkAndPreloadLogoutVideo();
  }, []);

  // Loading state for async actions & data synchronization
  const [isActionLoading, setIsActionLoading] = useState(false);
  const [actionLoadingText, setActionLoadingText] = useState("ualbber 雲端資料處理中...");

  // Handle Birth Date & Time Limit Registration prompt
  const handleSaveBirthDate = (birthDate: string, timeLimitMinutes?: number) => {
    setIsActionLoading(true);
    setActionLoadingText("正在儲存個人健康年齡與時限設定...");

    const prev = userRef.current;
    const prevLegacy = prev.timeLimit as (TimeLimitConfig & {
      usedMinutesToday?: number;
      lastResetTimestamp?: string;
    }) | undefined;
    const newTimeLimit: TimeLimitConfig | undefined = timeLimitMinutes
      ? {
          enabled: true,
          limitMinutes: timeLimitMinutes,
          cycle: prev.timeLimit?.cycle || "1d",
          usedMinutes: prev.timeLimit?.usedMinutes ?? prevLegacy?.usedMinutesToday ?? 0,
          cycleStartTime:
            prev.timeLimit?.cycleStartTime ||
            prevLegacy?.lastResetTimestamp ||
            new Date().toISOString(),
        }
      : prev.timeLimit;

    const updatedUser: User = {
      ...prev,
      birthDate,
      hasCompletedBirthDatePrompt: true,
      timeLimit: newTimeLimit,
    };

    skipNextUserFirestoreSyncRef.current = true;
    setUser(updatedUser);
    try {
      localStorage.setItem("ualbber_user", JSON.stringify(updatedUser));
    } catch {
      // ignore storage errors
    }
    void saveUserToFirestore(updatedUser);

    setTimeout(() => {
      setIsActionLoading(false);
      setIsBirthDateModalOpen(false);
    }, 500);
  };

  const handleUpdateBio = (newBio: string) => {
    setUser((prev) => ({
      ...prev,
      bio: newBio,
    }));
  };

  const resetSessionClientState = () => {
    if (personalizationSyncTimerRef.current) {
      clearTimeout(personalizationSyncTimerRef.current);
      personalizationSyncTimerRef.current = null;
    }
    registeredSessionSyncRef.current = null;
    pendingLocalCommentIdsRef.current.clear();
    recentlyRemovedFriendIdsRef.current.clear();
    processedEndedPollIdsRef.current.clear();

    const keysToClear = [
      "ualbber_user",
      "ualbber_is_logged_in",
      "ualbber_posts",
      "ualbber_comments",
      "ualbber_notifications",
      "ualbber_pages",
      "ualbber_blocked_user_ids",
      "ualbber_registered_users",
      "ualbber_last_personalization_uid",
      "happi_user",
      "happi_is_logged_in",
      "happi_posts",
      "happi_comments",
      "happi_notifications",
      "happi_pages",
      "happi_blocked_user_ids",
      "happi_registered_users",
    ];
    for (const k of keysToClear) {
      try {
        localStorage.removeItem(k);
      } catch {
        // ignore storage errors
      }
    }

    setPendingLoginVerification(null);
    setIncomingDeviceRequests([]);
    setUser({ ...INITIAL_USER, hasCompletedBirthDatePrompt: true });
    setPosts(INITIAL_POSTS);
    setComments(INITIAL_COMMENTS);
    setNotifications(INITIAL_NOTIFICATIONS);
    setAllUsers([UALBBER_AI_USER]);
    setFeedbacks([]);
    setPages([]);
    setPostDrafts([]);
    setPlanApplications([]);
    setBlockedUserIds([]);
    setPersonalization(createDefaultPersonalization(true));
    setViewingProfileUserId(null);
    setActivePageDetailId(null);
    setEditingPost(null);
    setEditingDraft(null);
    setQuotedPostForCreate(null);
    setIsCreatePostPageOpen(false);
    setIsChatOpen(false);
    setIsStudioOpen(false);
    setReportModalTarget(null);
    setSelectedHashtagFilter(null);
    setFocusedPostId(null);
    setActiveTab("home");
    setIsLoggedIn(false);
    setHasLoadedTermsConfig(false);
    setHasLoadedCloudUsers(false);
    setIsBirthDateModalOpen(false);
    setShowExhaustedModal(false);
    setHasNotified10Min(false);
    setHasNotifiedExhausted(false);
  };

  const handleLogout = () => {
    const logoutUserId = user?.id;
    const logoutIsGuest = Boolean(user?.isGuest);
    const logoutSessionId = getCurrentSessionId();
    const logoutDeviceId = getOrCreateDeviceId();
    setPendingLogoutAction(() => async () => {
      if (logoutUserId && !logoutIsGuest) {
        await Promise.race([
          Promise.allSettled([
            setUserOfflineRtdb(logoutUserId, logoutSessionId),
            markTrustedDeviceOfflineRtdb(
              logoutUserId,
              logoutDeviceId,
              logoutSessionId
            ),
          ]),
          new Promise<void>((resolve) => window.setTimeout(resolve, 1500)),
        ]);
      }
      rotateCurrentSessionId();
      signOut(auth).catch(() => {});
      resetSessionClientState();
    });
    // 1. 先跳出告別影片 Modal
    setIsLogoutGoodbyeModalOpen(true);
  };

  // Account Security & Membership Handlers
  const registerSessionForUser = useCallback((targetUser: User, sendAlertIfNew: boolean): User => {
    if (!targetUser?.id || targetUser.isGuest) return targetUser;
    const deviceId = getOrCreateDeviceId();
    const providerId = auth.currentUser?.providerData?.[0]?.providerId || "";
    const loginMethod: "google" | "email" | "other" =
      providerId === "google.com" || targetUser.id.startsWith("google_")
        ? "google"
        : targetUser.email
        ? "email"
        : "other";
    const session = buildCurrentSecuritySession(loginMethod);
    const knownDevices = Array.isArray(targetUser.knownDeviceIds) ? targetUser.knownDeviceIds : [];
    const isUnseenDevice = !knownDevices.includes(deviceId);

    if (
      sendAlertIfNew &&
      isUnseenDevice &&
      targetUser.loginAlertEnabled !== false &&
      targetUser.email
    ) {
      const env = detectDeviceEnvironment();
      void getAuthHeaders(true).then((authHeaders) =>
        fetch("/api/security/login-alert", {
          method: "POST",
          headers: authHeaders,
          body: JSON.stringify({
            email: targetUser.email,
            userName: targetUser.name || targetUser.username || "ualbber 用戶",
            deviceLabel: env.deviceLabel,
            loginMethod,
            loginTime: new Date().toISOString(),
          }),
        })
      ).catch((err) => console.warn("Login alert email warning:", err));
    }

    // Replace any prior session from the same device (by sessionId or deviceId) to avoid duplicates
    const rawExistingSessions = Array.isArray(targetUser.securitySessions)
      ? targetUser.securitySessions
      : [];
    const existingSessions = deduplicateSecuritySessions(
      rawExistingSessions.filter((s) => !isSameDeviceSession(s, session))
    );

    const nextKnownDevices = knownDevices.includes(deviceId)
      ? knownDevices
      : [...knownDevices, deviceId];
    const nextRevokedIds = (targetUser.revokedSessionIds || []).filter(
      (id) => id !== session.id
    );

    return {
      ...targetUser,
      loginAlertEnabled: targetUser.loginAlertEnabled ?? true,
      securitySessions: [session, ...existingSessions].slice(0, 15),
      knownDeviceIds: nextKnownDevices,
      revokedSessionIds: nextRevokedIds,
    };
  }, []);

  // Ensure current authenticated session is registered, tagged with IP, and deduplicated
  useEffect(() => {
    if (!isLoggedIn || !authReady || !firebaseUser?.emailVerified || !user?.id || user.isGuest) {
      return;
    }
    const sid = getCurrentSessionId();
    const key = `${user.id}:${sid}`;
    if (registeredSessionSyncRef.current === key) return;
    registeredSessionSyncRef.current = key;

    let cancelled = false;
    void (async () => {
      const net = await fetchClientNetworkInfo();
      if (cancelled) return;
      const currentIp = net.ip;

      const prev = userRef.current;
      if (!prev || prev.id !== user.id || prev.isGuest) return;
      const prevSessions = Array.isArray(prev.securitySessions)
        ? prev.securitySessions
        : [];
      const existingCur = prevSessions.find((s) => s.id === sid);
      const providerId = auth.currentUser?.providerData?.[0]?.providerId || "";
      const loginMethod: "google" | "email" | "other" =
        providerId === "google.com" || prev.id.startsWith("google_")
          ? "google"
          : prev.email
          ? "email"
          : "other";

      const currentSess = existingCur
        ? {
            ...existingCur,
            ...(currentIp ? { ip: currentIp } : {}),
            lastActiveAt: new Date().toISOString(),
          }
        : buildCurrentSecuritySession(loginMethod, false, currentIp);

      const dedupedOthers = deduplicateSecuritySessions(
        prevSessions.filter((s) => !isSameDeviceSession(s, currentSess))
      );
      const nextSessions = [currentSess, ...dedupedOthers].slice(0, 15);
      const nextTrusted = Array.isArray(prev.trustedDevices)
        ? deduplicateTrustedDevices(
            prev.trustedDevices.map((d) =>
              d.id === currentSess.deviceId && currentIp && !d.ip
                ? { ...d, ip: currentIp }
                : d
            )
          )
        : prev.trustedDevices;

      const changed =
        !existingCur ||
        Boolean(currentIp && existingCur.ip !== currentIp) ||
        nextSessions.length !== prevSessions.length ||
        stableJsonStringify(nextTrusted || []) !==
          stableJsonStringify(prev.trustedDevices || []);

      if (!changed) return;

      const updated: User = {
        ...prev,
        securitySessions: nextSessions,
        ...(nextTrusted ? { trustedDevices: nextTrusted } : {}),
      };
      localStorage.setItem("ualbber_user", JSON.stringify(updated));
      skipNextUserFirestoreSyncRef.current = true;
      setUser(updated);
      void saveUserToFirestore(updated);
    })();

    return () => {
      cancelled = true;
    };
  }, [isLoggedIn, authReady, firebaseUser?.emailVerified, user.id, user.isGuest]);

  const handleUpdateLoginAlert = async (enabled: boolean) => {
    const updatedUser: User = { ...user, loginAlertEnabled: enabled };
    skipNextUserFirestoreSyncRef.current = true;
    setUser(updatedUser);
    setAllUsers((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
    localStorage.setItem("ualbber_user", JSON.stringify(updatedUser));
    await saveUserToFirestore(updatedUser);
  };

  const handleRevokeSession = async (sessionId: string) => {
    const revokedSess = (user.securitySessions || []).find((s) => s.id === sessionId);
    const nextSessions = (user.securitySessions || []).filter((s) => s.id !== sessionId);
    const nextRevoked = Array.from(new Set([...(user.revokedSessionIds || []), sessionId]));
    const updatedUser: User = {
      ...user,
      securitySessions: nextSessions,
      revokedSessionIds: nextRevoked,
    };
    skipNextUserFirestoreSyncRef.current = true;
    setUser(updatedUser);
    setAllUsers((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
    localStorage.setItem("ualbber_user", JSON.stringify(updatedUser));
    if (revokedSess?.deviceId && !user.isGuest) {
      void markTrustedDeviceOfflineRtdb(user.id, revokedSess.deviceId, sessionId);
    }
    await saveUserToFirestore(updatedUser);
  };

  const handleRevokeOtherSessions = async () => {
    const currentSid = getCurrentSessionId();
    const otherSessions = (user.securitySessions || []).filter((s) => s.id !== currentSid);
    const keptSessions = (user.securitySessions || []).filter((s) => s.id === currentSid);
    const providerId = auth.currentUser?.providerData?.[0]?.providerId || "";
    const method: "google" | "email" | "other" =
      providerId === "google.com" || user.id.startsWith("google_")
        ? "google"
        : user.email
        ? "email"
        : "other";
    const updatedUser: User = {
      ...user,
      securitySessions: keptSessions.length > 0 ? keptSessions : [buildCurrentSecuritySession(method)],
      sessionRevokedBefore: new Date().toISOString(),
    };
    skipNextUserFirestoreSyncRef.current = true;
    setUser(updatedUser);
    setAllUsers((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
    localStorage.setItem("ualbber_user", JSON.stringify(updatedUser));
    if (!user.isGuest) {
      const currentDevId = getOrCreateDeviceId();
      for (const s of otherSessions) {
        if (s.deviceId && s.deviceId !== currentDevId) {
          void markTrustedDeviceOfflineRtdb(user.id, s.deviceId, s.id);
        }
      }
    }
    await saveUserToFirestore(updatedUser);
  };

  const handleUpdateUserSecurity = async (patch: Partial<User>) => {
    const updatedUser: User = { ...user, ...patch };
    skipNextUserFirestoreSyncRef.current = true;
    setUser(updatedUser);
    setAllUsers((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
    localStorage.setItem("ualbber_user", JSON.stringify(updatedUser));
    await saveUserToFirestore(updatedUser);
  };

  // Realtime Database listener for incoming trusted-device approval prompts
  useEffect(() => {
    if (
      !isLoggedIn ||
      !authReady ||
      !firebaseUser?.emailVerified ||
      !user?.id ||
      user.isGuest ||
      pendingLoginVerification
    ) {
      setIncomingDeviceRequests((prev) => (prev.length === 0 ? prev : []));
      return;
    }

    const currentDeviceId = getOrCreateDeviceId();
    const isTrustedApprover =
      (user.trustedDevices || []).some((d) => d.id === currentDeviceId) ||
      (Boolean(user.device2faEnabled) &&
        (user.trustedDevices?.length ?? 0) === 0 &&
        (user.knownDeviceIds || []).includes(currentDeviceId));

    if (!isTrustedApprover) {
      setIncomingDeviceRequests((prev) => (prev.length === 0 ? prev : []));
      return;
    }

    const unsub = subscribeIncomingDeviceApprovals(
      user.id,
      currentDeviceId,
      (requests) => {
        setIncomingDeviceRequests(requests);
      },
      (err) => {
        console.warn("Incoming device approvals listener error:", err);
      }
    );

    return () => {
      unsub();
    };
  }, [
    isLoggedIn,
    authReady,
    firebaseUser?.emailVerified,
    user?.id,
    user?.isGuest,
    user?.trustedDevices,
    user?.device2faEnabled,
    user?.knownDeviceIds,
    pendingLoginVerification,
  ]);

  // Handle incoming URL deep-linking for posts (?postId=... or #post-...)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const postIdParam = params.get("postId") || params.get("post");
      if (postIdParam) {
        setFocusedPostId(postIdParam);
        setActiveTab("home");
        window.history.replaceState({}, document.title, window.location.pathname);
      } else if (window.location.hash) {
        const hash = window.location.hash.replace("#", "");
        if (hash.startsWith("post-")) {
          const id = hash.replace("post-", "");
          setFocusedPostId(id);
          setActiveTab("home");
        }
      }
    } catch {}
  }, []);
  useEffect(() => {
    if (!authReady || !firebaseUser || handledSensitiveLinkRef.current) return;
    let params: URLSearchParams;
    try {
      params = new URLSearchParams(window.location.search);
    } catch {
      return;
    }
    const actionParam = params.get("sensitiveVerify") as SensitiveVerifyActionType | null;
    if (!actionParam) return;
    if (
      ![
        "delete_account",
        "disable_2fa",
        "revoke_other_sessions",
        "setup_email_2fa",
        "login_email_2fa",
      ].includes(actionParam)
    ) {
      return;
    }
    if (!isSignInWithEmailLink(auth, window.location.href)) return;

    handledSensitiveLinkRef.current = true;
    const currentHref = window.location.href;
    const pending = getPendingSensitiveVerify();
    const verifyEmail = (pending?.email || firebaseUser.email || user?.email || "")
      .trim()
      .toLowerCase();

    window.history.replaceState({}, document.title, window.location.pathname);

    if (!verifyEmail) {
      clearPendingSensitiveVerify();
      setSensitiveVerifyNotice({
        tone: "rose",
        message: "無法辨識驗證信箱，請重新開啟安全驗證流程。",
      });
      return;
    }

    void (async () => {
      try {
        const credential = EmailAuthProvider.credentialWithLink(
          verifyEmail,
          currentHref
        );
        await reauthenticateWithCredential(firebaseUser, credential);
        clearPendingSensitiveVerify();
        broadcastSensitiveVerifiedEvent(actionParam, verifyEmail);

        if (actionParam === "setup_email_2fa" || actionParam === "login_email_2fa") {
          setSensitiveVerifyNotice({
            tone: "emerald",
            message: "已完成官方無密碼信箱驗證！您可以關閉此分頁或回到原視窗繼續。",
          });
        } else if (actionParam === "revoke_other_sessions") {
          await handleRevokeOtherSessions();
          setSensitiveVerifyNotice({
            tone: "emerald",
            message: "已完成無密碼信箱驗證，並成功登出所有其他裝置！",
          });
        } else if (actionParam === "disable_2fa") {
          const enrolled = multiFactor(firebaseUser).enrolledFactors;
          for (const factor of enrolled) {
            await multiFactor(firebaseUser).unenroll(factor);
          }
          await handleUpdateUserSecurity({
            device2faEnabled: false,
            email2faEnabled: false,
            trustedDevices: [],
          });
          setSensitiveVerifyNotice({
            tone: "emerald",
            message: "已完成無密碼信箱驗證，並成功停用兩步驟驗證。",
          });
        } else if (actionParam === "delete_account") {
          setPendingDeleteConfirmModal(true);
        }
      } catch (err: any) {
        clearPendingSensitiveVerify();
        setSensitiveVerifyNotice({
          tone: "rose",
          message: formatFirebaseEmailLinkError(err),
        });
      }
    })();
  }, [authReady, firebaseUser, user?.email]);

  const handleToggleMembership = async (enabled: boolean) => {
    const nextCfg: MembershipConfig = {
      id: "membership",
      membershipEnabled: enabled,
      updatedAt: new Date().toISOString(),
      updatedBy: user.id,
    };
    setMembershipConfig(nextCfg);
    localStorage.setItem("ualbber_membership_config", JSON.stringify(nextCfg));
    if (!enabled && activeTab === "plan") {
      setActiveTab("home");
    }
    await saveMembershipConfigToFirestore(nextCfg);
  };

  const handleSaveTermsConfig = async (
    nextConfig: TermsConfig,
    options: { sendBroadcastNotification: boolean }
  ) => {
    await saveTermsConfigToFirestore(nextConfig);
    setTermsConfig(nextConfig);
    saveCachedTermsConfig(nextConfig);

    // Auto-record acceptance for the publishing admin so they aren't blocked right after saving
    const nowIso = new Date().toISOString();
    const updatedAdmin: User = {
      ...user,
      acceptedTermsVersion: nextConfig.version,
      acceptedTermsAt: nowIso,
    };
    skipNextUserFirestoreSyncRef.current = true;
    setUser(updatedAdmin);
    setAllUsers((prev) => prev.map((u) => (u.id === updatedAdmin.id ? updatedAdmin : u)));
    try {
      localStorage.setItem("ualbber_user", JSON.stringify(updatedAdmin));
    } catch {
      // ignore storage errors
    }
    await saveUserToFirestore(updatedAdmin);

    if (options.sendBroadcastNotification) {
      const updatedNames = (nextConfig.updatedTerms || [])
        .map((k) => TERM_LABELS[k])
        .join("、");
      const broadcastNotif: Notification = {
        id: `notif_terms_v${nextConfig.version}_${Date.now()}`,
        userId: "all",
        type: "system",
        title: `條款更新通知：${updatedNames || "平台規範"}（v${nextConfig.version}）`,
        message: nextConfig.changeSummary
          ? `${nextConfig.changeSummary}。請前往條款頁面檢視最新內容。`
          : "平台已更新條款內容，請檢視並確認是否同意繼續使用。",
        createdAt: nowIso,
        read: false,
      };
      await saveNotificationToFirestore(broadcastNotif);
    }
  };

  const handleAcceptUpdatedTerms = async () => {
    if (!termsConfig || user.isGuest) return;
    setIsTermsAcceptSubmitting(true);
    try {
      const updatedUser: User = {
        ...user,
        acceptedTermsVersion: termsConfig.version,
        acceptedTermsAt: new Date().toISOString(),
      };
      skipNextUserFirestoreSyncRef.current = true;
      setUser(updatedUser);
      setAllUsers((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
      try {
        localStorage.setItem("ualbber_user", JSON.stringify(updatedUser));
      } catch {
        // ignore storage errors
      }
      await saveUserToFirestore(updatedUser);
      showToast("感謝您，已記錄您同意最新條款！", "success", 3000);
    } catch (err) {
      console.error("Accept updated terms failed:", err);
      showToast("儲存同意紀錄失敗，請稍後再試。", "error");
    } finally {
      setIsTermsAcceptSubmitting(false);
    }
  };

  const handleSubscribePlus = async (
    plan: "monthly" | "yearly" | "free",
    tierOverride?: PlanTier
  ) => {
    const targetTier: PlanTier =
      plan === "free" ? "free" : tierOverride || "plus";
    const isPaid = targetTier !== "free";
    const now = new Date();
    const days = plan === "yearly" ? 365 : 30;
    const expiresAt = new Date(
      now.getTime() + days * 24 * 60 * 60 * 1000
    ).toISOString();

    const updatedUser: User = {
      ...user,
      planTier: targetTier,
      isPlus: isPaid,
      plusPlan: isPaid ? plan : "free",
      plusSubscribedAt: isPaid ? now.toISOString() : user.plusSubscribedAt,
      plusExpiresAt: isPaid ? expiresAt : undefined,
      plusAutoRenew: isPaid ? true : false,
      plusCanceledAt: undefined,
      isVerifiedOfficial: targetTier === "max",
      verifiedAt:
        targetTier === "max"
          ? user.verifiedAt || now.toISOString()
          : user.verifiedAt,
    };
    if (!isPaid) {
      delete updatedUser.plusExpiresAt;
      delete updatedUser.plusCanceledAt;
    } else {
      delete updatedUser.plusCanceledAt;
    }
    skipNextUserFirestoreSyncRef.current = true;
    setUser(updatedUser);
    setAllUsers((prev) =>
      prev.map((u) => (u.id === updatedUser.id ? updatedUser : u))
    );
    localStorage.setItem("ualbber_user", JSON.stringify(updatedUser));
    await saveUserToFirestore(updatedUser);
  };

  const handleApplyPlan = async (payload: PlanApplicationPayload) => {
    const newApp: PlanApplication = {
      id: `pa_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      userId: user.id,
      userName: user.name || user.username || "會員",
      userHandle: user.username ? `@${user.username}` : undefined,
      requestedTier: payload.requestedTier,
      billingCycle: payload.billingCycle,
      orgName: payload.orgName,
      officialSite: payload.officialSite,
      contactInfo: payload.contactInfo,
      verificationNote: payload.verificationNote,
      antiImpersonationPriority: Boolean(payload.antiImpersonationPriority),
      status: "pending",
      createdAt: new Date().toISOString(),
    };
    await savePlanApplicationToFirestore(newApp);
    await saveNotificationToFirestore({
      id: `notif_pa_${Date.now()}`,
      userId: "admin",
      type: "system",
      title: payload.antiImpersonationPriority
        ? "收到防冒用優先認證申請"
        : `收到 ${PLAN_DEFINITIONS[payload.requestedTier].name} 申請`,
      message: `${newApp.userName} 申請開通 ${PLAN_DEFINITIONS[payload.requestedTier].name}（${
        payload.billingCycle === "yearly" ? "年制" : "月制"
      }），請前往後台「會員」分頁審核。`,
      createdAt: new Date().toISOString(),
      read: false,
    });
  };

  const handleAdminSetUserTier = async (targetUser: User, tier: PlanTier) => {
    const isPaid = tier !== "free";
    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + 30 * 24 * 60 * 60 * 1000
    ).toISOString();
    const updated: User = {
      ...targetUser,
      planTier: tier,
      isPlus: isPaid,
      plusPlan: isPaid ? targetUser.plusPlan || "monthly" : "free",
      plusSubscribedAt: isPaid
        ? targetUser.plusSubscribedAt || now.toISOString()
        : targetUser.plusSubscribedAt,
      plusExpiresAt: isPaid ? targetUser.plusExpiresAt || expiresAt : undefined,
      isVerifiedOfficial: tier === "max",
      verifiedAt:
        tier === "max"
          ? targetUser.verifiedAt || now.toISOString()
          : targetUser.verifiedAt,
    };
    if (!isPaid) {
      delete updated.plusExpiresAt;
    }
    await handleAdminUpdateUser(updated);
    if (updated.id === user.id) {
      setUser(updated);
      localStorage.setItem("ualbber_user", JSON.stringify(updated));
    }
    showToast(`已將 ${targetUser.name} 調整為 ${PLAN_DEFINITIONS[tier].name}。`, "success");
  };

  const handleAdminReviewPlanApplication = async (
    app: PlanApplication,
    status: "approved" | "rejected",
    note?: string
  ) => {
    await updatePlanApplicationStatusInFirestore(app.id, status, note);
    if (status === "approved") {
      const targetUser = allUsers.find((u) => u.id === app.userId);
      if (targetUser) {
        const now = new Date();
        const days = app.billingCycle === "yearly" ? 365 : 30;
        const updated: User = {
          ...targetUser,
          planTier: app.requestedTier,
          isPlus: true,
          plusPlan: app.billingCycle,
          plusSubscribedAt: now.toISOString(),
          plusExpiresAt: new Date(
            now.getTime() + days * 24 * 60 * 60 * 1000
          ).toISOString(),
          plusAutoRenew: true,
          isVerifiedOfficial: app.requestedTier === "max",
          verifiedAt:
            app.requestedTier === "max"
              ? targetUser.verifiedAt || now.toISOString()
              : targetUser.verifiedAt,
        };
        await handleAdminUpdateUser(updated);
      }
    }
    await saveNotificationToFirestore({
      id: `notif_par_${Date.now()}`,
      userId: app.userId,
      type: "system",
      title:
        status === "approved"
          ? `${PLAN_DEFINITIONS[app.requestedTier].name} 已開通`
          : "方案申請審核結果通知",
      message:
        status === "approved"
          ? `恭喜！您的「${PLAN_DEFINITIONS[app.requestedTier].name}」申請已通過審核，所有專屬權益已生效。`
          : `您的「${PLAN_DEFINITIONS[app.requestedTier].name}」申請暫未通過：${note || "請補充資料後重新提交。"}`,
      createdAt: new Date().toISOString(),
      read: false,
    });
    showToast(status === "approved" ? "已核准並開通會員權益！" : "已退回申請並通知使用者。", "success");
  };

  const handleSaveDraft = async (
    draftInput: Omit<PostDraft, "id" | "createdAt" | "updatedAt"> & { id?: string }
  ) => {
    const nowIso = new Date().toISOString();
    const existing = draftInput.id
      ? postDrafts.find((d) => d.id === draftInput.id)
      : undefined;
    const draft: PostDraft = {
      id: draftInput.id || `draft_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      authorId: user.id,
      content: draftInput.content,
      hashtags: draftInput.hashtags || [],
      imageUrl: draftInput.imageUrl,
      videoUrl: draftInput.videoUrl,
      visibility: draftInput.visibility || "public",
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };
    await savePostDraftToFirestore(draft);
    setEditingDraft(draft);
  };

  const handleDeleteDraft = async (draftId: string) => {
    await deletePostDraftFromFirestore(draftId);
    setPostDrafts((prev) => prev.filter((d) => d.id !== draftId));
    if (editingDraft?.id === draftId) setEditingDraft(null);
    showToast("草稿已刪除。", "info");
  };

  const handleTogglePinPost = async (postId: string) => {
    const limits = getPlanLimits(currentRealUser);
    const currentPinned = Array.isArray(currentRealUser.pinnedPostIds)
      ? currentRealUser.pinnedPostIds
      : [];
    let nextPinned: string[];
    if (currentPinned.includes(postId)) {
      nextPinned = currentPinned.filter((id) => id !== postId);
      showToast("已取消置頂。", "info");
    } else {
      if (limits.maxPinnedPosts <= 0) {
        showToast("升級至 ualbber plus 以上即可置頂貼文於個人主頁！", "warning");
        return;
      }
      if (currentPinned.length >= limits.maxPinnedPosts) {
        showToast(
          `目前方案（${limits.name}）最多可置頂 ${limits.maxPinnedPosts} 則貼文。`,
          "warning"
        );
        return;
      }
      nextPinned = [postId, ...currentPinned];
      showToast("已置頂於個人主頁！", "success");
    }
    const updatedUser: User = { ...currentRealUser, pinnedPostIds: nextPinned };
    skipNextUserFirestoreSyncRef.current = true;
    setUser(updatedUser);
    setAllUsers((prev) =>
      prev.map((u) => (u.id === updatedUser.id ? updatedUser : u))
    );
    localStorage.setItem("ualbber_user", JSON.stringify(updatedUser));
    await saveUserToFirestore(updatedUser);
  };

  const handleSaveCreatorSettings = async (updates: Partial<User>) => {
    const updatedUser: User = { ...currentRealUser, ...updates };
    skipNextUserFirestoreSyncRef.current = true;
    setUser(updatedUser);
    setAllUsers((prev) =>
      prev.map((u) => (u.id === updatedUser.id ? updatedUser : u))
    );
    localStorage.setItem("ualbber_user", JSON.stringify(updatedUser));
    await saveUserToFirestore(updatedUser);
  };

  const handleTogglePlusAutoRenew = async (autoRenew: boolean) => {
    const updatedUser: User = {
      ...user,
      plusAutoRenew: autoRenew,
      ...(autoRenew ? {} : { plusCanceledAt: new Date().toISOString() }),
    };
    if (autoRenew) {
      delete updatedUser.plusCanceledAt;
    }
    skipNextUserFirestoreSyncRef.current = true;
    setUser(updatedUser);
    setAllUsers((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
    localStorage.setItem("ualbber_user", JSON.stringify(updatedUser));
    await saveUserToFirestore(updatedUser);
  };

  const handleFinishGoodbyeModal = () => {
    setIsLogoutGoodbyeModalOpen(false);
    // 2. 告別動畫播放完畢，無縫啟動橫幅轉場（直接跳過進度條）
    setIsLogoutBlindsActive(true);
  };

  const handleDeleteAccount = async () => {
    setIsActionLoading(true);
    setActionLoadingText("正在安全刪除您的帳號、貼文與個人資料...");
    try {
      // 1. Delete user's posts, comments, owned fan pages, and notifications BEFORE removing user doc/auth
      const { deletedPostIds, deletedCommentIds, deletedPageIds } =
        await deleteUserContentFromFirestore(user, posts, comments, pages);

      const deletedPostIdSet = new Set(deletedPostIds);
      const deletedCommentIdSet = new Set(deletedCommentIds);
      const deletedPageIdSet = new Set(deletedPageIds);

      // 2. Delete user doc from Cloud Firestore
      if (user.id) {
        await deleteUserFromFirestore(user.id);
      }

      // 3. Delete user from Firebase Auth if currently logged in
      if (auth.currentUser) {
        try {
          await deleteUser(auth.currentUser);
        } catch (authErr) {
          console.warn("Firebase Auth user delete warning/error:", authErr);
        }
      }

      // 4. Clear user & content from React state and local caches
      const lowerUserId = (user.id || "").toLowerCase();
      const lowerUsername = (user.username || "").replace(/^@+/, "").trim().toLowerCase();
      const shouldRemoveId = (idVal: string) => {
        const clean = String(idVal || "").trim().toLowerCase();
        return (
          clean === lowerUserId ||
          (Boolean(lowerUsername) && (clean === lowerUsername || clean === `@${lowerUsername}`))
        );
      };

      const nextComments = comments
        .filter(
          (c) => !deletedCommentIdSet.has(c.id) && !deletedPostIdSet.has(c.postId)
        )
        .map((c) => {
          const nextLiked = (c.likedUserIds || []).filter((id) => !shouldRemoveId(id));
          const nextReactions: Record<string, ReactionType> = {};
          let reactionsChanged = false;
          Object.entries(c.reactions || {}).forEach(([k, v]) => {
            if (shouldRemoveId(k)) reactionsChanged = true;
            else nextReactions[k] = v as ReactionType;
          });
          if (nextLiked.length !== (c.likedUserIds || []).length || reactionsChanged) {
            return {
              ...c,
              likedUserIds: nextLiked,
              reactions: nextReactions,
              likes: Math.max(nextLiked.length, Object.keys(nextReactions).length),
            };
          }
          return c;
        });

      const remainingCommentCountMap = new Map<string, number>();
      nextComments.forEach((c) => {
        const key = String(c.postId).trim();
        remainingCommentCountMap.set(key, (remainingCommentCountMap.get(key) || 0) + 1);
      });

      setComments(nextComments);
      try {
        localStorage.setItem("ualbber_comments", JSON.stringify(nextComments));
      } catch {
        // ignore storage errors
      }

      setPosts((prev) => {
        const next = prev
          .filter(
            (p) =>
              !deletedPostIdSet.has(p.id) &&
              p.authorId !== user.id &&
              !(p.pageId && deletedPageIdSet.has(p.pageId))
          )
          .map((p) => {
            const nextTagged = p.imageTaggedUserIds?.filter((id) => !shouldRemoveId(id));
            const nextLiked = (p.likedUserIds || []).filter((id) => !shouldRemoveId(id));
            const nextSaved = (p.savedUserIds || []).filter((id) => !shouldRemoveId(id));
            const nextReactions: Record<string, ReactionType> = {};
            let reactionsChanged = false;
            Object.entries(p.reactions || {}).forEach(([k, v]) => {
              if (shouldRemoveId(k)) reactionsChanged = true;
              else nextReactions[k] = v as ReactionType;
            });
            const nextPoll = p.poll
              ? {
                  ...p.poll,
                  options: p.poll.options.map((opt) => {
                    const nextVotes = (opt.votedUserIds || []).filter((id) => !shouldRemoveId(id));
                    return nextVotes.length !== (opt.votedUserIds || []).length
                      ? { ...opt, votedUserIds: nextVotes, votes: nextVotes.length }
                      : opt;
                  }),
                }
              : p.poll;
            const nextCommentsCount = remainingCommentCountMap.get(String(p.id).trim()) || 0;
            return {
              ...p,
              ...(p.imageTaggedUserIds
                ? { imageTaggedUserIds: nextTagged && nextTagged.length > 0 ? nextTagged : undefined }
                : {}),
              likedUserIds: nextLiked,
              savedUserIds: nextSaved,
              reactions: nextReactions,
              likes: Math.max(nextLiked.length, Object.keys(nextReactions).length),
              ...(p.poll ? { poll: nextPoll } : {}),
              commentsCount: nextCommentsCount,
            };
          });
        try {
          localStorage.setItem("ualbber_posts", JSON.stringify(next));
        } catch {
          // ignore storage errors
        }
        return next;
      });
      setPages((prev) => {
        const next = prev
          .filter(
            (pg) => !deletedPageIdSet.has(pg.id) && pg.ownerId !== user.id
          )
          .map((pg) => {
            const nextFollowers = (pg.followers || []).filter((f) => !shouldRemoveId(f?.userId));
            const nextCheckIns: Record<string, string[]> = {};
            Object.entries(pg.checkIns || {}).forEach(([k, v]) => {
              if (!shouldRemoveId(k)) nextCheckIns[k] = v as string[];
            });
            return {
              ...pg,
              followers: nextFollowers,
              followerCount: nextFollowers.length,
              checkIns: nextCheckIns,
            };
          });
        try {
          localStorage.setItem("ualbber_pages", JSON.stringify(next));
        } catch {
          // ignore storage errors
        }
        return next;
      });
      setAllUsers((prev) => {
        const lowerUserId = (user.id || "").toLowerCase();
        const lowerUsername = (user.username || "").replace(/^@+/, "").trim().toLowerCase();
        const shouldRemove = (idVal: string) => {
          const clean = String(idVal || "").trim().toLowerCase();
          return (
            clean === lowerUserId ||
            (lowerUsername && (clean === lowerUsername || clean === `@${lowerUsername}`))
          );
        };
        return prev
          .filter((u) => u.id !== user.id)
          .map((u) => ({
            ...u,
            friends: (u.friends || []).filter((id) => !shouldRemove(id)),
            sentFriendRequests: (u.sentFriendRequests || []).filter((id) => !shouldRemove(id)),
            receivedFriendRequests: (u.receivedFriendRequests || []).filter((id) => !shouldRemove(id)),
          }));
      });
      setNotifications((prev) => prev.filter((n) => n.userId !== user.id));

      const savedUsers = localStorage.getItem("ualbber_registered_users");
      if (savedUsers) {
        const usersList = safeJsonParse<any[]>(savedUsers, []);
        if (Array.isArray(usersList)) {
          const filtered = usersList.filter(
            (u: any) => u && u.id !== user.id && u.username !== user.username && u.email !== user.email
          );
          localStorage.setItem("ualbber_registered_users", JSON.stringify(filtered));
        }
      }
    } catch (e) {
      console.error("Delete account error:", e);
    }
    handleLogout();
  };

  const creatorFameMap = useMemo(
    () => computeCreatorFameMap(posts, allUsers, pages),
    [posts, allUsers, pages]
  );

  const handleTogglePersonalization = (enabled: boolean) => {
    const next: PersonalizationProfile = {
      ...normalizePersonalization(personalizationRef.current),
      enabled,
      updatedAt: new Date().toISOString(),
    };
    if (personalizationSyncTimerRef.current) {
      clearTimeout(personalizationSyncTimerRef.current);
      personalizationSyncTimerRef.current = null;
    }
    setPersonalization(next);
    if (user?.id) {
      localStorage.setItem(getPersonalizationStorageKey(user.id), JSON.stringify(next));
    }
    setUser((prev) => ({ ...prev, personalization: next }));
    setRankRevision((r) => r + 1);
  };

  const handleResetPersonalization = () => {
    const next = resetPersonalizationData(personalizationRef.current);
    if (personalizationSyncTimerRef.current) {
      clearTimeout(personalizationSyncTimerRef.current);
      personalizationSyncTimerRef.current = null;
    }
    sessionSeedRef.current = Math.random().toString(36).slice(2, 10);
    setPersonalization(next);
    if (user?.id) {
      localStorage.setItem(getPersonalizationStorageKey(user.id), JSON.stringify(next));
    }
    setUser((prev) => ({ ...prev, personalization: next }));
    setRankRevision((r) => r + 1);
  };

  const recordExplicitPostSignal = (
    post: Post,
    signal: "like" | "unlike" | "save" | "comment" | "interested" | "not_interested"
  ) => {
    if (!personalizationRef.current.enabled || !user?.id || user.isGuest) return;
    const creatorKey = post.pageId || post.authorId;
    const creatorFame = creatorFameMap[creatorKey] ?? 0.5;
    const updated = applyExplicitSignal(personalizationRef.current, post, signal, creatorFame);
    setPersonalization(updated);
    schedulePersonalizationCloudSync(updated);
    if (signal === "not_interested") {
      setRankRevision((r) => r + 1);
    }
  };

  const handlePostDwell = (post: Post, dwellMs: number) => {
    if (!personalizationRef.current.enabled || !user?.id || user.isGuest) return;
    if (post.authorId === user.id) return;
    const creatorKey = post.pageId || post.authorId;
    const creatorFame = creatorFameMap[creatorKey] ?? 0.5;
    const isFriend = (user.friends || []).includes(post.authorId);
    const isFollowedPage = post.pageId
      ? pages.some((pg) => pg.id === post.pageId && pg.followers?.some((f) => f.userId === user.id))
      : false;
    const isKnownRelation = isFriend || isFollowedPage;
    const updated = applyDwellSignal(
      personalizationRef.current,
      post,
      dwellMs,
      creatorFame,
      isKnownRelation
    );
    if (updated) {
      setPersonalization(updated);
      schedulePersonalizationCloudSync(updated);
    }
  };

  const handleInterestedPost = (postId: string) => {
    const target = posts.find((p) => p.id === postId);
    if (target) recordExplicitPostSignal(target, "interested");
  };

  const handleNotInterestedPost = (postId: string) => {
    const target = posts.find((p) => p.id === postId);
    if (target) recordExplicitPostSignal(target, "not_interested");
  };

  // Like & Reaction Toggle (Multi-user array synced with Reaction support)
  const handleToggleLike = (postId: string, reactionType?: ReactionType) => {
    if (!user || !user.id) return;
    const existingPost = posts.find((p) => p.id === postId);
    if (!existingPost) return;

    const currentReactions: Record<string, ReactionType> = { ...(existingPost.reactions || {}) };
    const currentLikesList = Array.isArray(existingPost.likedUserIds)
      ? Array.from(new Set<string>(existingPost.likedUserIds))
      : [];
    const userExistingReaction =
      currentReactions[user.id] ||
      (currentLikesList.includes(user.id) ? "like" : undefined);
    const hasAnyReaction = Boolean(userExistingReaction);
    const isRemoving = reactionType
      ? userExistingReaction === reactionType
      : hasAnyReaction;
    recordExplicitPostSignal(existingPost, isRemoving ? "unlike" : "like");

    let newLikedUserIds: string[];
    const newReactions: Record<string, ReactionType> = { ...currentReactions };

    if (reactionType) {
      if (userExistingReaction === reactionType) {
        newLikedUserIds = currentLikesList.filter((id) => id !== user.id);
        delete newReactions[user.id];
      } else {
        newLikedUserIds = currentLikesList.includes(user.id)
          ? currentLikesList
          : [...currentLikesList, user.id];
        newReactions[user.id] = reactionType;
      }
    } else {
      if (hasAnyReaction) {
        newLikedUserIds = currentLikesList.filter((id) => id !== user.id);
        delete newReactions[user.id];
      } else {
        newLikedUserIds = [...currentLikesList, user.id];
        newReactions[user.id] = "like";
      }
    }

    const newLikesCount = newLikedUserIds.length;
    const updatedPost: Post = {
      ...existingPost,
      likedUserIds: newLikedUserIds,
      likedByMe: newLikedUserIds.includes(user.id),
      likes: newLikesCount,
      reactions: newReactions,
      userReaction: newReactions[user.id],
    };

    setPosts((prev) => prev.map((p) => (p.id === postId ? updatedPost : p)));
    void updatePostReactionsInFirestore(updatedPost, newLikesCount, newLikedUserIds, newReactions);
  };

  // Comment Reaction Toggle
  const handleToggleCommentReaction = (commentId: string, reactionType?: ReactionType) => {
    if (!user || !user.id) return;
    const existingComment = comments.find((c) => c.id === commentId);
    if (!existingComment) return;

    const currentReactions: Record<string, ReactionType> = { ...(existingComment.reactions || {}) };
    const currentLikesList = Array.isArray(existingComment.likedUserIds)
      ? Array.from(new Set<string>(existingComment.likedUserIds))
      : [];
    const userExistingReaction =
      currentReactions[user.id] ||
      (currentLikesList.includes(user.id) ? "like" : undefined);
    const hasAnyReaction = Boolean(userExistingReaction);

    let newLikedUserIds: string[];
    const newReactions: Record<string, ReactionType> = { ...currentReactions };

    if (reactionType) {
      if (userExistingReaction === reactionType) {
        newLikedUserIds = currentLikesList.filter((id) => id !== user.id);
        delete newReactions[user.id];
      } else {
        newLikedUserIds = currentLikesList.includes(user.id)
          ? currentLikesList
          : [...currentLikesList, user.id];
        newReactions[user.id] = reactionType;
      }
    } else {
      if (hasAnyReaction) {
        newLikedUserIds = currentLikesList.filter((id) => id !== user.id);
        delete newReactions[user.id];
      } else {
        newLikedUserIds = [...currentLikesList, user.id];
        newReactions[user.id] = "like";
      }
    }

    const newLikesCount = newLikedUserIds.length;
    const updatedComment: Comment = {
      ...existingComment,
      likedUserIds: newLikedUserIds,
      likes: newLikesCount,
      reactions: newReactions,
    };

    setComments((prev) => prev.map((c) => (c.id === commentId ? updatedComment : c)));
    void updateCommentReactionsInFirestore(updatedComment, newLikesCount, newLikedUserIds, newReactions);
  };

  // Save / Bookmark Toggle
  const handleToggleSave = (postId: string) => {
    if (!user || !user.id) return;
    const existingPost = posts.find((p) => p.id === postId);
    if (!existingPost) return;

    const currentExistingSaves = Array.isArray(existingPost.savedUserIds)
      ? existingPost.savedUserIds
      : [];
    const wasSaved = currentExistingSaves.includes(user.id);

    if (!wasSaved) {
      recordExplicitPostSignal(existingPost, "save");
    }

    if (wasSaved && Array.isArray(user.savedFolders) && user.savedFolders.length > 0) {
      const cleanedFolders = user.savedFolders.map((f) => ({
        ...f,
        postIds: f.postIds.filter((pid) => pid !== postId),
      }));
      persistSavedFolders(cleanedFolders);
    }

    const newSavedUserIds = wasSaved
      ? currentExistingSaves.filter((id) => id !== user.id)
      : [...currentExistingSaves, user.id];

    const updatedPost: Post = {
      ...existingPost,
      savedUserIds: newSavedUserIds,
      savedByMe: newSavedUserIds.includes(user.id),
    };

    setPosts((prev) => prev.map((p) => (p.id === postId ? updatedPost : p)));
    void savePostToFirestore(updatedPost);
  };

  // Saved Post Folders Management
  const persistSavedFolders = (nextFolders: SavedFolder[]) => {
    const updated: User = { ...userRef.current, savedFolders: nextFolders };
    skipNextUserFirestoreSyncRef.current = true;
    setUser(updated);
    try {
      localStorage.setItem("ualbber_user", JSON.stringify(updated));
    } catch {
      // ignore storage errors
    }
    void saveUserToFirestore(updated);
    setAllUsers((prev) =>
      prev.map((u) => (u.id === updated.id ? { ...u, savedFolders: nextFolders } : u))
    );
  };

  const handleCreateSavedFolder = (name: string) => {
    const current = Array.isArray(user.savedFolders) ? user.savedFolders : [];
    const newFolder: SavedFolder = {
      id: `folder_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: name.trim(),
      postIds: [],
      createdAt: new Date().toISOString(),
    };
    persistSavedFolders([...current, newFolder]);
  };

  const handleRenameSavedFolder = (folderId: string, newName: string) => {
    const current = Array.isArray(user.savedFolders) ? user.savedFolders : [];
    persistSavedFolders(
      current.map((f) => (f.id === folderId ? { ...f, name: newName.trim() } : f))
    );
  };

  const handleDeleteSavedFolder = (folderId: string) => {
    const current = Array.isArray(user.savedFolders) ? user.savedFolders : [];
    persistSavedFolders(current.filter((f) => f.id !== folderId));
  };

  const handleTogglePostInSavedFolder = (postId: string, folderId: string) => {
    const current = Array.isArray(user.savedFolders) ? user.savedFolders : [];
    persistSavedFolders(
      current.map((f) => {
        if (f.id !== folderId) return f;
        const exists = f.postIds.includes(postId);
        return {
          ...f,
          postIds: exists
            ? f.postIds.filter((pid) => pid !== postId)
            : [...f.postIds, postId],
        };
      })
    );
  };

  const handleCreateFolderAndAddPost = (postId: string, name: string) => {
    const current = Array.isArray(user.savedFolders) ? user.savedFolders : [];
    const newFolder: SavedFolder = {
      id: `folder_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: name.trim(),
      postIds: [postId],
      createdAt: new Date().toISOString(),
    };
    persistSavedFolders([...current, newFolder]);
  };

  // Block / Unblock User
  const handleToggleBlockUser = (targetUserId: string) => {
    const isBlocked = blockedUserIds.includes(targetUserId);
    const nextBlocked = isBlocked
      ? blockedUserIds.filter((id) => id !== targetUserId)
      : [...blockedUserIds, targetUserId];
    setBlockedUserIds(nextBlocked);

    const current = userRef.current;
    if (current && current.id) {
      const updatedUser: User = { ...current, blockedUserIds: nextBlocked };
      skipNextUserFirestoreSyncRef.current = true;
      setUser(updatedUser);
      try {
        localStorage.setItem("ualbber_user", JSON.stringify(updatedUser));
      } catch {
        // ignore storage errors
      }
      void saveUserToFirestore(updatedUser);
    }
  };

  // Submit Report & AI Moderation Review
  const handleSubmitReport = async (reportData: {
    targetUserId: string;
    targetUserName: string;
    reportedPostId?: string;
    reportedContent?: string;
    reportedImageUrl?: string;
    category: string;
    detailReason: string;
    blockHistory?: any[];
  }) => {
    try {
      const matchedTargetUser = allUsers.find((u) => u.id === reportData.targetUserId);
      const isTargetProtected = isReportProtectedTarget(
        {
          id: reportData.targetUserId,
          name: reportData.targetUserName,
          email: matchedTargetUser?.email,
          username: matchedTargetUser?.username,
          isAdmin: matchedTargetUser?.isAdmin,
          isPage: Boolean(reportModalTarget?.user?.isPage),
        },
        reportModalTarget?.post
      );
      if (isTargetProtected) {
        showToast("管理員帳號與官方粉專受系統保護，無法提出檢舉。", "warning");
        return;
      }

      const authHeaders = await getAuthHeaders(true);
      const res = await fetch("/api/report/review", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          reporterName: user.name,
          targetUserId: reportData.targetUserId,
          targetUserName: reportData.targetUserName,
          targetUserHandle: matchedTargetUser?.username || reportModalTarget?.user?.handle,
          targetUserEmail: matchedTargetUser?.email || reportModalTarget?.user?.email,
          isTargetPage: Boolean(
            reportModalTarget?.user?.isPage ||
              reportModalTarget?.post?.isPagePost ||
              reportModalTarget?.post?.pageId
          ),
          reportedContent: reportData.reportedContent,
          reportedImageUrl: reportData.reportedImageUrl,
          category: reportData.category,
          detailReason: reportData.detailReason,
          blockHistory: reportData.blockHistory || [],
        }),
      });

      if (!res.ok) {
        const errPayload = await res.json().catch(() => null);
        throw new Error(errPayload?.error || `檢舉審查請求失敗 (${res.status})`);
      }

      const resData = await res.json();
      const isViolation = Boolean(resData.isViolation);
      const penaltyType = resData.penaltyType || "none";
      const penaltyDays = resData.penaltyDays || 0;
      const reason = resData.reason || "安全審查完成";
      const stage = resData.stage || "ualbber AI 安全天眼";

      const isCallerAdmin = checkIsAdmin(user) || isAdminUser;

      // Save report ticket in Firestore for audit / admin enforcement
      const reportTicketId = "rep_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6);
      await saveReportTicketToFirestore({
        id: reportTicketId,
        reporterId: user.id,
        reporterName: user.name,
        targetUserId: reportData.targetUserId,
        targetUserName: reportData.targetUserName,
        targetUserHandle: matchedTargetUser?.username || reportModalTarget?.user?.handle,
        category: reportData.category,
        detailReason: reportData.detailReason,
        reportedContent: reportData.reportedContent,
        reportedImageUrl: reportData.reportedImageUrl,
        isViolation,
        suggestedPenaltyType: penaltyType,
        suggestedPenaltyDays: penaltyDays,
        aiReason: reason,
        stage,
        status: isCallerAdmin ? "reviewed" : "pending",
        createdAt: new Date().toISOString(),
      });

      // If caller is admin and violation is confirmed, enforce moderation strictly on targetPostId
      const targetPostId = reportData.reportedPostId || reportModalTarget?.post?.id;
      if (isCallerAdmin && isViolation && targetPostId) {
        const targetPost = posts.find((p) => p.id === targetPostId);
        if (targetPost) {
          const updatedPost: Post = {
            ...targetPost,
            moderation: {
              ...targetPost.moderation,
              status: penaltyType === "ban" ? "blocked" : "restricted",
              reason: `經檢舉 AI 嚴格審查：${reason}`,
              stage,
            },
          };
          setPosts((prevPosts) => prevPosts.map((p) => (p.id === targetPostId ? updatedPost : p)));
          void savePostToFirestore(updatedPost);
        }
      }

      // 1. Send report result notification to reporter
      const reporterNotif: Notification = {
        id: "n_rep_" + Date.now(),
        userId: user.id,
        type: "report_result",
        title: isViolation
          ? isCallerAdmin
            ? "AI 嚴格審查完成：已執行處分"
            : "檢舉已送交管理員審核"
          : "AI 嚴格審查完成：檢舉未成立",
        message: isCallerAdmin
          ? `您對「${reportData.targetUserName}」的檢舉經 AI 嚴格審查完畢。結論：${reason}${
              isViolation ? ` (懲處：${penaltyType === "ban" ? "帳號封鎖" : penaltyType === "mute" ? "發言禁言" : "違規警告"} ${penaltyDays > 0 ? `${penaltyDays}天` : ""})` : ""
            }`
          : isViolation
          ? `您對「${reportData.targetUserName}」的檢舉經 AI 初審判定疑似違規（${reason}），已建立檢舉單並轉交管理員團隊最終核准與處置。`
          : `您對「${reportData.targetUserName}」的檢舉經 AI 嚴格審查完畢。結論：${reason}`,
        createdAt: new Date().toISOString(),
        read: false,
        targetUserId: reportData.targetUserId,
        targetUserName: reportData.targetUserName,
      };

      saveNotificationToFirestore(reporterNotif);
      setNotifications((prev) => [reporterNotif, ...prev]);

      // 2. Non-admin callers NEVER mutate target user penalty fields or send official penalty emails directly;
      //    instead queue a notification for admins to review and execute from the Admin Dashboard.
      if (isViolation && penaltyType !== "none") {
        if (!isCallerAdmin) {
          const adminQueueNotif: Notification = {
            id: "n_rep_adm_" + Date.now(),
            userId: "admin",
            type: "manual_review_request",
            title: `新檢舉待處置：${reportData.targetUserName}`,
            message: `檢舉人「${user.name}」檢舉「${reportData.targetUserName}」（${reportData.category}）。AI 初審建議：${
              penaltyType === "ban" ? "帳號封鎖" : penaltyType === "mute" ? "發言禁言" : "違規警告"
            } ${penaltyDays > 0 ? `${penaltyDays}天` : ""}。理由：${reason}`,
            createdAt: new Date().toISOString(),
            read: false,
            reporterId: user.id,
            reporterName: user.name,
            targetUserId: reportData.targetUserId,
            targetUserName: reportData.targetUserName,
          };
          saveNotificationToFirestore(adminQueueNotif);
          return;
        }

        const targetNotif: Notification = {
          id: "n_pen_" + Date.now(),
          userId: reportData.targetUserId,
          type: "penalty_notice",
          title: `平台安全處置通知：${penaltyType === "ban" ? "帳號封鎖" : penaltyType === "mute" ? "發言禁言" : "違規警告"}`,
          message: `系統收到對您言行的檢舉，經 AI 嚴格多模態審查確定違規。原因：${reason}。${
            penaltyType !== "warning" ? `處分天數：${penaltyDays} 天。如有疑義，可於下方發起 ualbber 官方人工審查。` : ""
          }`,
          createdAt: new Date().toISOString(),
          read: false,
          penaltyType,
          penaltyDurationDays: penaltyDays,
          appealStatus: "none",
        };

        saveNotificationToFirestore(targetNotif);
        if (reportData.targetUserId === user.id) {
          setNotifications((prev) => [targetNotif, ...prev]);
        }

        // Dispatch account status email to target user (admin-only route)
        const targetUserObj = allUsers.find((u) => u.id === reportData.targetUserId);
        if (targetUserObj?.email && (penaltyType === "ban" || penaltyType === "mute")) {
          fetch("/api/admin/notify-account-status", {
            method: "POST",
            headers: authHeaders,
            body: JSON.stringify({
              email: targetUserObj.email,
              userName: targetUserObj.name || targetUserObj.username,
              actionType: penaltyType,
              reason: `經安全與檢舉審查判決：${reason}`,
              siteUrl: window.location.origin,
            }),
          }).catch((e) => console.warn("Sending penalty email failed:", e));
        }

        // Compute penalty expiry date
        const penaltyMs = (penaltyDays || 1) * 24 * 60 * 60 * 1000;
        const expiresAt = new Date(Date.now() + penaltyMs).toISOString();
        const isBan = penaltyType === "ban";
        const isMute = penaltyType === "mute" || penaltyType === "ban";

        // Update target user in allUsers & Firestore (admin write)
        const targetToUpdate = allUsers.find((u) => u.id === reportData.targetUserId);
        if (targetToUpdate) {
          const newHistory = [
            ...(targetToUpdate.blockHistory || []),
            {
              date: new Date().toISOString(),
              reason,
              action: `${penaltyType} (${penaltyDays}天)`,
            },
          ];
          const updatedTargetUser: User = {
            ...targetToUpdate,
            isMuted: isMute,
            muteReason: isMute ? reason : targetToUpdate.muteReason,
            mutedUntil: isMute ? expiresAt : targetToUpdate.mutedUntil,
            isBanned: isBan,
            banReason: isBan ? reason : targetToUpdate.banReason,
            bannedUntil: isBan ? expiresAt : targetToUpdate.bannedUntil,
            blockHistory: newHistory,
          };
          setAllUsers((prev) =>
            prev.map((u) => (u.id === reportData.targetUserId ? updatedTargetUser : u))
          );
          void saveUserToFirestore(updatedTargetUser, true);
        }

        // If current logged in admin user was the reported target
        if (reportData.targetUserId === user.id) {
          const prevSelf = userRef.current;
          const newHistory = [
            ...(prevSelf.blockHistory || []),
            {
              date: new Date().toISOString(),
              reason,
              action: `${penaltyType} (${penaltyDays}天)`,
            },
          ];
          const updatedSelf: User = {
            ...prevSelf,
            isMuted: isMute,
            muteReason: isMute ? reason : prevSelf.muteReason,
            mutedUntil: isMute ? expiresAt : prevSelf.mutedUntil,
            isBanned: isBan,
            banReason: isBan ? reason : prevSelf.banReason,
            bannedUntil: isBan ? expiresAt : prevSelf.bannedUntil,
            blockHistory: newHistory,
          };
          skipNextUserFirestoreSyncRef.current = true;
          setUser(updatedSelf);
          void saveUserToFirestore(updatedSelf, true);
        }
      }
    } catch (err) {
      console.error("Submit report error:", err);
      showToast("檢舉審查服務異常，請再試一次", "error");
    }
  };

  // User submits manual review request to official admin team
  const handleRequestManualReview = (notifId: string, userReason: string) => {
    const existingPenaltyNotif = notifications.find((n) => n.id === notifId);
    if (existingPenaltyNotif) {
      const updatedPenaltyNotif: Notification = {
        ...existingPenaltyNotif,
        appealStatus: "pending",
        appealReason: userReason,
      };
      void saveNotificationToFirestore(updatedPenaltyNotif);
    }

    setNotifications((prev) =>
      prev.map((n) => (n.id === notifId ? { ...n, appealStatus: "pending", appealReason: userReason } : n))
    );

    const adminNotif: Notification = {
      id: "n_man_" + Date.now(),
      userId: "u_admin_ualbber",
      type: "manual_review_request",
      title: `收到用戶人工審查申訴 (${user.name})`,
      message: `使用者「${user.name}」對 AI 安全處分提出了人工覆核請求。`,
      createdAt: new Date().toISOString(),
      read: false,
      reporterId: user.id,
      reporterName: user.name,
      appealReason: userReason,
      appealStatus: "pending",
    };

    saveNotificationToFirestore(adminNotif);
    if (isAdminUser) {
      setNotifications((prev) => [adminNotif, ...prev]);
    }
  };

  // Admin resolves manual review
  const handleAdminResolveReview = async (notifId: string, action: "approve" | "reject") => {
    const targetNotif = notifications.find((n) => n.id === notifId);
    const targetUserId = targetNotif?.reporterId || targetNotif?.userId || user.id;
    const nextAppealStatus: "approved" | "rejected" = action === "approve" ? "approved" : "rejected";

    setNotifications((prev) =>
      prev.map((n) =>
        n.id === notifId
          ? { ...n, appealStatus: nextAppealStatus, read: true }
          : n
      )
    );

    if (targetNotif) {
      const resolvedNotif: Notification = {
        ...targetNotif,
        appealStatus: nextAppealStatus,
        read: true,
      };
      await saveNotificationToFirestore(resolvedNotif);
    }

    if (action === "approve") {
      const targetUserObj = allUsers.find((u) => u.id === targetUserId);
      if (targetUserObj) {
        const updatedTarget: User = {
          ...targetUserObj,
          isMuted: false,
          isBanned: false,
          banReason: undefined,
          muteReason: undefined,
          bannedUntil: undefined,
          mutedUntil: undefined,
          unbanAppeal: targetUserObj.unbanAppeal
            ? { ...targetUserObj.unbanAppeal, status: "approved" as const, reviewNote: "管理員已核准復權" }
            : undefined,
        };
        setAllUsers((prev) => prev.map((u) => (u.id === targetUserId ? updatedTarget : u)));
        void saveUserToFirestore(updatedTarget, true);
      }

      if (user.id === targetUserId) {
        const prevSelf = userRef.current;
        const updatedSelf: User = {
          ...prevSelf,
          isMuted: false,
          isBanned: false,
          banReason: undefined,
          muteReason: undefined,
          bannedUntil: undefined,
          mutedUntil: undefined,
          unbanAppeal: prevSelf.unbanAppeal
            ? { ...prevSelf.unbanAppeal, status: "approved" as const, reviewNote: "管理員已核准復權" }
            : undefined,
        };
        skipNextUserFirestoreSyncRef.current = true;
        setUser(updatedSelf);
        localStorage.setItem("ualbber_user", JSON.stringify(updatedSelf));
        void saveUserToFirestore(updatedSelf, true);
      }

      // 自動恢復該使用者所有被封鎖或受限的貼文為 approved
      const postsToRestore = posts.filter(
        (p) =>
          p.authorId === targetUserId &&
          (p.moderation?.status === "blocked" || p.moderation?.status === "restricted")
      );
      if (postsToRestore.length > 0) {
        const restoredMap = new Map<string, Post>();
        postsToRestore.forEach((p) => {
          const restored: Post = {
            ...p,
            moderation: {
              ...p.moderation,
              status: "approved",
              reason: "帳號復權審核通過，貼文已自動恢復正常公開顯示",
            },
          };
          restoredMap.set(p.id, restored);
          void savePostToFirestore(restored);
        });
        setPosts((prevPosts) => prevPosts.map((p) => restoredMap.get(p.id) || p));
      }

      const resNotif: Notification = {
        id: "n_res_" + Date.now(),
        userId: targetUserId,
        type: "system",
        title: "ualbber 官方人工審查結果：申訴通過",
        message: "ualbber 官方團隊已完成人工覆核，現已撤銷違規處分（解除禁言/復權），全面恢復您的發言權限！",
        createdAt: new Date().toISOString(),
        read: false,
      };
      await saveNotificationToFirestore(resNotif);
      if (targetUserId === user.id) {
        setNotifications((prev) => [resNotif, ...prev]);
      }
    } else {
      const resNotif: Notification = {
        id: "n_res_" + Date.now(),
        userId: targetUserId,
        type: "system",
        title: "ualbber 官方人工審查結果：維護原判",
        message: "ualbber 官方團隊複審後維持原處置決定。",
        createdAt: new Date().toISOString(),
        read: false,
      };
      await saveNotificationToFirestore(resNotif);
      if (targetUserId === user.id) {
        setNotifications((prev) => [resNotif, ...prev]);
      }
    }
  };

  // Developer Admin Update User
  const handleAdminUpdateUser = async (updatedUser: User) => {
    const prevUserObj = allUsers.find((u) => u.id === updatedUser.id);

    // Mute Notification dispatch
    if (updatedUser.isMuted && (!prevUserObj || !prevUserObj.isMuted)) {
      const muteNotif: Notification = {
        id: "n_mute_" + Date.now(),
        userId: updatedUser.id,
        type: "penalty_notice",
        title: "帳號禁言處分通知",
        message: `您的帳號因「${updatedUser.muteReason || "多次發言違規"}」而被執行禁言處分。禁言期間無法發布新貼文或留言。若有異議，請點擊下方「請求 ualbber 官方團隊人工審查」送出復權申訴。`,
        createdAt: new Date().toISOString(),
        read: false,
      };
      await saveNotificationToFirestore(muteNotif);
      if (updatedUser.id === user.id) {
        setNotifications((prev) => [muteNotif, ...prev]);
      }
    } else if (!updatedUser.isMuted && prevUserObj && prevUserObj.isMuted) {
      const unmuteNotif: Notification = {
        id: "n_unmute_" + Date.now(),
        userId: updatedUser.id,
        type: "system",
        title: "帳號已解除禁言",
        message: "管理團隊已解除您的帳號禁言處分，現已恢復正常發文與留言權限。",
        createdAt: new Date().toISOString(),
        read: false,
      };
      await saveNotificationToFirestore(unmuteNotif);
      if (updatedUser.id === user.id) {
        setNotifications((prev) => [unmuteNotif, ...prev]);
      }
    }

    // Suspension (Ban) Notification dispatch
    if (updatedUser.isBanned && (!prevUserObj || !prevUserObj.isBanned)) {
      const banNotif: Notification = {
        id: "n_ban_" + Date.now(),
        userId: updatedUser.id,
        type: "penalty_notice",
        title: "帳號停權處分通知",
        message: `您的帳號因「${updatedUser.banReason || "違反社群守則"}」而被執行停權處分。`,
        createdAt: new Date().toISOString(),
        read: false,
      };
      await saveNotificationToFirestore(banNotif);
      if (updatedUser.id === user.id) {
        setNotifications((prev) => [banNotif, ...prev]);
      }
    } else if (!updatedUser.isBanned && prevUserObj && prevUserObj.isBanned) {
      // 當使用者從已封鎖解封時，同步恢復該使用者所有貼文為 approved
      const postsToRestore = posts.filter(
        (p) =>
          p.authorId === updatedUser.id &&
          (p.moderation?.status === "blocked" || p.moderation?.status === "restricted")
      );
      if (postsToRestore.length > 0) {
        const restoredMap = new Map<string, Post>();
        postsToRestore.forEach((p) => {
          const restored: Post = {
            ...p,
            moderation: {
              ...p.moderation,
              status: "approved",
              reason: "帳號已解封復權，貼文已恢復正常公開狀態",
            },
          };
          restoredMap.set(p.id, restored);
          void savePostToFirestore(restored);
        });
        setPosts((prevPosts) => prevPosts.map((p) => restoredMap.get(p.id) || p));
      }

      const unbanNotif: Notification = {
        id: "n_unban_" + Date.now(),
        userId: updatedUser.id,
        type: "system",
        title: "帳號已解除停權",
        message: "管理團隊已解除您的停權處分，帳號及過往貼文已完全恢復正常狀態！",
        createdAt: new Date().toISOString(),
        read: false,
      };
      await saveNotificationToFirestore(unbanNotif);
      if (updatedUser.id === user.id) {
        setNotifications((prev) => [unbanNotif, ...prev]);
      }
    }

    setAllUsers((prev) =>
      prev.map((u) => (u.id === updatedUser.id ? updatedUser : u))
    );
    if (updatedUser.id === user.id) {
      skipNextUserFirestoreSyncRef.current = true;
      setUser(updatedUser);
      localStorage.setItem("ualbber_user", JSON.stringify(updatedUser));
    }
    await saveUserToFirestore(updatedUser, true);
  };

  // User Submit Unban Appeal
  const handleSubmitUnbanAppeal = async (reason: string) => {
    const updatedUser: User = {
      ...user,
      unbanAppeal: {
        status: "pending",
        reason,
        createdAt: new Date().toISOString(),
      },
    };
    skipNextUserFirestoreSyncRef.current = true;
    setUser(updatedUser);
    setAllUsers((prev) =>
      prev.map((u) => (u.id === updatedUser.id ? updatedUser : u))
    );
    localStorage.setItem("ualbber_user", JSON.stringify(updatedUser));
    await saveUserToFirestore(updatedUser);
  };

  // Developer Admin Update Post Moderation
  const handleUpdatePostModeration = async (
    postId: string,
    status: "approved" | "restricted" | "blocked",
    reason: string
  ) => {
    const targetPost = posts.find((p) => p.id === postId);
    if (!targetPost) return;
    const updated: Post = {
      ...targetPost,
      moderation: {
        ...targetPost.moderation,
        status,
        reason,
      },
    };
    setPosts((prev) => prev.map((p) => (p.id === postId ? updated : p)));
    await savePostToFirestore(updated);
  };

  // Helper to notify mentioned users (exact @token match against live friend accounts only)
  const notifyMentionedUsers = async ({
    content,
    post,
    senderUser,
    parentCommentId,
  }: {
    content: string;
    post: Post;
    senderUser: User;
    parentCommentId?: string;
  }) => {
    if (!content || !content.includes("@")) return;

    const mentionTokens = new Set<string>(
      (content.match(/@([a-zA-Z0-9_\u4e00-\u9fa5]+(?:\.[a-zA-Z0-9_\u4e00-\u9fa5]+)*)/g) || []).map((t) =>
        t.substring(1).trim().toLowerCase()
      )
    );
    if (mentionTokens.size === 0) return;

    const senderUid = auth.currentUser?.uid;
    const mentionedTargets = new Set<string>();

    for (const u of allUsers || []) {
      if (!u || !u.id) continue;
      if (u.id === senderUser.id) continue;
      if (senderUid && (u.id === senderUid || u.id === `google_${senderUid}`)) continue;
      if (checkIsGuest(u) || u.isBanned) continue;

      const cleanUsername = (u.username || "").replace(/^@+/, "").trim().toLowerCase();
      const cleanName = (u.name || "").trim().toLowerCase();
      const cleanId = (u.id || "").trim().toLowerCase();

      // @ mentions only notify friends (AI bot is handled separately by triggerAiBotReply)
      if (cleanId === "ualbber_ai_bot" || cleanUsername === "ualbber.ai") continue;
      const isSenderFriend =
        checkIsFriend(senderUser, u.id) ||
        (cleanUsername ? checkIsFriend(senderUser, cleanUsername) : false) ||
        Boolean(
          u.friends?.some(
            (fid) =>
              fid === senderUser.id ||
              (senderUser.username && fid.toLowerCase() === senderUser.username.toLowerCase())
          )
        );
      if (!isSenderFriend) continue;

      const isExactMatch =
        (Boolean(cleanUsername) && mentionTokens.has(cleanUsername)) ||
        (Boolean(cleanName) && mentionTokens.has(cleanName)) ||
        (Boolean(cleanId) && mentionTokens.has(cleanId));

      if (isExactMatch) {
        mentionedTargets.add(u.id);
      }
    }

    const postSnippet = post.content.length > 20 ? `${post.content.slice(0, 20)}...` : post.content;
    const senderDisplayName = senderUser.name || senderUser.username || "社群成員";

    for (const targetUserId of mentionedTargets) {
      const safeTargetId = targetUserId.replace(/[^a-zA-Z0-9_.\-]/g, "_").slice(0, 48);
      const notifId = `notif_mention_${Date.now()}_${safeTargetId}_${Math.floor(Math.random() * 10000)}`;
      const newNotif: Notification = {
        id: notifId,
        userId: targetUserId,
        type: "mention",
        title: "提及通知",
        message: `@${senderDisplayName} 在貼文「${postSnippet}」中 @ 標記了你`,
        createdAt: new Date().toISOString(),
        read: false,
        postId: post.id,
        senderId: senderUser.id,
        senderName: senderDisplayName,
        senderAvatar: senderUser.avatar,
      };

      await saveNotificationToFirestore(newNotif);

      if (targetUserId === user.id) {
        setNotifications((prev) => [newNotif, ...prev.filter((n) => n.id !== notifId)]);
      }
    }

    // Trigger AI bot reply if @ualbber.ai or @ualbber is mentioned
    triggerAiBotReply({
      post,
      triggerContent: content,
      triggerUser: senderUser,
      parentCommentId,
    });
  };

  // Helper to trigger AI bot reply when AI is mentioned (case-insensitive, supporting @ai, @AI, @ualbber.ai, @ualbber, etc.)
  // AI 回覆的接收與寫入 Firestore 統一由後端 (/api/ai-mention) 完成
  const triggerAiBotReply = async ({
    post,
    triggerContent,
    triggerUser,
    parentCommentId,
  }: {
    post: Post;
    triggerContent: string;
    triggerUser: User;
    parentCommentId?: string;
  }) => {
    const raw = triggerContent || "";
    const hasAiMention =
      /(?:^|[\s,，。!！?？(（\[【:：])@(?:ai|ualbber(?:\.ai|_ai)?)(?=$|[\s,，。!！?？)）\]】:：])/i.test(raw);

    if (!hasAiMention) {
      return;
    }

    // Daily @ualbber.ai usage quota check (local YYYY-MM-DD reset)
    const nowDate = new Date();
    const todayStr = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(nowDate.getDate()).padStart(2, "0")}`;
    const quotaUser = allUsers.find((u) => u.id === (triggerUser.id || user.id)) || user;
    const prevUsageDate = quotaUser.aiUsageDate;
    const prevUsageCount = quotaUser.aiUsageCount;
    const isSameDay = prevUsageDate === todayStr;
    const currentUsageCount = isSameDay ? prevUsageCount || 0 : 0;
    const quotaLimits = getPlanLimits(quotaUser);
    const dailyLimit = quotaLimits.aiDailyLimit;

    if (!quotaUser.isGuest && currentUsageCount >= dailyLimit) {
      showToast(
        `您今日的 @ualbber.ai 使用次數已達 ${dailyLimit} 次上限（${quotaLimits.name}）！${
          quotaLimits.tier === "max"
            ? "感謝支持 ualbber max，額度將於明日自動重置。"
            : membershipConfig.membershipEnabled
            ? "升級方案即可享有更高每日額度與進階功能！"
            : "額度將於明日自動重置。"
        }`,
        "warning"
      );
      return;
    }

    let quotaIncremented = false;
    const rollbackAiQuota = () => {
      if (!quotaIncremented || quotaUser.isGuest || !quotaUser.id) return;
      quotaIncremented = false;
      const rolledBackUser: User = {
        ...quotaUser,
        aiUsageDate: prevUsageDate,
        aiUsageCount: prevUsageCount,
      };
      if (rolledBackUser.id === userRef.current?.id) {
        skipNextUserFirestoreSyncRef.current = true;
        setUser(rolledBackUser);
        try {
          localStorage.setItem("ualbber_user", JSON.stringify(rolledBackUser));
        } catch {
          // ignore storage error
        }
      }
      setAllUsers((prev) =>
        prev.map((u) => (u.id === rolledBackUser.id ? rolledBackUser : u))
      );
      void saveUserToFirestore(rolledBackUser);
    };

    // Record usage increment optimistically (rolled back on API failure)
    if (!quotaUser.isGuest && quotaUser.id) {
      quotaIncremented = true;
      const nextCount = currentUsageCount + 1;
      const updatedQuotaUser: User = {
        ...quotaUser,
        aiUsageDate: todayStr,
        aiUsageCount: nextCount,
      };
      if (updatedQuotaUser.id === user.id) {
        skipNextUserFirestoreSyncRef.current = true;
        setUser(updatedQuotaUser);
        localStorage.setItem("ualbber_user", JSON.stringify(updatedQuotaUser));
      }
      setAllUsers((prev) =>
        prev.map((u) => (u.id === updatedQuotaUser.id ? updatedQuotaUser : u))
      );
      void saveUserToFirestore(updatedQuotaUser);
    }

    const postComments = commentsRef.current.filter((c) => c.postId === post.id);
    const commentsContextStr = postComments
      .slice(-5)
      .map((c) => `${c.authorName}: ${c.content}`)
      .join("\n");

    try {
      const idToken =
        auth.currentUser && auth.currentUser.emailVerified
          ? await auth.currentUser.getIdToken()
          : "";

      const res = await fetch("/api/ai-mention", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({
          postId: post.id,
          postContent: post.content,
          triggerContent,
          triggerUserName: triggerUser.name || triggerUser.username || "社群成員",
          triggerUserId: triggerUser.id || user.id,
          postAuthorId: post.authorId,
          commentsContext: commentsContextStr,
          ...(parentCommentId ? { parentCommentId } : {}),
        }),
      });

      if (!res.ok) {
        console.warn("Backend AI mention endpoint error:", res.status);
        rollbackAiQuota();
        return;
      }

      const data = await res.json();
      const replyText = (data.replyText || "").trim();
      if (!replyText) {
        rollbackAiQuota();
        return;
      }

      const aiComment: Comment = data.comment
        ? {
            ...data.comment,
            ...(parentCommentId && !data.comment.parentCommentId
              ? { parentCommentId }
              : {}),
          }
        : {
            id: "c_ai_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
            postId: post.id,
            ...(parentCommentId ? { parentCommentId } : {}),
            authorName: UALBBER_AI_USER.name,
            authorAvatar: UALBBER_AI_USER.avatar,
            authorHandle: `@${UALBBER_AI_USER.username}`,
            content: replyText,
            createdAt: new Date().toISOString(),
          };

      pendingLocalCommentIdsRef.current.set(aiComment.id, Date.now());

      const targetUserId = triggerUser.id || post.authorId;
      const postSnippet =
        post.content.length > 20 ? `${post.content.slice(0, 20)}...` : post.content;
      const newNotif: Notification = data.notification || {
        id: "notif_ai_" + Date.now() + "_" + Math.floor(Math.random() * 10000),
        userId: targetUserId,
        type: "comment",
        title: "ualbber.ai 幽默回覆",
        message: `ualbber.ai 在貼文「${postSnippet}」中留言回覆您：「${
          replyText.length > 30 ? replyText.slice(0, 30) + "..." : replyText
        }」`,
        createdAt: new Date().toISOString(),
        read: false,
        postId: post.id,
        senderId: UALBBER_AI_USER.id,
        senderName: UALBBER_AI_USER.name,
        senderAvatar: UALBBER_AI_USER.avatar,
      };

      // 若尚未登入驗證導致後端未寫入 Firestore，才改由本地/補寫處理；否則後端已完成寫庫，此處僅即時更新畫面狀態
      if (!data.persistedOnServer) {
        await saveCommentToFirestore(aiComment);
        await saveNotificationToFirestore(newNotif);
      }

      const aiPostId = String(post.id).trim();
      const nextCommentsWithAi = [
        aiComment,
        ...commentsRef.current.filter((c) => c.id !== aiComment.id),
      ];
      const exactAiCount = nextCommentsWithAi.filter(
        (c) => String(c.postId).trim() === aiPostId
      ).length;
      setComments((prev) => [aiComment, ...prev.filter((c) => c.id !== aiComment.id)]);
      setPosts((prev) =>
        prev.map((p) =>
          String(p.id).trim() === aiPostId ? { ...p, commentsCount: exactAiCount } : p
        )
      );
      if (!data.persistedOnServer) {
        void updatePostCommentsCountInFirestore(aiPostId, exactAiCount);
      }

      if (targetUserId === user.id) {
        setNotifications((prev) => [newNotif, ...prev.filter((n) => n.id !== newNotif.id)]);
      }
    } catch (err) {
      console.error("Trigger AI bot reply error:", err);
      rollbackAiQuota();
    }
  };

  // Add Comment
  const handleAddComment = (
    postId: string,
    content: string,
    parentCommentIdOrAsPageId?: string,
    maybeParentCommentId?: string,
    attachments?: AttachmentItem[]
  ) => {
    if (isBanActive(currentRealUser)) {
      showToast("您的帳戶目前處於【停權保護狀態】，無法發表留言。可在復權申訴管道提出申訴。", "warning");
      return;
    }
    if (isMuteActive(currentRealUser)) {
      showToast("您的帳戶目前處於【禁言保護狀態】，無法發表留言。請至「通知中心」查看處分通知並提出人工申訴。", "warning");
      return;
    }

    let asPageId: string | undefined = undefined;
    let parentCommentId: string | undefined = undefined;

    if (parentCommentIdOrAsPageId && pages.some((p) => p.id === parentCommentIdOrAsPageId)) {
      asPageId = parentCommentIdOrAsPageId;
      parentCommentId = maybeParentCommentId;
    } else {
      parentCommentId = parentCommentIdOrAsPageId || maybeParentCommentId;
    }

    const cleanAttachments = Array.isArray(attachments) && attachments.length > 0 ? attachments : undefined;
    const safeContent =
      content.trim() ||
      (cleanAttachments
        ? cleanAttachments[0].isImage
          ? "[圖片]"
          : `[附件] ${cleanAttachments[0].name}`
        : "");
    if (!safeContent) return;

    const normPostId = String(postId).trim();
    const asPage = asPageId ? pages.find((p) => p.id === asPageId) : null;
    const authorName = asPage ? asPage.name : (user.name || "ualbber 會員");
    const authorAvatar = asPage ? asPage.avatar : (user.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80");
    const authorHandle = asPage ? (asPage.handle ? `@${asPage.handle}` : `@${asPage.name}`) : (user.username ? `@${user.username}` : "@ualbber_member");

    const newComment: Comment = {
      id: "c_" + Date.now() + "_" + Math.floor(Math.random() * 10000),
      postId: normPostId,
      authorId: asPage ? asPage.id : user.id,
      parentCommentId,
      authorName,
      authorAvatar,
      authorHandle,
      content: safeContent,
      createdAt: new Date().toISOString(),
      ...(cleanAttachments ? { attachments: cleanAttachments } : {}),
    };

    pendingLocalCommentIdsRef.current.set(newComment.id, Date.now());
    void saveCommentToFirestore(newComment);

    const nextComments = [newComment, ...comments.filter((c) => c.id !== newComment.id)];
    let exactCount = nextComments.filter((c) => String(c.postId).trim() === normPostId).length;
    const postObj = posts.find((p) => String(p.id).trim() === normPostId);

    let autoComment: Comment | null = null;
    if (postObj) {
      notifyMentionedUsers({
        content: safeContent,
        post: postObj,
        senderUser: currentRealUser,
        parentCommentId: newComment.id,
      });
      recordExplicitPostSignal(postObj, "comment");

      // Keyword auto-reply (runs when the author is commenting on own MAX account with saved rules)
      // Private settings (autoReplyRules) are merged onto currentRealUser, not broadcast via allUsers.
      if (
        postObj.authorId === currentRealUser.id &&
        hasPlanTier(currentRealUser, "max") &&
        Array.isArray(currentRealUser.autoReplyRules) &&
        currentRealUser.autoReplyRules.length > 0 &&
        !safeContent.startsWith("[自動回覆]")
      ) {
        const lowerText = safeContent.toLowerCase();
        const matchedRule = currentRealUser.autoReplyRules.find(
          (r) => r.enabled && r.keyword.trim() && lowerText.includes(r.keyword.trim().toLowerCase())
        );
        if (matchedRule) {
          autoComment = {
            id: "c_auto_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
            postId: normPostId,
            authorId: currentRealUser.id,
            parentCommentId: newComment.id,
            authorName: currentRealUser.name || "官方帳號",
            authorAvatar: currentRealUser.avatar,
            authorHandle: currentRealUser.username ? `@${currentRealUser.username}` : "@official",
            content: `[自動回覆] ${matchedRule.replyText}`,
            createdAt: new Date(Date.now() + 500).toISOString(),
          };
          pendingLocalCommentIdsRef.current.set(autoComment.id, Date.now());
          void saveCommentToFirestore(autoComment);
          exactCount += 1;
        }
      }
    }

    const finalComments = autoComment ? [autoComment, ...nextComments] : nextComments;
    setComments(finalComments);
    setPosts((prev) =>
      prev.map((p) =>
        String(p.id).trim() === normPostId ? { ...p, commentsCount: exactCount } : p
      )
    );
    if (postObj) {
      void updatePostCommentsCountInFirestore(postObj.id, exactCount);
    }
  };

  // Open Create Post Page for new post
  const handleOpenCreatePost = (asPageId?: string) => {
    setEditingPost(null);
    setQuotedPostForCreate(null);
    setCreatePostPageId(asPageId || null);
    setIsCreatePostPageOpen(true);
  };

  // Open Create Post Page for editing an existing post
  const handleStartEditPost = (postId: string, newContent?: string, newImageUrl?: string) => {
    const targetPost = posts.find((p) => p.id === postId);
    if (targetPost && !isAdminUser) {
      const isScheduledFuture =
        typeof targetPost.scheduledAt === "string" &&
        new Date(targetPost.scheduledAt).getTime() > Date.now();
      if (!isScheduledFuture) {
        const limits = getPlanLimits(currentRealUser);
        if (limits.editWindowMinutes <= 0) {
          showToast(
            "免費版貼文發布後無法編輯。升級至 ualbber plus 以上可享 5～60 分鐘內編輯！",
            "warning"
          );
          return;
        }
        const createdMs = new Date(targetPost.createdAt).getTime();
        const elapsedMinutes = Number.isFinite(createdMs) ? (Date.now() - createdMs) / 60000 : Infinity;
        if (elapsedMinutes > limits.editWindowMinutes) {
          showToast(
            `已超過目前方案（${limits.name}）的 ${limits.editWindowMinutes} 分鐘編輯時限。`,
            "warning"
          );
          return;
        }
      }
    }
    if (newContent !== undefined) {
      handleEditPost(postId, newContent, newImageUrl);
      return;
    }
    if (targetPost) {
      setEditingPost(targetPost);
      setQuotedPostForCreate(null);
      setCreatePostPageId(targetPost.pageId || null);
      setIsCreatePostPageOpen(true);
    }
  };

  // Dispatch save request from CreatePostPage (Handles both create & edit)
  const handleSavePostFromPage = async (data: {
    content: string;
    imageUrl?: string;
    videoUrl?: string;
    isPrivate: boolean;
    hashtags: string[];
    visibility?: PostVisibility;
    cardStyle?: CardStyleConfig;
    attachments?: AttachmentItem[];
    poll?: PollData;
    expiresAt?: string;
    scheduledAt?: string;
    location?: { name: string };
    imageLocation?: string;
    imageTaggedUserIds?: string[];
    postId?: string;
    pageId?: string;
    pageName?: string;
    pageAvatar?: string;
    pageHandle?: string;
    isPagePost?: boolean;
    fanClubOnly?: boolean;
    fanClubPriority?: boolean;
    sharedPost?: SharedPostSnippet;
  }) => {
    if (data.postId) {
      await handleEditPost(
        data.postId,
        data.content,
        data.imageUrl,
        data.isPrivate,
        data.hashtags,
        {
          videoUrl: data.videoUrl,
          visibility: data.visibility,
          cardStyle: data.cardStyle,
          attachments: data.attachments,
          poll: data.poll,
          expiresAt: data.expiresAt,
          scheduledAt: data.scheduledAt,
          hasScheduledAtUpdate: true,
          location: data.location,
          imageLocation: data.imageLocation,
          imageTaggedUserIds: data.imageTaggedUserIds,
          fanClubOnly: data.fanClubOnly,
          fanClubPriority: data.fanClubPriority,
          sharedPost: data.sharedPost,
        }
      );
    } else {
      const created = await handleCreatePost(data);
      if (!created) {
        return;
      }
    }
    setIsCreatePostPageOpen(false);
    setEditingPost(null);
    setCreatePostPageId(null);
    setQuotedPostForCreate(null);
  };

  // Submit New Post via CreatePostPage
  const handleCreatePost = async (
    data: {
      content: string;
      imageUrl?: string;
      videoUrl?: string;
      isPrivate: boolean;
      hashtags: string[];
      visibility?: PostVisibility;
      cardStyle?: CardStyleConfig;
      attachments?: AttachmentItem[];
      poll?: PollData;
      expiresAt?: string;
      scheduledAt?: string;
      location?: { name: string };
      imageLocation?: string;
      imageTaggedUserIds?: string[];
      pageId?: string;
      pageName?: string;
      pageAvatar?: string;
      pageHandle?: string;
      isPagePost?: boolean;
      fanClubOnly?: boolean;
      fanClubPriority?: boolean;
      sharedPost?: SharedPostSnippet;
    },
    challengeToken?: string
  ): Promise<boolean> => {
    if (isBanActive(currentRealUser)) {
      showToast("您的帳戶目前處於【停權保護狀態】，無法發布貼文。可在復權申訴管道提出申訴。", "warning");
      return false;
    }
    if (isMuteActive(currentRealUser)) {
      showToast("您的帳戶目前處於【禁言保護狀態】，無法發布貼文。請至「通知中心」查看處分通知並提出人工申訴。", "warning");
      return false;
    }

    const defense = await checkFraudDefense({
      action: "create_post",
      challengeToken,
      clientId: user.id,
      content: data.content,
    });

    if (defense.blocked) {
      showToast(defense.reason || "系統偵測到異常發文行為，已拒絕發布。", "error");
      return false;
    }

    if (defense.requireChallenge) {
      setPostFraudChallenge({
        isOpen: true,
        reason:
          defense.reason ||
          "偵測到短時間高頻或重複發文，請先完成真人驗證以防止大量刷文。",
        pendingData: data,
      });
      return false;
    }

    const moderationResult = {
      status: "approved" as const,
      ageRating: "所有年齡 (0-99歲)",
      reason: "免除 AI 內容審查與限制",
      stage: "開放發布",
    };

    const isPage = !!(data.isPagePost && data.pageId);
    const authorId = isPage ? data.pageId! : user.id;
    const authorName = isPage ? (data.pageName || user.name) : (user.name || "ualbber 會員");
    const authorAvatar = isPage ? (data.pageAvatar || user.avatar) : (user.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80");
    const authorHandle = isPage ? (data.pageHandle || "@page") : (user.username ? `@${user.username}` : "@ualbber_member");

    const newPost: Post = {
      id: "p_" + Date.now(),
      authorId,
      authorName,
      authorAvatar,
      authorHandle,
      content: data.content,
      hashtags: data.hashtags.length > 0 ? data.hashtags : extractHashtags(data.content),
      imageUrl: data.imageUrl || "",
      videoUrl: data.videoUrl,
      isPrivate: !!data.isPrivate || data.visibility === "private",
      visibility: data.visibility || (data.isPrivate ? "private" : "public"),
      cardStyle: data.cardStyle,
      attachments: data.attachments,
      poll: data.poll,
      expiresAt: data.expiresAt,
      ...(data.scheduledAt ? { scheduledAt: data.scheduledAt } : {}),
      location: data.location,
      imageLocation: data.imageLocation,
      imageTaggedUserIds: data.imageTaggedUserIds,
      pageId: data.pageId,
      pageName: data.pageName,
      pageAvatar: data.pageAvatar,
      pageHandle: data.pageHandle,
      isPagePost: isPage,
      fanClubOnly: data.fanClubOnly,
      fanClubPriority: data.fanClubPriority,
      sharedPost: data.sharedPost,
      createdAt: data.scheduledAt || new Date().toISOString(),
      likes: 0,
      likedByMe: false,
      savedByMe: false,
      commentsCount: 0,
      moderation: {
        status: moderationResult.status,
        ageRating: moderationResult.ageRating,
        reason: moderationResult.reason,
        stage: moderationResult.stage,
        hasAppealed: false,
        appealStage: "none",
      },
    };

    await savePostToFirestore(newPost);
    setPosts((prev) => [newPost, ...prev.filter((p) => p.id !== newPost.id)]);

    // If page post, push notification to all followers
    if (isPage && data.pageId) {
      const targetPage = pages.find((p) => p.id === data.pageId);
      if (targetPage && targetPage.followers && targetPage.followers.length > 0) {
        targetPage.followers.forEach((f) => {
          if (f.userId !== user.id) {
            const pageNotif: Notification = {
              id: `notif_page_post_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
              userId: f.userId,
              type: "page_post",
              title: `${targetPage.name} 發布了新貼文！`,
              message: `${targetPage.name} 剛剛發布了新動態：「${data.content.slice(0, 40)}」`,
              createdAt: new Date().toISOString(),
              read: false,
              postId: newPost.id,
              senderId: targetPage.id,
              senderName: targetPage.name,
              senderAvatar: targetPage.avatar,
            };
            saveNotificationToFirestore(pageNotif);
          }
        });
      }
    }

    // Notify users mentioned with @
    notifyMentionedUsers({ content: data.content, post: newPost, senderUser: currentRealUser });

    setIsCreatePostPageOpen(false);
    setActiveTab("home");
    return true;
  };

  // Vote on Poll Option
  const handleVotePoll = async (postId: string, optionId: string) => {
    const targetPost = postsRef.current.find((p) => p.id === postId);
    if (!targetPost || !targetPost.poll) return;

    const pollExpMs = new Date(targetPost.poll.expiresAt).getTime();
    const isEnded = Boolean(targetPost.poll.isEnded || (!isNaN(pollExpMs) && pollExpMs <= Date.now()));
    const alreadyVoted = targetPost.poll.options.some((opt) =>
      opt.votedUserIds?.includes(user.id)
    );
    if (alreadyVoted || isEnded) return;

    const updatedOptions = targetPost.poll.options.map((opt) => {
      if (opt.id === optionId) {
        return {
          ...opt,
          votes: (opt.votes || 0) + 1,
          votedUserIds: [...(opt.votedUserIds || []), user.id],
        };
      }
      return opt;
    });

    const updatedPost: Post = {
      ...targetPost,
      poll: {
        ...targetPost.poll,
        options: updatedOptions,
      },
    };

    setPosts((prev) => prev.map((p) => (p.id === postId ? updatedPost : p)));
    await savePostToFirestore(updatedPost);
  };

  const handleDeletePost = async (postId: string) => {
    setIsActionLoading(true);
    setActionLoadingText("正在從 ualbber 社群雲端資料庫永久刪除貼文...");
    try {
      await deletePostFromFirestore(postId);
    } catch (err) {
      console.error("Delete post error from Firestore:", err);
    } finally {
      setPosts((prev) => {
        const updated = prev.filter((p) => p.id !== postId);
        localStorage.setItem("ualbber_posts", JSON.stringify(updated));
        return updated;
      });
      setIsActionLoading(false);
    }
  };

  const handleEditPost = async (
    postId: string,
    newContent?: string,
    newImageUrl?: string,
    isPrivate?: boolean,
    customHashtags?: string[],
    extraOptions?: {
      videoUrl?: string;
      visibility?: PostVisibility;
      cardStyle?: CardStyleConfig;
      attachments?: AttachmentItem[];
      poll?: PollData;
      expiresAt?: string;
      scheduledAt?: string;
      hasScheduledAtUpdate?: boolean;
      location?: { name: string };
      imageLocation?: string;
      imageTaggedUserIds?: string[];
      fanClubOnly?: boolean;
      fanClubPriority?: boolean;
      sharedPost?: SharedPostSnippet;
    }
  ) => {
    const targetPost = posts.find((p) => p.id === postId);
    if (!targetPost) return;

    const content = newContent !== undefined ? newContent : targetPost.content;
    const hashtags = customHashtags || (newContent !== undefined ? extractHashtags(newContent) : targetPost.hashtags);

    let moderationResult = targetPost.moderation;
    const finalIsPrivate = isPrivate !== undefined ? isPrivate : targetPost.isPrivate;

    // AI Re-moderation for public post edits
    if (!finalIsPrivate && newContent !== undefined) {
      try {
        const response = await fetch("/api/moderate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content: content,
            isPrivate: finalIsPrivate,
          }),
        });
        const resData = await response.json();
        if (resData) {
          moderationResult = {
            ...moderationResult,
            status: resData.allowed ? "approved" : "restricted",
            ageRating: resData.ageRating || "所有年齡 (0-99歲)",
            reason: resData.reason || "完成內容分類與年齡把關",
            stage: resData.stage || "AI 安全審查 (內容修改更新)",
          };
        }
      } catch (err) {
        console.warn("AI Moderation re-check error:", err);
      }
    } else if (finalIsPrivate) {
      moderationResult = {
        status: "approved",
        ageRating: "不限 (私人)",
        reason: "私人貼文免除 AI 審查",
        stage: "AI 安全審查",
      };
    }

    const updatedPost: Post = {
      ...targetPost,
      content,
      imageUrl: newImageUrl !== undefined ? newImageUrl : targetPost.imageUrl,
      isPrivate: finalIsPrivate,
      hashtags,
      moderation: moderationResult,
      ...(extraOptions?.videoUrl !== undefined ? { videoUrl: extraOptions.videoUrl } : {}),
      ...(extraOptions?.visibility !== undefined ? { visibility: extraOptions.visibility } : {}),
      ...(extraOptions?.cardStyle !== undefined ? { cardStyle: extraOptions.cardStyle } : {}),
      ...(extraOptions?.attachments !== undefined ? { attachments: extraOptions.attachments } : {}),
      ...(extraOptions?.poll !== undefined ? { poll: extraOptions.poll } : {}),
      ...(extraOptions?.expiresAt !== undefined ? { expiresAt: extraOptions.expiresAt } : {}),
      ...(extraOptions?.location !== undefined ? { location: extraOptions.location } : {}),
      ...(extraOptions?.imageLocation !== undefined ? { imageLocation: extraOptions.imageLocation } : {}),
      ...(extraOptions?.imageTaggedUserIds !== undefined ? { imageTaggedUserIds: extraOptions.imageTaggedUserIds } : {}),
      ...(extraOptions?.fanClubOnly !== undefined ? { fanClubOnly: extraOptions.fanClubOnly } : {}),
      ...(extraOptions?.fanClubPriority !== undefined ? { fanClubPriority: extraOptions.fanClubPriority } : {}),
      ...(extraOptions?.sharedPost !== undefined ? { sharedPost: extraOptions.sharedPost } : {}),
    };

    if (extraOptions?.hasScheduledAtUpdate) {
      if (extraOptions.scheduledAt) {
        updatedPost.scheduledAt = extraOptions.scheduledAt;
        updatedPost.createdAt = extraOptions.scheduledAt;
      } else {
        delete updatedPost.scheduledAt;
        if (targetPost.scheduledAt && new Date(targetPost.scheduledAt).getTime() > Date.now()) {
          updatedPost.createdAt = new Date().toISOString();
        }
      }
    }

    await savePostToFirestore(updatedPost);
    setPosts((prev) => prev.map((p) => (p.id === postId ? updatedPost : p)));

    // Notify users mentioned with @ in edited post
    notifyMentionedUsers({ content, post: updatedPost, senderUser: currentRealUser });
  };

  const handlePublishScheduledPostNow = async (postId: string) => {
    const targetPost = posts.find((p) => p.id === postId);
    if (!targetPost) return;
    const publishedPost: Post = {
      ...targetPost,
      createdAt: new Date().toISOString(),
    };
    delete publishedPost.scheduledAt;
    await savePostToFirestore(publishedPost);
    setPosts((prev) => prev.map((p) => (p.id === postId ? publishedPost : p)));
    setScheduleNowTick(Date.now());
    const snippet = (publishedPost.content || "").trim().slice(0, 40) || "排程貼文";
    const schedNotif: Notification = {
      id: `notif_sched_${publishedPost.id}`,
      userId: user.id,
      type: "system",
      title: "排程貼文已發布！",
      message: `您的排程貼文「${snippet}${publishedPost.content && publishedPost.content.length > 40 ? "…" : ""}」已成功發布上線。`,
      postId: publishedPost.id,
      createdAt: new Date().toISOString(),
      read: false,
    };
    try {
      const seenRaw = localStorage.getItem("ualbber_notified_scheduled_posts");
      const parsedSeen = safeJsonParse<string[]>(seenRaw, []);
      const seenList = Array.isArray(parsedSeen) ? parsedSeen : [];
      if (!seenList.includes(publishedPost.id)) {
        localStorage.setItem(
          "ualbber_notified_scheduled_posts",
          JSON.stringify([...seenList.slice(-199), publishedPost.id])
        );
      }
    } catch {
      // ignore storage errors
    }
    void saveNotificationToFirestore(schedNotif).catch(() => {});
    setNotifications((prev) =>
      prev.some((n) => n.id === schedNotif.id) ? prev : [schedNotif, ...prev]
    );
    showToast("貼文已立即發布！", "success");
  };

  // Submit Post Appeal (Stage 2: AI 深度二審 / Stage 3: ualbber 官方團隊人工三審)
  const handleSubmitAppeal = async (postId: string, userReason: string, isThirdStage?: boolean) => {
    const targetPost = posts.find((p) => p.id === postId);
    if (!targetPost) return;

    if (isThirdStage) {
      // Stage 3: Submit to ualbber Official Admin Team for Manual Review
      const updatedPost: Post = {
        ...targetPost,
        moderation: {
          ...targetPost.moderation,
          stage: "ualbber 官方團隊 (三審人工審查中)",
          appealStage: "third_requested",
          thirdStageReason: userReason,
        },
      };

      await savePostToFirestore(updatedPost);
      setPosts((prev) => prev.map((p) => (p.id === postId ? updatedPost : p)));

      // Notify admin team
      const adminNotif: Notification = {
        id: "n_3rd_" + Date.now(),
        userId: "u_admin_ualbber",
        type: "manual_review_request",
        title: `貼文三審人工審查申請 (${user.name})`,
        message: `使用者「${user.name}」對貼文提出的 ualbber 官方團隊三審人工審查申請。申訴說明：${userReason || "無"}`,
        createdAt: new Date().toISOString(),
        read: false,
        postId: postId,
        reporterId: user.id,
        reporterName: user.name,
        appealReason: userReason,
        appealStatus: "pending",
      };
      await saveNotificationToFirestore(adminNotif);
      if (checkIsAdmin(user)) {
        setNotifications((prev) => [adminNotif, ...prev]);
      }

      // Notify user confirmation
      const userNotif: Notification = {
        id: "n_3rd_usr_" + Date.now(),
        userId: user.id,
        type: "system",
        title: "ualbber 官方團隊三審受理通知",
        message: `您的貼文三審申請已成功送達 ualbber 官方團隊！管理人員將於 24 小時內完成人工親自覆核。`,
        createdAt: new Date().toISOString(),
        read: false,
        postId: postId,
      };
      await saveNotificationToFirestore(userNotif);
      setNotifications((prev) => [userNotif, ...prev]);

      return;
    }

    // Stage 2: AI Precision Review
    try {
      const authHeaders = await getAuthHeaders(true);
      const res = await fetch("/api/gemini/appeal", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          content: targetPost.content,
          previousRating: targetPost.moderation.ageRating,
          userReason,
        }),
      });

      const resData = await res.json();

      const updatedAgeRating = resData.ageRating || "所有年齡 (0-99歲)";
      const updatedReason = resData.reason || "ualbber 內容深度二審完成";

      const updatedPost: Post = {
        ...targetPost,
        moderation: {
          status: resData.allowed ? "approved" : "restricted",
          ageRating: updatedAgeRating,
          reason: updatedReason,
          stage: "ualbber 內容安全 (二審)",
          hasAppealed: true,
          appealStage: "second_completed",
          userAppealReason: userReason,
          secondStageReason: updatedReason,
        },
      };

      await savePostToFirestore(updatedPost);

      // Update Post state
      setPosts((prev) =>
        prev.map((p) => (p.id === postId ? updatedPost : p))
      );

      // Create Notification
      const newNotif: Notification = {
        id: "n_appeal_" + Date.now(),
        userId: user.id,
        type: "appeal_complete",
        title: "ualbber 內容二審 (深度申訴) 結果通知",
        message: `您的貼文二審複審完成，最新分級為：【${updatedAgeRating}】 (${updatedReason})。如有異議，可進一步申請 ualbber 官方團隊三審人工審查。`,
        createdAt: new Date().toISOString(),
        read: false,
        postId,
        ageRating: updatedAgeRating,
        stage: "ualbber 內容安全 (二審)",
      };

      await saveNotificationToFirestore(newNotif);
      setNotifications((prev) => [newNotif, ...prev]);
    } catch (err) {
      console.error("ualbber Appeal Failed:", err);
      throw err;
    }
  };

  // Handle Birthdate Modification Request
  const handleRequestBirthDateChange = async (
    newBirthDate: string,
    reason: string
  ) => {
    // 免審查直接生效判斷：若原本未設定生日或帶有首次免審查標記
    if (!user.birthDate || reason === "首次免審查設定") {
      const updated: User = {
        ...userRef.current,
        birthDate: newBirthDate,
      };
      skipNextUserFirestoreSyncRef.current = true;
      setUser(updated);
      void saveUserToFirestore(updated);

      const newNotif: Notification = {
        id: "n_birth_first_" + Date.now(),
        userId: user.id,
        type: "system",
        title: "生日年齡設定成功 (免審查)",
        message: `您已成功補設定生日為 ${newBirthDate}！系統已自動套用適齡防護防護機制。`,
        createdAt: new Date().toISOString(),
        read: false,
      };
      saveNotificationToFirestore(newNotif);
      setNotifications((prev) => [newNotif, ...prev]);
      return { approved: true, reason: "首次設定免待審查，直接更新生效" };
    }

    try {
      const authHeaders = await getAuthHeaders(true);
      const res = await fetch("/api/groq/modify-birthdate", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          currentBirthDate: user.birthDate,
          newBirthDate,
          reason,
          registeredAt: user.registeredAt,
        }),
      });

      const resData = await res.json();

      if (resData.approved) {
        const updated: User = {
          ...userRef.current,
          birthDate: newBirthDate,
        };
        skipNextUserFirestoreSyncRef.current = true;
        setUser(updated);
        void saveUserToFirestore(updated);

        const newNotif: Notification = {
          id: "n_birth_" + Date.now(),
          userId: user.id,
          type: "system",
          title: "系統審核通過：生日變更成功",
          message: `您申請將生日修改為 ${newBirthDate} 已通過審核！結論：${resData.reason}。(${resData.accountAgeText || ""})`,
          createdAt: new Date().toISOString(),
          read: false,
        };
        saveNotificationToFirestore(newNotif);
        setNotifications((prev) => [newNotif, ...prev]);
        return resData;
      } else {
        const newNotif: Notification = {
          id: "n_birth_fail_" + Date.now(),
          userId: user.id,
          type: "system",
          title: "系統審核退回：生日變更申請未通過",
          message: `您申請將生日修改為 ${newBirthDate} 未通過審核。原因：${resData.reason}。(${resData.accountAgeText || ""})`,
          createdAt: new Date().toISOString(),
          read: false,
        };
        saveNotificationToFirestore(newNotif);
        setNotifications((prev) => [newNotif, ...prev]);
        return resData;
      }
    } catch (err) {
      console.error("Birthdate change request error:", err);
      throw err;
    }
  };

  const currentUserIsAdmin = isAdminUser;

  const visibleNotifications = useMemo(() => {
    if (!user?.id) return [];
    return notifications.filter((n) => {
      if (!n) return false;
      if (n.userId === user.id || n.userId === "all") return true;
      if (
        currentUserIsAdmin &&
        (n.userId === "admin" || n.userId === "u_admin_ualbber") &&
        n.type !== "penalty_notice"
      ) {
        return true;
      }
      return false;
    });
  }, [notifications, user?.id, currentUserIsAdmin]);

  notificationsRef.current = visibleNotifications;

  const handleMarkAllNotificationsRead = useCallback(() => {
    const targetList = notificationsRef.current;
    const unreadList = targetList.filter((n) => !n.read);
    if (unreadList.length === 0) return;

    const unreadIds = new Set(unreadList.map((n) => n.id));
    notificationsRef.current = targetList.map((n) =>
      unreadIds.has(n.id) ? { ...n, read: true } : n
    );
    setNotifications((prev) => {
      const hasUnread = prev.some((n) => unreadIds.has(n.id) && !n.read);
      if (!hasUnread) return prev;
      return prev.map((n) =>
        unreadIds.has(n.id) && !n.read ? { ...n, read: true } : n
      );
    });
    void markAllNotificationsReadInFirestore(unreadList);
  }, []);

  const unreadNotificationsCount = visibleNotifications.filter((n) => !n.read).length;

  // ==========================================
  // FRIEND SYSTEM HANDLERS
  // ==========================================

  // 1. 發送好友邀請
  const handleSendFriendRequest = async (targetUserId: string) => {
    if (!targetUserId || targetUserId === user.id) return;

    const currentSent = user.sentFriendRequests || [];
    if (currentSent.includes(targetUserId)) return;

    const updatedUser = {
      ...user,
      sentFriendRequests: [...currentSent, targetUserId],
    };
    skipNextUserFirestoreSyncRef.current = true;
    setUser(updatedUser);
    setAllUsers((prev) =>
      prev.map((u) => (u.id === updatedUser.id ? updatedUser : u))
    );
    void saveUserToFirestore(updatedUser);

    const targetUser = allUsers.find((u) => u.id === targetUserId);
    if (targetUser) {
      const targetReceived = targetUser.receivedFriendRequests || [];
      if (!targetReceived.includes(user.id)) {
        const updatedTarget = {
          ...targetUser,
          receivedFriendRequests: [...targetReceived, user.id],
        };
        void addFriendRequestToTargetUser(targetUserId, user.id);
        setAllUsers((prev) =>
          prev.map((u) => (u.id === targetUserId ? updatedTarget : u))
        );
      }
    }

    const newNotif: Notification = {
      id: "n_freq_" + Date.now() + "_" + Math.random().toString(36).substring(2, 6),
      userId: targetUserId,
      type: "friend_request",
      title: "收到好友邀請",
      message: `${user.name} (@${user.username || "user"}) 想要加您為好友！`,
      createdAt: new Date().toISOString(),
      read: false,
      senderId: user.id,
      senderName: user.name,
      senderAvatar: user.avatar,
      senderHandle: user.username,
      friendRequestStatus: "pending",
    };

    await saveNotificationToFirestore(newNotif);
  };

  // 2. 取消好友邀請
  const handleCancelFriendRequest = async (targetUserId: string) => {
    if (!targetUserId) return;

    const currentSent = user.sentFriendRequests || [];
    const updatedUser = {
      ...user,
      sentFriendRequests: currentSent.filter((id) => id !== targetUserId),
    };
    skipNextUserFirestoreSyncRef.current = true;
    setUser(updatedUser);
    setAllUsers((prev) =>
      prev.map((u) => (u.id === updatedUser.id ? updatedUser : u))
    );
    void saveUserToFirestore(updatedUser);

    const targetUser = allUsers.find((u) => u.id === targetUserId);
    if (targetUser) {
      const targetReceived = targetUser.receivedFriendRequests || [];
      const updatedTarget = {
        ...targetUser,
        receivedFriendRequests: targetReceived.filter((id) => id !== user.id),
      };
      void removeFriendRequestFromTargetUser(targetUserId, user.id);
      setAllUsers((prev) =>
        prev.map((u) => (u.id === targetUserId ? updatedTarget : u))
      );
    }
  };

  // 3. 同意好友邀請
  const handleAcceptFriendRequest = async (notif: Notification) => {
    const senderId = notif.senderId;
    if (!senderId) return;

    recentlyRemovedFriendIdsRef.current.delete(senderId);

    const currentFriends = user.friends || [];
    const currentReceived = user.receivedFriendRequests || [];

    const updatedFriends = currentFriends.includes(senderId)
      ? currentFriends
      : [...currentFriends, senderId];

    const updatedUser = {
      ...user,
      friends: updatedFriends,
      receivedFriendRequests: currentReceived.filter((id) => id !== senderId),
    };

    skipNextUserFirestoreSyncRef.current = true;
    setUser(updatedUser);
    void saveUserToFirestore(updatedUser);

    const senderUser = allUsers.find((u) => u.id === senderId);
    let updatedSender = senderUser;
    if (senderUser) {
      const senderFriends = senderUser.friends || [];
      const senderSent = senderUser.sentFriendRequests || [];

      const updatedSenderFriends = senderFriends.includes(user.id)
        ? senderFriends
        : [...senderFriends, user.id];

      updatedSender = {
        ...senderUser,
        friends: updatedSenderFriends,
        sentFriendRequests: senderSent.filter((id) => id !== user.id),
      };

      void acceptFriendRequestOnSenderUser(senderId, user.id);
    }

    setAllUsers((prev) =>
      prev.map((u) => {
        if (u.id === updatedUser.id) return updatedUser;
        if (updatedSender && u.id === senderId) return updatedSender;
        return u;
      })
    );

    const updatedNotif: Notification = {
      ...notif,
      read: true,
      friendRequestStatus: "accepted",
    };
    saveNotificationToFirestore(updatedNotif);
    setNotifications((prev) =>
      prev.map((n) => (n.id === notif.id ? updatedNotif : n))
    );

    const acceptNotif: Notification = {
      id: "n_facc_" + Date.now() + "_" + Math.random().toString(36).substring(2, 6),
      userId: senderId,
      type: "friend_accept",
      title: "好友邀請已通過",
      message: `${user.name} (@${user.username || "user"}) 已接受您的好友邀請，你們現在是好友了！`,
      createdAt: new Date().toISOString(),
      read: false,
      senderId: user.id,
      senderName: user.name,
      senderAvatar: user.avatar,
      senderHandle: user.username,
    };
    saveNotificationToFirestore(acceptNotif);
  };

  // 4. 拒絕好友邀請
  const handleRejectFriendRequest = async (notif: Notification) => {
    const senderId = notif.senderId;
    if (senderId) {
      const currentReceived = user.receivedFriendRequests || [];
      const updatedUser = {
        ...user,
        receivedFriendRequests: currentReceived.filter((id) => id !== senderId),
      };
      skipNextUserFirestoreSyncRef.current = true;
      setUser(updatedUser);
      setAllUsers((prev) =>
        prev.map((u) => (u.id === updatedUser.id ? updatedUser : u))
      );
      void saveUserToFirestore(updatedUser);
    }

    const updatedNotif: Notification = {
      ...notif,
      read: true,
      friendRequestStatus: "rejected",
    };
    saveNotificationToFirestore(updatedNotif);
    setNotifications((prev) =>
      prev.map((n) => (n.id === notif.id ? updatedNotif : n))
    );
  };

  // 5. 解除好友關係（原子移除雙向好友清單並抑制快照競態復活）
  const handleRemoveFriend = async (targetUserId: string) => {
    if (!targetUserId || !user?.id) return;

    recentlyRemovedFriendIdsRef.current.set(targetUserId, Date.now());

    const currentFriends = user.friends || [];
    const updatedUser: User = {
      ...user,
      friends: currentFriends.filter((id) => id !== targetUserId),
    };
    skipNextUserFirestoreSyncRef.current = true;
    setUser(updatedUser);
    try {
      localStorage.setItem("ualbber_user", JSON.stringify(updatedUser));
    } catch {
      // ignore storage error
    }

    const targetUser = allUsers.find((u) => u.id === targetUserId);
    const updatedTarget = targetUser
      ? {
          ...targetUser,
          friends: (targetUser.friends || []).filter((id) => id !== user.id),
        }
      : undefined;

    setAllUsers((prev) =>
      prev.map((u) => {
        if (u.id === updatedUser.id) return updatedUser;
        if (updatedTarget && u.id === targetUserId) return updatedTarget;
        return u;
      })
    );

    await removeFriendAtomic(user.id, targetUserId);
  };

  // Viewing other user's profile state
  const [viewingProfileUserId, setViewingProfileUserId] = useState<string | null>(null);

  const handleViewProfile = (targetUserId: string) => {
    if (!targetUserId) return;
    const cleanTargetId = targetUserId.trim().replace(/^@/, "");
    
    // Check if target is a FanPage
    const matchedPage = pages.find(
      (p) =>
        p.id === targetUserId ||
        p.id === cleanTargetId ||
        p.handle?.toLowerCase() === cleanTargetId.toLowerCase() ||
        p.name?.toLowerCase() === targetUserId.toLowerCase()
    );
    if (matchedPage) {
      setActivePageDetailId(matchedPage.id);
      setActiveTab("pages");
      return;
    }

    if (targetUserId === user.id || cleanTargetId === user.username?.toLowerCase()) {
      setViewingProfileUserId(null);
      setActiveTab("profile");
    } else {
      setViewingProfileUserId(targetUserId);
    }
  };

  const handleUpdateProfile = async (updated: { name: string; username: string; avatar: string; bio: string; banner?: string }) => {
    const cleanName = updated.name.trim();
    const cleanUsername = updated.username.trim().replace(/^@+/, "");
    const cleanAvatar = updated.avatar.trim();
    const cleanBio = updated.bio.trim();

    let nextBanner = user.banner;
    if ("banner" in updated) {
      const rawBanner = (updated.banner || "").trim();
      const canEditBanner = hasPlanTier(user, "pro");
      if (!rawBanner) {
        nextBanner = "";
      } else if (
        canEditBanner &&
        rawBanner.length <= 280000 &&
        (rawBanner.startsWith("https://") || rawBanner.startsWith("http://") || rawBanner.startsWith("data:image/"))
      ) {
        nextBanner = rawBanner;
      }
    }

    const updatedUser: User = {
      ...user,
      name: cleanName,
      username: cleanUsername,
      avatar: cleanAvatar,
      bio: cleanBio,
      ...(nextBanner !== undefined ? { banner: nextBanner } : {}),
    };

    const normalizeId = (id?: string) => (id || "").replace(/^google_/, "").trim();
    const ownedIds = new Set<string>(
      [
        user.id,
        firebaseUser?.uid,
        firebaseUser?.uid ? `google_${firebaseUser.uid}` : "",
        normalizeId(user.id),
      ].filter(Boolean) as string[]
    );
    const isOwnedAuthorId = (authorId?: string) => {
      if (!authorId) return false;
      return ownedIds.has(authorId) || ownedIds.has(normalizeId(authorId));
    };

    const oldHandleLower = (user.username || "").replace(/^@+/, "").trim().toLowerCase();

    skipNextUserFirestoreSyncRef.current = true;
    setUser(updatedUser);
    setAllUsers((prev) => {
      const idx = prev.findIndex(
        (u) => u && (isOwnedAuthorId(u.id) || (u.email && updatedUser.email && u.email.toLowerCase() === updatedUser.email.toLowerCase()))
      );
      if (idx !== -1) {
        const next = [...prev];
        next[idx] = { ...next[idx], ...updatedUser };
        return next;
      }
      return [...prev, updatedUser];
    });
    localStorage.setItem("ualbber_user", JSON.stringify(updatedUser));

    // Also update registered users cache in localStorage
    try {
      const rawReg = localStorage.getItem("ualbber_registered_users");
      const parsedReg = safeJsonParse<User[]>(rawReg, []);
      const regList: User[] = Array.isArray(parsedReg) ? parsedReg : [];
      const idx = regList.findIndex(
        (u) => isOwnedAuthorId(u.id) || (u.email && u.email.toLowerCase() === updatedUser.email?.toLowerCase())
      );
      if (idx !== -1) {
        regList[idx] = { ...regList[idx], ...updatedUser };
      } else {
        regList.push(updatedUser);
      }
      localStorage.setItem("ualbber_registered_users", JSON.stringify(regList));
    } catch (err) {
      console.error("Sync registered users error:", err);
    }

    await saveUserToFirestore(updatedUser);

    const syncTasks: Promise<unknown>[] = [];

    // Sync user's personal posts (skip fan page posts so page branding stays intact) & own sharedPost snippets
    const updatedPosts = posts.map((p) => {
      let changed = false;
      let nextPost = p;
      const isPage = Boolean(p.isPagePost || p.pageId);
      if (!isPage && isOwnedAuthorId(p.authorId)) {
        nextPost = {
          ...nextPost,
          authorName: cleanName,
          authorHandle: `@${cleanUsername}`,
          authorAvatar: cleanAvatar,
        };
        changed = true;
      }
      if (nextPost.sharedPost && isOwnedAuthorId(nextPost.sharedPost.authorId) && !nextPost.sharedPost.isPagePost) {
        nextPost = {
          ...nextPost,
          sharedPost: {
            ...nextPost.sharedPost,
            authorName: cleanName,
            authorHandle: `@${cleanUsername}`,
            authorAvatar: cleanAvatar,
          },
        };
        changed = true;
      }
      if (changed) {
        syncTasks.push(savePostToFirestore(nextPost).catch(() => {}));
        return nextPost;
      }
      return p;
    });
    setPosts(updatedPosts);
    localStorage.setItem("ualbber_posts", JSON.stringify(updatedPosts));

    // Sync user's comments author info (strictly match authorId, fallback only on legacy comment missing authorId with matching handle)
    const updatedComments = comments.map((c) => {
      const commentHandleLower = (c.authorHandle || "").replace(/^@+/, "").trim().toLowerCase();
      const isOwnComment =
        isOwnedAuthorId(c.authorId) ||
        (!c.authorId && Boolean(oldHandleLower) && commentHandleLower === oldHandleLower);
      if (isOwnComment) {
        const newComment = {
          ...c,
          authorId: c.authorId || user.id,
          authorName: cleanName,
          authorHandle: `@${cleanUsername}`,
          authorAvatar: cleanAvatar,
        };
        syncTasks.push(saveCommentToFirestore(newComment).catch(() => {}));
        return newComment;
      }
      return c;
    });
    setComments(updatedComments);
    localStorage.setItem("ualbber_comments", JSON.stringify(updatedComments));

    // Sync ownerName on fan pages owned by this user
    const updatedPages = pages.map((pg) => {
      if (isOwnedAuthorId(pg.ownerId) && pg.ownerName !== cleanName) {
        const nextPage = { ...pg, ownerName: cleanName };
        syncTasks.push(savePageToFirestore(nextPage).catch(() => {}));
        return nextPage;
      }
      return pg;
    });
    setPages(updatedPages);

    if (syncTasks.length > 0) {
      await Promise.allSettled(syncTasks);
    }
  };

  const handleDeleteComment = async (commentId: string, postId?: string) => {
    try {
      const targetComment = comments.find((c) => c.id === commentId);
      const targetPostId = postId || targetComment?.postId;
      pendingLocalCommentIdsRef.current.delete(commentId);

      await deleteCommentFromFirestore(commentId);
      const updated = comments.filter((c) => c.id !== commentId);
      setComments(updated);
      localStorage.setItem("ualbber_comments", JSON.stringify(updated));

      if (targetPostId) {
        const normTargetPostId = String(targetPostId).trim();
        const matchedPost = postsRef.current.find(
          (p) => String(p.id).trim() === normTargetPostId
        );
        const newCount = updated.filter(
          (c) => String(c.postId).trim() === normTargetPostId
        ).length;
        setPosts((prevPosts) =>
          prevPosts.map((p) =>
            String(p.id).trim() === normTargetPostId ? { ...p, commentsCount: newCount } : p
          )
        );
        if (matchedPost) {
          void updatePostCommentsCountInFirestore(matchedPost.id, newCount);
        }
      }
    } catch (err) {
      console.error("Delete comment error:", err);
    }
  };

  // Helper to check if a user is currently suspended/banned
  const isUserSuspended = (userId: string) => {
    const u = allUsers.find((target) => target.id === userId);
    if (!u) return false;
    if (u.isBanned) return true;
    if (u.bannedUntil && new Date(u.bannedUntil).getTime() > Date.now()) {
      return true;
    }
    return false;
  };

  const [scheduleNowTick, setScheduleNowTick] = useState<number>(() => Date.now());
  const hasFutureScheduledPost = useMemo(
    () =>
      posts.some(
        (p) => p.scheduledAt && new Date(p.scheduledAt).getTime() > scheduleNowTick
      ),
    [posts, scheduleNowTick]
  );

  const seenFutureScheduledIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!hasFutureScheduledPost) return;
    const intervalId = window.setInterval(() => {
      setScheduleNowTick(Date.now());
    }, 15 * 1000);
    return () => window.clearInterval(intervalId);
  }, [hasFutureScheduledPost]);

  useEffect(() => {
    if (!user?.id || user.isGuest) return;
    const raw = localStorage.getItem("ualbber_notified_scheduled_posts");
    const parsedSeen = safeJsonParse<string[]>(raw, []);
    const persistedSeen: string[] = Array.isArray(parsedSeen) ? parsedSeen : [];
    const persistedSet = new Set(persistedSeen);
    const newlyPublished: Post[] = [];

    for (const p of posts) {
      if (!p.scheduledAt) continue;
      const isOwner =
        p.authorId === user.id ||
        Boolean(
          p.pageId &&
            pages.some(
              (pg) =>
                pg.id === p.pageId &&
                (pg.ownerId === user.id || pg.members?.some((m) => m.userId === user.id))
            )
        );
      if (!isOwner) continue;

      const schedMs = new Date(p.scheduledAt).getTime();
      if (Number.isNaN(schedMs)) continue;

      if (schedMs > scheduleNowTick) {
        seenFutureScheduledIdsRef.current.add(p.id);
      } else if (
        (seenFutureScheduledIdsRef.current.has(p.id) || Date.now() - schedMs < 24 * 60 * 60 * 1000) &&
        !persistedSet.has(p.id)
      ) {
        persistedSet.add(p.id);
        seenFutureScheduledIdsRef.current.delete(p.id);
        newlyPublished.push(p);
      }
    }

    if (newlyPublished.length === 0) return;

    try {
      localStorage.setItem(
        "ualbber_notified_scheduled_posts",
        JSON.stringify(Array.from(persistedSet).slice(-200))
      );
    } catch {
      // ignore storage errors
    }

    for (const p of newlyPublished) {
      const snippet = (p.content || "").trim().slice(0, 40) || "排程貼文";
      const notif: Notification = {
        id: `notif_sched_${p.id}`,
        userId: user.id,
        type: "system",
        title: "排程貼文已發布！",
        message: `您的排程貼文「${snippet}${p.content && p.content.length > 40 ? "…" : ""}」已準時發布上線。`,
        postId: p.id,
        createdAt: new Date().toISOString(),
        read: false,
      };
      void saveNotificationToFirestore(notif).catch(() => {});
      setNotifications((prev) =>
        prev.some((n) => n.id === notif.id) ? prev : [notif, ...prev]
      );
    }
  }, [posts, pages, scheduleNowTick, user?.id, user?.isGuest]);

  // Filter posts based on active hashtag or current view
  const allOwnedPosts = posts.filter((p) => {
    if (p.authorId === user.id) return true;
    if (p.pageId && pages.some((pg) => pg.id === p.pageId && (pg.ownerId === user.id || pg.ownerName === user.name || pg.members?.some((m) => m.userId === user.id)))) {
      return true;
    }
    return false;
  });
  const scheduledUserPosts = allOwnedPosts
    .filter((p) => p.scheduledAt && new Date(p.scheduledAt).getTime() > scheduleNowTick)
    .sort((a, b) => new Date(a.scheduledAt || a.createdAt).getTime() - new Date(b.scheduledAt || b.createdAt).getTime());
  const userPosts = allOwnedPosts.filter(
    (p) => !(p.scheduledAt && new Date(p.scheduledAt).getTime() > scheduleNowTick)
  );
  const savedPosts = posts.filter((p) => {
    if (isUserSuspended(p.authorId)) return false;
    return Array.isArray(p.savedUserIds) ? p.savedUserIds.includes(user.id) : p.savedByMe;
  });

  const filteredFeedPosts = useMemo(
    () =>
      posts.filter((p) => {
        // 排程貼文尚未到達發布時間前，暫不顯示於動態牆
        if (p.scheduledAt && new Date(p.scheduledAt).getTime() > scheduleNowTick) {
          return false;
        }
        // 帳號停權中之貼文暫時隱藏 (復權後自動恢復)
        if (isUserSuspended(p.authorId)) {
          return false;
        }
        // Hide private posts created by other users (Even admins cannot view other users' private posts)
        if (p.isPrivate && p.authorId !== user.id) {
          return false;
        }
        if (
          personalization.enabled &&
          personalization.notInterestedPostIds.includes(p.id)
        ) {
          return false;
        }
        if (selectedHashtagFilter) {
          return p.hashtags.includes(selectedHashtagFilter);
        }
        return true;
      }),
    [
      posts,
      allUsers,
      user.id,
      personalization.enabled,
      personalization.notInterestedPostIds,
      selectedHashtagFilter,
      scheduleNowTick,
    ]
  );

  const filteredFeedPostsRef = useRef<Post[]>(filteredFeedPosts);
  filteredFeedPostsRef.current = filteredFeedPosts;

  // 穩定的排序 ID 清單：僅於進入首頁、貼文集合變動、切換個人化設定、重設資料或標記不感興趣時重新計算，避免閱讀時卡片跳動
  const feedIdSignature = useMemo(
    () => filteredFeedPosts.map((p) => p.id).join(","),
    [filteredFeedPosts]
  );
  const [rankedPostIds, setRankedPostIds] = useState<string[]>([]);

  useEffect(() => {
    if (activeTab !== "home" && rankedPostIds.length > 0) return;
    const ranked = rankFeedPosts({
      posts: filteredFeedPostsRef.current,
      user: userRef.current,
      pages: pagesRef.current,
      allUsers: allUsersRef.current,
      personalization: personalizationRef.current,
      comments: commentsRef.current,
      focusedPostId,
      sessionSeed: sessionSeedRef.current,
    });
    setRankedPostIds(ranked.map((p) => p.id));
  }, [
    feedIdSignature,
    activeTab,
    rankRevision,
    focusedPostId,
    selectedHashtagFilter,
    personalization.enabled,
    user.id,
  ]);

  const displayedFeedPosts = useMemo(() => {
    const byId = new Map<string, Post>();
    for (const p of filteredFeedPosts) {
      byId.set(p.id, p);
    }
    const ordered: Post[] = [];
    const seen = new Set<string>();
    for (const id of rankedPostIds) {
      const post = byId.get(id);
      if (post) {
        ordered.push(post);
        seen.add(id);
      }
    }
    for (const p of filteredFeedPosts) {
      if (!seen.has(p.id)) {
        ordered.unshift(p);
      }
    }
    return ordered;
  }, [filteredFeedPosts, rankedPostIds]);

  // Reset feed segment count when returning home or changing hashtag filter
  useEffect(() => {
    setLoadedSegmentsCount(1);
  }, [activeTab, selectedHashtagFilter]);

  const handleAdvanceFeedSegment = useCallback(() => {
    setLoadedSegmentsCount((prev) => {
      const maxSegments = Math.max(1, Math.ceil(displayedFeedPosts.length / FEED_SEGMENT_SIZE));
      return prev < maxSegments ? prev + 1 : prev;
    });
  }, [displayedFeedPosts.length]);

  // Fan Page Handlers
  const handleUpdatePage = async (page: FanPage) => {
    await savePageToFirestore(page);
    setPages((prev) => prev.map((p) => (p.id === page.id ? page : p)));
  };

  const handleDeletePage = async (pageId: string) => {
    await deletePageFromFirestore(pageId);
    setPages((prev) => prev.filter((p) => p.id !== pageId));
  };

  const handleApplyPage = async (data: { name: string; handle: string; avatar: string; banner?: string; bio: string; tags: string[] }) => {
    const existing = pages.find((p) => p.ownerId === user.id);
    if (existing && existing.status === "approved") {
      throw new Error("您已經擁有審核通過的粉絲專頁！目前每位使用者限制建立 1 個粉專。");
    }

    const pageId = existing ? existing.id : `page_${Date.now()}`;
    const newPage: FanPage = {
      ...(existing || {}),
      id: pageId,
      ownerId: user.id,
      name: data.name,
      handle: data.handle.startsWith("@") ? data.handle : `@${data.handle}`,
      avatar: data.avatar,
      banner: data.banner || existing?.banner,
      bio: data.bio,
      tags: data.tags,
      rules: existing?.rules || "歡迎來到粉專！請遵守社群守則，友善理性交流。",
      status: "pending",
      members: existing?.members || [
        {
          userId: user.id,
          userName: user.name || "創作者",
          userAvatar: user.avatar || "",
          userHandle: user.username ? `@${user.username}` : "@creator",
          role: "admin",
          addedAt: new Date().toISOString(),
        },
      ],
      followers: existing?.followers || [],
      followerCount: existing?.followerCount || 0,
      fanClubSettings: existing?.fanClubSettings || {
        enabled: false,
        minFollowDays: 10,
        requireCheckIn: false,
        minCheckInDays: 7,
      },
      checkIns: existing?.checkIns || {},
      createdAt: existing?.createdAt || new Date().toISOString(),
    };

    await savePageToFirestore(newPage);
    localStorage.setItem("ualbber_has_page_" + user.id, "true");
    localStorage.setItem(
      "ualbber_creator_invite_snooze_until",
      new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString()
    );
    setPages((prev) => {
      const withoutExisting = prev.filter((p) => p.id !== pageId);
      const updated = [newPage, ...withoutExisting];
      try {
        localStorage.setItem("ualbber_pages", JSON.stringify(updated));
      } catch (e) {
        console.error(e);
      }
      return updated;
    });

    // Send confirmation notification to user
    const notif: Notification = {
      id: `notif_page_apply_${Date.now()}`,
      userId: user.id,
      type: "system",
      title: "粉專申請已送出審核",
      message: `您申請建立的粉專「${data.name}」已提交人工審核，審核通過後將會立即通知您！`,
      createdAt: new Date().toISOString(),
      read: false,
    };
    await saveNotificationToFirestore(notif);
  };

  const handleToggleFollowPage = async (pageId: string) => {
    const targetPage = pages.find((p) => p.id === pageId);
    if (!targetPage) return;

    const isFollowing = targetPage.followers?.some((f) => f.userId === user.id);
    let updatedFollowers = targetPage.followers || [];

    if (isFollowing) {
      updatedFollowers = updatedFollowers.filter((f) => f.userId !== user.id);
    } else {
      updatedFollowers = [
        ...updatedFollowers,
        { userId: user.id, followedAt: new Date().toISOString() },
      ];

      // Notify page owner
      if (targetPage.ownerId !== user.id) {
        const notif: Notification = {
          id: `notif_follow_page_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
          userId: targetPage.ownerId,
          type: "system",
          title: "獲得新粉專追蹤者！",
          message: `${user.name} 開始追蹤了您的粉專「${targetPage.name}」！`,
          createdAt: new Date().toISOString(),
          read: false,
          senderId: user.id,
          senderName: user.name,
          senderAvatar: user.avatar,
        };
        await saveNotificationToFirestore(notif);
      }
    }

    const updatedPage: FanPage = {
      ...targetPage,
      followers: updatedFollowers,
      followerCount: updatedFollowers.length,
      updatedAt: new Date().toISOString(),
    };

    await handleUpdatePage(updatedPage);
  };

  const handleCheckInPage = async (pageId: string) => {
    const targetPage = pages.find((p) => p.id === pageId);
    if (!targetPage) return;

    const todayStr = new Date().toISOString().split("T")[0];
    const userCheckIns = targetPage.checkIns?.[user.id] || [];
    if (userCheckIns.includes(todayStr)) return;

    const updatedPage: FanPage = {
      ...targetPage,
      checkIns: {
        ...(targetPage.checkIns || {}),
        [user.id]: [...userCheckIns, todayStr],
      },
      updatedAt: new Date().toISOString(),
    };

    await handleUpdatePage(updatedPage);
  };

  const handleLogin = async (
    userProfile?: Partial<User>,
    options?: { skipVerification?: boolean; initialFriendRequestIds?: string[] }
  ) => {
    if (isLoginBlindsActive) return;

    setIsLoginDataLoaded(false);
    setIsLoginBlindsActive(true);
    setIsPostsLoading(true);

    let preparedUser: User | null = null;
    let preparedPosts: Post[] | null = null;
    let pendingVerifyCtx: VerifyContextKind | null = null;

    try {
      if (userProfile) {
        const userId = userProfile.id || `u_${Date.now()}`;
        let existingUser: User | null = null;
        try {
          existingUser = await fetchUserFromFirestore(userId);
        } catch (e) {
          console.warn("Fetch user from firestore warning:", e);
        }

        const baseUser: User = {
          ...(existingUser || {}),
          ...userProfile,
          id: userId,
          username: userProfile.username || existingUser?.username || "ualbber_user",
          email: userProfile.email || existingUser?.email || "",
          name: userProfile.name || existingUser?.name || "ualbber 會員",
          avatar:
            userProfile.avatar ||
            existingUser?.avatar ||
            "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
          birthDate: userProfile.birthDate ?? existingUser?.birthDate ?? "",
          bio: userProfile.bio || existingUser?.bio || "分享生活的點滴",
          registeredAt:
            userProfile.registeredAt || existingUser?.registeredAt || new Date().toISOString(),
          hasCompletedBirthDatePrompt: true,
          isGuest: userProfile.isGuest ?? existingUser?.isGuest ?? false,
          timeLimit: userProfile.timeLimit || existingUser?.timeLimit,
        };

        const currentDevId = getOrCreateDeviceId();
        const knownIds = Array.isArray(baseUser.knownDeviceIds) ? baseUser.knownDeviceIds : [];
        const trustedList = Array.isArray(baseUser.trustedDevices) ? baseUser.trustedDevices : [];
        const isKnownOrTrusted =
          knownIds.includes(currentDevId) || trustedList.some((d) => d.id === currentDevId);
        const hasSecondaryVerify =
          Boolean(baseUser.device2faEnabled) ||
          Boolean(baseUser.email2faEnabled) ||
          trustedList.length > 0;
        const requiresSecondaryVerify =
          !options?.skipVerification &&
          !baseUser.isGuest &&
          hasSecondaryVerify &&
          !isKnownOrTrusted;

        if (requiresSecondaryVerify) {
          preparedUser = baseUser;
          pendingVerifyCtx =
            trustedList.length > 0 || baseUser.device2faEnabled || baseUser.email2faEnabled
              ? "new_device"
              : "login_2fa";
        } else {
          const newUser = baseUser.isGuest ? baseUser : registerSessionForUser(baseUser, true);
          preparedUser = newUser;
          localStorage.setItem("ualbber_user", JSON.stringify(newUser));
          saveUserToFirestore(newUser).catch(() => {});
        }

        // Send initial friend invitations selected in the onboarding wizard
        if (
          options?.initialFriendRequestIds &&
          options.initialFriendRequestIds.length > 0 &&
          auth.currentUser &&
          preparedUser
        ) {
          try {
            for (const targetUid of options.initialFriendRequestIds) {
              const targetUser = await fetchUserFromFirestore(targetUid).catch(() => null);
              if (targetUser) {
                const targetReceived = targetUser.receivedFriendRequests || [];
                if (!targetReceived.includes(preparedUser.id)) {
                  await addFriendRequestToTargetUser(targetUid, preparedUser.id).catch(() => {});
                }
              }
              const freqNotif: Notification = {
                id: "n_freq_" + Date.now() + "_" + Math.random().toString(36).substring(2, 6),
                userId: targetUid,
                type: "friend_request",
                title: "收到好友邀請",
                message: `${preparedUser.name} (@${preparedUser.username || "user"}) 想要加您為好友！`,
                createdAt: new Date().toISOString(),
                read: false,
                senderId: preparedUser.id,
                senderName: preparedUser.name,
                senderAvatar: preparedUser.avatar,
                senderHandle: preparedUser.username,
                friendRequestStatus: "pending",
              };
              await saveNotificationToFirestore(freqNotif);
            }
          } catch (freqErr) {
            console.warn("Initial friend request dispatch warning:", freqErr);
          }
        }
      }

      // 主動載入與同步雲端最新貼文 (確保資料就緒後才觸發換頁轉場)
      if (!pendingVerifyCtx && auth.currentUser && auth.currentUser.emailVerified) {
        try {
          const cloudPosts = await fetchPostsFromFirestore(userProfile?.id || user.id);
          if (cloudPosts && cloudPosts.length > 0) {
            preparedPosts = cloudPosts;
          } else {
            for (const p of INITIAL_POSTS) {
              await savePostToFirestore(p);
            }
            preparedPosts = INITIAL_POSTS;
          }
        } catch (postErr) {
          console.error("Error actively fetching posts on login:", postErr);
        }
      }
    } catch (err) {
      console.error("handleLogin error:", err);
    } finally {
      pendingLoginActionRef.current = () => {
        if (preparedUser && pendingVerifyCtx) {
          setPendingLoginVerification({
            user: preparedUser,
            context: pendingVerifyCtx,
          });
          setIsPostsLoading(false);
          return;
        }
        setPendingLoginVerification(null);
        if (preparedUser) {
          if (preparedUser.id !== user.id) {
            localStorage.removeItem("ualbber_notifications");
            setNotifications([]);
          }
          setUser(preparedUser);
        }
        if (preparedPosts) {
          setPosts(preparedPosts);
        }
        setIsLoggedIn(true);
        setIsBirthDateModalOpen(false);
        setIsPostsLoading(false);
      };
      setIsLoginDataLoaded(true);
    }
  };

  const currentRealUser = useMemo(() => {
    const matched = allUsers.find((u) => u.id === user.id);
    const mergedEmail = matched?.email || user.email || verifiedAuthEmail || "";
    const base: User = matched
      ? { ...user, ...matched, email: mergedEmail }
      : { ...user, email: mergedEmail };
    if (base.isGuest) return base;
    const isEffectiveAdmin =
      Boolean(base.isAdmin) ||
      checkIsAdmin(base) ||
      (verifiedAuthEmail ? checkIsAdmin({ email: verifiedAuthEmail }) : false);
    return isEffectiveAdmin && !base.isAdmin ? { ...base, isAdmin: true } : base;
  }, [allUsers, user, verifiedAuthEmail]);

  const effectiveBlockedUserIds = useMemo(() => {
    const set = new Set<string>(blockedUserIds);
    if (currentRealUser?.blockedUserIds && Array.isArray(currentRealUser.blockedUserIds)) {
      currentRealUser.blockedUserIds.forEach((id) => set.add(id));
    }
    return Array.from(set);
  }, [blockedUserIds, currentRealUser?.blockedUserIds]);

  const isBanActive = (u?: Partial<User> | null): boolean => {
    if (!u || !u.isBanned) return false;
    if (!u.bannedUntil) return true; // Permanent ban if explicitly no date
    const untilMs = new Date(u.bannedUntil).getTime();
    if (isNaN(untilMs)) return true;
    return untilMs > Date.now();
  };

  const isMuteActive = (u?: Partial<User> | null): boolean => {
    if (!u || !u.isMuted) return false;
    if (!u.mutedUntil) return true; // Permanent mute if explicitly no date
    const untilMs = new Date(u.mutedUntil).getTime();
    if (isNaN(untilMs)) return true;
    return untilMs > Date.now();
  };

  const isUserBanned = isBanActive(currentRealUser);

  // Story Clock expiration auto-deletion & Poll ending notification scanner
  useEffect(() => {
    const monitorInterval = setInterval(() => {
      if (
        !isLoggedInRef.current ||
        !firebaseUserRef.current?.emailVerified ||
        !userRef.current?.id ||
        userRef.current.isGuest
      ) {
        return;
      }

      const nowMs = Date.now();
      const currentUser = userRef.current;
      const isAdmin = checkIsAdmin(currentUser);
      const currentPosts = postsRef.current;
      const currentPages = pagesRef.current;

      const expiredPostIdsToDeleteLocally = new Set<string>();
      const expiredPostIdsToDeleteFirestore: string[] = [];
      const pollUpdatedById = new Map<string, Post>();
      const pollsToPersistFirestore: Post[] = [];
      const notificationsToPersist: Notification[] = [];
      const localNotificationsToAdd: Notification[] = [];

      for (const p of currentPosts) {
        if (p.expiresAt) {
          const expMs = new Date(p.expiresAt).getTime();
          if (!isNaN(expMs) && expMs <= nowMs) {
            expiredPostIdsToDeleteLocally.add(p.id);
            const isPostOwner = p.authorId === currentUser.id;
            const postPage = p.pageId ? currentPages.find((pg) => pg.id === p.pageId) : undefined;
            const isPageOwnerOrAdmin = Boolean(
              postPage &&
                (postPage.ownerId === currentUser.id ||
                  postPage.members?.some((m) => m.userId === currentUser.id && m.role === "admin"))
            );
            if (isPostOwner || isPageOwnerOrAdmin || isAdmin) {
              expiredPostIdsToDeleteFirestore.push(p.id);
            }
            continue;
          }
        }

        if (p.poll && !p.poll.notifiedParticipants && !processedEndedPollIdsRef.current.has(p.id)) {
          const pollExpMs = new Date(p.poll.expiresAt).getTime();
          if (!isNaN(pollExpMs) && pollExpMs <= nowMs) {
            const isPollOwner = p.authorId === currentUser.id;
            const pollPage = p.pageId ? currentPages.find((pg) => pg.id === p.pageId) : undefined;
            const isPageManager = Boolean(
              pollPage &&
                (pollPage.ownerId === currentUser.id ||
                  pollPage.members?.some(
                    (m) => m.userId === currentUser.id && (m.role === "admin" || m.role === "editor")
                  ))
            );

            if (isPollOwner || isPageManager || isAdmin) {
              processedEndedPollIdsRef.current.add(p.id);
              const options = p.poll.options || [];
              let maxVotes = 0;
              let winningOption = options[0]?.text || "無答案";

              options.forEach((opt) => {
                const count = opt.votes || 0;
                if (count > maxVotes) {
                  maxVotes = count;
                  winningOption = opt.text;
                }
              });

              const allVoterIds: string[] = Array.from(
                new Set(options.flatMap((opt) => opt.votedUserIds || []))
              );

              const postSnippet15 = p.content.length > 15 ? p.content.slice(0, 15) + "..." : p.content;
              const postSnippet10 = p.content.length > 10 ? p.content.slice(0, 10) + "..." : p.content;

              allVoterIds.forEach((voterId: string) => {
                const userChoiceOpt = options.find((opt) => opt.votedUserIds?.includes(voterId));
                const userChoiceText = userChoiceOpt?.text || "未知選項";
                const notif: Notification = {
                  id: `notif_poll_${p.id}_${voterId}`,
                  userId: voterId,
                  type: "poll_result",
                  title: `票選活動「${postSnippet15}」已結束`,
                  message:
                    maxVotes <= 0
                      ? `票選活動 ${postSnippet10} 已結束，本次無人投票，前往查看！`
                      : `票選活動 ${postSnippet10} 已結束，你選的 ${userChoiceText} 獲得 ${userChoiceOpt?.votes || 0} 票；最高票為 ${winningOption}（${maxVotes} 票），前往查看！`,
                  createdAt: new Date().toISOString(),
                  read: false,
                  postId: p.id,
                };
                notificationsToPersist.push(notif);
                if (voterId === currentUser.id) {
                  localNotificationsToAdd.push(notif);
                }
              });

              const updatedPost: Post = {
                ...p,
                poll: {
                  ...p.poll,
                  isEnded: true,
                  notifiedParticipants: true,
                },
              };
              pollUpdatedById.set(p.id, updatedPost);
              pollsToPersistFirestore.push(updatedPost);
            } else if (!p.poll.isEnded) {
              pollUpdatedById.set(p.id, {
                ...p,
                poll: {
                  ...p.poll,
                  isEnded: true,
                },
              });
            }
          }
        }
      }

      if (expiredPostIdsToDeleteLocally.size > 0 || pollUpdatedById.size > 0) {
        setPosts((prev) =>
          prev
            .filter((p) => !expiredPostIdsToDeleteLocally.has(p.id))
            .map((p) => pollUpdatedById.get(p.id) || p)
        );
      }

      if (localNotificationsToAdd.length > 0) {
        setNotifications((prev) => {
          const existingIds = new Set(prev.map((n) => n.id));
          const fresh = localNotificationsToAdd.filter((n) => !existingIds.has(n.id));
          return fresh.length > 0 ? [...fresh, ...prev] : prev;
        });
      }

      expiredPostIdsToDeleteFirestore.forEach((id) => {
        void deletePostFromFirestore(id);
      });
      notificationsToPersist.forEach((notif) => {
        void saveNotificationToFirestore(notif);
      });
      pollsToPersistFirestore.forEach((updatedPost) => {
        void savePostToFirestore(updatedPost);
      });
    }, 5000);

    return () => clearInterval(monitorInterval);
  }, [user.id]);

  // Periodic auto-unban & auto-unmute scanner (runs every 1.5 seconds)
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      const currentUser = userRef.current;

      // 1. Check logged-in user state
      if (currentUser && currentUser.id) {
        let userNeedsUpdate = false;
        const updatedUser = { ...currentUser };

        // Check Ban Expiry
        if (updatedUser.isBanned && updatedUser.bannedUntil) {
          const banUntilMs = new Date(updatedUser.bannedUntil).getTime();
          if (!isNaN(banUntilMs) && banUntilMs <= now) {
            updatedUser.isBanned = false;
            updatedUser.banReason = undefined;
            updatedUser.bannedUntil = undefined;
            if (updatedUser.unbanAppeal) {
              updatedUser.unbanAppeal = {
                ...updatedUser.unbanAppeal,
                status: "approved",
                reviewNote: "停權期限已屆滿，系統自動復權",
              };
            }
            userNeedsUpdate = true;
          }
        }

        // Check Mute Expiry
        if (updatedUser.isMuted && updatedUser.mutedUntil) {
          const muteUntilMs = new Date(updatedUser.mutedUntil).getTime();
          if (!isNaN(muteUntilMs) && muteUntilMs <= now) {
            updatedUser.isMuted = false;
            updatedUser.muteReason = undefined;
            updatedUser.mutedUntil = undefined;
            userNeedsUpdate = true;
          }
        }

        if (userNeedsUpdate) {
          setUser(updatedUser);
          localStorage.setItem("ualbber_user", JSON.stringify(updatedUser));
          void saveUserToFirestore(updatedUser);
        }
      }

      // 2. Check allUsers list for expired bans/mutes
      const usersToPersist: User[] = [];
      setAllUsers((prevUsers) => {
        let hasChanges = false;
        const nextUsers = prevUsers.map((u) => {
          let uChanged = false;
          const newU = { ...u };

          if (newU.isBanned && newU.bannedUntil) {
            const banMs = new Date(newU.bannedUntil).getTime();
            if (!isNaN(banMs) && banMs <= now) {
              newU.isBanned = false;
              newU.banReason = undefined;
              newU.bannedUntil = undefined;
              if (newU.unbanAppeal) {
                newU.unbanAppeal = {
                  ...newU.unbanAppeal,
                  status: "approved",
                  reviewNote: "停權期限已屆滿，系統自動復權",
                };
              }
              uChanged = true;
            }
          }

          if (newU.isMuted && newU.mutedUntil) {
            const muteMs = new Date(newU.mutedUntil).getTime();
            if (!isNaN(muteMs) && muteMs <= now) {
              newU.isMuted = false;
              newU.muteReason = undefined;
              newU.mutedUntil = undefined;
              uChanged = true;
            }
          }

          if (uChanged) {
            hasChanges = true;
            usersToPersist.push(newU);
            return newU;
          }
          return u;
        });

        return hasChanges ? nextUsers : prevUsers;
      });
      if (usersToPersist.length > 0) {
        const activeClearedUser = currentUser?.id
          ? usersToPersist.find((u) => u.id === currentUser.id)
          : undefined;
        if (activeClearedUser) {
          skipNextUserFirestoreSyncRef.current = true;
          setUser(activeClearedUser);
          try {
            localStorage.setItem("ualbber_user", JSON.stringify(activeClearedUser));
          } catch {
            // ignore storage errors
          }
        }
        if (checkIsAdmin(currentUser)) {
          queueMicrotask(() => {
            usersToPersist.forEach((u) => void saveUserToFirestore(u, true));
          });
        }
      }
    }, 1500);

    return () => clearInterval(interval);
  }, []);

  const renderMainView = () => {
    // Full-screen post-auth verification gate (new device / 2FA challenge)
    if (pendingLoginVerification) {
      const targetVerifyUser = pendingLoginVerification.user;
      return (
        <AccountVerifyPage
          isOpen={true}
          context={pendingLoginVerification.context}
          userId={targetVerifyUser.id}
          userEmail={targetVerifyUser.email}
          trustedDevices={targetVerifyUser.trustedDevices || []}
          email2faEnabled={Boolean(targetVerifyUser.email2faEnabled)}
          device2faEnabled={Boolean(targetVerifyUser.device2faEnabled)}
          onVerified={async () => {
            const verifiedUser = registerSessionForUser(targetVerifyUser, true);
            skipNextUserFirestoreSyncRef.current = true;
            setUser(verifiedUser);
            localStorage.setItem("ualbber_user", JSON.stringify(verifiedUser));
            await saveUserToFirestore(verifiedUser).catch(() => {});
            setPendingLoginVerification(null);
            setIsLoggedIn(true);
          }}
          onCancel={() => {
            rotateCurrentSessionId();
            signOut(auth).catch(() => {});
            setPendingLoginVerification(null);
            setIsLoggedIn(false);
          }}
          cancelLabel="取消並登出"
        />
      );
    }

    // If user is logged out, render Landing Page
    if (!isLoggedIn) {
      return (
        <>
          {showIntro && <IntroAnimation onComplete={() => setShowIntro(false)} />}
          <LandingPage onLogin={handleLogin} />
        </>
      );
    }

    // If account is banned by admin, render full screen Blocked User View
    if (isUserBanned) {
      return (
        <BlockedUserModal
          user={currentRealUser}
          onLogout={handleLogout}
          onSubmitAppeal={handleSubmitUnbanAppeal}
        />
      );
    }

    // If Create Post Page is active, display full screen page view
    if (isCreatePostPageOpen) {
      return (
        <CreatePostPage
          initialPost={editingPost}
          initialDraft={editingDraft}
          draftCount={postDrafts.length}
          onSaveDraft={handleSaveDraft}
          quotedPost={quotedPostForCreate}
          onClearQuotedPost={() => setQuotedPostForCreate(null)}
          allUsers={allUsers}
          user={currentRealUser}
          pages={pages}
          initialPageId={createPostPageId}
          onBack={() => {
            setIsCreatePostPageOpen(false);
            setEditingPost(null);
            setEditingDraft(null);
            setCreatePostPageId(null);
            setQuotedPostForCreate(null);
          }}
          onSubmitPost={async (payload) => {
            await handleSavePostFromPage(payload);
            if (editingDraft?.id) {
              await deletePostDraftFromFirestore(editingDraft.id);
              setPostDrafts((prev) => prev.filter((d) => d.id !== editingDraft.id));
              setEditingDraft(null);
            }
          }}
        />
      );
    }

    return (
      <div className={`min-h-screen bg-slate-50 flex flex-col ${activeTab === "explore" ? "pb-0" : "pb-20 md:pb-6"} relative`}>
        {showIntro && <IntroAnimation onComplete={() => setShowIntro(false)} />}

      {activeTab === "explore" ? (
        <SearchExplorePage
          posts={posts}
          comments={comments}
          pages={pages}
          allUsers={allUsers}
          currentUser={currentRealUser}
          userBirthDate={user.birthDate}
          currentUserIsAdmin={currentUserIsAdmin}
          blockedUserIds={effectiveBlockedUserIds}
          initialSelectedHashtag={selectedHashtagFilter}
          onLike={handleToggleLike}
          onSave={handleToggleSave}
          onAddComment={handleAddComment}
          onReactComment={handleToggleCommentReaction}
          onOpenAppeal={(p) => setAppealModalPost(p)}
          onViewProfile={handleViewProfile}
          onToggleBlock={handleToggleBlockUser}
          onOpenReport={handleOpenReportSafe}
          onEditPost={handleStartEditPost}
          onDeletePost={handleDeletePost}
          onDeleteComment={handleDeleteComment}
          onVotePoll={handleVotePoll}
          onOpenTerms={(tab) => setTermsModalTab(tab)}
          onToggleFollowPage={handleToggleFollowPage}
          onSendFriendRequest={handleSendFriendRequest}
          onCancelFriendRequest={handleCancelFriendRequest}
          onRemoveFriend={handleRemoveFriend}
          onBack={() => {
            setSelectedHashtagFilter(null);
            setActiveTab("home");
          }}
        />
      ) : (
        <>
          {/* Top Bar Header */}
          <Header
            isGuest={user.isGuest}
            user={currentRealUser}
            isAdmin={checkIsAdmin(currentRealUser)}
            membershipEnabled={membershipConfig.membershipEnabled}
            activeTab={activeTab}
            onTabChange={(tab) => {
              setActiveTab(tab);
              if (tab !== "home") {
                setFocusedPostId(null);
              }
            }}
            onLoginClick={handleLogout}
            onOpenCreatePost={handleOpenCreatePost}
            unreadNotificationsCount={unreadNotificationsCount}
            onOpenNotifications={() => {
              setFocusedPostId(null);
              setActiveTab("notifications");
            }}
            onOpenChat={handleOpenChat}
            selectedHashtag={selectedHashtagFilter}
            onClearHashtagFilter={() => {
              setSelectedHashtagFilter(null);
              setFocusedPostId(null);
            }}
            onOpenFeedbackModal={() => setIsFeedbackModalOpen(true)}
          />

          {/* Main Container View */}
          <main className="flex-1 w-full max-w-xl md:max-w-3xl lg:max-w-4xl xl:max-w-5xl mx-auto px-3 sm:px-6 py-4 space-y-4">
            {/* Tab 1: Home Feed */}
            {activeTab === "home" && (
              <div className="space-y-4">
                {/* Top Banner / Hashtag Filter Banner */}
                {selectedHashtagFilter ? (
                  <div className="bg-emerald-50 p-3.5 rounded-2xl border border-emerald-200 flex items-center justify-between text-xs text-emerald-900">
                    <span className="font-bold flex items-center gap-1.5">
                      <Hash className="w-4 h-4 text-emerald-600" />
                      正在查看包含 #{selectedHashtagFilter} 的貼文討論
                    </span>
                    <button
                      onClick={() => setSelectedHashtagFilter(null)}
                      className="font-bold text-emerald-700 hover:underline cursor-pointer"
                    >
                      查看全部
                    </button>
                  </div>
                ) : (
                  <div className="bg-gradient-to-r from-emerald-500 to-teal-500 rounded-3xl p-4 text-white shadow-md shadow-emerald-200/50 flex items-center justify-between">
                    <div>
                      <h2 className="font-bold text-sm flex items-center gap-1">
                        ualbber
                        <Sparkles className="w-4 h-4 text-emerald-200 fill-emerald-200" />
                      </h2>
                      <p className="text-xs text-emerald-100 mt-0.5">
                        清新優雅的社交空間，安心交流生活趣事。
                      </p>
                    </div>
                    <button
                      onClick={handleOpenCreatePost}
                      className="bg-white dark:bg-white/95 text-emerald-700 dark:text-emerald-800 hover:bg-emerald-50 dark:hover:bg-white text-xs font-bold px-3 py-1.5 rounded-xl transition-all shadow-xs shrink-0 cursor-pointer"
                    >
                      + 發布貼文
                    </button>
                  </div>
                )}

                {/* Posts Feed List */}
                {isPostsLoading ? (
                  <div className="bg-white p-8 rounded-3xl border border-slate-100 shadow-xs flex items-center justify-center">
                    <LoadingSpinner message="ualbber 社群貼文同步中..." />
                  </div>
                ) : displayedFeedPosts.length === 0 ? (
                  <div className="bg-white p-10 rounded-3xl text-center border border-slate-100 text-slate-500 space-y-3 shadow-xs">
                    <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-500 mx-auto flex items-center justify-center">
                      <Sparkles className="w-6 h-6" />
                    </div>
                    <h3 className="font-bold text-slate-800 text-sm">目前還沒有動態貼文</h3>
                    <p className="text-xs text-slate-400 max-w-xs mx-auto">
                      成為社群第一個分享生活的 ualbber 會員吧！點擊上方按鈕發布第一則貼文。
                    </p>
                    <button
                      onClick={handleOpenCreatePost}
                      className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer"
                    >
                      + 發布第一則貼文
                    </button>
                  </div>
                ) : (
                  (() => {
                    const visibleFeedSlice = displayedFeedPosts.slice(
                      0,
                      loadedSegmentsCount * FEED_SEGMENT_SIZE
                    );
                    const shouldShowAds =
                      membershipConfig.membershipEnabled && !getPlanLimits(currentRealUser).adFree;

                    return (
                      <>
                        {visibleFeedSlice.map((post, idx) => {
                          const isSegmentEnd = (idx + 1) % FEED_SEGMENT_SIZE === 0;
                          return (
                            <React.Fragment key={post.id}>
                              <PostCard
                                post={post}
                                comments={(comments || []).filter(
                                  (c) => c && String(c.postId).trim() === String(post.id).trim()
                                )}
                                userBirthDate={user.birthDate}
                                currentUserId={user.id}
                                currentUserObj={currentRealUser}
                                currentUserIsAdmin={currentUserIsAdmin}
                                blockedUserIds={blockedUserIds}
                                allUsers={allUsers}
                                pages={pages}
                                onLike={handleToggleLike}
                                onSave={handleToggleSave}
                                onAddComment={handleAddComment}
                                onReactComment={handleToggleCommentReaction}
                                onHashtagClick={(tag) => setSelectedHashtagFilter(tag)}
                                onOpenAppeal={(p) => setAppealModalPost(p)}
                                onViewProfile={handleViewProfile}
                                onToggleBlock={handleToggleBlockUser}
                                onOpenReport={handleOpenReportSafe}
                                onEditPost={handleStartEditPost}
                                onDeletePost={handleDeletePost}
                                onDeleteComment={handleDeleteComment}
                                onInterested={handleInterestedPost}
                                onNotInterested={handleNotInterestedPost}
                                onVotePoll={handleVotePoll}
                                onQuotePost={(targetPost) => {
                                  setEditingPost(null);
                                  setQuotedPostForCreate(targetPost);
                                  setIsCreatePostPageOpen(true);
                                }}
                                personalizationEnabled={personalization.enabled}
                                onPostDwell={handlePostDwell}
                                autoOpenComments={autoOpenCommentsPostId === post.id}
                                onAutoOpenCommentsHandled={() =>
                                  setAutoOpenCommentsPostId((prev) =>
                                    prev === post.id ? null : prev
                                  )
                                }
                              />

                              {isSegmentEnd &&
                                (shouldShowAds ? (
                                  <PlusAdPostCard
                                    segmentIndex={Math.floor(idx / FEED_SEGMENT_SIZE)}
                                    onOpenPlan={() => {
                                      setActiveTab("plan");
                                      window.scrollTo({ top: 0, behavior: "smooth" });
                                    }}
                                    onVisibleSegmentBoundary={handleAdvanceFeedSegment}
                                  />
                                ) : (
                                  <SegmentBoundaryTrigger onReach={handleAdvanceFeedSegment} />
                                ))}
                            </React.Fragment>
                          );
                        })}

                        {shouldShowAds &&
                          visibleFeedSlice.length > 0 &&
                          visibleFeedSlice.length < FEED_SEGMENT_SIZE && (
                            <PlusAdPostCard
                              segmentIndex={0}
                              onOpenPlan={() => {
                                setActiveTab("plan");
                                window.scrollTo({ top: 0, behavior: "smooth" });
                              }}
                            />
                          )}
                      </>
                    );
                  })()
                )}
              </div>
            )}

            {/* Tab 3: Notifications */}
        {activeTab === "notifications" && (
          user.isGuest ? (
            <div className="space-y-4">
              <div className="bg-white rounded-3xl p-8 border border-slate-100 shadow-xs text-center space-y-4 my-6">
                <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto shadow-inner">
                  <LogIn className="w-7 h-7" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-base font-bold text-slate-800">登入以使用這項服務</h3>
                  <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                    「通知」為 ualbber 會員專屬功能，登入帳號後即可接收專屬動態、審核狀態與互動通知。
                  </p>
                </div>
                <button
                  onClick={handleLogout}
                  className="px-6 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer active:scale-95"
                >
                  前往登入 / 註冊帳號
                </button>
              </div>
              <LegalFooter onOpenTerms={(tab) => setTermsModalTab(tab)} onOpenHelp={() => handleOpenHelp("faq")} />
            </div>
          ) : (
            <NotificationsPage
              notifications={visibleNotifications}
              currentUser={currentRealUser}
              onMarkAllRead={handleMarkAllNotificationsRead}
              onSelectPost={handleNavigateToPost}
              onOpenFeedbackReply={handleOpenFeedbackReplyFromNotif}
              onRequestManualReview={handleRequestManualReview}
              onAdminResolveReview={handleAdminResolveReview}
              onOpenTerms={(tab) => setTermsModalTab(tab)}
              onAcceptFriendRequest={handleAcceptFriendRequest}
              onRejectFriendRequest={handleRejectFriendRequest}
            />
          )
        )}

        {/* Tab 4: Saved Records */}
        {activeTab === "saved" && (
          user.isGuest ? (
            <div className="bg-white rounded-3xl p-8 border border-slate-100 shadow-xs text-center space-y-4 my-6">
              <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto shadow-inner">
                <LogIn className="w-7 h-7" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base font-bold text-slate-800">登入以使用這項服務</h3>
                <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                  「已儲存紀錄」為 ualbber 會員專屬功能，登入帳號後即可隨心收藏您喜愛的內容與討論。
                </p>
              </div>
              <button
                onClick={handleLogout}
                className="px-6 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer active:scale-95"
              >
                前往登入 / 註冊帳號
              </button>
            </div>
          ) : (
            (() => {
              const savedFolders = Array.isArray(currentRealUser.savedFolders)
                ? currentRealUser.savedFolders
                : Array.isArray(user.savedFolders)
                ? user.savedFolders
                : [];
              const savedPostIdSet = new Set(savedPosts.map((p) => p.id));
              const assignedPostIds = new Set<string>();
              savedFolders.forEach((f) => {
                f.postIds.forEach((pid) => {
                  if (savedPostIdSet.has(pid)) assignedPostIds.add(pid);
                });
              });
              const unsortedSavedCount = savedPosts.filter(
                (p) => !assignedPostIds.has(p.id)
              ).length;
              const filteredSavedPosts =
                savedFolderFilter === SAVED_FILTER_ALL
                  ? savedPosts
                  : savedFolderFilter === SAVED_FILTER_UNSORTED
                  ? savedPosts.filter((p) => !assignedPostIds.has(p.id))
                  : (() => {
                      const target = savedFolders.find((f) => f.id === savedFolderFilter);
                      if (!target) return savedPosts;
                      return savedPosts.filter((p) => target.postIds.includes(p.id));
                    })();

              return (
                <div className="space-y-4">
                  <div className="bg-white p-4 rounded-3xl border border-slate-100 text-slate-800 text-sm font-bold shadow-xs">
                    已儲存的紀錄與收藏夾
                  </div>

                  <SavedFoldersBar
                    folders={savedFolders}
                    totalSavedCount={savedPosts.length}
                    unsortedCount={unsortedSavedCount}
                    activeFilter={savedFolderFilter}
                    onSelectFilter={setSavedFolderFilter}
                    onCreateFolder={handleCreateSavedFolder}
                    onRenameFolder={handleRenameSavedFolder}
                    onDeleteFolder={handleDeleteSavedFolder}
                    getFolderCount={(folder) =>
                      folder.postIds.filter((pid) => savedPostIdSet.has(pid)).length
                    }
                  />

                  {filteredSavedPosts.length === 0 ? (
                    <div className="bg-white p-8 rounded-3xl text-center border border-slate-100 text-slate-400">
                      <p className="text-xs">
                        {savedFolderFilter === SAVED_FILTER_ALL
                          ? "目前沒有儲存任何貼文"
                          : savedFolderFilter === SAVED_FILTER_UNSORTED
                          ? "所有收藏都已整理進收藏夾囉！"
                          : "這個收藏夾目前還是空的"}
                      </p>
                    </div>
                  ) : (
                    filteredSavedPosts.map((post) => (
                      <div key={post.id} className="space-y-0">
                        <SavedPostFolderChip
                          postId={post.id}
                          folders={savedFolders}
                          onTogglePostInFolder={handleTogglePostInSavedFolder}
                          onCreateFolderAndAdd={handleCreateFolderAndAddPost}
                        />
                        <PostCard
                          post={post}
                          comments={(comments || []).filter((c) => c && String(c.postId).trim() === String(post.id).trim())}
                          userBirthDate={user.birthDate}
                          currentUserId={user.id}
                          currentUserObj={currentRealUser}
                          currentUserIsAdmin={currentUserIsAdmin}
                          blockedUserIds={blockedUserIds}
                          allUsers={allUsers}
                          onLike={handleToggleLike}
                          onSave={handleToggleSave}
                          onAddComment={handleAddComment}
                          onReactComment={handleToggleCommentReaction}
                          onHashtagClick={(tag) => {
                            setSelectedHashtagFilter(tag);
                            setActiveTab("home");
                          }}
                          onOpenAppeal={(p) => setAppealModalPost(p)}
                          onViewProfile={handleViewProfile}
                          onToggleBlock={handleToggleBlockUser}
                          onOpenReport={handleOpenReportSafe}
                          onEditPost={handleStartEditPost}
                          onDeletePost={handleDeletePost}
                          onVotePoll={handleVotePoll}
                          onQuotePost={(targetPost) => {
                            setEditingPost(null);
                            setQuotedPostForCreate(targetPost);
                            setIsCreatePostPageOpen(true);
                          }}
                        />
                      </div>
                    ))
                  )}
                </div>
              );
            })()
          )
        )}

        {/* Tab 5: Profile */}
        {activeTab === "profile" && (
          user.isGuest ? (
            <div className="space-y-4">
              <div className="bg-white rounded-3xl p-8 border border-slate-100 shadow-xs text-center space-y-4 my-6">
                <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto shadow-inner">
                  <LogIn className="w-7 h-7" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-base font-bold text-slate-800">登入以使用這項服務</h3>
                  <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                    「個人檔案」為 ualbber 會員專屬功能，登入帳號後即可管理個人暱稱、頭像與社群發文紀錄。
                  </p>
                </div>
                <button
                  onClick={handleLogout}
                  className="px-6 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer active:scale-95"
                >
                  前往登入 / 註冊帳號
                </button>
              </div>
              <LegalFooter onOpenTerms={(tab) => setTermsModalTab(tab)} onOpenHelp={() => handleOpenHelp("faq")} />
            </div>
          ) : (
            <ProfilePage
              user={currentRealUser}
              userPosts={userPosts}
              scheduledPosts={scheduledUserPosts}
              savedPosts={savedPosts}
              comments={comments}
              pages={pages}
              allUsers={allUsers}
              onOpenBirthDatePrompt={() => setIsBirthDateModalOpen(true)}
              onRequestBirthDateChange={handleRequestBirthDateChange}
              onLike={handleToggleLike}
              onSave={handleToggleSave}
              onAddComment={handleAddComment}
              onReactComment={handleToggleCommentReaction}
              onHashtagClick={(tag) => {
                setSelectedHashtagFilter(tag);
                setActiveTab("home");
              }}
              onOpenAppeal={(p) => setAppealModalPost(p)}
              onUpdateBio={handleUpdateBio}
              onUpdateProfile={handleUpdateProfile}
              onLogout={handleLogout}
              onDeleteAccount={handleDeleteAccount}
              onUpdateTimeLimit={handleUpdateTimeLimit}
              onEditPost={handleStartEditPost}
              onPublishScheduledNow={handlePublishScheduledPostNow}
              onDeletePost={handleDeletePost}
              onDeleteComment={handleDeleteComment}
              onVotePoll={handleVotePoll}
              onOpenTerms={(tab) => setTermsModalTab(tab)}
              onOpenFeedbackModal={() => setIsFeedbackModalOpen(true)}
              onRemoveFriend={handleRemoveFriend}
              onViewOtherUser={handleViewProfile}
              personalizationEnabled={personalization.enabled}
              onTogglePersonalization={handleTogglePersonalization}
              onResetPersonalization={handleResetPersonalization}
              membershipEnabled={membershipConfig.membershipEnabled}
              onToggleBlock={handleToggleBlockUser}
              onUpdateLoginAlert={handleUpdateLoginAlert}
              onRevokeSession={handleRevokeSession}
              onRevokeOtherSessions={handleRevokeOtherSessions}
              onUpdateUserSecurity={handleUpdateUserSecurity}
              onOpenPlanPage={() => setActiveTab("plan")}
              onOpenStudio={(tab) => {
                setStudioInitialTab(tab || "appearance");
                setIsStudioOpen(true);
              }}
              onTogglePinPost={handleTogglePinPost}
              onOpenHelp={() => handleOpenHelp("faq")}
              savedFolders={
                Array.isArray(currentRealUser.savedFolders)
                  ? currentRealUser.savedFolders
                  : Array.isArray(user.savedFolders)
                  ? user.savedFolders
                  : []
              }
              onCreateSavedFolder={handleCreateSavedFolder}
              onRenameSavedFolder={handleRenameSavedFolder}
              onDeleteSavedFolder={handleDeleteSavedFolder}
              onTogglePostInSavedFolder={handleTogglePostInSavedFolder}
              onCreateFolderAndAddPost={handleCreateFolderAndAddPost}
            />
          )
        )}

        {/* Tab: Fan Pages */}
        {activeTab === "pages" && (
          <PagesPage
            currentUser={currentRealUser}
            pages={pages}
            posts={posts}
            comments={comments}
            allUsers={allUsers}
            initialSelectedPageId={activePageDetailId}
            onOpenCreatePage={() => setShowPageApplyModal(true)}
            onUpdatePage={handleUpdatePage}
            onDeletePage={handleDeletePage}
            onToggleFollow={handleToggleFollowPage}
            onCheckIn={handleCheckInPage}
            onOpenSettings={(page) => setPageSettingsModalPage(page)}
            onOpenCreatePost={handleOpenCreatePost}
            onLikePost={handleToggleLike}
            onSavePost={handleToggleSave}
            onAddComment={handleAddComment}
            onReactComment={handleToggleCommentReaction}
            onDeleteComment={handleDeleteComment}
            onHashtagClick={(tag) => {
              setSelectedHashtagFilter(tag);
              setActiveTab("home");
            }}
            onOpenAppeal={(p) => setAppealModalPost(p)}
            onToggleBlockUser={handleToggleBlockUser}
            onOpenReport={handleOpenReportSafe}
            onEditPost={handleStartEditPost}
            onDeletePost={handleDeletePost}
            onVotePoll={handleVotePoll}
            onViewUserProfile={handleViewProfile}
          />
        )}

        {/* Tab: ualbber plan (Gated by Admin Membership Toggle) */}
        {activeTab === "plan" && membershipConfig.membershipEnabled && (
          <UalbberPlanPage
            user={currentRealUser}
            planApplications={planApplications}
            onSubscribe={handleSubscribePlus}
            onApplyPlan={handleApplyPlan}
            onToggleAutoRenew={handleTogglePlusAutoRenew}
            onOpenStudio={() => {
              setStudioInitialTab("appearance");
              setIsStudioOpen(true);
            }}
            onBack={() => setActiveTab("home")}
            onOpenHelp={() => handleOpenHelp("membership")}
          />
        )}

        {/* Tab: ualbber help center */}
        {activeTab === "help" && (
          <UalbberHelpPage
            user={currentRealUser}
            membershipEnabled={membershipConfig.membershipEnabled}
            userFeedbacks={feedbacks.filter(
              (f) => (user?.id && f.userId === user.id) || (user?.email && f.userEmail === user.email)
            )}
            initialSection={helpInitialSection}
            onOpenPlan={() => setActiveTab("plan")}
            onOpenSecuritySettings={() => setActiveTab("profile")}
            onOpenFeedbackModal={() => setIsFeedbackModalOpen(true)}
            onOpenTerms={(tab) => setTermsModalTab(tab)}
            onBack={() => setActiveTab("home")}
          />
        )}

        {/* Tab 6: Developer Admin Dashboard */}
        {activeTab === "admin" && (
          checkIsAdmin(currentRealUser) ? (
            <AdminDashboard
              currentUser={currentRealUser}
              allUsers={allUsers}
              posts={posts}
              comments={comments}
              feedbacks={feedbacks}
              pages={pages}
              membershipEnabled={membershipConfig.membershipEnabled}
              onToggleMembership={handleToggleMembership}
              termsConfig={termsConfig}
              onSaveTermsConfig={handleSaveTermsConfig}
              onUpdateUser={handleAdminUpdateUser}
              onDeletePost={handleDeletePost}
              onUpdatePostModeration={handleUpdatePostModeration}
              onUpdateFeedback={saveFeedbackToFirestore}
              onUpdatePage={handleUpdatePage}
              onDeletePage={handleDeletePage}
              planApplications={planApplications}
              onReviewPlanApplication={handleAdminReviewPlanApplication}
              onSetUserTier={handleAdminSetUserTier}
            />
          ) : (
            <div className="bg-white rounded-3xl p-8 border border-slate-100 text-center space-y-3 shadow-xs my-6">
              <h3 className="font-bold text-slate-800 text-base">此頁面僅限管理員存取</h3>
              <p className="text-xs text-slate-400">您目前的帳號無開發者權限。</p>
            </div>
          )
        )}
      </main>

      {/* Time Limit Indicator (Only displayed on Profile Page) */}
      {user.timeLimit?.enabled && activeTab === "profile" && (
        <div className="max-w-xl w-full mx-auto px-4 mb-4">
          {(() => {
            const limit = user.timeLimit.limitMinutes || 30;
            const used = user.timeLimit.usedMinutes || 0;
            const remaining = Math.max(0, limit - used);
            const isLocked = remaining <= 10;
            const isExhausted = remaining <= 0;

            return (
              <div
                className={`p-3.5 rounded-2xl border transition-all text-xs flex flex-col space-y-2 ${
                  isExhausted
                    ? "bg-rose-50 border-rose-200 text-rose-900"
                    : isLocked
                    ? "bg-amber-50 border-amber-200 text-amber-900"
                    : "bg-indigo-50/80 border-indigo-200/80 text-indigo-900"
                }`}
              >
                <div className="flex items-center justify-between font-bold">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span>
                      健康時限進度 ({user.timeLimit.cycle === "1h" ? "1小時" : user.timeLimit.cycle === "3h" ? "3小時" : "1天"}週期)
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    {isLocked && <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
                    <span>
                      已用 {used} / {limit} 分鐘 (剩餘 {remaining}m)
                    </span>
                  </div>
                </div>

                {isLocked && !isExhausted && (
                  <p className="text-[11px] font-medium text-amber-800 flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                    <span>距離額度僅剩不足 10 分鐘，系統已自動進入修改鎖定保護模式。</span>
                  </p>
                )}
              </div>
            );
          })()}
        </div>
      )}

          {/* Bottom Sticky Navigation */}
          <Navigation
            activeTab={activeTab}
            onTabChange={(tab) => {
              setActiveTab(tab);
              if (tab !== "home") {
                setFocusedPostId(null);
              }
            }}
            unreadNotificationsCount={unreadNotificationsCount}
            isAdmin={checkIsAdmin(currentRealUser)}
            membershipEnabled={membershipConfig.membershipEnabled && !user.isGuest}
          />
        </>
      )}

      {/* Birth Date Prompt Modal */}
      <BirthDateModal
        isOpen={isBirthDateModalOpen}
        currentBirthDate={user.birthDate}
        onSaveBirthDate={handleSaveBirthDate}
        onClose={
          user.hasCompletedBirthDatePrompt
            ? () => setIsBirthDateModalOpen(false)
            : undefined
        }
      />

      {/* Gemini API Appeal Modal */}
      {appealModalPost && (
        <AppealModal
          post={appealModalPost}
          isOpen={!!appealModalPost}
          onClose={() => setAppealModalPost(null)}
          onSubmitAppeal={handleSubmitAppeal}
        />
      )}

      {/* User Feedback Modal */}
      <FeedbackModal
        isOpen={isFeedbackModalOpen}
        currentUser={user}
        initialTab={feedbackModalInitialTab}
        userFeedbacks={feedbacks.filter(
          (f) => (user?.id && f.userId === user.id) || (user?.email && f.userEmail === user.email)
        )}
        onClose={() => {
          setIsFeedbackModalOpen(false);
          setFeedbackModalInitialTab("create");
        }}
      />

      {/* Feedback Reply Chat Modal (opened directly from notifications) */}
      <FeedbackChatModal
        isOpen={Boolean(notifFeedbackChatItem)}
        onClose={() => setNotifFeedbackChatItem(null)}
        feedback={notifFeedbackChatItem}
        currentUser={currentRealUser}
        isAdminView={
          Boolean(notifFeedbackChatItem) &&
          currentUserIsAdmin &&
          notifFeedbackChatItem?.userId !== currentRealUser.id
        }
        ticketNumber={
          notifFeedbackChatItem
            ? getFeedbackTicketNumber(notifFeedbackChatItem, feedbacks)
            : null
        }
      />

      {/* Final confirmation card after returning from Firebase email link for account deletion */}
      {pendingDeleteConfirmModal && (
        <div className="fixed inset-0 z-[110] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-rose-200 space-y-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 mx-auto flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-black text-slate-900">已完成信箱驗證，確定刪除帳戶嗎？</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                確認後將永久刪除您的帳號、貼文、留言、個人建立的粉專與相關資料，此操作無法復原。
              </p>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingDeleteConfirmModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingDeleteConfirmModal(false);
                  void handleDeleteAccount();
                }}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                確定永久刪除
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Time Limit Exhausted Fullscreen Overlay Card */}
      {showExhaustedModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 animate-fadeIn select-none">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full space-y-6 border border-slate-100 shadow-2xl relative text-center animate-scaleUp">
            
            {/* Header Icon */}
            <div className="relative mx-auto w-20 h-20 rounded-3xl bg-gradient-to-tr from-indigo-500 via-purple-500 to-pink-500 p-0.5 shadow-lg shadow-indigo-200">
              <div className="w-full h-full bg-white rounded-[22px] flex items-center justify-center text-indigo-600">
                <Clock className="w-10 h-10 animate-pulse text-indigo-600" />
              </div>
            </div>

            {/* Header Titles */}
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold border border-indigo-100">
                <Lock className="w-3.5 h-3.5" />
                <span>健康使用時間限制保護中</span>
              </span>
              <h3 className="text-xl font-black text-slate-800 tracking-tight">
                鐘聲響起，時間到了！
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed max-w-xs mx-auto">
                您在本週期的使用額度（<b>{user.timeLimit?.limitMinutes || 30} 分鐘</b>）已全數達到上限。為了您的身心健康，系統已暫時鎖定畫面。
              </p>
            </div>

            {/* Core Reminders Grid */}
            <div className="space-y-2.5 text-left">
              <p className="text-xs font-bold text-slate-700 px-1 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>給您的休息小建議：</span>
              </p>

              <div className="grid grid-cols-1 gap-2.5">
                {/* 1. 多喝水 */}
                <div className="p-3.5 bg-sky-50/80 border border-sky-100 rounded-2xl flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-sky-500/10 text-sky-600 flex items-center justify-center shrink-0">
                    <Droplets className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-sky-950">多喝水</h4>
                    <p className="text-[11px] text-sky-800/80 leading-tight mt-0.5">
                      補充水分，順便站起來伸展筋骨、活動一下全身吧！
                    </p>
                  </div>
                </div>

                {/* 2. 放下手機吧 */}
                <div className="p-3.5 bg-rose-50/80 border border-rose-100 rounded-2xl flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-600 flex items-center justify-center shrink-0">
                    <Coffee className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-rose-950">放下手機吧</h4>
                    <p className="text-[11px] text-rose-800/80 leading-tight mt-0.5">
                      暫時離開螢幕，讓雙眼遠眺綠色植物或窗外景色。
                    </p>
                  </div>
                </div>

                {/* 3. 多讀點書 */}
                <div className="p-3.5 bg-amber-50/80 border border-amber-100 rounded-2xl flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-amber-950">多讀點書</h4>
                    <p className="text-[11px] text-amber-800/80 leading-tight mt-0.5">
                      翻翻喜愛的實體書籍，沉澱心靈，享受純粹的閱讀時光。
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Lock Notice Footnote & Logout Button */}
            <div className="pt-3 border-t border-slate-100 space-y-3">
              <p className="text-[11px] text-slate-400 font-medium">
                本畫面將持續鎖定，直到下個更新週期開始。
              </p>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full py-2.5 px-4 bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-200 hover:border-rose-200 font-bold text-xs rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>登出目前帳號</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Report & AI Review Modal */}
      {reportModalTarget && (
        <ReportModal
          targetUser={reportModalTarget.user}
          targetPost={reportModalTarget.post}
          currentUser={user}
          onClose={() => setReportModalTarget(null)}
          onSubmitReport={handleSubmitReport}
        />
      )}

      {/* View Other User's Profile Modal */}
      {viewingProfileUserId && (
        <OtherUserProfileModal
          targetUserId={viewingProfileUserId}
          currentUserId={user.id}
          currentUser={currentRealUser}
          currentUserIsAdmin={currentUserIsAdmin}
          userBirthDate={user.birthDate}
          posts={posts}
          comments={comments}
          blockedUserIds={effectiveBlockedUserIds}
          allUsers={allUsers}
          onClose={() => setViewingProfileUserId(null)}
          onLike={handleToggleLike}
          onSave={handleToggleSave}
          onAddComment={handleAddComment}
          onReactComment={handleToggleCommentReaction}
          onHashtagClick={(tag) => {
            setSelectedHashtagFilter(tag);
            setViewingProfileUserId(null);
            setActiveTab("home");
          }}
          onOpenAppeal={(p) => setAppealModalPost(p)}
          onToggleBlock={handleToggleBlockUser}
          onOpenReport={handleOpenReportSafe}
          onEditPost={handleStartEditPost}
          onDeletePost={handleDeletePost}
          onDeleteComment={handleDeleteComment}
          onSendFriendRequest={handleSendFriendRequest}
          onCancelFriendRequest={handleCancelFriendRequest}
          onRemoveFriend={handleRemoveFriend}
        />
      )}

      {/* Creator Invite Prompt Modal */}
      <CreatorInviteModal
        isOpen={showCreatorInviteModal}
        onClose={() => setShowCreatorInviteModal(false)}
        onApply={() => {
          setShowCreatorInviteModal(false);
          setShowPageApplyModal(true);
        }}
        onStartApply={() => {
          setShowCreatorInviteModal(false);
          setShowPageApplyModal(true);
        }}
        onDismiss30Days={() => {
          localStorage.setItem(
            "ualbber_creator_invite_snooze_until",
            new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
          );
          setShowCreatorInviteModal(false);
        }}
      />

      {/* Page Apply Modal */}
      <PageApplyModal
        isOpen={showPageApplyModal}
        user={currentRealUser}
        currentUser={currentRealUser}
        existingPage={pages.find((p) => p.ownerId === user.id)}
        onClose={() => setShowPageApplyModal(false)}
        onSubmitApplication={handleApplyPage}
      />

      {/* Page Settings & Team Management Modal */}
      {pageSettingsModalPage && (
        <PageSettingsModal
          isOpen={!!pageSettingsModalPage}
          page={pageSettingsModalPage}
          currentUser={currentRealUser}
          allUsers={allUsers}
          onClose={() => setPageSettingsModalPage(null)}
          onUpdatePage={async (updated) => {
            await handleUpdatePage(updated);
            setPageSettingsModalPage(updated);
          }}
          onDeletePage={async (pageId) => {
            await handleDeletePage(pageId);
            setPageSettingsModalPage(null);
          }}
        />
      )}

      {/* Global Action Loading Overlay */}
      {isActionLoading && (
        <LoadingSpinner fullScreen message={actionLoadingText} />
      )}

      {/* Global Terms Modal */}
      <TermsModal
        isOpen={!!termsModalTab}
        defaultTab={termsModalTab || "about"}
        onClose={() => setTermsModalTab(null)}
        termsConfig={termsConfig}
      />

      {/* Forced Terms Update Consent Modal when admin publishes a new requiring-reconsent version */}
      <TermsUpdateModal
        isOpen={
          isLoggedIn &&
          !user.isGuest &&
          Boolean(firebaseUser?.emailVerified) &&
          hasLoadedTermsConfig &&
          hasLoadedCloudUsers &&
          Boolean(termsConfig.requireReconsent) &&
          termsConfig.version > 1 &&
          (currentRealUser.acceptedTermsVersion || 1) < termsConfig.version
        }
        termsConfig={termsConfig}
        isSubmitting={isTermsAcceptSubmitting || isActionLoading}
        onAccept={handleAcceptUpdatedTerms}
        onDeclineAndDeleteAccount={handleDeleteAccount}
        onViewTerm={(tab) => setTermsModalTab(tab)}
      />

      {/* Full Screen Chat System View */}
      {isChatOpen && (
        <ChatSystem
          currentUser={currentRealUser}
          allUsers={allUsers}
          blockedUserIds={effectiveBlockedUserIds}
          onToggleBlock={handleToggleBlockUser}
          onCloseChat={handleCloseChat}
          onViewUserProfile={(userId) => {
            setIsChatOpen(false);
            setViewingProfileUserId(userId);
          }}
          onSelectPost={handleNavigateToPost}
          onSendFriendRequest={handleSendFriendRequest}
          onAcceptFriendRequest={handleAcceptFriendRequest}
          onRejectFriendRequest={handleRejectFriendRequest}
        />
      )}

      {/* Mint Green Progress & Venetian Blinds Transition Overlay for Chat Opening/Closing */}
      <MintProgressBlindsTransition
        isActive={isChatTransitionActive}
        isLoaded={isChatDataLoaded}
        onMidpoint={() => {
          if (chatTransitionTarget === "open") {
            setIsChatOpen(true);
          } else {
            setIsChatOpen(false);
          }
        }}
        onComplete={() => {
          setIsChatTransitionActive(false);
        }}
      />
      </div>
    );
  };

  return (
    <>
      {renderMainView()}

      {/* 登出告別影片 Modal（置於根層，確保封鎖頁與各頁面登出皆可正常顯示） */}
      <LogoutGoodbyeModal
        isOpen={isLogoutGoodbyeModalOpen}
        userName={user.name || user.username}
        onFinish={handleFinishGoodbyeModal}
      />

      {/* 登入轉場（確保資料擷取完畢才於遮罩覆蓋時切換頁面並開啟畫面） */}
      <MintProgressBlindsTransition
        isActive={isLoginBlindsActive}
        isLoaded={isLoginDataLoaded}
        onMidpoint={() => {
          if (pendingLoginActionRef.current) {
            const action = pendingLoginActionRef.current;
            pendingLoginActionRef.current = null;
            action();
          }
        }}
        onComplete={() => {
          setIsLoginBlindsActive(false);
        }}
      />

      {/* 登出轉場（置於根層，切換回未登入主頁後仍完整播完橫條滑出動畫） */}
      <MintProgressBlindsTransition
        isActive={isLogoutBlindsActive}
        skipProgressBar={true}
        onMidpoint={() => {
          if (pendingLogoutAction) {
            pendingLogoutAction();
            setPendingLogoutAction(null);
          }
        }}
        onComplete={() => {
          setIsLogoutBlindsActive(false);
        }}
      />
      {/* 防大量刷文真人驗證 Modal（置於根層，確保 CreatePostPage 開啟時亦可顯示） */}
      <ReCaptchaModal
        isOpen={postFraudChallenge.isOpen}
        action="create_post"
        title="防刷文安全驗證"
        reason={postFraudChallenge.reason}
        onClose={() => {
          setPostFraudChallenge({ isOpen: false, reason: "", pendingData: null });
        }}
        onVerifySuccess={async (challengeToken) => {
          const pending = postFraudChallenge.pendingData;
          setPostFraudChallenge({ isOpen: false, reason: "", pendingData: null });
          if (pending) {
            const ok = await handleCreatePost(pending, challengeToken);
            if (ok) {
              setIsCreatePostPageOpen(false);
              setEditingPost(null);
              setCreatePostPageId(null);
            }
          }
        }}
      />

      {/* In-app notice banner for Firebase passwordless sensitive action / 2FA verification */}
      {sensitiveVerifyNotice && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[150] w-[calc(100%-2rem)] max-w-md animate-fadeIn">
          <div
            className={`p-3.5 rounded-2xl border shadow-xl flex items-start justify-between gap-3 text-xs font-bold ${
              sensitiveVerifyNotice.tone === "emerald"
                ? "bg-emerald-50 dark:bg-emerald-950/90 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100"
                : "bg-rose-50 dark:bg-rose-950/90 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200"
            }`}
          >
            <div className="flex items-start gap-2">
              {sensitiveVerifyNotice.tone === "emerald" ? (
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              )}
              <span className="leading-relaxed">{sensitiveVerifyNotice.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setSensitiveVerifyNotice(null)}
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-full cursor-pointer shrink-0"
              aria-label="關閉提示"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Realtime Database Trusted Device Authorization Prompt */}
      {isLoggedIn && !pendingLoginVerification && (
        <DeviceApprovalOverlay
          request={incomingDeviceRequests[0] || null}
          onRespond={async (requestId, decision) => {
            if (!user?.id) return;
            try {
              await respondDeviceApprovalRequest(
                user.id,
                requestId,
                decision,
                getOrCreateDeviceId()
              );
              setIncomingDeviceRequests((prev) => prev.filter((r) => r.id !== requestId));
            } catch (err) {
              showToast(formatDeviceVerificationError(err), "error");
            }
          }}
        />
      )}

      {/* Creator & Official Management Studio */}
      {isLoggedIn && !user.isGuest && (
        <CreatorStudioPanel
          isOpen={isStudioOpen}
          initialTab={studioInitialTab}
          user={currentRealUser}
          allUsers={allUsers}
          userPosts={userPosts}
          drafts={postDrafts}
          onClose={() => setIsStudioOpen(false)}
          onSaveSettings={handleSaveCreatorSettings}
          onLoadDraft={(draft) => {
            setEditingPost(null);
            setEditingDraft(draft);
            setIsCreatePostPageOpen(true);
          }}
          onDeleteDraft={handleDeleteDraft}
          onOpenPlan={() => setActiveTab("plan")}
        />
      )}
    </>
  );
}
