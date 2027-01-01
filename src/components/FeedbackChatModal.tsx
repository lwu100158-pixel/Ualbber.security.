import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  X,
  Send,
  MessageCircle,
  Tag,
  Image as ImageIcon,
  Camera,
  Video,
  Loader2,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  Clock,
  Settings,
  Download,
} from "lucide-react";
import {
  ChatMessage,
  FeedbackItem,
  FeedbackReplyTemplate,
  Notification,
  User,
} from "../types";
import {
  sendFeedbackChatMessageRtdb,
  subscribeFeedbackChatRtdb,
} from "../lib/chatRtdb";
import {
  DEFAULT_FEEDBACK_REPLY_TEMPLATES,
  saveNotificationToFirestore,
  subscribeFeedbackReplyTemplates,
} from "../services/firestoreService";
import { uploadFileToStorage } from "../lib/storageUpload";
import { formatThreadsTime, downloadImageFile, downloadMediaFile } from "../utils";
import { showToast } from "../lib/appDialog";
import { CameraCaptureModal } from "./CameraCaptureModal";
import { backdropCloseHandlers } from "../lib/backdropClose";

interface FeedbackChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  feedback: FeedbackItem | null;
  currentUser: User;
  isAdminView?: boolean;
  ticketNumber?: string | null;
  replyTemplates?: FeedbackReplyTemplate[];
}

