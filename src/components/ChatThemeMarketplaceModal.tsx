import React, { useState, useEffect } from "react";
import { ChatTheme } from "../types";
import { getAllChatTemplates } from "../lib/chatThemeTemplates";
import { subscribeChatTemplates } from "../services/firestoreService";
import { X, Check, ArrowLeft, Sparkles, Send } from "lucide-react";

interface ChatThemeMarketplaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyTheme: (theme: ChatTheme) => void;
  currentThemeId?: string;
  isAdmin?: boolean;
}

export const ChatThemeMarketplaceModal: React.FC<ChatThemeMarketplaceModalProps> = ({
  isOpen,
  onClose,
  onApplyTheme,
  currentThemeId,
  isAdmin = false,
}) => {
  const [templates, setTemplates] = useState<ChatTheme[]>([]);
  const [previewTheme, setPreviewTheme] = useState<ChatTheme | null>(null);

  useEffect(() => {
    if (isOpen) {
      // 訂閱 Firestore 對話主題模板資料庫，確保全系統最新同步
      const unsubscribe = subscribeChatTemplates((dbTemplates) => {
        setTemplates(getAllChatTemplates(dbTemplates));
      });
      return () => unsubscribe();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[99990] w-screen h-[100dvh] bg-white dark:bg-[#0b1117] flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/80 shrink-0">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-emerald-500" />
          <h3 className="font-bold text-slate-800 text-lg">對話風格模板市場</h3>
        </div>
        <button
          onClick={onClose}
          className="p-1.5 hover:bg-slate-200/60 rounded-full text-slate-400 hover:text-slate-600 transition-all cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 max-w-5xl mx-auto w-full">
        {/* 模板市場 - 網格展示 */}
        <div>
          <div className="mb-4">
            <p className="text-xs text-slate-500">
              點擊模板即可進入完整預覽介面，並可直接套用至您的對話。
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
                {templates.map((tpl) => {
                  const isSelected = currentThemeId === tpl.id;

                  return (
                    <div
                      key={tpl.id}
                      onClick={() => setPreviewTheme(tpl)}
                      className={`group relative rounded-2xl border-2 transition-all cursor-pointer overflow-hidden flex flex-col bg-slate-50 hover:shadow-md ${
                        isSelected
                          ? "border-emerald-500 ring-2 ring-emerald-500/20"
                          : "border-slate-200/80 hover:border-emerald-300"
                      }`}
                    >
                      {/* 上方：模板縮略微型預覽 */}
                      <div
                        className="h-28 w-full relative p-2 flex flex-col justify-between overflow-hidden"
                        style={{
                          backgroundColor: tpl.backgroundColor || "#f8fafc",
                          backgroundImage: tpl.backgroundImage ? `url(${tpl.backgroundImage})` : undefined,
                          backgroundSize: "cover",
                          backgroundPosition: "center",
                        }}
                      >
                        {/* 縮略 Header */}
                        <div
                          className="px-2 py-1 rounded-md text-[9px] font-bold shadow-2xs flex items-center justify-between"
                          style={{
                            backgroundColor: tpl.headerBg,
                            color: tpl.headerTextColor,
                          }}
                        >
                          <span className="truncate">對話</span>
                          <div className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        </div>

                        {/* 縮略 Message Bubbles */}
                        <div className="space-y-1 my-1">
                          {/* 接收者泡泡 */}
                          <div
                            className="max-w-[75%] px-2 py-0.5 rounded-lg text-[8px] leading-tight shadow-2xs"
                            style={{
                              backgroundColor: tpl.receiverBubbleBg,
                              color: tpl.receiverTextColor,
                            }}
                          >
                            嗨！這是樣式預覽
                          </div>
                          {/* 發送者泡泡 */}
                          <div
                            className="max-w-[75%] px-2 py-0.5 rounded-lg text-[8px] leading-tight shadow-2xs ml-auto"
                            style={{
                              backgroundColor: tpl.senderBubbleBg,
                              color: tpl.senderTextColor,
                            }}
                          >
                            超好看對吧！
                          </div>
                        </div>

                        {/* 縮略 Input Area */}
                        <div
                          className="p-1 rounded-md flex items-center justify-between gap-1 shadow-2xs"
                          style={{ backgroundColor: tpl.inputAreaBg }}
                        >
                          <div
                            className="h-2.5 flex-1 rounded-sm"
                            style={{ backgroundColor: tpl.inputFieldBg }}
                          />
                          <div
                            className="w-3 h-3 rounded-full flex items-center justify-center shrink-0"
                            style={{ backgroundColor: tpl.sendButtonBg }}
                          >
                            <Send className="w-1.5 h-1.5 text-white" />
                          </div>
                        </div>
                      </div>

                      {/* 下方：模板名稱 */}
                      <div className="p-2 bg-white border-t border-slate-100 flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700 truncate">{tpl.name}</span>
                        {isSelected && (
                          <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-700 text-[10px] rounded-md font-bold shrink-0">
                            已套用
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
        </div>

      {/* 完整預覽介面 (Full Preview Modal) */}
      {previewTheme && (
        <div className="fixed inset-0 z-60 bg-slate-950/80 backdrop-blur-md flex flex-col items-center justify-center p-2 sm:p-4">
          <div className="w-full max-w-sm h-[80vh] sm:h-[85vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden relative border border-slate-700/50">
            {/* Header */}
            <div
              className="px-4 py-3 flex items-center justify-between shadow-xs transition-colors"
              style={{
                backgroundColor: previewTheme.headerBg,
                color: previewTheme.headerTextColor,
              }}
            >
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-emerald-400/30 flex items-center justify-center font-bold text-xs">
                  預
                </div>
                <div>
                  <h4 className="text-sm font-bold leading-none">{previewTheme.name} (樣式預覽)</h4>
                  <span className="text-[10px] opacity-70">線上對話中</span>
                </div>
              </div>
            </div>

            {/* Chat Messages Body */}
            <div
              className="flex-1 p-4 space-y-3.5 overflow-y-auto"
              style={{
                backgroundColor: previewTheme.backgroundColor || "#f8fafc",
                backgroundImage: previewTheme.backgroundImage ? `url(${previewTheme.backgroundImage})` : undefined,
                backgroundSize: "cover",
                backgroundPosition: "center",
              }}
            >
              <div className="text-center my-2">
                <span className="px-2.5 py-1 bg-black/20 text-white backdrop-blur-md rounded-full text-[10px] font-medium">
                  今天 下午 05:20
                </span>
              </div>

              {/* 接收者 */}
              <div className="flex items-end gap-2">
                <div className="w-7 h-7 rounded-full bg-slate-300 flex items-center justify-center text-xs font-bold shrink-0">
                  友
                </div>
                <div
                  className="max-w-[75%] px-3.5 py-2.5 rounded-2xl rounded-bl-xs text-xs shadow-xs font-medium"
                  style={{
                    backgroundColor: previewTheme.receiverBubbleBg,
                    color: previewTheme.receiverTextColor,
                  }}
                >
                  嗨！這是『{previewTheme.name}』對話風格的完整畫面展示～
                </div>
              </div>

              {/* 發送者 */}
              <div className="flex items-end justify-end gap-2">
                <div
                  className="max-w-[75%] px-3.5 py-2.5 rounded-2xl rounded-br-xs text-xs shadow-xs font-medium"
                  style={{
                    backgroundColor: previewTheme.senderBubbleBg,
                    color: previewTheme.senderTextColor,
                  }}
                >
                  對話泡泡、背景顏色以及輸入框樣式看起來非常質感！
                </div>
              </div>

              <div className="flex items-end justify-end gap-2">
                <div
                  className="max-w-[75%] px-3.5 py-2.5 rounded-2xl rounded-br-xs text-xs shadow-xs font-medium"
                  style={{
                    backgroundColor: previewTheme.senderBubbleBg,
                    color: previewTheme.senderTextColor,
                  }}
                >
                  滿意的話直接點選下方的『套用』就可以囉！
                </div>
              </div>
            </div>

            {/* Dummy Input Area */}
            <div
              className="p-3 border-t border-slate-200/20 flex items-center gap-2"
              style={{ backgroundColor: previewTheme.inputAreaBg }}
            >
              <div
                className="flex-1 px-3.5 py-2.5 rounded-full text-xs text-slate-400"
                style={{ backgroundColor: previewTheme.inputFieldBg }}
              >
                輸入訊息...
              </div>
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 shadow-xs"
                style={{ backgroundColor: previewTheme.sendButtonBg }}
              >
                <Send className="w-4 h-4 text-white" />
              </div>
            </div>

            {/* 下方懸浮按鈕：返回、套用 */}
            <div className="absolute bottom-16 left-0 right-0 px-6 flex items-center justify-center gap-3 z-30">
              <button
                onClick={() => setPreviewTheme(null)}
                className="flex-1 py-2.5 bg-slate-900/80 hover:bg-slate-900 text-white backdrop-blur-md rounded-2xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-lg border border-white/20 cursor-pointer active:scale-95"
              >
                <ArrowLeft className="w-4 h-4" />
                返回
              </button>

              <button
                onClick={() => {
                  onApplyTheme(previewTheme);
                  setPreviewTheme(null);
                  onClose();
                }}
                className="flex-1 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-2xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/30 cursor-pointer active:scale-95"
              >
                <Check className="w-4 h-4" />
                套用
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
