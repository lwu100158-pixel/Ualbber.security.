import React, { useState, useRef } from "react";
import { AlertTriangle, X, Send, Flag, Image as ImageIcon, Trash2 } from "lucide-react";
import { User, Post } from "../types";
import { compressImage } from "../lib/imageCompressor";
import { showToast } from "../lib/appDialog";
import { isReportProtectedTarget } from "../utils";

interface ReportModalProps {
  targetUser: {
    id: string;
    name: string;
    avatar: string;
    handle?: string;
    email?: string;
    isAdmin?: boolean;
    isPage?: boolean;
    blockHistory?: any[];
  };
  targetPost?: Post;
  currentUser: User;
  onClose: () => void;
  onSubmitReport: (reportData: {
    targetUserId: string;
    targetUserName: string;
    reportedPostId?: string;
    reportedContent?: string;
    reportedImageUrl?: string;
    category: string;
    detailReason: string;
    blockHistory?: any[];
  }) => Promise<void>;
}

const REPORT_CATEGORIES = [
  "騷擾或人身攻擊",
  "仇恨言論或歧視",
  "不當/色情內容",
  "詐騙、不實或垃圾訊息",
  "暴力或危險行為",
  "其他違規行為",
];

export const ReportModal: React.FC<ReportModalProps> = ({
  targetUser,
  targetPost,
  currentUser,
  onClose,
  onSubmitReport,
}) => {
  const [category, setCategory] = useState(REPORT_CATEGORIES[0]);
  const [detailReason, setDetailReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [customEvidenceImage, setCustomEvidenceImage] = useState<string | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Auto include post image if reporting a specific post with image
  const effectiveImageUrl = customEvidenceImage || (targetPost?.imageUrl ? targetPost.imageUrl : undefined);

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsUploadingImage(true);
      const compressed = await compressImage(file, 1024, 0.75);
      setCustomEvidenceImage(compressed);
    } catch (err) {
      console.error("Evidence image upload failed:", err);
      showToast("圖片上傳失敗，請再試一次", "error");
    } finally {
      setIsUploadingImage(false);
    }
  };

  const isProtected = isReportProtectedTarget(targetUser, targetPost);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (isProtected) {
      showToast("管理員帳號與官方粉專受系統保護，無法提出檢舉。", "warning");
      onClose();
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmitReport({
        targetUserId: targetUser.id,
        targetUserName: targetUser.name,
        reportedPostId: targetPost?.id,
        reportedContent: targetPost ? targetPost.content : undefined,
        reportedImageUrl: effectiveImageUrl,
        category,
        detailReason,
        blockHistory: targetUser.blockHistory || [],
      });
      onClose();
    } catch (err) {
      console.error("Report submit error:", err);
      showToast("檢舉送出失敗，請重試", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[115] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="p-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-rose-500/20 rounded-xl text-rose-400">
              <Flag className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">檢舉內容與使用者</h3>
              <p className="text-[11px] text-slate-400">協助維護友善安全的社群環境</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-full hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isProtected ? (
          <div className="p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 mx-auto flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-slate-900">此對象受系統保護</h4>
              <p className="text-xs text-slate-500 leading-relaxed">
                管理員帳號與官方粉專無法被檢舉。若有問題或建議，歡迎透過「意見與錯誤反饋」與我們聯繫。
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
            >
              我知道了
            </button>
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1">
          {/* Target Profile Summary */}
          <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100 flex items-center gap-3">
            <img
              src={targetUser.avatar}
              alt={targetUser.name}
              className="w-10 h-10 rounded-full object-cover ring-2 ring-rose-200 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-slate-800 truncate">{targetUser.name}</div>
              <div className="text-[10px] text-slate-500">
                {targetUser.handle ? `@${targetUser.handle}` : `ID: ${targetUser.id}`}
              </div>
            </div>
            {targetUser.blockHistory && targetUser.blockHistory.length > 0 && (
              <span className="text-[10px] bg-rose-100 text-rose-800 font-bold px-2 py-0.5 rounded-full shrink-0">
                已有 {targetUser.blockHistory.length} 次違規紀錄
              </span>
            )}
          </div>

          {/* Target Post Preview if reporting specific post */}
          {targetPost && (
            <div className="p-3 bg-amber-50/60 rounded-2xl border border-amber-100 text-xs text-slate-700 space-y-2">
              <div className="font-bold text-amber-900 text-[11px] flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                涉嫌違規貼文內容：
              </div>
              {targetPost.content && (
                <p className="line-clamp-3 text-slate-600 italic font-mono bg-white/60 p-2 rounded-lg border border-amber-100">
                  "{targetPost.content}"
                </p>
              )}
              {targetPost.imageUrl && !customEvidenceImage && (
                <div className="mt-1.5 flex items-center gap-2 bg-white/70 p-2 rounded-xl border border-amber-200">
                  <img
                    src={targetPost.imageUrl}
                    alt="涉嫌違規貼文圖片"
                    className="w-12 h-12 object-cover rounded-lg ring-1 ring-amber-300 shrink-0"
                  />
                  <div className="min-w-0 text-[11px] text-amber-800 font-medium">
                    貼文內附圖片將同步送交 AI 進行視覺審查
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Evidence Image Upload */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                附帶檢舉違規截圖或圖片 (選填，AI 將進行視覺嚴格審查)：
              </label>
              {customEvidenceImage && (
                <button
                  type="button"
                  onClick={() => setCustomEvidenceImage(null)}
                  className="text-[11px] text-rose-600 font-bold hover:underline flex items-center gap-0.5"
                >
                  <Trash2 className="w-3 h-3" />
                  移除圖片
                </button>
              )}
            </div>

            {customEvidenceImage ? (
              <div className="relative rounded-2xl overflow-hidden border border-rose-200 bg-rose-50/40 p-2 flex items-center gap-3">
                <img
                  src={customEvidenceImage}
                  alt="檢舉附圖"
                  className="w-16 h-16 object-cover rounded-xl border border-rose-300"
                />
                <div className="text-xs text-rose-900 flex-1 min-w-0 font-medium">
                  已附加自訂檢舉違規截圖，將交由 AI 嚴格進行圖片與文字多模態交叉審查。
                </div>
              </div>
            ) : (
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-200 hover:border-rose-400 bg-slate-50/60 hover:bg-rose-50/20 p-3 rounded-2xl text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-1.5"
              >
                <ImageIcon className="w-5 h-5 text-slate-400" />
                <span className="text-xs text-slate-600 font-medium">
                  {isUploadingImage ? "正在讀取圖片..." : "點擊上傳涉嫌違規之截圖或圖片 (支援 JPG、PNG)"}
                </span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageChange}
                  className="hidden"
                />
              </div>
            )}
          </div>

          {/* Category selection */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              請選擇檢舉類別：
            </label>
            <div className="grid grid-cols-2 gap-2">
              {REPORT_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`p-2.5 text-xs font-semibold rounded-xl border text-left transition-all cursor-pointer ${
                    category === cat
                      ? "bg-rose-50 border-rose-400 text-rose-800 shadow-xs"
                      : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Detail explanation */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              補充說明 (選填)：
            </label>
            <textarea
              value={detailReason}
              onChange={(e) => setDetailReason(e.target.value)}
              placeholder="請詳細說明具體違規情況，幫助系統與 AI 進行更精確的嚴格裁決..."
              className="w-full p-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-rose-400 focus:outline-none transition-all resize-none h-20"
            />
          </div>

          {/* Submit buttons */}
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2.5 text-slate-600 font-bold text-xs hover:bg-slate-100 rounded-xl transition-all cursor-pointer"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 bg-rose-500 hover:bg-rose-600 disabled:bg-rose-300 text-white font-bold text-xs rounded-xl transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
            >
              {isSubmitting ? (
                <span>AI 嚴格審查中...</span>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>送出檢舉並啟動 AI 安全審查</span>
                </>
              )}
            </button>
          </div>
        </form>
        )}
      </div>
    </div>
  );
};
