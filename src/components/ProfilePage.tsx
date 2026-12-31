import React, { useState } from "react";
import { User, Post, Comment, TimeLimitConfig, FanPage, ReactionType, SavedFolder, AttachmentItem } from "../types";
import {
  ShieldCheck,
  Bookmark,
  Edit3,
  Sparkles,
  Settings,
  X,
  Crown,
  Camera,
  Upload,
  User as UserIcon,
  Users,
  Search,
  UserX,
  ExternalLink,
  CalendarClock,
  Globe,
  Lock,
  Send,
  Trash2,
  Paperclip,
  BarChart3,
} from "lucide-react";
import { PostCard } from "./PostCard";
import { BirthDateChangeModal } from "./BirthDateChangeModal";
import { AccountSettingsPage } from "./AccountSettingsPage";
import { checkIsAdmin, PRESET_AVATARS, compressImage, formatHandle, resolveFriendUsers } from "../utils";
import { showToast, showConfirm } from "../lib/appDialog";
import {
  SavedFoldersBar,
  SavedPostFolderChip,
  SAVED_FILTER_ALL,
  SAVED_FILTER_UNSORTED,
} from "./SavedFoldersPanel";
import { LegalFooter } from "./LegalFooter";
import { TermTab } from "./TermsModal";
import { TierBadge } from "./TierBadge";
import {
  getResolvedAvatarFrame,
  getResolvedProfileTheme,
  hasPlanTier,
  normalizeSafeOfficialHref,
} from "../lib/planConfig";

interface ProfilePageProps {
  user: User;
  userPosts: Post[];
  scheduledPosts?: Post[];
  savedPosts: Post[];
  comments: Comment[];
  pages?: FanPage[];
  onOpenBirthDatePrompt: () => void;
  onRequestBirthDateChange: (
    newBirthDate: string,
    reason: string
  ) => Promise<{ approved: boolean; reason: string; accountAgeText?: string }>;
  onLike: (postId: string, reaction?: ReactionType) => void;
  onSave: (postId: string) => void;
  onAddComment: (postId: string, content: string, parentCommentId?: string, attachments?: AttachmentItem[]) => void;
  onReactComment?: (commentId: string, reaction?: ReactionType) => void;
  onHashtagClick: (hashtag: string) => void;
  onOpenAppeal: (post: Post) => void;
  onUpdateBio: (newBio: string) => void;
  onUpdateProfile?: (updated: { name: string; username: string; avatar: string; bio: string; banner?: string }) => void;
  onLogout: () => void;
  onDeleteAccount?: () => void;
  onUpdateTimeLimit?: (newConfig: TimeLimitConfig) => void;
  personalizationEnabled?: boolean;
  onTogglePersonalization?: (enabled: boolean) => void;
  onResetPersonalization?: () => void;
  onEditPost?: (postId: string, newContent?: string, newImageUrl?: string) => void;
  onPublishScheduledNow?: (postId: string) => Promise<void> | void;
  onDeletePost?: (postId: string) => void;
  onDeleteComment?: (commentId: string) => void;
  onVotePoll?: (postId: string, optionId: string) => void;
  allUsers?: User[];
  onOpenTerms?: (tab: TermTab) => void;
  onOpenFeedbackModal?: () => void;
  onRemoveFriend?: (targetUserId: string) => void;
  onViewOtherUser?: (userId: string) => void;
  membershipEnabled?: boolean;
  onToggleBlock?: (userId: string) => void;
  onUpdateLoginAlert?: (enabled: boolean) => void;
  onRevokeSession?: (sessionId: string) => void;
  onRevokeOtherSessions?: () => void;
  onUpdateUserSecurity?: (patch: Partial<User>) => Promise<void> | void;
  onOpenPlanPage?: () => void;
  onOpenStudio?: (tab?: "appearance" | "analytics" | "drafts" | "autoreply" | "brand" | "team") => void;
  onTogglePinPost?: (postId: string) => void;
  onOpenHelp?: () => void;
  savedFolders?: SavedFolder[];
  onCreateSavedFolder?: (name: string) => void;
  onRenameSavedFolder?: (folderId: string, newName: string) => void;
  onDeleteSavedFolder?: (folderId: string) => void;
  onTogglePostInSavedFolder?: (postId: string, folderId: string) => void;
  onCreateFolderAndAddPost?: (postId: string, name: string) => void;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({
  user,
  userPosts,
  scheduledPosts = [],
  savedPosts,
  comments,
  pages = [],
  allUsers = [],
  onOpenBirthDatePrompt,
  onRequestBirthDateChange,
  onLike,
  onSave,
  onAddComment,
  onReactComment,
  onHashtagClick,
  onOpenAppeal,
  onUpdateBio,
  onUpdateProfile,
  onLogout,
  onDeleteAccount,
  onUpdateTimeLimit,
  personalizationEnabled = true,
  onTogglePersonalization,
  onResetPersonalization,
  onEditPost,
  onPublishScheduledNow,
  onDeletePost,
  onDeleteComment,
  onVotePoll,
  onOpenTerms,
  onOpenFeedbackModal,
  onRemoveFriend,
  onViewOtherUser,
  membershipEnabled = false,
  onToggleBlock,
  onUpdateLoginAlert,
  onRevokeSession,
  onRevokeOtherSessions,
  onUpdateUserSecurity,
  onOpenPlanPage,
  onOpenStudio,
  onTogglePinPost,
  onOpenHelp,
  savedFolders = [],
  onCreateSavedFolder,
  onRenameSavedFolder,
  onDeleteSavedFolder,
  onTogglePostInSavedFolder,
  onCreateFolderAndAddPost,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<"my_posts" | "scheduled" | "saved">(
    "my_posts"
  );
  const [savedFolderFilter, setSavedFolderFilter] = useState<string>(SAVED_FILTER_ALL);
  const [publishingPostId, setPublishingPostId] = useState<string | null>(null);
  const [isEditingBio, setIsEditingBio] = useState(false);
  const [bioInput, setBioInput] = useState(user.bio || "");
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isBirthChangeModalOpen, setIsBirthChangeModalOpen] = useState(false);

  // Friends Modal States
  const [isFriendsModalOpen, setIsFriendsModalOpen] = useState(false);
  const [friendSearchQuery, setFriendSearchQuery] = useState("");

  // Edit Profile Modal States
  const [isEditProfileModalOpen, setIsEditProfileModalOpen] = useState(false);
  const [editName, setEditName] = useState(user?.name || "");
  const [editUsername, setEditUsername] = useState(user?.username || "");
  const [editAvatar, setEditAvatar] = useState(user?.avatar || "");
  const [editBio, setEditBio] = useState(user?.bio || "");
  const [editBanner, setEditBanner] = useState(user?.banner || "");
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isUploadingBanner, setIsUploadingBanner] = useState(false);

