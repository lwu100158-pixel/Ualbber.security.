import React, { useState, useRef, useEffect } from "react";
import { UserCheck, UserX, Flag, ExternalLink, MoreVertical, BadgeCheck } from "lucide-react";
import { formatHandle, isReportProtectedTarget } from "../utils";
import { getResolvedAvatarFrame } from "../lib/planConfig";
import { TierBadge } from "./TierBadge";
import { User } from "../types";

interface UserAvatarMenuProps {
  user: {
    id: string;
    name: string;
    avatar: string;
    handle?: string;
    email?: string;
    isAdmin?: boolean;
    blockHistory?: any[];
    isPage?: boolean;
    planTier?: User["planTier"];
    isPlus?: boolean;
    plusExpiresAt?: string;
    isVerifiedOfficial?: boolean;
    verifiedAt?: string;
    avatarFrame?: User["avatarFrame"];
    creatorTag?: string;
  };
  currentUserId: string;
  isBlocked?: boolean;
  isPage?: boolean;
  isProtected?: boolean;
  isPlus?: boolean;
  onViewProfile: (userId: string) => void;
  onToggleBlock: (userId: string) => void;
  onOpenReport: (user: any) => void;
}

export const UserAvatarMenu: React.FC<UserAvatarMenuProps> = ({
  user,
  currentUserId,
  isBlocked,
  isPage,
  isProtected = false,
  isPlus = false,
  onViewProfile,
  onToggleBlock,
  onOpenReport,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close popup menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  const isSelf = user?.id === currentUserId;
  const isTargetPage = isPage || user?.isPage || user?.id?.startsWith("page_");
  const isTargetProtected =
    isProtected || isTargetPage || isReportProtectedTarget(user);
  const tierSource = {
    ...user,
    isPlus: isPlus || user?.isPlus,
  };
  const resolvedFrame = getResolvedAvatarFrame(tierSource);
  const hasGradientFrame = !isTargetPage && resolvedFrame.id !== "default";

  return (
    <div className="relative inline-block" ref={menuRef}>
      {/* Clickable Avatar Container */}
      <button
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen((prev) => !prev);
        }}
        className="relative group focus:outline-none cursor-pointer block"
        title={
          isTargetPage
            ? "點擊開啟選單：查看粉專"
            : isTargetProtected
              ? "點擊開啟選單：檢視個人檔案"
              : "點擊開啟選單：個人檔案、封鎖、檢舉"
        }
      >
        {hasGradientFrame ? (
          <div className={`p-[2.5px] rounded-full shadow-xs transition-transform group-hover:scale-105 ${resolvedFrame.ringClass}`}>
            <img
              src={user?.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=100&q=80"}
              alt={user?.name || "User"}
              className="w-10 h-10 rounded-full object-cover shrink-0 ring-2 ring-white bg-white"
            />
          </div>
        ) : (
          <img
            src={user?.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=100&q=80"}
            alt={user?.name || "User"}
            className="w-10 h-10 rounded-full object-cover shrink-0 ring-2 ring-emerald-100 group-hover:ring-emerald-400 transition-all shadow-xs"
          />
        )}
        <div className="absolute -bottom-1 -right-1 bg-white rounded-full p-0.5 shadow-xs border border-slate-100 opacity-80 group-hover:opacity-100 transition-opacity">
          <MoreVertical className="w-2.5 h-2.5 text-slate-600" />
        </div>
      </button>

      {/* Popover Action Menu */}
      {isOpen && (
        <div className="absolute left-0 top-full mt-2 w-56 bg-white rounded-2xl shadow-2xl border border-slate-100 py-1.5 z-50 animate-in fade-in zoom-in-95 duration-150">
          <div className="px-3.5 py-2 border-b border-slate-100 mb-1">
            <div className="text-xs font-bold text-slate-800 flex items-center flex-wrap gap-1">
              <span className="truncate max-w-full">{user.name}</span>
              {!isTargetPage && <TierBadge user={tierSource} compact />}
              {isTargetPage && (
                <span
                  title="官方粉專"
                  aria-label="官方粉專"
                  className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 shrink-0"
                >
                  <BadgeCheck className="w-3 h-3" />
                </span>
              )}
            </div>
            <div className="text-[10px] text-slate-400 truncate mt-0.5">
              {formatHandle(user.handle)}
            </div>
          </div>

          {/* View Profile or Page */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              setIsOpen(false);
              onViewProfile(user.id);
            }}
            className="w-full px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2 transition-colors cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
            <span>{isTargetPage ? "查看粉專" : "檢視個人檔案"}</span>
          </button>

          {!isSelf && (
            <>
              {/* Block / Unblock - Only show for regular users */}
              {!isTargetPage && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsOpen(false);
                    onToggleBlock(user.id);
                  }}
                  className={`w-full px-3.5 py-2 text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer ${
                    isBlocked
                      ? "text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                      : "text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  }`}
                >
                  {isBlocked ? (
                    <>
                      <UserCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>解除封鎖</span>
                    </>
                  ) : (
                    <>
                      <UserX className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                      <span>封鎖此使用者</span>
                    </>
                  )}
                </button>
              )}

              {/* Report (disabled for admins and official fan pages) */}
              {!isTargetProtected && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsOpen(false);
                    onOpenReport(user);
                  }}
                  className="w-full px-3.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5 text-rose-500" />
                  <span>檢舉與安全審查</span>
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
