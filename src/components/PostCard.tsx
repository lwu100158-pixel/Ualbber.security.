import React, { useState, useMemo, useRef, useEffect } from "react";
import { showToast } from "../lib/appDialog";
import {
  Heart,
  Bookmark,
  MessageCircle,
  Lock,
  Share2,
  CornerDownRight,
  EyeOff,
  AlertTriangle,
  MoreVertical,
  ThumbsDown,
  Sparkles,
  Flag,
  Edit3,
  Trash2,
  X,
  Check,
  Crown,
  Video,
  Paperclip,
  BarChart2,
  Clock,
  Globe,
  Languages,
  Users,
  CheckCircle2,
  Download,
  MapPin,
  UserCheck,
  ThumbsUp,
  SmilePlus,
  BookOpen,
  CalendarClock,
  Zap,
  BadgeCheck,
} from "lucide-react";
import { Post, Comment, User, FanPage, ReactionType, ChatMessage, SharedPostSnippet, AttachmentItem } from "../types";
import { auth, rtdb } from "../firebase";
import { sendChatMessageRtdb } from "../lib/chatRtdb";
import { isContentAgeRestricted, checkIsAdmin, checkIsFriend, checkIsGuest, isReportProtectedTarget, formatHandle, isDarkBgColor, detectPostLanguage, translatePostText, formatThreadsTime, sanitizeSafeUrl } from "../utils";
import { estimatePostReadTimeMs } from "../lib/feedAlgorithm";
import { UserAvatarMenu } from "./UserAvatarMenu";
import { MentionPopup, checkMentionTrigger } from "./MentionPopup";
import { MutedUserModal } from "./MutedUserModal";
import { FloatingHeartBurst, FloatingHeartItem } from "./FloatingHeartBurst";
import { ReactionIcon, REACTION_META, REACTION_ORDER } from "./ReactionIcon";
import { CommentsFullScreenModal } from "./CommentsFullScreenModal";
import { TierBadge } from "./TierBadge";
import { hasPlanTier } from "../lib/planConfig";
import { getAuthHeaders } from "../lib/apiAuth";
import { incrementPostViewInFirestore } from "../services/firestoreService";
import { renderPairedInlineMarkdown, renderRichAiText } from "../lib/pairedMarkdown";
import { Pin } from "lucide-react";

const viewedPostIdsThisSession = new Set<string>();

interface PostCardProps {
  post: Post;
  comments: Comment[];
  userBirthDate?: string | null;
  currentUserId: string;
  currentUserObj?: User;
  currentUserIsAdmin?: boolean;
  blockedUserIds?: string[];
  allUsers?: User[];
  pages?: FanPage[];
  onLike: (postId: string, reaction?: ReactionType) => void;
  onSave: (postId: string) => void;
  onAddComment: (
    postId: string,
    content: string,
    parentCommentId?: string,
    attachments?: AttachmentItem[]
  ) => void;
  onReactComment?: (commentId: string, reaction?: ReactionType) => void;
  onHashtagClick: (hashtag: string) => void;
  onOpenAppeal: (post: Post) => void;
  onViewProfile?: (userId: string) => void;
  onToggleBlock?: (userId: string) => void;
  onOpenReport?: (user: any, post?: Post) => void;
  onEditPost?: (postId: string, newContent?: string, newImageUrl?: string) => void;
  onDeletePost?: (postId: string) => void;
  onDeleteComment?: (commentId: string, postId?: string) => void;
  onNotInterested?: (postId: string) => void;
  onInterested?: (postId: string) => void;
  onVotePoll?: (postId: string, optionId: string) => void;
  onQuotePost?: (post: Post) => void;
  personalizationEnabled?: boolean;
  onPostDwell?: (post: Post, dwellMs: number) => void;
  autoOpenComments?: boolean;
  onAutoOpenCommentsHandled?: () => void;
  isPinned?: boolean;
  onTogglePinPost?: (postId: string) => void;
  trafficSource?: "feed" | "search" | "profile" | "share";
}

