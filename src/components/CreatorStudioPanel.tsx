import React, { useMemo, useState } from "react";
import { backdropCloseHandlers } from "../lib/backdropClose";
import {
  BarChart3,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Lock,
  MessageSquareText,
  Palette,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Store,
  Trash2,
  Users,
  X,
  Mail,
} from "lucide-react";
import {
  AccountTeamMember,
  AutoReplyRule,
  BrandVoiceConfig,
  OfficialProfileLinks,
  Post,
  PostDraft,
  User,
} from "../types";
import {
  AVATAR_FRAME_OPTIONS,
  AvatarFrameId,
  PROFILE_THEME_OPTIONS,
  ProfileThemeColorId,
  formatUploadLimitLabel,
  getEffectivePlanTier,
  getPlanLimits,
  hasPlanTier,
  neutralizeCsvCell,
  normalizeSafeOfficialHref,
} from "../lib/planConfig";
import { showConfirm, showToast } from "../lib/appDialog";

export type StudioTab =
  | "appearance"
  | "analytics"
  | "drafts"
  | "autoreply"
  | "brand"
  | "team";

interface CreatorStudioPanelProps {
  isOpen: boolean;
  initialTab?: StudioTab;
  user: User;
  allUsers: User[];
  userPosts: Post[];
  drafts: PostDraft[];
  onClose: () => void;
  onSaveSettings: (updates: Partial<User>) => Promise<void> | void;
  onLoadDraft: (draft: PostDraft) => void;
  onDeleteDraft: (draftId: string) => Promise<void> | void;
  onOpenPlan: () => void;
}

const STUDIO_TABS: { id: StudioTab; label: string; minTier?: "pro" | "max" }[] = [
  { id: "appearance", label: "外觀與主頁" },
  { id: "analytics", label: "數據分析", minTier: "pro" },
  { id: "drafts", label: "草稿箱" },
  { id: "autoreply", label: "自動回覆", minTier: "max" },
  { id: "brand", label: "品牌風格", minTier: "max" },
  { id: "team", label: "團隊權限", minTier: "max" },
];

const SOURCE_LABELS: Record<string, string> = {
  feed: "動態牆",
  search: "探索搜尋",
  profile: "個人主頁",
  share: "分享連結",
};

