import React from "react";
import { BadgeCheck, Crown, Sparkles } from "lucide-react";
import { User } from "../types";
import {
  formatVerifiedDate,
  getEffectivePlanTier,
} from "../lib/planConfig";

interface TierBadgeProps {
  user?: Partial<Pick<User, "planTier" | "isPlus" | "plusExpiresAt" | "isVerifiedOfficial" | "verifiedAt" | "creatorTag">> | null;
  showCreatorTag?: boolean;
  showVerifiedDateInline?: boolean;
  compact?: boolean;
}

export const TierBadge: React.FC<TierBadgeProps> = ({
  user,
  showCreatorTag = false,
  showVerifiedDateInline = false,
  compact = false,
}) => {
  if (!user) return null;
  const tier = getEffectivePlanTier(user);
  const verifiedDate = formatVerifiedDate(user.verifiedAt);
  const isOfficial = Boolean(user.isVerifiedOfficial || tier === "max");

  return (
    <>
      {isOfficial && (
        <span
          title={verifiedDate ? `官方認證 · 驗證於 ${verifiedDate}` : "官方認證帳號"}
          className={`inline-flex items-center gap-0.5 rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 text-white font-black shrink-0 whitespace-nowrap leading-none shadow-2xs ${
            compact ? "px-1.5 py-0.5 text-[9px]" : "px-2 py-0.5 text-[10px]"
          }`}
        >
          <BadgeCheck className={compact ? "w-2.5 h-2.5 shrink-0" : "w-3 h-3 shrink-0"} />
          <span>{showVerifiedDateInline && verifiedDate ? `官方認證 · ${verifiedDate}` : "官方認證"}</span>
        </span>
      )}
      {!isOfficial && tier === "pro" && (
        <span
          className={`inline-flex items-center gap-0.5 rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white font-black shrink-0 whitespace-nowrap leading-none shadow-2xs ${
            compact ? "px-1.5 py-0.5 text-[9px]" : "px-1.5 py-0.5 text-[10px]"
          }`}
        >
          <Crown className={compact ? "w-2.5 h-2.5 shrink-0" : "w-2.5 h-2.5 shrink-0"} />
          <span>PRO</span>
        </span>
      )}
      {!isOfficial && tier === "plus" && (
        <span
          className={`inline-flex items-center gap-0.5 rounded-full bg-gradient-to-r from-emerald-400 to-teal-500 text-white font-black shrink-0 whitespace-nowrap leading-none shadow-2xs ${
            compact ? "px-1.5 py-0.5 text-[9px]" : "px-1.5 py-0.5 text-[10px]"
          }`}
        >
          <Sparkles className={compact ? "w-2.5 h-2.5 shrink-0" : "w-2.5 h-2.5 shrink-0"} />
          <span>PLUS</span>
        </span>
      )}
      {showCreatorTag && user.creatorTag && (tier === "pro" || tier === "max") && (
        <span className="inline-flex items-center rounded-full bg-slate-100 border border-slate-200 text-slate-700 font-bold text-[10px] px-1.5 py-0.5 shrink-0 whitespace-nowrap leading-none">
          {user.creatorTag}
        </span>
      )}
    </>
  );
};
