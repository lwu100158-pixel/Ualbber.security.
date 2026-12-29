import React from "react";
import { Sparkles, Trophy, Video, Crown, X, ArrowRight, Star } from "lucide-react";

interface CreatorInviteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApply?: () => void;
  onStartApply?: () => void;
  onDismiss30Days?: () => void;
}

export const CreatorInviteModal: React.FC<CreatorInviteModalProps> = ({
  isOpen,
  onClose,
  onApply,
  onStartApply,
  onDismiss30Days,
}) => {
  if (!isOpen) return null;

  const handleClose = () => {
    localStorage.setItem(
      "ualbber_creator_invite_snooze_until",
      new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
    );
    onClose();
  };

  const handleApply = () => {
    localStorage.setItem(
      "ualbber_creator_invite_snooze_until",
      new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString()
    );
    if (onStartApply) {
      onStartApply();
    } else if (onApply) {
      onApply();
    } else {
      onClose();
    }
  };

  const handleDismiss = () => {
    localStorage.setItem(
      "ualbber_creator_invite_snooze_until",
      new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
    );
    if (onDismiss30Days) {
      onDismiss30Days();
    } else {
      onClose();
    }
  };

  return (
    <div
      id="creator-invite-modal-backdrop"
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-fadeIn"
      onClick={handleClose}
    >
      <div
        id="creator-invite-modal-card"
        className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-emerald-100 animate-scaleUp relative max-h-[90vh] flex flex-col my-auto overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Decorative Banner */}
        <div className="bg-linear-to-tr from-emerald-600 via-teal-600 to-cyan-500 p-5 sm:p-6 text-white relative overflow-hidden shrink-0">
          {/* Subtle Background Shapes */}
          <div className="absolute -right-8 -top-8 w-36 h-36 bg-white/10 rounded-full blur-xl pointer-events-none" />
          <div className="absolute -left-6 -bottom-6 w-32 h-32 bg-emerald-400/20 rounded-full blur-lg pointer-events-none" />

          {/* Close button */}
          <button
            id="creator-invite-close-btn"
            type="button"
            onClick={handleClose}
            className="absolute top-4 right-4 text-white/80 hover:text-white p-1.5 rounded-full bg-black/10 hover:bg-black/20 transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-xs font-bold tracking-wide">
              <Sparkles className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />
              UALBBER CREATOR PROGRAM
            </span>
          </div>

          <h2 className="text-xl sm:text-2xl font-black tracking-tight mt-1">
            建立你的粉絲專頁
          </h2>
          <p className="text-emerald-50 text-xs sm:text-sm mt-1">
            成為 Ualbber Creator 的一員，開啟專屬創作者特權與粉絲福利！
          </p>
        </div>

        {/* Perks list & scrollable content */}
        <div className="p-5 sm:p-6 space-y-3.5 flex-1 overflow-y-auto overscroll-contain">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">
            創作者成長福利階梯
          </div>

          <div className="space-y-2.5">
            <div className="flex items-start gap-3 p-3 rounded-2xl bg-emerald-50/60 border border-emerald-100/80">
              <div className="p-2 rounded-xl bg-emerald-500 text-white shrink-0 shadow-xs">
                <Trophy className="w-4 h-4" />
              </div>
              <div className="text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-slate-800">500 追蹤</span>
                  <span className="bg-emerald-100 text-emerald-700 text-[10px] font-bold px-1.5 py-0.2 rounded-md">
                    Lv.1 創作者
                  </span>
                </div>
                <p className="text-slate-600 mt-0.5">
                  正式加入 Ualbber Creator 一員，解鎖 Creator 認證徽章與福利中心數據後台。
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3 rounded-2xl bg-blue-50/60 border border-blue-100/80">
              <div className="p-2 rounded-xl bg-blue-500 text-white shrink-0 shadow-xs">
                <Video className="w-4 h-4" />
              </div>
              <div className="text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-slate-800">1,000 追蹤</span>
                  <span className="bg-blue-100 text-blue-700 text-[10px] font-bold px-1.5 py-0.2 rounded-md">
                    Lv.2 進階特權
                  </span>
                </div>
                <p className="text-slate-600 mt-0.5">
                  上傳高畫質影片特權，影片上傳大小限制直接提高至 <strong className="text-blue-700">50MB</strong>！
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-3 rounded-2xl bg-amber-50/60 border border-amber-100/80">
              <div className="p-2 rounded-xl bg-amber-500 text-white shrink-0 shadow-xs">
                <Crown className="w-4 h-4" />
              </div>
              <div className="text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-slate-800">1,500 追蹤</span>
                  <span className="bg-amber-100 text-amber-700 text-[10px] font-bold px-1.5 py-0.2 rounded-md">
                    Lv.3 專屬俱樂部
                  </span>
                </div>
                <p className="text-slate-600 mt-0.5">
                  解鎖「專屬粉絲俱樂部」，可自訂追蹤天數與簽到條件，發布會員限定專屬內容！
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Action buttons (always visible at bottom) */}
        <div className="p-4 sm:p-5 pt-2 border-t border-slate-100 bg-slate-50/50 space-y-2 shrink-0">
          <button
            id="creator-invite-apply-btn"
            type="button"
            onClick={handleApply}
            className="w-full py-3 px-4 rounded-2xl bg-linear-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-bold text-xs sm:text-sm shadow-md shadow-emerald-500/20 flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-98"
          >
            <Star className="w-4 h-4 fill-white" />
            <span>立即建立粉絲專頁</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <button
            id="creator-invite-dismiss-btn"
            type="button"
            onClick={handleDismiss}
            className="w-full py-2.5 px-4 rounded-2xl bg-white hover:bg-slate-100 text-slate-600 text-xs font-semibold border border-slate-200 transition-all cursor-pointer"
          >
            暫時不要（30 天內不再提醒）
          </button>
        </div>
      </div>
    </div>
  );
};
