import React, { useState } from "react";
import {
  Folder,
  FolderPlus,
  Bookmark,
  Pencil,
  Trash2,
  X,
  Check,
  Inbox,
} from "lucide-react";
import { SavedFolder } from "../types";
import { showConfirm, showToast } from "../lib/appDialog";
import { backdropCloseHandlers } from "../lib/backdropClose";

export const SAVED_FILTER_ALL = "__all__";
export const SAVED_FILTER_UNSORTED = "__unsorted__";

interface SavedFoldersBarProps {
  folders: SavedFolder[];
  totalSavedCount: number;
  unsortedCount: number;
  activeFilter: string;
  onSelectFilter: (filterId: string) => void;
  onCreateFolder: (name: string) => void;
  onRenameFolder: (folderId: string, newName: string) => void;
  onDeleteFolder: (folderId: string) => void;
  getFolderCount: (folder: SavedFolder) => number;
}

export const SavedFoldersBar: React.FC<SavedFoldersBarProps> = ({
  folders,
  totalSavedCount,
  unsortedCount,
  activeFilter,
  onSelectFilter,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  getFolderCount,
}) => {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<SavedFolder | null>(null);
  const [folderName, setFolderName] = useState("");

  const activeCustomFolder =
    activeFilter !== SAVED_FILTER_ALL && activeFilter !== SAVED_FILTER_UNSORTED
      ? folders.find((f) => f.id === activeFilter) || null
      : null;

  const openCreateModal = () => {
    setEditingFolder(null);
    setFolderName("");
    setIsFormOpen(true);
  };

  const openRenameModal = (folder: SavedFolder) => {
    setEditingFolder(folder);
    setFolderName(folder.name);
    setIsFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = folderName.trim();
    if (!trimmed) {
      showToast("請輸入收藏夾名稱", "warning");
      return;
    }
    if (trimmed.length > 24) {
      showToast("收藏夾名稱最多 24 個字", "warning");
      return;
    }
    const isDuplicate = folders.some(
      (f) =>
        f.name.toLowerCase() === trimmed.toLowerCase() &&
        f.id !== editingFolder?.id
    );
    if (isDuplicate) {
      showToast("已經有同名的收藏夾囉", "warning");
      return;
    }

    if (editingFolder) {
      onRenameFolder(editingFolder.id, trimmed);
      showToast(`已重新命名為「${trimmed}」`, "success");
    } else {
      onCreateFolder(trimmed);
      showToast(`已建立收藏夾「${trimmed}」`, "success");
    }
    setIsFormOpen(false);
    setFolderName("");
    setEditingFolder(null);
  };

  const handleDelete = async (folder: SavedFolder) => {
    const confirmed = await showConfirm({
      title: "刪除收藏夾",
      message: `確定要刪除收藏夾「${folder.name}」嗎？裡面的貼文仍會保留在「全部收藏」中。`,
      confirmText: "刪除收藏夾",
      cancelText: "取消",
      tone: "danger",
    });
    if (!confirmed) return;
    onDeleteFolder(folder.id);
    if (activeFilter === folder.id) {
      onSelectFilter(SAVED_FILTER_ALL);
    }
    showToast(`已刪除收藏夾「${folder.name}」`, "success");
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-100 p-3 shadow-xs space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
          <Folder className="w-4 h-4 text-emerald-500" />
          <span>收藏夾分類</span>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-bold transition-colors cursor-pointer"
        >
          <FolderPlus className="w-3.5 h-3.5" />
          <span>新增收藏夾</span>
        </button>
      </div>

      {/* Horizontal Scrollable Folder Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        <button
          type="button"
          onClick={() => onSelectFilter(SAVED_FILTER_ALL)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
            activeFilter === SAVED_FILTER_ALL
              ? "bg-emerald-500 text-white shadow-xs"
              : "bg-slate-50 text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Bookmark className="w-3 h-3" />
          <span>全部</span>
          <span
            className={`text-[10px] px-1.5 py-0.2 rounded-full tabular-nums ${
              activeFilter === SAVED_FILTER_ALL
                ? "bg-white/25 text-white"
                : "bg-slate-200 text-slate-600"
            }`}
          >
            {totalSavedCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectFilter(SAVED_FILTER_UNSORTED)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
            activeFilter === SAVED_FILTER_UNSORTED
              ? "bg-emerald-500 text-white shadow-xs"
              : "bg-slate-50 text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Inbox className="w-3 h-3" />
          <span>未分類</span>
          <span
            className={`text-[10px] px-1.5 py-0.2 rounded-full tabular-nums ${
              activeFilter === SAVED_FILTER_UNSORTED
                ? "bg-white/25 text-white"
                : "bg-slate-200 text-slate-600"
            }`}
          >
            {unsortedCount}
          </span>
        </button>

        {folders.map((folder) => {
          const isActive = activeFilter === folder.id;
          const count = getFolderCount(folder);
          return (
            <button
              key={folder.id}
              type="button"
              onClick={() => onSelectFilter(folder.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? "bg-emerald-500 text-white shadow-xs"
                  : "bg-slate-50 text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Folder className="w-3 h-3" />
              <span>{folder.name}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full tabular-nums ${
                  isActive
                    ? "bg-white/25 text-white"
                    : "bg-slate-200 text-slate-600"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Manage Active Custom Folder Row */}
      {activeCustomFolder && (
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px]">
          <span className="text-slate-500 font-medium truncate">
            正在檢視「<strong className="text-slate-700">{activeCustomFolder.name}</strong>」
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => openRenameModal(activeCustomFolder)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold transition-colors cursor-pointer"
            >
              <Pencil className="w-3 h-3" />
              <span>重新命名</span>
            </button>
            <button
              type="button"
              onClick={() => handleDelete(activeCustomFolder)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold transition-colors cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>刪除</span>
            </button>
          </div>
        </div>
      )}

      {/* Create / Rename Folder Modal */}
      {isFormOpen && (
        <div
          className="fixed inset-0 z-[99990] bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn"
          {...backdropCloseHandlers(() => setIsFormOpen(false))}
        >
          <div
            className="bg-white rounded-3xl p-5 max-w-sm w-full shadow-2xl border border-slate-100 space-y-4 animate-scaleUp"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <FolderPlus className="w-4 h-4 text-emerald-500" />
                <span>{editingFolder ? "重新命名收藏夾" : "新增收藏夾"}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-600 block">
                  收藏夾名稱（最多 24 字）
                </label>
                <input
                  type="text"
                  autoFocus
                  maxLength={24}
                  value={folderName}
                  onChange={(e) => setFolderName(e.target.value)}
                  placeholder="例如：美食清單、靈感筆記、想去的景點..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold shadow-xs cursor-pointer"
                >
                  {editingFolder ? "儲存名稱" : "建立收藏夾"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

interface SavedPostFolderChipProps {
  postId: string;
  folders: SavedFolder[];
  onTogglePostInFolder: (postId: string, folderId: string) => void;
  onCreateFolderAndAdd: (postId: string, name: string) => void;
}

export const SavedPostFolderChip: React.FC<SavedPostFolderChipProps> = ({
  postId,
  folders,
  onTogglePostInFolder,
  onCreateFolderAndAdd,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");

  const assignedFolders = folders.filter((f) => f.postIds.includes(postId));

  const handleQuickCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    if (trimmed.length > 24) {
      showToast("收藏夾名稱最多 24 個字", "warning");
      return;
    }
    if (folders.some((f) => f.name.toLowerCase() === trimmed.toLowerCase())) {
      showToast("已經有同名的收藏夾囉", "warning");
      return;
    }
    onCreateFolderAndAdd(postId, trimmed);
    setNewFolderName("");
    showToast(`已建立「${trimmed}」並加入收藏`, "success");
  };

  return (
    <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-slate-50 border border-slate-100 rounded-t-2xl -mb-2 text-[11px]">
      <div className="flex items-center gap-1.5 flex-wrap min-w-0">
        <Folder className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
        {assignedFolders.length === 0 ? (
          <span className="text-slate-400 font-medium">未分類收藏</span>
        ) : (
          assignedFolders.map((f) => (
            <span
              key={f.id}
              className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-bold text-[10px]"
            >
              {f.name}
            </span>
          ))
        )}
      </div>

      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 border border-slate-200 font-bold transition-colors shrink-0 cursor-pointer"
      >
        整理資料夾
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-[99990] bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn"
          onClick={() => setIsOpen(false)}
        >
          <div
            className="bg-white rounded-3xl p-5 max-w-sm w-full shadow-2xl border border-slate-100 space-y-4 animate-scaleUp"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Folder className="w-4 h-4 text-emerald-500" />
                <span>歸類到收藏夾</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
              {folders.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-4">
                  尚未建立任何收藏夾，在下方直接新增一個吧！
                </p>
              ) : (
                folders.map((folder) => {
                  const checked = folder.postIds.includes(postId);
                  return (
                    <button
                      key={folder.id}
                      type="button"
                      onClick={() => onTogglePostInFolder(postId, folder.id)}
                      className={`w-full px-3 py-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs font-bold transition-all cursor-pointer ${
                        checked
                          ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                          : "bg-slate-50 border-slate-100 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Folder className="w-4 h-4 shrink-0 text-emerald-500" />
                        <span className="truncate">{folder.name}</span>
                      </span>
                      <span
                        className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                          checked
                            ? "bg-emerald-500 border-emerald-500 text-white"
                            : "bg-white border-slate-300"
                        }`}
                      >
                        {checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            <form onSubmit={handleQuickCreate} className="flex items-center gap-2 pt-2 border-t border-slate-100">
              <input
                type="text"
                maxLength={24}
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="輸入新收藏夾名稱..."
                className="flex-1 min-w-0 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-400"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold shrink-0 cursor-pointer"
              >
                新增
              </button>
            </form>

            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
            >
              完成
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
