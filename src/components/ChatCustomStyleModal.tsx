import React, { useState } from "react";
import { ChatTheme } from "../types";
import { compressImage } from "../lib/imageCompressor";
import { showToast } from "../lib/appDialog";
import { X, Check, Image as ImageIcon, Paintbrush, Send } from "lucide-react";

interface ChatCustomStyleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyTheme: (theme: ChatTheme) => void;
  initialTheme?: ChatTheme;
}

export const ChatCustomStyleModal: React.FC<ChatCustomStyleModalProps> = ({
  isOpen,
  onClose,
  onApplyTheme,
  initialTheme,
}) => {
  const [senderBg, setSenderBg] = useState(initialTheme?.senderBubbleBg || "#10b981");
  const [senderText, setSenderText] = useState(initialTheme?.senderTextColor || "#ffffff");
  const [receiverBg, setReceiverBg] = useState(initialTheme?.receiverBubbleBg || "#ffffff");
  const [receiverText, setReceiverText] = useState(initialTheme?.receiverTextColor || "#0f172a");
  const [bgColor, setBgColor] = useState(initialTheme?.backgroundColor || "#f8fafc");
  const [bgImage, setBgImage] = useState<string | undefined>(initialTheme?.backgroundImage);
  const [sendBtnBg, setSendBtnBg] = useState(initialTheme?.sendButtonBg || "#10b981");
  const [headerBg, setHeaderBg] = useState(initialTheme?.headerBg || "#ffffff");
  const [headerText, setHeaderText] = useState(initialTheme?.headerTextColor || "#0f172a");
  const [inputAreaBg, setInputAreaBg] = useState(initialTheme?.inputAreaBg || "#ffffff");
  const [inputFieldBg, setInputFieldBg] = useState(initialTheme?.inputFieldBg || "#f1f5f9");
  const [inputPlaceholderColor, setInputPlaceholderColor] = useState(initialTheme?.inputPlaceholderColor || "#94a3b8");

  const [isCompressing, setIsCompressing] = useState(false);

  if (!isOpen) return null;

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setIsCompressing(true);
      const compressedDataUrl = await compressImage(file, 1200, 0.75);
      setBgImage(compressedDataUrl);
    } catch (err) {
      console.error("Compression error", err);
      showToast("圖片壓縮失敗，請重試", "error");
    } finally {
      setIsCompressing(false);
    }
  };

  const handleSave = () => {
    const customTheme: ChatTheme = {
      id: "custom-" + Date.now(),
      name: "自訂個人風格",
      senderBubbleBg: senderBg,
      senderTextColor: senderText,
      receiverBubbleBg: receiverBg,
      receiverTextColor: receiverText,
      backgroundColor: bgColor,
      backgroundImage: bgImage,
      sendButtonBg: sendBtnBg,
      sendButtonIconColor: "#ffffff",
      headerBg: headerBg,
      headerTextColor: headerText,
      inputAreaBg: inputAreaBg,
      inputFieldBg: inputFieldBg,
      inputPlaceholderColor: inputPlaceholderColor,
      isCustom: true,
    };

    onApplyTheme(customTheme);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[99990] flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4">
      <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div className="flex items-center gap-2">
            <Paintbrush className="w-5 h-5 text-emerald-500" />
            <h3 className="font-bold text-slate-800 text-lg">自訂對話風格</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-slate-200/60 rounded-full text-slate-400 hover:text-slate-600 transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* 即時小預覽 */}
          <div
            className="rounded-2xl p-3 border border-slate-200 shadow-inner flex flex-col justify-between h-36 relative overflow-hidden"
            style={{
              backgroundColor: bgColor,
              backgroundImage: bgImage ? `url(${bgImage})` : undefined,
              backgroundSize: "cover",
              backgroundPosition: "center",
            }}
          >
            <div
              className="px-3 py-1 rounded-lg text-xs font-bold shadow-2xs flex items-center justify-between"
              style={{ backgroundColor: headerBg, color: headerText }}
            >
              <span>導覽列顏色預覽</span>
            </div>

            <div className="space-y-1 my-1">
              <div
                className="max-w-[70%] px-3 py-1 rounded-xl text-xs font-medium shadow-2xs"
                style={{ backgroundColor: receiverBg, color: receiverText }}
              >
                這是接收者訊息
              </div>
              <div
                className="max-w-[70%] px-3 py-1 rounded-xl text-xs font-medium shadow-2xs ml-auto"
                style={{ backgroundColor: senderBg, color: senderText }}
              >
                這是您發送的訊息
              </div>
            </div>

            <div
              className="p-1.5 rounded-xl flex items-center gap-2 shadow-2xs"
              style={{ backgroundColor: inputAreaBg }}
            >
              <div
                className="h-4 flex-1 rounded-lg"
                style={{ backgroundColor: inputFieldBg }}
              />
              <div
                className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                style={{ backgroundColor: sendBtnBg }}
              >
                <Send className="w-2.5 h-2.5 text-white" />
              </div>
            </div>
          </div>

          {/* 各項顏色控制 */}
          <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">發送者泡泡顏色</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={senderBg}
                  onChange={(e) => setSenderBg(e.target.value)}
                  className="w-8 h-8 rounded-lg cursor-pointer border border-slate-200"
                />
                <span className="text-xs text-slate-600 uppercase font-mono">{senderBg}</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">發送者文字顏色</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={senderText}
                  onChange={(e) => setSenderText(e.target.value)}
                  className="w-8 h-8 rounded-lg cursor-pointer border border-slate-200"
                />
                <span className="text-xs text-slate-600 uppercase font-mono">{senderText}</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">接收者泡泡顏色</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={receiverBg}
                  onChange={(e) => setReceiverBg(e.target.value)}
                  className="w-8 h-8 rounded-lg cursor-pointer border border-slate-200"
                />
                <span className="text-xs text-slate-600 uppercase font-mono">{receiverBg}</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">接收者文字顏色</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={receiverText}
                  onChange={(e) => setReceiverText(e.target.value)}
                  className="w-8 h-8 rounded-lg cursor-pointer border border-slate-200"
                />
                <span className="text-xs text-slate-600 uppercase font-mono">{receiverText}</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">發送按鈕顏色</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={sendBtnBg}
                  onChange={(e) => setSendBtnBg(e.target.value)}
                  className="w-8 h-8 rounded-lg cursor-pointer border border-slate-200"
                />
                <span className="text-xs text-slate-600 uppercase font-mono">{sendBtnBg}</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">背景顏色</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={bgColor}
                  onChange={(e) => setBgColor(e.target.value)}
                  className="w-8 h-8 rounded-lg cursor-pointer border border-slate-200"
                />
                <span className="text-xs text-slate-600 uppercase font-mono">{bgColor}</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">導覽列 Header 背景</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={headerBg}
                  onChange={(e) => setHeaderBg(e.target.value)}
                  className="w-8 h-8 rounded-lg cursor-pointer border border-slate-200"
                />
                <span className="text-xs text-slate-600 uppercase font-mono">{headerBg}</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">下方輸入框底色</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={inputAreaBg}
                  onChange={(e) => setInputAreaBg(e.target.value)}
                  className="w-8 h-8 rounded-lg cursor-pointer border border-slate-200"
                />
                <span className="text-xs text-slate-600 uppercase font-mono">{inputAreaBg}</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">輸入框提示文字 (Placeholder) 顏色</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={inputPlaceholderColor}
                  onChange={(e) => setInputPlaceholderColor(e.target.value)}
                  className="w-8 h-8 rounded-lg cursor-pointer border border-slate-200"
                />
                <span className="text-xs text-slate-600 uppercase font-mono">{inputPlaceholderColor}</span>
              </div>
            </div>
          </div>

          {/* 本地背景圖片上傳（自動壓縮） */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              背景圖片 (從本地選擇上傳，自動高效壓縮)
            </label>
            <div className="flex items-center gap-3">
              <label className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-emerald-600" />
                選擇照片...
                <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
              </label>

              {isCompressing && (
                <span className="text-xs text-emerald-600 font-medium animate-pulse">
                  圖片處理與壓縮中...
                </span>
              )}

              {bgImage && (
                <div className="flex items-center gap-2">
                  <img src={bgImage} alt="bg" className="w-9 h-9 rounded-xl object-cover border border-slate-200 shadow-2xs" />
                  <button
                    onClick={() => setBgImage(undefined)}
                    className="text-xs text-red-500 hover:underline font-medium"
                  >
                    移除圖片
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-100 text-slate-600 hover:bg-slate-200 rounded-xl text-xs font-bold transition-all cursor-pointer"
          >
            取消
          </button>
          <button
            onClick={handleSave}
            className="px-5 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            套用自訂風格
          </button>
        </div>
      </div>
    </div>
  );
};
