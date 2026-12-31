import { User } from "../types";

export type PlanTier = "free" | "plus" | "pro" | "max";

export type AvatarFrameId =
  | "default"
  | "mint"
  | "sunset"
  | "ocean"
  | "royal"
  | "aurora";

export type ProfileThemeColorId =
  | "emerald"
  | "sky"
  | "violet"
  | "rose"
  | "amber"
  | "slate";

export interface PlanDefinition {
  tier: PlanTier;
  name: string;
  tagline: string;
  monthlyPrice: number;
  yearlyPrice: number;
  priceNote?: string;
  aiDailyLimit: number;
  postUploadLimitMb: number;
  chatUploadLimitMb: number;
  adFree: boolean;
  adEveryNPosts: number;
  maxPinnedPosts: number;
  maxDrafts: number;
  editWindowMinutes: number;
  maxScheduleDays: number;
  canUseAdvancedAi: boolean;
  canUseBrandVoiceAi: boolean;
  canUseCommentSentiment: boolean;
  canUseBasicAnalytics: boolean;
  canUseFullAnalytics: boolean;
  canUseOfficialLinks: boolean;
  canUseAutoReply: boolean;
  canUseTeamRoles: boolean;
  canUseCustomFrame: boolean;
  canUseThemeColor: boolean;
  canUseCreatorTag: boolean;
  feedBoost: number;
  commentBoost: number;
  searchBoost: number;
  feedbackPriorityRank: number;
  highlights: string[];
}

export const PLAN_DEFINITIONS: Record<PlanTier, PlanDefinition> = {
  free: {
    tier: "free",
    name: "免費版",
    tagline: "一般日常使用",
    monthlyPrice: 0,
    yearlyPrice: 0,
    aiDailyLimit: 15,
    postUploadLimitMb: 25,
    chatUploadLimitMb: 1,
    adFree: false,
    adEveryNPosts: 7,
    maxPinnedPosts: 0,
    maxDrafts: 3,
    editWindowMinutes: 0,
    maxScheduleDays: 0,
    canUseAdvancedAi: false,
    canUseBrandVoiceAi: false,
    canUseCommentSentiment: false,
    canUseBasicAnalytics: false,
    canUseFullAnalytics: false,
    canUseOfficialLinks: false,
    canUseAutoReply: false,
    canUseTeamRoles: false,
    canUseCustomFrame: false,
    canUseThemeColor: false,
    canUseCreatorTag: false,
    feedBoost: 0,
    commentBoost: 0,
    searchBoost: 0,
    feedbackPriorityRank: 0,
    highlights: [
      "日常發文與互動功能",
      "ualbber.AI 每日 15 次",
      "貼文單檔上限 25 MB",
      "私訊單檔上限 1 MB",
    ],
  },
  plus: {
    tier: "plus",
    name: "ualbber plus",
    tagline: "個人輕量升級",
    monthlyPrice: 30,
    yearlyPrice: 300,
    priceNote: "年繳省 2 個月",
    aiDailyLimit: 30,
    postUploadLimitMb: 50,
    chatUploadLimitMb: 26,
    adFree: true,
    adEveryNPosts: 0,
    maxPinnedPosts: 1,
    maxDrafts: 5,
    editWindowMinutes: 5,
    maxScheduleDays: 7,
    canUseAdvancedAi: false,
    canUseBrandVoiceAi: false,
    canUseCommentSentiment: false,
    canUseBasicAnalytics: false,
    canUseFullAnalytics: false,
    canUseOfficialLinks: false,
    canUseAutoReply: false,
    canUseTeamRoles: false,
    canUseCustomFrame: false,
    canUseThemeColor: false,
    canUseCreatorTag: false,
    feedBoost: 4.5,
    commentBoost: 3.5,
    searchBoost: 2,
    feedbackPriorityRank: 1,
    highlights: [
      "動態牆完全免廣告",
      "薄荷綠漸層專屬頭像外框",
      "ualbber.AI 每日 30 次",
      "貼文 50 MB / 私訊 26 MB",
      "意見回饋優先處理",
    ],
  },
  pro: {
    tier: "pro",
    name: "ualbber pro",
    tagline: "重度創作者／進階玩家",
    monthlyPrice: 99,
    yearlyPrice: 990,
    priceNote: "年繳省 2 個月",
    aiDailyLimit: 150,
    postUploadLimitMb: 200,
    chatUploadLimitMb: 100,
    adFree: true,
    adEveryNPosts: 0,
    maxPinnedPosts: 3,
    maxDrafts: 30,
    editWindowMinutes: 15,
    maxScheduleDays: 30,
    canUseAdvancedAi: true,
    canUseBrandVoiceAi: false,
    canUseCommentSentiment: false,
    canUseBasicAnalytics: true,
    canUseFullAnalytics: false,
    canUseOfficialLinks: false,
    canUseAutoReply: false,
    canUseTeamRoles: false,
    canUseCustomFrame: true,
    canUseThemeColor: true,
    canUseCreatorTag: true,
    feedBoost: 6.5,
    commentBoost: 5,
    searchBoost: 4,
    feedbackPriorityRank: 2,
    highlights: [
      "包含 plus 全部免廣告與專屬權益",
      "ualbber.AI 每日 150 次＋長串文摘要／語氣改寫",
      "貼文 200 MB / 私訊 100 MB",
      "進階頭像外框、主頁主題色、創作者標籤",
      "排程 30 天、30 篇草稿箱、15 分鐘編輯、置頂 3 則",
      "基礎數據分析（曝光、互動率、熱門時段）",
    ],
  },
  max: {
    tier: "max",
    name: "ualbber max",
    tagline: "品牌、商家、公眾人物／KOL",
    monthlyPrice: 599,
    yearlyPrice: 5990,
    priceNote: "需經人工／文件審核",
    aiDailyLimit: 500,
    postUploadLimitMb: 1024,
    chatUploadLimitMb: 1024,
    adFree: true,
    adEveryNPosts: 0,
    maxPinnedPosts: 5,
    maxDrafts: 100,
    editWindowMinutes: 60,
    maxScheduleDays: 365,
    canUseAdvancedAi: true,
    canUseBrandVoiceAi: true,
    canUseCommentSentiment: true,
    canUseBasicAnalytics: true,
    canUseFullAnalytics: true,
    canUseOfficialLinks: true,
    canUseAutoReply: true,
    canUseTeamRoles: true,
    canUseCustomFrame: true,
    canUseThemeColor: true,
    canUseCreatorTag: true,
    feedBoost: 8.5,
    commentBoost: 6.5,
    searchBoost: 7,
    feedbackPriorityRank: 3,
    highlights: [
      "包含 pro 全部權益與優先處理佇列",
      "專屬官方認證標章（含驗證日期顯示）",
      "ualbber.AI 高用量彈性額度＋品牌風格記憶＋留言情緒摘要",
      "貼文 1 GB / 私訊 1 GB 大容量上傳",
      "關鍵字／留言自動回覆、長週期排程、多則公告置頂",
      "完整數據分析（點擊率、造訪來源、報表匯出）",
      "主頁官方按鈕、搜尋優先推薦、多人團隊／小編權限",
    ],
  },
};

