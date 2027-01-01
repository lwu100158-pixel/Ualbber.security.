import React, { useState } from "react";
import {
  Sparkles,
  Crown,
  Trophy,
  Video,
  Plus,
  Settings,
  Users,
  Search,
  Tag,
  CheckCircle2,
  BadgeCheck,
  CalendarCheck,
  Clock,
  Lock,
  ChevronRight,
  Shield,
  ArrowRight,
  Heart,
  MessageCircle,
  Share2,
  Bookmark,
  FileText,
  AlertCircle,
  Star,
  Check,
  Layers,
  Flame,
  Edit3,
  Rocket,
} from "lucide-react";
import { FanPage, User, Post, Comment, ReactionType, AttachmentItem } from "../types";
import { formatHandle, checkIsAdmin } from "../utils";
import { PostCard } from "./PostCard";

interface PagesPageProps {
  currentUser: User;
  pages: FanPage[];
  allUsers: User[];
  posts: Post[];
  comments?: Comment[];
  initialSelectedPageId?: string | null;
  onOpenApplyModal?: () => void;
  onOpenCreatePage?: () => void;
  onOpenPageSettings?: (page: FanPage) => void;
  onOpenSettings?: (page: FanPage) => void;
  onToggleFollowPage?: (pageId: string) => Promise<void>;
  onToggleFollow?: (pageId: string) => Promise<void>;
  onCheckInPage?: (pageId: string) => Promise<void>;
  onCheckIn?: (pageId: string) => Promise<void>;
  onUpdatePage?: (page: FanPage) => Promise<void>;
  onDeletePage?: (pageId: string) => Promise<void>;
  onLikePost: (postId: string, reaction?: ReactionType) => void;
  onSavePost: (postId: string) => void;
  onAddComment: (postId: string, content: string, asPageId?: string, parentCommentId?: string, attachments?: AttachmentItem[]) => void;
  onReactComment?: (commentId: string, reaction?: ReactionType) => void;
  onDeleteComment?: (commentId: string, postId?: string) => void;
  onOpenCreatePost: (asPageId?: string) => void;
  onOpenUserProfile?: (userId: string) => void;
  onViewUserProfile?: (userId: string) => void;
  onOpenDeletePost?: (postId: string) => void;
  onDeletePost?: (postId: string) => void;
  onOpenReportPost?: (post: Post) => void;
  onOpenReport?: (user: any, post?: Post) => void;
  onHashtagClick?: (hashtag: string) => void;
  onOpenAppeal?: (post: Post) => void;
  onToggleBlockUser?: (userId: string) => void;
  onEditPost?: ((post: Post) => void) | ((postId: string) => void);
  onVotePoll?: (postId: string, optionId: string) => void;
}

