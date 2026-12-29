import React from "react";
import { User } from "../types";
import { checkIsAdmin, checkIsFriend, checkIsGuest } from "../utils";
import { Crown, AtSign, Sparkles } from "lucide-react";
import { UALBBER_AI_USER } from "../data";

interface MentionPopupProps {
  users: User[];
  currentUser?: User | null;
  query: string;
  onSelectUser: (user: User) => void;
  onClose: () => void;
  placement?: "top" | "bottom";
}

const isAiAccount = (u?: Partial<User> | null): boolean => {
  if (!u) return false;
  const idLower = (u.id || "").trim().toLowerCase();
  const unameLower = (u.username || "").replace(/^@+/, "").trim().toLowerCase();
  return idLower === "ualbber_ai_bot" || unameLower === "ualbber.ai";
};

const isFriendBetween = (currentUser: User | null | undefined, target: User): boolean => {
  if (!currentUser || !target) return false;
  if (
    checkIsFriend(currentUser, target.id) ||
    (target.username && checkIsFriend(currentUser, target.username))
  ) {
    return true;
  }
  return Boolean(
    target.friends?.some(
      (fid) =>
        fid === currentUser.id ||
        (currentUser.username && fid.toLowerCase() === currentUser.username.toLowerCase())
    )
  );
};

export function checkMentionTrigger(
  text: string,
  selectionStart: number
): { isMentioning: boolean; query: string; matchIndex: number } | null {
  const textBeforeCursor = text.slice(0, selectionStart);
  const match = textBeforeCursor.match(/@([^\s]*)$/);
  if (!match) return null;

  const query = match[1];
  const matchIndex = textBeforeCursor.lastIndexOf("@");

  // Allow English letters (a-z, A-Z), digits (0-9), underscore (_), and dot (.) after @ for handles like ualbber.ai
  const isOnlyEnglishAndNumbers = /^[a-zA-Z0-9_.]*$/.test(query);

  if (!isOnlyEnglishAndNumbers) {
    return null;
  }

  return { isMentioning: true, query, matchIndex };
}

export const MentionPopup: React.FC<MentionPopupProps> = ({
  users,
  currentUser,
  query,
  onSelectUser,
  placement = "top",
}) => {
  const positionClass =
    placement === "bottom"
      ? "absolute top-full mt-2 left-0 right-0 z-50"
      : "absolute bottom-full mb-2 left-0 right-0 z-50";
  // Only allow friends of currentUser and UALBBER_AI_USER, deduplicated and excluding guests/banned/self
  const allowedUsers = React.useMemo(() => {
    const seenKeys = new Set<string>();
    const result: User[] = [];

    const userList = [...(users || [])];
    if (!userList.some((u) => isAiAccount(u))) {
      userList.unshift(UALBBER_AI_USER);
    }

    for (const u of userList) {
      if (!u || checkIsGuest(u) || u.isBanned) continue;
      if (currentUser?.id && u.id === currentUser.id) continue;

      const allowed = isAiAccount(u) || isFriendBetween(currentUser, u);
      if (!allowed) continue;

      const handleKey = (u.username || "").replace(/^@/, "").trim().toLowerCase();
      const nameKey = (u.name || "").trim().toLowerCase();
      const idKey = (u.id || "").trim().toLowerCase();
      const primaryKey = handleKey || idKey || nameKey;

      if (!primaryKey || seenKeys.has(primaryKey)) continue;
      seenKeys.add(primaryKey);
      result.push(u);
    }

    return result;
  }, [users, currentUser]);

  // Sort: AI first, then friends alphabetically by name
  const sortedUsers = React.useMemo(() => {
    return [...allowedUsers].sort((a, b) => {
      const aAi = isAiAccount(a);
      const bAi = isAiAccount(b);
      if (aAi && !bAi) return -1;
      if (!aAi && bAi) return 1;
      return (a.name || "").localeCompare(b.name || "");
    });
  }, [allowedUsers]);

  // Filter users based on English search query (also match 'ai' for ualbber.ai)
  const filteredUsers = React.useMemo(() => {
    const q = query.toLowerCase().trim();
    if (!q) return sortedUsers;
    return sortedUsers.filter((u) => {
      const uname = (u.username || "").toLowerCase();
      const name = (u.name || "").toLowerCase();
      if (isAiAccount(u) && (q === "ai" || q.startsWith("ai") || "ualbber.ai".includes(q))) {
        return true;
      }
      return uname.includes(q) || name.includes(q);
    });
  }, [sortedUsers, query]);

  if (filteredUsers.length === 0) {
    return (
      <div className={`${positionClass} bg-white/95 backdrop-blur-md rounded-2xl shadow-xl border border-slate-200/90 p-2.5 text-center text-xs text-slate-400 animate-fadeIn`}>
        <div className="flex items-center justify-center gap-1.5 text-slate-400">
          <AtSign className="w-3.5 h-3.5" />
          <span>
            {query ? `未找到與 "${query}" 符合的好友或 AI` : "僅可標記好友或 @ualbber.ai"}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className={`${positionClass} bg-white/95 backdrop-blur-md rounded-2xl shadow-2xl border border-emerald-100 max-h-56 overflow-y-auto p-1.5 space-y-0.5 animate-fadeIn`}>
      <div className="px-2.5 py-1 text-[10px] font-bold text-slate-400 border-b border-slate-100 flex items-center justify-between">
        <span>選擇標記對象 (僅限好友與 AI)</span>
        <span className="text-[9px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded-full font-mono">
          @{query || "輸入英文搜尋"}
        </span>
      </div>

      <div className="py-0.5 space-y-0.5">
        {filteredUsers.slice(0, 10).map((u) => {
          const isAi = isAiAccount(u);
          const isAdmin = !isAi && checkIsAdmin({ name: u.name, username: u.username, email: u.email, id: u.id });
          return (
            <button
              key={u.id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault(); // Prevent input blur while typing
                onSelectUser(u);
              }}
              className={`w-full px-2.5 py-1.5 rounded-xl flex items-center justify-between text-xs transition-colors cursor-pointer text-left ${
                isAi
                  ? "bg-emerald-50/70 hover:bg-emerald-100/80 border border-emerald-200/60"
                  : "hover:bg-emerald-50 text-slate-700"
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <img
                  src={
                    u.avatar ||
                    "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80"
                  }
                  alt={u.name}
                  className="w-6 h-6 rounded-full object-cover shrink-0 border border-slate-200"
                />
                <div className="truncate">
                  <div className="font-bold text-slate-800 flex items-center gap-1">
                    <span className="truncate">{u.name}</span>
                    {isAi && (
                      <Sparkles className="w-3 h-3 text-emerald-500 shrink-0" />
                    )}
                    {isAdmin && (
                      <Crown
                        className="w-3 h-3 text-amber-500 fill-amber-400 shrink-0"
                        title="ualbber 官方管理員"
                      />
                    )}
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono">
                    @{u.username || "user"}
                  </div>
                </div>
              </div>

              {isAi ? (
                <span className="text-[10px] bg-emerald-600 text-white font-bold px-1.5 py-0.5 rounded-md shrink-0 shadow-2xs">
                  AI 助手
                </span>
              ) : (
                <span className="text-[10px] bg-slate-100 text-slate-600 font-bold px-1.5 py-0.5 rounded-md shrink-0">
                  好友
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