export const PLAN_ORDER: PlanTier[] = ["free", "plus", "pro", "max"];

const TIER_RANK: Record<PlanTier, number> = {
  free: 0,
  plus: 1,
  pro: 2,
  max: 3,
};

export function getEffectivePlanTier(
  user?: Partial<Pick<User, "planTier" | "isPlus" | "plusExpiresAt">> | null
): PlanTier {
  if (!user) return "free";
  if (user.plusExpiresAt) {
    const exp = new Date(user.plusExpiresAt).getTime();
    if (!Number.isNaN(exp) && exp < Date.now()) {
      return "free";
    }
  }
  const explicit = user.planTier;
  if (explicit === "max" || explicit === "pro" || explicit === "plus" || explicit === "free") {
    return explicit;
  }
  return user.isPlus ? "plus" : "free";
}

export function getPlanLimits(
  user?: Partial<Pick<User, "planTier" | "isPlus" | "plusExpiresAt">> | null
): PlanDefinition {
  return PLAN_DEFINITIONS[getEffectivePlanTier(user)];
}

export function hasPlanTier(
  user: Partial<Pick<User, "planTier" | "isPlus" | "plusExpiresAt">> | null | undefined,
  minTier: PlanTier
): boolean {
  return TIER_RANK[getEffectivePlanTier(user)] >= TIER_RANK[minTier];
}

export function formatUploadLimitLabel(mb: number): string {
  if (mb >= 1024) {
    const gb = mb / 1024;
    return Number.isInteger(gb) ? `${gb} GB` : `${gb.toFixed(1)} GB`;
  }
  return `${mb} MB`;
}

