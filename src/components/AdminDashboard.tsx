import React, { useState, useEffect } from "react";
import { showToast, showConfirm } from "../lib/appDialog";
import { getAuthHeaders } from "../lib/apiAuth";
import {
  ShieldCheck,
  ShieldAlert,
  Users,
  VolumeX,
  Volume2,
  Lock,
  Unlock,
  Search,
  CheckCircle2,
  XCircle,
  FileText,
  Clock,
  UserCheck,
  UserX,
  BarChart3,
  AlertTriangle,
  RefreshCw,
  Trash2,
  Sparkles,
  ChevronRight,
  Shield,
  Eye,
  MessageSquarePlus,
  Send,
  Image as ImageIcon,
  Tag,
  Paintbrush,
  Plus,
  Edit3,
  Download,
  FolderDown,
  Code,
  Github,
  Flag,
  Check,
  X,
  Crown,
  Bug,
  Lightbulb,
  MessageCircle,
  PauseCircle,
  Settings,
} from "lucide-react";
import { User, Post, Comment, Notification, FeedbackItem, FeedbackStatus, FeedbackReplyTemplate, ChatTheme, FanPage, TermsConfig, PlanApplication } from "../types";
import { LegalFooter } from "./LegalFooter";
import { TierBadge } from "./TierBadge";
import { PLAN_DEFINITIONS, PlanTier, getEffectivePlanTier } from "../lib/planConfig";
import { AdminTermsPanel } from "./AdminTermsPanel";
import { AdminAnalyticsCard } from "./AdminAnalyticsCard";
import { FeedbackChatModal } from "./FeedbackChatModal";
import { DEFAULT_TERMS_CONFIG } from "../lib/termsDefaults";
import { sendFeedbackChatMessageRtdb } from "../lib/chatRtdb";
import {
  saveNotificationToFirestore,
  saveChatTemplateToFirestore,
  subscribeChatTemplates,
  deleteChatTemplateFromFirestore,
  savePageToFirestore,
  DEFAULT_FEEDBACK_REPLY_TEMPLATES,
  saveFeedbackReplyTemplatesToFirestore,
  subscribeFeedbackReplyTemplates,
} from "../services/firestoreService";
import { getFeedbackTicketNumber, checkIsGuest, checkIsAdmin, downloadImageFile, downloadMediaFile } from "../utils";
import {
  getAllChatTemplates,
  getStoredAdminTemplates,
  saveAdminTemplate,
  deleteAdminTemplate,
} from "../lib/chatThemeTemplates";
import { compressImage } from "../lib/imageCompressor";
import { uploadFileToStorage } from "../lib/storageUpload";

