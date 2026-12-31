import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  X,
  CornerDownRight,
  Crown,
  Trash2,
  ThumbsUp,
  SmilePlus,
  Share2,
  Paperclip,
  Send,
  Download,
  FileText,
  Copy,
  Users,
  Link2,
  MessageCircle,
  Loader2,
} from "lucide-react";
import {
  AttachmentItem,
  ChatMessage,
  Comment,
  Post,
  ReactionType,
  SharedPostSnippet,
  User,
} from "../types";
import { auth, rtdb } from "../firebase";
import { sendChatMessageRtdb } from "../lib/chatRtdb";
import { uploadFileToStorage } from "../lib/storageUpload";
import { showToast } from "../lib/appDialog";
import { checkIsAdmin, formatHandle, formatThreadsTime, sanitizeSafeUrl } from "../utils";
import { UserAvatarMenu } from "./UserAvatarMenu";
import { MentionPopup, checkMentionTrigger } from "./MentionPopup";
import { ReactionIcon, REACTION_META, REACTION_ORDER } from "./ReactionIcon";
import { getPlanLimits } from "../lib/planConfig";

interface CommentsFullScreenModalProps {
  isOpen: boolean;
  onClose: () => void;
  post: Post;
  comments: Comment[];
  allUsers: User[];
  currentUserId: string;
  currentUserObj?: User;
  viewerUser: User | null;
  currentUserIsAdmin: boolean;
  isPostAuthor: boolean;
  isPostRestricted: boolean;
  revealedCommentIds: Record<string, boolean>;
  onToggleRevealComment: (commentId: string) => void;
  isCommentBlocked: (c: Comment) => boolean;
  onViewProfile: (userId: string) => void;
  onToggleBlock: (userId: string) => void;
  onOpenReport: (user: any, post?: Post) => void;
  onAddComment: (
    postId: string,
    content: string,
    parentCommentId?: string,
    attachments?: AttachmentItem[]
  ) => Promise<void> | void;
  onReactComment?: (commentId: string, reaction?: ReactionType) => void;
  onDeleteComment?: (commentId: string, postId?: string) => void;
  renderFormattedContent: (
    text: string,
    isDarkCard?: boolean,
    scopeAuthor?: User | null
  ) => React.ReactNode;
  isAiMentionUser: (u?: Partial<User> | null) => boolean;
  isFriendPair: (a?: User | null, b?: User | null) => boolean;
  onShowMutedNotice: () => void;
}

interface CommentThreadItem {
  comment: Comment;
  parentComment: Comment | null;
  depth: 0 | 1 | 2;
}

interface CommentThreadGroup {
  root: Comment;
  replies: CommentThreadItem[];
}

const MAX_COMMENT_ATTACHMENTS = 4;

const formatFileSize = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const readFileAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("讀取檔案失敗"));
    reader.readAsDataURL(file);
  });

