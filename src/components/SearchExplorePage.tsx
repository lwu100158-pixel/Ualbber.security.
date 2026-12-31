import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Search,
  ArrowLeft,
  X,
  History,
  TrendingUp,
  Flame,
  Users,
  Building2,
  FileText,
  Hash,
  Sparkles,
  UserPlus,
  UserCheck,
  CheckCircle2,
  Clock,
  ChevronRight,
  Filter,
  Layers,
  Heart,
  MessageCircle,
  Share2,
} from "lucide-react";
import { Post, Comment, User, FanPage, ReactionType, AttachmentItem } from "../types";
import { formatHandle, checkIsGuest } from "../utils";
import { PostCard } from "./PostCard";
import { LegalFooter } from "./LegalFooter";
import { TermTab } from "./TermsModal";
import { getPlanLimits } from "../lib/planConfig";

export type SearchTabType = "all" | "users" | "pages" | "posts" | "hashtags";

interface SearchExplorePageProps {
  posts: Post[];
  comments: Comment[];
  pages?: FanPage[];
  allUsers?: User[];
  currentUser: User;
  userBirthDate?: string | null;
  currentUserIsAdmin?: boolean;
  blockedUserIds?: string[];
  initialSearchQuery?: string;
  initialSelectedHashtag?: string | null;
  onLike: (postId: string, reaction?: ReactionType) => void;
  onSave: (postId: string) => void;
  onAddComment: (postId: string, content: string, parentCommentId?: string, attachments?: AttachmentItem[]) => void;
  onReactComment?: (commentId: string, reaction?: ReactionType) => void;
  onOpenAppeal: (post: Post) => void;
  onViewProfile?: (userId: string) => void;
  onToggleBlock?: (userId: string) => void;
  onOpenReport?: (user: any, post?: Post) => void;
  onEditPost?: (postId: string, newContent: string, newImageUrl?: string) => void;
  onDeletePost?: (postId: string) => void;
  onDeleteComment?: (commentId: string) => void;
  onVotePoll?: (postId: string, optionId: string) => void;
  onOpenTerms?: (tab: TermTab) => void;
  onToggleFollowPage?: (pageId: string) => Promise<void>;
  onSendFriendRequest?: (targetUserId: string) => Promise<void>;
  onCancelFriendRequest?: (targetUserId: string) => Promise<void>;
  onRemoveFriend?: (targetUserId: string) => Promise<void>;
  onBack?: () => void;
}

const SEARCH_HISTORY_KEY = "ualbber_search_history";

