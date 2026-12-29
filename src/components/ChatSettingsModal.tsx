import React, { useState, useEffect } from "react";
import { User, ChatRoomSettings } from "../types";
import {
  X,
  Check,
  Edit3,
  Palette,
  UserPlus,
  Users,
  Sparkles,
  Paintbrush,
  Smile,
  RotateCcw,
} from "lucide-react";
import { getThemeMode, resolveTheme, subscribeTheme } from "../lib/theme";

interface ChatSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetUser: User;
  allFriends: User[];
  currentSettings: ChatRoomSettings;
  onSaveNickname: (nickname: string) => void;
  onSaveDefaultEmoji: (emoji: string) => void;
  onOpenCustomStyle: () => void;
  onOpenMarketplace: () => void;
  onUpdateMembers: (memberIds: string[]) => void;
}

const PRESET_EMOJIS = [
  "👍",
  "❤️",
  "😂",
  "🔥",
  "✨",
  "🙌",
  "😮",
  "😢",
  "🎉",
  "🥳",
  "☕",
  "💚",
  "👌",
  "🫶",
  "🙏",
  "😎",
];

export const ChatSettingsModal: React.FC<ChatSettingsModalProps> = ({
  isOpen,
  onClose,
  targetUser,
  allFriends,
  currentSettings,
  onSaveNickname,
  onSaveDefaultEmoji,
  onOpenCustomStyle,
  onOpenMarketplace,
  onUpdateMembers,
}) => {
  const [activeTab, setActiveTab] = useState<"nickname" | "emoji" | "style" | "members">("nickname");
  const [nicknameInput, setNicknameInput] = useState(currentSettings.nickname || targetUser.name);
  const [emojiInput, setEmojiInput] = useState(currentSettings.defaultEmoji || "👍");
  const [selectedMembers, setSelectedMembers] = useState<string[]>(
    currentSettings.members || [targetUser.id]
  );
  const [isSiteDark, setIsSiteDark] = useState<boolean>(
    () => resolveTheme(getThemeMode()) === "dark"
  );

  useEffect(() => {
    return subscribeTheme((_mode, resolved) => {
      setIsSiteDark(resolved === "dark");
    });
  }, []);

  useEffect(() => {
    if (isOpen) {
      setNicknameInput(currentSettings.nickname || targetUser.name);
      setEmojiInput(currentSettings.defaultEmoji || "👍");
      setSelectedMembers(currentSettings.members || [targetUser.id]);
    }
  }, [isOpen, targetUser.id, targetUser.name, currentSettings]);

  if (!isOpen) return null;

  const rawTheme = currentSettings.theme;
  const activeTheme =
    isSiteDark && (!rawTheme || (rawTheme.id === "default-mint" && !rawTheme.backgroundImage))
      ? {
          ...(rawTheme || {}),
          inputAreaBg: "#131c26",
          inputFieldBg: "#1d2a38",
          inputPlaceholderColor: "#64748b",
          sendButtonBg: "#10b981",
          sendButtonIconColor: "#ffffff",
        }
      : rawTheme;
  const previewEmoji = emojiInput.trim() || "👍";

  const handleSaveNickname = () => {
    onSaveNickname(nicknameInput.trim());
  };

  const handleSaveEmoji = () => {
    onSaveDefaultEmoji(previewEmoji);
  };

  const handleToggleMember = (friendId: string) => {
    if (selectedMembers.includes(friendId)) {
      setSelectedMembers(selectedMembers.filter((id) => id !== friendId));
    } else {
      setSelectedMembers([...selectedMembers, friendId]);
    }
  };

  const handleSaveMembers = () => {
    onUpdateMembers(selectedMembers);
  };

  return (
    <div className="fixed inset-0 z-[99980] w-screen h-[100dvh] bg-slate-50 dark:bg-[#0b1117] flex flex-col overflow-hidden animate-fadeIn">
      {/* Top Full-Screen Header */}
      <div className="bg-white border-b border-slate-200/80 shrink-0 shadow-2xs">
        <div className="max-w-3xl mx-auto w-full px-4 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={
                targetUser.avatar ||
                "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80"
              }
              alt={targetUser.name}
              className="w-10 h-10 rounded-xl object-cover ring-2 ring-emerald-200 shrink-0"
            />
            <div className="min-w-0">
              <h3 className="font-bold text-slate-900 text-base sm:text-lg truncate">
                對話設定
              </h3>
              <p className="text-xs text-slate-500 truncate">
                對象：{currentSettings.nickname || targetUser.name} (@{targetUser.username})
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 hover:bg-slate-100 rounded-full text-slate-500 hover:text-slate-800 transition-all cursor-pointer shrink-0"
            title="關閉對話設定"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-3xl mx-auto w-full px-4 sm:px-6 flex gap-1.5 overflow-x-auto">
          <button
            onClick={() => setActiveTab("nickname")}
            className={`flex-1 min-w-[76px] py-3 px-3 text-xs sm:text-sm font-bold rounded-t-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap border-b-2 ${
              activeTab === "nickname"
                ? "text-emerald-700 border-emerald-500 bg-emerald-50/50"
                : "text-slate-500 border-transparent hover:text-slate-800 hover:bg-slate-100/70"
            }`}
          >
            <Edit3 className="w-4 h-4 shrink-0" />
            <span>暱稱設定</span>
          </button>

          <button
            onClick={() => setActiveTab("emoji")}
            className={`flex-1 min-w-[76px] py-3 px-3 text-xs sm:text-sm font-bold rounded-t-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap border-b-2 ${
              activeTab === "emoji"
                ? "text-emerald-700 border-emerald-500 bg-emerald-50/50"
                : "text-slate-500 border-transparent hover:text-slate-800 hover:bg-slate-100/70"
            }`}
          >
            <Smile className="w-4 h-4 shrink-0" />
            <span>預設表情</span>
          </button>

          <button
            onClick={() => setActiveTab("style")}
            className={`flex-1 min-w-[76px] py-3 px-3 text-xs sm:text-sm font-bold rounded-t-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap border-b-2 ${
              activeTab === "style"
                ? "text-emerald-700 border-emerald-500 bg-emerald-50/50"
                : "text-slate-500 border-transparent hover:text-slate-800 hover:bg-slate-100/70"
            }`}
          >
            <Palette className="w-4 h-4 shrink-0" />
            <span>對話風格</span>
          </button>

          <button
            onClick={() => setActiveTab("members")}
            className={`flex-1 min-w-[76px] py-3 px-3 text-xs sm:text-sm font-bold rounded-t-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap border-b-2 ${
              activeTab === "members"
                ? "text-emerald-700 border-emerald-500 bg-emerald-50/50"
                : "text-slate-500 border-transparent hover:text-slate-800 hover:bg-slate-100/70"
            }`}
          >
            <Users className="w-4 h-4 shrink-0" />
            <span>加入人員</span>
          </button>
        </div>
      </div>

      {/* Main Full-Screen Content Area */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-8">
        <div className="max-w-3xl mx-auto w-full">
          {/* Tab 1: 暱稱設定 */}
          {activeTab === "nickname" && (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-7 shadow-xs space-y-5">
              <div>
                <label className="block text-sm font-bold text-slate-800 mb-2">
                  對話專屬暱稱 / 備註
                </label>
                <input
                  type="text"
                  value={nicknameInput}
                  onChange={(e) => setNicknameInput(e.target.value)}
                  placeholder="輸入要顯示在此對話中的暱稱..."
                  className="w-full px-4 py-3 border border-slate-200 rounded-2xl text-sm focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                />
                <p className="text-xs text-slate-500 mt-2">
                  設定後，您在此聊天室上方與輸入提示中將看到此自訂稱呼。
                </p>
              </div>

              <button
                onClick={handleSaveNickname}
                className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 text-white rounded-2xl text-sm font-bold transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>儲存暱稱設定</span>
              </button>
            </div>
          )}

          {/* Tab 2: 預設表情 */}
          {activeTab === "emoji" && (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-7 shadow-xs space-y-6">
              <div className="space-y-1">
                <h4 className="text-sm sm:text-base font-bold text-slate-900">
                  自訂預設快速聊天表情
                </h4>
                <p className="text-xs text-slate-500 leading-relaxed">
                  當聊天輸入框沒有輸入任何文字時，右下角的發送按鈕會顯示這個預設表情，點擊即可一鍵送出！
                </p>
              </div>

              {/* Live Input Bar Preview */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-600 block">
                  即時按鈕預覽（未輸入文字狀態）
                </span>
                <div
                  className="p-3 rounded-2xl border border-slate-200/80 flex items-center gap-2.5 shadow-2xs"
                  style={{ backgroundColor: activeTheme?.inputAreaBg || "#ffffff" }}
                >
                  <div
                    className="flex-1 px-4 py-2.5 rounded-xl text-xs truncate"
                    style={{
                      backgroundColor: activeTheme?.inputFieldBg || "#f1f5f9",
                      color: activeTheme?.inputPlaceholderColor || "#94a3b8",
                    }}
                  >
                    對 {currentSettings.nickname || targetUser.name} 輸入訊息...
                  </div>
                  <div
                    className="h-10 min-w-[44px] px-3 rounded-xl flex items-center justify-center shadow-xs text-xl select-none shrink-0"
                    style={{
                      backgroundColor: activeTheme?.sendButtonBg || "#10b981",
                      color: activeTheme?.sendButtonIconColor || "#ffffff",
                    }}
                  >
                    {previewEmoji}
                  </div>
                </div>
              </div>

              {/* Custom Emoji Input */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700">
                  自行輸入或貼上表情符號
                </label>
                <div className="flex items-center gap-2.5">
                  <input
                    type="text"
                    value={emojiInput}
                    onChange={(e) => setEmojiInput(e.target.value)}
                    maxLength={8}
                    placeholder="例如：👍、❤️、✨"
                    className="flex-1 px-4 py-3 border border-slate-200 rounded-2xl text-lg text-center font-bold focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => setEmojiInput("👍")}
                    className="px-3.5 py-3 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-2xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
                    title="重設為預設 👍"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>重設</span>
                  </button>
                </div>
              </div>

              {/* Preset Grid */}
              <div className="space-y-2.5">
                <span className="block text-xs font-bold text-slate-700">快速挑選常用表情</span>
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-2.5">
                  {PRESET_EMOJIS.map((emoji) => {
                    const isSelected = previewEmoji === emoji;
                    return (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => setEmojiInput(emoji)}
                        className={`h-12 rounded-2xl text-2xl flex items-center justify-center transition-all cursor-pointer border ${
                          isSelected
                            ? "bg-emerald-50 border-emerald-500 ring-2 ring-emerald-500/20 scale-105 shadow-xs"
                            : "bg-slate-50/80 border-slate-200 hover:bg-emerald-50/40 hover:border-emerald-300"
                        }`}
                      >
                        {emoji}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                onClick={handleSaveEmoji}
                className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 text-white rounded-2xl text-sm font-bold transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>儲存預設表情（{previewEmoji}）</span>
              </button>
            </div>
          )}

          {/* Tab 3: 對話風格 */}
          {activeTab === "style" && (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-7 shadow-xs space-y-5">
              <div className="p-4 bg-slate-50 border border-slate-200/70 rounded-2xl flex items-center justify-between">
                <div>
                  <span className="text-xs text-slate-400 block">目前使用的風格</span>
                  <span className="text-base font-bold text-slate-800">
                    {currentSettings.theme?.name || "預設風格"}
                  </span>
                </div>
                <div
                  className="w-10 h-10 rounded-full border border-slate-200 shadow-2xs"
                  style={{ backgroundColor: currentSettings.theme?.senderBubbleBg || "#10b981" }}
                />
              </div>

              <div className="space-y-3 pt-1">
                <label className="block text-xs font-bold text-slate-600">
                  請選擇風格套用方式：
                </label>

                <button
                  onClick={onOpenCustomStyle}
                  className="w-full p-4 bg-white hover:bg-emerald-50/50 border border-slate-200 hover:border-emerald-300 rounded-2xl flex items-center justify-between transition-all cursor-pointer group shadow-2xs"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center group-hover:scale-105 transition-transform shrink-0">
                      <Paintbrush className="w-5 h-5" />
                    </div>
                    <div className="text-left">
                      <h4 className="text-sm font-bold text-slate-800">自訂風格</h4>
                      <p className="text-xs text-slate-500">
                        自由設定對話泡泡、背景圖片/顏色與按鈕色
                      </p>
                    </div>
                  </div>
                </button>

                <button
                  onClick={onOpenMarketplace}
                  className="w-full p-4 bg-gradient-to-r from-emerald-50 to-teal-50 hover:from-emerald-100/60 hover:to-teal-100/60 border border-emerald-200/80 rounded-2xl flex items-center justify-between transition-all cursor-pointer group shadow-2xs"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-emerald-500 text-white flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform shrink-0">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div className="text-left">
                      <h4 className="text-sm font-bold text-slate-800">選擇模板 (模板市場)</h4>
                      <p className="text-xs text-emerald-700/80">
                        挑選精美預設與管理員發佈的特色主題
                      </p>
                    </div>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* Tab 4: 加入人員 */}
          {activeTab === "members" && (
            <div className="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-7 shadow-xs space-y-5">
              <p className="text-xs sm:text-sm text-slate-600 font-medium">
                勾選好友以將其加入此對話群組：
              </p>

              <div className="space-y-2.5 max-h-[48vh] overflow-y-auto pr-1">
                <div className="p-3.5 bg-emerald-50/60 border border-emerald-100 rounded-2xl flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <img
                      src={targetUser.avatar}
                      alt={targetUser.name}
                      className="w-9 h-9 rounded-full object-cover border border-slate-200"
                    />
                    <div>
                      <span className="text-sm font-bold text-slate-800 block">
                        {targetUser.name}
                      </span>
                      <span className="text-xs text-slate-500">@{targetUser.username}</span>
                    </div>
                  </div>
                  <span className="text-xs text-emerald-700 font-bold bg-emerald-100/80 px-2.5 py-1 rounded-lg">
                    主要成員
                  </span>
                </div>

                {allFriends.map((friend) => {
                  if (friend.id === targetUser.id) return null;
                  const isChecked = selectedMembers.includes(friend.id);

                  return (
                    <div
                      key={friend.id}
                      onClick={() => handleToggleMember(friend.id)}
                      className={`p-3.5 rounded-2xl border flex items-center justify-between transition-all cursor-pointer ${
                        isChecked
                          ? "bg-emerald-50/40 border-emerald-300"
                          : "bg-white border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <img
                          src={friend.avatar}
                          alt={friend.name}
                          className="w-9 h-9 rounded-full object-cover border border-slate-200"
                        />
                        <div>
                          <span className="text-sm font-bold text-slate-800 block">
                            {friend.name}
                          </span>
                          <span className="text-xs text-slate-400">@{friend.username}</span>
                        </div>
                      </div>

                      <div
                        className={`w-6 h-6 rounded-lg border flex items-center justify-center transition-all ${
                          isChecked
                            ? "bg-emerald-500 border-emerald-500 text-white"
                            : "border-slate-300 bg-white"
                        }`}
                      >
                        {isChecked && <Check className="w-4 h-4" />}
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                onClick={handleSaveMembers}
                className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 text-white rounded-2xl text-sm font-bold transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>更新加入人員</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