export const PostCard: React.FC<PostCardProps> = ({
  post,
  comments,
  userBirthDate,
  currentUserId,
  currentUserObj,
  currentUserIsAdmin = false,
  blockedUserIds = [],
  allUsers = [],
  pages = [],
  onLike,
  onSave,
  onAddComment,
  onReactComment,
  onHashtagClick,
  onOpenAppeal,
  onViewProfile = (_userId: string) => {},
  onToggleBlock = (_userId: string) => {},
  onOpenReport = (_user: any, _post?: Post) => {},
  onEditPost,
  onDeletePost,
  onDeleteComment,
  onNotInterested,
  onInterested,
  onVotePoll,
  onQuotePost,
  personalizationEnabled = false,
  onPostDwell,
  autoOpenComments = false,
  onAutoOpenCommentsHandled,
  isPinned = false,
  onTogglePinPost,
  trafficSource = "feed",
}) => {
  const [showComments, setShowComments] = useState(false);
  const onAutoOpenCommentsHandledRef = useRef(onAutoOpenCommentsHandled);
  onAutoOpenCommentsHandledRef.current = onAutoOpenCommentsHandled;

  useEffect(() => {
    if (autoOpenComments) {
      setShowComments(true);
      onAutoOpenCommentsHandledRef.current?.();
    }
  }, [autoOpenComments]);
  const [newCommentText, setNewCommentText] = useState("");
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isPostForceRevealed, setIsPostForceRevealed] = useState(false);
  const [revealedCommentIds, setRevealedCommentIds] = useState<Record<string, boolean>>({});

  // Mention Popup states for comment box
  const [showMentionPopup, setShowMentionPopup] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const [mentionIndex, setMentionIndex] = useState(-1);

  // Menu & Edit/Delete States
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isNotInterested, setIsNotInterested] = useState(false);
  const [isInterested, setIsInterested] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(post.content);
  const [editImageUrl, setEditImageUrl] = useState(post.imageUrl || "");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isImageZoomed, setIsImageZoomed] = useState(false);
  const [showTaggedUsersModal, setShowTaggedUsersModal] = useState(false);
  const [floatingHearts, setFloatingHearts] = useState<FloatingHeartItem[]>([]);
  const articleRef = useRef<HTMLElement | null>(null);
  const onPostDwellRef = useRef(onPostDwell);
  onPostDwellRef.current = onPostDwell;
  const [aiInsightResult, setAiInsightResult] = useState<{ label: string; text: string } | null>(null);
  const [isAiInsightLoading, setIsAiInsightLoading] = useState(false);

  // Record 1 real impression per post per session when card is viewed
  useEffect(() => {
    if (!post?.id || viewedPostIdsThisSession.has(post.id)) return;
    if (!currentUserId || currentUserId.startsWith("guest")) return;
    viewedPostIdsThisSession.add(post.id);
    incrementPostViewInFirestore(
      post.id,
      trafficSource as "feed" | "search" | "profile" | "share"
    );
  }, [post?.id, currentUserId, trafficSource]);

  useEffect(() => {
    if (!personalizationEnabled || !onPostDwellRef.current || isNotInterested) return;
    const el = articleRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    const readTimeMs = estimatePostReadTimeMs(post);
    let visibleStart: number | null = null;
    let accumulatedMs = 0;
    let reportedFullRead = false;
    let reportedQuickPass = false;
    let readTimer: ReturnType<typeof setTimeout> | null = null;

    const clearReadTimer = () => {
      if (readTimer) {
        clearTimeout(readTimer);
        readTimer = null;
      }
    };

    const startTracking = () => {
      if (reportedFullRead || visibleStart !== null) return;
      if (document.visibilityState !== "visible") return;
      visibleStart = Date.now();
      const remaining = Math.max(100, readTimeMs - accumulatedMs);
      clearReadTimer();
      readTimer = setTimeout(() => {
        if (!reportedFullRead) {
          reportedFullRead = true;
          accumulatedMs = readTimeMs;
          onPostDwellRef.current?.(post, readTimeMs + 100);
        }
      }, remaining);
    };

    const pauseTracking = (reportLeave: boolean) => {
      clearReadTimer();
      if (visibleStart !== null) {
        accumulatedMs += Date.now() - visibleStart;
        visibleStart = null;
      }
      if (reportLeave && !reportedFullRead && !reportedQuickPass && accumulatedMs >= 750) {
        reportedQuickPass = true;
        onPostDwellRef.current?.(post, accumulatedMs);
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
          startTracking();
        } else {
          pauseTracking(true);
        }
      },
      { threshold: [0.25, 0.5] }
    );

    observer.observe(el);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        pauseTracking(true);
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      pauseTracking(true);
      observer.disconnect();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [post.id, personalizationEnabled, isNotInterested]);

  // Post Language Detection & Translation States
  const detectedLang = useMemo(() => detectPostLanguage(post.content || ""), [post.content]);
  const [translatedText, setTranslatedText] = useState<string | null>(null);
  const [isTranslating, setIsTranslating] = useState(false);
  const [showTranslation, setShowTranslation] = useState(false);

  const handleToggleTranslate = async () => {
    if (showTranslation) {
      setShowTranslation(false);
      return;
    }
    if (translatedText) {
      setShowTranslation(true);
      return;
    }
    setIsTranslating(true);
    try {
      // 若原內容是繁體中文，翻譯為英文；若原內容非繁體中文，翻譯為繁體中文
      const target = detectedLang.isTraditionalChinese ? "en" : "zh-TW";
      const result = await translatePostText(post.content, target);
      setTranslatedText(result);
      setShowTranslation(true);
    } catch (err) {
      console.error("Translation failed:", err);
    } finally {
      setIsTranslating(false);
    }
  };

  // Reaction Configurations: 讚, 愛心, 驚訝, 生氣 (Vector Icons)
  const REACTIONS_CONFIG = useMemo(
    () =>
      REACTION_ORDER.map((type) => ({
        type,
        label: REACTION_META[type].label,
        activeTextClass: REACTION_META[type].activeTextClass,
      })),
    []
  );

  const myReaction: ReactionType | null = useMemo(() => {
    if (currentUserId && post.reactions && post.reactions[currentUserId]) {
      return post.reactions[currentUserId];
    }
    if (currentUserId && Array.isArray(post.likedUserIds) && post.likedUserIds.includes(currentUserId)) {
      return "like";
    }
    if (!currentUserId) {
      if (post.userReaction) return post.userReaction;
      if (post.likedByMe) return "like";
    }
    return null;
  }, [post.reactions, post.userReaction, post.likedUserIds, post.likedByMe, currentUserId]);

  const isLikedByMe = Boolean(myReaction);

  const reactionTypesPresent = useMemo(() => {
    const set = new Set<ReactionType>();
    if (post.reactions && Object.keys(post.reactions).length > 0) {
      (Object.values(post.reactions) as (ReactionType | undefined)[]).forEach((t) => {
        if (t) set.add(t);
      });
    } else if (post.likes > 0) {
      set.add("like");
    }
    return Array.from(set);
  }, [post.reactions, post.likes]);

  const [showReactionPicker, setShowReactionPicker] = useState(false);
  const [openCommentPickerId, setOpenCommentPickerId] = useState<string | null>(null);
  const longPressTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isLongPressActiveRef = useRef(false);
  const touchStartCoordsRef = useRef<{ x: number; y: number } | null>(null);
  const likeButtonRef = useRef<HTMLButtonElement | null>(null);
  const reactionPickerRef = useRef<HTMLDivElement | null>(null);
  const pickerToggleButtonRef = useRef<HTMLButtonElement | null>(null);

  // Outside click listener to dismiss post reaction picker
  useEffect(() => {
    if (!showReactionPicker) return;
    const handleDocClick = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        reactionPickerRef.current &&
        !reactionPickerRef.current.contains(target) &&
        (!likeButtonRef.current || !likeButtonRef.current.contains(target)) &&
        (!pickerToggleButtonRef.current || !pickerToggleButtonRef.current.contains(target))
      ) {
        setShowReactionPicker(false);
        isLongPressActiveRef.current = false;
      }
    };
    document.addEventListener("mousedown", handleDocClick);
    document.addEventListener("touchstart", handleDocClick);
    return () => {
      document.removeEventListener("mousedown", handleDocClick);
      document.removeEventListener("touchstart", handleDocClick);
    };
  }, [showReactionPicker]);

  // Outside click listener to dismiss open comment reaction picker
  useEffect(() => {
    if (!openCommentPickerId) return;
    const handleDocClick = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest(`[data-comment-picker="${openCommentPickerId}"]`)) {
        return;
      }
      setOpenCommentPickerId(null);
    };
    document.addEventListener("mousedown", handleDocClick);
    document.addEventListener("touchstart", handleDocClick);
    return () => {
      document.removeEventListener("mousedown", handleDocClick);
      document.removeEventListener("touchstart", handleDocClick);
    };
  }, [openCommentPickerId]);

  // Clean timer on unmount
  useEffect(() => {
    return () => {
      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current);
      }
    };
  }, []);

  const triggerBurstAnimation = (
    buttonElement: HTMLElement | null,
    reactionType: ReactionType = "heart"
  ) => {
    if (!buttonElement) return;
    const rect = buttonElement.getBoundingClientRect();
    const parent = buttonElement.closest("article");
    const parentRect = parent ? parent.getBoundingClientRect() : rect;

    const x = rect.left - parentRect.left + rect.width / 2;
    const y = rect.top - parentRect.top;

    // 貼文中央區域的目標座標（有些許隨機飄移量）
    const targetX = parentRect.width / 2 + (Math.random() * 24 - 12);
    const targetY = Math.min(y - 120, parentRect.height * 0.4) + (Math.random() * 16 - 8);

    const newHeart: FloatingHeartItem = {
      id: `${Date.now()}-${Math.random()}`,
      x,
      y,
      targetX,
      targetY,
      reactionType,
    };

    setFloatingHearts((prev) => [...prev, newHeart]);
  };

  const startLongPress = () => {
    isLongPressActiveRef.current = false;
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
    }
    longPressTimerRef.current = setTimeout(() => {
      isLongPressActiveRef.current = true;
      setShowReactionPicker(true);
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        try {
          navigator.vibrate(35);
        } catch (_) {}
      }
    }, 380);
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleMouseDown = () => {
    startLongPress();
  };

  const handleMouseUp = () => {
    cancelLongPress();
  };

  const handleMouseLeave = () => {
    cancelLongPress();
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length > 0) {
      touchStartCoordsRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
      };
    }
    startLongPress();
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartCoordsRef.current && e.touches.length > 0) {
      const dx = Math.abs(e.touches[0].clientX - touchStartCoordsRef.current.x);
      const dy = Math.abs(e.touches[0].clientY - touchStartCoordsRef.current.y);
      if (dx > 10 || dy > 10) {
        cancelLongPress();
      }
    }
  };

  const handleTouchEnd = () => {
    cancelLongPress();
  };

  const handleTouchCancel = () => {
    cancelLongPress();
  };

  const handleLikeButtonClick = () => {
    // If long press just triggered during this gesture, consume it without toggling
    if (isLongPressActiveRef.current) {
      isLongPressActiveRef.current = false;
      return;
    }

    if (showReactionPicker) {
      setShowReactionPicker(false);
    }

    if (!isLikedByMe) {
      triggerBurstAnimation(likeButtonRef.current, "like");
      onLike(post.id, "like");
    } else {
      onLike(post.id);
    }
  };

  const handleSelectReaction = (type: ReactionType, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    isLongPressActiveRef.current = false;
    setShowReactionPicker(false);
    cancelLongPress();

    if (myReaction !== type) {
      triggerBurstAnimation(likeButtonRef.current, type);
    }
    onLike(post.id, type);
  };

  const handleRemoveHeart = (id: string) => {
    setFloatingHearts((prev) => prev.filter((h) => h.id !== id));
  };

  const normalizeAuthId = (id?: string) => (id || "").replace(/^google_/, "").trim();
  const isPostPage = Boolean(post.isPagePost || post.pageId);
  // Find author user in allUsers if available for complete live profile information
  const liveAuthorById = !isPostPage
    ? allUsers?.find(
        (u) =>
          u.id &&
          post.authorId &&
          (u.id === post.authorId ||
            normalizeAuthId(u.id) === normalizeAuthId(post.authorId) ||
            (u.email && u.email.toLowerCase() === post.authorId.toLowerCase()))
      )
    : undefined;
  const authorUser =
    liveAuthorById ||
    (!isPostPage
      ? allUsers?.find(
          (u) =>
            (u.username && post.authorHandle && u.username.replace(/^@+/, "").toLowerCase() === post.authorHandle.replace(/^@+/, "").toLowerCase()) ||
            (u.name && post.authorName && u.name === post.authorName)
        )
      : undefined);
  const displayAuthorName = !isPostPage && liveAuthorById?.name ? liveAuthorById.name : post.authorName;
  const displayAuthorHandle =
    !isPostPage && liveAuthorById?.username
      ? `@${liveAuthorById.username.replace(/^@+/, "")}`
      : post.authorHandle;
  const displayAuthorAvatar = !isPostPage && liveAuthorById?.avatar ? liveAuthorById.avatar : post.authorAvatar;
  const isAuthorAdmin =
    checkIsAdmin(authorUser) ||
    checkIsAdmin({ id: post.authorId, name: displayAuthorName, username: displayAuthorHandle });

  const isDarkCard = post.cardStyle ? isDarkBgColor(post.cardStyle.bg) : false;

  const currentUser =
    currentUserObj ||
    allUsers?.find(
      (u) =>
        (currentUserId && u.id === currentUserId) ||
        (currentUserId && u.email?.toLowerCase() === currentUserId.toLowerCase()) ||
        (currentUserId && u.username && `@${u.username.replace(/^@+/, "")}`.toLowerCase() === currentUserId.toLowerCase())
    ) || (currentUserId ? ({ id: currentUserId } as User) : undefined);

  const isBlockedAuthor =
    blockedUserIds.includes(post.authorId) ||
    (authorUser && blockedUserIds.includes(authorUser.id)) ||
    (post.authorHandle &&
      blockedUserIds.some((id) => {
        const u = allUsers?.find((user) => user.id === id);
        return u?.username && `@${u.username.replace(/^@+/, "")}`.toLowerCase() === post.authorHandle?.replace(/^@+/, "").toLowerCase();
      }));

  const isCommentBlocked = (c: any) => {
    if (!blockedUserIds || blockedUserIds.length === 0) return false;
    if (c.authorId && blockedUserIds.includes(c.authorId)) return true;
    return blockedUserIds.some((id) => {
      const u = allUsers?.find((user) => user.id === id);
      if (!u) return false;
      const uHandle = (u.username || "").replace(/^@+/, "").toLowerCase();
      const cHandle = (c.authorHandle || "").replace(/^@+/, "").toLowerCase();
      return (uHandle && cHandle && uHandle === cHandle) || (u.name && c.authorName && u.name === c.authorName);
    });
  };
  
  // Check if current user is an internal manager/member of this post's fan page
  const isPageManager = Boolean(
    post.pageId &&
    pages &&
    pages.some((pg) => {
      if (pg.id !== post.pageId) return false;
      if (pg.ownerId === currentUserId) return true;
      if (currentUser?.name && pg.ownerName && pg.ownerName === currentUser.name) return true;
      return pg.members?.some((m) => m.userId === currentUserId);
    })
  );

  // Robust isAuthor detection (matches ID, Handle, Email, Name, or currentUserObj, or Page Manager)
  const isAuthor =
    Boolean(currentUserId) &&
    (currentUserId === post.authorId ||
      currentUserId === post.authorHandle ||
      (post.authorHandle && currentUserId && `@${currentUserId.replace(/^@+/, "")}`.toLowerCase() === post.authorHandle.replace(/^@+/, "").toLowerCase()) ||
      (currentUser && (
        currentUser.id === post.authorId ||
        currentUser.id === authorUser?.id ||
        (currentUser.email && post.authorId && currentUser.email.toLowerCase() === post.authorId.toLowerCase()) ||
        (currentUser.username && post.authorHandle && currentUser.username.replace(/^@+/, "").toLowerCase() === post.authorHandle.replace(/^@+/, "").toLowerCase()) ||
        (currentUser.name && post.authorName && currentUser.name === post.authorName)
      )) ||
      (authorUser && currentUser && authorUser.id === currentUser.id) ||
      (post.authorName && currentUser?.name && post.authorName === currentUser.name) ||
      isPageManager ||
      (!post.authorId && Boolean(currentUserId)));

  const canDelete = isAuthor || currentUserIsAdmin || isPageManager;

  const isSavedByMe = Array.isArray(post.savedUserIds) && currentUserId
    ? post.savedUserIds.includes(currentUserId)
    : false;

  const handleCommentChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setNewCommentText(val);

    const cursorPos = e.target.selectionStart || val.length;
    const trigger = checkMentionTrigger(val, cursorPos);

    if (trigger) {
      setShowMentionPopup(true);
      setMentionQuery(trigger.query);
      setMentionIndex(trigger.matchIndex);
    } else {
      setShowMentionPopup(false);
    }
  };

  const handleSelectMentionUser = (selectedUser: User) => {
    if (mentionIndex >= 0) {
      const handleToInsert = `@${selectedUser.username || selectedUser.name} `;
      const prefix = newCommentText.slice(0, mentionIndex);
      const textAfterMention = newCommentText.slice(mentionIndex);
      const restOfText = textAfterMention.replace(/^@[^\s]*/, "");
      setNewCommentText(prefix + handleToInsert + restOfText);
    }
    setShowMentionPopup(false);
  };

  const [showMutedNoticeModal, setShowMutedNoticeModal] = useState(false);
  const [replyingToComment, setReplyingToComment] = useState<{ id: string; authorName: string } | null>(null);

  const viewerUser = useMemo(
    () => allUsers.find((u) => u.id === currentUserId) || currentUserObj || null,
    [allUsers, currentUserId, currentUserObj]
  );

  const postAuthorUser = useMemo(
    () => allUsers.find((u) => u.id === post.authorId) || null,
    [allUsers, post.authorId]
  );

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommentText.trim() || isSubmittingComment) return;
    
    const me = allUsers.find((u) => u.id === currentUserId) || currentUserObj;
    const muteUntilMs = me?.mutedUntil ? new Date(me.mutedUntil).getTime() : NaN;
    const isMeMuted = Boolean(
      me?.isMuted && (!me.mutedUntil || isNaN(muteUntilMs) || muteUntilMs > Date.now())
    );
    if (isMeMuted) {
      setShowMutedNoticeModal(true);
      return;
    }

    setIsSubmittingComment(true);
    try {
      await onAddComment(post.id, newCommentText.trim(), replyingToComment?.id);
      setNewCommentText("");
      setReplyingToComment(null);
    } catch (err) {
      console.error("Error sending comment:", err);
    } finally {
      setIsSubmittingComment(false);
    }
  };

  const [showShareOptionsModal, setShowShareOptionsModal] = useState(false);
  const [shareFriendsModalOpen, setShareFriendsModalOpen] = useState(false);

  const handleShare = () => {
    setShowShareOptionsModal(true);
  };

  const handleCopyLink = () => {
    setShowShareOptionsModal(false);
    const postUrl = `https://ualbber.ai.studio/?postId=${post.id}`;
    navigator.clipboard?.writeText?.(postUrl);
    setCopied(true);
    setToastMessage("已複製貼文連結！");
    setTimeout(() => {
      setCopied(false);
      setToastMessage(null);
    }, 2000);
  };

  const executeSystemShare = async () => {
    setShowShareOptionsModal(false);
    const postUrl = `https://ualbber.ai.studio/?postId=${post.id}`;
    const shareData = {
      title: "ualbber",
      url: postUrl,
    };
    if (navigator.share) {
      try {
        await navigator.share(shareData);
        return;
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          console.warn("Navigator share error:", err);
        }
      }
    }
    navigator.clipboard?.writeText?.(postUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Menu action handlers
  const handleNotInterestedAction = () => {
    setIsNotInterested(true);
    setIsMenuOpen(false);
    onNotInterested?.(post.id);
  };

  const handleInterestedAction = () => {
    setIsInterested(true);
    setIsMenuOpen(false);
    setToastMessage("已標示為感興趣！");
    setTimeout(() => setToastMessage(null), 2500);
    onInterested?.(post.id);
    if (!post.likedByMe) {
      onLike(post.id);
    }
  };

  const isPostProtectedFromReport = isReportProtectedTarget(
    {
      id: post.authorId,
      name: displayAuthorName,
      handle: displayAuthorHandle,
      email: authorUser?.email,
      isAdmin: isAuthorAdmin,
      isPage: isPostPage,
    },
    post
  );

  const handleReportAction = () => {
    setIsMenuOpen(false);
    if (isPostProtectedFromReport) {
      showToast("管理員帳號與官方粉專受系統保護，無法提出檢舉。", "warning");
      return;
    }
    onOpenReport(
      {
        id: post.authorId,
        name: displayAuthorName,
        avatar: displayAuthorAvatar,
        handle: displayAuthorHandle,
      },
      post
    );
  };

  const handleOpenEditModal = () => {
    setIsMenuOpen(false);
    if (onEditPost) {
      onEditPost(post.id);
    } else {
      setEditContent(post.content);
      setEditImageUrl(post.imageUrl || "");
      setIsEditing(true);
    }
  };

  const handleSaveInlineEdit = () => {
    if (!editContent.trim()) return;
    setIsEditing(false);
    onEditPost?.(post.id, editContent.trim(), editImageUrl);
  };

  const handleConfirmDeletePost = () => {
    setShowDeleteConfirm(false);
    setIsMenuOpen(false);
    onDeletePost?.(post.id);
  };

  const handleToggleDiscussion = () => {
    setShowComments((prev) => !prev);
    setIsMenuOpen(false);
  };

  const isAiMentionUser = (u?: Partial<User> | null) => {
    if (!u) return false;
    const idLower = (u.id || "").trim().toLowerCase();
    const unameLower = (u.username || "").replace(/^@+/, "").trim().toLowerCase();
    return idLower === "ualbber_ai_bot" || unameLower === "ualbber.ai";
  };

  const isFriendPair = (a?: User | null, b?: User | null) => {
    if (!a || !b) return false;
    if (checkIsFriend(a, b.id) || (b.username && checkIsFriend(a, b.username))) return true;
    return Boolean(
      b.friends?.some(
        (fid) => fid === a.id || (a.username && fid.toLowerCase() === a.username.toLowerCase())
      )
    );
  };

  // Format content text with paired Markdown (**bold**, *italic*, ~~strike~~, `code`), interactive hashtag chips & @mentions (only friends or AI)
  const renderFormattedContent = (text: string, isDark = false, scopeAuthor?: User | null) => {
    const effectiveScopeAuthor = scopeAuthor !== undefined ? scopeAuthor : postAuthorUser;
    const renderMentionsAndHashtags = (segment: string, keyPrefix: string) => {
      const parts = segment.split(/(#[a-zA-Z0-9_\u4e00-\u9fa5]+|@[a-zA-Z0-9_\u4e00-\u9fa5]+(?:\.[a-zA-Z0-9_\u4e00-\u9fa5]+)*)/g);
      return parts.map((part, i) => {
        if (part.startsWith("#")) {
          const tag = part.substring(1);
          return (
            <button
              key={`${keyPrefix}-h-${i}`}
              onClick={(e) => {
                e.stopPropagation();
                onHashtagClick(tag);
              }}
              className={`${
                isDark
                  ? "text-emerald-300 hover:text-emerald-200 font-bold"
                  : "text-emerald-600 hover:text-emerald-700 font-semibold"
              } inline-block hover:underline cursor-pointer transition-colors px-0.5`}
            >
              {part}
            </button>
          );
        }
        if (part.startsWith("@")) {
          const mentionTarget = part.substring(1).trim();
          const cleanTarget = mentionTarget.toLowerCase();

          const matchedUser = allUsers?.find((u) => {
            if (!u || checkIsGuest(u)) return false;
            const cleanUsername = (u.username || "").replace(/^@+/, "").toLowerCase();
            const cleanName = (u.name || "").toLowerCase();
            const cleanId = (u.id || "").toLowerCase();
            return (
              cleanUsername === cleanTarget ||
              cleanName === cleanTarget ||
              cleanId === cleanTarget ||
              (cleanUsername === "ualbber.ai" && (cleanTarget === "ualbber.ai" || cleanTarget === "ualbber"))
            );
          });

          const isMentionAllowed = Boolean(
            matchedUser &&
              (isAiMentionUser(matchedUser) ||
                isFriendPair(effectiveScopeAuthor, matchedUser) ||
                isFriendPair(viewerUser, matchedUser))
          );

          // 只有在系統中存在且為好友或 @ualbber.ai 時，才渲染為可點擊的提及標籤
          if (matchedUser && isMentionAllowed) {
            return (
              <button
                key={`${keyPrefix}-m-${i}`}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onViewProfile?.(matchedUser.id);
                }}
                className={`${
                  isDark
                    ? "text-emerald-200 bg-emerald-950/80 hover:bg-emerald-900 hover:text-emerald-100 border-emerald-500/50"
                    : "text-emerald-600 bg-emerald-50 hover:bg-emerald-100 hover:text-emerald-700 border-emerald-100/80"
                } font-bold px-1 py-0.5 rounded-md border inline-block mx-0.5 cursor-pointer hover:underline transition-colors`}
                title={`查看 ${matchedUser.name} 的個人主頁`}
              >
                {part}
              </button>
            );
          }

          return <span key={`${keyPrefix}-m-${i}`}>{part}</span>;
        }
        return <span key={`${keyPrefix}-t-${i}`}>{part}</span>;
      });
    };

    return renderPairedInlineMarkdown(
      text,
      { isDark, renderPlainSegment: renderMentionsAndHashtags },
      "fmt"
    );
  };

  // Age restriction check for post (免除年齡屏蔽)
  const isPostRestricted = false;

  const toggleRevealComment = (commentId: string) => {
    setRevealedCommentIds((prev) => ({
      ...prev,
      [commentId]: !prev[commentId],
    }));
  };

  if (isBlockedAuthor) {
    return (
      <article className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 text-xs text-slate-500 flex items-center justify-between">
        <span>已隱藏來自經您封鎖的使用者的貼文 ({displayAuthorName})</span>
        <button
          onClick={() => onToggleBlock(post.authorId)}
          className="text-emerald-600 font-bold hover:underline cursor-pointer"
        >
          解除封鎖
        </button>
      </article>
    );
  }

  if (isNotInterested) {
    return (
      <article className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 text-xs text-slate-500 flex items-center justify-between animate-fadeIn">
        <span>已將此貼文標示為不感興趣（已為您隱藏）</span>
        <button
          onClick={() => setIsNotInterested(false)}
          className="text-emerald-600 font-bold hover:underline cursor-pointer"
        >
          取消隱藏
        </button>
      </article>
    );
  }

  const postComments = comments || [];
  const commentsCount = postComments.length;
  const resolvedTaggedUsers: User[] = (() => {
    const raw = post.imageTaggedUserIds || [];
    const seen = new Set<string>();
    const list: User[] = [];
    raw.forEach((uId) => {
      if (!uId || seen.has(uId)) return;
      const found = allUsers.find((x) => x.id === uId);
      if (found) {
        seen.add(uId);
        list.push(found);
      }
    });
    return list;
  })();

  return (
    <article
      ref={articleRef}
      id={`post-${post.id}`}
      className="bg-white rounded-3xl border border-slate-100 shadow-xs hover:shadow-md transition-all relative"
    >
      {/* 點擊愛心飄升爆裂動畫 */}
      <FloatingHeartBurst hearts={floatingHearts} onRemove={handleRemoveHeart} />

      {/* Toast Notification */}
      {toastMessage && (
        <div className="absolute top-2 left-1/2 -translate-x-1/2 z-40 bg-slate-800/90 text-white px-3.5 py-1.5 rounded-full text-xs font-semibold shadow-lg backdrop-blur-md animate-fadeIn">
          {toastMessage}
        </div>
      )}

      {/* Post Header */}
      <div className="p-4 flex items-center justify-between gap-2 border-b border-slate-50">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {(() => {
            const authorRecord =
              liveAuthorById ||
              allUsers.find((u) => u.id === post.authorId) ||
              (post.authorId === currentUserId ? currentUserObj : undefined);
            return (
          <>
          <UserAvatarMenu
            user={{
              id: post.authorId,
              name: displayAuthorName,
              avatar: displayAuthorAvatar,
              handle: displayAuthorHandle,
              isPage: isPostPage,
              planTier: authorRecord?.planTier,
              isPlus: authorRecord?.isPlus,
              plusExpiresAt: authorRecord?.plusExpiresAt,
              isVerifiedOfficial: authorRecord?.isVerifiedOfficial,
              verifiedAt: authorRecord?.verifiedAt,
              avatarFrame: authorRecord?.avatarFrame,
              creatorTag: authorRecord?.creatorTag,
            }}
            isPage={isPostPage}
            isProtected={isPostProtectedFromReport}
            isPlus={Boolean(
              !isPostPage && authorRecord?.isPlus
            )}
            currentUserId={currentUserId}
            isBlocked={blockedUserIds.includes(post.authorId)}
            onViewProfile={onViewProfile}
            onToggleBlock={onToggleBlock}
            onOpenReport={(u) => onOpenReport(u, post)}
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-x-1.5 gap-y-1 flex-wrap min-w-0">
              <span className="font-bold text-slate-800 text-sm truncate min-w-0 max-w-full">
                {displayAuthorName}
              </span>
              {!post.isPagePost && <TierBadge user={authorRecord} showCreatorTag compact />}
              {isAuthorAdmin && (
                <Crown className="w-4 h-4 text-amber-500 fill-amber-400 shrink-0" title="ualbber 官方管理員" />
              )}
              {post.isPagePost && (
                <span
                  title="官方粉專"
                  aria-label="官方粉專"
                  className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 shrink-0"
                >
                  <BadgeCheck className="w-3 h-3" />
                </span>
              )}
              {isPinned && (
                <span className="bg-slate-900 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full inline-flex items-center gap-0.5 shrink-0 whitespace-nowrap leading-none">
                  <Pin className="w-2.5 h-2.5" />
                  置頂
                </span>
              )}
              {post.fanClubOnly && (
                <span className="bg-amber-500 text-white text-[10px] font-extrabold px-1.5 py-0.2 rounded-full flex items-center gap-0.5 shadow-2xs shrink-0">
                  <Crown className="w-2.5 h-2.5" />
                  <span>俱樂部專屬</span>
                </span>
              )}
              {post.fanClubPriority && (
                <span className="bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold px-1.5 py-0.2 rounded-full flex items-center gap-0.5 shrink-0">
                  <Zap className="w-2.5 h-2.5 text-amber-600" />
                  <span>俱樂部優先</span>
                </span>
              )}
              {isInterested && (
                <span className="bg-emerald-100 text-emerald-700 text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0">
                  感興趣
                </span>
              )}
              {post.scheduledAt && new Date(post.scheduledAt).getTime() > Date.now() && (
                <span className="bg-indigo-100 text-indigo-800 border border-indigo-200 text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 shrink-0">
                  <CalendarClock className="w-3 h-3 text-indigo-600" />
                  <span>
                    已排程 ·{" "}
                    {new Date(post.scheduledAt).toLocaleString("zh-TW", {
                      month: "2-digit",
                      day: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                      hour12: false,
                    })}
                  </span>
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5 flex-wrap">
              <span>
                {formatHandle(displayAuthorHandle)}
              </span>
              <span>•</span>
              <span>
                {formatThreadsTime(post.createdAt)}
              </span>
              {/* Visibility Badge */}
              {post.visibility === "friends" ? (
                <>
                  <span>•</span>
                  <span className="flex items-center gap-0.5 text-blue-600 font-medium">
                    <Users className="w-3 h-3" />
                    只限朋友
                  </span>
                </>
              ) : post.isPrivate || post.visibility === "private" ? (
                <>
                  <span>•</span>
                  <span className="flex items-center gap-0.5 text-slate-500 font-medium">
                    <Lock className="w-3 h-3" />
                    私人
                  </span>
                </>
              ) : (
                <>
                  <span>•</span>
                  <span className="flex items-center gap-0.5 text-slate-400 font-normal">
                    <Globe className="w-3 h-3" />
                    公開
                  </span>
                </>
              )}
              {/* Story Clock Badge */}
              {post.expiresAt && (
                <span className="bg-amber-100 text-amber-800 font-bold text-[10px] px-2 py-0.5 rounded-full flex items-center gap-1 border border-amber-200">
                  <Clock className="w-3 h-3 text-amber-600 animate-spin" style={{ animationDuration: "8s" }} />
                  限時動態
                </span>
              )}
              {/* Post Location Badge */}
              {post.location?.name && (
                <>
                  <span>•</span>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(post.location.name)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="flex items-center gap-0.5 text-emerald-600 hover:text-emerald-700 font-medium hover:underline cursor-pointer"
                    title="在 Google Maps 查看地點"
                  >
                    <MapPin className="w-3 h-3 text-emerald-500" />
                    <span>{post.location.name}</span>
                  </a>
                </>
              )}
            </div>
          </div>
          </>
            );
          })()}
        </div>

        {/* Top Right Action Area */}
        <div className="relative">
          <button
            onClick={() => setIsMenuOpen((prev) => !prev)}
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            title="開啟貼文選單"
          >
            <MoreVertical className="w-5 h-5" />
          </button>

          {/* Three-dots Menu Dropdown */}
          {isMenuOpen && (
            <>
              <div
                className="fixed inset-0 z-10"
                onClick={() => setIsMenuOpen(false)}
              />
              <div className="absolute right-0 top-full mt-1 z-20 w-56 bg-white rounded-2xl shadow-xl border border-slate-100 py-1.5 animate-fadeIn text-xs text-slate-700 font-medium">
                {/* 1. 不感興趣 */}
                <button
                  onClick={handleNotInterestedAction}
                  className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-slate-50 transition-colors text-left cursor-pointer"
                >
                  <ThumbsDown className="w-4 h-4 text-slate-400" />
                  <span>不感興趣</span>
                </button>

                {/* 2. 感興趣 */}
                <button
                  onClick={handleInterestedAction}
                  className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-emerald-50 text-emerald-700 transition-colors text-left cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-emerald-500" />
                  <span>感興趣</span>
                </button>

                {/* 3. 檢舉這個貼文（管理員與官方粉專受保護不顯示） */}
                {!isPostProtectedFromReport && (
                  <button
                    onClick={handleReportAction}
                    className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-amber-50 text-amber-700 transition-colors text-left cursor-pointer border-t border-slate-100/80"
                  >
                    <Flag className="w-4 h-4 text-amber-500" />
                    <span>檢舉這個貼文</span>
                  </button>
                )}

                {/* 4. 置頂／取消置頂貼文（發佈者） */}
                {isAuthor && onTogglePinPost && !post.isPagePost && (
                  <button
                    onClick={() => {
                      setIsMenuOpen(false);
                      onTogglePinPost(post.id);
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-emerald-50 text-emerald-700 transition-colors text-left cursor-pointer border-t border-slate-100/80"
                  >
                    <Pin className="w-4 h-4 text-emerald-600" />
                    <span>{isPinned ? "取消置頂" : "置頂於個人主頁"}</span>
                  </button>
                )}

                {/* 4b. 修改這個貼文（發佈者或粉專管理團隊） */}
                {isAuthor && (
                  <button
                    onClick={handleOpenEditModal}
                    className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-blue-50 text-blue-700 transition-colors text-left cursor-pointer border-t border-slate-100/80"
                  >
                    <Edit3 className="w-4 h-4 text-blue-500" />
                    <span>修改這個貼文 (進入完整編輯頁)</span>
                  </button>
                )}

                {/* 5. 刪除這個貼文（僅發佈者以及管理員） */}
                {canDelete && (
                  <button
                    onClick={() => {
                      setIsMenuOpen(false);
                      setShowDeleteConfirm(true);
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-rose-50 text-rose-600 transition-colors text-left cursor-pointer font-semibold border-t border-slate-100/80"
                  >
                    <Trash2 className="w-4 h-4 text-rose-500" />
                    <span>刪除這個貼文 (發佈者/管理員)</span>
                  </button>
                )}

                {/* 6. 討論 */}
                <button
                  onClick={handleToggleDiscussion}
                  className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-slate-50 transition-colors text-left cursor-pointer border-t border-slate-100/80"
                >
                  <MessageCircle className="w-4 h-4 text-emerald-600" />
                  <span>討論區 ({commentsCount})</span>
                </button>

                {/* 7. 智慧重點摘要 (PRO+) */}
                {hasPlanTier(currentUserObj, "pro") && (post.content?.length || 0) > 40 && (
                  <button
                    onClick={async () => {
                      setIsMenuOpen(false);
                      setIsAiInsightLoading(true);
                      setAiInsightResult({ label: "重點摘要", text: "正在整理重點..." });
                      try {
                        const headers = await getAuthHeaders(true);
                        const resp = await fetch("/api/ai/studio-assist", {
                          method: "POST",
                          headers,
                          body: JSON.stringify({
                            mode: "summarize_thread",
                            content: post.content,
                            comments: comments.slice(0, 20).map((c) => `${c.authorName}：${c.content}`),
                          }),
                        });
                        const data = await resp.json();
                        if (!resp.ok || !data?.result) {
                          setAiInsightResult({ label: "重點摘要", text: data?.error || "目前無法產生摘要，請稍後再試。" });
                        } else {
                          setAiInsightResult({ label: "重點摘要", text: String(data.result) });
                        }
                      } catch {
                        setAiInsightResult({ label: "重點摘要", text: "連線失敗，請稍後再試。" });
                      } finally {
                        setIsAiInsightLoading(false);
                      }
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-violet-50 text-violet-700 transition-colors text-left cursor-pointer border-t border-slate-100/80"
                  >
                    <Sparkles className="w-4 h-4 text-violet-500" />
                    <span>整理貼文與討論重點</span>
                  </button>
                )}

                {/* 8. 留言情緒與重點 (MAX) */}
                {hasPlanTier(currentUserObj, "max") && comments.length > 0 && (
                  <button
                    onClick={async () => {
                      setIsMenuOpen(false);
                      setIsAiInsightLoading(true);
                      setAiInsightResult({ label: "留言情緒分析", text: "正在分析留言氛圍..." });
                      try {
                        const headers = await getAuthHeaders(true);
                        const resp = await fetch("/api/ai/studio-assist", {
                          method: "POST",
                          headers,
                          body: JSON.stringify({
                            mode: "comment_sentiment",
                            content: post.content,
                            comments: comments.slice(0, 30).map((c) => `${c.authorName}：${c.content}`),
                          }),
                        });
                        const data = await resp.json();
                        if (!resp.ok || !data?.result) {
                          setAiInsightResult({ label: "留言情緒分析", text: data?.error || "目前無法分析，請稍後再試。" });
                        } else {
                          setAiInsightResult({ label: "留言情緒分析", text: String(data.result) });
                        }
                      } catch {
                        setAiInsightResult({ label: "留言情緒分析", text: "連線失敗，請稍後再試。" });
                      } finally {
                        setIsAiInsightLoading(false);
                      }
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-sky-50 text-sky-700 transition-colors text-left cursor-pointer border-t border-slate-100/80"
                  >
                    <BarChart2 className="w-4 h-4 text-sky-500" />
                    <span>分析留言情緒與焦點</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Main Post Body */}
      <div className="p-4 space-y-3">
        {isPostRestricted && !isPostForceRevealed ? (
          <div className="p-5 bg-amber-50/80 rounded-2xl border border-amber-200/80 text-center space-y-2.5 my-1">
            <div className="flex items-center justify-center gap-2 text-xs font-bold text-amber-900">
              <EyeOff className="w-4 h-4 text-amber-600 shrink-0" />
              <span>這則貼文不符合您的年齡層，確定要觀看嗎？</span>
            </div>
            <button
              onClick={() => setIsPostForceRevealed(true)}
              className="px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl transition-all shadow-xs cursor-pointer inline-block"
            >
              確定觀看
            </button>
          </div>
        ) : (
          (() => {
            const hasCustomCardStyle =
              !!post.cardStyle &&
              post.cardStyle.bg.trim().toLowerCase() !== "#ffffff";
            const isLightCustomCard = hasCustomCardStyle && !isDarkCard;
            return (
          <div
            className={`space-y-3 transition-all ${
              post.cardStyle
                ? hasCustomCardStyle
                  ? "p-6 rounded-3xl border shadow-inner"
                  : "p-6 rounded-3xl border border-slate-200/80 bg-slate-50/60"
                : ""
            }`}
            style={
              hasCustomCardStyle && post.cardStyle
                ? {
                    background: post.cardStyle.bg,
                    borderColor: isDarkCard ? "rgba(255, 255, 255, 0.2)" : "rgba(0, 0, 0, 0.08)",
                  }
                : undefined
            }
          >
            {/* Card Style Title (Top-Center) */}
            {post.cardStyle?.title && (
              <div
                className={`text-center font-extrabold text-lg sm:text-xl tracking-wide pb-2 border-b mb-2 ${
                  isDarkCard
                    ? "text-white border-white/20 drop-shadow-xs"
                    : isLightCustomCard
                    ? "!text-slate-900 border-slate-900/15"
                    : "text-slate-900 border-slate-200/80"
                }`}
              >
                {post.cardStyle.title}
              </div>
            )}

            {/* Post Content Text */}
            <p
              className={`text-sm sm:text-base leading-relaxed whitespace-pre-line ${
                isDarkCard
                  ? "text-white font-normal"
                  : isLightCustomCard
                  ? "!text-slate-900 font-normal"
                  : "text-slate-900 font-normal"
              }`}
            >
              {renderFormattedContent(post.content, isDarkCard)}
            </p>

            {/* Subtle Language Detection & Translation Toggle */}
            {post.content && post.content.trim().length > 0 && (
              <div className="pt-2">
                <div className="flex items-center gap-1.5 text-[11px] select-none">
                  <Languages className={`w-3.5 h-3.5 ${isDarkCard ? "text-white/50" : "text-slate-400/80"}`} />
                  <span className={`${isDarkCard ? "text-white/60" : "text-slate-400"}`}>
                    {detectedLang.name}
                  </span>
                  <span className={`${isDarkCard ? "text-white/30" : "text-slate-300"}`}>•</span>
                  <button
                    type="button"
                    onClick={handleToggleTranslate}
                    disabled={isTranslating}
                    className={`font-medium transition-colors cursor-pointer inline-flex items-center gap-1 hover:underline ${
                      isDarkCard
                        ? "text-emerald-300/80 hover:text-emerald-200"
                        : "text-slate-400 hover:text-emerald-600"
                    }`}
                  >
                    {isTranslating ? (
                      <span className="inline-flex items-center gap-1 animate-pulse">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                        翻譯中...
                      </span>
                    ) : showTranslation ? (
                      <span>顯示原文</span>
                    ) : (
                      <span>翻譯</span>
                    )}
                  </button>
                </div>

                {/* Translation Display Area */}
                {showTranslation && translatedText && (
                  <div
                    className={`mt-2 p-3 rounded-2xl border text-xs leading-relaxed space-y-1.5 transition-all ${
                      isDarkCard
                        ? "bg-white/10 border-white/20 text-white"
                        : "bg-emerald-50/60 border-emerald-100 text-slate-800"
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-bold">
                      <span
                        className={`flex items-center gap-1 ${
                          isDarkCard ? "text-emerald-300" : "text-emerald-700"
                        }`}
                      >
                        <Sparkles className="w-3 h-3" />
                        {detectedLang.isTraditionalChinese ? "英文翻譯" : "繁體中文翻譯"}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowTranslation(false)}
                        className={`hover:underline cursor-pointer ${
                          isDarkCard ? "text-white/60 hover:text-white" : "text-slate-400 hover:text-slate-600"
                        }`}
                      >
                        隱藏翻譯
                      </button>
                    </div>
                    <p
                      className={`whitespace-pre-line ${
                        isDarkCard ? "text-white/95" : "text-slate-700"
                      }`}
                    >
                      {renderFormattedContent(translatedText, isDarkCard)}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
          );
        })()
        )}

            {/* Embedded Inserted Quoted Post Card */}
            {post.sharedPost && (
              <div
                className={`mt-3 rounded-2xl overflow-hidden border transition-all ${
                  isDarkCard
                    ? "bg-white/5 border-white/20 text-white"
                    : "bg-slate-50/90 border-slate-200/90 text-slate-800"
                }`}
              >
                <div
                  className={`p-3 border-b flex items-center justify-between gap-2 ${
                    isDarkCard ? "border-white/10 bg-white/5" : "border-slate-200/70 bg-slate-100/60"
                  }`}
                >
                  {(() => {
                    const sharedAuthor =
                      !post.sharedPost?.isPagePost && post.sharedPost?.authorId
                        ? allUsers?.find(
                            (u) =>
                              u.id === post.sharedPost?.authorId ||
                              normalizeAuthId(u.id) === normalizeAuthId(post.sharedPost?.authorId)
                          )
                        : undefined;
                    const sName = sharedAuthor?.name || post.sharedPost!.authorName;
                    const sHandle = sharedAuthor?.username
                      ? `@${sharedAuthor.username.replace(/^@+/, "")}`
                      : post.sharedPost!.authorHandle;
                    const sAvatar =
                      sharedAuthor?.avatar ||
                      post.sharedPost!.authorAvatar ||
                      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80";
                    return (
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={sAvatar}
                          alt={sName}
                          className="w-7 h-7 rounded-full object-cover shrink-0 ring-1 ring-black/10"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold truncate">{sName}</span>
                            {sHandle && (
                              <span className={`text-[10px] truncate ${isDarkCard ? "text-white/60" : "text-slate-400"}`}>
                                {sHandle}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                  <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full shrink-0 flex items-center gap-1 bg-violet-100 text-violet-700">
                    <Share2 className="w-3 h-3" />
                    引用貼文
                  </span>
                </div>

                <div className="p-3 space-y-2">
                  <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-line line-clamp-4">
                    {post.sharedPost.content}
                  </p>

                  {post.sharedPost.imageUrl && (
                    <div className="rounded-xl overflow-hidden border border-black/5 max-h-56 bg-slate-900/5">
                      <img
                        src={post.sharedPost.imageUrl}
                        alt="引用貼文圖片"
                        className="w-full max-h-56 object-cover"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Video Player */}
            {post.videoUrl && (
              <div className="rounded-2xl overflow-hidden border border-slate-900/10 bg-black mt-2">
                <video
                  src={post.videoUrl}
                  controls
                  playsInline
                  className="w-full max-h-[500px] object-contain"
                />
              </div>
            )}

            {/* Image Attachment */}
            {post.imageUrl && (
              <>
                <div
                  onClick={() => setIsImageZoomed(true)}
                  className="rounded-2xl overflow-hidden border border-slate-100/80 bg-slate-900/5 flex items-center justify-center cursor-zoom-in group relative transition-all"
                  title="點擊查看全螢幕原圖"
                >
                  <img
                    src={post.imageUrl}
                    alt="Post attachment"
                    className="w-full max-h-[550px] sm:max-h-[650px] object-contain transition-transform duration-300 group-hover:scale-[1.01]"
                  />
                  
                  {/* Bottom-Right Overlay: Image Location & Tagged Users */}
                  <div
                    className="absolute bottom-3 right-3 flex flex-col items-end gap-1.5 z-10"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {post.imageLocation && (
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(post.imageLocation)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="bg-slate-900/80 hover:bg-slate-900 backdrop-blur-md text-white text-[11px] font-semibold px-2.5 py-1 rounded-full flex items-center gap-1 shadow-md cursor-pointer transition-colors"
                        title="在 Google Maps 查看景點"
                      >
                        <MapPin className="w-3 h-3 text-emerald-400" />
                        <span>{post.imageLocation}</span>
                      </a>
                    )}

                    {resolvedTaggedUsers.length > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowTaggedUsersModal(true);
                        }}
                        className="bg-slate-900/80 hover:bg-slate-900 backdrop-blur-md text-white text-[11px] font-semibold px-2.5 py-1 rounded-full flex items-center gap-1.5 shadow-md cursor-pointer transition-transform active:scale-95"
                      >
                        {resolvedTaggedUsers.length >= 3 && (
                          <div className="flex items-center -space-x-1.5">
                            {resolvedTaggedUsers.slice(0, 3).map((u) => (
                              <img
                                key={u.id}
                                src={u.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=100&q=80"}
                                alt={u.name}
                                className="w-4 h-4 rounded-full border border-white object-cover"
                              />
                            ))}
                          </div>
                        )}
                        <span>
                          {resolvedTaggedUsers.length === 1
                            ? resolvedTaggedUsers[0].name
                            : resolvedTaggedUsers.length === 2
                            ? `${resolvedTaggedUsers[0].name} 和 ${resolvedTaggedUsers[1].name} 的合照`
                            : `等 ${resolvedTaggedUsers.length} 人的合照`}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Tagged Users Modal */}
                {showTaggedUsersModal && resolvedTaggedUsers.length > 0 && (
                  <div
                    className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowTaggedUsersModal(false);
                    }}
                  >
                    <div
                      className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl border border-slate-100 space-y-3 animate-scaleUp"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-between border-b pb-2.5">
                        <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                          <Users className="w-4 h-4 text-blue-600 shrink-0" />
                          <span>這張照片中的人</span>
                          <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full font-bold">
                            {resolvedTaggedUsers.length} 人
                          </span>
                        </h3>
                        <button
                          type="button"
                          onClick={() => setShowTaggedUsersModal(false)}
                          className="text-slate-400 hover:text-slate-600 p-1 rounded-full cursor-pointer"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>

                      <div className="space-y-2 max-h-64 overflow-y-auto">
                        {resolvedTaggedUsers.map((u) => (
                          <div
                            key={u.id}
                            onClick={() => {
                              setShowTaggedUsersModal(false);
                              onViewProfile(u.id);
                            }}
                            className="flex items-center justify-between p-2.5 rounded-2xl bg-slate-50 border border-slate-100 hover:bg-blue-50/50 hover:border-blue-200 transition-all cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5">
                              <img
                                src={u.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=100&q=80"}
                                alt={u.name}
                                className="w-9 h-9 rounded-full object-cover border"
                              />
                              <div>
                                <p className="text-xs font-bold text-slate-800">{u.name}</p>
                                <p className="text-[10px] text-slate-400 font-mono">@{u.username || u.id}</p>
                              </div>
                            </div>
                            <span className="text-[11px] font-bold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-lg">查看主頁</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Image Zoom Modal */}
                {isImageZoomed && (
                  <div
                    className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 animate-fadeIn"
                    onClick={() => setIsImageZoomed(false)}
                  >
                    <button
                      onClick={() => setIsImageZoomed(false)}
                      className="absolute top-4 right-4 text-white/80 hover:text-white bg-slate-800/60 p-2.5 rounded-full backdrop-blur-xs transition-colors cursor-pointer"
                      title="關閉"
                    >
                      <X className="w-6 h-6" />
                    </button>
                    <img
                      src={post.imageUrl}
                      alt="Enlarged view"
                      className="max-w-full max-h-[90vh] object-contain rounded-xl shadow-2xl"
                      onClick={(e) => e.stopPropagation()}
                    />
                  </div>
                )}
              </>
            )}

            {/* Attachments Section (<p> / Box) */}
            {Array.isArray(post.attachments) && post.attachments.length > 0 && (
              <p className="mt-3 bg-slate-50/90 border border-slate-200/80 rounded-2xl p-3 space-y-2 text-xs">
                {post.attachments.map((att) => {
                  const ext = att.name.includes(".") ? att.name.split(".").pop()?.toUpperCase() : "FILE";
                  return (
                    <a
                      key={att.id}
                      href={sanitizeSafeUrl(att.url, false) || "#"}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between p-2 rounded-xl bg-white border border-slate-100 hover:border-emerald-300 hover:bg-emerald-50/30 transition-all group cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {att.isImage ? (
                          <img
                            src={sanitizeSafeUrl(att.url)}
                            alt={att.name}
                            className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-lg bg-emerald-100/80 text-emerald-700 flex items-center justify-center shrink-0 font-bold">
                            <Paperclip className="w-4 h-4" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-slate-800 truncate group-hover:text-emerald-700">
                            {att.name}
                          </p>
                          <p className="text-[10px] text-slate-400 font-mono">
                            {ext} {att.size ? `• ${(att.size / 1024).toFixed(0)} KB` : ""}
                          </p>
                        </div>
                      </div>
                      <Download className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 shrink-0 ml-2" />
                    </a>
                  );
                })}
              </p>
            )}

            {/* Poll System */}
            {post.poll && (() => {
              const poll = post.poll;
              const expMs = new Date(poll.expiresAt).getTime();
              const isEnded = Boolean(poll.isEnded || (!isNaN(expMs) && expMs <= Date.now()));
              const hasVoted = poll.options.some((opt) => opt.votedUserIds?.includes(currentUserId));
              const showResults = hasVoted || isEnded;
              const totalVotes = poll.options.reduce((acc, opt) => acc + (opt.votes || 0), 0);
              const maxVotes = poll.options.reduce((max, opt) => Math.max(max, opt.votes || 0), 0);
              const winningOptions =
                isEnded && maxVotes > 0
                  ? poll.options.filter((opt) => (opt.votes || 0) === maxVotes)
                  : [];

              // Calculate remaining hours/minutes string
              const diffMs = expMs - Date.now();
              let timeStr = "";
              if (isEnded || (!isNaN(diffMs) && diffMs <= 0)) {
                timeStr = "活動已結束";
              } else if (!isNaN(diffMs)) {
                const h = Math.floor(diffMs / (1000 * 60 * 60));
                const m = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
                timeStr = h > 0 ? `還剩 ${h} 小時 ${m} 分鐘` : `還剩 ${m} 分鐘`;
              }

              return (
                <div className="mt-3 bg-slate-50 border border-slate-200/80 rounded-2xl p-4 space-y-3 animate-fadeIn text-slate-800">
                  <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-700">
                    <span className="flex items-center gap-1.5">
                      <BarChart2 className="w-4 h-4 text-emerald-600" />
                      <span>{isEnded ? "票選結果" : "票選活動"}</span>
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                        isEnded
                          ? "bg-slate-200/80 text-slate-600"
                          : "text-slate-400 font-medium"
                      }`}
                    >
                      {timeStr}
                    </span>
                  </div>

                  {/* Poll Options Rectangles */}
                  <div className="space-y-2">
                    {poll.options.map((opt) => {
                      const votes = opt.votes || 0;
                      const isMyChoice = opt.votedUserIds?.includes(currentUserId);
                      const isWinner = isEnded && maxVotes > 0 && votes === maxVotes;
                      const percent = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;

                      if (showResults) {
                        return (
                          <div
                            key={opt.id}
                            className={`relative overflow-hidden rounded-xl border p-3 text-xs transition-all ${
                              isWinner
                                ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/50 font-bold text-emerald-950 dark:text-emerald-100"
                                : isMyChoice
                                ? "border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/40 font-bold text-emerald-900 dark:text-emerald-100"
                                : "border-slate-200 bg-white text-slate-800"
                            }`}
                          >
                            {/* Percentage Progress Bar background */}
                            <div
                              className={`absolute left-0 top-0 bottom-0 transition-all duration-500 pointer-events-none ${
                                isWinner
                                  ? "bg-emerald-200/65 dark:bg-emerald-500/30"
                                  : isMyChoice
                                  ? "bg-emerald-100/70 dark:bg-emerald-500/25"
                                  : "bg-emerald-100/70 dark:bg-slate-600/30"
                              }`}
                              style={{ width: `${percent}%` }}
                            />
                            <div className="relative z-10 flex items-center justify-between gap-2">
                              <span className="flex items-center gap-1.5 min-w-0">
                                {isMyChoice && (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                )}
                                <span className="truncate">{opt.text}</span>
                                {isWinner && (
                                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded-md shrink-0">
                                    最高票
                                  </span>
                                )}
                              </span>
                              <span className="font-bold text-slate-700 dark:text-slate-100 shrink-0 tabular-nums">
                                {percent}% ({votes} 票)
                              </span>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={isEnded}
                          onClick={() => onVotePoll?.(post.id, opt.id)}
                          className="w-full text-left rounded-xl border border-slate-200 bg-white hover:border-emerald-500 hover:bg-emerald-50/30 p-3 text-xs font-semibold text-slate-800 transition-all cursor-pointer flex items-center justify-between active:scale-[0.99]"
                        >
                          <span>{opt.text}</span>
                          <span className="text-[10px] text-emerald-600 font-bold opacity-0 group-hover:opacity-100">
                            投票
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Bottom Voters Count & Final Summary */}
                  {showResults && (
                    <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 font-medium">
                      <span>
                        {isEnded
                          ? winningOptions.length > 0
                            ? `最終勝出：${winningOptions.map((w) => w.text).join("、")}`
                            : "活動已結束 · 無人參與投票"
                          : ""}
                      </span>
                      <span className="ml-auto tabular-nums">
                        {totalVotes} 人已參與投票
                      </span>
                    </div>
                  )}
                </div>
              );
            })()}
        </div>

      {/* Inline AI Summary / Comment Sentiment Result Card */}
      {aiInsightResult && (
        <div className="mx-4 mb-3 p-3.5 rounded-2xl bg-gradient-to-br from-violet-50 via-white to-sky-50 border border-violet-200/80 text-xs space-y-1.5 animate-fadeIn">
          <div className="flex items-center justify-between">
            <span className="font-black text-violet-800 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-violet-500" />
              <span>{aiInsightResult.label}</span>
            </span>
            {!isAiInsightLoading && (
              <button
                type="button"
                onClick={() => setAiInsightResult(null)}
                className="p-0.5 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {isAiInsightLoading ? (
            <p className="text-slate-700 whitespace-pre-wrap leading-relaxed">
              {aiInsightResult.text}
            </p>
          ) : (
            <div className="text-slate-700 leading-relaxed">
              {renderRichAiText(aiInsightResult.text)}
            </div>
          )}
        </div>
      )}

      {/* Action Footer: Like, Comment, Save, Share */}
      <div className="px-4 py-3 border-t border-slate-50 flex items-center justify-between gap-2 text-xs font-semibold text-slate-500">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          {/* Like & Reactions with Picker + Long-Press Selector */}
          <div className="relative inline-flex items-center gap-0.5">
            {/* Reaction Picker Dock (讚, 愛心, 驚訝, 生氣 - pure vector icons) */}
            {showReactionPicker && (
              <div
                ref={reactionPickerRef}
                className="absolute bottom-full left-0 mb-2.5 z-40 bg-white/95 backdrop-blur-md px-2 py-1 rounded-full shadow-lg border border-slate-200/90 flex items-center gap-1 animate-in fade-in zoom-in-90 duration-150 select-none"
                onClick={(e) => e.stopPropagation()}
              >
                {REACTIONS_CONFIG.map((r) => {
                  const isCurrent = myReaction === r.type;
                  return (
                    <button
                      key={r.type}
                      type="button"
                      onClick={(e) => handleSelectReaction(r.type, e)}
                      className={`group relative p-1.5 rounded-full transition-all duration-150 hover:scale-125 active:scale-105 cursor-pointer flex items-center justify-center ${
                        isCurrent
                          ? "bg-slate-100 ring-2 ring-emerald-400 scale-105"
                          : "hover:bg-slate-50"
                      }`}
                      title={r.label}
                      aria-label={r.label}
                    >
                      {/* Tooltip on hover */}
                      <span className="absolute -top-7 left-1/2 -translate-x-1/2 bg-slate-900/90 text-white text-[10px] font-bold px-1.5 py-0.5 rounded shadow opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-50">
                        {r.label}
                      </span>
                      <ReactionIcon
                        type={r.type}
                        size="md"
                        className="transition-transform group-hover:scale-110"
                      />
                    </button>
                  );
                })}
              </div>
            )}

            {/* Primary Like/Reaction Toggle Button */}
            <button
              ref={likeButtonRef}
              type="button"
              onClick={handleLikeButtonClick}
              onMouseDown={handleMouseDown}
              onMouseUp={handleMouseUp}
              onMouseLeave={handleMouseLeave}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
              onTouchCancel={handleTouchCancel}
              onContextMenu={(e) => {
                e.preventDefault();
                isLongPressActiveRef.current = false;
                setShowReactionPicker((prev) => !prev);
              }}
              className={`flex items-center gap-1.5 transition-colors cursor-pointer select-none py-1 px-1.5 rounded-lg active:scale-95 ${
                myReaction
                  ? REACTION_META[myReaction].activeTextClass
                  : "hover:text-blue-500 text-slate-500"
              }`}
              title="點擊讚/收回，長按或點擊右側表情圖示可選擇其他表情"
            >
              {myReaction ? (
                <ReactionIcon type={myReaction} size="sm" />
              ) : (
                <ThumbsUp className="w-4 h-4" />
              )}

              {/* Display stacked vector reaction icons if diverse reaction types exist */}
              {reactionTypesPresent.length > 1 && (
                <span className="flex items-center -space-x-1">
                  {reactionTypesPresent.slice(0, 3).map((type) => (
                    <span
                      key={type}
                      className="rounded-full ring-1 ring-white inline-flex items-center justify-center"
                    >
                      <ReactionIcon type={type} size="xs" variant="badge" />
                    </span>
                  ))}
                </span>
              )}

              <span>{post.likes}</span>
            </button>

            {/* Quick Reaction Picker Toggle Button */}
            <button
              ref={pickerToggleButtonRef}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                isLongPressActiveRef.current = false;
                setShowReactionPicker((prev) => !prev);
              }}
              className={`p-1 rounded-full transition-colors cursor-pointer ${
                showReactionPicker
                  ? "text-emerald-600 bg-emerald-50"
                  : "text-slate-400 hover:text-emerald-600 hover:bg-slate-100"
              }`}
              title="選擇表情"
              aria-label="選擇貼文表情"
            >
              <SmilePlus className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Comment */}
          <button
            onClick={() => setShowComments(!showComments)}
            className="flex items-center gap-1.5 hover:text-emerald-600 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title={`討論 (${commentsCount})`}
            aria-label={`討論 (${commentsCount})`}
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>
              {commentsCount}
              <span className="hidden sm:inline"> 討論</span>
            </span>
          </button>

          {/* Save Record */}
          <button
            onClick={() => onSave(post.id)}
            className={`flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              isSavedByMe ? "text-emerald-600 font-bold" : "hover:text-emerald-600"
            }`}
            title={isSavedByMe ? "已儲存" : "儲存紀錄 / 收藏"}
            aria-label={isSavedByMe ? "已儲存" : "儲存"}
          >
            <Bookmark
              className={`w-4 h-4 shrink-0 ${isSavedByMe ? "fill-emerald-600" : ""}`}
            />
            <span className="hidden sm:inline">{isSavedByMe ? "已儲存" : "儲存"}</span>
          </button>
        </div>

        {/* Share */}
        <button
          onClick={handleShare}
          className="flex items-center gap-1 hover:text-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          title={copied ? "已複製連結" : "分享"}
          aria-label={copied ? "已複製連結" : "分享"}
        >
          <Share2 className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">{copied ? "已複製連結" : "分享"}</span>
        </button>
      </div>

      {/* Full-Screen Threaded Comments View */}
      <CommentsFullScreenModal
        isOpen={showComments}
        onClose={() => setShowComments(false)}
        post={post}
        comments={postComments}
        allUsers={allUsers || []}
        currentUserId={currentUserId}
        currentUserObj={currentUserObj}
        viewerUser={viewerUser}
        currentUserIsAdmin={currentUserIsAdmin}
        isPostAuthor={Boolean(isAuthor)}
        isPostRestricted={Boolean(isPostRestricted)}
        revealedCommentIds={revealedCommentIds}
        onToggleRevealComment={toggleRevealComment}
        isCommentBlocked={isCommentBlocked}
        onViewProfile={onViewProfile}
        onToggleBlock={onToggleBlock}
        onOpenReport={onOpenReport}
        onAddComment={onAddComment}
        onReactComment={onReactComment}
        onDeleteComment={onDeleteComment}
        renderFormattedContent={renderFormattedContent}
        isAiMentionUser={isAiMentionUser}
        isFriendPair={isFriendPair}
        onShowMutedNotice={() => setShowMutedNoticeModal(true)}
      />

      {/* Modal: Edit Post */}
      {isEditing && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl p-5 shadow-2xl space-y-4 animate-scaleUp border border-slate-100">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Edit3 className="w-5 h-5 text-blue-500" />
                編輯貼文內容
              </h3>
              <button
                onClick={() => setIsEditing(false)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-600 block mb-1">貼文內文</label>
                <textarea
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  rows={4}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-all resize-none"
                  placeholder="輸入貼文內容..."
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-600 block mb-1">圖片網址 (選填)</label>
                <input
                  type="text"
                  value={editImageUrl}
                  onChange={(e) => setEditImageUrl(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-all"
                  placeholder="https://..."
                />
              </div>

              {editImageUrl && (
                <div className="relative rounded-2xl overflow-hidden border border-slate-200 max-h-40 group">
                  <img src={editImageUrl} alt="預覽" className="w-full h-40 object-cover" />
                  <button
                    onClick={() => setEditImageUrl("")}
                    className="absolute top-2 right-2 p-1 bg-slate-900/60 hover:bg-slate-900/80 text-white rounded-full cursor-pointer"
                    title="移除圖片"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            <div className="flex gap-2 justify-end pt-2 border-t border-slate-100">
              <button
                onClick={() => setIsEditing(false)}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold rounded-xl cursor-pointer"
              >
                取消
              </button>
              <button
                onClick={handleSaveInlineEdit}
                disabled={!editContent.trim()}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white text-xs font-bold rounded-xl cursor-pointer shadow-xs transition-all"
              >
                儲存修改
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Delete Confirmation */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-3xl p-5 shadow-2xl space-y-4 animate-scaleUp border border-slate-100 text-center">
            <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-500 mx-auto flex items-center justify-center">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-800">確定刪除這則貼文嗎？</h3>
              <p className="text-xs text-slate-500 mt-1">刪除後無法復原，將會從 ualbber 社群雲端資料庫中永久移除。</p>
            </div>
            <div className="flex gap-2 justify-center pt-2">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold rounded-xl cursor-pointer"
              >
                取消
              </button>
              <button
                onClick={handleConfirmDeletePost}
                className="flex-1 py-2.5 bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold rounded-xl cursor-pointer shadow-xs"
              >
                確定刪除
              </button>
            </div>
          </div>
        </div>
      )}

      {(allUsers.find((u) => u.id === currentUserId) || currentUserObj) && (
        <MutedUserModal
          user={(allUsers.find((u) => u.id === currentUserId) || currentUserObj)!}
          isOpen={showMutedNoticeModal}
          onClose={() => setShowMutedNoticeModal(false)}
        />
      )}

      {/* Share Options Modal: Real Share vs Share to Friends */}
      {showShareOptionsModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-xs rounded-3xl p-5 shadow-2xl border border-slate-200 space-y-3 animate-scaleUp">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Share2 className="w-4 h-4 text-emerald-600" />
                <span>分享貼文</span>
              </h3>
              <button
                onClick={() => setShowShareOptionsModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 pt-1">
              <button
                onClick={() => {
                  setShowShareOptionsModal(false);
                  onQuotePost?.(post);
                }}
                className="w-full p-3 bg-slate-50 hover:bg-violet-50 hover:border-violet-200 border border-slate-200/80 rounded-2xl text-left flex items-center gap-3 transition-colors cursor-pointer"
              >
                <div className="p-2 bg-violet-100 text-violet-700 rounded-xl">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">轉發至動態（引用貼文）</div>
                  <div className="text-[10px] text-slate-500">將此篇貼文插入您的新動態中分享</div>
                </div>
              </button>

              <button
                onClick={() => {
                  setShowShareOptionsModal(false);
                  setShareFriendsModalOpen(true);
                }}
                className="w-full p-3 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-200 border border-slate-200/80 rounded-2xl text-left flex items-center gap-3 transition-colors cursor-pointer"
              >
                <div className="p-2 bg-indigo-100 text-indigo-700 rounded-xl">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">分享給好友</div>
                  <div className="text-[10px] text-slate-500">傳送到私訊聊天室給好友</div>
                </div>
              </button>

              <button
                onClick={handleCopyLink}
                className="w-full p-3 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-200 border border-slate-200/80 rounded-2xl text-left flex items-center gap-3 transition-colors cursor-pointer"
              >
                <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
                  <Bookmark className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">複製貼文連結</div>
                  <div className="text-[10px] text-slate-500">僅複製純網址，不含多餘文字</div>
                </div>
              </button>

              <button
                onClick={executeSystemShare}
                className="w-full p-3 bg-slate-50 hover:bg-blue-50 hover:border-blue-200 border border-slate-200/80 rounded-2xl text-left flex items-center gap-3 transition-colors cursor-pointer"
              >
                <div className="p-2 bg-blue-100 text-blue-700 rounded-xl">
                  <Share2 className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">使用系統分享</div>
                  <div className="text-[10px] text-slate-500">透過 LINE、IG 等其他 App 分享</div>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Share to Friends Modal */}
      {shareFriendsModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-3xl p-5 shadow-2xl border border-slate-200 space-y-3 animate-scaleUp">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-indigo-600" />
                <span>選擇好友分享貼文</span>
              </h3>
              <button
                onClick={() => setShareFriendsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="max-h-64 overflow-y-auto space-y-2">
              {(!currentUserObj?.friends || currentUserObj.friends.length === 0) ? (
                <p className="text-xs text-slate-400 text-center py-4">尚無好友可供分享</p>
              ) : (
                (allUsers || []).filter((u) => currentUserObj.friends?.includes(u.id)).map((friend) => (
                  <div
                    key={friend.id}
                    onClick={async () => {
                      setShareFriendsModalOpen(false);
                      const sharedPostData: SharedPostSnippet = {
                        id: post.id,
                        authorId: post.authorId,
                        authorName: post.authorName,
                        authorAvatar: post.authorAvatar,
                        authorHandle: post.authorHandle,
                        content: post.content,
                        imageUrl: post.imageUrl,
                        createdAt: post.createdAt,
                      };

                      const newMsg: ChatMessage = {
                        id: "msg_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5),
                        senderId: currentUserId,
                        receiverId: friend.id,
                        content: "分享了一則貼文",
                        sharedPost: sharedPostData,
                        createdAt: new Date().toISOString(),
                      };

                      try {
                        const key1 = `ualbber_chat_${currentUserId}_${friend.id}`;
                        const saved1 = JSON.parse(localStorage.getItem(key1) || "[]");
                        localStorage.setItem(key1, JSON.stringify([...saved1, newMsg]));

                        if (rtdb && auth.currentUser && auth.currentUser.emailVerified) {
                          await sendChatMessageRtdb(newMsg, currentUserId, friend.id);
                        }
                      } catch (err) {
                        console.warn("Share post to friend error:", err);
                      }

                      showToast(`已成功將貼文分享給 ${friend.name}！`, "success");
                    }}
                    className="p-3 bg-slate-50 hover:bg-indigo-50 border border-slate-200/80 rounded-2xl flex items-center justify-between cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <img
                        src={friend.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80"}
                        alt={friend.name}
                        className="w-10 h-10 rounded-xl object-cover"
                      />
                      <div>
                        <h4 className="text-xs font-bold text-slate-900">{friend.name}</h4>
                        <p className="text-[10px] text-slate-500">@{friend.username}</p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-indigo-600 bg-indigo-100 px-3 py-1.5 rounded-xl">
                      傳送
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </article>
  );
};
