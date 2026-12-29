import React, { useState } from "react";
import { Plus, Bell, Cloud, LogIn, Menu, X, Home, Search, Bookmark, User as UserIcon, ChevronDown, Sparkles, ShieldCheck, MessageSquarePlus, MessageCircle, Building2, HelpCircle } from "lucide-react";
import { APPWRITE_CONFIG } from "../appwrite";
import { HappiLogo } from "./HappiLogo";
import { ActiveTab, User } from "../types";
import { checkIsAdmin } from "../utils";
import { checkAndPreloadLogoutVideo } from "./LogoutGoodbyeModal";

interface HeaderProps {
  isGuest?: boolean;
  user?: User;
  isAdmin?: boolean;
  membershipEnabled?: boolean;
  activeTab?: ActiveTab;
  onTabChange?: (tab: ActiveTab) => void;
  onLoginClick?: () => void;
  onOpenCreatePost: () => void;
  unreadNotificationsCount: number;
  onOpenNotifications: () => void;
  onOpenChat?: () => void;
  selectedHashtag: string | null;
  onClearHashtagFilter: () => void;
  onOpenFeedbackModal?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  isGuest = false,
  user,
  isAdmin,
  membershipEnabled = false,
  activeTab = "home",
  onTabChange,
  onLoginClick,
  onOpenCreatePost,
  unreadNotificationsCount,
  onOpenNotifications,
  onOpenChat,
  selectedHashtag,
  onClearHashtagFilter,
  onOpenFeedbackModal,
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const effectiveIsAdmin = isAdmin !== undefined ? isAdmin : (user ? checkIsAdmin(user) : false);

  const handleNavClick = (tab: ActiveTab) => {
    setIsMenuOpen(false);
    if (tab === "home") {
      onClearHashtagFilter();
    }
    onTabChange?.(tab);
  };

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-emerald-100 shadow-xs px-4 py-3 transition-all">
      <div className="max-w-xl md:max-w-3xl lg:max-w-4xl xl:max-w-5xl mx-auto flex items-center justify-between">
        {/* Left: Brand Logo, Hamburger Menu & Appwrite indicator */}
        <div className="flex items-center gap-3 relative">
          {/* Logo */}
          <div
            className="flex items-center gap-1.5 cursor-pointer select-none group"
            onClick={() => {
              onClearHashtagFilter();
              onTabChange?.("home");
            }}
          >
            <HappiLogo size="md" />
          </div>

