import React, { useState } from "react";
import {
  X,
  Settings,
  Users,
  Crown,
  Shield,
  Trash2,
  Plus,
  Save,
  Check,
  CalendarCheck,
  Lock,
} from "lucide-react";
import { FanPage, User } from "../types";
import { compressImage, checkIsAdmin, checkIsFriend } from "../utils";

interface PageSettingsModalProps {
  isOpen: boolean;
  page: FanPage;
  currentUser: User;
  allUsers: User[];
  onClose: () => void;
  onUpdatePage: (updated: FanPage) => Promise<void>;
  onDeletePage?: (pageId: string) => Promise<void>;
}

export const PageSettingsModal: React.FC<PageSettingsModalProps> = ({
  isOpen,
  page,
  currentUser,
  allUsers,
  onClose,
  onUpdatePage,
  onDeletePage,
}) => {
  const isOwner = page.ownerId === currentUser.id || checkIsAdmin(currentUser);
  const [activeTab, setActiveTab] = useState<"info" | "members" | "fanclub">("info");

  // Form states
  const [name, setName] = useState(page.name);
  const [bio, setBio] = useState(page.bio || "");
  const [avatar, setAvatar] = useState(page.avatar);
  const [banner, setBanner] = useState(page.banner || "");
  const [tags, setTags] = useState<string[]>(page.tags || []);
  const [tagInput, setTagInput] = useState("");

  // Fan Club settings state
  const [fanClubEnabled, setFanClubEnabled] = useState(
    page.fanClubSettings?.enabled || false
  );
  const [minFollowDays, setMinFollowDays] = useState(
    page.fanClubSettings?.minFollowDays || 7
  );
  const [requireCheckIn, setRequireCheckIn] = useState(
    page.fanClubSettings?.requireCheckIn || false
  );
  const [minCheckInDays, setMinCheckInDays] = useState(
    page.fanClubSettings?.minCheckInDays || 3
  );
  const [welcomeMessage, setWelcomeMessage] = useState(
    page.fanClubSettings?.welcomeMessage || ""
  );

  // Members state
  const [members, setMembers] = useState(page.members || []);
  const [selectedUserToAdd, setSelectedUserToAdd] = useState("");
  const [selectedRoleToAdd, setSelectedRoleToAdd] = useState<"admin" | "editor" | "moderator">("editor");

  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  if (!isOpen) return null;

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImage(file, 400, 400, 0.8);
      setAvatar(compressed);
    } catch (err) {
      console.error("Avatar compression error:", err);
    }
  };

  const handleBannerChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImage(file, 1200, 600, 0.8);
      setBanner(compressed);
    } catch (err) {
      console.error("Banner compression error:", err);
    }
  };

  const handleAddTag = () => {
    const trimmed = tagInput.trim().replace(/^#/, "");
    if (trimmed && !tags.includes(trimmed) && tags.length < 5) {
      setTags([...tags, trimmed]);
      setTagInput("");
    }
  };

  const handleRemoveTag = (t: string) => {
    setTags(tags.filter((item) => item !== t));
  };

  const handleAddMember = () => {
    if (!selectedUserToAdd) return;
    if (members.some((m) => m.userId === selectedUserToAdd) || selectedUserToAdd === page.ownerId) {
      return;
    }
    setMembers([
      ...members,
      {
        userId: selectedUserToAdd,
        role: selectedRoleToAdd,
        addedAt: new Date().toISOString(),
      },
    ]);
    setSelectedUserToAdd("");
  };

  const handleRemoveMember = (userId: string) => {
    setMembers(members.filter((m) => m.userId !== userId));
  };

  const handleChangeMemberRole = (
    userId: string,
    newRole: "admin" | "editor" | "moderator"
  ) => {
    setMembers(
      members.map((m) => (m.userId === userId ? { ...m, role: newRole } : m))
    );
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const updated: FanPage = {
        ...page,
        name: name.trim() || page.name,
        bio: bio.trim(),
        avatar,
        banner,
        tags,
        members,
        fanClubSettings: {
          enabled: fanClubEnabled,
          minFollowDays: Number(minFollowDays) || 0,
          requireCheckIn,
          minCheckInDays: Number(minCheckInDays) || 0,
          welcomeMessage: welcomeMessage.trim(),
        },
        updatedAt: new Date().toISOString(),
      };

      await onUpdatePage(updated);
      setSavedSuccess(true);
      setTimeout(() => {
        setSavedSuccess(false);
        onClose();
      }, 800);
    } catch (err) {
      console.error("Failed to update page settings:", err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!onDeletePage) return;
    setIsDeleting(true);
    try {
      await onDeletePage(page.id);
      onClose();
    } catch (err) {
      console.error("Failed to delete page:", err);
    } finally {
      setIsDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-50 text-slate-900 flex flex-col w-screen h-screen overflow-hidden animate-fadeIn">
      {/* Full-Screen Top Header */}
      <header className="bg-white border-b border-slate-200/80 px-4 sm:px-8 py-4 shrink-0">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-black text-slate-800 text-base sm:text-lg leading-tight">
                粉專管理與設定
              </h3>
              <p className="text-xs text-slate-400 font-mono">
                {page.name} · {page.handle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
            title="關閉設定頁面"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Tab Switch Bar */}
      <nav className="bg-white border-b border-slate-200/80 px-4 sm:px-8 shrink-0">
        <div className="max-w-3xl mx-auto flex items-center gap-6 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveTab("info")}
            className={`py-3.5 text-xs sm:text-sm font-bold transition-all border-b-2 cursor-pointer whitespace-nowrap ${
              activeTab === "info"
                ? "border-emerald-600 text-emerald-700"
                : "border-transparent text-slate-400 hover:text-slate-700"
            }`}
          >
            基本資料
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("fanclub")}
            className={`py-3.5 text-xs sm:text-sm font-bold transition-all border-b-2 cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === "fanclub"
                ? "border-amber-500 text-amber-600"
                : "border-transparent text-slate-400 hover:text-slate-700"
            }`}
          >
            <Crown className="w-4 h-4" />
            <span>粉絲俱樂部</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("members")}
            className={`py-3.5 text-xs sm:text-sm font-bold transition-all border-b-2 cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === "members"
                ? "border-emerald-600 text-emerald-700"
                : "border-transparent text-slate-400 hover:text-slate-700"
            }`}
          >
            <Users className="w-4 h-4" />
            <span>團隊成員 ({members.length})</span>
          </button>
        </div>
      </nav>

      {/* Main Scrollable Content */}
      <main className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 sm:py-8">
        <div className="max-w-3xl mx-auto bg-white rounded-3xl border border-slate-200/80 shadow-xs p-5 sm:p-8 space-y-6 text-xs sm:text-sm">
          {activeTab === "info" && (
            <div className="space-y-6">
              {/* Banner Preview & Upload */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  粉專橫幅 Banner
                </label>
                <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 h-32 sm:h-44 flex items-center justify-center">
                  {banner ? (
                    <img
                      src={banner}
                      alt="Banner preview"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-xs text-slate-400 font-medium">尚未上傳封面橫幅</span>
                  )}
                  <label className="absolute bottom-3 right-3 px-3.5 py-2 bg-white/95 hover:bg-white text-slate-700 rounded-xl text-xs font-bold cursor-pointer transition-all shadow-sm border border-slate-200/80">
                    {banner ? "更換橫幅圖片" : "上傳封面橫幅"}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleBannerChange}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {/* Avatar */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  粉專頭像
                </label>
                <div className="flex items-center gap-4">
                  <img
                    src={avatar}
                    alt="Avatar"
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-full object-cover border-2 border-slate-200 shrink-0"
                  />
                  <label className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer transition-colors">
                    更換頭像圖片
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarChange}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {/* Name */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  粉專名稱
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 font-bold text-sm"
                  placeholder="輸入粉絲專頁名稱"
                />
              </div>

              {/* Bio */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  簡介與公告
                </label>
                <textarea
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  rows={4}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-slate-700 text-sm"
                  placeholder="輸入粉專介紹..."
                />
              </div>

              {/* Tags */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  標籤分類 (最多 5 個)
                </label>
                <div className="flex gap-2 mb-2.5">
                  <input
                    type="text"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddTag();
                      }
                    }}
                    placeholder="輸入標籤如：音樂、設計"
                    className="flex-1 min-w-0 px-3.5 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 text-sm"
                  />
                  <button
                    type="button"
                    onClick={handleAddTag}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs cursor-pointer transition-colors whitespace-nowrap shrink-0"
                  >
                    + 新增
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {tags.map((t) => (
                    <span
                      key={t}
                      className="px-2.5 py-1 bg-emerald-50 text-emerald-700 rounded-lg text-xs font-bold flex items-center gap-1.5"
                    >
                      #{t}
                      <button
                        type="button"
                        onClick={() => handleRemoveTag(t)}
                        className="text-emerald-500 hover:text-rose-500 cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === "fanclub" && (
            <div className="space-y-5">
              <div className="bg-amber-50/60 rounded-2xl p-5 border border-amber-200 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <Crown className="w-6 h-6 text-amber-600 shrink-0" />
                    <div>
                      <h4 className="font-black text-slate-800 text-sm">啟用粉絲俱樂部專屬特權</h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        自動為長期支持的鐵粉解鎖限定發文與特殊徽章！
                      </p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={fanClubEnabled}
                    onChange={(e) => setFanClubEnabled(e.target.checked)}
                    className="w-5 h-5 accent-amber-600 cursor-pointer shrink-0"
                  />
                </div>

                {fanClubEnabled && (
                  <div className="pt-4 border-t border-amber-200 space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        最低追蹤天數要求 (天)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={365}
                        value={minFollowDays}
                        onChange={(e) => setMinFollowDays(Number(e.target.value))}
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                      />
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700">要求累計簽到次數</span>
                      <input
                        type="checkbox"
                        checked={requireCheckIn}
                        onChange={(e) => setRequireCheckIn(e.target.checked)}
                        className="w-4 h-4 accent-amber-600 cursor-pointer"
                      />
                    </div>

                    {requireCheckIn && (
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          最低簽到天數 (天)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={minCheckInDays}
                          onChange={(e) => setMinCheckInDays(Number(e.target.value))}
                          className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                        />
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        專屬歡迎語 / 俱樂部公告
                      </label>
                      <textarea
                        value={welcomeMessage}
                        onChange={(e) => setWelcomeMessage(e.target.value)}
                        rows={3}
                        placeholder="歡迎加入我們的粉絲俱樂部..."
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "members" && (() => {
            const eligibleUsers = allUsers.filter(
              (u) =>
                u.id !== page.ownerId &&
                !members.some((m) => m.userId === u.id)
            );
            const friendCandidates = eligibleUsers
              .filter(
                (u) =>
                  checkIsFriend(currentUser, u.id) ||
                  checkIsFriend(currentUser, u.username)
              )
              .sort((a, b) => (a.name || "").localeCompare(b.name || "", "zh-Hant"));
            const friendIdSet = new Set(friendCandidates.map((u) => u.id));
            const otherCandidates = eligibleUsers
              .filter((u) => !friendIdSet.has(u.id))
              .sort((a, b) => (a.name || "").localeCompare(b.name || "", "zh-Hant"));

            return (
              <div className="space-y-5">
                {/* Add Member form */}
                {isOwner && (
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-bold text-xs text-slate-700">邀請團隊協作成員</span>
                      {friendCandidates.length > 0 && (
                        <span className="text-[11px] font-bold text-emerald-700">
                          已優先列出 {friendCandidates.length} 位好友
                        </span>
                      )}
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <select
                        value={selectedUserToAdd}
                        onChange={(e) => setSelectedUserToAdd(e.target.value)}
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm"
                      >
                        <option value="">選擇用戶...</option>
                        {friendCandidates.length > 0 && (
                          <optgroup label="好友（優先顯示）">
                            {friendCandidates.map((u) => (
                              <option key={u.id} value={u.id}>
                                ★ {u.name} (@{u.username})
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {otherCandidates.length > 0 && (
                          <optgroup label="其他用戶">
                            {otherCandidates.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.name} (@{u.username})
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>

                      <div className="flex gap-2">
                        <select
                          value={selectedRoleToAdd}
                          onChange={(e) => setSelectedRoleToAdd(e.target.value as "admin" | "editor" | "moderator")}
                          className="flex-1 sm:flex-none px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm"
                        >
                          <option value="editor">編輯 (Editor)</option>
                          <option value="moderator">版主 (Moderator)</option>
                          <option value="admin">管理員 (Admin)</option>
                        </select>

                        <button
                          type="button"
                          onClick={handleAddMember}
                          disabled={!selectedUserToAdd}
                          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs cursor-pointer transition-colors"
                        >
                          新增
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Members List */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between p-3.5 bg-slate-50/70 rounded-xl border border-slate-200/70">
                    <div className="flex items-center gap-2.5">
                      <span className="font-bold text-slate-800 text-sm">
                        {page.ownerName || "粉專擁有者"}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] bg-amber-100 text-amber-800 font-black px-2 py-0.5 rounded">
                        <Crown className="w-3 h-3 text-amber-600" />
                        <span>擁有者</span>
                      </span>
                    </div>
                  </div>

                  {members.map((m) => {
                    const u = allUsers.find((user) => user.id === m.userId);
                    const isFriend = Boolean(
                      u && (checkIsFriend(currentUser, u.id) || checkIsFriend(currentUser, u.username))
                    );
                    return (
                      <div
                        key={m.userId}
                        className="flex flex-wrap items-center justify-between gap-2.5 p-3.5 bg-white rounded-xl border border-slate-200/70"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={u?.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=100&q=80"}
                            alt={u?.name || "Member"}
                            className="w-8 h-8 rounded-full object-cover shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-slate-800 text-sm truncate">
                                {u?.name || m.userId}
                              </span>
                              {isFriend && (
                                <span className="text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold px-1.5 py-0.5 rounded-full">
                                  好友
                                </span>
                              )}
                            </div>
                            {u?.username && (
                              <div className="text-[11px] text-slate-400 truncate">
                                @{u.username}
                              </div>
                            )}
                          </div>
                        </div>

                        {isOwner ? (
                          <div className="flex items-center gap-1.5 ml-auto">
                            <select
                              value={m.role}
                              onChange={(e) =>
                                handleChangeMemberRole(
                                  m.userId,
                                  e.target.value as "admin" | "editor" | "moderator"
                                )
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-white text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 cursor-pointer"
                              aria-label={`調整 ${u?.name || m.userId} 的職位`}
                            >
                              <option value="editor">編輯者</option>
                              <option value="moderator">版主</option>
                              <option value="admin">管理員</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => handleRemoveMember(m.userId)}
                              className="text-slate-400 hover:text-rose-600 transition-colors p-1.5 cursor-pointer"
                              title="移除成員"
                              aria-label="移除成員"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] bg-emerald-50 text-emerald-700 font-bold px-2 py-0.5 rounded">
                            {m.role === "admin"
                              ? "管理員"
                              : m.role === "editor"
                              ? "編輯者"
                              : "版主"}
                          </span>
                        )}
                      </div>
                    );
                  })}

                  {isOwner && members.length > 0 && (
                    <p className="text-[11px] text-slate-400 pt-1">
                      調整成員職位或名單後，記得點擊右下角「儲存設定」才會生效。
                    </p>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      </main>

      {/* Full-Screen Sticky Footer Actions */}
      <footer className="bg-white border-t border-slate-200/80 px-4 sm:px-8 py-4 shrink-0">
        <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-3">
          {isOwner && onDeletePage ? (
            showDeleteConfirm ? (
              <div className="flex items-center gap-2 bg-rose-50 border border-rose-200 rounded-xl px-3 py-1.5">
                <span className="text-xs font-bold text-rose-700">確定刪除粉專「{page.name}」？</span>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  disabled={isDeleting}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {isDeleting ? "刪除中..." : "確定刪除"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(false)}
                  disabled={isDeleting}
                  className="px-2.5 py-1 rounded-lg text-slate-600 hover:bg-rose-100 text-xs font-bold cursor-pointer"
                >
                  取消
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(true)}
                className="px-3.5 py-2 rounded-xl text-rose-600 hover:bg-rose-50 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
              >
                刪除粉專
              </button>
            )
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-slate-600 hover:bg-slate-100 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer disabled:opacity-50"
            >
              {savedSuccess ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>已儲存</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>{isSaving ? "儲存中..." : "儲存設定"}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