interface AdminDashboardProps {
  currentUser: User;
  allUsers: User[];
  posts: Post[];
  comments?: Comment[];
  feedbacks?: FeedbackItem[];
  pages?: FanPage[];
  membershipEnabled?: boolean;
  onToggleMembership?: (enabled: boolean) => Promise<void>;
  termsConfig?: TermsConfig;
  onSaveTermsConfig?: (
    nextConfig: TermsConfig,
    options: { sendBroadcastNotification: boolean }
  ) => Promise<void>;
  onUpdateUser: (updatedUser: User) => Promise<void>;
  onDeletePost: (postId: string) => Promise<void>;
  onUpdatePostModeration?: (postId: string, status: "approved" | "restricted" | "blocked", reason: string) => Promise<void>;
  onUpdateFeedback?: (updatedFeedback: FeedbackItem) => Promise<void>;
  onUpdatePage?: (page: FanPage) => Promise<void>;
  onDeletePage?: (pageId: string) => Promise<void>;
  planApplications?: PlanApplication[];
  onReviewPlanApplication?: (
    app: PlanApplication,
    status: "approved" | "rejected",
    note?: string
  ) => Promise<void>;
  onSetUserTier?: (targetUser: User, tier: PlanTier) => Promise<void>;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  currentUser,
  allUsers = [],
  posts = [],
  comments = [],
  feedbacks = [],
  pages = [],
  membershipEnabled = false,
  onToggleMembership,
  termsConfig = DEFAULT_TERMS_CONFIG,
  onSaveTermsConfig,
  onUpdateUser,
  onDeletePost,
  onUpdatePostModeration,
  onUpdateFeedback,
  onUpdatePage,
  onDeletePage,
  planApplications = [],
  onReviewPlanApplication,
  onSetUserTier,
}) => {
  const [activeTab, setActiveTab] = useState<"users" | "appeals" | "analytics" | "feedback" | "chatThemes" | "membership" | "terms" | "sourceExport" | "pages">("users");
  const [isTogglingMembership, setIsTogglingMembership] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [userFilter, setUserFilter] = useState<"all" | "banned" | "muted" | "admins" | "appealing">("all");
  const [feedbackStatusFilter, setFeedbackStatusFilter] = useState<"all" | "pending" | "in_progress" | "completed">("all");
  const [feedbackPlusOnlyFilter, setFeedbackPlusOnlyFilter] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [zoomedImage, setZoomedImage] = useState<{ url: string; name: string } | null>(null);

  const handleDownloadFeedbackImage = async (url: string, name: string) => {
    const ok = await downloadImageFile(url, name);
    if (!ok) {
      showToast("無法下載此圖片，請稍後再試。", "error");
    }
  };

  const handleDownloadAllFeedbackImages = async (images: string[], baseName: string) => {
    for (let i = 0; i < images.length; i++) {
      await downloadImageFile(images[i], `${baseName}-${i + 1}`);
      if (i < images.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 180));
      }
    }
    showToast(`已開始下載 ${images.length} 張圖片`, "success");
  };

  const handleDownloadSourceZip = async () => {
    setIsExporting(true);
    try {
      const authHeaders = await getAuthHeaders(false);
      const res = await fetch("/api/admin/export-source", { headers: authHeaders });
      if (!res.ok) throw new Error("下載失敗");
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "ualbber-website-source.zip";
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      showToast("打包下載原始碼失敗，請稍後重試！", "error");
    } finally {
      setIsExporting(false);
    }
  };

  // State for Chat Theme Templates (管理員對話主題模板 - Firestore 資料庫同步)
  const [chatTemplates, setChatTemplates] = useState<ChatTheme[]>(() => getAllChatTemplates());
  const [dbChatTemplateIds, setDbChatTemplateIds] = useState<Set<string>>(new Set());

  React.useEffect(() => {
    const unsubscribe = subscribeChatTemplates((dbTemplates) => {
      setDbChatTemplateIds(new Set(dbTemplates.map((t) => t.id)));
      setChatTemplates(getAllChatTemplates(dbTemplates));
    });
    return () => unsubscribe();
  }, [currentUser?.id]);
  const [editingTplId, setEditingTplId] = useState<string | null>(null);
  const [tplName, setTplName] = useState("");
  const [senderBg, setSenderBg] = useState("#10b981");
  const [senderText, setSenderText] = useState("#ffffff");
  const [receiverBg, setReceiverBg] = useState("#ffffff");
  const [receiverText, setReceiverText] = useState("#0f172a");
  const [bgColor, setBgColor] = useState("#f8fafc");
  const [bgImage, setBgImage] = useState<string | undefined>(undefined);
  const [sendBtnBg, setSendBtnBg] = useState("#10b981");
  const [headerBg, setHeaderBg] = useState("#ffffff");
  const [headerText, setHeaderText] = useState("#0f172a");
  const [inputAreaBg, setInputAreaBg] = useState("#ffffff");
  const [inputFieldBg, setInputFieldBg] = useState("#f1f5f9");
  const [isCompressingTplImage, setIsCompressingTplImage] = useState(false);
  const [isSavingTpl, setIsSavingTpl] = useState(false);
  const [isSyncingLocalTpls, setIsSyncingLocalTpls] = useState(false);
  const [tplSuccessMsg, setTplSuccessMsg] = useState("");
  const [tplErrorMsg, setTplErrorMsg] = useState("");

  // State for Feedback Edit Modal
  const [selectedFeedback, setSelectedFeedback] = useState<FeedbackItem | null>(null);
  const [editingStatus, setEditingStatus] = useState<FeedbackStatus>("pending");
  const [editingReply, setEditingReply] = useState("");
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);
  const [replyMessage, setReplyMessage] = useState("");

  // State for Feedback Chat Channel & Reply Templates
  const [activeAdminChatFeedback, setActiveAdminChatFeedback] = useState<FeedbackItem | null>(null);
  const [replyTemplates, setReplyTemplates] = useState<FeedbackReplyTemplate[]>(DEFAULT_FEEDBACK_REPLY_TEMPLATES);
  const [showReplyTemplatesManager, setShowReplyTemplatesManager] = useState(false);
  const [editingReplyTplId, setEditingReplyTplId] = useState<string | null>(null);
  const [replyTplTitle, setReplyTplTitle] = useState("");
  const [replyTplContent, setReplyTplContent] = useState("");
  const [replyTplStatus, setReplyTplStatus] = useState<FeedbackStatus | "">("");
  const [isSavingReplyTpl, setIsSavingReplyTpl] = useState(false);
  const [replyTplFeedbackMsg, setReplyTplFeedbackMsg] = useState("");

  useEffect(() => {
    const unsub = subscribeFeedbackReplyTemplates((tpls) => {
      setReplyTemplates(tpls);
    });
    return () => unsub();
  }, []);

  const handleResetReplyTplForm = () => {
    setEditingReplyTplId(null);
    setReplyTplTitle("");
    setReplyTplContent("");
    setReplyTplStatus("");
  };

  const handleSaveReplyTemplate = async () => {
    const title = replyTplTitle.trim();
    const content = replyTplContent.trim();
    if (!title || !content) {
      setReplyTplFeedbackMsg("請填寫範本名稱與回覆內容");
      return;
    }
    setIsSavingReplyTpl(true);
    setReplyTplFeedbackMsg("");
    try {
      const nextTpl: FeedbackReplyTemplate = {
        id: editingReplyTplId || `tpl_${Date.now()}`,
        title,
        content,
        ...(replyTplStatus ? { suggestedStatus: replyTplStatus } : {}),
        updatedAt: new Date().toISOString(),
      };
      const nextList = editingReplyTplId
        ? replyTemplates.map((t) => (t.id === editingReplyTplId ? nextTpl : t))
        : [...replyTemplates, nextTpl];
      await saveFeedbackReplyTemplatesToFirestore(nextList);
      setReplyTemplates(nextList);
      handleResetReplyTplForm();
      setReplyTplFeedbackMsg(editingReplyTplId ? "已更新回覆範本" : "已新增回覆範本");
      setTimeout(() => setReplyTplFeedbackMsg(""), 2200);
    } catch (err: any) {
      setReplyTplFeedbackMsg(err?.message || "儲存範本失敗");
    } finally {
      setIsSavingReplyTpl(false);
    }
  };

  const handleDeleteReplyTemplate = async (id: string) => {
    const nextList = replyTemplates.filter((t) => t.id !== id);
    try {
      await saveFeedbackReplyTemplatesToFirestore(nextList);
      setReplyTemplates(nextList);
      if (editingReplyTplId === id) handleResetReplyTplForm();
    } catch (err: any) {
      setReplyTplFeedbackMsg(err?.message || "刪除範本失敗");
    }
  };

  const handleResetDefaultReplyTemplates = async () => {
    try {
      await saveFeedbackReplyTemplatesToFirestore(DEFAULT_FEEDBACK_REPLY_TEMPLATES);
      setReplyTemplates(DEFAULT_FEEDBACK_REPLY_TEMPLATES);
      handleResetReplyTplForm();
      setReplyTplFeedbackMsg("已還原預設回覆範本");
      setTimeout(() => setReplyTplFeedbackMsg(""), 2200);
    } catch (err: any) {
      setReplyTplFeedbackMsg(err?.message || "還原失敗");
    }
  };

  // State for Ban Modal
  const [selectedUserForAction, setSelectedUserForAction] = useState<User | null>(null);
  const [actionType, setActionType] = useState<"ban" | "mute" | "unban_review" | null>(null);
  const [actionReason, setActionReason] = useState("");
  const [banDuration, setBanDuration] = useState<"1d" | "3d" | "7d" | "14d" | "30d" | "permanent">("7d");
  const [isProcessing, setIsProcessing] = useState(false);

  // Filtered Users
  const isUserBannedNow = (u: User) => {
    if (!u.isBanned) return false;
    if (!u.bannedUntil) return true;
    const untilMs = new Date(u.bannedUntil).getTime();
    return isNaN(untilMs) || untilMs > Date.now();
  };

  const isUserMutedNow = (u: User) => {
    if (!u.isMuted) return false;
    if (!u.mutedUntil) return true;
    const untilMs = new Date(u.mutedUntil).getTime();
    return isNaN(untilMs) || untilMs > Date.now();
  };

  const filteredUsers = allUsers.filter((u) => {
    if (checkIsGuest(u)) return false;
    const q = searchQuery.toLowerCase().trim();
    const nameMatch = (u.name || "").toLowerCase().includes(q);
    const handleMatch = (u.username || "").toLowerCase().includes(q);
    const emailMatch = (u.email || "").toLowerCase().includes(q);
    const idMatch = (u.id || "").toLowerCase().includes(q);
    const matchesSearch = !q || nameMatch || handleMatch || emailMatch || idMatch;

    if (!matchesSearch) return false;

    if (userFilter === "banned") return isUserBannedNow(u);
    if (userFilter === "muted") return isUserMutedNow(u);
    if (userFilter === "admins") return checkIsAdmin(u);
    if (userFilter === "appealing") return u.unbanAppeal && u.unbanAppeal.status === "pending";

    return true;
  });

  // Pending Appeals List
  const pendingAppeals = allUsers.filter(
    (u) => !checkIsGuest(u) && u.unbanAppeal && u.unbanAppeal.status === "pending"
  );

  // Reported / Appealed Posts
  const flaggedPosts = posts.filter(
    (p) =>
      p.moderation.status !== "approved" ||
      p.moderation.hasAppealed ||
      p.moderation.stage.includes("third")
  );

  // Analytics Metrics
  const totalUsers = allUsers.length;
  const totalBanned = allUsers.filter((u) => isUserBannedNow(u)).length;
  const totalMuted = allUsers.filter((u) => isUserMutedNow(u)).length;
  const totalAdmins = allUsers.filter((u) => checkIsAdmin(u)).length;
  const totalPosts = posts.length;

  // Helper to send Email Notification for Ban / Mute / Unban / Unmute
  const sendAccountStatusEmailNotification = async (
    email: string | undefined,
    userName: string | undefined,
    actionType: "ban" | "mute" | "unban" | "unmute",
    reason: string
  ) => {
    if (!email) return;
    try {
      const authHeaders = await getAuthHeaders(true);
      await fetch("/api/admin/notify-account-status", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          email,
          userName: userName || "尊貴會員",
          actionType,
          reason,
          siteUrl: window.location.origin,
        }),
      });
    } catch (err) {
      console.warn("發送處分通知郵件失敗:", err);
    }
  };

  // Actions
  const handleToggleAdmin = async (targetUser: User) => {
    const updated: User = {
      ...targetUser,
      isAdmin: !targetUser.isAdmin,
    };
    await onUpdateUser(updated);
  };

  const handleConfirmBan = async () => {
    if (!selectedUserForAction) return;
    setIsProcessing(true);
    try {
      let bannedUntilStr: string | undefined = undefined;
      if (banDuration !== "permanent") {
        const days = parseInt(banDuration, 10) || 7;
        bannedUntilStr = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
      }

      const finalReason = actionReason || "違反平台社群服務規範";

      const updated: User = {
        ...selectedUserForAction,
        isBanned: true,
        banReason: finalReason,
        bannedUntil: bannedUntilStr,
        // If they had a pending appeal, reject/clear it on new ban
        unbanAppeal: selectedUserForAction.unbanAppeal
          ? { ...selectedUserForAction.unbanAppeal, status: "rejected" }
          : undefined,
      };
      await onUpdateUser(updated);

      // Trigger Email Notification to user
      await sendAccountStatusEmailNotification(
        selectedUserForAction.email,
        selectedUserForAction.name || selectedUserForAction.username,
        "ban",
        finalReason
      );

      setSelectedUserForAction(null);
      setActionType(null);
      setActionReason("");
      setBanDuration("7d");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUnban = async (targetUser: User) => {
    setIsProcessing(true);
    try {
      const updated: User = {
        ...targetUser,
        isBanned: false,
        banReason: undefined,
        bannedUntil: undefined,
        unbanAppeal: targetUser.unbanAppeal
          ? { ...targetUser.unbanAppeal, status: "approved", reviewNote: "管理員已核准復權" }
          : undefined,
      };
      await onUpdateUser(updated);

      // Trigger Email Notification to user
      await sendAccountStatusEmailNotification(
        targetUser.email,
        targetUser.name || targetUser.username,
        "unban",
        "管理團隊審核核准復權，您的帳戶已完全恢復正常服務。"
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleConfirmMute = async () => {
    if (!selectedUserForAction) return;
    setIsProcessing(true);
    try {
      let mutedUntilStr: string | undefined = undefined;
      if (banDuration !== "permanent") {
        const days = parseInt(banDuration, 10) || 7;
        mutedUntilStr = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
      }

      const finalReason = actionReason || "多次發言不當或違反社群守則";
      const updated: User = {
        ...selectedUserForAction,
        isMuted: true,
        muteReason: finalReason,
        mutedUntil: mutedUntilStr,
      };
      await onUpdateUser(updated);

      // Trigger Email Notification to user
      await sendAccountStatusEmailNotification(
        selectedUserForAction.email,
        selectedUserForAction.name || selectedUserForAction.username,
        "mute",
        finalReason
      );

      setSelectedUserForAction(null);
      setActionType(null);
      setActionReason("");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUnmute = async (targetUser: User) => {
    setIsProcessing(true);
    try {
      const updated: User = {
        ...targetUser,
        isMuted: false,
        muteReason: undefined,
        mutedUntil: undefined,
      };
      await onUpdateUser(updated);

      // Trigger Email Notification to user
      await sendAccountStatusEmailNotification(
        targetUser.email,
        targetUser.name || targetUser.username,
        "unmute",
        "禁言觀察期已過，已為您恢復公開發言與留言權限。"
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleResolveAppeal = async (targetUser: User, approve: boolean, note?: string) => {
    setIsProcessing(true);
    try {
      const finalNote = note || (approve ? "申訴成功，已為您解除封鎖" : "申訴未通過，維持停權處分");
      const updated: User = {
        ...targetUser,
        isBanned: !approve,
        banReason: approve ? undefined : targetUser.banReason,
        bannedUntil: approve ? undefined : targetUser.bannedUntil,
        unbanAppeal: targetUser.unbanAppeal
          ? {
              ...targetUser.unbanAppeal,
              status: approve ? "approved" : "rejected",
              reviewNote: finalNote,
            }
          : undefined,
      };
      await onUpdateUser(updated);

      // Trigger Email Notification to user
      await sendAccountStatusEmailNotification(
        targetUser.email,
        targetUser.name || targetUser.username,
        approve ? "unban" : "ban",
        finalNote
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSaveFeedbackReply = async () => {
    if (!selectedFeedback) return;
    setIsSubmittingReply(true);
    setReplyMessage("");

    try {
      const updatedItem: FeedbackItem = {
        ...selectedFeedback,
        status: editingStatus,
        adminReply: editingReply.trim(),
        repliedAt: new Date().toISOString(),
      };

      if (onUpdateFeedback) {
        await onUpdateFeedback(updatedItem);
      }

      // Mirror admin's official reply into the live feedback chat channel
      if (editingReply.trim()) {
        await sendFeedbackChatMessageRtdb(selectedFeedback.id, selectedFeedback.userId, {
          id: `fbadmin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          senderId: currentUser.id,
          receiverId: selectedFeedback.userId,
          content: editingReply.trim(),
          createdAt: new Date().toISOString(),
        }).catch(() => {});
      }

      // Send In-App Notification (網站內信箱 / 通知)
      if (selectedFeedback.userId) {
        const ticketNum = getFeedbackTicketNumber(selectedFeedback, feedbacks);
        const statusMap: Record<string, string> = {
          pending: "待處理",
          in_progress: "處理中",
          completed: "已完成",
        };
        const statusLabel = statusMap[editingStatus] || editingStatus;
        const notifTitle = ticketNum
          ? `管理員回覆了系統錯誤反饋 [專案編號 ${ticketNum}]`
          : `管理員回覆了您的反饋 [${statusLabel}]`;
        const notifMessage = ticketNum
          ? editingReply.trim()
            ? `針對專案編號【${ticketNum}】「${selectedFeedback.title || "系統錯誤"}」：${editingReply.trim()}`
            : `您的專案編號【${ticketNum}】反饋狀態已更新為：${statusLabel}`
          : editingReply.trim()
            ? `針對「${selectedFeedback.title || "意見反饋"}」：${editingReply.trim()}`
            : `您的反饋「${selectedFeedback.title || "意見反饋"}」狀態已更新為：${statusLabel}`;

        const notif: Notification = {
          id: `notif_fb_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          userId: selectedFeedback.userId,
          type: "system",
          title: notifTitle,
          message: notifMessage,
          feedbackId: selectedFeedback.id,
          createdAt: new Date().toISOString(),
          read: false,
        };
        await saveNotificationToFirestore(notif);
      }

      // Send Email notification to user if email exists
      if (selectedFeedback.userEmail) {
        try {
          const authHeaders = await getAuthHeaders(true);
          await fetch("/api/admin/notify-feedback-reply", {
            method: "POST",
            headers: authHeaders,
            body: JSON.stringify({
              email: selectedFeedback.userEmail,
              userName: selectedFeedback.userName,
              feedbackTitle: selectedFeedback.title,
              feedbackType: selectedFeedback.type,
              status: editingStatus,
              adminReply: editingReply.trim(),
            }),
          });
        } catch (emailErr) {
          console.warn("Send feedback email error:", emailErr);
        }
      }

      setReplyMessage("已成功更新反饋狀態與回覆，並發送站內信箱與 Email 通知！");
      setTimeout(() => {
        setSelectedFeedback(null);
        setReplyMessage("");
      }, 1200);
    } catch (err) {
      console.error("Save feedback reply error:", err);
      setReplyMessage("更新失敗，請重試");
    } finally {
      setIsSubmittingReply(false);
    }
  };

  const dataUrlToFile = async (dataUrl: string, fileName: string): Promise<File> => {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    return new File([blob], fileName, { type: blob.type || "image/jpeg" });
  };

  // 管理員對話風格模板處理
  const handleTplImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setIsCompressingTplImage(true);
      setTplErrorMsg("");
      const compressedDataUrl = await compressImage(file, 1200, 0.78);
      try {
        const imgFile = await dataUrlToFile(
          compressedDataUrl,
          `chat_tpl_${Date.now()}.jpg`
        );
        const cloudUrl = await uploadFileToStorage(imgFile, "chat/attachments");
        setBgImage(cloudUrl);
      } catch (uploadErr) {
        console.warn("Template bg upload to Storage failed, using compact fallback:", uploadErr);
        const compactDataUrl = await compressImage(file, 720, 0.6);
        setBgImage(compactDataUrl);
      }
    } catch (err) {
      console.error("Template image compression failed", err);
      showToast("圖片處理失敗，請重試", "error");
    } finally {
      setIsCompressingTplImage(false);
      e.target.value = "";
    }
  };

  const handleStartEditTpl = (tpl: ChatTheme) => {
    setEditingTplId(tpl.id);
    setTplName(tpl.name);
    setSenderBg(tpl.senderBubbleBg || "#10b981");
    setSenderText(tpl.senderTextColor || "#ffffff");
    setReceiverBg(tpl.receiverBubbleBg || "#ffffff");
    setReceiverText(tpl.receiverTextColor || "#0f172a");
    setBgColor(tpl.backgroundColor || "#f8fafc");
    setBgImage(tpl.backgroundImage);
    setSendBtnBg(tpl.sendButtonBg || "#10b981");
    setHeaderBg(tpl.headerBg || "#ffffff");
    setHeaderText(tpl.headerTextColor || "#0f172a");
    setInputAreaBg(tpl.inputAreaBg || "#ffffff");
    setInputFieldBg(tpl.inputFieldBg || "#f1f5f9");
    setTplErrorMsg("");

    const formElement = document.getElementById("admin-chat-template-form");
    if (formElement) {
      formElement.scrollIntoView({ behavior: "smooth" });
    }
  };

  const handleCancelEditTpl = () => {
    setEditingTplId(null);
    setTplName("");
    setSenderBg("#10b981");
    setSenderText("#ffffff");
    setReceiverBg("#ffffff");
    setReceiverText("#0f172a");
    setBgColor("#f8fafc");
    setBgImage(undefined);
    setSendBtnBg("#10b981");
    setHeaderBg("#ffffff");
    setHeaderText("#0f172a");
    setInputAreaBg("#ffffff");
    setInputFieldBg("#f1f5f9");
    setTplErrorMsg("");
  };

  const prepareTemplateForCloud = async (tpl: ChatTheme): Promise<ChatTheme> => {
    let resolvedBgImage = tpl.backgroundImage;
    if (resolvedBgImage && resolvedBgImage.startsWith("data:image/")) {
      try {
        const imgFile = await dataUrlToFile(
          resolvedBgImage,
          `chat_tpl_${tpl.id}_${Date.now()}.jpg`
        );
        resolvedBgImage = await uploadFileToStorage(imgFile, "chat/attachments");
      } catch (uploadErr) {
        if (resolvedBgImage.length > 750_000) {
          throw new Error("模板背景圖檔案過大，且上傳至雲端空間失敗，請改用較小圖片或稍後再試。");
        }
        console.warn("Keeping compact Data URL for template bg:", uploadErr);
      }
    }
    return { ...tpl, backgroundImage: resolvedBgImage };
  };

  const handleCreateAdminTemplate = async () => {
    if (!tplName.trim()) {
      showToast("請輸入模板名稱！", "warning");
      return;
    }
    if (isSavingTpl || isCompressingTplImage) return;

    setIsSavingTpl(true);
    setTplErrorMsg("");
    setTplSuccessMsg("");
    try {
      const rawTheme: ChatTheme = {
        id: editingTplId || ("admin-tpl-" + Date.now()),
        name: tplName.trim(),
        senderBubbleBg: senderBg,
        senderTextColor: senderText,
        receiverBubbleBg: receiverBg,
        receiverTextColor: receiverText,
        backgroundColor: bgColor,
        backgroundImage: bgImage,
        sendButtonBg: sendBtnBg,
        sendButtonIconColor: "#ffffff",
        headerBg: headerBg,
        headerTextColor: headerText,
        inputAreaBg: inputAreaBg,
        inputFieldBg: inputFieldBg,
        inputPlaceholderColor: "#94a3b8",
        isCustom: false,
      };

      const themeToSave = await prepareTemplateForCloud(rawTheme);
      await saveChatTemplateToFirestore(themeToSave);
      saveAdminTemplate(themeToSave);
      setDbChatTemplateIds((prev) => new Set(prev).add(themeToSave.id));
      setTplSuccessMsg(
        editingTplId
          ? "模板修改已同步儲存至雲端資料庫！"
          : "對話模板已成功發佈至雲端資料庫！全站使用者皆可在模板市場套用。"
      );
      handleCancelEditTpl();
      setTimeout(() => setTplSuccessMsg(""), 3500);
    } catch (err: any) {
      const msg = err?.message || "儲存模板至雲端失敗，請確認登入狀態與網路連線後重試。";
      setTplErrorMsg(msg);
      showToast(msg, "error");
    } finally {
      setIsSavingTpl(false);
    }
  };

  const handleSyncLocalTemplatesToCloud = async () => {
    const localOnly = getStoredAdminTemplates().filter(
      (t) => !dbChatTemplateIds.has(t.id)
    );
    if (localOnly.length === 0 || isSyncingLocalTpls) return;
    setIsSyncingLocalTpls(true);
    setTplErrorMsg("");
    let synced = 0;
    try {
      for (const tpl of localOnly) {
        const ready = await prepareTemplateForCloud(tpl);
        await saveChatTemplateToFirestore(ready);
        saveAdminTemplate(ready);
        synced += 1;
      }
      showToast(`已將 ${synced} 個本機模板同步至雲端！`, "success");
    } catch (err: any) {
      const msg = err?.message || "部分本機模板同步失敗，請稍後再試。";
      setTplErrorMsg(msg);
      showToast(msg, "error");
    } finally {
      setIsSyncingLocalTpls(false);
    }
  };

  const handleDeleteAdminTpl = async (id: string) => {
    const confirmed = await showConfirm({
      title: "刪除對話模板",
      message: "確定要刪除此管理員模板嗎？刪除後前台市場將不再顯示。",
      confirmText: "刪除模板",
      cancelText: "取消",
      tone: "danger",
    });
    if (confirmed) {
      try {
        if (dbChatTemplateIds.has(id)) {
          await deleteChatTemplateFromFirestore(id);
        }
        deleteAdminTemplate(id);
        showToast("已刪除對話模板", "success");
      } catch (err: any) {
        showToast(err?.message || "刪除雲端模板失敗，請稍後再試。", "error");
      }
    }
  };

  const isFeedbackPlusPriority = (fb: FeedbackItem): boolean => {
    if (fb.priority === "high" || fb.isPlus === true) return true;
    const submitter = allUsers.find((u) => u.id === fb.userId);
    return Boolean(submitter?.isPlus);
  };

  const filteredFeedbacks = feedbacks
    .filter((fb) => {
      const q = searchQuery.toLowerCase().trim();
      const ticketNum = getFeedbackTicketNumber(fb, feedbacks) || "";
      const ticketMatch = ticketNum.toLowerCase().includes(q);
      const titleMatch = (fb.title || "").toLowerCase().includes(q);
      const contentMatch = (fb.content || "").toLowerCase().includes(q);
      const nameMatch = (fb.userName || "").toLowerCase().includes(q);
      const emailMatch = (fb.userEmail || "").toLowerCase().includes(q);
      const matchesSearch = !q || ticketMatch || titleMatch || contentMatch || nameMatch || emailMatch;

      const matchesStatus = feedbackStatusFilter === "all" || fb.status === feedbackStatusFilter;
      const matchesPlus = !feedbackPlusOnlyFilter || isFeedbackPlusPriority(fb);
      return matchesSearch && matchesStatus && matchesPlus;
    })
    .sort((a, b) => {
      // 狀態優先權： pending (0) -> in_progress (1) -> completed (2) 自動排到最下方
      const getPriority = (st: string) => {
        if (st === "pending") return 0;
        if (st === "in_progress") return 1;
        return 2; // completed
      };
      const prioA = getPriority(a.status);
      const prioB = getPriority(b.status);
      if (prioA !== prioB) {
        return prioA - prioB;
      }
      // 同一狀態內，Plus 會員反饋優先排在前面
      const plusA = isFeedbackPlusPriority(a) ? 0 : 1;
      const plusB = isFeedbackPlusPriority(b) ? 0 : 1;
      if (plusA !== plusB) {
        return plusA - plusB;
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  const pendingFeedbacksCount = feedbacks.filter((f) => f.status === "pending").length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-24">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white px-4 py-6 shadow-md border-b border-indigo-950">
        <div className="max-w-xl md:max-w-3xl lg:max-w-5xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-600/30 border border-indigo-400/30 text-indigo-400 flex items-center justify-center shadow-inner">
              <ShieldCheck className="w-7 h-7 text-indigo-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black tracking-tight">開發者後台</h1>
                <span className="bg-amber-400/20 text-amber-300 border border-amber-400/40 text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                  ADMIN ONLY
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                系統使用者權限控管、封鎖/禁言處罰與解封申訴審核中心
              </p>
            </div>
          </div>

          {/* User badge & Quick Export Button */}
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <button
              onClick={handleDownloadSourceZip}
              disabled={isExporting}
              className="flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black px-3 py-1.5 rounded-xl shadow-md text-xs transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap"
              title="一鍵打包下載整個網站所有程式碼與設定檔 ZIP"
            >
              <FolderDown className="w-4 h-4 text-slate-950 shrink-0" />
              <span>{isExporting ? "打包中..." : "取得網站原始碼 ZIP"}</span>
            </button>
            <div className="flex items-center gap-2 bg-white/10 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/10 text-xs text-slate-200 max-w-full">
              <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="truncate">管理員：<strong>{currentUser.name}</strong></span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Container */}
      <div className="max-w-xl md:max-w-3xl lg:max-w-5xl mx-auto px-4 mt-6 space-y-6">

        {/* Dashboard Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-slate-200 pb-3 overflow-x-auto no-scrollbar">
          <button
            onClick={() => setActiveTab("users")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer whitespace-nowrap ${
              activeTab === "users"
                ? "bg-emerald-600 text-white shadow-sm"
                : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80"
            }`}
          >
            <Users className="w-4 h-4" />
            <span>使用者與處罰管理 ({allUsers.length})</span>
          </button>

          <button
            onClick={() => setActiveTab("appeals")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer whitespace-nowrap relative ${
              activeTab === "appeals"
                ? "bg-emerald-600 text-white shadow-sm"
                : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80"
            }`}
          >
            <ShieldAlert className="w-4 h-4" />
            <span>申訴與違規審核</span>
            {pendingAppeals.length > 0 && (
              <span className="bg-rose-500 text-white text-[10px] font-extrabold px-1.5 py-0.2 rounded-full animate-pulse">
                {pendingAppeals.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab("analytics")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer whitespace-nowrap ${
              activeTab === "analytics"
                ? "bg-emerald-600 text-white shadow-sm"
                : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80"
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>系統數據概覽</span>
          </button>

          <button
            onClick={() => setActiveTab("feedback")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer whitespace-nowrap relative ${
              activeTab === "feedback"
                ? "bg-emerald-600 text-white shadow-sm"
                : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80"
            }`}
          >
            <MessageSquarePlus className="w-4 h-4" />
            <span>意見與錯誤反饋</span>
            {pendingFeedbacksCount > 0 && (
              <span className="bg-amber-500 text-white text-[10px] font-extrabold px-1.5 py-0.2 rounded-full animate-pulse">
                {pendingFeedbacksCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab("chatThemes")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer whitespace-nowrap ${
              activeTab === "chatThemes"
                ? "bg-emerald-600 text-white shadow-sm"
                : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80"
            }`}
          >
            <Paintbrush className="w-4 h-4" />
            <span>對話風格模板</span>
          </button>

          <button
            onClick={() => setActiveTab("pages")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer whitespace-nowrap relative ${
              activeTab === "pages"
                ? "bg-emerald-600 text-white shadow-sm"
                : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80"
            }`}
          >
            <Flag className="w-4 h-4" />
            <span>粉專申請審核</span>
            {pages.filter((p) => p.status === "pending").length > 0 && (
              <span className="bg-amber-500 text-white text-[10px] font-extrabold px-1.5 py-0.2 rounded-full animate-pulse">
                {pages.filter((p) => p.status === "pending").length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab("membership")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer whitespace-nowrap ${
              activeTab === "membership"
                ? "bg-emerald-600 text-white shadow-sm"
                : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700"
            }`}
          >
            <Crown className="w-4 h-4" />
            <span>管理會員制度</span>
            <span
              className={`text-[10px] font-black px-1.5 py-0.2 rounded-full ${
                membershipEnabled
                  ? "bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300"
                  : "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
              }`}
            >
              {membershipEnabled ? "開啟" : "關閉"}
            </span>
          </button>

          <button
            onClick={() => setActiveTab("terms")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer whitespace-nowrap ${
              activeTab === "terms"
                ? "bg-emerald-600 text-white shadow-sm"
                : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80"
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>條款管理</span>
          </button>

          <button
            onClick={() => setActiveTab("sourceExport")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer whitespace-nowrap ${
              activeTab === "sourceExport"
                ? "bg-emerald-600 text-white shadow-sm"
                : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80"
            }`}
          >
            <Code className="w-4 h-4" />
            <span>網站原始碼 & GitHub</span>
          </button>
        </div>

        {/* TAB 1: USERS MANAGEMENT */}
        {activeTab === "users" && (
          <div className="space-y-4">
            {/* Search & Filter Bar */}
            <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xs space-y-3">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                {/* Search Input */}
                <div className="relative flex-1 min-w-0 w-full">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="搜尋名稱、Handle (@username) 或 Email..."
                    className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 bg-slate-50/50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                  />
                </div>

                {/* Quick Filters */}
                <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
                  {(
                    [
                      { id: "all", label: "全部" },
                      { id: "banned", label: "已封鎖" },
                      { id: "muted", label: "已禁言" },
                      { id: "admins", label: "管理員" },
                      { id: "appealing", label: "待申訴" },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setUserFilter(f.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                        userFilter === f.id
                          ? "bg-slate-900 dark:bg-emerald-600 text-white"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Users List Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredUsers.length === 0 ? (
                <div className="col-span-full bg-white p-8 rounded-2xl border border-slate-200 text-center text-slate-400 text-xs">
                  未找到符合條件的使用者。
                </div>
              ) : (
                filteredUsers.map((u) => {
                  const isCurrent = u.id === currentUser.id;
                  const hasPendingAppeal = u.unbanAppeal && u.unbanAppeal.status === "pending";

                  const isCardBanned = isUserBannedNow(u);
                  const isCardMuted = isUserMutedNow(u);
                  return (
                    <div
                      key={u.id}
                      className={`bg-white dark:bg-slate-900 rounded-2xl p-3.5 sm:p-4 border transition-all space-y-3 relative shadow-2xs overflow-hidden min-w-0 ${
                        isCardBanned
                          ? "border-rose-300 dark:border-rose-800/80 bg-rose-50/30 dark:bg-rose-950/20"
                          : isCardMuted
                          ? "border-amber-300 dark:border-amber-800/80 bg-amber-50/20 dark:bg-amber-950/20"
                          : "border-slate-200/90 dark:border-slate-800 hover:border-emerald-200 dark:hover:border-emerald-800"
                      }`}
                    >
                      {/* Top Header */}
                      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5 min-w-0">
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <img
                            src={u.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100"}
                            alt={u.name}
                            className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-sm text-slate-900 dark:text-slate-100 break-words max-w-full">
                                {u.name}
                              </span>
                              {checkIsAdmin(u) && (
                                <span className="bg-amber-500 text-white text-[10px] font-extrabold px-1.5 py-0.5 rounded-md flex items-center gap-0.5 shrink-0 whitespace-nowrap leading-none">
                                  管理員
                                </span>
                              )}
                              <TierBadge user={u} compact />
                              {isCardBanned && (
                                <span className="bg-rose-600 text-white text-[10px] font-extrabold px-1.5 py-0.5 rounded-md shrink-0 whitespace-nowrap leading-none">
                                  已封鎖
                                </span>
                              )}
                              {isCardMuted && (
                                <span className="bg-amber-600 text-white text-[10px] font-extrabold px-1.5 py-0.5 rounded-md shrink-0 whitespace-nowrap leading-none">
                                  已禁言
                                </span>
                              )}
                              {hasPendingAppeal && (
                                <span className="bg-purple-600 text-white text-[10px] font-extrabold px-1.5 py-0.5 rounded-md animate-bounce shrink-0 whitespace-nowrap leading-none">
                                  有申訴
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-400 font-mono truncate mt-0.5">
                              @{u.username || "no_handle"} • ID: {u.id.slice(0, 8)}
                            </p>
                          </div>
                        </div>

                        {/* Admin & 4-Tier Plan Selector */}
                        <div className="flex items-center gap-1.5 w-full sm:w-auto sm:shrink-0">
                          <select
                            value={getEffectivePlanTier(u)}
                            onChange={async (e) => {
                              const nextTier = e.target.value as PlanTier;
                              if (onSetUserTier) {
                                await onSetUserTier(u, nextTier);
                              } else {
                                const isPaid = nextTier !== "free";
                                await onUpdateUser({
                                  ...u,
                                  planTier: nextTier,
                                  isPlus: isPaid,
                                  plusPlan: isPaid ? u.plusPlan || "monthly" : "free",
                                  plusSubscribedAt: isPaid ? u.plusSubscribedAt || new Date().toISOString() : u.plusSubscribedAt,
                                  isVerifiedOfficial: nextTier === "max",
                                  verifiedAt: nextTier === "max" ? u.verifiedAt || new Date().toISOString() : u.verifiedAt,
                                });
                              }
                            }}
                            aria-label="設定會員方案等級"
                            className="flex-1 sm:flex-none min-w-0 text-[11px] font-bold px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-emerald-200 dark:focus:ring-emerald-800"
                          >
                            <option value="free">免費版</option>
                            <option value="plus">plus</option>
                            <option value="pro">pro</option>
                            <option value="max">max 官方</option>
                          </select>
                          <button
                            onClick={() => handleToggleAdmin(u)}
                            disabled={isCurrent}
                            title={checkIsAdmin(u) ? "取消管理員權限" : "設為管理員"}
                            className={`text-[11px] font-bold px-2.5 py-1.5 rounded-lg border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                              checkIsAdmin(u)
                                ? "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/50"
                                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700"
                            } ${isCurrent ? "opacity-50 cursor-not-allowed" : ""}`}
                          >
                            <span className="inline-flex items-center gap-1">
                              {checkIsAdmin(u) ? (
                                <>
                                  <Crown className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                                  <span>管理員</span>
                                </>
                              ) : (
                                "設為管理員"
                              )}
                            </span>
                          </button>
                        </div>
                      </div>

                      {/* Reasons Sub-banner */}
                      {isCardBanned && (
                        <div className="bg-rose-100/70 border border-rose-200 rounded-xl p-2 text-xs text-rose-800 space-y-0.5">
                          <span className="font-bold block">停權事由：{u.banReason || "違反社群守則"}</span>
                          <span className="text-[11px] text-rose-700 block">
                            停權期限：
                            {u.bannedUntil
                              ? `至 ${new Date(u.bannedUntil).toLocaleString("zh-TW")}`
                              : "永久停權"}
                          </span>
                        </div>
                      )}

                      {isCardMuted && (
                        <div className="bg-amber-100/70 border border-amber-200 rounded-xl p-2 text-xs text-amber-800 space-y-0.5">
                          <span className="font-bold block">禁言原因：{u.muteReason || "禁言語音或留言"}</span>
                          <span className="text-[11px] text-amber-700 block">
                            禁言期限：
                            {u.mutedUntil
                              ? `至 ${new Date(u.mutedUntil).toLocaleString("zh-TW")}`
                              : "永久禁言"}
                          </span>
                        </div>
                      )}

                      {/* Pending Appeal Banner inside User Card */}
                      {hasPendingAppeal && (
                        <div className="bg-purple-50 border border-purple-200 rounded-xl p-2.5 text-xs text-purple-900 space-y-1">
                          <div className="flex items-center justify-between font-bold">
                            <span>來自使用者的復權申訴：</span>
                            <span className="text-[10px] text-purple-600">
                              {new Date(u.unbanAppeal!.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                          <p className="bg-white/90 p-2 rounded-lg border border-purple-100 text-slate-700 font-medium">
                            「{u.unbanAppeal!.reason}」
                          </p>
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              onClick={() => handleResolveAppeal(u, true)}
                              disabled={isProcessing}
                              className="flex-1 py-1 px-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] rounded-lg cursor-pointer"
                            >
                              核准復權
                            </button>
                            <button
                              onClick={() => handleResolveAppeal(u, false)}
                              disabled={isProcessing}
                              className="flex-1 py-1 px-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] rounded-lg cursor-pointer"
                            >
                              駁回申訴
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Control Actions Row */}
                      <div className="grid grid-cols-2 pt-2 border-t border-slate-100 dark:border-slate-800 gap-2">
                        {/* Ban / Unban Button */}
                        {isCardBanned ? (
                          <button
                            onClick={() => handleUnban(u)}
                            disabled={isProcessing || isCurrent}
                            className="py-1.5 px-2.5 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-50"
                          >
                            <Unlock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            <span>解除停權</span>
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              setSelectedUserForAction(u);
                              setActionType("ban");
                              setActionReason("");
                            }}
                            disabled={isCurrent}
                            className="py-1.5 px-2.5 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 border border-rose-200 dark:border-rose-800 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-50"
                          >
                            <Lock className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                            <span>執行停權</span>
                          </button>
                        )}

                        {/* Mute / Unmute Button */}
                        {isCardMuted ? (
                          <button
                            onClick={() => handleUnmute(u)}
                            disabled={isProcessing || isCurrent}
                            className="py-1.5 px-2.5 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 border border-amber-200 dark:border-amber-800 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-50"
                          >
                            <Volume2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                            <span>解除禁言</span>
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              setSelectedUserForAction(u);
                              setActionType("mute");
                              setActionReason("");
                            }}
                            disabled={isCurrent}
                            className="py-1.5 px-2.5 bg-amber-50/60 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 border border-amber-200/80 dark:border-amber-800 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-50"
                          >
                            <VolumeX className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                            <span>執行禁言</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 2: APPEALS & MODERATION */}
        {activeTab === "appeals" && (
          <div className="space-y-6">
            {/* Unban Appeals Section */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-purple-600" />
                  <h3 className="font-black text-slate-900 text-base">帳號解封申訴案件 (Unban Appeals)</h3>
                </div>
                <span className="bg-purple-100 text-purple-800 text-xs font-extrabold px-2.5 py-0.5 rounded-full">
                  待審核: {pendingAppeals.length} 件
                </span>
              </div>

              {pendingAppeals.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">目前沒有待處理的帳號解封申訴。</p>
              ) : (
                <div className="space-y-3">
                  {pendingAppeals.map((u) => (
                    <div
                      key={u.id}
                      className="bg-purple-50/50 border border-purple-200/80 rounded-2xl p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <img
                            src={u?.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100"}
                            alt={u?.name || "User"}
                            className="w-8 h-8 rounded-full border border-purple-200 object-cover"
                          />
                          <div>
                            <span className="font-bold text-sm text-slate-900">{u.name}</span>
                            <span className="text-xs text-slate-400 ml-1 font-mono">
                              @{u.username}
                            </span>
                          </div>
                        </div>
                        <span className="text-[11px] text-slate-500 font-mono">
                          {new Date(u.unbanAppeal!.createdAt).toLocaleString("zh-TW")}
                        </span>
                      </div>

                      <div className="bg-white p-3 rounded-xl border border-purple-100 text-xs text-slate-700 space-y-1">
                        <span className="font-bold text-slate-900 block">原封鎖原因：{u.banReason || "無備註"}</span>
                        <p className="text-purple-950 font-medium">
                          申訴內容：「{u.unbanAppeal!.reason}」
                        </p>
                      </div>

                      <div className="flex items-center gap-3 pt-1">
                        <button
                          onClick={() => handleResolveAppeal(u, true)}
                          disabled={isProcessing}
                          className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition-all cursor-pointer shadow-2xs flex items-center justify-center gap-1.5"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>核准解封並恢復帳號</span>
                        </button>
                        <button
                          onClick={() => handleResolveAppeal(u, false)}
                          disabled={isProcessing}
                          className="flex-1 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl transition-all cursor-pointer shadow-2xs flex items-center justify-center gap-1.5"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>駁回申訴維持封鎖</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Flagged Posts Section */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-amber-600" />
                  <h3 className="font-black text-slate-900 text-base">貼文審核與違規處置</h3>
                </div>
                <span className="bg-amber-100 text-amber-800 text-xs font-extrabold px-2.5 py-0.5 rounded-full">
                  涉及審核: {flaggedPosts.length} 篇
                </span>
              </div>

              {flaggedPosts.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">目前沒有需要人工稽核的違規或申訴貼文。</p>
              ) : (
                <div className="space-y-3">
                  {flaggedPosts.map((post) => (
                    <div
                      key={post.id}
                      className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs text-slate-700 dark:text-slate-200">
                          {(() => {
                            const liveUser = !post.isPagePost
                              ? allUsers.find(
                                  (u) =>
                                    u.id === post.authorId ||
                                    (u.id || "").replace(/^google_/, "") ===
                                      (post.authorId || "").replace(/^google_/, "")
                                )
                              : undefined;
                            const aName = liveUser?.name || post.authorName;
                            const aHandle = liveUser?.username
                              ? `@${liveUser.username.replace(/^@+/, "")}`
                              : post.authorHandle;
                            return `作者: ${aName} (${aHandle})`;
                          })()}
                        </span>
                        <span className="text-[10px] bg-slate-200 text-slate-700 px-2 py-0.5 rounded-md font-extrabold">
                          狀態: {post.moderation.status}
                        </span>
                      </div>

                      <p className="text-xs text-slate-800 bg-white p-3 rounded-xl border border-slate-200 font-medium">
                        {post.content}
                      </p>

                      <div className="flex items-center justify-end gap-2">
                        {onUpdatePostModeration && (
                          <button
                            onClick={() => onUpdatePostModeration(post.id, "approved", "管理員人工審核通過")}
                            className="px-3 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 text-xs font-bold rounded-xl cursor-pointer"
                          >
                            通過審核
                          </button>
                        )}
                        <button
                          onClick={() => onDeletePost(post.id)}
                          className="px-3 py-1.5 bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 text-xs font-bold rounded-xl cursor-pointer flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                          <span>強制刪除貼文</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: ANALYTICS & OVERVIEW */}
        {activeTab === "analytics" && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
                <span className="text-xs text-slate-400 font-bold block">總用戶數</span>
                <p className="text-3xl font-black text-slate-900">{totalUsers}</p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-rose-200 bg-rose-50/20 shadow-2xs space-y-1">
                <span className="text-xs text-rose-600 font-bold block">被封鎖用戶</span>
                <p className="text-3xl font-black text-rose-700">{totalBanned}</p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-amber-200 bg-amber-50/20 shadow-2xs space-y-1">
                <span className="text-xs text-amber-600 font-bold block">被禁言用戶</span>
                <p className="text-3xl font-black text-amber-700">{totalMuted}</p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-purple-200 bg-purple-50/20 shadow-2xs space-y-1">
                <span className="text-xs text-purple-600 font-bold block">待審核解封申訴</span>
                <p className="text-3xl font-black text-purple-700">{pendingAppeals.length}</p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-indigo-200 bg-indigo-50/20 shadow-2xs space-y-1">
                <span className="text-xs text-indigo-600 font-bold block">管理員總數</span>
                <p className="text-3xl font-black text-indigo-700">{totalAdmins}</p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
                <span className="text-xs text-slate-400 font-bold block">平台貼文總量</span>
                <p className="text-3xl font-black text-slate-900">{totalPosts}</p>
              </div>
            </div>

            <AdminAnalyticsCard
              allUsers={allUsers}
              posts={posts}
              comments={comments}
            />
          </div>
        )}

        {/* TAB 4: FEEDBACK & BUG REPORTS */}
        {activeTab === "feedback" && (
          <div className="space-y-4">
            {/* Filter Bar */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="relative flex-1 w-full">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="搜尋專案編號 (例: #0001)、反饋標題、描述、用戶名或 Email..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
              </div>

              <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto">
                {(["all", "pending", "in_progress", "completed"] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => setFeedbackStatusFilter(st)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                      feedbackStatusFilter === st
                        ? "bg-emerald-600 text-white shadow-2xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {st === "all" && `全部 (${feedbacks.length})`}
                    {st === "pending" && `待處理 (${feedbacks.filter((f) => f.status === "pending").length})`}
                    {st === "in_progress" && `處理中 (${feedbacks.filter((f) => f.status === "in_progress").length})`}
                    {st === "completed" && `已完成 (${feedbacks.filter((f) => f.status === "completed").length})`}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setFeedbackPlusOnlyFilter((v) => !v)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap inline-flex items-center gap-1 ${
                    feedbackPlusOnlyFilter
                      ? "bg-amber-500 text-white shadow-2xs"
                      : "bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100"
                  }`}
                >
                  <Crown className="w-3.5 h-3.5" />
                  <span>Plus 優先 ({feedbacks.filter((f) => isFeedbackPlusPriority(f)).length})</span>
                </button>
              </div>
            </div>

            {/* Collapsible Admin Reply Templates Manager */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
              <button
                type="button"
                onClick={() => setShowReplyTemplatesManager((v) => !v)}
                className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  <span className="text-xs font-bold text-slate-900">
                    回覆範本管理（{replyTemplates.length} 組）
                  </span>
                </div>
                <span className="text-[11px] font-bold text-emerald-600">
                  {showReplyTemplatesManager ? "收合" : "展開管理"}
                </span>
              </button>

              {showReplyTemplatesManager && (
                <div className="px-4 pb-4 pt-2 border-t border-slate-100 space-y-3">
                  {replyTplFeedbackMsg && (
                    <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold rounded-xl">
                      {replyTplFeedbackMsg}
                    </div>
                  )}

                  {/* Existing Templates List */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {replyTemplates.map((tpl) => (
                      <div
                        key={tpl.id}
                        className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-xs font-bold text-slate-900 truncate">
                              {tpl.title}
                            </span>
                            {tpl.suggestedStatus && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600 shrink-0">
                                {tpl.suggestedStatus === "completed"
                                  ? "已完成"
                                  : tpl.suggestedStatus === "in_progress"
                                  ? "處理中"
                                  : "待處理"}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingReplyTplId(tpl.id);
                                setReplyTplTitle(tpl.title);
                                setReplyTplContent(tpl.content);
                                setReplyTplStatus(tpl.suggestedStatus || "");
                              }}
                              className="p-1 text-slate-500 hover:text-emerald-600 cursor-pointer"
                              title="編輯範本"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteReplyTemplate(tpl.id)}
                              className="p-1 text-slate-500 hover:text-rose-600 cursor-pointer"
                              title="刪除範本"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-600 leading-relaxed line-clamp-2">
                          {tpl.content}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Add / Edit Template Form */}
                  <div className="p-3.5 rounded-xl bg-emerald-50/50 border border-emerald-200/70 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-emerald-900">
                        {editingReplyTplId ? "編輯回覆範本" : "新增回覆範本"}
                      </span>
                      <div className="flex items-center gap-2">
                        {editingReplyTplId && (
                          <button
                            type="button"
                            onClick={handleResetReplyTplForm}
                            className="text-[11px] font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                          >
                            取消編輯
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleResetDefaultReplyTemplates}
                          className="text-[11px] font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                        >
                          還原預設
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={replyTplTitle}
                        onChange={(e) => setReplyTplTitle(e.target.value)}
                        placeholder="範本名稱（例：已修復）"
                        className="sm:col-span-2 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                      />
                      <select
                        value={replyTplStatus}
                        onChange={(e) =>
                          setReplyTplStatus(e.target.value as FeedbackStatus | "")
                        }
                        className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                      >
                        <option value="">不自動切換狀態</option>
                        <option value="pending">預設設為：待處理</option>
                        <option value="in_progress">預設設為：處理中</option>
                        <option value="completed">預設設為：已完成</option>
                      </select>
                    </div>

                    <textarea
                      rows={2}
                      value={replyTplContent}
                      onChange={(e) => setReplyTplContent(e.target.value)}
                      placeholder="輸入回覆範本內容..."
                      className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-400 resize-none"
                    />

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleSaveReplyTemplate}
                        disabled={isSavingReplyTpl}
                        className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl cursor-pointer inline-flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{isSavingReplyTpl ? "儲存中..." : editingReplyTplId ? "儲存修改" : "新增範本"}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Feedback List */}
            {filteredFeedbacks.length === 0 ? (
              <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center text-slate-400 space-y-2">
                <MessageSquarePlus className="w-10 h-10 mx-auto text-slate-300" />
                <p className="text-xs font-bold">沒有符合條件的意見或錯誤反饋紀錄</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                {filteredFeedbacks.map((fb) => {
                  const ticketNum = getFeedbackTicketNumber(fb, feedbacks);
                  const isPlusFb = isFeedbackPlusPriority(fb);
                  return (
                    <div
                      key={fb.id}
                      className={`bg-white p-5 rounded-2xl border shadow-2xs space-y-3 transition-all ${
                        isPlusFb
                          ? "border-amber-300 hover:border-amber-400"
                          : "border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          {isPlusFb && (
                            <span className="inline-flex items-center gap-1 text-xs font-black px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 shrink-0 whitespace-nowrap">
                              <Crown className="w-3 h-3 text-amber-600 fill-amber-400" />
                              <span>Plus 優先</span>
                            </span>
                          )}
                          {ticketNum && (
                            <span className="text-xs font-mono font-black px-2.5 py-1 rounded-xl bg-rose-600 text-white shadow-2xs flex items-center gap-1">
                              <Tag className="w-3.5 h-3.5" />
                              專案編號 {ticketNum}
                            </span>
                          )}

                          {fb.type === "bug" && (
                            <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700">
                              <Bug className="w-3.5 h-3.5" />
                              <span>系統錯誤</span>
                            </span>
                          )}
                          {fb.type === "feature" && (
                            <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-700">
                              <Lightbulb className="w-3.5 h-3.5" />
                              <span>功能建議</span>
                            </span>
                          )}
                          {fb.type === "other" && (
                            <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>其他問題</span>
                            </span>
                          )}

                          <span className="font-bold text-sm text-slate-900">{fb.title}</span>
                        </div>

                      <div className="flex items-center gap-2">
                        {fb.status === "pending" && (
                          <span className="text-xs font-bold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                            待處理
                          </span>
                        )}
                        {fb.status === "in_progress" && (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200">
                            <Settings className="w-3 h-3" />
                            <span>處理中</span>
                          </span>
                        )}
                        {fb.status === "completed" && (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>已完成</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-100 whitespace-pre-wrap">
                      {fb.content}
                    </p>

                    {/* Image Previews if any */}
                    {fb.images && fb.images.length > 0 && (() => {
                      const imgBaseName = ticketNum ? `feedback-${ticketNum.replace(/^#/, "")}` : `feedback-${fb.id.slice(-6)}`;
                      return (
                        <div className="space-y-2 pt-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-slate-500">
                              附圖（{fb.images.length} 張）
                            </span>
                            {fb.images.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleDownloadAllFeedbackImages(fb.images!, imgBaseName)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 hover:border-emerald-200 text-[11px] font-bold transition-colors cursor-pointer"
                              >
                                <Download className="w-3 h-3" />
                                下載全部圖片
                              </button>
                            )}
                          </div>
                          <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                            {fb.images.map((img, idx) => {
                              const fileName = `${imgBaseName}-${idx + 1}`;
                              return (
                                <div key={idx} className="relative group shrink-0">
                                  <img
                                    src={img}
                                    alt={`用戶附圖 ${idx + 1}`}
                                    className="w-20 h-20 object-cover rounded-xl border border-slate-200 cursor-pointer hover:opacity-90 transition-opacity"
                                    onClick={() => setZoomedImage({ url: img, name: fileName })}
                                  />
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDownloadFeedbackImage(img, fileName);
                                    }}
                                    className="absolute bottom-1 right-1 w-7 h-7 rounded-lg bg-slate-900/75 hover:bg-emerald-600 text-white flex items-center justify-center shadow-sm transition-colors cursor-pointer"
                                    title={`下載圖片 ${idx + 1}`}
                                    aria-label={`下載圖片 ${idx + 1}`}
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Video Previews if any */}
                    {fb.videos && fb.videos.length > 0 && (() => {
                      const vidBaseName = ticketNum ? `feedback-${ticketNum.replace(/^#/, "")}` : `feedback-${fb.id.slice(-6)}`;
                      return (
                        <div className="space-y-2 pt-1">
                          <span className="text-[11px] font-bold text-slate-500">
                            附檔影片（{fb.videos.length} 部）
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {fb.videos.map((vidUrl, idx) => {
                              const fileName = `${vidBaseName}-video-${idx + 1}`;
                              return (
                                <div key={idx} className="rounded-xl overflow-hidden border border-slate-200 bg-black space-y-0">
                                  <video
                                    src={vidUrl}
                                    controls
                                    playsInline
                                    preload="metadata"
                                    className="w-full max-h-56 object-contain"
                                  />
                                  <div className="bg-slate-900 px-3 py-2 flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-bold text-slate-200 truncate">
                                      影片 {idx + 1}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => downloadMediaFile(vidUrl, fileName, "mp4")}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition-colors cursor-pointer shrink-0"
                                    >
                                      <Download className="w-3 h-3" />
                                      下載影片
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Existing Reply */}
                    {fb.adminReply && (
                      <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-emerald-800 font-bold">
                          <span className="inline-flex items-center gap-1">
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>官方管理員回覆內容：</span>
                          </span>
                          {fb.repliedAt && (
                            <span className="text-slate-400 font-normal">
                              {new Date(fb.repliedAt).toLocaleString()}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-800 whitespace-pre-wrap">{fb.adminReply}</p>
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pt-2 border-t border-slate-100">
                      <div className="text-[11px] text-slate-500">
                        提交人：<strong>{fb.userName}</strong> ({fb.userEmail || "未提供信箱"}) • {new Date(fb.createdAt).toLocaleString()}
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setActiveAdminChatFeedback(fb)}
                          className="px-3.5 py-1.5 bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-300 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1.5"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          開啟對話頻道
                        </button>
                        <button
                          onClick={() => {
                            setSelectedFeedback(fb);
                            setEditingStatus(fb.status);
                            setEditingReply(fb.adminReply || "");
                            setReplyMessage("");
                          }}
                          className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                        >
                          <MessageSquarePlus className="w-3.5 h-3.5" />
                          編輯狀態與回應用戶
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
              </div>
            )}
          </div>
        )}

        {/* TAB 5: CHAT THEME TEMPLATES MANAGEMENT */}
        {activeTab === "chatThemes" && (
          <div className="space-y-6">
            {/* 上傳與製作對話模板表單 */}
            <div id="admin-chat-template-form" className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/90 shadow-sm space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-2xl">
                    <Paintbrush className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-slate-800 text-base">
                      {editingTplId ? `修改對話模板：${tplName || "選取的模板"}` : "上傳與發佈新對話模板"}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {editingTplId
                        ? "修改色彩或背景圖後，點擊下方「儲存修改後的模板」按鈕即刻更新"
                        : "管理員發佈後，全站使用者可在對話模板市場中預覽與套用"}
                    </p>
                  </div>
                </div>
                {editingTplId && (
                  <button
                    type="button"
                    onClick={handleCancelEditTpl}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-bold transition-all cursor-pointer"
                  >
                    取消修改 (恢復新增模式)
                  </button>
                )}
              </div>

              {tplSuccessMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold rounded-xl flex items-center justify-between">
                  <span>{tplSuccessMsg}</span>
                </div>
              )}

              {tplErrorMsg && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold rounded-xl flex items-center justify-between">
                  <span>{tplErrorMsg}</span>
                </div>
              )}

              {/* 模板名稱 */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">模板名稱 *</label>
                <input
                  type="text"
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                  placeholder="例如：薄荷風情、星空紫藍、日系抹茶..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                />
              </div>

              {/* 色彩配製區 */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 bg-slate-50/80 p-4 rounded-2xl border border-slate-100">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">發送者泡泡顏色</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={senderBg}
                      onChange={(e) => setSenderBg(e.target.value)}
                      className="w-8 h-8 rounded-lg cursor-pointer border border-slate-200 shadow-2xs"
                    />
                    <span className="text-xs text-slate-600 font-mono uppercase">{senderBg}</span>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">發送者文字顏色</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={senderText}
                      onChange={(e) => setSenderText(e.target.value)}
                      className="w-8 h-8 rounded-lg cursor-pointer border border-slate-200 shadow-2xs"
                    />
                    <span className="text-xs text-slate-600 font-mono uppercase">{senderText}</span>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">接收者泡泡顏色</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={receiverBg}
                      onChange={(e) => setReceiverBg(e.target.value)}
                      className="w-8 h-8 rounded-lg cursor-pointer border border-slate-200 shadow-2xs"
                    />
                    <span className="text-xs text-slate-600 font-mono uppercase">{receiverBg}</span>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">接收者文字顏色</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={receiverText}
                      onChange={(e) => setReceiverText(e.target.value)}
                      className="w-8 h-8 rounded-lg cursor-pointer border border-slate-200 shadow-2xs"
                    />
                    <span className="text-xs text-slate-600 font-mono uppercase">{receiverText}</span>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">發送按鈕顏色</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={sendBtnBg}
                      onChange={(e) => setSendBtnBg(e.target.value)}
                      className="w-8 h-8 rounded-lg cursor-pointer border border-slate-200 shadow-2xs"
                    />
                    <span className="text-xs text-slate-600 font-mono uppercase">{sendBtnBg}</span>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">背景顏色</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={bgColor}
                      onChange={(e) => setBgColor(e.target.value)}
                      className="w-8 h-8 rounded-lg cursor-pointer border border-slate-200 shadow-2xs"
                    />
                    <span className="text-xs text-slate-600 font-mono uppercase">{bgColor}</span>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">導覽列 Header 背景</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={headerBg}
                      onChange={(e) => setHeaderBg(e.target.value)}
                      className="w-8 h-8 rounded-lg cursor-pointer border border-slate-200 shadow-2xs"
                    />
                    <span className="text-xs text-slate-600 font-mono uppercase">{headerBg}</span>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">導覽列文字顏色</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={headerText}
                      onChange={(e) => setHeaderText(e.target.value)}
                      className="w-8 h-8 rounded-lg cursor-pointer border border-slate-200 shadow-2xs"
                    />
                    <span className="text-xs text-slate-600 font-mono uppercase">{headerText}</span>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">下方輸入框底色</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={inputAreaBg}
                      onChange={(e) => setInputAreaBg(e.target.value)}
                      className="w-8 h-8 rounded-lg cursor-pointer border border-slate-200 shadow-2xs"
                    />
                    <span className="text-xs text-slate-600 font-mono uppercase">{inputAreaBg}</span>
                  </div>
                </div>
              </div>

              {/* 背景圖片上傳 (本地檔案選擇 + 高效壓縮) */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  背景圖片 (從本地選擇上傳，系統自動壓縮圖片)
                </label>
                <div className="flex items-center gap-3">
                  <label className="px-4 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-emerald-600" />
                    選擇照片檔案...
                    <input type="file" accept="image/*" onChange={handleTplImageUpload} className="hidden" />
                  </label>
                  {isCompressingTplImage && (
                    <span className="text-xs text-emerald-600 font-medium animate-pulse">
                      圖片處理與壓縮中...
                    </span>
                  )}
                  {bgImage && (
                    <div className="flex items-center gap-2">
                      <img src={bgImage} alt="tpl bg" className="w-9 h-9 rounded-xl object-cover border border-slate-200 shadow-2xs" />
                      <button
                        type="button"
                        onClick={() => setBgImage(undefined)}
                        className="text-xs text-rose-500 hover:underline font-bold"
                      >
                        移除圖片
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* 即時小預覽 */}
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">模板即時效果預覽：</label>
                <div
                  className="rounded-2xl p-3.5 border border-slate-200 shadow-inner flex flex-col justify-between h-36 relative overflow-hidden"
                  style={{
                    backgroundColor: bgColor,
                    backgroundImage: bgImage ? `url(${bgImage})` : undefined,
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                  }}
                >
                  <div
                    className="px-3 py-1 rounded-lg text-xs font-bold shadow-2xs flex items-center justify-between"
                    style={{ backgroundColor: headerBg, color: headerText }}
                  >
                    <span>{tplName || "模板對話預覽"}</span>
                  </div>

                  <div className="space-y-1 my-1">
                    <div
                      className="max-w-[70%] px-3 py-1 rounded-xl text-xs font-medium shadow-2xs"
                      style={{ backgroundColor: receiverBg, color: receiverText }}
                    >
                      你好！這是模板接收訊息
                    </div>
                    <div
                      className="max-w-[70%] px-3 py-1 rounded-xl text-xs font-medium shadow-2xs ml-auto"
                      style={{ backgroundColor: senderBg, color: senderText }}
                    >
                      這是發送者發送的效果
                    </div>
                  </div>

                  <div
                    className="p-1.5 rounded-xl flex items-center gap-2 shadow-2xs"
                    style={{ backgroundColor: inputAreaBg }}
                  >
                    <div
                      className="h-3.5 flex-1 rounded-lg"
                      style={{ backgroundColor: inputFieldBg }}
                    />
                    <div
                      className="w-4 h-4 rounded-full flex items-center justify-center shrink-0"
                      style={{ backgroundColor: sendBtnBg }}
                    >
                      <Send className="w-2 h-2 text-white" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Submit button */}
              <div className="pt-2 flex justify-end gap-2">
                {editingTplId && (
                  <button
                    type="button"
                    onClick={handleCancelEditTpl}
                    className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-bold transition-all cursor-pointer"
                  >
                    取消修改
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCreateAdminTemplate}
                  disabled={isSavingTpl || isCompressingTplImage}
                  className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center gap-2 cursor-pointer"
                >
                  {editingTplId ? <CheckCircle2 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  {isSavingTpl
                    ? "正在儲存至雲端..."
                    : editingTplId
                      ? "儲存修改後的模板"
                      : "發佈新模板至對話市場"}
                </button>
              </div>
            </div>

            {/* 現有模板列表 */}
            <div className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/90 shadow-sm space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap border-b border-slate-100 pb-2">
                <h3 className="font-extrabold text-slate-800 text-base">
                  已發佈的對話模板 ({chatTemplates.length})
                </h3>
                {getStoredAdminTemplates().some((t) => !dbChatTemplateIds.has(t.id)) && (
                  <button
                    type="button"
                    onClick={handleSyncLocalTemplatesToCloud}
                    disabled={isSyncingLocalTpls}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncingLocalTpls ? "animate-spin" : ""}`} />
                    <span>{isSyncingLocalTpls ? "同步中..." : "同步本機模板至雲端"}</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {chatTemplates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className={`border rounded-2xl p-3 flex flex-col justify-between space-y-3 transition-all relative overflow-hidden ${
                      editingTplId === tpl.id
                        ? "border-emerald-500 bg-emerald-50/30 ring-2 ring-emerald-500/20 shadow-md"
                        : "border-slate-200 bg-slate-50/50 hover:shadow-md"
                    }`}
                  >
                    {/* Mini Preview Box */}
                    <div
                      className="h-28 rounded-xl p-2.5 flex flex-col justify-between border border-slate-200/80 shadow-2xs relative"
                      style={{
                        backgroundColor: tpl.backgroundColor,
                        backgroundImage: tpl.backgroundImage ? `url(${tpl.backgroundImage})` : undefined,
                        backgroundSize: "cover",
                        backgroundPosition: "center",
                      }}
                    >
                      {/* 右上角鉛筆編輯圖示 */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStartEditTpl(tpl);
                        }}
                        className="absolute top-2 right-2 p-1.5 bg-white/90 hover:bg-white text-slate-700 hover:text-emerald-600 rounded-lg shadow-md hover:shadow-lg transition-all cursor-pointer z-10 flex items-center justify-center border border-slate-200/80"
                        title="點擊修改此對話模板"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>

                      <div
                        className="px-2 py-0.5 rounded text-[10px] font-bold shadow-2xs self-start"
                        style={{ backgroundColor: tpl.headerBg, color: tpl.headerTextColor }}
                      >
                        {tpl.name}
                      </div>

                      <div className="space-y-1 my-0.5">
                        <div
                          className="px-2 py-0.5 rounded-lg text-[10px] max-w-[80%]"
                          style={{ backgroundColor: tpl.receiverBubbleBg, color: tpl.receiverTextColor }}
                        >
                          接收訊息
                        </div>
                        <div
                          className="px-2 py-0.5 rounded-lg text-[10px] max-w-[80%] ml-auto"
                          style={{ backgroundColor: tpl.senderBubbleBg, color: tpl.senderTextColor }}
                        >
                          發送訊息
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <div>
                        <span className="font-bold text-xs text-slate-800">{tpl.name}</span>
                        <div className="text-[10px] text-slate-400">
                          {tpl.id.startsWith("admin-tpl-") ? (
                            <span className="inline-flex items-center gap-1">
                              <Crown className="w-3 h-3 text-amber-500" />
                              <span>管理員自訂模板</span>
                            </span>
                          ) : (
                            "內建預設模板"
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleStartEditTpl(tpl)}
                          className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1"
                          title="修改模板"
                        >
                          <Edit3 className="w-3 h-3" />
                          修改
                        </button>
                        {tpl.id.startsWith("admin-tpl-") && (
                          <button
                            type="button"
                            onClick={() => handleDeleteAdminTpl(tpl.id)}
                            className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-lg text-[11px] font-bold transition-all cursor-pointer"
                          >
                            刪除
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: SOURCE CODE EXPORT & GITHUB INSTRUCTIONS */}
        {activeTab === "sourceExport" && (
          <div className="space-y-6">
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-6">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-100 pb-6">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                    <FolderDown className="w-7 h-7 text-emerald-600" />
                  </div>
                  <div>
                    <h2 className="text-xl font-black text-slate-900">取得全站完整原始碼 (ZIP 打包)</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      包含前端 React、伺服器 Express、Firestore 規則與所有設定檔 (已自動排除二進位雜檔)
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleDownloadSourceZip}
                  disabled={isExporting}
                  className="w-full sm:w-auto px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-2xl shadow-lg hover:shadow-emerald-500/20 transition-all flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50 text-sm"
                >
                  <Download className="w-5 h-5 animate-bounce" />
                  <span>{isExporting ? "系統打包中，請稍候..." : "立即下載全站原始碼 (.zip)"}</span>
                </button>
              </div>

              {/* GitHub Instructions Guide */}
              <div className="space-y-4">
                <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                  <Github className="w-4 h-4 text-slate-700" />
                  如何將此原始碼放到您的 GitHub 儲存庫？
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                    <div className="w-6 h-6 rounded-full bg-indigo-600 text-white font-extrabold flex items-center justify-center text-xs">
                      1
                    </div>
                    <div className="font-bold text-slate-900">1. 下載並解壓縮 ZIP 檔案</div>
                    <p className="text-slate-500 leading-relaxed">
                      點擊上方按鈕下載 <code className="bg-slate-200 px-1 py-0.5 rounded text-slate-800 font-mono">ualbber-website-source.zip</code>，並在您的電腦上將其解壓到資料夾。
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                    <div className="w-6 h-6 rounded-full bg-indigo-600 text-white font-extrabold flex items-center justify-center text-xs">
                      2
                    </div>
                    <div className="font-bold text-slate-900">2. 在 GitHub 建立新 Repo</div>
                    <p className="text-slate-500 leading-relaxed">
                      前往 GitHub 網站，點擊「New repository」，輸入 Repo 名稱（例如：<code className="bg-slate-200 px-1 py-0.5 rounded text-indigo-700 font-mono">ualbber-web</code>，請注意結尾不要加連字號）。
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                    <div className="w-6 h-6 rounded-full bg-indigo-600 text-white font-extrabold flex items-center justify-center text-xs">
                      3
                    </div>
                    <div className="font-bold text-slate-900">3. 上傳所有檔案至 GitHub</div>
                    <p className="text-slate-500 leading-relaxed">
                      在 GitHub 建立完畢的頁面中點擊「uploading an existing file」，把解壓出的全套原始碼拖曳上傳即可！
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-600" />
                    提示：環境變數與安全設定
                  </div>
                  <p className="text-amber-800/90 leading-relaxed">
                    打包檔中已自動附帶 <code className="bg-amber-100 px-1 py-0.5 rounded font-mono text-amber-900">.env_example.txt</code> 範例環境檔，方便您在上傳 GitHub 後隨時配置自己的 API Key 或 Firebase 連線設定。
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB: FAN PAGES REVIEW (粉專申請審核中心) */}
        {activeTab === "pages" && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
              <div>
                <h2 className="text-base font-black text-slate-800 flex items-center gap-2">
                  <Flag className="w-5 h-5 text-emerald-600" />
                  <span>粉絲專頁建立申請與管理 ({pages.length})</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  審核使用者提交的官方粉專建立申請，審核通過後自動發送站內通知
                </p>
              </div>
            </div>

            {pages.length === 0 ? (
              <div className="bg-white rounded-2xl p-8 text-center text-slate-400 border border-slate-200/80">
                <Flag className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                <p className="text-xs">目前尚無任何粉絲專頁申請或資料</p>
              </div>
            ) : (
              <div className="space-y-3">
                {pages.map((page) => {
                  const owner = allUsers.find((u) => u.id === page.ownerId);
                  return (
                    <div
                      key={page.id}
                      className={`bg-white rounded-2xl p-4 border transition-all ${
                        page.status === "pending"
                          ? "border-amber-300 bg-amber-50/20 shadow-xs"
                          : "border-slate-200/80"
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <img
                            src={page.avatar || "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=300&q=80"}
                            alt={page.name}
                            className="w-12 h-12 rounded-full object-cover border-2 border-emerald-300 shrink-0"
                          />
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="text-sm font-black text-slate-800">
                                {page.name}
                              </h3>
                              <span className="text-xs text-slate-400 font-mono font-bold">
                                {page.handle}
                              </span>
                              <span
                                className={`text-[10px] font-black px-2 py-0.2 rounded-full ${
                                  page.status === "approved"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : page.status === "rejected"
                                    ? "bg-rose-100 text-rose-800"
                                    : "bg-amber-100 text-amber-800 animate-pulse"
                                }`}
                              >
                                {page.status === "approved"
                                  ? "已核准"
                                  : page.status === "rejected"
                                  ? "已駁回"
                                  : "待審核"}
                              </span>
                            </div>

                            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                              {page.bio}
                            </p>

                            <div className="flex flex-wrap items-center gap-2 mt-2 text-[11px] text-slate-500">
                              <span>
                                申請人：<strong>{owner?.name || "未知使用者"}</strong> (@{owner?.username || page.ownerId})
                              </span>
                              <span>•</span>
                              <span>
                                申請時間：{new Date(page.createdAt).toLocaleDateString()}
                              </span>
                              {page.tags && page.tags.length > 0 && (
                                <>
                                  <span>•</span>
                                  <div className="flex flex-wrap gap-1">
                                    {page.tags.map((t) => (
                                      <span
                                        key={t}
                                        className="bg-slate-100 text-slate-600 px-1.5 py-0.2 rounded text-[10px]"
                                      >
                                        #{t}
                                      </span>
                                    ))}
                                  </div>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                          {page.status === "pending" && (
                            <>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (onUpdatePage) {
                                    const updated: FanPage = {
                                      ...page,
                                      status: "approved",
                                      updatedAt: new Date().toISOString(),
                                    };
                                    await onUpdatePage(updated);
                                    // Send notification to owner
                                    const notif: Notification = {
                                      id: `notif_page_${Date.now()}`,
                                      userId: page.ownerId,
                                      type: "page_approved",
                                      title: "您的粉絲專頁已審核通過！",
                                      message: `恭喜！您建立的粉絲專頁「${page.name}」已通過人工審核，立即前往粉專主頁發布您的第一則貼文並管理團隊！`,
                                      createdAt: new Date().toISOString(),
                                      read: false,
                                      pageId: page.id,
                                      pageName: page.name,
                                    };
                                    await saveNotificationToFirestore(notif);
                                  }
                                }}
                                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer flex items-center gap-1"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>核准通過</span>
                              </button>

                              <button
                                type="button"
                                onClick={async () => {
                                  const reason = prompt("請輸入駁回原因（將通知申請者）：", "資料不完整或不符合社群標準");
                                  if (reason === null) return;
                                  if (onUpdatePage) {
                                    const updated: FanPage = {
                                      ...page,
                                      status: "rejected",
                                      rejectReason: reason.trim(),
                                      updatedAt: new Date().toISOString(),
                                    };
                                    await onUpdatePage(updated);
                                    // Send notification to owner
                                    const notif: Notification = {
                                      id: `notif_page_${Date.now()}`,
                                      userId: page.ownerId,
                                      type: "page_rejected",
                                      title: "粉絲專頁申請未通過",
                                      message: `您申請的粉絲專頁「${page.name}」未能通過審核，原因：${reason.trim() || "未符合標準"}`,
                                      createdAt: new Date().toISOString(),
                                      read: false,
                                    };
                                    await saveNotificationToFirestore(notif);
                                  }
                                }}
                                className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold border border-rose-200 transition-all cursor-pointer flex items-center gap-1"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>駁回申請</span>
                              </button>
                            </>
                          )}

                          {onDeletePage && (
                            <button
                              type="button"
                              onClick={async () => {
                                const confirmed = await showConfirm({
                                  title: "強制刪除粉專",
                                  message: `確定要強制刪除粉專「${page.name}」嗎？此操作無法復原。`,
                                  confirmText: "強制刪除",
                                  cancelText: "取消",
                                  tone: "danger",
                                });
                                if (confirmed) {
                                  onDeletePage(page.id);
                                }
                              }}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all cursor-pointer"
                              title="刪除粉專"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB: MEMBERSHIP MANAGEMENT (管理會員制度) */}
        {activeTab === "membership" && (
          <div className="space-y-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-2xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-100 to-teal-100 dark:from-emerald-950/70 dark:to-teal-950/70 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                    <Crown className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-black text-slate-900 dark:text-white text-base">
                      管理會員制度（四階方案）
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      開啟此開關後，前台才會顯示 <strong className="text-slate-700 dark:text-slate-200">ualbber plan</strong> 訂閱頁面與動態牆會員廣告貼文。
                    </p>
                  </div>
                </div>

                {/* Global Switch */}
                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`text-xs font-extrabold ${
                      membershipEnabled
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-slate-400 dark:text-slate-500"
                    }`}
                  >
                    {membershipEnabled ? "已開啟顯示" : "目前關閉中"}
                  </span>
                  <button
                    type="button"
                    disabled={isTogglingMembership || !onToggleMembership}
                    onClick={async () => {
                      if (!onToggleMembership) return;
                      setIsTogglingMembership(true);
                      try {
                        await onToggleMembership(!membershipEnabled);
                      } finally {
                        setIsTogglingMembership(false);
                      }
                    }}
                    className={`relative inline-flex h-7 w-13 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none disabled:opacity-50 ${
                      membershipEnabled ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-700"
                    }`}
                    aria-label="切換會員制度顯示狀態"
                  >
                    <span
                      className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-md transition duration-200 ${
                        membershipEnabled ? "translate-x-6" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Membership Summary Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/35 border border-emerald-200/70 dark:border-emerald-800/50 space-y-1">
                  <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">plus 會員</span>
                  <p className="text-xl font-black text-emerald-800 dark:text-emerald-200 tabular-nums">
                    {allUsers.filter((u) => !checkIsGuest(u) && getEffectivePlanTier(u) === "plus").length} 人
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-violet-50/70 dark:bg-violet-950/35 border border-violet-200/70 dark:border-violet-800/50 space-y-1">
                  <span className="text-[11px] font-bold text-violet-700 dark:text-violet-300">pro 創作者</span>
                  <p className="text-xl font-black text-violet-800 dark:text-violet-200 tabular-nums">
                    {allUsers.filter((u) => !checkIsGuest(u) && getEffectivePlanTier(u) === "pro").length} 人
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-sky-50/70 dark:bg-sky-950/35 border border-sky-200/70 dark:border-sky-800/50 space-y-1">
                  <span className="text-[11px] font-bold text-sky-700 dark:text-sky-300">max 官方認證</span>
                  <p className="text-xl font-black text-sky-800 dark:text-sky-200 tabular-nums">
                    {allUsers.filter((u) => !checkIsGuest(u) && getEffectivePlanTier(u) === "max").length} 人
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/35 border border-amber-200/70 dark:border-amber-800/50 space-y-1">
                  <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300">待審核申請</span>
                  <p className="text-xl font-black text-amber-800 dark:text-amber-200 tabular-nums">
                    {planApplications.filter((a) => a.status === "pending").length} 件
                  </p>
                </div>
              </div>

              {/* Pending Applications Queue */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <h4 className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                  方案升級與官方認證審核佇列（防冒用優先排在最上方）
                </h4>
                {planApplications.filter((a) => a.status === "pending").length === 0 ? (
                  <div className="p-5 text-center rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-200 dark:border-slate-700 text-xs text-slate-400 dark:text-slate-400">
                    目前沒有待審核的方案或官方認證申請。
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {planApplications
                      .filter((a) => a.status === "pending")
                      .map((app) => (
                        <div
                          key={app.id}
                          className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                            app.antiImpersonationPriority
                              ? "border-rose-300 dark:border-rose-800/70 bg-rose-50/50 dark:bg-rose-950/30"
                              : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60"
                          }`}
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-black text-slate-900 dark:text-white">
                                {app.userName}
                              </span>
                              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-slate-900 dark:bg-slate-700 text-white">
                                申請 {PLAN_DEFINITIONS[app.requestedTier]?.name || app.requestedTier}（{app.billingCycle === "yearly" ? "年制" : "月制"}）
                              </span>
                              {app.antiImpersonationPriority && (
                                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-rose-600 text-white">
                                  防冒用優先
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-slate-300">
                              {app.orgName ? `名稱：${app.orgName} · ` : ""}
                              聯絡：{app.contactInfo || "未填寫"}
                              {app.officialSite ? ` · 網站：${app.officialSite}` : ""}
                            </p>
                            {app.verificationNote && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/70 rounded-xl px-3 py-1.5">
                                {app.verificationNote}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={async () => {
                                await onReviewPlanApplication?.(app, "rejected", "資料尚不完整，請補充後重新申請");
                              }}
                              className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800/70 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold cursor-pointer"
                            >
                              退回
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await onReviewPlanApplication?.(app, "approved", "已通過審核並開通方案權益");
                              }}
                              className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                            >
                              核准開通
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {/* Current Paid Subscribers Quick List */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <h4 className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                  目前付費與官方認證會員清單
                </h4>
                {allUsers.filter((u) => !checkIsGuest(u) && getEffectivePlanTier(u) !== "free").length === 0 ? (
                  <div className="p-6 text-center rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-200 dark:border-slate-700 text-xs text-slate-400 dark:text-slate-400">
                    目前尚無付費會員，您可在「使用者與處罰管理」分頁直接指派等級測試。
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {allUsers
                      .filter((u) => !checkIsGuest(u) && getEffectivePlanTier(u) !== "free")
                      .map((paidUser) => {
                        const t = getEffectivePlanTier(paidUser);
                        return (
                        <div
                          key={paidUser.id}
                          className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/60 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={paidUser.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100"}
                              alt={paidUser.name}
                              className="w-8 h-8 rounded-full object-cover ring-2 ring-white dark:ring-slate-700 bg-white dark:bg-slate-800 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1 flex-wrap">
                                <span className="truncate">{paidUser.name}</span>
                                <TierBadge user={paidUser} compact />
                              </div>
                              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                                @{paidUser.username} · {PLAN_DEFINITIONS[t].name}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onSetUserTier
                                ? onSetUserTier(paidUser, "free")
                                : onUpdateUser({
                                    ...paidUser,
                                    planTier: "free",
                                    isPlus: false,
                                    plusPlan: "free",
                                    isVerifiedOfficial: false,
                                  })
                            }
                            className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800/70 text-[10px] font-bold cursor-pointer shrink-0"
                          >
                            退回免費
                          </button>
                        </div>
                        );
                      })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modal for Admin Feedback Reply & Status Update */}
      {selectedFeedback && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full space-y-4 shadow-2xl border border-slate-200 animate-scaleUp">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
                  <MessageSquarePlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-slate-900 text-base">回應反饋與更新狀態</h3>
                  <p className="text-xs text-slate-500">對象：{selectedFeedback.userName} ({selectedFeedback.userEmail})</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedFeedback(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-full cursor-pointer"
                aria-label="關閉"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {replyMessage && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl font-bold">
                {replyMessage}
              </div>
            )}

            {/* Target Item Brief */}
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs space-y-1">
              {getFeedbackTicketNumber(selectedFeedback, feedbacks) && (
                <div className="font-mono font-black text-rose-700 flex items-center gap-1 text-xs">
                  <Tag className="w-3.5 h-3.5" />
                  專案編號：{getFeedbackTicketNumber(selectedFeedback, feedbacks)}
                </div>
              )}
              <div className="font-bold text-slate-800">主題：{selectedFeedback.title}</div>
              <div className="text-slate-600 line-clamp-2">{selectedFeedback.content}</div>
            </div>

            {/* Status Selector */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">更新處理狀態：</label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setEditingStatus("pending")}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    editingStatus === "pending"
                      ? "bg-amber-500 text-white border-amber-500 shadow-xs"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>待處理</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditingStatus("in_progress")}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    editingStatus === "in_progress"
                      ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>處理中</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditingStatus("completed")}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    editingStatus === "completed"
                      ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>已完成</span>
                </button>
              </div>
            </div>

            {/* Quick Reply Templates Picker */}
            {replyTemplates.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>快速套用回覆範本：</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {replyTemplates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        setEditingReply(tpl.content);
                        if (tpl.suggestedStatus) {
                          setEditingStatus(tpl.suggestedStatus);
                        }
                      }}
                      className="px-2.5 py-1 rounded-xl bg-emerald-50 hover:bg-emerald-600 hover:text-white text-emerald-800 border border-emerald-200 text-[11px] font-bold transition-colors cursor-pointer"
                      title={tpl.content}
                    >
                      {tpl.title}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Admin Reply TextArea */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">
                撰寫官方回覆內容 (將同步寫入聊天頻道並寄信至 {selectedFeedback.userEmail || "使用者的信箱"})：
              </label>
              <textarea
                rows={4}
                value={editingReply}
                onChange={(e) => setEditingReply(e.target.value)}
                placeholder="例如：感謝您的回報！經工程團隊排查，該問題已修正完畢並上線更新..."
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all resize-none"
              />
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedFeedback(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleSaveFeedbackReply}
                disabled={isSubmittingReply}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                {isSubmittingReply ? "儲存並寄信中..." : "儲存狀態與發送郵件通知"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Action Dialog Modal for Ban or Mute */}
      {selectedUserForAction && actionType && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl border border-slate-200 animate-scaleUp">
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center ${
                  actionType === "ban"
                    ? "bg-rose-100 text-rose-600"
                    : "bg-amber-100 text-amber-600"
                }`}
              >
                {actionType === "ban" ? (
                  <ShieldAlert className="w-6 h-6" />
                ) : (
                  <VolumeX className="w-6 h-6" />
                )}
              </div>
              <div>
                <h3 className="font-black text-slate-900 text-lg">
                  {actionType === "ban" ? "處罰：停權使用者" : "處罰：禁言使用者"}
                </h3>
                <p className="text-xs text-slate-500">
                  對象：{selectedUserForAction.name} (@{selectedUserForAction.username})
                </p>
              </div>
            </div>

            {(actionType === "ban" || actionType === "mute") && (
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  {actionType === "ban" ? "選擇停權期限 (Suspension Duration)：" : "選擇禁言期限 (Mute Duration)："}
                </label>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  {[
                    { id: "1d", label: "1 天" },
                    { id: "3d", label: "3 天" },
                    { id: "7d", label: "7 天" },
                    { id: "14d", label: "14 天" },
                    { id: "30d", label: "30 天" },
                    { id: "permanent", label: actionType === "ban" ? "永久停權" : "永久禁言" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setBanDuration(opt.id as any)}
                      className={`py-2 px-2 rounded-xl font-bold border transition-all cursor-pointer text-center ${
                        banDuration === opt.id
                          ? actionType === "ban" ? "bg-rose-600 text-white border-rose-600 shadow-xs" : "bg-amber-600 text-white border-amber-600 shadow-xs"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">
                請輸入處罰事由 (原因將顯示給使用者)：
              </label>
              <textarea
                rows={3}
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                placeholder={
                  actionType === "ban"
                    ? "例如：散布不實或仇恨言論，依據社群守則處以全站帳號停權..."
                    : "例如：頻繁發送垃圾訊息，禁言 3 天處理..."
                }
                className="w-full p-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => {
                  setSelectedUserForAction(null);
                  setActionType(null);
                }}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                取消
              </button>
              <button
                onClick={actionType === "ban" ? handleConfirmBan : handleConfirmMute}
                disabled={isProcessing}
                className={`px-4 py-2 text-xs font-bold text-white rounded-xl shadow-sm cursor-pointer ${
                  actionType === "ban"
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-amber-600 hover:bg-amber-700"
                }`}
              >
                確定執行
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === "terms" && onSaveTermsConfig && (
        <div className="max-w-xl md:max-w-3xl lg:max-w-5xl mx-auto px-4 mt-6">
          <AdminTermsPanel
            currentUser={currentUser}
            allUsers={allUsers}
            termsConfig={termsConfig}
            onSaveTermsConfig={onSaveTermsConfig}
          />
        </div>
      )}

      {/* Image Zoom Lightbox Modal */}
      {zoomedImage && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 animate-fadeIn"
          onClick={() => setZoomedImage(null)}
        >
          <div
            className="absolute top-4 right-4 flex items-center gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => handleDownloadFeedbackImage(zoomedImage.url, zoomedImage.name)}
              className="inline-flex items-center gap-1.5 text-white bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2.5 rounded-full text-xs font-bold shadow-lg transition-colors cursor-pointer"
              title="下載圖片"
            >
              <Download className="w-4 h-4" />
              <span>下載圖片</span>
            </button>
            <button
              type="button"
              onClick={() => setZoomedImage(null)}
              className="text-white/85 hover:text-white bg-slate-800/70 p-2.5 rounded-full backdrop-blur-xs transition-colors cursor-pointer"
              title="關閉"
              aria-label="關閉"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
          <img
            src={zoomedImage.url}
            alt="放大檢視"
            className="max-w-full max-h-[90vh] object-contain rounded-xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* Admin Live Feedback Chat Modal */}
      <FeedbackChatModal
        isOpen={Boolean(activeAdminChatFeedback)}
        onClose={() => setActiveAdminChatFeedback(null)}
        feedback={activeAdminChatFeedback}
        currentUser={currentUser}
        isAdminView
        replyTemplates={replyTemplates}
        ticketNumber={
          activeAdminChatFeedback
            ? getFeedbackTicketNumber(activeAdminChatFeedback, feedbacks)
            : null
        }
      />

      {/* Footer */}
      <LegalFooter />
    </div>
  );
};
