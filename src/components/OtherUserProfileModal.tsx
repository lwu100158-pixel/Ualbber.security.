import React, { useEffect, useState } from "react";
import { User, Post, Comment, ReactionType, AttachmentItem } from "../types";
import { fetchUserFromFirestore } from "../services/firestoreService";
import { checkIsAdmin, checkIsFriend } from "../utils";
import { showConfirm } from "../lib/appDialog";
import { PostCard } from "./PostCard";
import { LoadingSpinner } from "./LoadingSpinner";
import { TierBadge } from "./TierBadge";
import {
  getResolvedAvatarFrame,
  getResolvedProfileTheme,
  hasPlanTier,
  normalizeSafeOfficialHref,
} from "../lib/planConfig";
import { ExternalLink, Globe, Send } from "lucide-react";
import {
  X,
  Sparkles,
  ShieldCheck,
  UserCheck,
  UserX,
  Flag,
  Calendar,
  Lock,
  Crown,
  UserPlus,
  UserCheck2,
  Clock,
  Users,
  MoreVertical,
  AlertOctagon,
} from "lucide-react";

interface OtherUserProfileModalProps {
  targetUserId: string;
  currentUserId: string;
  currentUser?: User;
  currentUserIsAdmin?: boolean;
  userBirthDate?: string | null;
  posts: Post[];
  comments: Comment[];
  blockedUserIds?: string[];
  onClose: () => void;
  onLike: (postId: string, reaction?: ReactionType) => void;
  onSave: (postId: string) => void;
  onAddComment: (postId: string, content: string, parentCommentId?: string, attachments?: AttachmentItem[]) => void;
  onReactComment?: (commentId: string, reaction?: ReactionType) => void;
  onHashtagClick: (hashtag: string) => void;
  onOpenAppeal: (post: Post) => void;
  onToggleBlock: (userId: string) => void;
  onOpenReport: (user: any, post?: Post) => void;
  onSendFriendRequest?: (targetUserId: string) => void;
  onCancelFriendRequest?: (targetUserId: string) => void;
  onRemoveFriend?: (targetUserId: string) => void;
  onEditPost?: (postId: string, newContent: string, newImageUrl?: string) => void;
  onDeletePost?: (postId: string) => void;
  onDeleteComment?: (commentId: string) => void;
  allUsers?: User[];
}