          {/* Hamburger Menu Trigger (Only visible on Desktop/Tablet sm/md+, under/next to Lifeora) */}
          <div className="hidden sm:block relative">
            <button
              onClick={() => {
                setIsMenuOpen((prev) => {
                  if (!prev) {
                    checkAndPreloadLogoutVideo();
                  }
                  return !prev;
                });
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100/90 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200/80 hover:border-emerald-200 font-semibold text-xs transition-all cursor-pointer shadow-2xs"
              title="主選單 (導覽選單)"
            >
              <Menu className="w-4 h-4 text-emerald-600" />
              <span>選單</span>
              <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${isMenuOpen ? "rotate-180" : ""}`} />
            </button>

            {/* Desktop Hamburger Dropdown Menu (Under Lifeora Logo) */}
            {isMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setIsMenuOpen(false)}
                />
                <div className="absolute left-0 top-10 z-50 w-64 bg-white rounded-2xl shadow-xl border border-emerald-100 p-2 animate-fadeIn text-xs space-y-1">
                  <div className="px-3 py-2 text-[11px] font-bold text-slate-400 tracking-wider uppercase border-b border-slate-100 mb-1 flex items-center justify-between">
                    <span>導覽功能列表</span>
                    <button
                      onClick={() => setIsMenuOpen(false)}
                      className="text-slate-400 hover:text-slate-600 p-0.5 rounded-md"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* 1. 首頁 */}
                  <button
                    onClick={() => handleNavClick("home")}
                    className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-3 transition-colors text-left font-bold cursor-pointer ${
                      activeTab === "home"
                        ? "bg-emerald-50 text-emerald-700"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <Home className="w-4 h-4 text-emerald-600" />
                    <span>首頁</span>
                  </button>

                  {/* 2. 搜尋 */}
                  <button
                    onClick={() => handleNavClick("explore")}
                    className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-3 transition-colors text-left font-bold cursor-pointer ${
                      activeTab === "explore"
                        ? "bg-emerald-50 text-emerald-700"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <Search className="w-4 h-4 text-emerald-600" />
                    <span>搜尋探索</span>
                  </button>

                  {/* 3. 粉絲專頁 (粉專) */}
                  <button
                    onClick={() => handleNavClick("pages")}
                    className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-3 transition-colors text-left font-bold cursor-pointer ${
                      activeTab === "pages"
                        ? "bg-emerald-50 text-emerald-700"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <Building2 className="w-4 h-4 text-emerald-600" />
                    <span>粉絲專頁 (粉專)</span>
                  </button>

                  {/* 4. 私訊聊天室 */}
                  {onOpenChat && (
                    <button
                      onClick={() => {
                        setIsMenuOpen(false);
                        onOpenChat();
                      }}
                      className="w-full px-3 py-2.5 rounded-xl flex items-center gap-3 transition-colors text-left font-bold cursor-pointer text-slate-700 hover:bg-emerald-50 hover:text-emerald-700"
                    >
                      <MessageCircle className="w-4 h-4 text-emerald-600" />
                      <span>私訊聊天室</span>
                    </button>
                  )}

                  {/* 4. 通知 */}
                  <button
                    onClick={() => handleNavClick("notifications")}
                    className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between transition-colors text-left font-bold cursor-pointer ${
                      activeTab === "notifications"
                        ? "bg-emerald-50 text-emerald-700"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Bell className="w-4 h-4 text-emerald-600" />
                      <span>通知中心</span>
                    </div>
                    {unreadNotificationsCount > 0 && (
                      <span className="bg-emerald-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                        {unreadNotificationsCount}
                      </span>
                    )}
                  </button>

                  {/* 5. 儲存 */}
                  <button
                    onClick={() => handleNavClick("saved")}
                    className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-3 transition-colors text-left font-bold cursor-pointer ${
                      activeTab === "saved"
                        ? "bg-emerald-50 text-emerald-700"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <Bookmark className="w-4 h-4 text-emerald-600" />
                    <span>儲存紀錄</span>
                  </button>

                  {/* 6. 意見與錯誤反饋 */}
                  <button
                    onClick={() => {
                      setIsMenuOpen(false);
                      onOpenFeedbackModal?.();
                    }}
                    className="w-full px-3 py-2.5 rounded-xl flex items-center gap-3 transition-colors text-left font-bold cursor-pointer text-purple-700 hover:bg-purple-50"
                  >
                    <MessageSquarePlus className="w-4 h-4 text-purple-600" />
                    <span>意見與錯誤反饋</span>
                  </button>

                  {/* 6.2 ualbber help 幫助中心 */}
                  <button
                    onClick={() => handleNavClick("help")}
                    className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-3 transition-colors text-left font-bold cursor-pointer ${
                      activeTab === "help"
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "text-slate-700 hover:bg-emerald-50 hover:text-emerald-700"
                    }`}
                  >
                    <HelpCircle className="w-4 h-4 text-emerald-600" />
                    <span>ualbber help 幫助中心</span>
                  </button>

                  {/* 6.5 ualbber plan (僅限開啟會員制度時顯示) */}
                  {membershipEnabled && !isGuest && (
                    <button
                      onClick={() => handleNavClick("plan")}
                      className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between transition-colors text-left font-bold cursor-pointer ${
                        activeTab === "plan"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "text-emerald-700 bg-emerald-50/40 hover:bg-emerald-50"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <Sparkles className="w-4 h-4 text-emerald-500" />
                        <span>ualbber plan</span>
                      </div>
                      {user?.isPlus && (
                        <span className="bg-gradient-to-r from-emerald-400 to-teal-400 text-white text-[9px] font-black px-1.5 py-0.5 rounded-full">
                          PLUS
                        </span>
                      )}
                    </button>
                  )}

                  {/* 7. 開發者後台 (僅限管理員) */}
                  {effectiveIsAdmin && (
                    <button
                      onClick={() => handleNavClick("admin")}
                      className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-3 transition-colors text-left font-bold cursor-pointer ${
                        activeTab === "admin"
                          ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
                          : "text-indigo-900 bg-indigo-50/50 hover:bg-indigo-100/60"
                      }`}
                    >
                      <ShieldCheck className="w-4 h-4 text-indigo-600" />
                      <span>開發者後台 (Admin)</span>
                    </button>
                  )}

                  <div className="border-t border-slate-100 my-1 pt-1" />

                  {/* 8. 個人（最下方放置頭像 + 點擊進入個人頁面） */}
                  <button
                    onClick={() => handleNavClick("profile")}
                    className={`w-full p-2 rounded-xl flex items-center gap-3 transition-all text-left cursor-pointer border ${
                      activeTab === "profile"
                        ? "bg-emerald-50 border-emerald-200 text-emerald-900 font-bold"
                        : "bg-slate-50 hover:bg-emerald-50/60 border-slate-100 text-slate-800"
                    }`}
                    title="前往個人主頁"
                  >
                    {user?.avatar ? (
                      user?.isPlus ? (
                        <div className="p-[2px] rounded-full bg-gradient-to-tr from-emerald-300 via-teal-300 to-emerald-400 shrink-0">
                          <img
                            src={user.avatar}
                            alt={user.name}
                            className="w-8 h-8 rounded-full object-cover ring-1 ring-white bg-white"
                          />
                        </div>
                      ) : (
                        <img
                          src={user.avatar}
                          alt={user.name}
                          className="w-8 h-8 rounded-full object-cover border border-emerald-300 shrink-0"
                        />
                      )
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-xs shrink-0">
                        <UserIcon className="w-4 h-4" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <p className="font-bold text-xs truncate leading-tight">
                          {user?.name || "使用者"}
                        </p>
                        {user?.isPlus ? (
                          <span className="bg-gradient-to-r from-emerald-400 to-teal-400 text-white text-[9px] font-black px-1.5 py-0.2 rounded-full shrink-0">
                            PLUS
                          </span>
                        ) : (
                          <span className="text-[10px] text-emerald-600 font-medium">個人主頁</span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-400 truncate">
                        {user?.username ? `@${user.username}` : "點擊查看個人主頁"}
                      </p>
                    </div>
                  </button>
                </div>
              </>
            )}
          </div>

          <div className="hidden md:flex items-center gap-1 bg-slate-100 text-slate-600 text-[10px] font-semibold px-2.5 py-1 rounded-full border border-slate-200/80" title={`Appwrite Project: ${APPWRITE_CONFIG.projectName}`}>
            <Cloud className="w-3 h-3 text-emerald-600" />
            <span>{APPWRITE_CONFIG.projectName}</span>
          </div>

          {selectedHashtag && (
            <div className="flex items-center gap-1 bg-emerald-50 text-emerald-700 text-xs px-2.5 py-1 rounded-full border border-emerald-200 animate-fadeIn">
              <span>#{selectedHashtag}</span>
              <button
                onClick={onClearHashtagFilter}
                className="ml-1 text-emerald-500 hover:text-emerald-800 font-bold"
                title="清除標籤篩選"
              >
                ×
              </button>
            </div>
          )}
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Private Chat Dialog Button (對話框圖示) */}
          <button
            onClick={onOpenChat}
            className="relative p-2 rounded-full text-slate-600 hover:text-emerald-600 hover:bg-emerald-50 transition-colors cursor-pointer"
            title="私訊聊天"
            aria-label="Private Chat"
          >
            <MessageSquarePlus className="w-5 h-5" />
          </button>

          {/* Notifications Button (通知中心) */}
          <button
            onClick={onOpenNotifications}
            className="relative p-2 rounded-full text-slate-600 hover:text-emerald-600 hover:bg-emerald-50 transition-colors cursor-pointer"
            title="通知中心"
            aria-label="Notifications"
          >
            <Bell className="w-5 h-5" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 bg-emerald-500 rounded-full ring-2 ring-white animate-pulse" />
            )}
          </button>

          {/* Create Post "+" OR Guest Login/Register Button */}
          {isGuest ? (
            <button
              onClick={onLoginClick}
              className="flex items-center gap-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 active:scale-95 text-white text-xs sm:text-sm font-bold px-3.5 py-2 rounded-full shadow-sm shadow-emerald-200 transition-all cursor-pointer"
              title="前往登入或註冊帳號"
            >
              <LogIn className="w-4 h-4" />
              <span>登入/註冊</span>
            </button>
          ) : (
            <button
              onClick={onOpenCreatePost}
              className="flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-600 active:scale-95 text-white text-sm font-semibold px-3.5 py-2 rounded-full shadow-sm shadow-emerald-200 transition-all cursor-pointer"
              title="發布新貼文"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span className="hidden sm:inline">發帖</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
