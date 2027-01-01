import React, { useEffect, useState } from "react";
import { backdropCloseHandlers } from "../lib/backdropClose";
import {
  BadgeCheck,
  CalendarDays,
  Check,
  Clock,
  Crown,
  HelpCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
  AlertCircle,
  CheckCircle2,
  Send,
} from "lucide-react";
import { PlanApplication, User } from "../types";
import {
  PLAN_DEFINITIONS,
  PlanTier,
  formatUploadLimitLabel,
  formatVerifiedDate,
  getEffectivePlanTier,
  getPlanLimits,
} from "../lib/planConfig";
import { TierBadge } from "./TierBadge";
import { showConfirm, showToast } from "../lib/appDialog";

const PAID_PLAN_ORDER: Array<"plus" | "pro" | "max"> = ["plus", "pro", "max"];

export interface PlanApplicationPayload {
  requestedTier: "plus" | "pro" | "max";
  billingCycle: "monthly" | "yearly";
  orgName?: string;
  officialSite?: string;
  contactInfo?: string;
  verificationNote?: string;
  antiImpersonationPriority?: boolean;
}

interface UalbberPlanPageProps {
  user: User;
  planApplications?: PlanApplication[];
  onSubscribe: (
    plan: "monthly" | "yearly" | "free",
    tier?: PlanTier
  ) => Promise<void> | void;
  onApplyPlan?: (payload: PlanApplicationPayload) => Promise<void> | void;
  onToggleAutoRenew?: (autoRenew: boolean) => Promise<void> | void;
  onOpenStudio?: () => void;
  onBack?: () => void;
  onOpenHelp?: () => void;
}