  const isAdmin = checkIsAdmin(user);
  const canEditBanner = hasPlanTier(user, "pro");
  const safeUserBanner =
    canEditBanner &&
    user?.banner &&
    (user.banner.startsWith("https://") || user.banner.startsWith("http://") || user.banner.startsWith("data:image/"))
      ? user.banner
      : "";

  const handleOpenEditProfile = () => {
    setEditName(user?.name || "");
    setEditUsername(user?.username || "");
    setEditAvatar(user?.avatar || "");
    setEditBio(user?.bio || "");
    setEditBanner(user?.banner || "");
    setIsEditProfileModalOpen(true);
  };

  const handleAvatarFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setIsUploadingAvatar(true);
      const compressed = await compressImage(file, 400, 400, 0.85);
      setEditAvatar(compressed);
    } catch (err) {
      console.error("Avatar upload failed:", err);
      showToast("圖片讀取失敗，請重新選擇", "error");
    } finally {
      setIsUploadingAvatar(false);
      e.target.value = "";
    }
  };

  const handleBannerFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    saveImmediately = false
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!canEditBanner) {
      showToast("升級至 pro 或 max 方案即可自訂帳戶橫幅", "info");
      e.target.value = "";
      return;
    }
    try {
      setIsUploadingBanner(true);
      const compressed = await compressImage(file, 1000, 380, 0.78);
      if (compressed.length > 260000) {
        const smaller = await compressImage(file, 800, 300, 0.65);
        setEditBanner(smaller);
        if (saveImmediately && onUpdateProfile) {
          onUpdateProfile({
            name: user?.name || "",
            username: user?.username || "",
            avatar: user?.avatar || "",
            bio: user?.bio || "",
            banner: smaller,
          });
          showToast("帳戶橫幅已更新", "success");
        }
      } else {
        setEditBanner(compressed);
        if (saveImmediately && onUpdateProfile) {
          onUpdateProfile({
            name: user?.name || "",
            username: user?.username || "",
            avatar: user?.avatar || "",
            bio: user?.bio || "",
            banner: compressed,
          });
          showToast("帳戶橫幅已更新", "success");
        }
      }
    } catch (err) {
      console.error("Banner upload failed:", err);
      showToast("橫幅圖片讀取失敗，請重新選擇", "error");
    } finally {
      setIsUploadingBanner(false);
      e.target.value = "";
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) {
      showToast("顯示名稱不能為空！", "warning");
      return;
    }
    if (!editUsername.trim()) {
      showToast("用戶名不能為空！", "warning");
      return;
    }

    if (onUpdateProfile) {
      onUpdateProfile({
        name: editName.trim(),
        username: editUsername.trim().replace("@", ""),
        avatar: editAvatar.trim(),
        bio: editBio.trim(),
        ...(canEditBanner ? { banner: editBanner.trim() } : {}),
      });
    } else {
      onUpdateBio(editBio.trim());
    }

    setIsEditProfileModalOpen(false);
  };

  const handleSaveBio = () => {
    onUpdateBio(bioInput);
    setIsEditingBio(false);
  };

  const savedPostIdSet = new Set(savedPosts.map((p) => p.id));
  const assignedPostIds = new Set<string>();
  savedFolders.forEach((f) => {
    f.postIds.forEach((pid) => {
      if (savedPostIdSet.has(pid)) assignedPostIds.add(pid);
    });
  });
  const unsortedSavedCount = savedPosts.filter((p) => !assignedPostIds.has(p.id)).length;
  const filteredSavedPosts =
    savedFolderFilter === SAVED_FILTER_ALL
      ? savedPosts
      : savedFolderFilter === SAVED_FILTER_UNSORTED
      ? savedPosts.filter((p) => !assignedPostIds.has(p.id))
      : (() => {
          const targetFolder = savedFolders.find((f) => f.id === savedFolderFilter);
          if (!targetFolder) return savedPosts;
          return savedPosts.filter((p) => targetFolder.postIds.includes(p.id));
        })();

  const pinnedSet = new Set(user.pinnedPostIds || []);
  const orderedUserPosts = [...userPosts].sort((a, b) => {
    const aPinned = pinnedSet.has(a.id) ? 1 : 0;
    const bPinned = pinnedSet.has(b.id) ? 1 : 0;
    if (aPinned !== bPinned) return bPinned - aPinned;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
  const displayedPosts = activeSubTab === "my_posts" ? orderedUserPosts : filteredSavedPosts;

  const formatCountdown = (iso: string) => {
    const diffMs = new Date(iso).getTime() - Date.now();
    if (diffMs <= 0) return "即將發布";
    const totalMinutes = Math.ceil(diffMs / 60000);
    if (totalMinutes < 60) return `約 ${totalMinutes} 分鐘後發布`;
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    if (hours < 24) {
      return minutes > 0 ? `約 ${hours} 小時 ${minutes} 分後發布` : `約 ${hours} 小時後發布`;
    }
    const days = Math.floor(hours / 24);
    const remainHours = hours % 24;
    return remainHours > 0 ? `約 ${days} 天 ${remainHours} 小時後發布` : `約 ${days} 天後發布`;
  };

  const handlePublishNow = async (post: Post) => {
    const confirmed = await showConfirm({
      title: "立即發布貼文",
      message: "確定要取消排程並立刻發布這則貼文嗎？",
      confirmText: "立即發布",
      cancelText: "再想想",
    });
    if (!confirmed) return;
    setPublishingPostId(post.id);
    try {
      await onPublishScheduledNow?.(post.id);
    } finally {
      setPublishingPostId(null);
    }
  };

  const handleCancelScheduled = async (post: Post) => {
    const confirmed = await showConfirm({
      title: "取消排程並刪除貼文",
      message: "確定要取消這則排程貼文並刪除嗎？刪除後無法復原。",
      confirmText: "確定刪除",
      cancelText: "保留",
      tone: "danger",
    });
    if (!confirmed) return;
    onDeletePost?.(post.id);
    showToast("已取消排程並刪除貼文", "success");
  };

  return (
    <div className="w-full max-w-2xl mx-auto space-y-4 pt-1 pb-6 px-1 sm:px-0">
      {/* Profile Card */}
      {(() => {
        const theme = getResolvedProfileTheme(user);
        const frame = getResolvedAvatarFrame(user);
        const hasFrame = frame.id !== "default";
        const isMax = hasPlanTier(user, "max");
        const safeWebsite = isMax ? normalizeSafeOfficialHref(user.officialLinks?.website, "website") : null;
        const safeStore = isMax ? normalizeSafeOfficialHref(user.officialLinks?.store, "store") : null;
        const safeContact = isMax ? normalizeSafeOfficialHref(user.officialLinks?.contact, "contact") : null;
        return (
      <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-xs relative overflow-hidden">
        <div className={`h-24 sm:h-28 bg-gradient-to-r ${theme.bannerClass} -m-5 mb-0 relative border-b border-slate-100 overflow-hidden`}>
          {safeUserBanner && (
            <>
              <img
                src={safeUserBanner}
                alt="帳戶橫幅"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-black/20 pointer-events-none" />
            </>
          )}

          {/* Banner Edit Button (PRO / MAX only) */}
          {canEditBanner && (
            <label
              className="absolute top-3 left-3 z-10 px-2.5 py-1.5 bg-black/45 hover:bg-black/60 text-white rounded-full backdrop-blur-sm text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all shadow-sm whitespace-nowrap"
              title="修改帳戶橫幅"
            >
              <Camera className="w-3.5 h-3.5 shrink-0" />
              <span>{isUploadingBanner ? "處理中..." : "更換橫幅"}</span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleBannerFileUpload(e, true)}
                className="hidden"
              />
            </label>
          )}

          {/* Top-Right Settings Gear Icon Button */}
          <div className="absolute top-3 right-3 flex items-center gap-1.5 z-10">
            {onOpenStudio && (
              <button
                onClick={() => onOpenStudio("appearance")}
                className="p-2 bg-white/90 hover:bg-white text-slate-700 rounded-full shadow-sm backdrop-blur-sm transition-all cursor-pointer flex items-center gap-1 text-xs font-semibold"
                title="管理中心"
              >
                <BarChart3 className="w-4 h-4 text-emerald-600" />
                <span className="pr-1 hidden sm:inline text-slate-800">管理中心</span>
              </button>
            )}
            <button
              onClick={() => setIsSettingsModalOpen(true)}
              className="p-2 bg-white/90 hover:bg-white text-slate-700 rounded-full shadow-sm backdrop-blur-sm transition-all cursor-pointer flex items-center gap-1.5 text-xs font-semibold"
              title="帳號與個人設定"
            >
              <Settings className="w-4 h-4 text-slate-700" />
              <span className="pr-1 text-slate-800">設定</span>
            </button>
          </div>
        </div>

        <div className="relative pt-3 flex items-start justify-between">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="relative group shrink-0">
              {hasFrame ? (
                <div className={`p-[3px] rounded-[18px] shadow-md -mt-10 sm:-mt-12 ${frame.ringClass}`}>
                  <img
                    src={user?.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80"}
                    alt={user?.name || "User"}
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover ring-2 ring-white bg-white"
                  />
                </div>
              ) : (
                <img
                  src={user?.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80"}
                  alt={user?.name || "User"}
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover ring-4 ring-white shadow-md -mt-10 sm:-mt-12 bg-white"
                />
              )}
              <button
                onClick={handleOpenEditProfile}
                className="absolute -bottom-1 -right-1 bg-emerald-500 hover:bg-emerald-600 text-white p-1.5 rounded-full shadow-xs cursor-pointer transition-transform hover:scale-110 z-10"
                title="修改個人資料與大頭貼"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold text-slate-800 flex items-center gap-1.5 truncate">
                  {user.name}
                  {isAdmin && (
                    <Crown className="w-4 h-4 text-amber-500 fill-amber-400 shrink-0" title="ualbber 官方管理員" />
                  )}
                </h2>
                <TierBadge user={user} showCreatorTag showVerifiedDateInline />
              </div>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                {formatHandle(user.username)}
              </p>
            </div>
          </div>

          <button
            onClick={handleOpenEditProfile}
            className="px-3 py-1.5 bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200/80 hover:border-emerald-300 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1 shrink-0 ml-2"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">編輯資料</span>
          </button>
        </div>

        {/* Official CTA Buttons (MAX only) */}
        {(safeWebsite || safeStore || safeContact) && (
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            {safeWebsite && (
              <a
                href={safeWebsite}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs font-bold transition-colors"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{user.officialLinks?.websiteLabel || "官方網站"}</span>
                <ExternalLink className="w-3 h-3 opacity-70" />
              </a>
            )}
            {safeStore && (
              <a
                href={safeStore}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{user.officialLinks?.storeLabel || "官方商店"}</span>
                <ExternalLink className="w-3 h-3 opacity-70" />
              </a>
            )}
            {safeContact && (
              <a
                href={safeContact}
                target={safeContact.startsWith("http") ? "_blank" : undefined}
                rel={safeContact.startsWith("http") ? "noopener noreferrer nofollow" : undefined}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-bold transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{user.officialLinks?.contactLabel || "聯絡我們"}</span>
              </a>
            )}
          </div>
        )}

        {/* Bio Section */}
        <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-600">
          {isEditingBio ? (
            <div className="space-y-2">
              <textarea
                value={bioInput}
                onChange={(e) => setBioInput(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-400 resize-none"
                rows={2}
              />
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setIsEditingBio(false)}
                  className="px-3 py-1 text-slate-500 font-medium cursor-pointer"
                >
                  取消
                </button>
                <button
                  onClick={handleSaveBio}
                  className="px-3 py-1 bg-emerald-500 text-white font-bold rounded-lg cursor-pointer"
                >
                  儲存簡介
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between">
              <p>{user.bio || "點擊右側編輯個人簡介..."}</p>
              <button
                onClick={() => setIsEditingBio(true)}
                className="p-1 text-slate-400 hover:text-emerald-600 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Friends Shortcut Button */}
        <div className="mt-3 flex items-center justify-between gap-3 bg-slate-50 hover:bg-emerald-50/60 p-3 rounded-2xl border border-slate-100 hover:border-emerald-200 transition-all">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-8 h-8 rounded-xl bg-emerald-500 text-white flex items-center justify-center font-bold shadow-xs shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="text-xs font-bold text-slate-800 block">好友社群</span>
              <p className="text-[10px] text-slate-400 leading-snug">點擊查看或管理您的好友夥伴名單</p>
            </div>
          </div>
          <button
            onClick={() => setIsFriendsModalOpen(true)}
            className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span>{resolveFriendUsers(user.friends || [], allUsers).length} 好友</span>
          </button>
        </div>

        {/* Birthdate & Assurance banner */}
        <div className="mt-4 p-3 bg-emerald-50/80 rounded-2xl border border-emerald-200/80 text-xs text-emerald-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="whitespace-nowrap">
              出生日期：<strong className="font-bold">{user.birthDate || "未設定"}</strong>
            </span>
          </div>
          <span className="text-[10px] text-emerald-700 font-medium pl-6 sm:pl-0">年齡不影響任何服務體驗</span>
        </div>
      </div>
        );
      })()}

      {/* Sub Tabs: My Posts / Scheduled / Saved */}
      <div className="bg-white p-1.5 rounded-2xl border border-slate-100 flex items-center gap-1 shadow-xs">
        <button
          onClick={() => setActiveSubTab("my_posts")}
          className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            activeSubTab === "my_posts"
              ? "bg-emerald-500 text-white shadow-xs"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          <span>我的貼文</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
            activeSubTab === "my_posts" ? "bg-white/25 text-white" : "bg-slate-100 text-slate-600"
          }`}>
            {userPosts.length}
          </span>
        </button>

        <button
          onClick={() => setActiveSubTab("scheduled")}
          className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            activeSubTab === "scheduled"
              ? "bg-indigo-500 text-white shadow-xs"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          <CalendarClock className="w-3.5 h-3.5" />
          <span>已排程</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
            activeSubTab === "scheduled"
              ? "bg-white/25 text-white"
              : scheduledPosts.length > 0
              ? "bg-indigo-100 text-indigo-700"
              : "bg-slate-100 text-slate-500"
          }`}>
            {scheduledPosts.length}
          </span>
        </button>

        <button
          onClick={() => setActiveSubTab("saved")}
          className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            activeSubTab === "saved"
              ? "bg-emerald-500 text-white shadow-xs"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          <Bookmark className="w-3.5 h-3.5" />
          <span>儲存紀錄</span>
          <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
            activeSubTab === "saved" ? "bg-white/25 text-white" : "bg-slate-100 text-slate-600"
          }`}>
            {savedPosts.length}
          </span>
        </button>
      </div>

      {/* Feed List */}
      <div className="space-y-4">
        {activeSubTab === "scheduled" ? (
          scheduledPosts.length === 0 ? (
            <div className="bg-white p-10 rounded-3xl text-center border border-slate-100 text-slate-400 space-y-2">
              <div className="w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-500 flex items-center justify-center mx-auto">
                <CalendarClock className="w-5 h-5" />
              </div>
              <p className="text-xs font-bold text-slate-600">目前沒有已排程的貼文</p>
              <p className="text-[11px] text-slate-400">
                在發文頁面的「發布權限與排程設定」中設定時間，貼文就會集中列在這裡。
              </p>
            </div>
          ) : (
            scheduledPosts.map((post) => {
              const scheduleTime = post.scheduledAt || post.createdAt;
              const formattedDate = new Date(scheduleTime).toLocaleString("zh-TW", {
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
                hour: "2-digit",
                minute: "2-digit",
                hour12: false,
              });
              const visibility = post.visibility || (post.isPrivate ? "private" : "public");
              const visibilityLabel =
                visibility === "public" ? "公開" : visibility === "friends" ? "僅好友" : "僅限自己";
              const isPublishing = publishingPostId === post.id;

              return (
                <div
                  key={post.id}
                  className="bg-white rounded-3xl p-4 sm:p-5 border border-indigo-100 shadow-xs space-y-3.5"
                >
                  {/* Header: Scheduled timestamp & visibility */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-bold">
                        <CalendarClock className="w-3.5 h-3.5" />
                        <span>預計發布：{formattedDate}</span>
                      </span>
                      <span className="text-[11px] font-semibold text-slate-400">
                        {formatCountdown(scheduleTime)}
                      </span>
                    </div>

                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
                      {visibility === "public" ? (
                        <Globe className="w-3 h-3" />
                      ) : visibility === "friends" ? (
                        <Users className="w-3 h-3" />
                      ) : (
                        <Lock className="w-3 h-3" />
                      )}
                      <span>{visibilityLabel}</span>
                    </span>
                  </div>

                  {/* Content Preview */}
                  <div className="flex items-start gap-3">
                    <div className="flex-1 min-w-0 space-y-2">
                      {post.isPagePost && post.pageName && (
                        <p className="text-[11px] font-bold text-emerald-700">
                          粉專貼文 · {post.pageName}
                        </p>
                      )}
                      <p className="text-sm text-slate-800 whitespace-pre-line break-words line-clamp-4 leading-relaxed">
                        {post.content || (post.imageUrl ? "（圖片貼文）" : post.poll ? "（投票貼文）" : "（附件貼文）")}
                      </p>
                      {(post.poll || (post.attachments && post.attachments.length > 0)) && (
                        <div className="flex items-center gap-2 flex-wrap pt-0.5">
                          {post.poll && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                              <BarChart3 className="w-3 h-3" />
                              含投票 ({post.poll.options.length} 選項)
                            </span>
                          )}
                          {post.attachments && post.attachments.length > 0 && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                              <Paperclip className="w-3 h-3" />
                              {post.attachments.length} 個附件
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    {post.imageUrl && (
                      <img
                        src={post.imageUrl}
                        alt="排程貼文縮圖"
                        className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border border-slate-100 shrink-0"
                      />
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => handleCancelScheduled(post)}
                      className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>取消並刪除</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditPost?.(post.id)}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>編輯 / 改時間</span>
                    </button>
                    <button
                      type="button"
                      disabled={isPublishing}
                      onClick={() => handlePublishNow(post)}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold transition-colors shadow-xs cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{isPublishing ? "發布中..." : "立即發布"}</span>
                    </button>
                  </div>
                </div>
              );
            })
          )
        ) : (
          <>
            {activeSubTab === "saved" && onCreateSavedFolder && onRenameSavedFolder && onDeleteSavedFolder && (
              <SavedFoldersBar
                folders={savedFolders}
                totalSavedCount={savedPosts.length}
                unsortedCount={unsortedSavedCount}
                activeFilter={savedFolderFilter}
                onSelectFilter={setSavedFolderFilter}
                onCreateFolder={onCreateSavedFolder}
                onRenameFolder={onRenameSavedFolder}
                onDeleteFolder={onDeleteSavedFolder}
                getFolderCount={(folder) =>
                  folder.postIds.filter((pid) => savedPostIdSet.has(pid)).length
                }
              />
            )}

            {displayedPosts.length === 0 ? (
              <div className="bg-white p-8 rounded-3xl text-center border border-slate-100 text-slate-400 space-y-1">
                <p className="text-xs font-medium">
                  {activeSubTab === "my_posts"
                    ? "您尚未發布任何貼文"
                    : savedFolderFilter === SAVED_FILTER_ALL
                    ? "您尚未儲存任何貼文紀錄"
                    : savedFolderFilter === SAVED_FILTER_UNSORTED
                    ? "所有收藏都已整理進收藏夾囉！"
                    : "這個收藏夾目前還是空的"}
                </p>
              </div>
            ) : (
              displayedPosts.map((post) => (
                <div key={post.id} className="space-y-0">
                  {activeSubTab === "saved" && onTogglePostInSavedFolder && onCreateFolderAndAddPost && (
                    <SavedPostFolderChip
                      postId={post.id}
                      folders={savedFolders}
                      onTogglePostInFolder={onTogglePostInSavedFolder}
                      onCreateFolderAndAdd={onCreateFolderAndAddPost}
                    />
                  )}
                  <PostCard
                    post={post}
                    comments={(comments || []).filter((c) => c && String(c.postId).trim() === String(post.id).trim())}
                    userBirthDate={user.birthDate}
                    currentUserId={user.id}
                    currentUserObj={user}
                    currentUserIsAdmin={isAdmin}
                    allUsers={allUsers}
                    pages={pages}
                    onLike={onLike}
                    onSave={onSave}
                    onAddComment={onAddComment}
                    onReactComment={onReactComment}
                    onHashtagClick={onHashtagClick}
                    onOpenAppeal={onOpenAppeal}
                    onEditPost={onEditPost}
                    onDeletePost={onDeletePost}
                    onDeleteComment={onDeleteComment}
                    onVotePoll={onVotePoll}
                    isPinned={pinnedSet.has(post.id)}
                    onTogglePinPost={onTogglePinPost}
                    trafficSource="profile"
                  />
                </div>
              ))
            )}
          </>
        )}
      </div>

      <LegalFooter onOpenTerms={onOpenTerms} onOpenHelp={onOpenHelp} />

      {/* Full-Screen Account & Privacy Settings Page */}
      <AccountSettingsPage
        isOpen={isSettingsModalOpen}
        user={user}
        allUsers={allUsers}
        blockedUserIds={user.blockedUserIds || []}
        membershipEnabled={membershipEnabled}
        onClose={() => setIsSettingsModalOpen(false)}
        onUpdateProfile={onUpdateProfile}
        onUpdateBio={onUpdateBio}
        onUpdateTimeLimit={onUpdateTimeLimit}
        personalizationEnabled={personalizationEnabled}
        onTogglePersonalization={onTogglePersonalization}
        onResetPersonalization={onResetPersonalization}
        onToggleBlock={onToggleBlock}
        onUpdateLoginAlert={onUpdateLoginAlert}
        onRevokeSession={onRevokeSession}
        onRevokeOtherSessions={onRevokeOtherSessions}
        onUpdateUserSecurity={onUpdateUserSecurity}
        onOpenPlanPage={onOpenPlanPage}
        onOpenBirthDateChange={() => setIsBirthChangeModalOpen(true)}
        onOpenFeedbackModal={onOpenFeedbackModal}
        onLogout={onLogout}
        onDeleteAccount={onDeleteAccount}
      />

      {/* Birth Date Change Application Modal */}
      <BirthDateChangeModal
        isOpen={isBirthChangeModalOpen}
        currentBirthDate={user.birthDate}
        onClose={() => setIsBirthChangeModalOpen(false)}
        onSubmitChange={onRequestBirthDateChange}
      />
      {/* Modal: Edit Profile (Username & Avatar & Bio) */}
      {isEditProfileModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl p-5 shadow-2xl space-y-4 animate-scaleUp border border-slate-100 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-emerald-600" />
                編輯個人資料 (用戶名與大頭貼)
              </h3>
              <button
                onClick={() => setIsEditProfileModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4">
              {/* Custom Account Banner (PRO / MAX only) */}
              {canEditBanner && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-slate-700">
                      帳戶橫幅圖片（pro / max 專屬）
                    </label>
                    {editBanner && (
                      <button
                        type="button"
                        onClick={() => setEditBanner("")}
                        className="text-[11px] font-bold text-rose-500 hover:text-rose-600 cursor-pointer"
                      >
                        恢復預設橫幅
                      </button>
                    )}
                  </div>
                  <div className="relative h-24 rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 flex items-center justify-center">
                    {editBanner ? (
                      <img src={editBanner} alt="帳戶橫幅預覽" className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-[11px] text-slate-400">目前使用主題漸層橫幅</span>
                    )}
                    <label className="absolute bottom-2 right-2 px-3 py-1.5 bg-white/95 hover:bg-white text-slate-700 rounded-xl text-[11px] font-bold cursor-pointer shadow-sm border border-slate-200 flex items-center gap-1">
                      <Upload className="w-3 h-3" />
                      <span>{isUploadingBanner ? "處理中..." : "上傳橫幅"}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleBannerFileUpload(e, false)}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <input
                    type="text"
                    value={editBanner}
                    onChange={(e) => setEditBanner(e.target.value)}
                    placeholder="或貼上橫幅圖片網址 (https://...)"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                  />
                </div>
              )}

              {/* Avatar Preview & Selection */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">個人大頭貼</label>
                <div className="flex items-center gap-3">
                  <img
                    src={editAvatar || user.avatar}
                    alt="Avatar preview"
                    className="w-14 h-14 rounded-2xl object-cover ring-2 ring-emerald-400 shadow-xs shrink-0"
                  />
                  <div className="space-y-1.5 flex-1 min-w-0">
                    {/* File Upload Button */}
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-xl text-xs font-bold cursor-pointer transition-colors border border-emerald-200">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{isUploadingAvatar ? "上傳圖片中..." : "上傳本地照片"}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleAvatarFileUpload}
                        className="hidden"
                      />
                    </label>
                    <p className="text-[10px] text-slate-400">支援 JPG, PNG，自動進行高畫質壓縮</p>
                  </div>
                </div>

                {/* Preset Avatars Selection */}
                <div>
                  <span className="text-[11px] font-medium text-slate-500 block mb-1.5">或點擊選擇預設經典大頭貼：</span>
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {PRESET_AVATARS.map((url, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setEditAvatar(url)}
                        className={`w-9 h-9 rounded-xl overflow-hidden border-2 transition-all cursor-pointer shrink-0 ${
                          editAvatar === url ? "border-emerald-500 ring-2 ring-emerald-200 scale-105" : "border-slate-200 hover:border-slate-400"
                        }`}
                      >
                        <img src={url} alt={`Preset ${idx}`} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>

                {/* Custom Avatar URL Input */}
                <div>
                  <input
                    type="text"
                    value={editAvatar}
                    onChange={(e) => setEditAvatar(e.target.value)}
                    placeholder="或貼上圖片 URL (https://...)"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                  />
                </div>
              </div>

              {/* Display Name Input */}
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">顯示名稱</label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="輸入顯示名稱..."
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                    required
                  />
                </div>
              </div>

              {/* Username Input */}
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">帳號 Handle (用戶名)</label>
                <div className="relative flex items-center">
                  <span className="absolute left-3 text-xs font-bold text-slate-400">@</span>
                  <input
                    type="text"
                    value={editUsername}
                    onChange={(e) => setEditUsername(e.target.value)}
                    placeholder="ualbber_user"
                    className="w-full pl-7 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                    required
                  />
                </div>
              </div>

              {/* Bio Input */}
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">個人簡介</label>
                <textarea
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  rows={2}
                  placeholder="寫點關於你自己的介紹..."
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-400 resize-none"
                />
              </div>

              {/* Form Action Buttons */}
              <div className="flex gap-2 justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setIsEditProfileModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold rounded-xl cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold rounded-xl cursor-pointer shadow-xs"
                >
                  儲存變更
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Friends List Modal */}
      {isFriendsModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-3xl p-5 max-w-md w-full space-y-4 border border-slate-100 shadow-2xl relative animate-scaleUp max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center font-bold">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 text-sm">好友名單 ({resolveFriendUsers(user.friends || [], allUsers).length})</h3>
                  <p className="text-[10px] text-slate-400">您的社群好朋友清單</p>
                </div>
              </div>
              <button
                onClick={() => setIsFriendsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Search Input */}
            <div className="relative shrink-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={friendSearchQuery}
                onChange={(e) => setFriendSearchQuery(e.target.value)}
                placeholder="搜尋好友名稱或帳號..."
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-400"
              />
            </div>

            {/* Friends List Scrollable */}
            <div className="space-y-2 overflow-y-auto flex-1 pr-1">
              {(() => {
                const friendIds = user.friends || [];
                const friendList = resolveFriendUsers(friendIds, allUsers);
                const filtered = friendList.filter((f) => {
                  if (!friendSearchQuery.trim()) return true;
                  const q = friendSearchQuery.toLowerCase();
                  return (
                    f.name.toLowerCase().includes(q) ||
                    (f.username && f.username.toLowerCase().includes(q))
                  );
                });

                if (friendList.length === 0) {
                  return (
                    <div className="p-8 text-center text-slate-400 space-y-2">
                      <Users className="w-8 h-8 mx-auto text-slate-300 stroke-1" />
                      <p className="text-xs font-semibold text-slate-600">目前尚無好友</p>
                      <p className="text-[10px] text-slate-400">您可在貼文或點擊成員主頁發送好友邀請！</p>
                    </div>
                  );
                }

                if (filtered.length === 0) {
                  return (
                    <div className="p-6 text-center text-slate-400 text-xs">
                      找不到符合 "{friendSearchQuery}" 的好友
                    </div>
                  );
                }

                return filtered.map((friend) => (
                  <div
                    key={friend.id}
                    className="p-3 bg-slate-50/80 hover:bg-slate-100 rounded-2xl border border-slate-100 flex items-center justify-between gap-3 transition-all"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={friend.avatar}
                        alt={friend.name}
                        className="w-10 h-10 rounded-xl object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <h4 className="text-xs font-bold text-slate-800 truncate">{friend.name}</h4>
                        <p className="text-[10px] text-slate-400 font-medium">@{friend.username || "user"}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => {
                          setIsFriendsModalOpen(false);
                          onViewOtherUser?.(friend.id);
                        }}
                        className="p-1.5 bg-white hover:bg-emerald-50 text-emerald-600 rounded-xl border border-slate-200 hover:border-emerald-200 transition-colors cursor-pointer text-[11px] font-bold flex items-center gap-1"
                        title="查看主頁"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>主頁</span>
                      </button>

                      <button
                        onClick={async () => {
                          const confirmed = await showConfirm({
                            title: "解除好友關係",
                            message: `確定要解除與 ${friend.name} 的好友關係嗎？`,
                            confirmText: "解除好友",
                            cancelText: "取消",
                            tone: "danger",
                          });
                          if (confirmed) {
                            onRemoveFriend?.(friend.id);
                          }
                        }}
                        className="p-1.5 bg-white hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-xl border border-slate-200 hover:border-rose-200 transition-colors cursor-pointer"
                        title="解除好友"
                      >
                        <UserX className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ));
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