export const PagesPage: React.FC<PagesPageProps> = ({
  currentUser,
  pages = [],
  allUsers = [],
  posts = [],
  comments = [],
  initialSelectedPageId = null,
  onOpenApplyModal,
  onOpenCreatePage,
  onOpenPageSettings,
  onOpenSettings,
  onToggleFollowPage,
  onToggleFollow,
  onCheckInPage,
  onCheckIn,
  onLikePost,
  onSavePost,
  onAddComment,
  onReactComment,
  onDeleteComment,
  onOpenCreatePost,
  onOpenUserProfile,
  onViewUserProfile,
  onOpenDeletePost,
  onDeletePost,
  onOpenReportPost,
  onOpenReport,
  onHashtagClick,
  onOpenAppeal,
  onToggleBlockUser,
  onEditPost,
  onVotePoll,
}) => {
  const handleOpenApply = onOpenApplyModal || onOpenCreatePage || (() => {});
  const handleOpenSettings = onOpenPageSettings || onOpenSettings || (() => {});
  const handleToggleFollow = onToggleFollowPage || onToggleFollow || (async () => {});
  const handleCheckIn = onCheckInPage || onCheckIn || (async () => {});
  const handleViewProfile = onViewUserProfile || onOpenUserProfile || (() => {});
  const handleDelete = onDeletePost || onOpenDeletePost;
  const [activeTab, setActiveTab] = useState<"my_pages" | "explore" | "fanclub">("explore");
  const [selectedPageId, setSelectedPageId] = useState<string | null>(initialSelectedPageId || null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTag, setSelectedTag] = useState<string | null>(null);

  React.useEffect(() => {
    if (initialSelectedPageId) {
      setSelectedPageId(initialSelectedPageId);
    }
  }, [initialSelectedPageId]);

  // Filter approved pages
  const approvedPages = pages.filter((p) => p.status === "approved");
  
  // My pages (owner, name matching, or member)
  const myPages = pages.filter((p) => {
    if (p.ownerId === currentUser.id) return true;
    if (p.ownerName && currentUser.name && p.ownerName === currentUser.name) return true;
    return p.members?.some((m) => m.userId === currentUser.id);
  });

  // Check if user has already created or applied for a page
  const hasAppliedOrOwnedPage =
    myPages.length > 0 ||
    pages.some(
      (p) =>
        p.ownerId === currentUser.id ||
        (p.ownerName && currentUser.name && p.ownerName === currentUser.name) ||
        p.members?.some((m) => m.userId === currentUser.id)
    ) ||
    (typeof window !== "undefined" &&
      localStorage.getItem("ualbber_has_page_" + currentUser.id) === "true");

  const selectedPage = pages.find((p) => p.id === selectedPageId);

  // Check if current user is following a page
  const isFollowingPage = (page: FanPage) => {
    return page.followers?.some((f) => f.userId === currentUser.id);
  };

  // Get follow duration in days
  const getFollowDays = (page: FanPage) => {
    const follower = page.followers?.find((f) => f.userId === currentUser.id);
    if (!follower) return 0;
    const diffMs = Date.now() - new Date(follower.followedAt).getTime();
    return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
  };

  // Check in logic
  const todayStr = new Date().toISOString().split("T")[0];
  const getUserCheckIns = (page: FanPage) => {
    return page.checkIns?.[currentUser.id] || [];
  };
  const hasCheckedInToday = (page: FanPage) => {
    const records = getUserCheckIns(page);
    return records.includes(todayStr);
  };

  // Is user qualified for Fan Club?
  const isFanClubMember = (page: FanPage) => {
    if (!page.fanClubSettings?.enabled) return false;
    // Owner & team members are always fan club members
    if (page.ownerId === currentUser.id || page.members?.some((m) => m.userId === currentUser.id)) {
      return true;
    }
    if (!isFollowingPage(page)) return false;
    
    const followDays = getFollowDays(page);
    if (followDays < (page.fanClubSettings.minFollowDays || 10)) {
      return false;
    }
    if (page.fanClubSettings.requireCheckIn) {
      const checkInCount = getUserCheckIns(page).length;
      if (checkInCount < (page.fanClubSettings.minCheckInDays || 1)) {
        return false;
      }
    }
    return true;
  };

  // All tags collected
  const allTags = Array.from(
    new Set(approvedPages.flatMap((p) => p.tags || []))
  );

  // Filter explore pages
  const filteredExplorePages = approvedPages.filter((p) => {
    const matchesSearch =
      !searchQuery.trim() ||
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.handle.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.bio.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesTag = !selectedTag || p.tags?.includes(selectedTag);
    return matchesSearch && matchesTag;
  });

  // Filter posts for page view
  const pagePosts = selectedPage
    ? posts.filter((post) => post.pageId === selectedPage.id)
    : [];

  return (
    <div id="pages-container" className="max-w-2xl mx-auto px-4 py-4 pb-24 space-y-5 animate-fadeIn">
      {/* Creator Top Program Banner - Only show if user has NOT applied or created a page, and is NOT viewing a page detail */}
      {!selectedPage && !hasAppliedOrOwnedPage && (
        <div className="bg-linear-to-tr from-emerald-600 via-teal-600 to-cyan-600 rounded-3xl p-5 text-white shadow-xl relative overflow-hidden">
          <div className="absolute -right-6 -bottom-6 w-32 h-32 bg-white/10 rounded-full blur-xl pointer-events-none" />
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-[11px] font-bold tracking-wide">
                <Sparkles className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />
                UALBBER CREATOR 福利中心
              </div>
              <h1 className="text-xl font-black tracking-tight">
                粉絲專頁與創作者俱樂部
              </h1>
              <p className="text-emerald-50 text-xs max-w-md">
                建立專屬官方粉專，與追蹤者分享精采內容，開啟互動交流與專屬粉絲空間！
              </p>
            </div>

            <button
              id="open-apply-page-btn"
              type="button"
              onClick={handleOpenApply}
              className="px-4 py-2.5 rounded-2xl bg-white dark:bg-white/95 hover:bg-emerald-50 dark:hover:bg-white text-emerald-700 dark:text-emerald-800 text-xs font-black shadow-md transition-all cursor-pointer shrink-0 flex items-center justify-center gap-1.5 active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>申請建立粉專</span>
            </button>
          </div>
        </div>
      )}

      {/* If a page is selected, show page detail view */}
      {selectedPage ? (
        <div className="space-y-5 animate-fadeIn">
          {/* Back button */}
          <button
            type="button"
            onClick={() => setSelectedPageId(null)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-emerald-600 cursor-pointer bg-white px-3 py-1.5 rounded-xl border border-slate-100 shadow-xs"
          >
            ← 返回粉專專區
          </button>

          {/* Page Profile Hero Card */}
          <div className="bg-white rounded-3xl overflow-hidden shadow-sm border border-slate-100 relative">
            {/* Banner */}
            <div className="h-32 bg-linear-to-r from-emerald-500 via-teal-500 to-cyan-500 relative">
              {selectedPage.banner && (
                <img
                  src={selectedPage.banner}
                  alt={selectedPage.name}
                  className="w-full h-full object-cover"
                />
              )}
            </div>

            {/* Page Info */}
            <div className="px-5 pb-5 pt-3 relative">
              {/* Avatar */}
              <div className="absolute -top-12 left-5 w-20 h-20 rounded-full border-4 border-white overflow-hidden bg-white shadow-md">
                <img
                  src={selectedPage.avatar}
                  alt={selectedPage.name}
                  className="w-full h-full object-cover"
                />
              </div>

              {/* Action Buttons Top Right */}
              <div className="flex items-center justify-end gap-2 min-h-8">
                {/* Admin / Editor Settings */}
                {(selectedPage.ownerId === currentUser.id ||
                  selectedPage.members?.some((m) => m.userId === currentUser.id) ||
                  checkIsAdmin(currentUser)) && (
                  <button
                    type="button"
                    onClick={() => handleOpenSettings(selectedPage)}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>粉專設定</span>
                  </button>
                )}

                {/* Follow / Unfollow */}
                {selectedPage.ownerId !== currentUser.id && (
                  <button
                    type="button"
                    onClick={() => handleToggleFollow(selectedPage.id)}
                    className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-xs ${
                      isFollowingPage(selectedPage)
                        ? "bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-600 border border-slate-200"
                        : "bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-500/20"
                    }`}
                  >
                    {isFollowingPage(selectedPage) ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>追蹤中</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" />
                        <span>追蹤粉專</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* Title & Handles */}
              <div className="mt-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h2 className="text-lg font-black text-slate-800 break-words leading-snug">
                    {selectedPage.name}
                  </h2>
                  <span
                    title="官方粉專"
                    aria-label="官方粉專"
                    className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 shrink-0"
                  >
                    <BadgeCheck className="w-3.5 h-3.5" />
                  </span>
                </div>
                <p className="text-xs text-slate-400 font-mono font-medium">
                  {formatHandle(selectedPage.handle || selectedPage.name, "@page")}
                </p>
              </div>

              {/* Bio */}
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                {selectedPage.bio}
              </p>

              {/* Tags */}
              {selectedPage.tags && selectedPage.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {selectedPage.tags.map((t) => (
                    <span
                      key={t}
                      className="bg-emerald-50 text-emerald-700 text-[11px] font-bold px-2 py-0.5 rounded-md"
                    >
                      #{t}
                    </span>
                  ))}
                </div>
              )}

              {/* Stats Bar */}
              <div className="flex items-center gap-6 mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500">
                <div>
                  <strong className="text-slate-800 font-black text-sm">
                    {selectedPage.followers?.length || selectedPage.followerCount || 0}
                  </strong>{" "}
                  位追蹤者
                </div>
                <div>
                  <strong className="text-slate-800 font-black text-sm">
                    {pagePosts.length}
                  </strong>{" "}
                  則貼文
                </div>
                {isFollowingPage(selectedPage) && (
                  <div className="text-emerald-600 font-semibold">
                    已追蹤 <strong>{getFollowDays(selectedPage)}</strong> 天
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Rules Banner (if configured) */}
          {selectedPage.rules && (
            <div className="bg-emerald-50/60 border border-emerald-100 rounded-2xl p-4 text-xs space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-emerald-900">
                <FileText className="w-4 h-4 text-emerald-600" />
                <span>粉專版規與規範</span>
              </div>
              <p className="text-slate-600 whitespace-pre-line text-[11px] leading-relaxed">
                {selectedPage.rules}
              </p>
            </div>
          )}

          {/* Fan Club & Check-in Card (if Fan Club enabled) */}
          {selectedPage.fanClubSettings?.enabled && (
            <div className="bg-linear-to-r from-amber-500 via-orange-500 to-amber-600 rounded-3xl p-5 text-white shadow-md space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Crown className="w-5 h-5 text-amber-200 fill-amber-200" />
                  <div>
                    <h3 className="text-sm font-black tracking-wide uppercase">
                      {selectedPage.name} 專屬粉絲俱樂部
                    </h3>
                    <p className="text-[11px] text-amber-100">
                      專屬鐵粉福利與會員限定內容
                    </p>
                  </div>
                </div>

                {isFanClubMember(selectedPage) ? (
                  <span className="bg-white/25 backdrop-blur-md text-[11px] font-black px-3 py-1 rounded-full flex items-center gap-1">
                    <Star className="w-3.5 h-3.5 text-amber-200 fill-amber-200" />
                    榮譽俱樂部會員
                  </span>
                ) : (
                  <span className="bg-black/20 text-[11px] font-semibold px-2.5 py-1 rounded-full">
                    尚未解鎖會員
                  </span>
                )}
              </div>

              {/* Progress & Check-in controls */}
              <div className="bg-white/10 backdrop-blur-md rounded-2xl p-3.5 text-xs space-y-2.5">
                <div className="flex items-center justify-between">
                  <span>
                    追蹤門檻：需滿 <strong>{selectedPage.fanClubSettings.minFollowDays} 天</strong>（目前已追蹤 {getFollowDays(selectedPage)} 天）
                  </span>
                  {getFollowDays(selectedPage) >= selectedPage.fanClubSettings.minFollowDays ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                  ) : (
                    <Clock className="w-4 h-4 text-amber-200" />
                  )}
                </div>

                {/* Check in section */}
                {selectedPage.fanClubSettings.requireCheckIn && (
                  <div className="flex items-center justify-between border-t border-white/10 pt-2">
                    <div>
                      <span>
                        簽到門檻：需簽到 <strong>{selectedPage.fanClubSettings.minCheckInDays} 天</strong>（已累計 {getUserCheckIns(selectedPage).length} 天）
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCheckIn(selectedPage.id)}
                      disabled={hasCheckedInToday(selectedPage)}
                      className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1 shadow-xs ${
                        hasCheckedInToday(selectedPage)
                          ? "bg-white/30 text-white cursor-default"
                          : "bg-white hover:bg-amber-100 text-amber-800"
                      }`}
                    >
                      <CalendarCheck className="w-3.5 h-3.5" />
                      <span>{hasCheckedInToday(selectedPage) ? "今日已簽到" : "每日簽到"}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Page Posts Feed Header & Post Trigger */}
          <div className="flex items-center justify-between pt-2">
            <h3 className="text-sm font-black text-slate-800">
              粉專貼文動態 ({pagePosts.length})
            </h3>

            {(selectedPage.ownerId === currentUser.id ||
              selectedPage.members?.some((m) => m.userId === currentUser.id)) && (
              <button
                type="button"
                onClick={() => onOpenCreatePost(selectedPage.id)}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>以粉專身分發文</span>
              </button>
            )}
          </div>

          {/* Posts list */}
          {pagePosts.length === 0 ? (
            <div className="bg-white rounded-3xl p-8 text-center text-slate-400 space-y-2 border border-slate-100">
              <Layers className="w-8 h-8 mx-auto text-slate-300" />
              <p className="text-xs font-medium">這個粉專目前尚未發布任何貼文</p>
            </div>
          ) : (
            <div className="space-y-4">
              {pagePosts.map((post) => {
                // If post is fanClubOnly and user is not member, show locked state card
                if (post.fanClubOnly && !isFanClubMember(selectedPage)) {
                  return (
                    <div
                      key={post.id}
                      className="bg-white rounded-3xl p-6 border border-amber-200/80 shadow-xs relative overflow-hidden text-center space-y-3"
                    >
                      <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mx-auto shadow-xs">
                        <Lock className="w-6 h-6" />
                      </div>
                      <div>
                        <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-800 text-[10px] font-black px-2.5 py-0.5 rounded-full mb-1">
                          <Crown className="w-3 h-3 text-amber-600" />
                          <span>粉絲俱樂部限定專屬內容</span>
                        </span>
                        <h4 className="text-xs font-bold text-slate-800">
                          此貼文僅供「{selectedPage.name} 粉絲俱樂部會員」查看
                        </h4>
                        <p className="text-[11px] text-slate-500 mt-1">
                          持續追蹤滿 {selectedPage.fanClubSettings?.minFollowDays || 10} 天
                          {selectedPage.fanClubSettings?.requireCheckIn &&
                            ` 並簽到滿 ${selectedPage.fanClubSettings.minCheckInDays} 天`}
                          ，即可免費自動解鎖！
                        </p>
                      </div>
                    </div>
                  );
                }

                return (
                  <PostCard
                    key={post.id}
                    post={post}
                    comments={(comments || []).filter((c) => c && String(c.postId).trim() === String(post.id).trim())}
                    currentUserId={currentUser.id}
                    currentUserObj={currentUser}
                    currentUserIsAdmin={checkIsAdmin(currentUser)}
                    allUsers={allUsers}
                    pages={pages}
                    onLike={onLikePost}
                    onSave={onSavePost}
                    onAddComment={(postId, text, parentCommentId, attachments) => {
                      // Check if user is page admin/editor
                      const canUsePageIdentity =
                        selectedPage.ownerId === currentUser.id ||
                        selectedPage.members?.some((m) => m.userId === currentUser.id);
                      onAddComment(
                        postId,
                        text,
                        canUsePageIdentity ? selectedPage.id : undefined,
                        parentCommentId,
                        attachments
                      );
                    }}
                    onReactComment={onReactComment}
                    onHashtagClick={onHashtagClick || (() => {})}
                    onOpenAppeal={onOpenAppeal || (() => {})}
                    onViewProfile={handleViewProfile}
                    onToggleBlock={onToggleBlockUser || (() => {})}
                    onOpenReport={onOpenReport || (() => {})}
                    onEditPost={(postId) => {
                      if (typeof onEditPost === "function") {
                        const target = posts.find((p) => p.id === postId);
                        if (target) {
                          (onEditPost as any)(target.id);
                        }
                      }
                    }}
                    onDeletePost={handleDelete}
                    onDeleteComment={onDeleteComment}
                    onVotePoll={onVotePoll}
                  />
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Main Tabbed Hub View */
        <div className="space-y-4">
          {/* Tabs switch */}
          <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-2xl">
            <button
              type="button"
              onClick={() => setActiveTab("my_pages")}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                activeTab === "my_pages"
                  ? "bg-white text-emerald-700 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>我的粉專 ({myPages.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("explore")}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                activeTab === "explore"
                  ? "bg-white text-emerald-700 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <Flame className="w-3.5 h-3.5 text-amber-500" />
              <span>探索熱門粉專</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("fanclub")}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                activeTab === "fanclub"
                  ? "bg-white text-amber-600 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <Crown className="w-3.5 h-3.5" />
              <span>粉絲俱樂部</span>
            </button>
          </div>

          {/* Tab 1: My Pages */}
          {activeTab === "my_pages" && (
            <div className="space-y-4">
              {myPages.length === 0 ? (
                <div className="bg-white rounded-3xl p-8 text-center border border-slate-100 shadow-xs space-y-3">
                  <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                    <Sparkles className="w-7 h-7" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-800">
                      您尚未建立或加入任何粉絲專頁
                    </h3>
                    <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                      立即申請建立您的專屬粉專，成為 Ualbber Creator，享受專屬發文特權與粉絲福利！
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenApply}
                    className="px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-500/20 transition-all cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>申請建立粉絲專頁</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3.5">
                  {myPages.map((page) => {
                    const isOwner = page.ownerId === currentUser.id;
                    const followers = page.followers?.length || page.followerCount || 0;
                    return (
                      <div
                        key={page.id}
                        onClick={() => setSelectedPageId(page.id)}
                        className="bg-white rounded-3xl p-4 border border-slate-100 shadow-xs hover:shadow-md hover:border-emerald-200 transition-all cursor-pointer flex flex-col justify-between space-y-3 group"
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex items-center gap-3">
                            <img
                              src={page.avatar}
                              alt={page.name}
                              className="w-12 h-12 rounded-full object-cover border-2 border-emerald-200 shrink-0"
                            />
                            <div>
                              <div className="flex items-center gap-1.5">
                                <h4 className="text-xs font-black text-slate-800 group-hover:text-emerald-600 transition-colors">
                                  {page.name}
                                </h4>
                                {page.status === "pending" ? (
                                  <span className="bg-amber-100 text-amber-800 text-[9px] font-bold px-1.5 py-0.2 rounded-md">
                                    審核中
                                  </span>
                                ) : (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                )}
                              </div>
                              <p className="text-[10px] text-slate-400 font-mono">
                                {formatHandle(page.handle || page.name, "@page")}
                              </p>
                              <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 font-bold bg-emerald-50 px-1.5 py-0.2 rounded mt-0.5">
                                {isOwner ? (
                                  <>
                                    <Crown className="w-3 h-3 text-amber-600" />
                                    <span>擁有者</span>
                                  </>
                                ) : (
                                  <>
                                    <Edit3 className="w-3 h-3 text-emerald-600" />
                                    <span>團隊成員</span>
                                  </>
                                )}
                              </span>
                            </div>
                          </div>
                        </div>

                        <p className="text-xs text-slate-600 line-clamp-2">
                          {page.bio}
                        </p>

                        {/* Stats & Perks Progress */}
                        <div className="bg-slate-50 rounded-2xl p-2.5 text-[11px] text-slate-600 space-y-1.5">
                          <div className="flex items-center justify-between font-bold">
                            <span>追蹤人數：{followers} 人</span>
                            <span className="text-emerald-600 inline-flex items-center gap-1">
                              {followers >= 1500 ? (
                                <>
                                  <Crown className="w-3 h-3 text-amber-500" />
                                  <span>俱樂部已解鎖</span>
                                </>
                              ) : followers >= 1000 ? (
                                <>
                                  <Video className="w-3 h-3 text-emerald-600" />
                                  <span>50MB 影片特權</span>
                                </>
                              ) : followers >= 500 ? (
                                <>
                                  <Rocket className="w-3 h-3 text-emerald-600" />
                                  <span>Lv.1 Creator</span>
                                </>
                              ) : (
                                "成長中"
                              )}
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 rounded-full"
                              style={{
                                width: `${Math.min(100, (followers / 1500) * 100)}%`,
                              }}
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-1 border-t border-slate-50 text-xs font-bold text-emerald-600">
                          <span>進入粉專主頁</span>
                          <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Explore */}
          {activeTab === "explore" && (
            <div className="space-y-4">
              {/* Search & Tag filter */}
              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="搜尋粉專名稱、Handle 帳號或簡介..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white border border-slate-200 text-xs text-slate-800 focus:outline-none focus:border-emerald-500 shadow-xs"
                  />
                </div>

                {/* Tag filter pills (clean wrapped grid, zero clipping/scrollbar) */}
                {allTags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setSelectedTag(null)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap border ${
                        selectedTag === null
                          ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                          : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-300 dark:hover:border-emerald-700 hover:text-emerald-700 dark:hover:text-emerald-300"
                      }`}
                    >
                      全部標籤
                    </button>
                    {allTags.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setSelectedTag(selectedTag === t ? null : t)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap border ${
                          selectedTag === t
                            ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                            : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-300 dark:hover:border-emerald-700 hover:text-emerald-700 dark:hover:text-emerald-300"
                        }`}
                      >
                        #{t}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Pages Grid */}
              {filteredExplorePages.length === 0 ? (
                <div className="bg-white rounded-3xl p-8 text-center text-slate-400 border border-slate-100">
                  <p className="text-xs">未找到符合條件的粉絲專頁</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3.5">
                  {filteredExplorePages.map((page) => {
                    const following = isFollowingPage(page);
                    const followerCount = page.followers?.length || page.followerCount || 0;
                    return (
                      <div
                        key={page.id}
                        className="bg-white rounded-3xl p-4 border border-slate-100 shadow-xs hover:shadow-md transition-all flex flex-col justify-between space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div
                            onClick={() => setSelectedPageId(page.id)}
                            className="flex items-center gap-3 cursor-pointer group min-w-0 flex-1"
                          >
                            <img
                              src={page.avatar}
                              alt={page.name}
                              className="w-12 h-12 rounded-full object-cover border border-emerald-200 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1 flex-wrap">
                                <h4 className="text-xs font-black text-slate-800 group-hover:text-emerald-600 transition-colors break-words leading-snug">
                                  {page.name}
                                </h4>
                                <span
                                  title="官方粉專"
                                  aria-label="官方粉專"
                                  className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 shrink-0"
                                >
                                  <BadgeCheck className="w-3 h-3" />
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-400 font-mono truncate">
                                {formatHandle(page.handle || page.name, "@page")}
                              </p>
                              <span className="text-[10px] text-slate-500">
                                {followerCount} 位追蹤者
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleToggleFollow(page.id)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                              following
                                ? "bg-slate-100 text-slate-600 hover:bg-rose-50 hover:text-rose-600"
                                : "bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                            }`}
                          >
                            {following ? "已追蹤" : "+ 追蹤"}
                          </button>
                        </div>

                        <p className="text-xs text-slate-600 line-clamp-2">
                          {page.bio}
                        </p>

                        <div className="flex items-center justify-between pt-1 border-t border-slate-50 text-[11px]">
                          <div className="flex flex-wrap gap-1">
                            {page.tags?.slice(0, 2).map((t) => (
                              <span
                                key={t}
                                className="bg-emerald-50 text-emerald-700 text-[10px] font-semibold px-1.5 py-0.2 rounded"
                              >
                                #{t}
                              </span>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => setSelectedPageId(page.id)}
                            className="text-emerald-600 font-bold hover:underline cursor-pointer"
                          >
                            查看粉專 →
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Tab 3: Fan Clubs */}
          {activeTab === "fanclub" && (
            <div className="space-y-4">
              <div className="p-4 rounded-3xl bg-linear-to-r from-amber-500 to-orange-500 text-white shadow-sm space-y-1">
                <h3 className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                  <Crown className="w-4 h-4 text-amber-200 fill-amber-200" />
                  <span>專屬粉絲俱樂部大廳</span>
                </h3>
                <p className="text-amber-100 text-[11px]">
                  持續追蹤你喜愛的粉專並完成每日簽到，解鎖專屬鐵粉限定內容！
                </p>
              </div>

              {approvedPages.filter((p) => p.fanClubSettings?.enabled).length === 0 ? (
                <div className="bg-white rounded-3xl p-8 text-center text-slate-400 border border-slate-100">
                  <Crown className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-xs">目前尚無已開放粉絲俱樂部的粉專</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {approvedPages
                    .filter((p) => p.fanClubSettings?.enabled)
                    .map((page) => {
                      const isMember = isFanClubMember(page);
                      const followDays = getFollowDays(page);
                      return (
                        <div
                          key={page.id}
                          className="bg-white rounded-3xl p-4 border border-amber-100 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        >
                          <div className="flex items-center gap-3">
                            <img
                              src={page.avatar}
                              alt={page.name}
                              className="w-12 h-12 rounded-full object-cover border-2 border-amber-300 shrink-0"
                            />
                            <div>
                              <div className="flex items-center gap-2">
                                <h4 className="text-xs font-black text-slate-800">
                                  {page.name}
                                </h4>
                                {isMember && (
                                  <span className="bg-amber-100 text-amber-800 text-[10px] font-black px-2 py-0.2 rounded-full flex items-center gap-1">
                                    <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                                    會員
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] text-slate-400 font-mono">
                                {formatHandle(page.handle || page.name, "@page")}
                              </p>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                門檻：追蹤滿 {page.fanClubSettings.minFollowDays} 天（已追蹤 {followDays} 天）
                                {page.fanClubSettings.requireCheckIn &&
                                  ` • 需簽到滿 ${page.fanClubSettings.minCheckInDays} 天`}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {page.fanClubSettings.requireCheckIn && (
                              <button
                                type="button"
                                onClick={() => handleCheckIn(page.id)}
                                disabled={hasCheckedInToday(page)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                                  hasCheckedInToday(page)
                                    ? "bg-slate-100 text-slate-400 cursor-default"
                                    : "bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200"
                                }`}
                              >
                                <CalendarCheck className="w-3.5 h-3.5 text-amber-600" />
                                <span>{hasCheckedInToday(page) ? "今日已簽" : "簽到"}</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => setSelectedPageId(page.id)}
                              className="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition-all cursor-pointer"
                            >
                              前往俱樂部
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