export const OtherUserProfileModal: React.FC<OtherUserProfileModalProps> = ({
  targetUserId,
  currentUserId,
  currentUser,
  currentUserIsAdmin = false,
  userBirthDate,
  posts,
  comments,
  blockedUserIds = [],
  allUsers = [],
  onClose,
  onLike,
  onSave,
  onAddComment,
  onReactComment,
  onHashtagClick,
  onOpenAppeal,
  onToggleBlock,
  onOpenReport,
  onSendFriendRequest,
  onCancelFriendRequest,
  onRemoveFriend,
  onEditPost,
  onDeletePost,
  onDeleteComment,
}) => {
  const [profileUser, setProfileUser] = useState<Partial<User> | null>(null);
  const [loading, setLoading] = useState(true);
  const [isNotFound, setIsNotFound] = useState(false);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const [optimisticSent, setOptimisticSent] = useState<boolean | null>(null);

  const normalizedTarget = targetUserId.trim().replace(/^@+/, "").toLowerCase();
  const matchedKnownUser = allUsers.find(
    (u) =>
      u.id === targetUserId ||
      (u.username && u.username.replace(/^@+/, "").trim().toLowerCase() === normalizedTarget)
  );
  const resolvedTargetUserId = matchedKnownUser?.id || targetUserId;

  const isBlocked =
    blockedUserIds.includes(resolvedTargetUserId) ||
    Boolean(currentUser?.blockedUserIds?.includes(resolvedTargetUserId)) ||
    Boolean(profileUser?.blockedUserIds?.includes(currentUserId));

  useEffect(() => {
    let isMounted = true;
    async function loadUser() {
      setLoading(true);
      setIsNotFound(false);

      // Fetch full user object from Firestore using resolved ID
      const dbUser = await fetchUserFromFirestore(resolvedTargetUserId);
      if (isMounted) {
        if (dbUser) {
          setProfileUser(dbUser);
          setIsNotFound(false);
        } else if (matchedKnownUser) {
          setProfileUser(matchedKnownUser);
          setIsNotFound(false);
        } else {
          setProfileUser(null);
          setIsNotFound(true);
        }
        setLoading(false);
      }
    }

    loadUser();
    return () => {
      isMounted = false;
    };
  }, [resolvedTargetUserId, matchedKnownUser?.id]);

  // Check if target user is suspended / banned
  const isTargetSuspended = Boolean(
    profileUser?.isBanned ||
    (profileUser?.bannedUntil && new Date(profileUser.bannedUntil).getTime() > Date.now()) ||
    allUsers.some((u) => u.id === resolvedTargetUserId && (u.isBanned || (u.bannedUntil && new Date(u.bannedUntil).getTime() > Date.now())))
  );

  // Filter public posts created by this user ONLY (hide private posts, and hide posts if user is currently suspended)
  const pinnedIdSet = new Set(profileUser?.pinnedPostIds || []);
  const targetUserPublicPosts = posts
    .filter((p) => {
      if (p.authorId !== resolvedTargetUserId) return false;
      // Private posts are ONLY visible to the author.
      if (p.isPrivate) return false;
      // Hide posts when account is suspended
      if (isTargetSuspended) return false;
      return true;
    })
    .sort((a, b) => {
      const aPinned = pinnedIdSet.has(a.id) ? 1 : 0;
      const bPinned = pinnedIdSet.has(b.id) ? 1 : 0;
      if (aPinned !== bPinned) return bPinned - aPinned;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  const isTargetAdmin = checkIsAdmin(profileUser);

  const isSelf = currentUserId === resolvedTargetUserId;
  const isFriend = checkIsFriend(currentUser, resolvedTargetUserId);
  const rawPendingSent = currentUser?.sentFriendRequests?.includes(resolvedTargetUserId);
  const isPendingSent = optimisticSent !== null ? optimisticSent : rawPendingSent;
  const isPendingReceived = currentUser?.receivedFriendRequests?.includes(resolvedTargetUserId);

  const handleFriendAction = async () => {
    if (isFriend) {
      const confirmed = await showConfirm({
        title: "解除好友關係",
        message: "確定要解除好友嗎？解除後將無法直接互傳私人動態。",
        confirmText: "解除好友",
        cancelText: "取消",
        tone: "danger",
      });
      if (confirmed) {
        onRemoveFriend?.(targetUserId);
        setOptimisticSent(false);
      }
    } else if (isPendingSent) {
      onCancelFriendRequest?.(targetUserId);
      setOptimisticSent(false);
    } else {
      onSendFriendRequest?.(targetUserId);
      setOptimisticSent(true);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-md flex items-center justify-center p-0 sm:p-4 animate-fadeIn overflow-hidden">
      <div className="bg-slate-50 w-full h-[100dvh] sm:h-auto sm:max-h-[92vh] sm:max-w-lg sm:rounded-3xl border-0 shadow-none sm:shadow-2xl overflow-hidden flex flex-col relative">
        {/* Header Bar */}
        <div className="px-4 py-3 bg-white/90 backdrop-blur-md flex items-center justify-between shrink-0 z-20 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold text-slate-800 tracking-wide">個人主頁</span>
          </div>

          <div className="flex items-center gap-1 relative">
            {!isSelf && !isNotFound && !loading && (
              <button
                onClick={() => setIsMoreMenuOpen(!isMoreMenuOpen)}
                className="p-2 rounded-full text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                title="更多選項"
              >
                <MoreVertical className="w-5 h-5" />
              </button>
            )}

            <button
              onClick={onClose}
              className="p-2 rounded-full text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              title="關閉主頁"
            >
              <X className="w-5 h-5" />
            </button>

            {/* 3-Dots Dropdown Menu for Block & Report */}
            {isMoreMenuOpen && !isNotFound && (
              <div
                className="absolute right-0 top-10 w-44 bg-white rounded-2xl shadow-xl border border-slate-100 py-1.5 z-50 animate-scaleUp"
                onClick={() => setIsMoreMenuOpen(false)}
              >
                <button
                  onClick={() => {
                    onToggleBlock(resolvedTargetUserId);
                  }}
                  className={`w-full px-3.5 py-2 text-left text-xs font-semibold flex items-center gap-2.5 cursor-pointer ${
                    isBlocked
                      ? "text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                      : "text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  }`}
                >
                  <UserX
                    className={`w-4 h-4 ${
                      isBlocked
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                    }`}
                  />
                  <span>{isBlocked ? "解除封鎖" : "封鎖此使用者"}</span>
                </button>

                {!checkIsAdmin(profileUser || { id: resolvedTargetUserId }) &&
                  !resolvedTargetUserId.startsWith("page_") && (
                    <button
                      onClick={() => {
                        onOpenReport({
                          id: resolvedTargetUserId,
                          name: profileUser?.name || "ualbber 會員",
                          avatar: profileUser?.avatar,
                          handle: profileUser?.username ? `@${profileUser.username}` : "",
                          email: profileUser?.email,
                          isAdmin: profileUser?.isAdmin,
                        });
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 cursor-pointer"
                    >
                      <Flag className="w-4 h-4 text-rose-500" />
                      <span>檢舉使用者</span>
                    </button>
                  )}
              </div>
            )}
          </div>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-4 pb-16 sm:pb-6 space-y-4 overflow-y-auto overscroll-contain flex-1 min-h-0">
          {!loading && isNotFound ? (
            <div className="bg-white rounded-2xl p-8 text-center shadow-xs space-y-3 my-8">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
                <UserX className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-800">找不到此使用者</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  這個帳號可能已被永久刪除或不存在，無法檢視個人主頁。
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="mt-2 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer transition-colors"
              >
                關閉視窗
              </button>
            </div>
          ) : (
          <>
          {/* User Banner & Avatar Card */}
          {(() => {
            const effectiveProfile = {
              ...allUsers.find((u) => u.id === resolvedTargetUserId),
              ...profileUser,
            };
            const theme = getResolvedProfileTheme(effectiveProfile);
            const frame = getResolvedAvatarFrame(effectiveProfile);
            const hasFrame = frame.id !== "default";
            const isMax = hasPlanTier(effectiveProfile, "max");
            const safeWebsite = isMax ? normalizeSafeOfficialHref(effectiveProfile?.officialLinks?.website, "website") : null;
            const safeStore = isMax ? normalizeSafeOfficialHref(effectiveProfile?.officialLinks?.store, "store") : null;
            const safeContact = isMax ? normalizeSafeOfficialHref(effectiveProfile?.officialLinks?.contact, "contact") : null;
            const avatarSrc =
              effectiveProfile?.avatar ||
              "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80";

            return (
          <div className="bg-white rounded-2xl p-5 relative overflow-hidden shadow-xs">
            <div className={`h-24 bg-gradient-to-r ${theme.bannerClass} -m-5 mb-0 relative border-b border-slate-100 overflow-hidden`}>
              {hasPlanTier(effectiveProfile, "pro") &&
                effectiveProfile?.banner &&
                (effectiveProfile.banner.startsWith("https://") ||
                  effectiveProfile.banner.startsWith("http://") ||
                  effectiveProfile.banner.startsWith("data:image/")) && (
                  <img
                    src={effectiveProfile.banner}
                    alt={`${effectiveProfile?.name || "用戶"} 的橫幅`}
                    className="w-full h-full object-cover"
                  />
                )}
            </div>

            <div className="relative pt-2.5 flex items-start justify-between gap-3 mb-2.5 z-10">
              {hasFrame ? (
                <div className={`p-[3px] rounded-[18px] shadow-md -mt-12 shrink-0 ${frame.ringClass}`}>
                  <img
                    src={avatarSrc}
                    alt={effectiveProfile?.name || "用戶大頭貼"}
                    className="w-16 h-16 rounded-2xl object-cover ring-2 ring-white bg-white"
                  />
                </div>
              ) : (
                <img
                  src={avatarSrc}
                  alt={effectiveProfile?.name || "用戶大頭貼"}
                  className="w-16 h-16 rounded-2xl object-cover shrink-0 ring-4 ring-white shadow-md -mt-12 bg-white"
                />
              )}

              {/* Main Action Button: Friend Request */}
              {!isSelf && (
                <div className="shrink-0">
                  {isFriend ? (
                    <button
                      onClick={handleFriendAction}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 bg-teal-50 text-teal-700 hover:bg-rose-50 hover:text-rose-600 transition-all cursor-pointer group whitespace-nowrap"
                      title="點擊解除好友"
                    >
                      <UserCheck2 className="w-3.5 h-3.5 text-teal-600 group-hover:hidden shrink-0" />
                      <UserX className="w-3.5 h-3.5 text-rose-500 hidden group-hover:inline shrink-0" />
                      <span className="group-hover:hidden">已是好友</span>
                      <span className="hidden group-hover:inline">解除好友</span>
                    </button>
                  ) : isPendingSent ? (
                    <button
                      onClick={handleFriendAction}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 transition-all cursor-pointer whitespace-nowrap"
                      title="點擊取消邀請"
                    >
                      <Clock className="w-3.5 h-3.5 text-amber-600 animate-spin shrink-0" />
                      <span>已發送邀請</span>
                    </button>
                  ) : isPendingReceived ? (
                    <div className="px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 flex items-center gap-1.5 whitespace-nowrap">
                      <Users className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      <span>請至通知處理</span>
                    </div>
                  ) : (
                    <button
                      onClick={handleFriendAction}
                      className="px-4 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-600 text-white shadow-xs transition-all cursor-pointer active:scale-95 whitespace-nowrap"
                      title="發送好友邀請"
                    >
                      <UserPlus className="w-3.5 h-3.5 shrink-0" />
                      <span>加為好友</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="text-base font-bold text-slate-800 break-words leading-snug">
                  {effectiveProfile?.name || "ualbber 會員"}
                </h3>
                {isTargetAdmin && (
                  <Crown className="w-4 h-4 text-amber-500 fill-amber-400 shrink-0" title="ualbber 官方管理員" />
                )}
              </div>
              {effectiveProfile?.username && (
                <p className="text-xs text-slate-400 font-medium">
                  @{effectiveProfile.username}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <TierBadge user={effectiveProfile} showCreatorTag showVerifiedDateInline />
              </div>
            </div>

            {/* Bio */}
            <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-600">
              <p className="leading-relaxed">
                {profileUser?.bio || "這個使用者很神秘，尚未寫下任何簡介"}
              </p>
            </div>

            {/* Official CTA Buttons (MAX only) */}
            {(safeWebsite || safeStore || safeContact) && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {safeWebsite && (
                  <a
                    href={safeWebsite}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs font-bold transition-colors"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>{effectiveProfile?.officialLinks?.websiteLabel || "官方網站"}</span>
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
                    <span>{effectiveProfile?.officialLinks?.storeLabel || "官方商店"}</span>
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
                    <span>{effectiveProfile?.officialLinks?.contactLabel || "聯絡我們"}</span>
                  </a>
                )}
              </div>
            )}

            {/* Registration Date if present */}
            {profileUser?.registeredAt && (
              <div className="mt-3 pt-2 text-[11px] text-slate-400 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span>
                  註冊時間：
                  {new Date(profileUser.registeredAt).toLocaleDateString()}
                </span>
              </div>
            )}
          </div>
            );
          })()}

          {/* User Posts Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h4 className="text-xs font-bold text-slate-700">
                {profileUser?.name || "用戶"} 發布的公開貼文 ({targetUserPublicPosts.length})
              </h4>
              <span className="text-[10px] text-slate-400 flex items-center gap-1">
                <Lock className="w-3 h-3 text-slate-400" />
                私人貼文已隱藏
              </span>
            </div>

            {loading ? (
              <div className="bg-white p-6 rounded-2xl flex items-center justify-center">
                <LoadingSpinner message="載入個人主頁中..." />
              </div>
            ) : targetUserPublicPosts.length === 0 ? (
              <div className="bg-white p-8 rounded-2xl text-center space-y-1">
                {isTargetSuspended ? (
                  <p className="text-xs font-medium text-rose-600 flex items-center justify-center gap-1.5">
                    <AlertOctagon className="w-4 h-4 shrink-0" />
                    <span>此帳號目前處於停權處分中，貼文已暫時隱藏，於復權後自動恢復顯示。</span>
                  </p>
                ) : (
                  <p className="text-xs font-medium text-slate-500">該使用者目前沒有任何公開貼文</p>
                )}
              </div>
            ) : (
              targetUserPublicPosts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  comments={(comments || []).filter((c) => c && String(c.postId).trim() === String(post.id).trim())}
                  userBirthDate={userBirthDate}
                  currentUserId={currentUserId}
                  currentUserIsAdmin={currentUserIsAdmin}
                  blockedUserIds={blockedUserIds}
                  allUsers={allUsers}
                  onLike={onLike}
                  onSave={onSave}
                  onAddComment={onAddComment}
                  onReactComment={onReactComment}
                  onHashtagClick={onHashtagClick}
                  onOpenAppeal={onOpenAppeal}
                  onToggleBlock={onToggleBlock}
                  onOpenReport={onOpenReport}
                  onEditPost={onEditPost}
                  onDeletePost={onDeletePost}
                  onDeleteComment={onDeleteComment}
                />
              ))
            )}
          </div>
          </>
          )}
        </div>
      </div>
    </div>
  );
};
