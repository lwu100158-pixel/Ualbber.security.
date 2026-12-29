import React, { useEffect, useState } from "react";
import {
  Check,
  HelpCircle,
  Sparkles,
  X,
  CheckCircle2,
  CalendarDays,
  RefreshCw,
  ShieldCheck,
  AlertCircle,
  Crown,
} from "lucide-react";
import { User } from "../types";
import { showConfirm, showToast } from "../lib/appDialog";

interface UalbberPlanPageProps {
  user: User;
  onSubscribe: (plan: "monthly" | "yearly" | "free") => Promise<void> | void;
  onToggleAutoRenew?: (autoRenew: boolean) => Promise<void> | void;
  onBack?: () => void;
  onOpenHelp?: () => void;
}

function addDaysIso(baseIso: string | undefined, days: number): string {
  const baseMs = baseIso ? new Date(baseIso).getTime() : Date.now();
  const safeBase = Number.isNaN(baseMs) ? Date.now() : baseMs;
  return new Date(safeBase + days * 24 * 60 * 60 * 1000).toISOString();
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

export const UalbberPlanPage: React.FC<UalbberPlanPageProps> = ({
  user,
  onSubscribe,
  onToggleAutoRenew,
  onBack,
  onOpenHelp,
}) => {
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">(
    user?.plusPlan === "yearly" ? "yearly" : "monthly"
  );
  const [isProcessing, setIsProcessing] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    const rafId = window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const isAlreadyPlus = Boolean(user?.isPlus);
  const currentPlan: "monthly" | "yearly" = user?.plusPlan === "yearly" ? "yearly" : "monthly";
  const isAutoRenewActive = user?.plusAutoRenew !== false;
  const priceDisplay = billingCycle === "monthly" ? "NT$30" : "NT$300";
  const periodDisplay = billingCycle === "monthly" ? "/ 月" : "/ 年";

  const subscribedAtIso = user?.plusSubscribedAt;
  const expiresAtIso =
    user?.plusExpiresAt ||
    (isAlreadyPlus ? addDaysIso(subscribedAtIso, currentPlan === "yearly" ? 365 : 30) : undefined);

  const remainingDays = expiresAtIso
    ? Math.max(0, Math.ceil((new Date(expiresAtIso).getTime() - Date.now()) / (24 * 60 * 60 * 1000)))
    : 0;

  const isSwitchingPlan = isAlreadyPlus && billingCycle !== currentPlan;

  const perks = [
    {
      title: "更高的AI使用權限",
      subtitle: "每日 30 次額度，隨時解除您的疑惑",
    },
    {
      title: "更高的檔案上傳",
      subtitle: "單檔上限提升至 26MB，隨心所欲上傳",
    },
    {
      title: "無廣告的體驗",
      subtitle: "讓您專注於當下",
    },
  ];

  const handleSubscribeClick = async () => {
    if (isSwitchingPlan) {
      const confirmed = await showConfirm({
        title: "切換訂閱方案",
        message: `確定要將目前的「${currentPlan === "yearly" ? "年制 NT$300/年" : "月制 NT$30/月"}」切換為「${billingCycle === "yearly" ? "年制 NT$300/年" : "月制 NT$30/月"}」嗎？切換後將重新計算到期日並開啟自動續訂。`,
        confirmText: "確認切換",
        cancelText: "取消",
      });
      if (!confirmed) return;
    }

    setIsProcessing(true);
    setSuccessBanner(null);
    try {
      await onSubscribe(billingCycle);
      const msg = isAlreadyPlus
        ? `已更新為 ualbber plus（${billingCycle === "monthly" ? "月制 NT$30/月" : "年制 NT$300/年"}）方案！`
        : `已為您開通 ualbber plus（${billingCycle === "monthly" ? "月制 NT$30/月" : "年制 NT$300/年"}）專屬權限！`;
      setSuccessBanner(msg);
      showToast(msg, "success");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleToggleRenew = async () => {
    if (!onToggleAutoRenew) return;
    if (isAutoRenewActive) {
      const confirmed = await showConfirm({
        title: "取消自動續訂",
        message: `取消後，您在 ${formatDateTw(expiresAtIso)} 到期前仍可正常使用所有 ualbber plus 權益，到期後才會自動轉回免費版。`,
        confirmText: "取消續訂",
        cancelText: "保留續訂",
        tone: "danger",
      });
      if (!confirmed) return;
    }

    setIsProcessing(true);
    setSuccessBanner(null);
    try {
      await onToggleAutoRenew(!isAutoRenewActive);
      const msg = isAutoRenewActive
        ? `已取消自動續訂，您的權益將保留至 ${formatDateTw(expiresAtIso)}。`
        : "已恢復自動續訂，您的會員權益將持續不中斷！";
      setSuccessBanner(msg);
      showToast(msg, "success");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSwitchBackToFree = async () => {
    const confirmed = await showConfirm({
      title: "立即退回免費版",
      message: "確定要立即結束 ualbber plus 測試權限並切換回免費版嗎？",
      confirmText: "切換回免費版",
      cancelText: "取消",
      tone: "danger",
    });
    if (!confirmed) return;

    setIsProcessing(true);
    setSuccessBanner(null);
    try {
      await onSubscribe("free");
      const msg = "已切換回免費版方案（測試用）。";
      setSuccessBanner(msg);
      showToast(msg, "info");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="w-full max-w-xl mx-auto pt-4 pb-12 px-3 sm:px-0 space-y-6 animate-fadeIn">
      {/* Top Big Heading */}
      <div className="text-center space-y-3">
        <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-900">
          ualbber plan
        </h1>

        {/* Two Tabs: 月制 / 年制 */}
        <div className="inline-flex items-center p-1 bg-slate-100 rounded-2xl border border-slate-200/80 shadow-2xs">
          <button
            type="button"
            onClick={() => setBillingCycle("monthly")}
            className={`px-6 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              billingCycle === "monthly"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            月制
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle("yearly")}
            className={`px-6 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              billingCycle === "yearly"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <span>年制</span>
            <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
              省2個月
            </span>
          </button>
        </div>
      </div>

      {successBanner && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2 shadow-2xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successBanner}</span>
        </div>
      )}

      {/* Active Subscription Management Card (Only when user is Plus) */}
      {isAlreadyPlus && (
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 text-white flex items-center justify-center shadow-xs">
                <Crown className="w-4.5 h-4.5" />
              </div>
              <div>
                <h2 className="text-sm font-black text-slate-900">我的會員管理</h2>
                <p className="text-[11px] text-slate-500">
                  目前方案：{currentPlan === "yearly" ? "ualbber plus 年制 (NT$300/年)" : "ualbber plus 月制 (NT$30/月)"}
                </p>
              </div>
            </div>

            {isAutoRenewActive ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                <ShieldCheck className="w-3.5 h-3.5" />
                自動續訂中
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-bold">
                <AlertCircle className="w-3.5 h-3.5" />
                已取消續訂
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div className="bg-slate-50 rounded-2xl p-3 border border-slate-100">
              <div className="flex items-center gap-1 text-[10px] font-bold text-slate-400">
                <CalendarDays className="w-3 h-3" />
                <span>訂閱起始日</span>
              </div>
              <div className="text-xs sm:text-sm font-black text-slate-800 mt-1 tabular-nums">
                {formatDateTw(subscribedAtIso)}
              </div>
            </div>

            <div className="bg-slate-50 rounded-2xl p-3 border border-slate-100">
              <div className="flex items-center gap-1 text-[10px] font-bold text-slate-400">
                <RefreshCw className="w-3 h-3" />
                <span>{isAutoRenewActive ? "下次續訂日" : "權益到期日"}</span>
              </div>
              <div className="text-xs sm:text-sm font-black text-slate-800 mt-1 tabular-nums">
                {formatDateTw(expiresAtIso)}
              </div>
            </div>

            <div className="bg-emerald-50/70 rounded-2xl p-3 border border-emerald-100 col-span-2 sm:col-span-1">
              <div className="text-[10px] font-bold text-emerald-600">本期剩餘</div>
              <div className="text-xs sm:text-sm font-black text-emerald-800 mt-1 tabular-nums">
                {remainingDays} 天
              </div>
            </div>
          </div>

          {!isAutoRenewActive && (
            <div className="p-3 rounded-2xl bg-amber-50/80 border border-amber-200/80 text-[11px] text-amber-800 font-medium leading-relaxed">
              您已取消自動續訂，在 <strong>{formatDateTw(expiresAtIso)}</strong> 前仍可完整享有 Plus 專屬權益；到期後將自動恢復為免費版。
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {onToggleAutoRenew && (
              <button
                type="button"
                disabled={isProcessing}
                onClick={handleToggleRenew}
                className={`flex-1 min-w-[140px] py-2.5 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-60 border ${
                  isAutoRenewActive
                    ? "bg-white hover:bg-rose-50 text-rose-600 border-rose-200"
                    : "bg-emerald-500 hover:bg-emerald-600 text-white border-emerald-500 shadow-xs"
                }`}
              >
                {isAutoRenewActive ? "取消自動續訂" : "恢復自動續訂"}
              </button>
            )}
            <button
              type="button"
              disabled={isProcessing}
              onClick={handleSwitchBackToFree}
              className="py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
            >
              退回免費版（測試用）
            </button>
          </div>
        </div>
      )}

      {/* Single Plus Card */}
      <div className="bg-white rounded-3xl border border-emerald-200/90 shadow-lg shadow-emerald-500/5 overflow-hidden">
        {/* Card Header: ualbber plus */}
        <div className="p-6 sm:p-7 pb-5 flex items-center justify-between gap-4 bg-gradient-to-br from-emerald-50/60 via-white to-teal-50/40">
          <div>
            <div className="inline-flex items-center gap-2">
              <span className="text-2xl sm:text-[26px] font-black tracking-tight bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-600 bg-clip-text text-transparent">
                ualbber plus
              </span>
              {isAlreadyPlus && (
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500 text-white shadow-2xs">
                  已開通
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              薄荷綠專屬頭像外框、+25MB 上傳、AI 雙倍額度與無廣告體驗
            </p>
          </div>
          <div className="text-right shrink-0">
            <div className="text-2xl sm:text-3xl font-black text-slate-900 tabular-nums">
              {priceDisplay}
            </div>
            <div className="text-xs font-bold text-slate-400">{periodDisplay}</div>
          </div>
        </div>

        {/* Divider 1 */}
        <div className="border-t border-slate-100 mx-6" />

        {/* Three Checkmarks */}
        <div className="p-6 sm:p-7 space-y-5">
          {perks.map((perk) => (
            <div key={perk.title} className="flex items-start gap-3.5">
              <div className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0 mt-0.5">
                <Check className="w-4 h-4 stroke-[2.75]" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  {perk.title}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{perk.subtitle}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Divider 2 */}
        <div className="border-t border-slate-100 mx-6" />

        {/* Help Link */}
        <div className="px-6 py-4 text-center">
          <button
            type="button"
            onClick={() => {
              if (onOpenHelp) {
                onOpenHelp();
              } else {
                setShowHelpModal(true);
              }
            }}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-emerald-600 transition-colors cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>如果需要幫忙 請前往ualbber help</span>
          </button>
        </div>

        {/* Divider 3 */}
        <div className="border-t border-slate-100 mx-6" />

        {/* CTA Subscribe Button */}
        <div className="p-6 sm:p-7 space-y-3">
          <button
            type="button"
            disabled={isProcessing}
            onClick={handleSubscribeClick}
            className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-500 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-sm sm:text-base shadow-md shadow-emerald-200/70 transition-all cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
          >
            <Sparkles className="w-4 h-4" />
            <span>
              {isProcessing
                ? "處理中..."
                : isAlreadyPlus
                ? isSwitchingPlan
                  ? `切換至${billingCycle === "monthly" ? "月制 NT$30/月" : "年制 NT$300/年"}`
                  : `續訂 / 重整本期（${billingCycle === "monthly" ? "月制 NT$30" : "年制 NT$300"}）`
                : "立即訂閱"}
            </span>
          </button>

          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="w-full py-1.5 text-xs font-bold text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
            >
              返回動態牆
            </button>
          )}
        </div>
      </div>

      {/* ualbber help placeholder modal */}
      {showHelpModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-slate-100 space-y-4 text-center">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowHelpModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-full cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 mx-auto flex items-center justify-center -mt-2">
              <HelpCircle className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-black text-slate-900">ualbber help</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                若您對會員方案有疑問，歡迎前往幫助中心查詢或提交意見回報。
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowHelpModal(false)}
              className="w-full py-2.5 bg-slate-900 hover:bg-emerald-600 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
            >
              我知道了
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