export const SearchExplorePage: React.FC<SearchExplorePageProps> = ({
  posts,
  comments,
  pages = [],
  allUsers = [],
  currentUser,
  userBirthDate,
  currentUserIsAdmin = false,
  blockedUserIds = [],
  initialSearchQuery = "",
  initialSelectedHashtag = null,
  onLike,
  onSave,
  onAddComment,
  onReactComment,
  onOpenAppeal,
  onViewProfile,
  onToggleBlock,
  onOpenReport,
  onEditPost,
  onDeletePost,
  onDeleteComment,
  onVotePoll,
  onOpenTerms,
  onToggleFollowPage,
  onSendFriendRequest,
  onCancelFriendRequest,
  onRemoveFriend,
  onBack,
}) => {
  const [searchQuery, setSearchQuery] = useState(
    initialSelectedHashtag ? `#${initialSelectedHashtag}` : initialSearchQuery
  );
  const [activeSearchTab, setActiveSearchTab] = useState<SearchTabType>("all");
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [searchHistory, setSearchHistory] = useState<string[]>([]);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Load search history on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(SEARCH_HISTORY_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setSearchHistory(parsed);
        }
      }
    } catch (e) {
      console.error("Failed to load search history:", e);
    }
  }, []);

  // Save query to history
  const addQueryToHistory = (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setSearchHistory((prev) => {
      const filtered = prev.filter((item) => item.toLowerCase() !== trimmed.toLowerCase());
      const updated = [trimmed, ...filtered].slice(0, 15);
      try {
        localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(updated));
      } catch (e) {
        console.error("Failed to save search history:", e);
      }
      return updated;
    });
  };

  const removeHistoryItem = (itemToRemove: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setSearchHistory((prev) => {
      const updated = prev.filter((item) => item !== itemToRemove);
      try {
        localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(updated));
      } catch (err) {
        console.error(err);
      }
      return updated;
    });
  };

  const clearAllHistory = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setSearchHistory([]);
    try {
      localStorage.removeItem(SEARCH_HISTORY_KEY);
    } catch (err) {
      console.error(err);
    }
  };

  const isUserSuspended = (userId: string) => {
    const u = allUsers.find((target) => target.id === userId);
    return !!(
      u?.isBanned ||
      (u?.bannedUntil && new Date(u.bannedUntil).getTime() > Date.now()) ||
      (u?.isMuted && u.mutedUntil && new Date(u.mutedUntil).getTime() > Date.now())
    );
  };

  // Check if a user is blocked or suspended (bidirectional blocking + banned/muted)
  const isUserBlocked = (userId: string) => {
    if (!userId) return false;
    // 1. Current user blocked target user
    if (blockedUserIds.includes(userId)) return true;
    if (currentUser?.blockedUserIds && currentUser.blockedUserIds.includes(userId)) return true;

    // 2. Check target user object
    const target = allUsers.find((u) => u.id === userId);
    if (target) {
      // Target blocked current user (mutual block)
      if (currentUser?.id && target.blockedUserIds && target.blockedUserIds.includes(currentUser.id)) {
        return true;
      }
      // Target account is banned or suspended
      if (target.isBanned || (target.bannedUntil && new Date(target.bannedUntil).getTime() > Date.now())) {
        return true;
      }
      if (target.isMuted && target.mutedUntil && new Date(target.mutedUntil).getTime() > Date.now()) {
        return true;
      }
    }

    return false;
  };

  const isGuestUser = (u: User) => {
    return checkIsGuest(u);
  };

  // 1. Calculate Top 10 Trending Hashtags from all visible posts
  const top10Hashtags = useMemo(() => {
    const counts: Record<string, number> = {};
    posts.forEach((p) => {
      if (isUserBlocked(p.authorId)) return;
      if (Array.isArray(p.hashtags)) {
        p.hashtags.forEach((tag) => {
          const clean = tag.replace(/^#/, "").trim();
          if (clean) {
            counts[clean] = (counts[clean] || 0) + 1;
          }
        });
      }
    });

    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    return sorted.slice(0, 10).map(([tag, count], index) => ({
      tag,
      count,
      rank: index + 1,
    }));
  }, [posts, blockedUserIds, allUsers, currentUser]);

  // 2. All distinct hashtags with counts
  const allHashtags = useMemo(() => {
    const counts: Record<string, number> = {};
    posts.forEach((p) => {
      if (isUserBlocked(p.authorId)) return;
      if (Array.isArray(p.hashtags)) {
        p.hashtags.forEach((tag) => {
          const clean = tag.replace(/^#/, "").trim();
          if (clean) {
            counts[clean] = (counts[clean] || 0) + 1;
          }
        });
      }
    });
    return Object.entries(counts)
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count);
  }, [posts, blockedUserIds, allUsers, currentUser]);

  // 3. Recommended Users (excluding current user, blocked, suspended, and guests)
  const recommendedUsers = useMemo(() => {
    return allUsers
      .filter((u) => u.id !== currentUser.id && !isUserBlocked(u.id) && !isGuestUser(u))
      .slice(0, 6);
  }, [allUsers, currentUser.id, blockedUserIds, currentUser?.blockedUserIds]);

  // 4. Approved Fan Pages
  const approvedPages = useMemo(() => {
    return pages.filter((p) => p.status === "approved");
  }, [pages]);

  // Clean raw search query
  const cleanQuery = searchQuery.trim().toLowerCase();
  const tagQuery = cleanQuery.startsWith("#") ? cleanQuery.slice(1).trim() : cleanQuery;
  const isSearching = cleanQuery.length > 0;

  // Search Results: Users (strictly exclude blocked, self, suspended, and guests; gentle tier boost)
  const matchedUsers = useMemo(() => {
    if (!isSearching) return [];
    const queryWithoutAt = cleanQuery.replace(/^@/, "");
    return allUsers
      .filter((u) => {
        if (u.id === currentUser.id || isUserBlocked(u.id) || isGuestUser(u)) return false;
        const nameMatch = (u.name || "").toLowerCase().includes(cleanQuery) || (u.name || "").toLowerCase().includes(queryWithoutAt);
        const usernameMatch = (u.username || "").toLowerCase().includes(queryWithoutAt);
        const bioMatch = (u.bio || "").toLowerCase().includes(cleanQuery);
        return nameMatch || usernameMatch || bioMatch;
      })
      .sort((a, b) => getPlanLimits(b).searchBoost - getPlanLimits(a).searchBoost);
  }, [allUsers, cleanQuery, isSearching, blockedUserIds, currentUser]);

  // Search Results: Pages (exclude pages owned by blocked users)
  const matchedPages = useMemo(() => {
    if (!isSearching) return [];
    const queryWithoutAt = cleanQuery.replace(/^@/, "");
    return approvedPages.filter((p) => {
      if (isUserBlocked(p.ownerId)) return false;
      const nameMatch = (p.name || "").toLowerCase().includes(cleanQuery);
      const handleMatch = (p.handle || "").toLowerCase().includes(queryWithoutAt);
      const bioMatch = (p.bio || "").toLowerCase().includes(cleanQuery);
      const tagMatch = (p.tags || []).some((t) => t.toLowerCase().includes(tagQuery));
      return nameMatch || handleMatch || bioMatch || tagMatch;
    });
  }, [approvedPages, cleanQuery, tagQuery, isSearching, blockedUserIds, allUsers, currentUser]);

  // Search Results: Posts (exclude posts by blocked users; gentle tier boost)
  const matchedPosts = useMemo(() => {
    if (!isSearching) return [];
    return posts
      .filter((p) => {
        if (isUserBlocked(p.authorId)) return false;
        const contentMatch = (p.content || "").toLowerCase().includes(cleanQuery);
        const authorMatch = (p.authorName || "").toLowerCase().includes(cleanQuery) || (p.authorHandle || "").toLowerCase().includes(cleanQuery);
        const pageMatch = (p.pageName || "").toLowerCase().includes(cleanQuery);
        const tagMatch = Array.isArray(p.hashtags) && p.hashtags.some((t) => t.toLowerCase().includes(tagQuery));
        return contentMatch || authorMatch || pageMatch || tagMatch;
      })
      .sort((a, b) => {
        const ua = allUsers.find((u) => u.id === a.authorId);
        const ub = allUsers.find((u) => u.id === b.authorId);
        const diff = getPlanLimits(ub).searchBoost - getPlanLimits(ua).searchBoost;
        return diff !== 0 ? diff : new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [posts, cleanQuery, tagQuery, isSearching, blockedUserIds, allUsers, currentUser]);

  // Search Results: Hashtags
  const matchedHashtags = useMemo(() => {
    if (!isSearching) return [];
    return allHashtags.filter((h) => h.tag.toLowerCase().includes(tagQuery));
  }, [allHashtags, tagQuery, isSearching]);

  // Execute search submission
  const handlePerformSearch = (text: string) => {
    setSearchQuery(text);
    addQueryToHistory(text);
    setIsInputFocused(false);
    searchInputRef.current?.blur();
  };

  const handleSelectTag = (tag: string) => {
    const formatted = `#${tag.replace(/^#/, "")}`;
    setSearchQuery(formatted);
    setActiveSearchTab("posts");
    addQueryToHistory(formatted);
    setIsInputFocused(false);
  };

  const handleClearSearch = () => {
    setSearchQuery("");
    setActiveSearchTab("all");
    searchInputRef.current?.focus();
  };

  const handleGoBack = () => {
    if (isSearching) {
      setSearchQuery("");
      setActiveSearchTab("all");
    } else if (onBack) {
      onBack();
    }
  };

  // Helper for friend status
  const getFriendStatus = (targetUserId: string) => {
    if (targetUserId === currentUser.id) return "self";
    if (currentUser.friends?.includes(targetUserId)) return "friend";
    if (currentUser.sentFriendRequests?.includes(targetUserId)) return "pending_sent";
    if (currentUser.receivedFriendRequests?.includes(targetUserId)) return "pending_received";
    return "none";
  };

  return (
    <div className="w-full min-h-screen bg-slate-50 flex flex-col antialiased">
      {/* 1. Top Search Bar & Header - Edge to Edge Stickiness */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-emerald-100 shadow-xs px-3 sm:px-6 py-3 transition-all">
        <div className="max-w-5xl mx-auto flex items-center gap-2 sm:gap-3">
          {/* Back Button (左上返回鍵) */}
          <button
            onClick={handleGoBack}
            className="p-2 sm:p-2.5 rounded-2xl text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 active:scale-95 transition-all cursor-pointer shrink-0 border border-slate-100/80 shadow-2xs"
            title="返回"
            aria-label="返回上一頁"
          >
            <ArrowLeft className="w-5 h-5 stroke-[2.2]" />
          </button>

          {/* Search Input Box */}
          <div className="flex-1 relative">
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-emerald-600 absolute left-3.5 pointer-events-none stroke-[2.2]" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => setIsInputFocused(true)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    handlePerformSearch(searchQuery);
                  }
                }}
                placeholder="搜尋 使用者、粉專、貼文、#標籤..."
                className="w-full pl-10 pr-9 py-2.5 bg-slate-100/80 hover:bg-slate-100 focus:bg-white text-slate-800 text-sm font-medium rounded-2xl border border-slate-200/80 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 transition-all outline-none"
              />
              {searchQuery && (
                <button
                  onClick={handleClearSearch}
                  className="absolute right-3 p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/80 transition-all cursor-pointer"
                  title="清除關鍵字"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Dropdown: Recent Search History (點擊搜尋框後顯示) */}
            {isInputFocused && searchHistory.length > 0 && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setIsInputFocused(false)}
                />
                <div className="absolute left-0 right-0 top-12 z-40 bg-white rounded-2xl shadow-xl border border-emerald-100 p-3 animate-fadeIn text-xs space-y-2">
                  <div className="flex items-center justify-between px-2 py-1 text-slate-400 font-bold border-b border-slate-100 pb-2">
                    <span className="flex items-center gap-1.5 text-slate-600">
                      <History className="w-3.5 h-3.5 text-emerald-600" />
                      最近的搜尋歷史
                    </span>
                    <button
                      onClick={clearAllHistory}
                      className="text-[11px] text-rose-500 hover:text-rose-600 font-medium hover:underline cursor-pointer"
                    >
                      全部清除
                    </button>
                  </div>

                  <div className="max-h-60 overflow-y-auto space-y-0.5">
                    {searchHistory.map((item, idx) => (
                      <div
                        key={idx}
                        onClick={() => handlePerformSearch(item)}
                        className="flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-emerald-50/70 text-slate-700 hover:text-emerald-800 transition-colors cursor-pointer group"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Clock className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-500 shrink-0" />
                          <span className="truncate font-medium">{item}</span>
                        </div>
                        <button
                          onClick={(e) => removeHistoryItem(item, e)}
                          className="p-1 text-slate-300 hover:text-slate-600 rounded-md transition-colors"
                          title="刪除此筆歷史"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Filter Condition Tabs (篩選條件 - 使用者、粉專、貼文、標籤) */}
        {isSearching && (
          <div className="max-w-5xl mx-auto mt-2.5 pt-2 border-t border-slate-100 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              onClick={() => setActiveSearchTab("all")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
                activeSearchTab === "all"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>全部綜合</span>
            </button>

            <button
              onClick={() => setActiveSearchTab("users")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
                activeSearchTab === "users"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>使用者 ({matchedUsers.length})</span>
            </button>

            <button
              onClick={() => setActiveSearchTab("pages")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
                activeSearchTab === "pages"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>粉絲專頁 ({matchedPages.length})</span>
            </button>

            <button
              onClick={() => setActiveSearchTab("posts")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
                activeSearchTab === "posts"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>貼文討論 ({matchedPosts.length})</span>
            </button>

            <button
              onClick={() => setActiveSearchTab("hashtags")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
                activeSearchTab === "hashtags"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <Hash className="w-3.5 h-3.5" />
              <span>話題標籤 ({matchedHashtags.length})</span>
            </button>
          </div>
        )}
      </header>

      {/* 2. Main Content Body - Edge to Edge with responsive grid */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-3 sm:px-6 py-4 space-y-6">
        {/* CASE A: Initial / Pre-search View (未搜尋：顯示熱門標籤 TOP 10、趨勢、推薦人與粉專) */}
        {!isSearching && (
          <div className="space-y-6 animate-fadeIn">
            {/* Hero / Trend Intro Banner */}
            <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-700 rounded-3xl p-5 sm:p-6 text-white shadow-lg shadow-emerald-200/50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-white text-xs font-bold">
                  <Sparkles className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />
                  <span>全方位探索與社群搜尋</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-black tracking-tight">
                  認識搜尋，發現無限可能
                </h2>
                <p className="text-xs sm:text-sm text-emerald-100 max-w-lg leading-relaxed">
                  快速掌握最近最熱門趨勢、認識新朋友、探索感興趣的粉絲專頁與話題討論。
                </p>
              </div>
            </div>

            {/* TOP 10 Trending Hashtags Section (最近最熱門的10個標籤) */}
            <section className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-100 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-800 text-sm sm:text-base flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center">
                    <Flame className="w-4 h-4 text-amber-500 fill-amber-500 animate-bounce" />
                  </div>
                  <span>近期最熱門的 TOP 10 話題標籤</span>
                </h3>
                <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1">
                  <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
                  即時趨勢排行
                </span>
              </div>

              {top10Hashtags.length === 0 ? (
                <div className="py-6 text-center text-slate-400 text-xs">
                  目前尚未有熱門標籤，發布貼文並加上 #標籤 即可搶先登上熱門趨勢！
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {top10Hashtags.map(({ tag, count, rank }) => (
                    <button
                      key={tag}
                      onClick={() => handleSelectTag(tag)}
                      className="p-3 rounded-2xl bg-slate-50 hover:bg-emerald-50/80 border border-slate-100 hover:border-emerald-200 transition-all flex items-center justify-between text-left group cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-lg text-xs font-black flex items-center justify-center shrink-0 ${
                            rank === 1
                              ? "bg-amber-500 text-white shadow-xs shadow-amber-200"
                              : rank === 2
                              ? "bg-slate-700 text-white shadow-xs shadow-slate-300"
                              : rank === 3
                              ? "bg-amber-700 text-white shadow-xs"
                              : "bg-slate-200 text-slate-600"
                          }`}
                        >
                          {rank}
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-xs text-slate-800 group-hover:text-emerald-700 truncate">
                            #{tag}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            {count} 則貼文討論
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-emerald-600 transition-transform group-hover:translate-x-0.5" />
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* Recommended People You Might Know (推薦認識的人) */}
            {recommendedUsers.length > 0 && (
              <section className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-100 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-800 text-sm sm:text-base flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-indigo-500/10 text-indigo-600 flex items-center justify-center">
                      <Users className="w-4 h-4" />
                    </div>
                    <span>推薦認識的 ualbber 會員</span>
                  </h3>
                  <button
                    onClick={() => {
                      setSearchQuery(" ");
                      setActiveSearchTab("users");
                    }}
                    className="text-xs text-emerald-600 font-bold hover:underline"
                  >
                    查看全部
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {recommendedUsers.map((u) => {
                    const status = getFriendStatus(u.id);
                    return (
                      <div
                        key={u.id}
                        className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-100 hover:border-slate-200 transition-all flex flex-col justify-between space-y-3"
                      >
                        <div
                          className="flex items-center gap-3 cursor-pointer"
                          onClick={() => onViewProfile?.(u.id)}
                        >
                          <img
                            src={u.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80"}
                            alt={u.name}
                            className="w-10 h-10 rounded-full object-cover border border-slate-200"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-xs text-slate-800 truncate hover:text-emerald-600">
                              {u.name}
                            </p>
                            <p className="text-[10px] text-slate-400 truncate">
                              {formatHandle(u.username)}
                            </p>
                          </div>
                        </div>

                        {u.bio && (
                          <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
                            {u.bio}
                          </p>
                        )}

                        <div className="flex items-center gap-2 pt-1 border-t border-slate-200/60">
                          <button
                            onClick={() => onViewProfile?.(u.id)}
                            className="flex-1 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-bold text-[11px] transition-colors cursor-pointer text-center"
                          >
                            個人檔案
                          </button>
                          {status === "none" && onSendFriendRequest && (
                            <button
                              onClick={() => onSendFriendRequest(u.id)}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] transition-colors cursor-pointer flex items-center gap-1 shrink-0"
                            >
                              <UserPlus className="w-3 h-3" />
                              <span>加好友</span>
                            </button>
                          )}
                          {status === "pending_sent" && (
                            <span className="px-2.5 py-1.5 rounded-xl bg-slate-200 text-slate-600 font-bold text-[10px] shrink-0">
                              已送出邀請
                            </span>
                          )}
                          {status === "friend" && (
                            <span className="px-2.5 py-1.5 rounded-xl bg-emerald-100 text-emerald-800 font-bold text-[10px] shrink-0 flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              好友
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Recommended Fan Pages (熱門粉絲專頁) */}
            {approvedPages.length > 0 && (
              <section className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-100 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-800 text-sm sm:text-base flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-teal-500/10 text-teal-600 flex items-center justify-center">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <span>熱門粉絲專頁推薦</span>
                  </h3>
                  <button
                    onClick={() => {
                      setSearchQuery(" ");
                      setActiveSearchTab("pages");
                    }}
                    className="text-xs text-emerald-600 font-bold hover:underline"
                  >
                    探索全部粉專
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {approvedPages.slice(0, 6).map((page) => {
                    const isFollowed = page.followers?.some((f) => f.userId === currentUser.id);
                    return (
                      <div
                        key={page.id}
                        className="p-3.5 rounded-2xl bg-slate-50/70 border border-slate-100 hover:border-slate-200 transition-all flex flex-col justify-between space-y-3"
                      >
                        <div
                          className="flex items-center gap-3 cursor-pointer"
                          onClick={() => onViewProfile?.(page.id)}
                        >
                          <img
                            src={page.avatar || "https://images.unsplash.com/photo-1557683316-973673baf926?auto=format&fit=crop&w=200&q=80"}
                            alt={page.name}
                            className="w-10 h-10 rounded-2xl object-cover border border-slate-200"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-xs text-slate-800 truncate hover:text-emerald-600">
                              {page.name}
                            </p>
                            <p className="text-[10px] text-slate-400 truncate">
                              {formatHandle(page.handle || page.name, "@page")} • {page.followers?.length || 0} 追蹤
                            </p>
                          </div>
                        </div>

                        {page.bio && (
                          <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
                            {page.bio}
                          </p>
                        )}

                        <div className="flex items-center gap-2 pt-1 border-t border-slate-200/60">
                          <button
                            onClick={() => onViewProfile?.(page.id)}
                            className="flex-1 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-bold text-[11px] transition-colors cursor-pointer text-center"
                          >
                            造訪粉專
                          </button>
                          {onToggleFollowPage && (
                            <button
                              onClick={() => onToggleFollowPage(page.id)}
                              className={`px-3 py-1.5 rounded-xl font-bold text-[11px] transition-colors cursor-pointer shrink-0 ${
                                isFollowed
                                  ? "bg-slate-200 hover:bg-rose-50 hover:text-rose-600 text-slate-700"
                                  : "bg-emerald-600 hover:bg-emerald-700 text-white"
                              }`}
                            >
                              {isFollowed ? "已追蹤" : "+ 追蹤"}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Legal Footer */}
            <LegalFooter onOpenTerms={onOpenTerms} />
          </div>
        )}

        {/* CASE B: Search Results View (搜尋結果：根據 Tab 呈現使用者、粉專、貼文、標籤) */}
        {isSearching && (
          <div className="space-y-6 animate-fadeIn">
            {/* 1. All Tab (綜合搜尋) */}
            {activeSearchTab === "all" && (
              <div className="space-y-6">
                {/* Matched Users Block */}
                {matchedUsers.length > 0 && (
                  <section className="bg-white rounded-3xl p-5 border border-slate-100 shadow-xs space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                      <h4 className="font-bold text-xs text-slate-700 flex items-center gap-1.5">
                        <Users className="w-4 h-4 text-emerald-600" />
                        相關使用者 ({matchedUsers.length})
                      </h4>
                      {matchedUsers.length > 3 && (
                        <button
                          onClick={() => setActiveSearchTab("users")}
                          className="text-xs text-emerald-600 font-bold hover:underline"
                        >
                          查看更多
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                      {matchedUsers.slice(0, 3).map((u) => (
                        <div
                          key={u.id}
                          onClick={() => onViewProfile?.(u.id)}
                          className="p-3 rounded-2xl bg-slate-50 hover:bg-emerald-50/70 border border-slate-100 transition-colors flex items-center gap-3 cursor-pointer"
                        >
                          <img
                            src={u.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80"}
                            alt={u.name}
                            className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-xs text-slate-800 truncate">
                              {u.name}
                            </p>
                            <p className="text-[10px] text-slate-400 truncate">
                              {formatHandle(u.username)}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Matched Pages Block */}
                {matchedPages.length > 0 && (
                  <section className="bg-white rounded-3xl p-5 border border-slate-100 shadow-xs space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                      <h4 className="font-bold text-xs text-slate-700 flex items-center gap-1.5">
                        <Building2 className="w-4 h-4 text-teal-600" />
                        相關粉絲專頁 ({matchedPages.length})
                      </h4>
                      {matchedPages.length > 3 && (
                        <button
                          onClick={() => setActiveSearchTab("pages")}
                          className="text-xs text-emerald-600 font-bold hover:underline"
                        >
                          查看更多
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                      {matchedPages.slice(0, 3).map((page) => (
                        <div
                          key={page.id}
                          onClick={() => onViewProfile?.(page.id)}
                          className="p-3 rounded-2xl bg-slate-50 hover:bg-emerald-50/70 border border-slate-100 transition-colors flex items-center gap-3 cursor-pointer"
                        >
                          <img
                            src={page.avatar || "https://images.unsplash.com/photo-1557683316-973673baf926?auto=format&fit=crop&w=200&q=80"}
                            alt={page.name}
                            className="w-10 h-10 rounded-2xl object-cover border border-slate-200 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-xs text-slate-800 truncate">
                              {page.name}
                            </p>
                            <p className="text-[10px] text-slate-400 truncate">
                              {formatHandle(page.handle || page.name, "@page")} • {page.followers?.length || 0} 追蹤
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Matched Hashtags Block */}
                {matchedHashtags.length > 0 && (
                  <section className="bg-white rounded-3xl p-5 border border-slate-100 shadow-xs space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                      <h4 className="font-bold text-xs text-slate-700 flex items-center gap-1.5">
                        <Hash className="w-4 h-4 text-emerald-600" />
                        相關話題標籤 ({matchedHashtags.length})
                      </h4>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {matchedHashtags.slice(0, 8).map((h) => (
                        <button
                          key={h.tag}
                          onClick={() => handleSelectTag(h.tag)}
                          className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200/80 font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer"
                        >
                          <span>#{h.tag}</span>
                          <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded-md">
                            {h.count}
                          </span>
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {/* Matched Posts List */}
                <section className="space-y-4">
                  <h4 className="font-bold text-xs text-slate-700 flex items-center gap-1.5 px-1">
                    <FileText className="w-4 h-4 text-emerald-600" />
                    相關貼文討論 ({matchedPosts.length})
                  </h4>

                  {matchedPosts.length === 0 ? (
                    <div className="bg-white rounded-3xl p-8 text-center text-slate-400 text-xs border border-slate-100">
                      沒有符合「{searchQuery}」的貼文記錄
                    </div>
                  ) : (
                    matchedPosts.map((post) => (
                      <PostCard
                        key={post.id}
                        post={post}
                        comments={(comments || []).filter((c) => c && String(c.postId).trim() === String(post.id).trim())}
                        userBirthDate={userBirthDate}
                        currentUserId={currentUser.id}
                        currentUserObj={currentUser}
                        currentUserIsAdmin={currentUserIsAdmin}
                        blockedUserIds={blockedUserIds}
                        allUsers={allUsers}
                        pages={pages}
                        onLike={onLike}
                        onSave={onSave}
                        onAddComment={onAddComment}
                        onReactComment={onReactComment}
                        onHashtagClick={handleSelectTag}
                        onOpenAppeal={onOpenAppeal}
                        onViewProfile={onViewProfile}
                        onToggleBlock={onToggleBlock}
                        onOpenReport={onOpenReport}
                        onEditPost={onEditPost}
                        onDeletePost={onDeletePost}
                        onDeleteComment={onDeleteComment}
                        onVotePoll={onVotePoll}
                      />
                    ))
                  )}
                </section>

                {/* Empty State when zero results across everything */}
                {matchedUsers.length === 0 && matchedPages.length === 0 && matchedHashtags.length === 0 && matchedPosts.length === 0 && (
                  <div className="bg-white rounded-3xl p-12 text-center border border-slate-100 space-y-3">
                    <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
                      <Search className="w-6 h-6" />
                    </div>
                    <h3 className="font-bold text-slate-700 text-sm">查無搜尋結果</h3>
                    <p className="text-xs text-slate-400 max-w-xs mx-auto">
                      找不到與「{searchQuery}」相符的使用者、粉專、貼文或標籤。請嘗試其他關鍵字。
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* 2. Users Tab (僅顯示使用者) */}
            {activeSearchTab === "users" && (
              <div className="space-y-4">
                <h4 className="font-bold text-xs text-slate-700 flex items-center gap-1.5 px-1">
                  <Users className="w-4 h-4 text-emerald-600" />
                  使用者搜尋結果 ({matchedUsers.length})
                </h4>

                {matchedUsers.length === 0 ? (
                  <div className="bg-white rounded-3xl p-10 text-center text-slate-400 text-xs border border-slate-100">
                    找不到符合「{searchQuery}」的使用者
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {matchedUsers.map((u) => {
                      const status = getFriendStatus(u.id);
                      return (
                        <div
                          key={u.id}
                          className="bg-white rounded-3xl p-4 border border-slate-100 shadow-xs flex flex-col justify-between space-y-3"
                        >
                          <div
                            className="flex items-center gap-3 cursor-pointer"
                            onClick={() => onViewProfile?.(u.id)}
                          >
                            <img
                              src={u.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80"}
                              alt={u.name}
                              className="w-12 h-12 rounded-full object-cover border border-slate-200"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="font-bold text-sm text-slate-800 truncate hover:text-emerald-600">
                                {u.name}
                              </p>
                              <p className="text-xs text-slate-400 truncate">
                                {formatHandle(u.username)}
                              </p>
                            </div>
                          </div>

                          {u.bio && (
                            <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                              {u.bio}
                            </p>
                          )}

                          <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                            <button
                              onClick={() => onViewProfile?.(u.id)}
                              className="flex-1 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs transition-colors cursor-pointer text-center"
                            >
                              查看主頁
                            </button>
                            {status === "none" && onSendFriendRequest && (
                              <button
                                onClick={() => onSendFriendRequest(u.id)}
                                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-colors cursor-pointer flex items-center gap-1 shrink-0"
                              >
                                <UserPlus className="w-3.5 h-3.5" />
                                <span>加好友</span>
                              </button>
                            )}
                            {status === "pending_sent" && (
                              <span className="px-3 py-1.5 rounded-xl bg-slate-200 text-slate-600 font-bold text-xs shrink-0">
                                邀請中
                              </span>
                            )}
                            {status === "friend" && (
                              <span className="px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-800 font-bold text-xs shrink-0 flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                好友
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* 3. Pages Tab (僅顯示粉絲專頁) */}
            {activeSearchTab === "pages" && (
              <div className="space-y-4">
                <h4 className="font-bold text-xs text-slate-700 flex items-center gap-1.5 px-1">
                  <Building2 className="w-4 h-4 text-teal-600" />
                  粉絲專頁搜尋結果 ({matchedPages.length})
                </h4>

                {matchedPages.length === 0 ? (
                  <div className="bg-white rounded-3xl p-10 text-center text-slate-400 text-xs border border-slate-100">
                    找不到符合「{searchQuery}」的粉絲專頁
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {matchedPages.map((page) => {
                      const isFollowed = page.followers?.some((f) => f.userId === currentUser.id);
                      return (
                        <div
                          key={page.id}
                          className="bg-white rounded-3xl p-4 border border-slate-100 shadow-xs flex flex-col justify-between space-y-3"
                        >
                          <div
                            className="flex items-center gap-3 cursor-pointer"
                            onClick={() => onViewProfile?.(page.id)}
                          >
                            <img
                              src={page.avatar || "https://images.unsplash.com/photo-1557683316-973673baf926?auto=format&fit=crop&w=200&q=80"}
                              alt={page.name}
                              className="w-12 h-12 rounded-2xl object-cover border border-slate-200"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="font-bold text-sm text-slate-800 truncate hover:text-emerald-600">
                                {page.name}
                              </p>
                              <p className="text-xs text-slate-400 truncate">
                                {formatHandle(page.handle || page.name, "@page")} • {page.followers?.length || 0} 追蹤者
                              </p>
                            </div>
                          </div>

                          {page.bio && (
                            <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                              {page.bio}
                            </p>
                          )}

                          <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                            <button
                              onClick={() => onViewProfile?.(page.id)}
                              className="flex-1 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs transition-colors cursor-pointer text-center"
                            >
                              造訪粉專
                            </button>
                            {onToggleFollowPage && (
                              <button
                                onClick={() => onToggleFollowPage(page.id)}
                                className={`px-3.5 py-1.5 rounded-xl font-bold text-xs transition-colors cursor-pointer shrink-0 ${
                                  isFollowed
                                    ? "bg-slate-200 hover:bg-rose-50 hover:text-rose-600 text-slate-700"
                                    : "bg-emerald-600 hover:bg-emerald-700 text-white"
                                }`}
                              >
                                {isFollowed ? "已追蹤" : "+ 追蹤"}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* 4. Posts Tab (僅顯示貼文) */}
            {activeSearchTab === "posts" && (
              <div className="space-y-4">
                <h4 className="font-bold text-xs text-slate-700 flex items-center gap-1.5 px-1">
                  <FileText className="w-4 h-4 text-emerald-600" />
                  貼文搜尋結果 ({matchedPosts.length})
                </h4>

                {matchedPosts.length === 0 ? (
                  <div className="bg-white rounded-3xl p-10 text-center text-slate-400 text-xs border border-slate-100">
                    找不到符合「{searchQuery}」的貼文討論
                  </div>
                ) : (
                  matchedPosts.map((post) => (
                    <PostCard
                      key={post.id}
                      post={post}
                      comments={(comments || []).filter((c) => c && String(c.postId).trim() === String(post.id).trim())}
                      userBirthDate={userBirthDate}
                      currentUserId={currentUser.id}
                      currentUserObj={currentUser}
                      currentUserIsAdmin={currentUserIsAdmin}
                      blockedUserIds={blockedUserIds}
                      allUsers={allUsers}
                      pages={pages}
                      onLike={onLike}
                      onSave={onSave}
                      onAddComment={onAddComment}
                      onReactComment={onReactComment}
                      onHashtagClick={handleSelectTag}
                      onOpenAppeal={onOpenAppeal}
                      onViewProfile={onViewProfile}
                      onToggleBlock={onToggleBlock}
                      onOpenReport={onOpenReport}
                      onEditPost={onEditPost}
                      onDeletePost={onDeletePost}
                      onDeleteComment={onDeleteComment}
                      onVotePoll={onVotePoll}
                    />
                  ))
                )}
              </div>
            )}

            {/* 5. Hashtags Tab (僅顯示話題標籤) */}
            {activeSearchTab === "hashtags" && (
              <div className="space-y-4">
                <h4 className="font-bold text-xs text-slate-700 flex items-center gap-1.5 px-1">
                  <Hash className="w-4 h-4 text-emerald-600" />
                  話題標籤搜尋結果 ({matchedHashtags.length})
                </h4>

                {matchedHashtags.length === 0 ? (
                  <div className="bg-white rounded-3xl p-10 text-center text-slate-400 text-xs border border-slate-100">
                    找不到符合「{searchQuery}」的話題標籤
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {matchedHashtags.map((h) => (
                      <button
                        key={h.tag}
                        onClick={() => handleSelectTag(h.tag)}
                        className="bg-white rounded-3xl p-4 border border-slate-100 hover:border-emerald-300 shadow-xs hover:shadow-md transition-all flex items-center justify-between text-left group cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-2xl bg-emerald-50 group-hover:bg-emerald-100 text-emerald-600 flex items-center justify-center font-black text-sm shrink-0 transition-colors">
                            #
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-sm text-slate-800 group-hover:text-emerald-700 truncate">
                              #{h.tag}
                            </p>
                            <p className="text-xs text-slate-400">
                              {h.count} 則貼文討論
                            </p>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition-transform" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
