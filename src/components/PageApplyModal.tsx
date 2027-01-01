import React, { useState } from "react";
import {
  X,
  Sparkles,
  Camera,
  Tag,
  AtSign,
  FileText,
  Check,
  AlertCircle,
  HelpCircle,
  Plus,
} from "lucide-react";
import { User, FanPage } from "../types";
import { compressImage } from "../utils";
import { backdropCloseHandlers } from "../lib/backdropClose";

interface PageApplyModalProps {
  isOpen: boolean;
  onClose: () => void;
  user?: User;
  currentUser?: User;
  existingPage?: FanPage | null;
  onSubmitApplication: (data: {
    name: string;
    handle: string;
    avatar: string;
    bio: string;
    tags: string[];
  }) => Promise<void>;
}

const PRESET_TAGS = [
  "科技資訊",
  "生活日常",
  "美食旅遊",
  "遊戲動漫",
  "影視娛樂",
  "知識科普",
  "音樂藝術",
  "設計美學",
  "迷因梗圖",
  "校園社團",
  "運動健身",
  "寵物萌寵",
];

export const PageApplyModal: React.FC<PageApplyModalProps> = ({
  isOpen,
  onClose,
  user,
  currentUser,
  existingPage,
  onSubmitApplication,
}) => {
  const activeUser = currentUser || user;
  const [name, setName] = useState(existingPage?.name || "");
  const [handle, setHandle] = useState(existingPage?.handle ? existingPage.handle.replace(/^@/, "") : "");
  const [avatar, setAvatar] = useState(
    existingPage?.avatar ||
      activeUser?.avatar ||
      "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=300&q=80"
  );
  const [bio, setBio] = useState(existingPage?.bio || "");
  const [tags, setTags] = useState<string[]>(existingPage?.tags || ["生活日常"]);
  const [customTagInput, setCustomTagInput] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  if (!isOpen) return null;

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImage(file, 400, 400, 0.85);
      setAvatar(compressed);
    } catch (err) {
      console.error("Failed to compress avatar", err);
    }
  };

  const handleToggleTag = (tag: string) => {
    if (tags.includes(tag)) {
      setTags(tags.filter((t) => t !== tag));
    } else {
      if (tags.length >= 5) {
        setErrorMsg("最多可選擇 5 個標籤分類！");
        return;
      }
      setTags([...tags, tag]);
      setErrorMsg("");
    }
  };

  const handleAddCustomTag = () => {
    const clean = customTagInput.trim().replace(/^#/, "");
    if (!clean) return;
    if (tags.includes(clean)) {
      setCustomTagInput("");
      return;
    }
    if (tags.length >= 5) {
      setErrorMsg("最多可選擇 5 個標籤分類！");
      return;
    }
    setTags([...tags, clean]);
    setCustomTagInput("");
    setErrorMsg("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    const cleanName = name.trim();
    const cleanHandle = handle.trim().toLowerCase().replace(/^@/, "").replace(/[^a-z0-9_.]/g, "");
    const cleanBio = bio.trim();

    if (!cleanName) {
      setErrorMsg("請輸入粉絲專頁名稱！");
      return;
    }
    if (cleanName.length < 2 || cleanName.length > 30) {
      setErrorMsg("粉專名稱長度需介於 2 ~ 30 字！");
      return;
    }
    if (!cleanHandle) {
      setErrorMsg("請設定粉專專屬 Handle 帳號！");
      return;
    }
    if (cleanHandle.length < 3 || cleanHandle.length > 25) {
      setErrorMsg("Handle 長度需介於 3 ~ 25 個英數字符！");
      return;
    }
    if (!cleanBio) {
      setErrorMsg("請填寫粉專簡介與資料！");
      return;
    }
    if (tags.length === 0) {
      setErrorMsg("請至少選擇 1 個分類標籤！");
      return;
    }

    try {
      setIsSubmitting(true);
      await onSubmitApplication({
        name: cleanName,
        handle: `@${cleanHandle}`,
        avatar,
        bio: cleanBio,
        tags,
      });
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || "提交申請時發生錯誤，請稍後重試！");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      id="page-apply-modal-backdrop"
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-fadeIn"
      {...backdropCloseHandlers(onClose)}
    >
      <div
        id="page-apply-modal-card"
        className="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-100 animate-scaleUp my-auto max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header (fixed at top) */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3.5 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-2xl bg-emerald-50 text-emerald-600">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-800">
                {existingPage ? "重新提交粉專申請" : "申請建立粉絲專頁"}
              </h2>
              <p className="text-xs text-slate-400">
                成為 Ualbber Creator，開啟專屬粉專與粉絲俱樂部
              </p>
            </div>
          </div>
          <button
            id="page-apply-close-icon-btn"
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-full hover:bg-slate-50 transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="mt-3 p-3 rounded-2xl bg-rose-50 border border-rose-100 flex items-center gap-2.5 text-xs text-rose-600 font-semibold shrink-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-3 flex-1 flex flex-col min-h-0 overflow-hidden">
          {/* Scrollable Form Content */}
          <div className="flex-1 overflow-y-auto overscroll-contain pr-1.5 -mr-1.5 space-y-4">
            {/* Avatar Upload */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                粉專大頭貼
              </label>
              <div className="flex items-center gap-4">
                <div className="relative group w-16 h-16 rounded-full overflow-hidden border-2 border-emerald-200 bg-slate-100 shrink-0 shadow-xs">
                  <img
                    src={avatar}
                    alt="Page Avatar"
                    className="w-full h-full object-cover"
                  />
                  <label className="absolute inset-0 bg-black/40 text-white flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer">
                    <Camera className="w-4 h-4" />
                    <span className="text-[9px]">更換</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleAvatarFileChange}
                    />
                  </label>
                </div>
                <div className="text-xs text-slate-500">
                  <p className="font-semibold text-slate-700">建議尺寸 400x400</p>
                  <p className="text-[11px] text-slate-400">
                    支援 JPG、PNG 格式，系統會自動優化載入速度
                  </p>
                  <label className="inline-block mt-1 text-emerald-600 font-bold hover:underline cursor-pointer">
                    從裝置上傳圖片
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleAvatarFileChange}
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* Page Name */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                粉專名稱 <span className="text-rose-500">*</span>
              </label>
              <input
                id="page-apply-name-input"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：科技觀察室、極光攝影社"
                maxLength={30}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-xs font-medium text-slate-800"
              />
            </div>

            {/* Handle */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                專屬 Handle 帳號代碼 <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-bold">
                  @
                </span>
                <input
                  id="page-apply-handle-input"
                  type="text"
                  value={handle}
                  onChange={(e) => setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ""))}
                  placeholder="tech_insights"
                  maxLength={25}
                  className="w-full pl-8 pr-3.5 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-xs font-mono font-bold text-slate-800"
                />
              </div>
              <p className="text-[10px] text-slate-400 mt-1">
                僅支援小寫英文、數字、底線或點（將用於專屬連結與標記）
              </p>
            </div>

            {/* Bio */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                粉專詳細資料與簡介 <span className="text-rose-500">*</span>
              </label>
              <textarea
                id="page-apply-bio-input"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="向大家介紹你的粉專內容、分享主題或社團宗旨..."
                rows={3}
                maxLength={300}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-xs font-medium text-slate-800 resize-none"
              />
              <div className="text-right text-[10px] text-slate-400">
                {bio.length} / 300
              </div>
            </div>

            {/* Category Tags */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                分類標籤（最多 5 個）<span className="text-rose-500">*</span>
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {PRESET_TAGS.map((t) => {
                  const isSelected = tags.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => handleToggleTag(t)}
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                        isSelected
                          ? "bg-emerald-600 text-white shadow-xs"
                          : "bg-slate-100 hover:bg-slate-200 text-slate-600"
                      }`}
                    >
                      #{t}
                    </button>
                  );
                })}
              </div>

              {/* Custom Tag Input */}
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={customTagInput}
                  onChange={(e) => setCustomTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddCustomTag();
                    }
                  }}
                  placeholder="自訂標籤 (例如：AI開發)"
                  className="flex-1 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={handleAddCustomTag}
                  className="px-3 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold transition-all cursor-pointer flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>新增</span>
                </button>
              </div>

              {/* Selected Tags Display */}
              {tags.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-400 font-medium">已選：</span>
                  {tags.map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1 bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold px-2 py-0.5 rounded-md"
                    >
                      #{t}
                      <button
                        type="button"
                        onClick={() => handleToggleTag(t)}
                        className="hover:text-rose-500 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Submission Notice */}
            <div className="p-3 rounded-2xl bg-amber-50/70 border border-amber-200/70 text-[11px] text-amber-800 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <HelpCircle className="w-3.5 h-3.5 text-amber-600" />
                <span>審核流程須知</span>
              </div>
              <p>
                • 送出後將由管理員進行人工審核，通常於 24 小時內完成。
              </p>
              <p>
                • 每位使用者目前限制建立 1 個粉絲專頁。
              </p>
              <p>
                • 審核通過後，您將自動成為該粉專的管理員，解鎖發文與團隊管理功能。
              </p>
            </div>
          </div>

          {/* Submit Button (fixed at bottom of card) */}
          <div className="pt-3 border-t border-slate-100 shrink-0 flex items-center justify-end gap-2.5 bg-white">
            <button
              id="page-apply-cancel-btn"
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs transition-all cursor-pointer"
            >
              取消
            </button>
            <button
              id="page-apply-submit-btn"
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-500/20 transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
            >
              {isSubmitting ? "正在提交..." : existingPage ? "更新並重新送審" : "提交建立申請"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