export function formatVerifiedDate(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("zh-TW", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

export interface AvatarFrameOption {
  id: AvatarFrameId;
  label: string;
  minTier: PlanTier;
  ringClass: string;
}

export const AVATAR_FRAME_OPTIONS: AvatarFrameOption[] = [
  {
    id: "default",
    label: "標準外框",
    minTier: "free",
    ringClass: "ring-2 ring-emerald-100",
  },
  {
    id: "mint",
    label: "薄荷綠漸層",
    minTier: "plus",
    ringClass: "bg-gradient-to-tr from-emerald-300 via-teal-300 to-emerald-500",
  },
  {
    id: "sunset",
    label: "暖陽珊瑚",
    minTier: "pro",
    ringClass: "bg-gradient-to-tr from-amber-300 via-orange-400 to-rose-400",
  },
  {
    id: "ocean",
    label: "湛藍海浪",
    minTier: "pro",
    ringClass: "bg-gradient-to-tr from-sky-400 via-cyan-300 to-blue-500",
  },
  {
    id: "royal",
    label: "暮光紫晶",
    minTier: "pro",
    ringClass: "bg-gradient-to-tr from-violet-500 via-fuchsia-400 to-indigo-500",
  },
  {
    id: "aurora",
    label: "流光認證",
    minTier: "max",
    ringClass: "bg-gradient-to-tr from-amber-300 via-emerald-400 to-sky-500",
  },
];

export function getResolvedAvatarFrame(
  user?: Partial<Pick<User, "planTier" | "isPlus" | "plusExpiresAt" | "avatarFrame">> | null
): AvatarFrameOption {
  const tier = getEffectivePlanTier(user);
  const requested = user?.avatarFrame;
  if (requested) {
    const matched = AVATAR_FRAME_OPTIONS.find((f) => f.id === requested);
    if (matched && TIER_RANK[tier] >= TIER_RANK[matched.minTier]) {
      return matched;
    }
  }
  if (tier === "max") return AVATAR_FRAME_OPTIONS.find((f) => f.id === "aurora")!;
  if (tier === "pro") return AVATAR_FRAME_OPTIONS.find((f) => f.id === "royal")!;
  if (tier === "plus") return AVATAR_FRAME_OPTIONS.find((f) => f.id === "mint")!;
  return AVATAR_FRAME_OPTIONS[0];
}

export interface ProfileThemeOption {
  id: ProfileThemeColorId;
  label: string;
  bannerClass: string;
  accentBadgeClass: string;
  accentBtnClass: string;
  swatchClass: string;
}

export const PROFILE_THEME_OPTIONS: ProfileThemeOption[] = [
  {
    id: "emerald",
    label: "經典薄荷",
    bannerClass: "from-emerald-50 via-teal-50/60 to-white",
    accentBadgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    accentBtnClass: "bg-emerald-600 hover:bg-emerald-700 text-white",
    swatchClass: "bg-emerald-500",
  },
  {
    id: "sky",
    label: "晴空蔚藍",
    bannerClass: "from-sky-50 via-cyan-50/60 to-white",
    accentBadgeClass: "bg-sky-50 text-sky-700 border-sky-200",
    accentBtnClass: "bg-sky-600 hover:bg-sky-700 text-white",
    swatchClass: "bg-sky-500",
  },
  {
    id: "violet",
    label: "極光紫韻",
    bannerClass: "from-violet-50 via-fuchsia-50/50 to-white",
    accentBadgeClass: "bg-violet-50 text-violet-700 border-violet-200",
    accentBtnClass: "bg-violet-600 hover:bg-violet-700 text-white",
    swatchClass: "bg-violet-500",
  },
  {
    id: "rose",
    label: "櫻花粉黛",
    bannerClass: "from-rose-50 via-pink-50/50 to-white",
    accentBadgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    accentBtnClass: "bg-rose-600 hover:bg-rose-700 text-white",
    swatchClass: "bg-rose-500",
  },
  {
    id: "amber",
    label: "晨曦琥珀",
    bannerClass: "from-amber-50 via-orange-50/50 to-white",
    accentBadgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    accentBtnClass: "bg-amber-600 hover:bg-amber-700 text-white",
    swatchClass: "bg-amber-500",
  },
  {
    id: "slate",
    label: "極簡曜石",
    bannerClass: "from-slate-100 via-slate-50 to-white",
    accentBadgeClass: "bg-slate-100 text-slate-700 border-slate-300",
    accentBtnClass: "bg-slate-900 hover:bg-slate-800 text-white",
    swatchClass: "bg-slate-800",
  },
];

export function getResolvedProfileTheme(
  user?: Partial<Pick<User, "planTier" | "isPlus" | "plusExpiresAt" | "profileThemeColor">> | null
): ProfileThemeOption {
  if (hasPlanTier(user, "pro") && user?.profileThemeColor) {
    const matched = PROFILE_THEME_OPTIONS.find((t) => t.id === user.profileThemeColor);
    if (matched) return matched;
  }
  return PROFILE_THEME_OPTIONS[0];
}

export function normalizeSafeOfficialHref(raw?: string, kind?: "website" | "store" | "contact"): string | null {
  const val = (raw || "").trim();
  if (!val) return null;
  if (kind === "contact") {
    if (val.includes("@") && !val.startsWith("http") && !val.startsWith("mailto:")) {
      return `mailto:${val}`;
    }
    if (/^[+\d\s\-()]{6,25}$/.test(val)) {
      return `tel:${val.replace(/\s+/g, "")}`;
    }
  }
  try {
    const candidate = /^https?:\/\//i.test(val) || /^mailto:/i.test(val) || /^tel:/i.test(val)
      ? val
      : `https://${val}`;
    const parsed = new URL(candidate);
    if (["https:", "http:", "mailto:", "tel:"].includes(parsed.protocol)) {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

export function neutralizeCsvCell(value: unknown): string {
  const raw = String(value ?? "");
  // Prevent spreadsheet formula injection (=, +, -, @, tab, CR)
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}