export const FeedbackChatModal: React.FC<FeedbackChatModalProps> = ({
  isOpen,
  onClose,
  feedback,
  currentUser,
  isAdminView = false,
  ticketNumber,
  replyTemplates: propTemplates,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [showTemplates, setShowTemplates] = useState(true);
  const [localTemplates, setLocalTemplates] = useState<FeedbackReplyTemplate[]>(
    propTemplates && propTemplates.length > 0
      ? propTemplates
      : DEFAULT_FEEDBACK_REPLY_TEMPLATES
  );
  const [zoomedImage, setZoomedImage] = useState<{ url: string; name: string } | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);

  const handleDownloadImage = async (url: string, name: string) => {
    const ok = await downloadImageFile(url, name);
    if (!ok) {
      showToast("無法下載此圖片，請稍後再試。", "error");
    }
  };

  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (propTemplates && propTemplates.length > 0) {
      setLocalTemplates(propTemplates);
      return;
    }
    if (!isOpen || !isAdminView) return;
    const unsub = subscribeFeedbackReplyTemplates(setLocalTemplates);
    return () => unsub();
  }, [isOpen, isAdminView, propTemplates]);

  useEffect(() => {
    if (!isOpen || !feedback?.id) {
      setMessages([]);
      return;
    }
    const unsub = subscribeFeedbackChatRtdb(feedback.id, feedback.userId, (nextMsgs) => {
      setMessages(nextMsgs);
    });
    return () => unsub();
  }, [isOpen, feedback?.id, feedback?.userId]);

  useEffect(() => {
    if (!isOpen) return;
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (zoomedImage) setZoomedImage(null);
      else onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, zoomedImage, onClose]);

  if (!isOpen || !feedback) return null;

  const handleSendText = async (e?: React.FormEvent, overrideText?: string) => {
    e?.preventDefault();
    const content = (overrideText ?? draft).trim();
    if (!content || isSending) return;

    setIsSending(true);
    try {
      const msg: ChatMessage = {
        id: `fbmsg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        senderId: currentUser.id,
        receiverId: isAdminView ? feedback.userId : "admin",
        content,
        createdAt: new Date().toISOString(),
      };
      await sendFeedbackChatMessageRtdb(feedback.id, feedback.userId, msg);
      if (overrideText === undefined) setDraft("");

      // Push in-app notification when admin replies in feedback chat
      if (isAdminView && feedback.userId) {
        const notif: Notification = {
          id: `notif_fbchat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          userId: feedback.userId,
          type: "system",
          title: ticketNumber
            ? `客服頻道新訊息 [${ticketNumber}]`
            : `管理員在反饋頻道回覆了您`,
          message: `針對「${feedback.title || "意見反饋"}」：${content.slice(0, 140)}`,
          feedbackId: feedback.id,
          createdAt: new Date().toISOString(),
          read: false,
        };
        saveNotificationToFirestore(notif).catch(() => {});
      }
    } catch (err) {
      console.error("Send feedback chat error:", err);
      showToast("訊息傳送失敗，請稍後再試。", "error");
    } finally {
      setIsSending(false);
    }
  };

  const uploadImageFile = async (file: File) => {
    const isVideo = file.type.startsWith("video/");
    const isImage = file.type.startsWith("image/");
    if (!isImage && !isVideo) {
      showToast("目前聊天頻道僅支援上傳圖片或影片檔案。", "warning");
      return;
    }
    const maxBytes = isVideo ? 50 * 1024 * 1024 : 5 * 1024 * 1024;
    if (file.size > maxBytes) {
      showToast(isVideo ? "影片大小不可超過 50MB。" : "圖片大小不可超過 5MB。", "warning");
      return;
    }

    setIsUploadingImage(true);
    try {
      const folder = isVideo ? "posts/videos" : "posts/attachments";
      const url = await uploadFileToStorage(file, folder);
      const msg: ChatMessage = {
        id: `${isVideo ? "fbvid" : "fbimg"}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        senderId: currentUser.id,
        receiverId: isAdminView ? feedback.userId : "admin",
        content: isVideo ? `[影片] ${file.name}` : `[圖片] ${file.name}`,
        attachment: {
          name: file.name,
          url,
          type: file.type,
          size: file.size,
        },
        createdAt: new Date().toISOString(),
      };
      await sendFeedbackChatMessageRtdb(feedback.id, feedback.userId, msg);
    } catch (err: any) {
      showToast(err?.message || (isVideo ? "影片上傳失敗，請稍後再試。" : "圖片上傳失敗，請稍後再試。"), "error");
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await uploadImageFile(file);
  };

  const statusMeta =
    feedback.status === "completed"
      ? {
          label: "已完成",
          cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
          icon: <CheckCircle2 className="w-3 h-3" />,
        }
      : feedback.status === "in_progress"
      ? {
          label: "處理中",
          cls: "bg-blue-50 text-blue-700 border-blue-200",
          icon: <Settings className="w-3 h-3" />,
        }
      : {
          label: "待處理",
          cls: "bg-amber-50 text-amber-700 border-amber-200",
          icon: <Clock className="w-3 h-3" />,
        };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="反饋專屬聊天頻道"
      className="fixed inset-0 z-[150] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-0 sm:p-4 animate-fadeIn"
      {...backdropCloseHandlers(onClose)}
    >
      <div
        className="w-full h-full sm:h-[85vh] sm:max-w-xl bg-white sm:rounded-3xl shadow-2xl border border-slate-200/80 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <header className="shrink-0 px-4 py-3.5 bg-white border-b border-slate-200/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200/80 flex items-center justify-center shrink-0">
              {isAdminView ? (
                <MessageCircle className="w-5 h-5" />
              ) : (
                <ShieldCheck className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                {ticketNumber && (
                  <span className="font-mono text-[10px] font-black px-1.5 py-0.5 rounded bg-rose-600 text-white inline-flex items-center gap-0.5 shrink-0">
                    <Tag className="w-2.5 h-2.5" />
                    {ticketNumber}
                  </span>
                )}
                <h3 className="text-sm font-black text-slate-900 truncate">
                  {feedback.title || "反饋客服頻道"}
                </h3>
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-[11px] text-slate-500 truncate">
                  {isAdminView ? `對話對象：${feedback.userName}` : "與官方管理員一對一對話"}
                </span>
                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 whitespace-nowrap ${statusMeta.cls}`}
                >
                  {statusMeta.icon}
                  {statusMeta.label}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            aria-label="關閉聊天頻道"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Messages Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 bg-[#f8fafc] dark:bg-slate-950 space-y-3">
          {/* Ticket Context Fallback if chat channel has no opening messages yet */}
          {messages.length === 0 && (
            <div className="bg-white border border-slate-200/80 rounded-2xl p-3.5 text-xs text-slate-600 space-y-1.5 shadow-2xs">
              <div className="font-bold text-slate-800 flex items-center gap-1.5">
                <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                <span>反饋內容摘要</span>
              </div>
              <p className="whitespace-pre-wrap leading-relaxed">{feedback.content}</p>
              {feedback.images && feedback.images.length > 0 && (() => {
                const imgBaseName = ticketNumber ? `feedback-${ticketNumber.replace(/^#/, "")}` : `feedback-${feedback.id.slice(-6)}`;
                return (
                  <div className="flex gap-2 pt-1 overflow-x-auto">
                    {feedback.images.map((img, i) => {
                      const fileName = `${imgBaseName}-${i + 1}`;
                      return (
                        <div key={i} className="relative shrink-0">
                          <img
                            src={img}
                            alt={`回報附圖 ${i + 1}`}
                            onClick={() => setZoomedImage({ url: img, name: fileName })}
                            className="w-16 h-16 object-cover rounded-lg border border-slate-200 cursor-pointer"
                          />
                          {isAdminView && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDownloadImage(img, fileName);
                              }}
                              className="absolute bottom-1 right-1 w-6 h-6 rounded-md bg-slate-900/75 hover:bg-emerald-600 text-white flex items-center justify-center shadow-sm transition-colors cursor-pointer"
                              title={`下載圖片 ${i + 1}`}
                              aria-label={`下載圖片 ${i + 1}`}
                            >
                              <Download className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
              {feedback.videos && feedback.videos.length > 0 && (() => {
                const baseName = ticketNumber ? `feedback-${ticketNumber.replace(/^#/, "")}` : `feedback-${feedback.id.slice(-6)}`;
                return (
                  <div className="space-y-1.5 pt-1">
                    {feedback.videos.map((vidUrl, i) => {
                      const fileName = `${baseName}-video-${i + 1}`;
                      return (
                        <div key={i} className="relative rounded-xl overflow-hidden border border-slate-200 bg-black">
                          <video src={vidUrl} controls playsInline preload="metadata" className="w-full max-h-48 object-contain" />
                          {isAdminView && (
                            <button
                              type="button"
                              onClick={() => downloadMediaFile(vidUrl, fileName, "mp4")}
                              className="absolute top-1.5 right-1.5 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900/80 hover:bg-emerald-600 text-white text-[10px] font-bold transition-colors cursor-pointer"
                              title={`下載影片 ${i + 1}`}
                            >
                              <Download className="w-3 h-3" />
                              下載
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
              <p className="text-[11px] text-slate-400 pt-1">
                輸入訊息即可開始即時對話。
              </p>
            </div>
          )}

          {messages.map((msg) => {
            if (msg.senderId === "system") {
              return (
                <div key={msg.id} className="flex justify-center">
                  <div className="max-w-[90%] px-3.5 py-2 rounded-2xl bg-slate-200/70 text-[11px] text-slate-600 text-center leading-relaxed">
                    {msg.content}
                  </div>
                </div>
              );
            }

            const isMine =
              msg.senderId === currentUser.id ||
              (isAdminView && msg.receiverId === feedback.userId && msg.senderId !== feedback.userId);
            const senderLabel = isMine
              ? isAdminView
                ? "我（官方管理員）"
                : "我"
              : isAdminView
              ? feedback.userName
              : "官方管理員";

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
              >
                <span className="text-[10px] font-semibold text-slate-400 px-1 mb-1">
                  {senderLabel} · {formatThreadsTime(msg.createdAt)}
                </span>
                <div
                  className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-words shadow-2xs ${
                    isMine
                      ? "bg-emerald-600 text-white rounded-tr-sm"
                      : "bg-white text-slate-800 border border-slate-200/80 rounded-tl-sm"
                  }`}
                >
                  {msg.attachment?.url && msg.attachment.type.startsWith("image/") ? (
                    <div className="relative group">
                      <img
                        src={msg.attachment.url}
                        alt={msg.attachment.name || "圖片"}
                        onClick={() =>
                          setZoomedImage({
                            url: msg.attachment!.url,
                            name: msg.attachment!.name || `feedback-chat-${msg.id.slice(-6)}`,
                          })
                        }
                        className="max-w-full max-h-56 rounded-xl object-cover cursor-pointer hover:opacity-95"
                      />
                      {isAdminView && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDownloadImage(
                              msg.attachment!.url,
                              msg.attachment!.name || `feedback-chat-${msg.id.slice(-6)}`
                            );
                          }}
                          className="absolute bottom-2 right-2 w-7 h-7 rounded-lg bg-slate-900/75 hover:bg-emerald-600 text-white flex items-center justify-center shadow-sm transition-colors cursor-pointer"
                          title="下載圖片"
                          aria-label="下載圖片"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ) : msg.attachment?.url && msg.attachment.type.startsWith("video/") ? (
                    <div className="relative group">
                      <video
                        src={msg.attachment.url}
                        controls
                        playsInline
                        preload="metadata"
                        className="max-w-full max-h-60 rounded-xl bg-black"
                      />
                      {isAdminView && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            downloadMediaFile(
                              msg.attachment!.url,
                              msg.attachment!.name || `feedback-chat-video-${msg.id.slice(-6)}`,
                              "mp4"
                            );
                          }}
                          className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900/75 hover:bg-emerald-600 text-white text-[11px] font-bold transition-colors cursor-pointer"
                          title="下載影片"
                        >
                          <Download className="w-3 h-3" />
                          <span>下載影片</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    msg.content
                  )}
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>

        {/* Admin Quick Reply Templates Strip */}
        {isAdminView && localTemplates.length > 0 && (
          <div className="shrink-0 bg-emerald-50/70 border-t border-emerald-100 px-3 py-2 space-y-1.5">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowTemplates((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                <span>快速回覆範本（{localTemplates.length}）</span>
              </button>
              <span className="text-[10px] text-emerald-700/70">
                點擊即可填入訊息欄
              </span>
            </div>
            {showTemplates && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {localTemplates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setDraft(tpl.content);
                      inputRef.current?.focus();
                    }}
                    className="px-2.5 py-1 rounded-xl bg-white hover:bg-emerald-600 hover:text-white text-emerald-800 border border-emerald-200 text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer shadow-2xs"
                    title={tpl.content}
                  >
                    {tpl.title}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Composer Footer */}
        <form
          onSubmit={handleSendText}
          className="shrink-0 px-3 py-3 bg-white border-t border-slate-200/80 flex items-center gap-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleUploadImage}
            className="hidden"
          />
          <input
            ref={videoInputRef}
            type="file"
            accept="video/*"
            onChange={handleUploadImage}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploadingImage}
            className="p-2.5 rounded-xl bg-slate-100 hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 disabled:opacity-40 transition-colors cursor-pointer shrink-0"
            title="上傳圖片（上限 5MB）"
          >
            {isUploadingImage ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ImageIcon className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => videoInputRef.current?.click()}
            disabled={isUploadingImage}
            className="p-2.5 rounded-xl bg-slate-100 hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 disabled:opacity-40 transition-colors cursor-pointer shrink-0"
            title="上傳影片（上限 50MB）"
            aria-label="上傳影片"
          >
            <Video className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setIsCameraOpen(true)}
            disabled={isUploadingImage}
            className="p-2.5 rounded-xl bg-slate-100 hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 disabled:opacity-40 transition-colors cursor-pointer shrink-0"
            title="拍照傳送"
            aria-label="拍照傳送"
          >
            <Camera className="w-4 h-4" />
          </button>

          <input
            ref={inputRef}
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={
              isAdminView
                ? "輸入回覆內容或上方點選範本..."
                : "補充問題細節或回覆管理員..."
            }
            disabled={isSending}
            className="flex-1 min-w-0 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:bg-white"
          />

          <button
            type="submit"
            disabled={!draft.trim() || isSending}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
          >
            {isSending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">傳送</span>
              </>
            )}
          </button>
        </form>
      </div>

      {/* Image Lightbox */}
      {zoomedImage && (
        <div
          className="fixed inset-0 z-[160] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setZoomedImage(null)}
        >
          <div
            className="absolute top-4 right-4 flex items-center gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            {isAdminView && (
              <button
                type="button"
                onClick={() => handleDownloadImage(zoomedImage.url, zoomedImage.name)}
                className="inline-flex items-center gap-1.5 text-white bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2.5 rounded-full text-xs font-bold shadow-lg transition-colors cursor-pointer"
                title="下載圖片"
              >
                <Download className="w-4 h-4" />
                <span>下載圖片</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setZoomedImage(null)}
              className="text-white/85 hover:text-white bg-slate-800/70 p-2.5 rounded-full cursor-pointer"
              aria-label="關閉"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
          <img
            src={zoomedImage.url}
            alt="放大檢視"
            className="max-w-full max-h-[90vh] object-contain rounded-xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
      <CameraCaptureModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onCapture={(file) => {
          void uploadImageFile(file);
        }}
      />
    </div>,
    document.body
  );
};