export const CreatorStudioPanel: React.FC<CreatorStudioPanelProps> = ({
  isOpen,
  initialTab = "appearance",
  user,
  allUsers,
  userPosts,
  drafts,
  onClose,
  onSaveSettings,
  onLoadDraft,
  onDeleteDraft,
  onOpenPlan,
}) => {
  const [activeTab, setActiveTab] = useState<StudioTab>(initialTab);
  const [isSaving, setIsSaving] = useState(false);

  const tier = getEffectivePlanTier(user);
  const limits = getPlanLimits(user);
  const isPro = hasPlanTier(user, "pro");
  const isMax = hasPlanTier(user, "max");

  // Appearance state
  const [avatarFrame, setAvatarFrame] = useState<AvatarFrameId>(
    user.avatarFrame || "default"
  );
  const [themeColor, setThemeColor] = useState<ProfileThemeColorId>(
    user.profileThemeColor || "emerald"
  );
  const [creatorTag, setCreatorTag] = useState<string>(user.creatorTag || "");
  const [officialLinks, setOfficialLinks] = useState<OfficialProfileLinks>({
    website: user.officialLinks?.website || "",
    websiteLabel: user.officialLinks?.websiteLabel || "",
    store: user.officialLinks?.store || "",
    storeLabel: user.officialLinks?.storeLabel || "",
    contact: user.officialLinks?.contact || "",
    contactLabel: user.officialLinks?.contactLabel || "",
  });

  // Brand voice state
  const [brandVoice, setBrandVoice] = useState<BrandVoiceConfig>({
    tone: user.brandVoice?.tone || "",
    keywords: user.brandVoice?.keywords || "",
    styleNotes: user.brandVoice?.styleNotes || "",
  });

  // Auto reply rules state
  const [autoReplyRules, setAutoReplyRules] = useState<AutoReplyRule[]>(
    Array.isArray(user.autoReplyRules) ? user.autoReplyRules : []
  );
  const [newKeyword, setNewKeyword] = useState("");
  const [newReplyText, setNewReplyText] = useState("");

  // Team members state
  const [teamMembers, setTeamMembers] = useState<AccountTeamMember[]>(
    Array.isArray(user.teamMembers) ? user.teamMembers : []
  );
  const [memberHandleInput, setMemberHandleInput] = useState("");
  const [memberRole, setMemberRole] = useState<"admin" | "editor" | "responder">("editor");

  const wasOpenRef = React.useRef(false);

  React.useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setActiveTab(initialTab);
      setAvatarFrame(user.avatarFrame || "default");
      setThemeColor(user.profileThemeColor || "emerald");
      setCreatorTag(user.creatorTag || "");
      setOfficialLinks({
        website: user.officialLinks?.website || "",
        websiteLabel: user.officialLinks?.websiteLabel || "",
        store: user.officialLinks?.store || "",
        storeLabel: user.officialLinks?.storeLabel || "",
        contact: user.officialLinks?.contact || "",
        contactLabel: user.officialLinks?.contactLabel || "",
      });
      setBrandVoice({
        tone: user.brandVoice?.tone || "",
        keywords: user.brandVoice?.keywords || "",
        styleNotes: user.brandVoice?.styleNotes || "",
      });
      setAutoReplyRules(Array.isArray(user.autoReplyRules) ? user.autoReplyRules : []);
      setTeamMembers(Array.isArray(user.teamMembers) ? user.teamMembers : []);
    } else if (isOpen) {
      setAutoReplyRules(Array.isArray(user.autoReplyRules) ? user.autoReplyRules : []);
      setTeamMembers(Array.isArray(user.teamMembers) ? user.teamMembers : []);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, initialTab, user]);

  // Real analytics computed from user's actual posts
  const analytics = useMemo(() => {
    const published = userPosts.filter(
      (p) => !p.scheduledAt || new Date(p.scheduledAt).getTime() <= Date.now()
    );
    let totalViews = 0;
    let totalLikes = 0;
    let totalComments = 0;
    let totalLinkClicks = 0;
    const hourBuckets = new Array(24).fill(0);
    const sourceTotals: Record<string, number> = {
      feed: 0,
      search: 0,
      profile: 0,
      share: 0,
    };

    published.forEach((p) => {
      const likes = Number(p.likes || 0);
      const comments = Number(p.commentsCount || 0);
      const views = Number(p.viewCount || 0);
      const linkClicks = Number(p.linkClickCount || 0);
      totalViews += views;
      totalLikes += likes;
      totalComments += comments;
      totalLinkClicks += linkClicks;

      const d = new Date(p.createdAt);
      if (!Number.isNaN(d.getTime())) {
        const weight = 1 + likes + comments;
        hourBuckets[d.getHours()] += weight;
      }

      if (p.sourceCounts && typeof p.sourceCounts === "object") {
        Object.entries(p.sourceCounts).forEach(([k, v]) => {
          sourceTotals[k] = (sourceTotals[k] || 0) + Number(v || 0);
        });
      }
    });

    const engagements = totalLikes + totalComments;
    const engagementRate = totalViews > 0 ? (engagements / totalViews) * 100 : 0;
    const ctr = totalViews > 0 ? (totalLinkClicks / totalViews) * 100 : 0;

    let bestHour = -1;
    let bestScore = 0;
    hourBuckets.forEach((score, h) => {
      if (score > bestScore) {
        bestScore = score;
        bestHour = h;
      }
    });

    const peakHourLabel =
      bestHour >= 0
        ? `${String(bestHour).padStart(2, "0")}:00 - ${String((bestHour + 1) % 24).padStart(2, "0")}:00`
        : "資料累積中";

    const topPosts = [...published]
      .sort(
        (a, b) =>
          (Number(b.viewCount || 0) + Number(b.likes || 0) * 3) -
          (Number(a.viewCount || 0) + Number(a.likes || 0) * 3)
      )
      .slice(0, 5);

    const totalSources = Object.values(sourceTotals).reduce((a, b) => a + b, 0);

    return {
      postCount: published.length,
      totalViews,
      totalLikes,
      totalComments,
      totalLinkClicks,
      engagementRate,
      ctr,
      peakHourLabel,
      hourBuckets,
      sourceTotals,
      totalSources,
      topPosts,
    };
  }, [userPosts]);

  if (!isOpen) return null;

  const handleSaveAppearance = async () => {
    const cleanedLinks: OfficialProfileLinks = {};
    if (isMax) {
      if (officialLinks.website?.trim()) {
        if (!normalizeSafeOfficialHref(officialLinks.website, "website")) {
          showToast("官方網站網址格式不正確，請確認是否為一般網址。", "error");
          return;
        }
        cleanedLinks.website = officialLinks.website.trim();
        cleanedLinks.websiteLabel = (officialLinks.websiteLabel || "官方網站").trim().slice(0, 20);
      }
      if (officialLinks.store?.trim()) {
        if (!normalizeSafeOfficialHref(officialLinks.store, "store")) {
          showToast("門市／商店網址格式不正確，請確認是否為一般網址。", "error");
          return;
        }
        cleanedLinks.store = officialLinks.store.trim();
        cleanedLinks.storeLabel = (officialLinks.storeLabel || "官方商店").trim().slice(0, 20);
      }
      if (officialLinks.contact?.trim()) {
        if (!normalizeSafeOfficialHref(officialLinks.contact, "contact")) {
          showToast("聯絡方式格式不正確，可填信箱、電話或網址。", "error");
          return;
        }
        cleanedLinks.contact = officialLinks.contact.trim();
        cleanedLinks.contactLabel = (officialLinks.contactLabel || "聯絡我們").trim().slice(0, 20);
      }
    }

    setIsSaving(true);
    try {
      await onSaveSettings({
        avatarFrame,
        ...(isPro ? { profileThemeColor: themeColor, creatorTag: creatorTag.trim().slice(0, 24) } : {}),
        ...(isMax ? { officialLinks: cleanedLinks } : {}),
      });
      showToast("外觀與主頁設定已儲存！", "success");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveBrandVoice = async () => {
    setIsSaving(true);
    try {
      await onSaveSettings({
        brandVoice: {
          tone: (brandVoice.tone || "").trim().slice(0, 80),
          keywords: (brandVoice.keywords || "").trim().slice(0, 200),
          styleNotes: (brandVoice.styleNotes || "").trim().slice(0, 400),
        },
      });
      showToast("品牌風格記憶已更新！", "success");
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddAutoReplyRule = async () => {
    const kw = newKeyword.trim();
    const reply = newReplyText.trim();
    if (!kw || !reply) {
      showToast("請同時填寫觸發關鍵字與自動回覆內容。", "error");
      return;
    }
    if (autoReplyRules.length >= 20) {
      showToast("最多可設定 20 組自動回覆規則。", "error");
      return;
    }
    const next: AutoReplyRule[] = [
      {
        id: `ar_${Date.now()}`,
        keyword: kw.slice(0, 40),
        replyText: reply.slice(0, 300),
        enabled: true,
        createdAt: new Date().toISOString(),
      },
      ...autoReplyRules,
    ];
    setAutoReplyRules(next);
    setNewKeyword("");
    setNewReplyText("");
    await onSaveSettings({ autoReplyRules: next });
    showToast("已新增自動回覆規則！", "success");
  };

  const handleToggleRule = async (ruleId: string) => {
    const next = autoReplyRules.map((r) =>
      r.id === ruleId ? { ...r, enabled: !r.enabled } : r
    );
    setAutoReplyRules(next);
    await onSaveSettings({ autoReplyRules: next });
  };

  const handleDeleteRule = async (ruleId: string) => {
    const next = autoReplyRules.filter((r) => r.id !== ruleId);
    setAutoReplyRules(next);
    await onSaveSettings({ autoReplyRules: next });
    showToast("已移除該規則。", "info");
  };

  const handleAddTeamMember = async () => {
    const cleaned = memberHandleInput.trim().replace(/^@/, "").toLowerCase();
    if (!cleaned) {
      showToast("請輸入要邀請的帳號名稱。", "error");
      return;
    }
    if (teamMembers.length >= 15) {
      showToast("團隊成員上限為 15 位。", "error");
      return;
    }
    const matchedUser = allUsers.find(
      (u) =>
        (u.username || "").toLowerCase() === cleaned ||
        (u.name || "").toLowerCase() === cleaned ||
        u.id === cleaned
    );
    if (teamMembers.some((m) => m.handle.toLowerCase() === cleaned || (matchedUser && m.userId === matchedUser.id))) {
      showToast("這位成員已經在團隊清單中了。", "info");
      return;
    }
    const member: AccountTeamMember = {
      id: `tm_${Date.now()}`,
      userId: matchedUser?.id,
      handle: matchedUser?.username ? `@${matchedUser.username}` : `@${cleaned}`,
      name: matchedUser?.name || cleaned,
      role: memberRole,
      addedAt: new Date().toISOString(),
    };
    const next = [...teamMembers, member];
    setTeamMembers(next);
    setMemberHandleInput("");
    await onSaveSettings({ teamMembers: next });
    showToast("已加入團隊成員！", "success");
  };

  const handleRemoveTeamMember = async (memberId: string) => {
    const next = teamMembers.filter((m) => m.id !== memberId);
    setTeamMembers(next);
    await onSaveSettings({ teamMembers: next });
    showToast("已移除該團隊成員。", "info");
  };

  const handleExportCsv = () => {
    if (!isMax) return;
    const headers = [
      "貼文編號",
      "發布時間",
      "內容摘要",
      "曝光次數",
      "按讚數",
      "留言數",
      "外部連結點擊",
      "點擊率(%)",
      "動態牆來源",
      "搜尋來源",
      "主頁來源",
      "分享來源",
    ];
    const rows = userPosts.map((p) => {
      const views = Number(p.viewCount || 0);
      const clicks = Number(p.linkClickCount || 0);
      const ctrVal = views > 0 ? ((clicks / views) * 100).toFixed(2) : "0.00";
      const src = p.sourceCounts || {};
      return [
        neutralizeCsvCell(p.id),
        neutralizeCsvCell(p.createdAt),
        neutralizeCsvCell((p.content || "").replace(/\s+/g, " ").slice(0, 80)),
        neutralizeCsvCell(views),
        neutralizeCsvCell(p.likes || 0),
        neutralizeCsvCell(p.commentsCount || 0),
        neutralizeCsvCell(clicks),
        neutralizeCsvCell(ctrVal),
        neutralizeCsvCell(src.feed || 0),
        neutralizeCsvCell(src.search || 0),
        neutralizeCsvCell(src.profile || 0),
        neutralizeCsvCell(src.share || 0),
      ].join(",");
    });
    const csvContent = "\uFEFF" + [headers.map(neutralizeCsvCell).join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ualbber-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast("數據報表已下載！", "success");
  };

  const renderUpgradeBanner = (requiredTier: "pro" | "max", desc: string) => (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center space-y-3">
      <div className="w-11 h-11 rounded-2xl bg-slate-900 text-white mx-auto flex items-center justify-center">
        <Lock className="w-5 h-5" />
      </div>
      <div className="space-y-1">
        <h4 className="text-sm font-black text-slate-900">
          此功能需要 {requiredTier === "max" ? "ualbber max 官方認證" : "ualbber pro"}
        </h4>
        <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">{desc}</p>
      </div>
      <button
        type="button"
        onClick={() => {
          onClose();
          onOpenPlan();
        }}
        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-emerald-600 text-white text-xs font-bold transition-colors cursor-pointer"
      >
        <Sparkles className="w-3.5 h-3.5" />
        <span>前往方案比較升級</span>
      </button>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 animate-fadeIn"
      {...backdropCloseHandlers(onClose)}
    >
      <div
        className="bg-white rounded-3xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl border border-slate-100 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-gradient-to-r from-emerald-50/60 via-white to-sky-50/40">
          <div>
            <h2 className="text-base sm:text-lg font-black text-slate-900">
              創作者與官方管理中心
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              目前方案：<strong className="text-slate-800">{limits.name}</strong>
              {" · "}貼文單檔 {formatUploadLimitLabel(limits.postUploadLimitMb)}
              {" · "}置頂上限 {limits.maxPinnedPosts} 則
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full hover:bg-slate-100 text-slate-500 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-4 py-2.5 border-b border-slate-100 flex items-center gap-1.5 overflow-x-auto no-scrollbar bg-slate-50/60">
          {STUDIO_TABS.map((tab) => {
            const locked = tab.minTier ? !hasPlanTier(user, tab.minTier) : false;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-all cursor-pointer ${
                  activeTab === tab.id
                    ? "bg-slate-900 text-white shadow-xs"
                    : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/70"
                }`}
              >
                <span>{tab.label}</span>
                {locked && <Lock className="w-3 h-3 opacity-60" />}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5">
          {/* 1. Appearance & Official Links */}
          {activeTab === "appearance" && (
            <div className="space-y-6">
              {/* Avatar Frame */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <Palette className="w-4 h-4 text-emerald-600" />
                  <h3 className="text-sm font-black text-slate-900">個人頭像專屬外框</h3>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {AVATAR_FRAME_OPTIONS.map((frame) => {
                    const unlocked = hasPlanTier(user, frame.minTier);
                    const selected = avatarFrame === frame.id;
                    return (
                      <button
                        key={frame.id}
                        type="button"
                        disabled={!unlocked}
                        onClick={() => setAvatarFrame(frame.id)}
                        className={`p-3 rounded-2xl border text-left flex items-center gap-3 transition-all ${
                          selected
                            ? "border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-200"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        } ${unlocked ? "cursor-pointer" : "opacity-55 cursor-not-allowed"}`}
                      >
                        <div className={`p-[2.5px] rounded-full shrink-0 ${frame.ringClass}`}>
                          <img
                            src={user.avatar}
                            alt=""
                            className="w-9 h-9 rounded-full object-cover ring-2 ring-white bg-white"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800 truncate">
                            {frame.label}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {unlocked ? "可使用" : `${frame.minTier.toUpperCase()} 以上`}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Profile Theme Color & Creator Tag (PRO+) */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-slate-900">主頁主題色與創作者標籤</h3>
                  {!isPro && (
                    <span className="text-[10px] font-bold text-violet-700 bg-violet-50 px-2 py-0.5 rounded-full">
                      PRO 以上解鎖
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {PROFILE_THEME_OPTIONS.map((theme) => (
                    <button
                      key={theme.id}
                      type="button"
                      disabled={!isPro}
                      onClick={() => setThemeColor(theme.id)}
                      className={`p-2 rounded-xl border text-center space-y-1.5 transition-all ${
                        themeColor === theme.id
                          ? "border-slate-900 bg-slate-50 shadow-2xs"
                          : "border-slate-200 hover:border-slate-300"
                      } ${isPro ? "cursor-pointer" : "opacity-50 cursor-not-allowed"}`}
                    >
                      <div className={`w-6 h-6 rounded-full mx-auto ${theme.swatchClass}`} />
                      <div className="text-[10px] font-bold text-slate-700">{theme.label}</div>
                    </button>
                  ))}
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    創作者標籤（最多 24 字，顯示於名字旁）
                  </label>
                  <input
                    type="text"
                    disabled={!isPro}
                    value={creatorTag}
                    maxLength={24}
                    onChange={(e) => setCreatorTag(e.target.value)}
                    placeholder="例如：攝影創作者、美食觀察家"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-200 disabled:bg-slate-50"
                  />
                </div>
              </div>

              {/* Official Buttons (MAX) */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-slate-900">主頁官方導流按鈕</h3>
                  {!isMax && (
                    <span className="text-[10px] font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded-full">
                      MAX 官方認證專屬
                    </span>
                  )}
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-600 flex items-center gap-1">
                      <Globe className="w-3.5 h-3.5" /> 官方網站
                    </label>
                    <input
                      type="text"
                      disabled={!isMax}
                      value={officialLinks.website || ""}
                      onChange={(e) =>
                        setOfficialLinks({ ...officialLinks, website: e.target.value })
                      }
                      placeholder="https://example.com"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs disabled:bg-slate-50"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-600">按鈕文字</label>
                    <input
                      type="text"
                      disabled={!isMax}
                      maxLength={20}
                      value={officialLinks.websiteLabel || ""}
                      onChange={(e) =>
                        setOfficialLinks({ ...officialLinks, websiteLabel: e.target.value })
                      }
                      placeholder="官方網站"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs disabled:bg-slate-50"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-600 flex items-center gap-1">
                      <Store className="w-3.5 h-3.5" /> 門市／商店連結
                    </label>
                    <input
                      type="text"
                      disabled={!isMax}
                      value={officialLinks.store || ""}
                      onChange={(e) =>
                        setOfficialLinks({ ...officialLinks, store: e.target.value })
                      }
                      placeholder="https://shop.example.com"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs disabled:bg-slate-50"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-600">商店按鈕文字</label>
                    <input
                      type="text"
                      disabled={!isMax}
                      maxLength={20}
                      value={officialLinks.storeLabel || ""}
                      onChange={(e) =>
                        setOfficialLinks({ ...officialLinks, storeLabel: e.target.value })
                      }
                      placeholder="線上商店"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs disabled:bg-slate-50"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-600 flex items-center gap-1">
                      <Mail className="w-3.5 h-3.5" /> 商務聯絡（信箱／電話／網址）
                    </label>
                    <input
                      type="text"
                      disabled={!isMax}
                      value={officialLinks.contact || ""}
                      onChange={(e) =>
                        setOfficialLinks({ ...officialLinks, contact: e.target.value })
                      }
                      placeholder="hello@example.com"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs disabled:bg-slate-50"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-slate-600">聯絡按鈕文字</label>
                    <input
                      type="text"
                      disabled={!isMax}
                      maxLength={20}
                      value={officialLinks.contactLabel || ""}
                      onChange={(e) =>
                        setOfficialLinks({ ...officialLinks, contactLabel: e.target.value })
                      }
                      placeholder="聯絡我們"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs disabled:bg-slate-50"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleSaveAppearance}
                  className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSaving ? "儲存中..." : "儲存外觀設定"}</span>
                </button>
              </div>
            </div>
          )}

          {/* 2. Analytics */}
          {activeTab === "analytics" &&
            (!isPro ? (
              renderUpgradeBanner(
                "pro",
                "升級 ualbber pro 即可查看貼文曝光、互動率與熱門時段；ualbber max 另享外部連結點擊率、造訪來源分布與報表下載。"
              )
            ) : (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                      <BarChart3 className="w-4 h-4 text-emerald-600" />
                      數據表現總覽
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      依據您已發布的 {analytics.postCount} 則貼文即時統計
                    </p>
                  </div>
                  {isMax ? (
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>匯出報表</span>
                    </button>
                  ) : (
                    <span className="text-[10px] font-bold text-sky-700 bg-sky-50 px-2.5 py-1 rounded-full">
                      點擊率・來源・報表匯出為 MAX 專屬
                    </span>
                  )}
                </div>

                {/* KPI cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-2xl bg-slate-50 border border-slate-100 p-3.5">
                    <div className="text-[11px] text-slate-500 font-bold">總曝光次數</div>
                    <div className="text-xl font-black text-slate-900 mt-1 tabular-nums">
                      {analytics.totalViews.toLocaleString()}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-emerald-50/60 border border-emerald-100 p-3.5">
                    <div className="text-[11px] text-emerald-700 font-bold">整體互動率</div>
                    <div className="text-xl font-black text-emerald-900 mt-1 tabular-nums">
                      {analytics.engagementRate.toFixed(1)}%
                    </div>
                  </div>
                  <div className="rounded-2xl bg-slate-50 border border-slate-100 p-3.5">
                    <div className="text-[11px] text-slate-500 font-bold flex items-center gap-1">
                      <Clock className="w-3 h-3" /> 熱門時段
                    </div>
                    <div className="text-xs sm:text-sm font-black text-slate-900 mt-2 tabular-nums">
                      {analytics.peakHourLabel}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-sky-50/60 border border-sky-100 p-3.5">
                    <div className="text-[11px] text-sky-700 font-bold">
                      {isMax ? "連結點擊率" : "總互動數"}
                    </div>
                    <div className="text-xl font-black text-sky-900 mt-1 tabular-nums">
                      {isMax
                        ? `${analytics.ctr.toFixed(1)}%`
                        : (analytics.totalLikes + analytics.totalComments).toLocaleString()}
                    </div>
                  </div>
                </div>

                {/* Traffic sources (MAX) */}
                {isMax && (
                  <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
                    <h4 className="text-xs font-black text-slate-800">造訪來源分布</h4>
                    <div className="space-y-2.5">
                      {Object.entries(SOURCE_LABELS).map(([key, label]) => {
                        const count = analytics.sourceTotals[key] || 0;
                        const pct =
                          analytics.totalSources > 0
                            ? Math.round((count / analytics.totalSources) * 100)
                            : 0;
                        return (
                          <div key={key} className="space-y-1">
                            <div className="flex justify-between text-[11px] font-bold text-slate-600">
                              <span>{label}</span>
                              <span className="tabular-nums">
                                {count.toLocaleString()} 次 ({pct}%)
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-sky-500 transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Top Posts */}
                <div className="space-y-2">
                  <h4 className="text-xs font-black text-slate-800">表現最佳貼文</h4>
                  {analytics.topPosts.length === 0 ? (
                    <div className="text-xs text-slate-400 bg-slate-50 rounded-2xl p-5 text-center">
                      還沒有足夠的貼文數據，發布貼文後會自動統計！
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                      {analytics.topPosts.map((p) => (
                        <div
                          key={p.id}
                          className="p-3.5 flex items-center justify-between gap-3 bg-white hover:bg-slate-50"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-800 truncate">
                              {p.content || "（圖片／附件貼文）"}
                            </p>
                            <p className="text-[10px] text-slate-400 mt-0.5">
                              {new Date(p.createdAt).toLocaleDateString("zh-TW")}
                            </p>
                          </div>
                          <div className="flex items-center gap-3 text-[11px] font-bold text-slate-600 shrink-0 tabular-nums">
                            <span>曝光 {p.viewCount || 0}</span>
                            <span>讚 {p.likes || 0}</span>
                            <span>留言 {p.commentsCount || 0}</span>
                            {isMax && <span>點擊 {p.linkClickCount || 0}</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}

          {/* 3. Drafts */}
          {activeTab === "drafts" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-emerald-600" />
                    我的草稿箱
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    已存 {drafts.length} / {limits.maxDrafts} 篇
                    {tier === "free" ? "（升級方案可擴充更多容量）" : ""}
                  </p>
                </div>
              </div>

              {drafts.length === 0 ? (
                <div className="rounded-2xl bg-slate-50 border border-slate-100 p-8 text-center text-xs text-slate-400">
                  目前沒有草稿。在發文畫面點選「存為草稿」就能隨時回來繼續編輯。
                </div>
              ) : (
                <div className="space-y-2.5">
                  {drafts.map((d) => (
                    <div
                      key={d.id}
                      className="rounded-2xl border border-slate-200 p-4 flex items-start justify-between gap-3 bg-white hover:border-emerald-200 transition-colors"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-xs font-bold text-slate-800 line-clamp-2 whitespace-pre-wrap">
                          {d.content || "（空白文字草稿）"}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          最後更新：{new Date(d.updatedAt || d.createdAt).toLocaleString("zh-TW")}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onLoadDraft(d);
                            onClose();
                          }}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>載入</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await showConfirm({
                              title: "刪除草稿",
                              message: "確定要刪除這篇草稿嗎？刪除後無法復原。",
                              confirmText: "刪除",
                              tone: "danger",
                            });
                            if (ok) await onDeleteDraft(d.id);
                          }}
                          className="p-1.5 rounded-xl text-rose-500 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 4. Auto-Reply Rules (MAX) */}
          {activeTab === "autoreply" &&
            (!isMax ? (
              renderUpgradeBanner(
                "max",
                "設定常見問題關鍵字（例如：營業時間、價格、合作），當有人在您的貼文留言時，系統會自動協助回覆！"
              )
            ) : (
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <MessageSquareText className="w-4 h-4 text-sky-600" />
                  <h3 className="text-sm font-black text-slate-900">關鍵字／留言自動回覆</h3>
                </div>
                <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-3">
                  <div className="grid sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      maxLength={40}
                      value={newKeyword}
                      onChange={(e) => setNewKeyword(e.target.value)}
                      placeholder="關鍵字（例如：營業時間）"
                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                    <input
                      type="text"
                      maxLength={300}
                      value={newReplyText}
                      onChange={(e) => setNewReplyText(e.target.value)}
                      placeholder="自動回覆內容"
                      className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddAutoReplyRule}
                    className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>新增規則</span>
                  </button>
                </div>

                {autoReplyRules.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">
                    尚未建立任何自動回覆規則。
                  </p>
                ) : (
                  <div className="space-y-2">
                    {autoReplyRules.map((rule) => (
                      <div
                        key={rule.id}
                        className="rounded-2xl border border-slate-200 p-3.5 flex items-center justify-between gap-3 bg-white"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                              {rule.keyword}
                            </span>
                            {!rule.enabled && (
                              <span className="text-[10px] font-bold text-slate-400">已暫停</span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600">{rule.replyText}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleRule(rule.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                              rule.enabled
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            {rule.enabled ? "啟用中" : "已關閉"}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRule(rule.id)}
                            className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}

          {/* 5. Brand Voice (MAX) */}
          {activeTab === "brand" &&
            (!isMax ? (
              renderUpgradeBanner(
                "max",
                "記住您品牌的專屬語氣與常用詞彙，讓發文時的智慧潤飾更貼近您的品牌形象。"
              )
            ) : (
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  <h3 className="text-sm font-black text-slate-900">品牌風格記憶</h3>
                </div>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      慣用語氣定位
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={brandVoice.tone || ""}
                      onChange={(e) => setBrandVoice({ ...brandVoice, tone: e.target.value })}
                      placeholder="例如：溫暖親切、簡潔俐落、專業可信賴"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      品牌關鍵字／常用稱呼
                    </label>
                    <input
                      type="text"
                      maxLength={200}
                      value={brandVoice.keywords || ""}
                      onChange={(e) => setBrandVoice({ ...brandVoice, keywords: e.target.value })}
                      placeholder="例如：小店長、手沖咖啡、每日限量"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      補充寫作偏好或避免事項
                    </label>
                    <textarea
                      rows={4}
                      maxLength={400}
                      value={brandVoice.styleNotes || ""}
                      onChange={(e) =>
                        setBrandVoice({ ...brandVoice, styleNotes: e.target.value })
                      }
                      placeholder="例如：句尾可適度加上親切提醒，不使用過度誇大的促銷字眼。"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs resize-none"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={handleSaveBrandVoice}
                    className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isSaving ? "儲存中..." : "儲存品牌風格"}</span>
                  </button>
                </div>
              </div>
            ))}

          {/* 6. Team Roles (MAX) */}
          {activeTab === "team" &&
            (!isMax ? (
              renderUpgradeBanner(
                "max",
                "管理多人團隊與小編分工角色（管理員／編輯／客服回覆），讓品牌帳號經營更有條理。"
              )
            ) : (
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-sky-600" />
                  <h3 className="text-sm font-black text-slate-900">團隊與小編權限管理</h3>
                </div>
                <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={memberHandleInput}
                    onChange={(e) => setMemberHandleInput(e.target.value)}
                    placeholder="輸入成員帳號名稱（如 @xiaobian）"
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                  />
                  <select
                    value={memberRole}
                    onChange={(e) =>
                      setMemberRole(e.target.value as "admin" | "editor" | "responder")
                    }
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold"
                  >
                    <option value="admin">帳號管理員</option>
                    <option value="editor">內容編輯</option>
                    <option value="responder">留言客服</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleAddTeamMember}
                    className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-emerald-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>加入</span>
                  </button>
                </div>

                <div className="rounded-2xl border border-sky-100 bg-sky-50/50 p-3 text-[11px] text-sky-800 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>團隊清單僅您與官方管理員可見，保護成員隱私安全。</span>
                </div>

                {teamMembers.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-5">
                    目前尚未新增團隊成員。
                  </p>
                ) : (
                  <div className="space-y-2">
                    {teamMembers.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-2xl border border-slate-200 p-3.5 flex items-center justify-between gap-3 bg-white"
                      >
                        <div>
                          <div className="text-xs font-bold text-slate-900">{m.name}</div>
                          <div className="text-[11px] text-slate-400">{m.handle}</div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                            {m.role === "admin"
                              ? "帳號管理員"
                              : m.role === "editor"
                              ? "內容編輯"
                              : "留言客服"}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveTeamMember(m.id)}
                            className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
        </div>
      </div>
    </div>
  );
};