function formatDateTw(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("zh-TW", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

const COMPARISON_ROWS: {
  label: string;
  values: Record<PlanTier, string>;
}[] = [
  {
    label: "定位",
    values: {
      free: "一般日常使用",
      plus: "個人輕量升級",
      pro: "重度創作者／進階玩家",
      max: "品牌、商家、公眾人物／KOL",
    },
  },
  {
    label: "方案費用",
    values: {
      free: "NT$0",
      plus: "NT$30/月 · NT$300/年",
      pro: "NT$99/月 · NT$990/年",
      max: "NT$599/月 · NT$5,990/年（需人工審核）",
    },
  },
  {
    label: "ualbber.AI 每日額度",
    values: {
      free: "15 次／天",
      plus: "30 次／天",
      pro: "150 次／天",
      max: "500 次／天＋優先佇列",
    },
  },
  {
    label: "AI 進階功能",
    values: {
      free: "基礎使用",
      plus: "基礎使用",
      pro: "長串文摘要與語氣改寫",
      max: "品牌風格記憶、留言情緒與重點摘要",
    },
  },
  {
    label: "貼文檔案上傳上限",
    values: {
      free: "25 MB",
      plus: "50 MB",
      pro: "200 MB",
      max: "1 GB",
    },
  },
  {
    label: "私訊聊天檔案上限",
    values: {
      free: "1 MB",
      plus: "26 MB",
      pro: "100 MB",
      max: "1 GB",
    },
  },
  {
    label: "動態牆廣告體驗",
    values: {
      free: "每 7 則貼文出現廣告",
      plus: "完全免廣告",
      pro: "完全免廣告",
      max: "完全免廣告",
    },
  },
  {
    label: "頭像外框／標章",
    values: {
      free: "標準外框",
      plus: "薄荷綠漸層外框",
      pro: "多款進階外框、主頁主題色、創作者標籤",
      max: "專屬官方認證標章（含驗證日期顯示）",
    },
  },
  {
    label: "發文與互動工具",
    values: {
      free: "基礎發文",
      plus: "置頂 1 則、排程 7 天、5 分鐘編輯、5 篇草稿",
      pro: "置頂 3 則、排程 30 天、15 分鐘編輯、30 篇草稿",
      max: "置頂 5 則、長週期排程 365 天、60 分鐘編輯、100 篇草稿、關鍵字自動回覆",
    },
  },
  {
    label: "數據分析報表",
    values: {
      free: "—",
      plus: "—",
      pro: "基礎曝光、互動率、熱門時段",
      max: "點擊率、造訪來源分布、報表下載",
    },
  },
  {
    label: "帳號管理與安全",
    values: {
      free: "單一帳號",
      plus: "單一帳號",
      pro: "單一帳號",
      max: "多人團隊／小編權限、防冒用優先審核通道",
    },
  },
  {
    label: "導流與曝光權益",
    values: {
      free: "一般",
      plus: "優先意見處理、輕量曝光加成",
      pro: "創作者曝光加成",
      max: "主頁官方按鈕（網站／門市／聯絡）、搜尋優先權",
    },
  },
];

const TIER_STYLES: Record<
  PlanTier,
  {
    card: string;
    headerBg: string;
    titleClass: string;
    btnClass: string;
    checkBg: string;
  }
> = {
  free: {
    card: "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900",
    headerBg: "from-slate-50 to-white dark:from-slate-800/80 dark:to-slate-900",
    titleClass: "text-slate-900 dark:text-slate-100",
    btnClass:
      "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700",
    checkBg: "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300",
  },
  plus: {
    card: "border-emerald-200 dark:border-emerald-800/70 bg-white dark:bg-slate-900 shadow-sm shadow-emerald-100/60 dark:shadow-none",
    headerBg:
      "from-emerald-50/80 via-white to-teal-50/50 dark:from-emerald-950/55 dark:via-slate-900 dark:to-teal-950/40",
    titleClass:
      "bg-gradient-to-r from-emerald-600 to-teal-500 dark:from-emerald-400 dark:to-teal-300 bg-clip-text text-transparent",
    btnClass:
      "bg-gradient-to-r from-emerald-400 to-teal-500 hover:from-emerald-500 hover:to-teal-600 text-white shadow-xs",
    checkBg:
      "bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400",
  },
  pro: {
    card: "border-violet-200 dark:border-violet-800/70 bg-white dark:bg-slate-900 shadow-md shadow-violet-100/70 dark:shadow-none ring-1 ring-violet-100 dark:ring-violet-900/50",
    headerBg:
      "from-violet-50/80 via-white to-fuchsia-50/50 dark:from-violet-950/55 dark:via-slate-900 dark:to-fuchsia-950/35",
    titleClass:
      "bg-gradient-to-r from-violet-600 to-fuchsia-500 dark:from-violet-300 dark:to-fuchsia-300 bg-clip-text text-transparent",
    btnClass:
      "bg-gradient-to-r from-violet-500 to-fuchsia-500 hover:from-violet-600 hover:to-fuchsia-600 text-white shadow-xs",
    checkBg:
      "bg-violet-100 dark:bg-violet-950/70 text-violet-600 dark:text-violet-300",
  },
  max: {
    card: "border-sky-200 dark:border-sky-800/70 bg-white dark:bg-slate-900 shadow-md shadow-sky-100/80 dark:shadow-none ring-1 ring-sky-100 dark:ring-sky-900/50",
    headerBg:
      "from-sky-50/80 via-white to-emerald-50/60 dark:from-sky-950/55 dark:via-slate-900 dark:to-emerald-950/40",
    titleClass:
      "bg-gradient-to-r from-sky-600 via-teal-600 to-emerald-600 dark:from-sky-300 dark:via-teal-300 dark:to-emerald-300 bg-clip-text text-transparent",
    btnClass:
      "bg-gradient-to-r from-sky-500 to-emerald-500 hover:from-sky-600 hover:to-emerald-600 text-white shadow-xs",
    checkBg: "bg-sky-100 dark:bg-sky-950/70 text-sky-600 dark:text-sky-300",
  },
};

export const UalbberPlanPage: React.FC<UalbberPlanPageProps> = ({
  user,
  planApplications = [],
  onSubscribe,
  onApplyPlan,
  onToggleAutoRenew,
  onOpenStudio,
  onBack,
  onOpenHelp,
}) => {
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">(
    user?.plusPlan === "yearly" ? "yearly" : "monthly"
  );
  const [isProcessing, setIsProcessing] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // Application Modal State (used for non-admin upgrade requests & MAX official verification)
  const [applyingTier, setApplyingTier] = useState<"plus" | "pro" | "max" | null>(
    null
  );
  const [orgName, setOrgName] = useState("");
  const [officialSite, setOfficialSite] = useState("");
  const [contactInfo, setContactInfo] = useState(user?.email || "");
  const [verificationNote, setVerificationNote] = useState("");
  const [antiImpersonationPriority, setAntiImpersonationPriority] =
    useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, []);

  const currentTier = getEffectivePlanTier(user);
  const currentDef = getPlanLimits(user);
  const isPaid = currentTier !== "free";
  const isAdmin = Boolean(user?.isAdmin);
  const currentCycle: "monthly" | "yearly" =
    user?.plusPlan === "yearly" ? "yearly" : "monthly";
  const isAutoRenewActive = user?.plusAutoRenew !== false;
  const verifiedDate = formatVerifiedDate(user?.verifiedAt);

  const myApplications = planApplications.filter((a) => a.userId === user.id);
  const pendingApp = myApplications.find((a) => a.status === "pending");

  const remainingDays = user?.plusExpiresAt
    ? Math.max(
        0,
        Math.ceil(
          (new Date(user.plusExpiresAt).getTime() - Date.now()) /
            (24 * 60 * 60 * 1000)
        )
      )
    : 0;

  const handleSelectTier = async (targetTier: PlanTier) => {
    if (targetTier === "free") {
      if (!isAdmin) {
        showToast("如需調整或退回免費版，請聯絡客服協助處理。", "info");
        return;
      }
      const ok = await showConfirm({
        title: "切換回免費版",
        message: "確定要將目前帳號切換回免費版嗎？",
        confirmText: "切換",
        tone: "danger",
      });
      if (!ok) return;
      setIsProcessing(true);
      try {
        await onSubscribe("free", "free");
        setSuccessBanner("已切換回免費版。");
        showToast("已切換回免費版。", "info");
      } finally {
        setIsProcessing(false);
      }
      return;
    }

    // Admins can directly switch tiers for testing & operations
    if (isAdmin) {
      setIsProcessing(true);
      try {
        await onSubscribe(billingCycle, targetTier);
        const msg = `已切換為 ${PLAN_DEFINITIONS[targetTier].name}（${
          billingCycle === "yearly" ? "年制" : "月制"
        }）！`;
        setSuccessBanner(msg);
        showToast(msg, "success");
      } finally {
        setIsProcessing(false);
      }
      return;
    }

    // Regular users submit an upgrade / verification application for admin review
    setApplyingTier(targetTier);
    setOrgName("");
    setOfficialSite("");
    setContactInfo(user?.email || "");
    setVerificationNote("");
    setAntiImpersonationPriority(false);
  };

  const handleSubmitApplication = async () => {
    if (!applyingTier || !onApplyPlan) return;
    if (applyingTier === "max" && !orgName.trim()) {
      showToast("申請官方認證請填寫品牌／商家或公眾人物名稱。", "error");
      return;
    }
    if (!contactInfo.trim()) {
      showToast("請填寫聯絡信箱或電話，方便審核通知。", "error");
      return;
    }
    setIsProcessing(true);
    try {
      await onApplyPlan({
        requestedTier: applyingTier,
        billingCycle,
        orgName: orgName.trim() || undefined,
        officialSite: officialSite.trim() || undefined,
        contactInfo: contactInfo.trim(),
        verificationNote: verificationNote.trim() || undefined,
        antiImpersonationPriority:
          applyingTier === "max" ? antiImpersonationPriority : false,
      });
      const msg =
        applyingTier === "max"
          ? "已送出官方認證申請！審核團隊將盡快為您處理。"
          : `已送出 ${PLAN_DEFINITIONS[applyingTier].name} 升級申請，審核通過後會立即通知您！`;
      setSuccessBanner(msg);
      showToast(msg, "success");
      setApplyingTier(null);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleToggleRenew = async () => {
    if (!onToggleAutoRenew) return;
    if (isAutoRenewActive) {
      const ok = await showConfirm({
        title: "取消自動續訂",
        message: `取消後，您在 ${formatDateTw(
          user.plusExpiresAt
        )} 到期前仍可享有目前權益。`,
        confirmText: "取消續訂",
        cancelText: "保留",
        tone: "danger",
      });
      if (!ok) return;
    }
    setIsProcessing(true);
    try {
      await onToggleAutoRenew(!isAutoRenewActive);
      showToast(
        isAutoRenewActive ? "已取消自動續訂。" : "已恢復自動續訂！",
        "success"
      );
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="w-full max-w-6xl mx-auto pt-4 pb-16 px-3 sm:px-4 space-y-7 animate-fadeIn">
      {/* Header */}
      <div className="text-center space-y-3">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/70 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
          <Sparkles className="w-3.5 h-3.5" />
          <span>付費會員與官方認證方案</span>
        </span>
        <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-900 dark:text-white">
          選擇最適合你的 ualbber 方案
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-xl mx-auto">
          從日常免廣告、創作者數據分析到官方認證與大容量上傳，隨時都能彈性升級。
        </p>

        {/* Monthly / Yearly Toggle */}
        <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800/90 rounded-2xl border border-slate-200/80 dark:border-slate-700 shadow-2xs mt-1">
          <button
            type="button"
            onClick={() => setBillingCycle("monthly")}
            className={`px-6 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              billingCycle === "monthly"
                ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            月制
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle("yearly")}
            className={`px-6 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              billingCycle === "yearly"
                ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <span>年制</span>
            <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300">
              省2個月
            </span>
          </button>
        </div>
      </div>

      {/* Banners */}
      {successBanner && (
        <div className="max-w-2xl mx-auto p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-center gap-2 shadow-2xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{successBanner}</span>
        </div>
      )}

      {pendingApp && (
        <div className="max-w-2xl mx-auto p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-100 text-xs flex items-start gap-3">
          <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <div className="font-black">
              您的「{PLAN_DEFINITIONS[pendingApp.requestedTier].name}」申請審核中
              {pendingApp.antiImpersonationPriority && (
                <span className="ml-2 px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 text-[10px]">
                  防冒用優先
                </span>
              )}
            </div>
            <p className="text-amber-700 dark:text-amber-300/90 text-[11px]">
              申請日期：{formatDateTw(pendingApp.createdAt)} · 審核完成後會透過通知中心告知您。
            </p>
          </div>
        </div>
      )}

      {/* Current Membership Summary Card */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-400 to-sky-500 text-white flex items-center justify-center shadow-xs">
              {currentTier === "max" ? (
                <BadgeCheck className="w-5 h-5" />
              ) : currentTier === "pro" ? (
                <Crown className="w-5 h-5" />
              ) : (
                <Sparkles className="w-5 h-5" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                  目前方案：{currentDef.name}
                </h2>
                <TierBadge user={user} showVerifiedDateInline />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                AI 每日 {currentDef.aiDailyLimit} 次 · 貼文上限{" "}
                {formatUploadLimitLabel(currentDef.postUploadLimitMb)} · 私訊上限{" "}
                {formatUploadLimitLabel(currentDef.chatUploadLimitMb)}
                {verifiedDate ? ` · 驗證於 ${verifiedDate}` : ""}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenStudio && (
              <button
                type="button"
                onClick={onOpenStudio}
                className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-emerald-600 hover:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                開啟管理中心
              </button>
            )}
            {isPaid && isAdmin && (
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => handleSelectTier("free")}
                className="px-3.5 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                切換回免費版
              </button>
            )}
            {isPaid && isAdmin && onToggleAutoRenew && (
              <button
                type="button"
                disabled={isProcessing}
                onClick={handleToggleRenew}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  isAutoRenewActive
                    ? "border-rose-200 dark:border-rose-800/70 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    : "border-emerald-500 bg-emerald-500 text-white hover:bg-emerald-600"
                }`}
              >
                {isAutoRenewActive ? "取消續訂" : "恢復續訂"}
              </button>
            )}
          </div>
        </div>

        {isPaid && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div className="bg-slate-50 dark:bg-slate-800/70 rounded-2xl p-3 border border-slate-100 dark:border-slate-700/70">
              <div className="flex items-center gap-1 text-[10px] font-bold text-slate-400 dark:text-slate-400">
                <CalendarDays className="w-3 h-3" />
                <span>週期方案</span>
              </div>
              <div className="text-xs font-black text-slate-800 dark:text-slate-100 mt-1">
                {currentCycle === "yearly" ? "年制方案" : "月制方案"}
              </div>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800/70 rounded-2xl p-3 border border-slate-100 dark:border-slate-700/70">
              <div className="flex items-center gap-1 text-[10px] font-bold text-slate-400 dark:text-slate-400">
                <RefreshCw className="w-3 h-3" />
                <span>{isAutoRenewActive ? "下次續訂日" : "權益到期日"}</span>
              </div>
              <div className="text-xs font-black text-slate-800 dark:text-slate-100 mt-1 tabular-nums">
                {formatDateTw(user.plusExpiresAt)}
              </div>
            </div>
            <div className="bg-emerald-50/70 dark:bg-emerald-950/40 rounded-2xl p-3 border border-emerald-100 dark:border-emerald-800/60 col-span-2 sm:col-span-1">
              <div className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">本期剩餘</div>
              <div className="text-xs font-black text-emerald-800 dark:text-emerald-200 mt-1 tabular-nums">
                {remainingDays > 0 ? `${remainingDays} 天` : "長期有效"}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Paid Plan Cards (plus / pro / max only) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
        {PAID_PLAN_ORDER.map((tierId) => {
          const def = PLAN_DEFINITIONS[tierId];
          const style = TIER_STYLES[tierId];
          const isCurrent = currentTier === tierId;
          const price =
            billingCycle === "yearly" ? def.yearlyPrice : def.monthlyPrice;
          const periodLabel = billingCycle === "yearly" ? "/ 年" : "/ 月";

          return (
            <div
              key={tierId}
              className={`rounded-3xl border flex flex-col overflow-hidden transition-transform hover:-translate-y-0.5 ${style.card}`}
            >
              <div className={`p-5 bg-gradient-to-br ${style.headerBg} space-y-2.5`}>
                <div className="flex items-center justify-between gap-2">
                  <h3 className={`text-lg font-black ${style.titleClass}`}>
                    {def.name}
                  </h3>
                  {isCurrent && (
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 whitespace-nowrap shrink-0">
                      目前使用
                    </span>
                  )}
                  {!isCurrent && tierId === "pro" && (
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-violet-100 dark:bg-violet-950/80 text-violet-700 dark:text-violet-300 whitespace-nowrap shrink-0">
                      熱門推薦
                    </span>
                  )}
                  {!isCurrent && tierId === "max" && (
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950/80 text-sky-700 dark:text-sky-300 whitespace-nowrap shrink-0">
                      官方認證
                    </span>
                  )}
                </div>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {def.tagline}
                </p>
                <div className="pt-1 flex items-baseline gap-1">
                  <span className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tabular-nums">
                    NT${price.toLocaleString()}
                  </span>
                  <span className="text-xs font-bold text-slate-400 dark:text-slate-500">
                    {periodLabel}
                  </span>
                </div>
                {def.priceNote && (
                  <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                    {def.priceNote}
                  </p>
                )}
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between gap-5">
                <ul className="space-y-2.5">
                  {def.highlights.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed"
                    >
                      <span
                        className={`w-4.5 h-4.5 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${style.checkBg}`}
                      >
                        <Check className="w-3 h-3 stroke-[2.75]" />
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  disabled={isProcessing || (isCurrent && !isAdmin)}
                  onClick={() => handleSelectTier(tierId)}
                  className={`w-full py-2.5 px-4 rounded-2xl text-xs font-black transition-all cursor-pointer disabled:opacity-55 ${style.btnClass}`}
                >
                  {isCurrent
                    ? isAdmin
                      ? "重整此方案"
                      : "目前方案"
                    : isAdmin
                    ? `立即切換（${billingCycle === "yearly" ? "年制" : "月制"}）`
                    : tierId === "max"
                    ? "申請官方認證"
                    : "申請升級方案"}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Full Comparison Table (Desktop table + Mobile stacked cards so every cell is always visible) */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
          <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
            付費方案完整權益對照
          </h2>
          <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500">
            所有裝置皆完整呈現
          </span>
        </div>

        {/* Tablet & Desktop: full 4-column table fitting cleanly inside viewport */}
        <div className="hidden md:block w-full">
          <table className="w-full table-fixed text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/90 border-b border-slate-200/80 dark:border-slate-700 text-xs font-black">
                <th className="py-3.5 px-4 w-[22%] text-slate-700 dark:text-slate-200">
                  項目
                </th>
                <th className="py-3.5 px-4 w-[26%] text-emerald-700 dark:text-emerald-300 bg-emerald-50/40 dark:bg-emerald-950/35">
                  ualbber plus
                </th>
                <th className="py-3.5 px-4 w-[26%] text-violet-700 dark:text-violet-300 bg-violet-50/40 dark:bg-violet-950/35">
                  ualbber pro
                </th>
                <th className="py-3.5 px-4 w-[26%] text-sky-700 dark:text-sky-300 bg-sky-50/40 dark:bg-sky-950/35">
                  ualbber max
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {COMPARISON_ROWS.map((row) => (
                <tr
                  key={row.label}
                  className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-3.5 px-4 font-bold text-slate-900 dark:text-slate-100 break-words align-top">
                    {row.label}
                  </td>
                  <td className="py-3.5 px-4 font-medium text-emerald-900 dark:text-emerald-100 bg-emerald-50/25 dark:bg-emerald-950/20 break-words align-top">
                    {row.values.plus}
                  </td>
                  <td className="py-3.5 px-4 font-medium text-violet-900 dark:text-violet-100 bg-violet-50/25 dark:bg-violet-950/20 break-words align-top">
                    {row.values.pro}
                  </td>
                  <td className="py-3.5 px-4 font-medium text-sky-900 dark:text-sky-100 bg-sky-50/25 dark:bg-sky-950/20 break-words align-top">
                    {row.values.max}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile: clean stacked comparison rows — zero horizontal scrolling or clipping */}
        <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
          {COMPARISON_ROWS.map((row) => (
            <div key={row.label} className="p-4 space-y-2.5">
              <div className="text-xs font-black text-slate-900 dark:text-white">
                {row.label}
              </div>
              <div className="space-y-1.5 text-[11px]">
                <div className="flex items-start justify-between gap-3 rounded-xl px-3 py-2 bg-emerald-50/60 dark:bg-emerald-950/35 border border-emerald-100/80 dark:border-emerald-800/40">
                  <span className="font-black text-emerald-700 dark:text-emerald-300 shrink-0">
                    plus
                  </span>
                  <span className="text-right text-emerald-950 dark:text-emerald-100 break-words">
                    {row.values.plus}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-3 rounded-xl px-3 py-2 bg-violet-50/60 dark:bg-violet-950/35 border border-violet-100/80 dark:border-violet-800/40">
                  <span className="font-black text-violet-700 dark:text-violet-300 shrink-0">
                    pro
                  </span>
                  <span className="text-right text-violet-950 dark:text-violet-100 break-words">
                    {row.values.pro}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-3 rounded-xl px-3 py-2 bg-sky-50/60 dark:bg-sky-950/35 border border-sky-100/80 dark:border-sky-800/40">
                  <span className="font-black text-sky-700 dark:text-sky-300 shrink-0">
                    max
                  </span>
                  <span className="text-right text-sky-950 dark:text-sky-100 break-words">
                    {row.values.max}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
        <button
          type="button"
          onClick={() => (onOpenHelp ? onOpenHelp() : setShowHelpModal(true))}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-emerald-600 cursor-pointer"
        >
          <HelpCircle className="w-4 h-4" />
          <span>有方案問題？前往幫助中心</span>
        </button>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="text-xs font-bold text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            返回動態牆
          </button>
        )}
      </div>

      {/* Upgrade / Official Verification Application Modal */}
      {applyingTier && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn"
          {...backdropCloseHandlers(() => setApplyingTier(null))}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-100 dark:border-slate-800 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  {applyingTier === "max"
                    ? "申請 ualbber max 官方認證"
                    : `申請升級 ${PLAN_DEFINITIONS[applyingTier].name}`}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  週期：{billingCycle === "yearly" ? "年制" : "月制"} · NT$
                  {(billingCycle === "yearly"
                    ? PLAN_DEFINITIONS[applyingTier].yearlyPrice
                    : PLAN_DEFINITIONS[applyingTier].monthlyPrice
                  ).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setApplyingTier(null)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-full cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              {applyingTier === "max" && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                      品牌／商家／公眾人物名稱 *
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                      placeholder="請輸入官方名稱"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                      官方網站或社群佐證連結
                    </label>
                    <input
                      type="text"
                      maxLength={300}
                      value={officialSite}
                      onChange={(e) => setOfficialSite(e.target.value)}
                      placeholder="https://..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  聯絡信箱或電話 *
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={contactInfo}
                  onChange={(e) => setContactInfo(e.target.value)}
                  placeholder="方便審核團隊與您聯繫"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  補充說明
                </label>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={verificationNote}
                  onChange={(e) => setVerificationNote(e.target.value)}
                  placeholder={
                    applyingTier === "max"
                      ? "可補充統編、代表作品、媒體報導或帳號用途，加速人工審核。"
                      : "有任何需求或備註歡迎填寫。"
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs resize-none"
                />
              </div>

              {applyingTier === "max" && (
                <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-rose-50/70 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800/60 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={antiImpersonationPriority}
                    onChange={(e) =>
                      setAntiImpersonationPriority(e.target.checked)
                    }
                    className="mt-0.5 accent-rose-600"
                  />
                  <div className="space-y-0.5">
                    <div className="text-xs font-black text-rose-800 dark:text-rose-200 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>申請防冒用優先審核通道</span>
                    </div>
                    <p className="text-[11px] text-rose-700 dark:text-rose-300 leading-relaxed">
                      若近期發現疑似假冒帳號，勾選後將優先安排專人核實身分。
                    </p>
                  </div>
                </label>
              )}

              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700 p-3 text-[11px] text-slate-600 dark:text-slate-300 flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  為了維護會員權益與帳號安全，所有升級與認證皆由管理員確認後開通。
                </span>
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setApplyingTier(null)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                disabled={isProcessing}
                onClick={handleSubmitApplication}
                className="flex-1 py-2.5 rounded-xl bg-slate-900 dark:bg-emerald-600 hover:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isProcessing ? "送出中..." : "送出申請"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Help Modal */}
      {showHelpModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-slate-100 dark:border-slate-800 space-y-4 text-center">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowHelpModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-full cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center -mt-2">
              <HelpCircle className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-black text-slate-900 dark:text-white">ualbber help</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                若對方案內容、官方認證文件或防冒用審核有疑問，歡迎前往幫助中心查詢或提交意見回饋。
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowHelpModal(false)}
              className="w-full py-2.5 bg-slate-900 dark:bg-emerald-600 hover:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
            >
              我知道了
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
