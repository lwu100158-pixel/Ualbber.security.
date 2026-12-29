import React from "react";
import { VolumeX, ShieldAlert, Mail, AlertTriangle, X, MessageSquare, ArrowRight } from "lucide-react";
import { User } from "../types";

interface MutedUserModalProps {
  user: User;
  isOpen: boolean;
  onClose: () => void;
  onNavigateToNotifications?: () => void;
}

export const MutedUserModal: React.FC<MutedUserModalProps> = ({
  user,
  isOpen,
  onClose,
  onNavigateToNotifications,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[999] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn select-none">
      <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl border border-slate-100 overflow-hidden relative transform transition-all animate-scaleUp">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center transition-colors"
          aria-label="關閉"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Top Decorative Header */}
        <div className="bg-amber-500/10 border-b border-amber-200/50 px-6 py-8 text-center flex flex-col items-center">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/20 text-amber-600 flex items-center justify-center border border-amber-300 shadow-sm mb-3 animate-pulse">
            <VolumeX className="w-9 h-9" />
          </div>
          <span className="text-xs font-bold text-amber-700 bg-amber-100 border border-amber-200 px-3 py-1 rounded-full mb-1">
            發言功能受限
          </span>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            你已被禁言
          </h2>
          <p className="text-xs text-slate-500 font-mono mt-0.5">
            帳號：@{user.username || user.id} ({user.name})
          </p>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-4 text-xs sm:text-sm text-slate-600">
          {/* Reason Box */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 space-y-1.5">
            <div className="flex items-center gap-1.5 text-slate-700 font-bold">
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
              <span>禁言限制原因與說明：</span>
            </div>
            <p className="text-slate-800 font-medium pl-5 leading-relaxed bg-white p-2.5 rounded-xl border border-slate-100 text-xs">
              {user.muteReason || "您的帳號因發布違反社群規範之內容，目前已被處以禁言限制。"}
            </p>
            {user.mutedUntil && (
              <p className="text-[11px] font-bold text-amber-800 bg-amber-50 px-3 py-1.5 rounded-xl border border-amber-200/60 mt-1">
                預計自動解禁時間：{new Date(user.mutedUntil).toLocaleString("zh-TW")}
              </p>
            )}
          </div>

          {/* Impact info */}
          <div className="bg-amber-50/60 border border-amber-200/60 rounded-2xl p-3.5 flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold text-amber-900 text-xs">禁言期間權限受限範圍：</p>
              <ul className="list-disc list-inside text-amber-800 text-[11px] space-y-0.5 font-medium">
                <li>無法發布公開貼文與編輯動態</li>
                <li>無法在公開貼文下方發表留言與回覆</li>
                <li>私人貼文與其他閱讀瀏覽功能不受影響</li>
              </ul>
            </div>
          </div>

          {/* Contact Support & Appeal Notice */}
          <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-100 space-y-2">
            <div className="flex items-center gap-2 text-slate-700 font-bold text-xs">
              <Mail className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>申訴與客服聯繫管道：</span>
            </div>
            <p className="text-slate-500 text-[11px] leading-relaxed">
              若對處分有所疑問，可至「通知中心」提出官方人工審查申訴，或發信至客服信箱：
            </p>
            <a
              href="mailto:help.ualbber@nwn.tw"
              className="inline-flex items-center gap-1.5 font-mono text-emerald-700 font-bold bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200 text-xs hover:bg-emerald-100 transition-colors"
            >
              <Mail className="w-3.5 h-3.5" />
              help.ualbber@nwn.tw
            </a>
          </div>
        </div>

        {/* Modal Footer Actions */}
        <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5">
          {onNavigateToNotifications && (
            <button
              onClick={() => {
                onClose();
                onNavigateToNotifications();
              }}
              className="px-4 py-2.5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-sm"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              前往通知中心申訴
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            onClick={onClose}
            className="px-4 py-2.5 rounded-2xl bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs transition-colors"
          >
            我知道了
          </button>
        </div>
      </div>
    </div>
  );
};
