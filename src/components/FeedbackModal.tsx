import React, { useState, useRef, useEffect } from "react";
import { X, MessageSquarePlus, Image as ImageIcon, Camera, Send, CheckCircle2, Clock, AlertCircle, Trash2, History, ChevronRight, Tag, Bug, Lightbulb, MessageCircle } from "lucide-react";
import { FeedbackItem, FeedbackType, User } from "../types";
import { saveFeedbackToFirestore } from "../services/firestoreService";
import { getFeedbackChatRoomId, initFeedbackChatChannelRtdb } from "../lib/chatRtdb";
import { FeedbackChatModal } from "./FeedbackChatModal";
import { CameraCaptureModal } from "./CameraCaptureModal";
import { compressImageFile, getFeedbackTicketNumber } from "../utils";
import { getEffectivePlanTier } from "../lib/planConfig";

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User;
  userFeedbacks: FeedbackItem[];
  initialTab?: "create" | "history";
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  userFeedbacks,
  initialTab = "create",
}) => {
  const [activeTab, setActiveTab] = useState<"create" | "history">(initialTab);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);
  const [type, setType] = useState<FeedbackType>("bug");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [isCompressing, setIsCompressing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [submittedTicketNum, setSubmittedTicketNum] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [zoomedImageUrl, setZoomedImageUrl] = useState<string | null>(null);
  const [activeChatFeedback, setActiveChatFeedback] = useState<FeedbackItem | null>(null);
  const [lastSubmittedFeedback, setLastSubmittedFeedback] = useState<FeedbackItem | null>(null);

  const [isCameraOpen, setIsCameraOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const processImageFiles = async (fileList: File[]) => {
    if (fileList.length === 0) return;

    if (images.length + fileList.length > 4) {
      setErrorMessage("最多只能上傳 4 張圖片喔！");
      return;
    }

    setErrorMessage("");
    setIsCompressing(true);

    try {
      const compressedList: string[] = [];
      for (const file of fileList) {
        if (!file.type.startsWith("image/")) continue;
        const compressed = await compressImageFile(file, 1000, 1000, 0.7);
        compressedList.push(compressed);
      }
      setImages((prev) => [...prev, ...compressedList]);
    } catch (err) {
      console.error("Image compression error:", err);
      setErrorMessage("圖片處理失敗，請重試");
    } finally {
      setIsCompressing(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files: File[] = e.target.files ? Array.from(e.target.files) : [];
    await processImageFiles(files);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removeImage = (index: number) => {
    setImages((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMessage("請填寫反饋標題");
      return;
    }
    if (!content.trim()) {
      setErrorMessage("請填寫詳細內容描述");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage("");

    try {
      const userId = currentUser?.id || "guest";
      const userName = currentUser?.name || currentUser?.username || "用戶";
      const userEmail = currentUser?.email || "";

      let ticketNumber: string | undefined = undefined;
      if (type === "bug") {
        const existingBugCount = userFeedbacks.filter((f) => f.type === "bug").length;
        ticketNumber = `#${String(existingBugCount + 1).padStart(4, "0")}`;
      }

      const fbId = `fb_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
      const chatRoomId = getFeedbackChatRoomId(fbId, userId);

      const submitterTier = getEffectivePlanTier(currentUser);
      const submitterIsPlus = submitterTier !== "free";

      const newFeedback: FeedbackItem = {
        id: fbId,
        userId,
        userName,
        userEmail,
        type,
        ticketNumber,
        title: title.trim(),
        content: content.trim(),
        images,
        status: "pending",
        createdAt: new Date().toISOString(),
        chatRoomId,
        isPlus: submitterIsPlus,
        planTier: submitterTier,
        priority: submitterIsPlus ? "high" : "normal",
      };

      await saveFeedbackToFirestore(newFeedback);
      await initFeedbackChatChannelRtdb({
        feedbackId: fbId,
        userId,
        userName,
        title: newFeedback.title || "意見反饋",
        content: newFeedback.content,
        ticketNumber,
      }).catch((chatErr) => {
        console.warn("Auto init feedback chat room error:", chatErr);
      });

      setLastSubmittedFeedback(newFeedback);
      setSubmitSuccess(true);
      setSubmittedTicketNum(ticketNumber || null);
      setTitle("");
      setContent("");
      setImages([]);
    } catch (err) {
      console.error("Feedback submission error:", err);
      setErrorMessage("提交失敗，請重試");
    } finally {
      setIsSubmitting(false);
    }
  };

  const statusBadge = (status: string) => {
    switch (status) {
      case "completed":
        return (
          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200 shrink-0 whitespace-nowrap">
            <CheckCircle2 className="w-3.5 h-3.5" /> 已完成
          </span>
        );
      case "in_progress":
        return (
          <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full border border-blue-200 shrink-0 whitespace-nowrap">
            <Clock className="w-3.5 h-3.5 animate-spin" /> 處理中
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200 shrink-0 whitespace-nowrap">
            <Clock className="w-3.5 h-3.5" /> 待處理
          </span>
        );
    }
  };

  const typeBadge = (t: FeedbackType) => {
    switch (t) {
      case "bug":
        return (
          <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded bg-rose-100 text-rose-700">
            <Bug className="w-3 h-3" />
            <span>系統錯誤</span>
          </span>
        );
      case "feature":
        return (
          <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded bg-purple-100 text-purple-700">
            <Lightbulb className="w-3 h-3" />
            <span>功能建議</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
            <MessageCircle className="w-3 h-3" />
            <span>其他問題</span>
          </span>
        );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white w-full max-w-xl rounded-2xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
              <MessageSquarePlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">意見與錯誤反饋</h3>
              <p className="text-xs text-slate-500">協助我們改善社群體驗，回報問題將由管理員專人處理</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Tabs */}
        <div className="flex border-b border-slate-100 bg-slate-50/30 px-6">
          <button
            onClick={() => setActiveTab("create")}
            className={`py-3 px-4 font-bold text-xs flex items-center gap-1.5 border-b-2 transition-all cursor-pointer ${
              activeTab === "create"
                ? "border-emerald-600 text-emerald-600"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <MessageSquarePlus className="w-4 h-4" />
            提交新反饋
          </button>
          <button
            onClick={() => setActiveTab("history")}
            className={`py-3 px-4 font-bold text-xs flex items-center gap-1.5 border-b-2 transition-all cursor-pointer ${
              activeTab === "history"
                ? "border-emerald-600 text-emerald-600"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <History className="w-4 h-4" />
            歷史紀錄 ({userFeedbacks.length})
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-6 overflow-y-auto flex-1">
          {activeTab === "create" ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              {submitSuccess && (
                <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl space-y-2 animate-in fade-in">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>
                      已成功提交反饋！
                      {submittedTicketNum && (
                        <strong className="mx-1 text-rose-700 bg-rose-100 px-1.5 py-0.5 rounded border border-rose-200">
                          專案編號 {submittedTicketNum}
                        </strong>
                      )}
                      系統已自動為您與管理員建立專屬聊天頻道！
                    </span>
                  </div>
                  {lastSubmittedFeedback && (
                    <div className="flex items-center gap-2 pl-6">
                      <button
                        type="button"
                        onClick={() => setActiveChatFeedback(lastSubmittedFeedback)}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>立即進入聊天頻道</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSubmitSuccess(false);
                          setActiveTab("history");
                        }}
                        className="px-3 py-1.5 bg-white hover:bg-emerald-100/70 text-emerald-800 border border-emerald-200 text-xs font-bold rounded-xl cursor-pointer transition-colors"
                      >
                        查看回報紀錄
                      </button>
                    </div>
                  )}
                </div>
              )}

              {errorMessage && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Type Selection */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">反饋類別</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setType("bug")}
                    className={`p-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      type === "bug"
                        ? "bg-rose-50 border-rose-400 text-rose-700 shadow-xs"
                        : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <Bug className="w-3.5 h-3.5" />
                    <span>系統錯誤 (Bug)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setType("feature")}
                    className={`p-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      type === "feature"
                        ? "bg-purple-50 border-purple-400 text-purple-700 shadow-xs"
                        : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                    <span>功能建議</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setType("other")}
                    className={`p-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      type === "other"
                        ? "bg-emerald-50 border-emerald-400 text-emerald-700 shadow-xs"
                        : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>其他問題</span>
                  </button>
                </div>
              </div>

              {/* Title */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  反饋主題 / 錯誤標題 <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="例如：點擊個人頭像時出現 404 錯誤"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
                  maxLength={60}
                />
              </div>

              {/* Content */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  詳細描述 <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={4}
                  placeholder="請詳細說明您遇到的狀況、操作步驟或改進建議..."
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all resize-none"
                  maxLength={1000}
                />
              </div>

              {/* Image Upload with Compression */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-slate-700 flex items-center gap-1">
                    <ImageIcon className="w-3.5 h-3.5 text-slate-500" />
                    附加圖片 (自動壓縮品質 / 最多 4 張)
                  </label>
                  <span className="text-[11px] text-slate-400">{images.length}/4</span>
                </div>

                {/* Previews */}
                <div className="grid grid-cols-4 gap-2 mb-2">
                  {images.map((img, index) => (
                    <div key={index} className="relative group aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                      <img src={img} alt="上傳預覽" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => removeImage(index)}
                        className="absolute top-1 right-1 bg-black/60 hover:bg-rose-600 text-white p-1 rounded-full opacity-90 transition-all cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}

                  {images.length < 4 && (
                    <>
                      <button
                        type="button"
                        disabled={isCompressing}
                        onClick={() => fileInputRef.current?.click()}
                        className="aspect-square border-2 border-dashed border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/30 rounded-xl flex flex-col items-center justify-center text-slate-400 hover:text-emerald-600 transition-all cursor-pointer"
                      >
                        <ImageIcon className="w-5 h-5 mb-1" />
                        <span className="text-[10px] font-bold">
                          {isCompressing ? "壓縮中..." : "+ 上傳圖片"}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={isCompressing}
                        onClick={() => setIsCameraOpen(true)}
                        className="aspect-square border-2 border-dashed border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/30 rounded-xl flex flex-col items-center justify-center text-slate-400 hover:text-emerald-600 transition-all cursor-pointer"
                      >
                        <Camera className="w-5 h-5 mb-1" />
                        <span className="text-[10px] font-bold">拍照附圖</span>
                      </button>
                    </>
                  )}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </div>

              {/* Submit Button */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting || isCompressing}
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 active:scale-98 text-white font-bold text-xs rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  {isSubmitting ? "正在提交中..." : "確認發送反饋"}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-3">
              {userFeedbacks.length === 0 ? (
                <div className="py-12 text-center text-slate-400">
                  <MessageSquarePlus className="w-10 h-10 mx-auto mb-2 opacity-40" />
                  <p className="text-xs">您尚未提交過任何反饋喔！</p>
                </div>
              ) : (
                userFeedbacks.map((fb) => {
                  const ticketNum = getFeedbackTicketNumber(fb, userFeedbacks);
                  return (
                    <div
                      key={fb.id}
                      className="p-4 bg-slate-50/70 border border-slate-200/80 rounded-2xl space-y-2 hover:bg-slate-50 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap min-w-0 flex-1">
                          {ticketNum && (
                            <span className="font-mono text-xs font-black px-2 py-0.5 rounded bg-rose-600 text-white shadow-2xs flex items-center gap-1 shrink-0">
                              <Tag className="w-3 h-3" />
                              {ticketNum}
                            </span>
                          )}
                          {typeBadge(fb.type)}
                          <span className="text-xs font-bold text-slate-800 truncate">{fb.title}</span>
                        </div>
                        {statusBadge(fb.status)}
                      </div>

                    <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">{fb.content}</p>

                    {fb.images && fb.images.length > 0 && (
                      <div className="flex gap-2 pt-1 overflow-x-auto">
                        {fb.images.map((img, idx) => (
                          <img
                            key={idx}
                            src={img}
                            alt="附圖"
                            className="w-14 h-14 object-cover rounded-lg border border-slate-200 cursor-pointer hover:opacity-90 transition-opacity"
                            onClick={() => setZoomedImageUrl(img)}
                          />
                        ))}
                      </div>
                    )}

                    {/* Admin Reply Box */}
                    {fb.adminReply && (
                      <div className="mt-3 p-3 bg-white border border-emerald-200 rounded-xl space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-emerald-700 font-bold">
                          <span className="inline-flex items-center gap-1">
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>官方管理員回覆：</span>
                          </span>
                          {fb.repliedAt && (
                            <span className="text-slate-400 font-normal">
                              {new Date(fb.repliedAt).toLocaleString()}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-700 whitespace-pre-wrap">{fb.adminReply}</p>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/60">
                      <button
                        type="button"
                        onClick={() => setActiveChatFeedback(fb)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>開啟聊天頻道</span>
                      </button>
                      <div className="text-[10px] text-slate-400 text-right">
                        提交時間：{new Date(fb.createdAt).toLocaleString()}
                      </div>
                    </div>
                  </div>
                );
              })
              )}
            </div>
          )}
        </div>
      </div>

      {/* Image Zoom Lightbox Modal */}
      {zoomedImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 animate-fadeIn"
          onClick={() => setZoomedImageUrl(null)}
        >
          <button
            type="button"
            onClick={() => setZoomedImageUrl(null)}
            className="absolute top-4 right-4 text-white/80 hover:text-white bg-slate-800/60 p-2.5 rounded-full backdrop-blur-xs transition-colors cursor-pointer"
            title="關閉"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={zoomedImageUrl}
            alt="放大檢視"
            className="max-w-full max-h-[90vh] object-contain rounded-xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      <FeedbackChatModal
        isOpen={Boolean(activeChatFeedback)}
        onClose={() => setActiveChatFeedback(null)}
        feedback={activeChatFeedback}
        currentUser={currentUser}
        ticketNumber={
          activeChatFeedback
            ? getFeedbackTicketNumber(activeChatFeedback, userFeedbacks)
            : null
        }
      />
      <CameraCaptureModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onCapture={(file) => {
          void processImageFiles([file]);
        }}
      />
    </div>
  );
};
