import React, { useEffect, useState } from "react";
import { User, Post, Comment, ReactionType, AttachmentItem } from "../types";
import { fetchUserFromFirestore } from "../services/firestoreService";
import { checkIsAdmin, checkIsFriend } from "../utils";
import { showConfirm } from "../lib/appDialog";
import { PostCard } from "./PostCard";
import { LoadingSpinner } from "./LoadingSpinner";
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
  const targetUserPublicPosts = posts.filter((p) => {
    if (p.authorId !== resolvedTargetUserId) return false;
    // Private posts are ONLY visible to the author.
    if (p.isPrivate) return false;
    // Hide posts when account is suspended
    if (isTargetSuspended) return false;
    return true;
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
      <div className="bg-slate-50 w-full h-full sm:h-auto sm:max-h-[92vh] sm:max-w-lg sm:rounded-3xl border-0 shadow-none sm:shadow-2xl overflow-hidden flex flex-col relative">
        {/* Header Bar */}
        <div className="px-4 py-3 bg-white/90 backdrop-blur-md flex items-center justify-between shrink-0 z-20 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold text-slate-800 tracking-wide">個人主頁</span>
            {isTargetAdmin && (
              <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 border border-amber-200">
                <Crown className="w-3 h-3 text-amber-600 fill-amber-500" />
                官方管理員
              </span>
            )}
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
                  className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                >
                  <UserX className="w-4 h-4 text-slate-500" />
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
        <div className="p-4 space-y-4 overflow-y-auto flex-1">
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
          <div className="bg-white rounded-2xl p-5 relative overflow-hidden shadow-xs">
            <div className="h-20 bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 -m-5 mb-0 relative" />

            <div className="relative pt-2 flex items-start justify-between">
              <div className="flex items-center gap-3.5 min-w-0">
                {(() => {
                  const isTargetPlus = Boolean(
                    profileUser?.isPlus ||
                      allUsers.find((u) => u.id === targetUserId)?.isPlus
                  );
                  const avatarSrc =
                    profileUser?.avatar ||
                    "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80";
                  return (
                    <>
                      {isTargetPlus ? (
                        <div className="p-[3px] rounded-[18px] bg-gradient-to-tr from-emerald-300 via-teal-300 to-emerald-400 shadow-md -mt-10 shrink-0">
                          <img
                            src={avatarSrc}
                            alt={profileUser?.name || "用戶大頭貼"}
                            className="w-16 h-16 rounded-2xl object-cover ring-2 ring-white bg-white"
                          />
                        </div>
                      ) : (
                        <img
                          src={avatarSrc}
                          alt={profileUser?.name || "用戶大頭貼"}
                          className="w-16 h-16 rounded-2xl object-cover shrink-0 ring-4 ring-white shadow-md -mt-10"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <h3 className="text-base font-bold text-slate-800 flex items-center gap-1.5 truncate flex-wrap">
                          <span>{profileUser?.name || "ualbber 會員"}</span>
                          {isTargetAdmin ? (
                            <Crown className="w-4 h-4 text-amber-500 fill-amber-400 shrink-0" />
                          ) : (
                            <Sparkles className="w-4 h-4 text-emerald-500 fill-emerald-500 shrink-0" />
                          )}
                          {isTargetPlus && (
                            <span className="bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full shadow-2xs shrink-0">
                              PLUS
                            </span>
                          )}
                        </h3>
                        {profileUser?.username && (
                          <p className="text-xs text-slate-400 mt-0.5 font-medium">
                            @{profileUser.username}
                          </p>
                        )}
                      </div>
                    </>
                  );
                })()}
              </div>

              {/* Main Action Button: Friend Request */}
              {!isSelf && (
                <div className="shrink-0">
                  {isFriend ? (
                    <button
                      onClick={handleFriendAction}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 bg-teal-50 text-teal-700 hover:bg-rose-50 hover:text-rose-600 transition-all cursor-pointer group"
                      title="點擊解除好友"
                    >
                      <UserCheck2 className="w-3.5 h-3.5 text-teal-600 group-hover:hidden" />
                      <UserX className="w-3.5 h-3.5 text-rose-500 hidden group-hover:inline" />
                      <span className="group-hover:hidden">已是好友</span>
                      <span className="hidden group-hover:inline">解除好友</span>
                    </button>
                  ) : isPendingSent ? (
                    <button
                      onClick={handleFriendAction}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100 transition-all cursor-pointer"
                      title="點擊取消邀請"
                    >
                      <Clock className="w-3.5 h-3.5 text-amber-600 animate-spin" />
                      <span>已發送邀請</span>
                    </button>
                  ) : isPendingReceived ? (
                    <div className="px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-indigo-600" />
                      <span>請至通知處理</span>
                    </div>
                  ) : (
                    <button
                      onClick={handleFriendAction}
                      className="px-4 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-600 text-white shadow-xs transition-all cursor-pointer active:scale-95"
                      title="發送好友邀請"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>加為好友</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Bio */}
            <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-600">
              <p className="leading-relaxed">
                {profileUser?.bio || "這個使用者很神秘，尚未寫下任何簡介"}
              </p>
            </div>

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