export const CommentsFullScreenModal: React.FC<CommentsFullScreenModalProps> = ({
  isOpen,
  onClose,
  post,
  comments,
  allUsers,
  currentUserId,
  currentUserObj,
  viewerUser,
  currentUserIsAdmin,
  isPostAuthor,
  isPostRestricted,
  revealedCommentIds,
  onToggleRevealComment,
  isCommentBlocked,
  onViewProfile,
  onToggleBlock,
  onOpenReport,
  onAddComment,
  onReactComment,
  onDeleteComment,
  renderFormattedContent,
  isAiMentionUser,
  isFriendPair,
  onShowMutedNotice,
}) => {
  const [newCommentText, setNewCommentText] = useState("");
  const [replyingToComment, setReplyingToComment] = useState<{
    id: string;
    authorName: string;
  } | null>(null);
  const [pendingAttachments, setPendingAttachments] = useState<AttachmentItem[]>([]);
  const [isUploadingAttachment, setIsUploadingAttachment] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Reaction picker state
  const [openCommentPickerId, setOpenCommentPickerId] = useState<string | null>(null);

  // Mention popup state
  const [showMentionPopup, setShowMentionPopup] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const [mentionIndex, setMentionIndex] = useState(-1);

  // Share comment modal state
  const [sharingComment, setSharingComment] = useState<Comment | null>(null);
  const [shareCommentFriendsOpen, setShareCommentFriendsOpen] = useState(false);

  // Image lightbox state
  const [zoomedImageUrl, setZoomedImageUrl] = useState<string | null>(null);

  // Highlighted comment (when jumping to parent comment)
  const [highlightedCommentId, setHighlightedCommentId] = useState<string | null>(null);

  // Root comment sort mode: recommended (default, gentle Plus boost) or latest
  const [commentSort, setCommentSort] = useState<"recommended" | "latest">("recommended");

  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const isPlusUser = Boolean(viewerUser?.isPlus || currentUserObj?.isPlus);
  const maxFileMb = isPlusUser ? 5 : 1;
  const maxFileBytes = maxFileMb * 1024 * 1024;

  const REACTIONS_CONFIG = useMemo(
    () =>
      REACTION_ORDER.map((type) => ({
        type,
        label: REACTION_META[type].label,
        activeTextClass: REACTION_META[type].activeTextClass,
      })),
    []
  );

  // Lock background page scroll when open
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  // Close topmost overlay on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (zoomedImageUrl) {
        setZoomedImageUrl(null);
      } else if (shareCommentFriendsOpen) {
        setShareCommentFriendsOpen(false);
      } else if (sharingComment) {
        setSharingComment(null);
      } else if (openCommentPickerId) {
        setOpenCommentPickerId(null);
      } else {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    isOpen,
    zoomedImageUrl,
    shareCommentFriendsOpen,
    sharingComment,
    openCommentPickerId,
    onClose,
  ]);

  // Click outside reaction picker closes it
  useEffect(() => {
    if (!openCommentPickerId) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest(`[data-fs-comment-picker="${openCommentPickerId}"]`)) {
        return;
      }
      setOpenCommentPickerId(null);
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [openCommentPickerId]);

  // Group flat comments into clear threads: roots (recommended or newest first) -> replies (oldest first)
  const threadGroups = useMemo<CommentThreadGroup[]>(() => {
    const byId = new Map<string, Comment>();
    for (const c of comments) {
      if (c?.id) byId.set(c.id, c);
    }

    const childrenByParent = new Map<string, Comment[]>();
    const roots: Comment[] = [];

    for (const c of comments) {
      if (!c) continue;
      if (c.parentCommentId && byId.has(c.parentCommentId) && c.parentCommentId !== c.id) {
        const list = childrenByParent.get(c.parentCommentId) || [];
        list.push(c);
        childrenByParent.set(c.parentCommentId, list);
      } else {
        roots.push(c);
      }
    }

    const getTime = (c: Comment) => {
      const t = new Date(c.createdAt || "").getTime();
      return Number.isFinite(t) ? t : 0;
    };

    const getCommentLikes = (c: Comment) =>
      typeof c.likes === "number"
        ? c.likes
        : Array.isArray(c.likedUserIds)
          ? c.likedUserIds.length
          : c.reactions
            ? Object.keys(c.reactions).length
            : 0;

    const findAuthor = (c: Comment): User | undefined =>
      allUsers?.find(
        (u) =>
          (c.authorId && u.id === c.authorId) ||
          (u.username &&
            c.authorHandle &&
            u.username.replace(/^@+/, "").toLowerCase() ===
              c.authorHandle.replace(/^@+/, "").toLowerCase()) ||
          (u.name && u.name.toLowerCase() === c.authorName?.toLowerCase())
      );

    const groups = roots.map((root) => {
      const replies: CommentThreadItem[] = [];
      const visited = new Set<string>([root.id]);

      const collect = (parentId: string, depth: 1 | 2) => {
        const kids = (childrenByParent.get(parentId) || []).slice();
        // Replies: oldest first so conversation reads naturally top-to-bottom
        kids.sort((a, b) => getTime(a) - getTime(b));
        for (const kid of kids) {
          if (visited.has(kid.id)) continue;
          visited.add(kid.id);
          replies.push({
            comment: kid,
            parentComment: byId.get(parentId) || null,
            depth,
          });
          collect(kid.id, 2);
        }
      };

      collect(root.id, 1);
      return { root, replies };
    });

    const nowMs = Date.now();
    if (commentSort === "latest") {
      groups.sort((a, b) => getTime(b.root) - getTime(a.root));
    } else {
      const scoreGroup = (g: CommentThreadGroup) => {
        const likes = getCommentLikes(g.root);
        const replyCount = g.replies.length;
        const engagement = likes + replyCount * 1.5;
        const ageHours = Math.max(0, (nowMs - getTime(g.root)) / (1000 * 60 * 60));
        const hotness = Math.log10(1 + engagement) * 10;
        const freshness = 8 * Math.exp(-ageHours / 24);
        // Gentle tiered member boost (high-engagement or brand-new comments can still outrank)
        const commentAuthor = findAuthor(g.root);
        const plusBoost = commentAuthor
          ? getPlanLimits(commentAuthor).commentBoost
          : 0;
        return hotness + freshness + plusBoost;
      };
      groups.sort((a, b) => {
        const diff = scoreGroup(b) - scoreGroup(a);
        return Math.abs(diff) > 0.001 ? diff : getTime(b.root) - getTime(a.root);
      });
    }

    return groups;
  }, [comments, allUsers, commentSort]);

  if (!isOpen) return null;

  const findCommentUser = (c: Comment): User | undefined =>
    allUsers?.find(
      (u) =>
        (c.authorId && u.id === c.authorId) ||
        (u.username &&
          c.authorHandle &&
          u.username.replace(/^@+/, "").toLowerCase() ===
            c.authorHandle.replace(/^@+/, "").toLowerCase()) ||
        (u.name && u.name.toLowerCase() === c.authorName?.toLowerCase())
    );

  const jumpToComment = (commentId: string) => {
    const el = document.getElementById(`fs-comment-${commentId}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedCommentId(commentId);
    window.setTimeout(() => {
      setHighlightedCommentId((prev) => (prev === commentId ? null : prev));
    }, 1800);
  };

  const handleCommentChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setNewCommentText(val);

    const cursorPos = e.target.selectionStart || val.length;
    const trigger = checkMentionTrigger(val, cursorPos);
    if (trigger) {
      setShowMentionPopup(true);
      setMentionQuery(trigger.query);
      setMentionIndex(trigger.matchIndex);
    } else {
      setShowMentionPopup(false);
    }
  };

  const handleSelectMentionUser = (selectedUser: User) => {
    if (mentionIndex >= 0) {
      const handleToInsert = `@${selectedUser.username || selectedUser.name} `;
      const prefix = newCommentText.slice(0, mentionIndex);
      const textAfterMention = newCommentText.slice(mentionIndex);
      const restOfText = textAfterMention.replace(/^@[^\s]*/, "");
      setNewCommentText(prefix + handleToInsert + restOfText);
    }
    setShowMentionPopup(false);
    inputRef.current?.focus();
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList) as File[];
    if (pendingAttachments.length + files.length > MAX_COMMENT_ATTACHMENTS) {
      showToast(`每則留言最多可上傳 ${MAX_COMMENT_ATTACHMENTS} 個檔案。`, "warning");
      e.target.value = "";
      return;
    }

    setIsUploadingAttachment(true);
    try {
      for (const file of files) {
        if (file.size > maxFileBytes) {
          showToast(
            `「${file.name}」大小為 ${formatFileSize(file.size)}，超過 ${maxFileMb}MB 上限${
              isPlusUser ? "" : "（升級 ualbber plus 可提升至 5MB）"
            }。`,
            "warning"
          );
          continue;
        }

        const isImage = file.type.startsWith("image/");
        let uploadedUrl = "";

        try {
          setUploadProgressText(`「${file.name}」上傳中 (0%)...`);
          uploadedUrl = await uploadFileToStorage(file, "posts/attachments", (pct) => {
            setUploadProgressText(`「${file.name}」上傳中 (${pct}%)...`);
          });
        } catch (uploadErr: any) {
          if (file.size <= 300 * 1024) {
            uploadedUrl = await readFileAsDataUrl(file);
          } else {
            showToast(uploadErr?.message || `「${file.name}」上傳失敗，請稍後再試。`, "error");
            continue;
          }
        }

        const item: AttachmentItem = {
          id: `catt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          type: file.type || "application/octet-stream",
          size: file.size,
          url: uploadedUrl,
          isImage,
        };
        setPendingAttachments((prev) => [...prev, item]);
      }
    } finally {
      setIsUploadingAttachment(false);
      setUploadProgressText("");
      e.target.value = "";
    }
  };

  const handleRemovePendingAttachment = (id: string) => {
    setPendingAttachments((prev) => prev.filter((a) => a.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCommentText.trim();
    if ((!trimmed && pendingAttachments.length === 0) || isSubmitting || isUploadingAttachment) {
      return;
    }

    const me = allUsers.find((u) => u.id === currentUserId) || currentUserObj;
    const muteUntilMs = me?.mutedUntil ? new Date(me.mutedUntil).getTime() : NaN;
    const isMeMuted = Boolean(
      me?.isMuted && (!me.mutedUntil || isNaN(muteUntilMs) || muteUntilMs > Date.now())
    );
    if (isMeMuted) {
      onShowMutedNotice();
      return;
    }

    setIsSubmitting(true);
    try {
      await onAddComment(
        post.id,
        trimmed,
        replyingToComment?.id,
        pendingAttachments.length > 0 ? pendingAttachments : undefined
      );
      setNewCommentText("");
      setPendingAttachments([]);
      setReplyingToComment(null);
      setShowMentionPopup(false);
    } catch (err) {
      console.error("Error submitting comment:", err);
      showToast("留言傳送失敗，請稍後再試。", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const buildCommentUrl = (commentId: string) =>
    `https://ualbber.ai.studio/?postId=${post.id}#comment-${commentId}`;

  const handleCopyCommentLink = (comment: Comment) => {
    const url = buildCommentUrl(comment.id);
    navigator.clipboard?.writeText?.(url);
    setSharingComment(null);
    showToast("已複製留言連結！", "success");
  };

  const handleSystemShareComment = async (comment: Comment) => {
    const url = buildCommentUrl(comment.id);
    setSharingComment(null);
    if (navigator.share) {
      try {
        await navigator.share({ title: "ualbber", url });
        return;
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          console.warn("Comment share error:", err);
        }
      }
    }
    navigator.clipboard?.writeText?.(url);
    showToast("已複製留言連結！", "success");
  };

  const handleSendCommentToFriend = async (friend: User, comment: Comment) => {
    setShareCommentFriendsOpen(false);
    setSharingComment(null);

    const snippet: SharedPostSnippet = {
      id: post.id,
      authorId: comment.authorId || post.authorId,
      authorName: comment.authorName,
      authorAvatar: comment.authorAvatar,
      authorHandle: comment.authorHandle,
      content: comment.content,
      imageUrl: comment.attachments?.find((a) => a.isImage)?.url || post.imageUrl,
      createdAt: comment.createdAt,
    };

    const newMsg: ChatMessage = {
      id: "msg_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
      senderId: currentUserId,
      receiverId: friend.id,
      content: "分享了一則留言",
      sharedPost: snippet,
      createdAt: new Date().toISOString(),
    };

    try {
      const key1 = `ualbber_chat_${currentUserId}_${friend.id}`;
      const saved1 = JSON.parse(localStorage.getItem(key1) || "[]");
      localStorage.setItem(key1, JSON.stringify([...saved1, newMsg]));

      if (rtdb && auth.currentUser && auth.currentUser.emailVerified) {
        await sendChatMessageRtdb(newMsg, currentUserId, friend.id);
      }
      showToast(`已將留言分享給 ${friend.name}！`, "success");
    } catch (err) {
      console.warn("Share comment to friend error:", err);
      showToast("分享失敗，請稍後再試。", "error");
    }
  };

  const renderCommentCard = (
    c: Comment,
    options: { parentComment: Comment | null; depth: 0 | 1 | 2; replyCount?: number }
  ) => {
    const { parentComment, depth, replyCount = 0 } = options;
    const isCommentRestricted = isPostRestricted && !revealedCommentIds[c.id];
    const commentUser = findCommentUser(c);
    const isCommentAuthor = Boolean(
      (c.authorId && currentUserId && c.authorId === currentUserId) ||
        (currentUserObj?.username &&
          c.authorHandle &&
          currentUserObj.username.replace(/^@+/, "").toLowerCase() ===
            c.authorHandle.replace(/^@+/, "").toLowerCase())
    );
    const isCommentAdmin =
      checkIsAdmin(commentUser) ||
      checkIsAdmin({ name: c.authorName, username: c.authorHandle });
    const canDeleteThisComment =
      currentUserIsAdmin || isPostAuthor || isCommentAuthor || c.authorName === post.authorName;

    const commentReaction: ReactionType | null =
      currentUserId && c.reactions?.[currentUserId]
        ? c.reactions[currentUserId]
        : currentUserId &&
          Array.isArray(c.likedUserIds) &&
          c.likedUserIds.includes(currentUserId)
        ? "like"
        : null;
    const commentReactionCount =
      typeof c.likes === "number"
        ? c.likes
        : Array.isArray(c.likedUserIds)
        ? c.likedUserIds.length
        : c.reactions
        ? Object.keys(c.reactions).length
        : 0;
    const commentTypes = Array.from(
      new Set(
        c.reactions && Object.keys(c.reactions).length > 0
          ? (Object.values(c.reactions) as ReactionType[])
          : commentReactionCount > 0
          ? (["like"] as ReactionType[])
          : []
      )
    );
    const isCommentPickerOpen = openCommentPickerId === c.id;
    const isHighlighted = highlightedCommentId === c.id;
    const isOrphanReply = Boolean(c.parentCommentId && !parentComment);
    const imageAttachments = (c.attachments || []).filter((a) => a.isImage);
    const fileAttachments = (c.attachments || []).filter((a) => !a.isImage);

    return (
      <div
        id={`fs-comment-${c.id}`}
        className={`relative rounded-2xl transition-all ${
          depth === 0
            ? "bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-3.5 sm:p-4 shadow-2xs"
            : depth === 1
            ? "bg-slate-50/90 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 p-3 sm:p-3.5"
            : "bg-emerald-50/40 dark:bg-emerald-950/35 border border-emerald-200/70 dark:border-emerald-800/60 p-3 ml-3 sm:ml-6"
        } ${isHighlighted ? "ring-2 ring-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/50" : ""}`}
      >
        {/* Horizontal connector tick tying replies visually to the vertical thread line */}
        {depth > 0 && (
          <span
            aria-hidden="true"
            className="absolute -left-4 sm:-left-5 top-5 w-3 sm:w-4 h-0 border-t-2 border-emerald-200/90 dark:border-emerald-700/80"
          />
        )}

        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {(() => {
              const liveCommentName = commentUser?.name || c.authorName;
              const liveCommentHandle = commentUser?.username
                ? `@${commentUser.username.replace(/^@+/, "")}`
                : c.authorHandle;
              const liveCommentAvatar = commentUser?.avatar || c.authorAvatar;
              return (
                <>
                  <UserAvatarMenu
                    user={{
                      id:
                        commentUser?.id ||
                        c.authorId ||
                        (liveCommentHandle ? liveCommentHandle : liveCommentName),
                      name: liveCommentName,
                      avatar: liveCommentAvatar,
                      handle: liveCommentHandle,
                      email: commentUser?.email,
                      isAdmin: isCommentAdmin,
                    }}
                    isProtected={isCommentAdmin}
                    currentUserId={currentUserId}
                    isBlocked={isCommentBlocked(c)}
                    onViewProfile={onViewProfile}
                    onToggleBlock={onToggleBlock}
                    onOpenReport={(u) => onOpenReport(u, post)}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                        {liveCommentName}
                      </span>
                      {isCommentAdmin && (
                        <Crown
                          className="w-3.5 h-3.5 text-amber-500 fill-amber-400 shrink-0"
                          title="官方人員"
                        />
                      )}
                      {liveCommentHandle && (
                        <span className="text-[11px] text-slate-400 truncate">
                          {formatHandle(liveCommentHandle)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-slate-400">
                      <span>{formatThreadsTime(c.createdAt)}</span>
                      {depth === 0 && replyCount > 0 && (
                        <span className="text-emerald-600 font-semibold">
                          · {replyCount} 則回覆
                        </span>
                      )}
                    </div>
                  </div>
                </>
              );
            })()}
          </div>

          {canDeleteThisComment && (
            <button
              type="button"
              onClick={() => onDeleteComment && onDeleteComment(c.id, post.id)}
              className="text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors p-1.5 rounded-lg cursor-pointer shrink-0"
              title="刪除這則留言"
              aria-label="刪除這則留言"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Orphan Reply Indicator (only when parent was deleted) */}
        {isOrphanReply && (
          <div className="mt-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
              <CornerDownRight className="w-3 h-3 shrink-0" />
              <span>原留言已刪除</span>
            </span>
          </div>
        )}

        {/* Content / Age Restriction */}
        {isCommentRestricted ? (
          <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-200 bg-amber-50/90 dark:bg-amber-950/50 p-2.5 rounded-xl border border-amber-200/80 dark:border-amber-800/70">
            <span>這則留言不符合您的年齡層，確定要觀看嗎？</span>
            <button
              type="button"
              onClick={() => onToggleRevealComment(c.id)}
              className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] rounded-lg shrink-0 cursor-pointer"
            >
              確定觀看
            </button>
          </div>
        ) : (
          <>
            <div className="mt-2 text-sm text-slate-700 dark:text-slate-200 leading-relaxed break-words">
              {renderFormattedContent(c.content, false, commentUser || null)}
            </div>

            {/* Image Attachments */}
            {imageAttachments.length > 0 && (
              <div
                className={`mt-2.5 grid gap-2 ${
                  imageAttachments.length === 1 ? "grid-cols-1 max-w-xs" : "grid-cols-2 max-w-md"
                }`}
              >
                {imageAttachments.map((img) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setZoomedImageUrl(img.url)}
                    className="group relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100 cursor-pointer focus:outline-none focus:ring-2 focus:ring-emerald-400"
                    title="點擊放大圖片"
                  >
                    <img
                      src={img.url}
                      alt={img.name}
                      className="w-full max-h-56 object-cover group-hover:opacity-95 transition-opacity"
                    />
                  </button>
                ))}
              </div>
            )}

            {/* File Attachments */}
            {fileAttachments.length > 0 && (
              <div className="mt-2.5 space-y-1.5 max-w-md">
                {fileAttachments.map((file) => (
                  <a
                    key={file.id}
                    href={sanitizeSafeUrl(file.url, false) || "#"}
                    download={file.name}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 hover:border-emerald-300 dark:hover:border-emerald-600 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/30 transition-colors"
                  >
                    <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                        {file.name}
                      </div>
                      <div className="text-[10px] text-slate-400 tabular-nums">
                        {formatFileSize(file.size)}
                      </div>
                    </div>
                    <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  </a>
                ))}
              </div>
            )}
          </>
        )}

        {/* Action Row: Like (+ Reactions), Reply, Share */}
        <div
          className="mt-2.5 pt-2 border-t border-slate-100/80 dark:border-slate-700/70 flex items-center justify-between gap-2 relative"
          data-fs-comment-picker={c.id}
        >
          <div className="flex items-center gap-1 sm:gap-2 flex-wrap">
            {isCommentPickerOpen && (
              <div
                className="absolute bottom-full left-0 mb-1.5 z-40 bg-white/95 backdrop-blur-md px-1.5 py-1 rounded-full shadow-lg border border-slate-200/90 flex items-center gap-1 select-none"
                onClick={(e) => e.stopPropagation()}
              >
                {REACTIONS_CONFIG.map((r) => {
                  const isCurrent = commentReaction === r.type;
                  return (
                    <button
                      key={r.type}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenCommentPickerId(null);
                        onReactComment?.(c.id, r.type);
                      }}
                      className={`p-1 rounded-full transition-all hover:scale-115 active:scale-95 cursor-pointer flex items-center justify-center ${
                        isCurrent ? "bg-slate-100 ring-2 ring-emerald-400" : "hover:bg-slate-50"
                      }`}
                      title={r.label}
                      aria-label={r.label}
                    >
                      <ReactionIcon type={r.type} size="sm" />
                    </button>
                  );
                })}
              </div>
            )}

            {/* Like Button */}
            <button
              type="button"
              onClick={() => {
                setOpenCommentPickerId(null);
                onReactComment?.(c.id);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                setOpenCommentPickerId((prev) => (prev === c.id ? null : c.id));
              }}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer select-none ${
                commentReaction
                  ? `${REACTION_META[commentReaction].activeTextClass} bg-slate-100/80`
                  : "text-slate-500 hover:text-blue-600 hover:bg-slate-100/70"
              }`}
              title="按讚 / 收回"
            >
              {commentReaction ? (
                <ReactionIcon type={commentReaction} size="xs" />
              ) : (
                <ThumbsUp className="w-3.5 h-3.5" />
              )}
              <span>{commentReaction ? REACTION_META[commentReaction].label : "讚"}</span>
              {commentReactionCount > 0 && (
                <span className="tabular-nums">{commentReactionCount}</span>
              )}
            </button>

            {commentTypes.length > 1 && (
              <span className="flex items-center -space-x-1">
                {commentTypes.slice(0, 3).map((t) => (
                  <span key={t} className="rounded-full ring-1 ring-white inline-flex">
                    <ReactionIcon type={t} size="xs" variant="badge" />
                  </span>
                ))}
              </span>
            )}

            {/* Emoji picker trigger */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setOpenCommentPickerId((prev) => (prev === c.id ? null : c.id));
              }}
              className={`p-1 rounded-lg transition-colors cursor-pointer ${
                isCommentPickerOpen
                  ? "text-emerald-600 bg-emerald-50"
                  : "text-slate-400 hover:text-emerald-600 hover:bg-slate-100/70"
              }`}
              title="選擇留言表情"
              aria-label="選擇留言表情"
            >
              <SmilePlus className="w-3.5 h-3.5" />
            </button>

            {/* Reply Button */}
            <button
              type="button"
              onClick={() => {
                setReplyingToComment({ id: c.id, authorName: c.authorName });
                window.setTimeout(() => inputRef.current?.focus(), 30);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50/80 dark:hover:bg-emerald-950/50 transition-colors cursor-pointer select-none"
              title="回覆這則留言"
            >
              <CornerDownRight className="w-3.5 h-3.5" />
              <span>回覆</span>
            </button>

            {/* Share Comment Button */}
            <button
              type="button"
              onClick={() => setSharingComment(c)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50/80 dark:hover:bg-indigo-950/50 transition-colors cursor-pointer select-none"
              title="分享這則留言"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>分享</span>
            </button>
          </div>
        </div>
      </div>
    );
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="留言討論區"
      className="fixed inset-0 z-[120] bg-[#f8fafc] dark:bg-slate-950 flex flex-col animate-fadeIn"
    >
      {/* Top Sticky Header */}
      <header className="shrink-0 sticky top-0 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-3 sm:px-6 h-14 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="p-2 -ml-1 rounded-xl text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            aria-label="返回"
            title="返回貼文"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-slate-100 truncate">
              留言討論區
            </h2>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full tabular-nums shrink-0">
              {comments.length}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl border border-slate-200/70 dark:border-slate-700/70">
            <button
              type="button"
              onClick={() => setCommentSort("recommended")}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                commentSort === "recommended"
                  ? "bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-2xs"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              }`}
            >
              推薦
            </button>
            <button
              type="button"
              onClick={() => setCommentSort("latest")}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                commentSort === "latest"
                  ? "bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-2xs"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              }`}
            >
              最新
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            aria-label="關閉留言視窗"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Scrollable Body */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto px-3 sm:px-6 py-4"
      >
        <div className="max-w-2xl mx-auto space-y-4 pb-6">
          {/* Original Post Context Summary */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3.5 sm:p-4 shadow-2xs">
            <div className="flex items-start gap-3">
            {(() => {
              const isPostPg = Boolean(post.isPagePost || post.pageId);
              const livePostUser = !isPostPg
                ? allUsers.find(
                    (u) =>
                      u.id === post.authorId ||
                      (u.id || "").replace(/^google_/, "") === (post.authorId || "").replace(/^google_/, "")
                  )
                : undefined;
              const summaryName = isPostPg
                ? post.pageName || post.authorName
                : livePostUser?.name || post.authorName;
              const summaryHandle = isPostPg
                ? post.pageHandle || post.authorHandle
                : livePostUser?.username
                ? `@${livePostUser.username.replace(/^@+/, "")}`
                : post.authorHandle;
              const summaryAvatar =
                (isPostPg ? post.pageAvatar : livePostUser?.avatar) ||
                post.authorAvatar ||
                "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80";
              return (
                <>
                  <img
                    src={summaryAvatar}
                    alt={summaryName}
                    className="w-9 h-9 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {summaryName}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {formatHandle(summaryHandle)}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        · {formatThreadsTime(post.createdAt)}
                      </span>
                    </div>
                    {post.content && (
                      <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed whitespace-pre-wrap break-words">
                        {post.content}
                      </p>
                    )}
                  </div>
                </>
              );
            })()}
              {post.imageUrl && (
                <img
                  src={post.imageUrl}
                  alt="原文附圖"
                  onClick={() => setZoomedImageUrl(post.imageUrl || null)}
                  className="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0 cursor-pointer hover:opacity-90"
                />
              )}
            </div>
          </div>

          {/* Threaded Comments List */}
          {threadGroups.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <MessageCircle className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-bold text-slate-500 dark:text-slate-400">尚無留言</p>
              <p className="text-xs text-slate-400 dark:text-slate-500">
                成為第一個發表想法的人吧！
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {threadGroups.map(({ root, replies }) => (
                <div key={root.id} className="space-y-0">
                  {renderCommentCard(root, {
                    parentComment: null,
                    depth: 0,
                    replyCount: replies.length,
                  })}

                  {replies.length > 0 && (
                    <div className="ml-5 sm:ml-7 pl-4 sm:pl-5 border-l-2 border-emerald-200/90 dark:border-emerald-700/80 space-y-2.5 pt-2.5 pb-1">
                      {replies.map(({ comment, parentComment, depth }) => (
                        <div key={comment.id}>
                          {renderCommentCard(comment, { parentComment, depth })}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Sticky Composer Bar */}
      <footer className="shrink-0 bg-white dark:bg-slate-900 border-t border-slate-200/90 dark:border-slate-800 px-3 sm:px-6 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="max-w-2xl mx-auto space-y-2 relative">
          {/* Mention Popup */}
          {showMentionPopup && (
            <MentionPopup
              users={allUsers}
              currentUser={viewerUser}
              query={mentionQuery}
              onSelectUser={handleSelectMentionUser}
              onClose={() => setShowMentionPopup(false)}
            />
          )}

          {/* Replying Banner */}
          {replyingToComment && (
            <div className="px-3 py-1.5 bg-emerald-50 rounded-xl border border-emerald-200/80 flex items-center justify-between text-xs text-emerald-800">
              <span className="flex items-center gap-1.5 truncate">
                <CornerDownRight className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="truncate">
                  正在回覆 <strong>{replyingToComment.authorName}</strong> 的留言
                </span>
              </span>
              <button
                type="button"
                onClick={() => setReplyingToComment(null)}
                className="text-emerald-600 hover:text-emerald-800 p-0.5 cursor-pointer shrink-0"
                title="取消回覆"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Upload Progress */}
          {isUploadingAttachment && uploadProgressText && (
            <div className="px-3 py-1.5 bg-blue-50 border border-blue-200/80 rounded-xl text-xs font-semibold text-blue-700 flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span className="truncate">{uploadProgressText}</span>
            </div>
          )}

          {/* Pending Attachments Preview Strip */}
          {pendingAttachments.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {pendingAttachments.map((att) => (
                <div
                  key={att.id}
                  className="relative shrink-0 rounded-xl border border-slate-200 bg-slate-50 overflow-hidden"
                >
                  {att.isImage ? (
                    <img
                      src={att.url}
                      alt={att.name}
                      className="w-16 h-16 object-cover"
                    />
                  ) : (
                    <div className="w-40 h-16 px-2.5 flex items-center gap-2">
                      <FileText className="w-5 h-5 text-slate-500 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-slate-800 truncate">
                          {att.name}
                        </div>
                        <div className="text-[10px] text-slate-400 tabular-nums">
                          {formatFileSize(att.size)}
                        </div>
                      </div>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRemovePendingAttachment(att.id)}
                    className="absolute top-1 right-1 bg-slate-900/75 hover:bg-rose-600 text-white p-0.5 rounded-full cursor-pointer transition-colors"
                    title="移除附件"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Input Form */}
          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              onChange={handleFileSelect}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploadingAttachment || pendingAttachments.length >= MAX_COMMENT_ATTACHMENTS}
              className="p-2.5 rounded-xl bg-slate-100 hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 disabled:opacity-40 transition-colors cursor-pointer shrink-0"
              title={`上傳檔案（上限 ${maxFileMb}MB${isPlusUser ? " · Plus" : "，升級 Plus 可達 5MB"}）`}
              aria-label="上傳附件"
            >
              <Paperclip className="w-4 h-4" />
            </button>

            <input
              ref={inputRef}
              type="text"
              value={newCommentText}
              onChange={handleCommentChange}
              onKeyUp={(e) => {
                const cursorPos = e.currentTarget.selectionStart || newCommentText.length;
                const trigger = checkMentionTrigger(newCommentText, cursorPos);
                if (trigger) {
                  setShowMentionPopup(true);
                  setMentionQuery(trigger.query);
                  setMentionIndex(trigger.matchIndex);
                } else {
                  setShowMentionPopup(false);
                }
              }}
              placeholder={
                replyingToComment
                  ? `回覆 ${replyingToComment.authorName}...`
                  : "發表你的看法...（@ 可標記好友或 AI）"
              }
              disabled={isSubmitting}
              className="flex-1 min-w-0 px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:bg-white dark:focus:bg-slate-800 disabled:opacity-60"
            />

            <button
              type="submit"
              disabled={
                (!newCommentText.trim() && pendingAttachments.length === 0) ||
                isSubmitting ||
                isUploadingAttachment
              }
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white font-bold text-xs sm:text-sm rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-xs shrink-0"
            >
              {isSubmitting ? (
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
      </footer>

      {/* Comment Share Options Modal */}
      {sharingComment && !shareCommentFriendsOpen && (
        <div
          className="fixed inset-0 z-[130] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSharingComment(null)}
        >
          <div
            className="bg-white w-full max-w-xs rounded-3xl p-5 shadow-2xl border border-slate-200 space-y-3 animate-scaleUp"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Share2 className="w-4 h-4 text-emerald-600" />
                <span>分享留言</span>
              </h3>
              <button
                type="button"
                onClick={() => setSharingComment(null)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => setShareCommentFriendsOpen(true)}
                className="w-full p-3 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-200 border border-slate-200/80 rounded-2xl text-left flex items-center gap-3 transition-colors cursor-pointer"
              >
                <div className="p-2 bg-indigo-100 text-indigo-700 rounded-xl">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">分享給好友</div>
                  <div className="text-[10px] text-slate-500">傳送到私訊聊天室給好友</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleCopyCommentLink(sharingComment)}
                className="w-full p-3 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-200 border border-slate-200/80 rounded-2xl text-left flex items-center gap-3 transition-colors cursor-pointer"
              >
                <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
                  <Copy className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">複製留言連結</div>
                  <div className="text-[10px] text-slate-500">僅複製純網址，不含多餘文字</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleSystemShareComment(sharingComment)}
                className="w-full p-3 bg-slate-50 hover:bg-blue-50 hover:border-blue-200 border border-slate-200/80 rounded-2xl text-left flex items-center gap-3 transition-colors cursor-pointer"
              >
                <div className="p-2 bg-blue-100 text-blue-700 rounded-xl">
                  <Link2 className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">使用系統分享</div>
                  <div className="text-[10px] text-slate-500">透過 LINE、IG 等其他 App 分享</div>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Share Comment to Friends Picker */}
      {sharingComment && shareCommentFriendsOpen && (
        <div
          className="fixed inset-0 z-[130] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => {
            setShareCommentFriendsOpen(false);
            setSharingComment(null);
          }}
        >
          <div
            className="bg-white w-full max-w-sm rounded-3xl p-5 shadow-2xl border border-slate-200 space-y-3 animate-scaleUp"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-indigo-600" />
                <span>選擇好友分享留言</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShareCommentFriendsOpen(false);
                  setSharingComment(null);
                }}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="max-h-64 overflow-y-auto space-y-2">
              {!currentUserObj?.friends || currentUserObj.friends.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-4">
                  尚無好友可供分享
                </p>
              ) : (
                allUsers
                  .filter((u) => currentUserObj.friends?.includes(u.id))
                  .map((friend) => (
                    <button
                      key={friend.id}
                      type="button"
                      onClick={() => handleSendCommentToFriend(friend, sharingComment)}
                      className="w-full p-3 bg-slate-50 hover:bg-indigo-50 border border-slate-200/80 rounded-2xl flex items-center justify-between cursor-pointer transition-colors text-left"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={
                            friend.avatar ||
                            "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80"
                          }
                          alt={friend.name}
                          className="w-10 h-10 rounded-xl object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <h4 className="text-xs font-bold text-slate-900 truncate">
                            {friend.name}
                          </h4>
                          <p className="text-[10px] text-slate-500 truncate">
                            @{friend.username}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-indigo-600 bg-indigo-100 px-3 py-1.5 rounded-xl shrink-0">
                        傳送
                      </span>
                    </button>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Lightbox for Comment Image Attachments */}
      {zoomedImageUrl && (
        <div
          className="fixed inset-0 z-[140] bg-slate-950/92 backdrop-blur-md flex items-center justify-center p-4 animate-fadeIn"
          onClick={() => setZoomedImageUrl(null)}
        >
          <button
            type="button"
            onClick={() => setZoomedImageUrl(null)}
            className="absolute top-4 right-4 text-white/85 hover:text-white bg-slate-800/70 p-2.5 rounded-full backdrop-blur-xs transition-colors cursor-pointer"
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
    </div>,
    document.body
  );
};
