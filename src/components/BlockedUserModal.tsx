import React, { useState, useEffect } from "react";
import {
  ShieldAlert,
  Send,
  Clock,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  FileText,
  Lock,
  Users,
  LogOut,
} from "lucide-react";
import { User } from "../types";
import { TermsModal, TermTab } from "./TermsModal";

interface BlockedUserModalProps {
  user: User;
  onLogout?: () => void;
  onSubmitAppeal: (reason: string) => Promise<void>;
}

export const BlockedUserModal: React.FC<BlockedUserModalProps> = ({
  user,
  onLogout,
  onSubmitAppeal,
}) => {
  const [appealReason, setAppealReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);
  const [showAppealForm, setShowAppealForm] = useState(false);
  const [activeLegalTab, setActiveLegalTab] = useState<TermTab | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const currentAppeal = user.unbanAppeal;

  // Calculate unban time / remaining time
  let unbanDurationText = "永久停權";
  let unbanDateText = "";
  if (user.bannedUntil) {
    const untilMs = new Date(user.bannedUntil).getTime();
    const diffMs = untilMs - nowMs;
    if (diffMs > 0) {
      const totalSeconds = Math.floor(diffMs / 1000);
      const days = Math.floor(totalSeconds / 86400);
      const hours = Math.floor((totalSeconds % 86400) / 3600);
      const minutes = Math.floor((totalSeconds % 3600) / 60);
      const seconds = totalSeconds % 60;

      if (days > 0) {
        unbanDurationText = `將在 ${days} 天 ${hours} 小時後復權`;
      } else if (hours > 0) {
        unbanDurationText = `將在 ${hours} 小時 ${minutes} 分 ${seconds} 秒後復權`;
      } else {
        unbanDurationText = `將在 ${minutes} 分 ${seconds} 秒後復權`;
      }

      unbanDateText = `預計解封時間：${new Date(user.bannedUntil).toLocaleString("zh-TW", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })}`;
    } else {
      unbanDurationText = "停權期限已屆滿（系統正自動為您解除封鎖...）";
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!appealReason.trim()) return;

    setIsSubmitting(true);
    try {
      await onSubmitAppeal(appealReason.trim());
      setSubmittedSuccess(true);
      setAppealReason("");
    } catch (err) {
      console.error("Failed to submit appeal:", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] bg-slate-950 text-slate-100 flex flex-col justify-between overflow-y-auto animate-fadeIn select-none">
      {/* Top Brand Bar */}
      <header className="w-full max-w-5xl mx-auto px-6 py-6 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-rose-500/20 text-rose-500 flex items-center justify-center border border-rose-500/30 font-black">
            U
          </div>
          <span className="font-extrabold text-lg text-white tracking-tight">ualbber</span>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-xs font-semibold text-rose-400 bg-rose-950/60 border border-rose-800/80 px-3 py-1.5 rounded-xl">
            帳號存取受限
          </div>
          {onLogout && (
            <button
              onClick={onLogout}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-900 hover:bg-rose-950/80 hover:text-rose-200 text-slate-300 text-xs font-bold rounded-xl border border-slate-800 transition-all cursor-pointer"
              title="登出目前帳號"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>登出</span>
            </button>
          )}
        </div>
      </header>

      {/* Screen Center: Blocked Alert & Main Details */}
      <main className="flex-1 flex flex-col items-center justify-center p-6 text-center max-w-xl mx-auto w-full my-auto space-y-6">
        {/* Shield Icon */}
        <div className="w-20 h-20 rounded-3xl bg-rose-500/10 text-rose-500 flex items-center justify-center border border-rose-500/30 shadow-2xl animate-pulse">
          <ShieldAlert className="w-12 h-12" />
        </div>

        {/* Title */}
        <div className="space-y-2">
          <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight">
            你已被停權
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 font-mono">
            帳號：@{user.username || user.id} ({user.name})
          </p>
        </div>

        {/* Ban Reason Box */}
        <div className="w-full bg-rose-950/30 border border-rose-900/60 rounded-2xl p-5 text-left space-y-2 backdrop-blur-md">
          <div className="flex items-center gap-2 text-rose-400 font-bold text-xs uppercase tracking-wider">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>處罰說明 (Violation Notice)</span>
          </div>
          <p className="text-rose-100 text-sm sm:text-base font-bold bg-rose-950/50 p-3 rounded-xl border border-rose-900/40">
            理由是：{user.banReason || "您的帳號因多次違反 ualbber 社群規範或相關服務條款，已被系統限制存取。"}
          </p>
        </div>

        {/* Duration / Unban Time Box */}
        <div className="w-full bg-slate-900/90 border border-slate-800 rounded-2xl p-4 text-center space-y-1">
          <span className="text-xs font-bold text-slate-400 block uppercase tracking-wider">
            復權時間 (Unban Timeline)
          </span>
          <p className="text-xl sm:text-2xl font-black text-emerald-400">
            {unbanDurationText}
          </p>
          {unbanDateText && (
            <p className="text-xs text-slate-400 font-mono pt-1">{unbanDateText}</p>
          )}
        </div>

        {/* Unban Appeal Section */}
        <div className="w-full space-y-4 pt-2">
          <p className="text-xs text-slate-300 font-medium">
            若您認為此處置有所誤判，您可以點擊下方按鈕進行申訴。
          </p>

          {currentAppeal && currentAppeal.status === "pending" && !submittedSuccess ? (
            <div className="bg-amber-950/40 border border-amber-800/60 rounded-2xl p-4 text-left space-y-2 text-xs text-amber-200">
              <div className="flex items-center gap-2 font-bold text-amber-400">
                <Clock className="w-4 h-4 animate-spin" />
                <span>申訴審核中 (Appeal Under Review)</span>
              </div>
              <p className="text-slate-300">
                您於 {new Date(currentAppeal.createdAt).toLocaleString("zh-TW")} 提交了申訴說明。
              </p>
              <div className="bg-slate-900/80 p-3 rounded-xl border border-slate-800 text-slate-300 font-mono">
                申訴內容：「{currentAppeal.reason}」
              </div>
              <p className="text-slate-400 text-[11px]">
                管理團隊正於開發者後台審理中，請耐心等候結果。
              </p>
            </div>
          ) : submittedSuccess ? (
            <div className="bg-emerald-950/40 border border-emerald-800/60 rounded-2xl p-4 text-center space-y-2 animate-fadeIn">
              <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
              <p className="font-bold text-emerald-200 text-sm">申訴案件已成功送出！</p>
              <p className="text-xs text-emerald-400/80">
                管理團隊將加速於後台稽核您的案例。
              </p>
            </div>
          ) : showAppealForm ? (
            <form onSubmit={handleSubmit} className="space-y-3 text-left animate-fadeIn">
              <label className="block text-xs font-semibold text-slate-300">
                請詳細說明您的申訴理由：
              </label>
              <textarea
                rows={3}
                value={appealReason}
                onChange={(e) => setAppealReason(e.target.value)}
                placeholder="例如：我已瞭解相關規範，先前發言並無惡意，希望能申請解除停權復權..."
                className="w-full p-3 rounded-xl border border-slate-800 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 bg-slate-900 text-white placeholder-slate-500"
                required
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowAppealForm(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs rounded-xl cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !appealReason.trim()}
                  className="flex-1 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg"
                >
                  {isSubmitting ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>送出復權申訴</span>
                </button>
              </div>
            </form>
          ) : (
            <button
              onClick={() => setShowAppealForm(true)}
              className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-2xl transition-all shadow-lg cursor-pointer flex items-center justify-center gap-2"
            >
              <Send className="w-4 h-4" />
              <span>點擊此處進行復權申訴 (Submit Appeal)</span>
            </button>
          )}
        </div>

        {/* Logout Button in Main section */}
        {onLogout && (
          <div className="w-full pt-1">
            <button
              onClick={onLogout}
              className="w-full py-3 px-4 bg-slate-900/90 hover:bg-rose-950/40 border border-slate-800 hover:border-rose-900/60 text-slate-300 hover:text-rose-300 font-bold text-xs rounded-2xl transition-all cursor-pointer flex items-center justify-center gap-2 group"
            >
              <LogOut className="w-4 h-4 text-slate-400 group-hover:text-rose-400 transition-colors" />
              <span>登出此帳號 (Log Out)</span>
            </button>
          </div>
        )}
      </main>

      {/* Screen Bottom: Legal Terms Footer */}
      <footer className="w-full border-t border-slate-900 bg-slate-950/90 py-4 px-6 text-center text-xs text-slate-400 flex flex-col sm:flex-row items-center justify-between gap-3 max-w-5xl mx-auto shrink-0">
        <p className="text-slate-500 text-[11px]">
          ualbber 平台法律合規條款與隱私聲明
        </p>

        <div className="flex items-center justify-center gap-3 sm:gap-4 text-xs font-semibold text-slate-300">
          <button
            onClick={() => setActiveLegalTab("privacy")}
            className="hover:text-emerald-400 transition-colors underline cursor-pointer flex items-center gap-1"
          >
            <Lock className="w-3 h-3 text-slate-500" />
            <span>隱私權政策</span>
          </button>
          <span className="text-slate-700">|</span>
          <button
            onClick={() => setActiveLegalTab("disclaimer")}
            className="hover:text-emerald-400 transition-colors underline cursor-pointer flex items-center gap-1"
          >
            <FileText className="w-3 h-3 text-slate-500" />
            <span>服務條款暨免責聲明</span>
          </button>
          <span className="text-slate-700">|</span>
          <button
            onClick={() => setActiveLegalTab("guidelines")}
            className="hover:text-emerald-400 transition-colors underline cursor-pointer flex items-center gap-1"
          >
            <Users className="w-3 h-3 text-slate-500" />
            <span>社群守則</span>
          </button>
        </div>
      </footer>

      {/* Legal Terms Modal */}
      {activeLegalTab && (
        <TermsModal
          isOpen={true}
          onClose={() => setActiveLegalTab(null)}
          defaultTab={activeLegalTab}
        />
      )}
    </div>
  );
};
