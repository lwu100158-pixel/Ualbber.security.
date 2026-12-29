import React, { useState } from "react";
import {
  ShieldAlert,
  MapPin,
  Laptop,
  Cpu,
  Clock,
  Check,
  X,
} from "lucide-react";
import { DeviceAuthRequest } from "../lib/deviceVerification";

interface DeviceApprovalOverlayProps {
  request: DeviceAuthRequest | null;
  onRespond: (requestId: string, status: "approved" | "denied") => Promise<void> | void;
}

export const DeviceApprovalOverlay: React.FC<DeviceApprovalOverlayProps> = ({
  request,
  onRespond,
}) => {
  const [submitting, setSubmitting] = useState<"approved" | "denied" | null>(null);

  if (!request) return null;

  const handleAction = async (decision: "approved" | "denied") => {
    if (submitting) return;
    setSubmitting(decision);
    try {
      await onRespond(request.id, decision);
    } finally {
      setSubmitting(null);
    }
  };

  const formattedTime = new Date(request.createdAt).toLocaleString("zh-TW", {
    hour12: false,
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="需要您的裝置授權驗證"
      className="fixed inset-0 z-[980] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 animate-fadeIn"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6 animate-scaleUp">
        <div className="text-center space-y-3">
          <div className="w-16 h-16 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/70 text-amber-600 dark:text-amber-400 mx-auto flex items-center justify-center">
            <ShieldAlert className="w-8 h-8 animate-pulse" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
              需要裝置安全授權
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              另一台裝置正在請求授權您的 ualbber 帳戶，請核對以下裝置與位置資訊是否為您本人：
            </p>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#FAF9F6] dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 space-y-3.5 text-xs">
          <div className="flex items-start gap-3">
            <MapPin className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                所在位置與時區（免定位權限）
              </p>
              <p className="font-bold text-slate-900 dark:text-white mt-0.5">
                {request.location || request.timezone || "未識別位置"}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Laptop className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                作業系統與瀏覽器
              </p>
              <p className="font-bold text-slate-900 dark:text-white mt-0.5">
                {request.deviceLabel || `${request.os} · ${request.browser}`}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Cpu className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                硬體與螢幕規格
              </p>
              <p className="font-bold text-slate-900 dark:text-white mt-0.5">
                {request.hardware || "標準瀏覽器環境"}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                請求項目與時間
              </p>
              <p className="font-bold text-slate-900 dark:text-white mt-0.5">
                {request.actionLabel} · {formattedTime}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={!!submitting}
            onClick={() => void handleAction("denied")}
            className="py-3.5 px-4 rounded-2xl bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300 text-xs sm:text-sm font-bold cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
            <span>{submitting === "denied" ? "處理中..." : "拒絕（不是我）"}</span>
          </button>

          <button
            type="button"
            disabled={!!submitting}
            onClick={() => void handleAction("approved")}
            className="py-3.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold cursor-pointer flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-600/20 disabled:opacity-50"
          >
            <Check className="w-4 h-4" />
            <span>{submitting === "approved" ? "授權中..." : "授權"}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
