import React, { useState } from "react";
import { ShieldCheck, FileText, AlertTriangle, CheckCircle2, Trash2, ArrowLeft } from "lucide-react";
import { TermKey, TermsConfig } from "../types";
import { formatTermDate, TERM_LABELS } from "../lib/termsDefaults";

interface TermsUpdateModalProps {
  isOpen: boolean;
  termsConfig: TermsConfig;
  isSubmitting?: boolean;
  onAccept: () => Promise<void> | void;
  onDeclineAndDeleteAccount: () => Promise<void> | void;
  onViewTerm: (tab: TermKey) => void;
}

export const TermsUpdateModal: React.FC<TermsUpdateModalProps> = ({
  isOpen,
  termsConfig,
  isSubmitting = false,
  onAccept,
  onDeclineAndDeleteAccount,
  onViewTerm,
}) => {
  const [step, setStep] = useState<"prompt" | "confirm_delete">("prompt");

  React.useEffect(() => {
    if (isOpen) {
      setStep("prompt");
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const updatedKeys: TermKey[] =
    termsConfig.updatedTerms && termsConfig.updatedTerms.length > 0
      ? termsConfig.updatedTerms
      : ["privacy"];
  const updatedNames = updatedKeys.map((k) => TERM_LABELS[k]).join("、");
  const primaryTab: TermKey = updatedKeys[0] || "privacy";

  return (
    <div className="fixed inset-0 z-[120] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn">
      <div className="bg-white text-slate-900 rounded-3xl max-w-lg w-full shadow-2xl border border-slate-100 overflow-hidden animate-scaleUp">
        {step === "prompt" ? (
          <>
            <div className="bg-emerald-50/90 border-b border-emerald-100 px-6 py-5 flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-extrabold text-emerald-700 tracking-wide uppercase">
                  條款更新通知 · 版本 v{termsConfig.version}
                </p>
                <h2 className="text-lg sm:text-xl font-black text-slate-900 leading-snug mt-0.5">
                  我們的「{updatedNames}」已更新
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  更新日期：{formatTermDate(termsConfig.updatedAt)}
                </p>
              </div>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-sm text-slate-600 leading-relaxed">
                為了保障您的權益並符合最新平台規範，我們更新了上述條款內容。請您在繼續使用{" "}
                <strong className="text-slate-900">ualbber</strong> 之前閱讀並確認是否接受。
              </p>

              {termsConfig.changeSummary && (
                <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 space-y-1.5">
                  <p className="text-xs font-bold text-slate-700">本次更新重點</p>
                  <p className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                    {termsConfig.changeSummary}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {updatedKeys.map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onViewTerm(key)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold transition-colors cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>查看完整《{TERM_LABELS[key]}》</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => onViewTerm(primaryTab)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <span>瀏覽所有條款</span>
                </button>
              </div>

              <div className="pt-2 space-y-2.5">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    void onAccept();
                  }}
                  className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isSubmitting ? "正在儲存..." : "我已閱讀並接受，繼續使用"}</span>
                </button>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setStep("confirm_delete")}
                  className="w-full py-2.5 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>不接受更新（前往刪除帳戶）</span>
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="bg-rose-50 border-b border-rose-100 px-6 py-5 flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-black text-rose-900">
                  不接受更新條款將需要刪除帳戶
                </h2>
                <p className="text-xs text-rose-700 mt-1">
                  此操作無法復原，請先確認是否繼續
                </p>
              </div>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-sm text-slate-600 leading-relaxed">
                若您不同意更新後的「<strong>{updatedNames}</strong>」，我們將無法繼續提供 ualbber 服務。按下下方確認刪除後，系統會永久清除：
              </p>
              <ul className="list-disc list-inside text-xs sm:text-sm text-slate-600 space-y-1 bg-slate-50 rounded-2xl p-4 border border-slate-200/80">
                <li>您的個人帳號與登入資訊</li>
                <li>您發布的所有貼文、留言與您擁有的粉專</li>
                <li>您的通知紀錄，並將您從他人的好友名單中移除</li>
              </ul>

              <div className="flex flex-col-reverse sm:flex-row items-center gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setStep("prompt")}
                  className="w-full sm:w-auto flex-1 py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>返回重新檢視條款</span>
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    void onDeclineAndDeleteAccount();
                  }}
                  className="w-full sm:w-auto flex-1 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{isSubmitting ? "處理中..." : "確認刪除帳戶並登出"}</span>
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
