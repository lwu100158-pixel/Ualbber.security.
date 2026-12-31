import React, { useState, useEffect, useRef } from "react";
import { showToast } from "../lib/appDialog";
import {
  Menu,
  X,
  Plus,
  ArrowLeft,
  Search,
  Send,
  UserPlus,
  MessageSquare,
  Users,
  Clock,
  Sparkles,
  MoreVertical,
  Bell,
  Pin,
  Edit3,
  Trash2,
  Paperclip,
  Share2,
  Check,
  CornerDownRight,
  Megaphone,
  ArrowRight,
} from "lucide-react";
import { User, ChatMessage, ChatTheme, ChatRoomSettings, SharedPostSnippet } from "../types";
import { DEFAULT_THEMES } from "../lib/chatThemeTemplates";
import { resolveFriendUsers, checkIsFriend, checkIsGuest, checkIsAdmin, isDarkBgColor, sanitizeSafeUrl } from "../utils";
import { getThemeMode, resolveTheme, subscribeTheme } from "../lib/theme";
import { formatUploadLimitLabel, getPlanLimits, getResolvedAvatarFrame } from "../lib/planConfig";
import { TierBadge } from "./TierBadge";
import { ChatSettingsModal } from "./ChatSettingsModal";
import { ChatThemeMarketplaceModal } from "./ChatThemeMarketplaceModal";
import { ChatCustomStyleModal } from "./ChatCustomStyleModal";
import { ChatPushNotificationModal, PushPermissionEnableResult } from "./ChatPushNotificationModal";
import { playNotificationSound } from "../lib/audioChime";
import {
  deliverPushNotification,
  hasNotifiedChatMessage,
  isPushNotificationUserEnabled,
  markChatMessageNotified,
  requestPushNotificationPermission,
} from "../lib/pushNotification";
import {
  sendChatMessageRtdb,
  updateChatMessageRtdb,
  subscribeRoomMessagesRtdb,
  subscribeUserChatPreviewsRtdb,
  subscribeUsersPresenceRtdb,
  PresenceStatus,
} from "../lib/chatRtdb";
import { auth, rtdb } from "../firebase";
import { saveChatRoomThemeToFirestore, subscribeChatRoomTheme } from "../services/firestoreService";
import { MintProgressBlindsTransition } from "./MintProgressBlindsTransition";
import { uploadFileToStorage } from "../lib/storageUpload";

interface ChatSystemProps {
  currentUser: User;
  allUsers: User[];
  blockedUserIds?: string[];
  onToggleBlock?: (targetUserId: string) => void;
  onCloseChat: () => void;
  onViewUserProfile?: (userId: string) => void;
  onSelectPost?: (postId: string, openComments?: boolean) => void;
  onSendFriendRequest?: (userId: string) => void;
  onAcceptFriendRequest?: (senderId: string) => void;
  onRejectFriendRequest?: (senderId: string) => void;
}

export const ChatSystem: React.FC<ChatSystemProps> = ({
  currentUser,
  allUsers,
  blockedUserIds = [],
  onToggleBlock,
  onCloseChat,
  onViewUserProfile,
  onSelectPost,
  onSendFriendRequest,
  onAcceptFriendRequest,
  onRejectFriendRequest,
}) => {
  const [viewMode, setViewMode] = useState<"list" | "room" | "search">("list");
  const [selectedFriend, setSelectedFriend] = useState<User | null>(null);
  const [isSiteDark, setIsSiteDark] = useState<boolean>(
    () => resolveTheme(getThemeMode()) === "dark"
  );
  const [viewportBox, setViewportBox] = useState<{ height: number; offsetTop: number } | null>(
    () => {
      if (typeof window === "undefined" || !window.visualViewport) return null;
      return {
        height: window.visualViewport.height,
        offsetTop: window.visualViewport.offsetTop,
      };
    }
  );
  const messagesContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return subscribeTheme((_mode, resolved) => {
      setIsSiteDark(resolved === "dark");
    });
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !window.visualViewport) return;
    const vv = window.visualViewport;
    const syncViewport = () => {
      setViewportBox({
        height: vv.height,
        offsetTop: vv.offsetTop,
      });
      if (vv.offsetTop === 0 && window.scrollY !== 0) {
        window.scrollTo(0, 0);
      }
      requestAnimationFrame(() => {
        const container = messagesContainerRef.current;
        if (container) {
          container.scrollTop = container.scrollHeight;
        }
      });
    };
    syncViewport();
    vv.addEventListener("resize", syncViewport);
    vv.addEventListener("scroll", syncViewport);
    return () => {
      vv.removeEventListener("resize", syncViewport);
      vv.removeEventListener("scroll", syncViewport);
    };
  }, []);

  const [isRoomTransitionActive, setIsRoomTransitionActive] = useState(false);
  const [isRoomDataLoaded, setIsRoomDataLoaded] = useState(false);
  const [pendingFriend, setPendingFriend] = useState<User | null>(null);

  const handleEnterRoom = (friend: User) => {
    setPendingFriend(friend);
    setIsRoomDataLoaded(false);
    setIsRoomTransitionActive(true);

    setTimeout(() => {
      setIsRoomDataLoaded(true);
    }, 220);
  };

  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isMarketplaceModalOpen, setIsMarketplaceModalOpen] = useState(false);
  const [isCustomStyleModalOpen, setIsCustomStyleModalOpen] = useState(false);

  // Message editing, action dropdown, file upload, reply, share-to-friend modal state
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editContentInput, setEditContentInput] = useState("");
  const [activeMessageMenuId, setActiveMessageMenuId] = useState<string | null>(null);
  const [longPressTimerRef, setLongPressTimerRef] = useState<number | null>(null);
  const [replyingToMessage, setReplyingToMessage] = useState<ChatMessage | null>(null);

  // Share to friend modal state
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareItemContent, setShareItemContent] = useState("");
  const [shareItemAttachment, setShareItemAttachment] = useState<{
    name: string;
    url: string;
    type: string;
    size: number;
  } | null>(null);
  const [shareItemSharedPost, setShareItemSharedPost] = useState<SharedPostSnippet | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Automatically register Service Worker
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js")
        .then((reg) => {
          console.log("Service Worker registered successfully:", reg.scope);
        })
        .catch((err) => {
          console.warn("Service Worker registration failed:", err);
        });
    }
  }, []);

  const [isPushNotificationModalOpen, setIsPushNotificationModalOpen] = useState<boolean>(() => {
    try {
      const answered = localStorage.getItem("push_notification_prompt_answered");
      return answered !== "true";
    } catch {
      return true;
    }
  });

  const [inAppPushToast, setInAppPushToast] = useState<{ title: string; body: string } | null>(
    null
  );
  const inAppToastTimerRef = useRef<number | null>(null);

  const showInAppPushToast = (title: string, body: string) => {
    if (inAppToastTimerRef.current) {
      window.clearTimeout(inAppToastTimerRef.current);
    }
    setInAppPushToast({ title, body });
    inAppToastTimerRef.current = window.setTimeout(() => {
      setInAppPushToast(null);
      inAppToastTimerRef.current = null;
    }, 4500);
  };

  useEffect(() => {
    return () => {
      if (inAppToastTimerRef.current) {
        window.clearTimeout(inAppToastTimerRef.current);
      }
    };
  }, []);

  const handleEnablePushNotification = async (): Promise<PushPermissionEnableResult> => {
    const result = await requestPushNotificationPermission();

    if (result.permission === "granted") {
      localStorage.setItem("push_notification_enabled", "true");
      localStorage.setItem("push_notification_prompt_answered", "true");

      await deliverPushNotification(
        "訊息推播通知設定完成！",
        "當有好友發送訊息給您時，系統將即時發送推播通知。",
        currentUser.avatar || "/favicon.ico"
      );
      return { granted: true, permission: "granted", inIframe: result.inIframe };
    }

    return {
      granted: false,
      permission: result.permission,
      inIframe: result.inIframe,
      error: result.error,
    };
  };

  const handleEnableInAppOnlyNotification = () => {
    localStorage.setItem("push_notification_enabled", "true");
    localStorage.setItem("push_notification_prompt_answered", "true");
    setIsPushNotificationModalOpen(false);
    playNotificationSound();
    showInAppPushToast(
      "已啟用站內即時推播提醒",
      "收到好友新訊息時，將即時於畫面右上角顯示通知並播放提示音。"
    );
  };

  const handleDisablePushNotification = () => {
    localStorage.setItem("push_notification_enabled", "false");
    localStorage.setItem("push_notification_prompt_answered", "true");
    setIsPushNotificationModalOpen(false);
  };

  const [currentRoomSettings, setCurrentRoomSettings] = useState<ChatRoomSettings>({
    nickname: "",
    theme: DEFAULT_THEMES[0],
    members: [],
    defaultEmoji: "👍",
  });

  useEffect(() => {
    if (selectedFriend) {
      const key = `ualbber_chat_settings_${currentUser.id}_${selectedFriend.id}`;
      try {
        const saved = localStorage.getItem(key);
        if (saved) {
          const parsed = JSON.parse(saved);
          setCurrentRoomSettings({
            ...parsed,
            defaultEmoji: parsed.defaultEmoji || "👍",
          });
        } else {
          setCurrentRoomSettings({
            nickname: "",
            theme: DEFAULT_THEMES[0],
            members: [selectedFriend.id],
            defaultEmoji: "👍",
          });
        }
      } catch (e) {
        console.error("Error loading chat settings", e);
      }

      const roomId = [currentUser.id, selectedFriend.id].sort().join("_");
      const unsubscribe = subscribeChatRoomTheme(roomId, (remoteTheme) => {
        if (remoteTheme) {
          setCurrentRoomSettings((prev) => ({
            ...prev,
            theme: remoteTheme,
          }));
        }
      });

      return () => unsubscribe();
    }
  }, [selectedFriend?.id, currentUser.id]);

  const handleUpdateRoomSettings = (newSettings: Partial<ChatRoomSettings>) => {
    if (!selectedFriend) return;
    const updated = { ...currentRoomSettings, ...newSettings };
    setCurrentRoomSettings(updated);
    const key = `ualbber_chat_settings_${currentUser.id}_${selectedFriend.id}`;
    try {
      localStorage.setItem(key, JSON.stringify(updated));
    } catch (e) {
      console.error("Error saving chat settings", e);
      try {
        if (updated.theme?.backgroundImage) {
          const fallbackTheme = { ...updated.theme, backgroundImage: undefined };
          const fallbackUpdated = { ...updated, theme: fallbackTheme };
          localStorage.setItem(key, JSON.stringify(fallbackUpdated));
        }
      } catch (err2) {
        console.error("Fallback saving settings error:", err2);
      }
    }
  };

  const handleApplyTheme = async (theme: ChatTheme) => {
    if (!selectedFriend) return;
    handleUpdateRoomSettings({ theme });

    const roomId = [currentUser.id, selectedFriend.id].sort().join("_");
    await saveChatRoomThemeToFirestore(roomId, theme);

    const themeDisplayName = theme.name || (theme.isCustom ? "自訂模板" : "對話模板");
    const systemMsgContent = `${currentUser.name} 已將聊天室模板換為「${themeDisplayName}」`;

    const sysMsg: ChatMessage = {
      id: "sys_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5),
      senderId: "system",
      receiverId: selectedFriend.id,
      content: systemMsgContent,
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, sysMsg]);

    if (rtdb && auth.currentUser && auth.currentUser.emailVerified) {
      try {
        await sendChatMessageRtdb(sysMsg, currentUser.id, selectedFriend.id);
      } catch (err) {
        console.warn("Save theme system message RTDB error:", err);
      }
    }
  };

  const [searchQuery, setSearchQuery] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const [recentMessagesMap, setRecentMessagesMap] = useState<Record<string, ChatMessage>>({});
  const notifiedMsgIdsRef = useRef<Set<string>>(new Set());
  const hasSeededInitialNotifsRef = useRef<boolean>(false);

  const getLocalMessages = (myId: string, friendId: string): ChatMessage[] => {
    const key1 = `ualbber_chat_${myId}_${friendId}`;
    const key2 = `ualbber_chat_${friendId}_${myId}`;
    let list1: ChatMessage[] = [];
    let list2: ChatMessage[] = [];
    try {
      list1 = JSON.parse(localStorage.getItem(key1) || "[]");
    } catch (e) {}
    try {
      list2 = JSON.parse(localStorage.getItem(key2) || "[]");
    } catch (e) {}

    const combined = [...list1, ...list2];
    const seenIds = new Set<string>();
    const seenSigs = new Set<string>();
    const result: ChatMessage[] = [];

    combined.forEach((m) => {
      if (!m || !m.id) return;
      if (seenIds.has(m.id)) return;
      const timeMs = new Date(m.createdAt).getTime();
      const timeBucket = isNaN(timeMs) ? 0 : Math.floor(timeMs / 4000);
      const sig = `${m.senderId}_${m.receiverId}_${m.content}_${timeBucket}`;
      if (seenSigs.has(sig)) return;

      seenIds.add(m.id);
      seenSigs.add(sig);
      result.push(m);
    });

    return result.sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
  };

  const mergeMessages = (firestoreMsgs: ChatMessage[], localMsgs: ChatMessage[]): ChatMessage[] => {
    const result: ChatMessage[] = [];
    const seenIds = new Set<string>();
    const seenSigs = new Set<string>();

    const addMsg = (m: ChatMessage) => {
      if (!m || !m.id) return;
      if (seenIds.has(m.id)) return;

      const timeMs = new Date(m.createdAt).getTime();
      const timeBucket = isNaN(timeMs) ? 0 : Math.floor(timeMs / 4000);
      const sig = `${m.senderId}_${m.receiverId}_${m.content}_${timeBucket}`;

      if (seenSigs.has(sig)) return;

      seenIds.add(m.id);
      seenSigs.add(sig);
      result.push(m);
    };

    firestoreMsgs.forEach(addMsg);
    localMsgs.forEach(addMsg);

    return result.sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
  };

  useEffect(() => {
    if (selectedFriend) {
      const localMsgs = getLocalMessages(currentUser.id, selectedFriend.id);
      setMessages(localMsgs);
    }
  }, [selectedFriend?.id, currentUser.id]);

  // 訂閱所有好友最近對話預覽與新訊息即時通知（RTDB）
  useEffect(() => {
    if (!rtdb || !currentUser?.id || !auth.currentUser || !auth.currentUser.emailVerified) {
      return;
    }

    const unsubPreviews = subscribeUserChatPreviewsRtdb(
      currentUser.id,
      (rtdbPreviews) => {
        const map: Record<string, ChatMessage> = { ...rtdbPreviews };
        const isInitialSeed = !hasSeededInitialNotifsRef.current;

        Object.values(rtdbPreviews).forEach((msg) => {
          if (
            msg.receiverId === currentUser.id &&
            msg.senderId !== currentUser.id &&
            msg.senderId !== "system" &&
            !notifiedMsgIdsRef.current.has(msg.id) &&
            !hasNotifiedChatMessage(msg.id)
          ) {
            notifiedMsgIdsRef.current.add(msg.id);
            markChatMessageNotified(msg.id);
            if (!isInitialSeed) {
              try {
                const isEnabled = isPushNotificationUserEnabled();
                if (isEnabled) {
                  playNotificationSound();
                  const sender = allUsers.find((u) => u.id === msg.senderId);
                  const senderName = sender ? sender.name : "好友";
                  const title = `來自 ${senderName} 的新訊息`;
                  showInAppPushToast(title, msg.content);
                  void deliverPushNotification(title, msg.content, sender?.avatar || "/favicon.ico");
                }
              } catch (e) {
                console.warn("Push notification send error", e);
              }
            }
          }
        });
        hasSeededInitialNotifsRef.current = true;

        allUsers.forEach((u) => {
          if (u.id !== currentUser.id) {
            const localMsgs = getLocalMessages(currentUser.id, u.id);
            if (localMsgs.length > 0) {
              const lastLocal = localMsgs[localMsgs.length - 1];
              if (
                !map[u.id] ||
                new Date(lastLocal.createdAt).getTime() > new Date(map[u.id].createdAt).getTime()
              ) {
                map[u.id] = lastLocal;
              }
            }
          }
        });

        setRecentMessagesMap(map);
      },
      (err) => {
        console.warn("RTDB previews error:", err);
      }
    );

    return () => {
      unsubPreviews();
    };
  }, [currentUser.id, allUsers]);

  const isMsgInRoom = (m: ChatMessage, myId: string, friendId: string): boolean => {
    if (!m) return false;
    return (
      (m.senderId === myId && m.receiverId === friendId) ||
      (m.senderId === friendId && m.receiverId === myId) ||
      (m.senderId === "system" && (m.receiverId === friendId || m.receiverId === myId))
    );
  };

  // 訂閱目前開啟的聊天室對話（RTDB）
  useEffect(() => {
    if (!selectedFriend) return;
    if (!rtdb || !currentUser?.id || !auth.currentUser || !auth.currentUser.emailVerified) {
      const localMsgs = getLocalMessages(currentUser.id, selectedFriend.id);
      setMessages((prev) => {
        const sameRoomPrev = prev.filter((pm) =>
          isMsgInRoom(pm, currentUser.id, selectedFriend.id)
        );
        return mergeMessages(localMsgs, sameRoomPrev);
      });
      return;
    }

    const unsubRoom = subscribeRoomMessagesRtdb(
      currentUser.id,
      selectedFriend.id,
      (rtdbMsgs) => {
        const localMsgs = getLocalMessages(currentUser.id, selectedFriend.id);
        const remoteAndLocal = mergeMessages(rtdbMsgs, localMsgs);
        setMessages((prev) => {
          const sameRoomPrev = prev.filter((pm) =>
            isMsgInRoom(pm, currentUser.id, selectedFriend.id)
          );
          return mergeMessages(remoteAndLocal, sameRoomPrev);
        });
      },
      (error) => {
        console.warn("RTDB room messages error:", error);
        const localMsgs = getLocalMessages(currentUser.id, selectedFriend.id);
        setMessages((prev) => {
          const sameRoomPrev = prev.filter((pm) =>
            isMsgInRoom(pm, currentUser.id, selectedFriend.id)
          );
          return mergeMessages(localMsgs, sameRoomPrev);
        });
      }
    );

    return () => {
      unsubRoom();
    };
  }, [currentUser.id, selectedFriend?.id]);

  useEffect(() => {
    if (viewMode === "room") {
      const container = messagesContainerRef.current;
      if (container) {
        container.scrollTo({
          top: container.scrollHeight,
          behavior: "smooth",
        });
      }
    }
  }, [messages, viewMode]);

  const sendMessageContent = async (
    rawContent: string,
    attachment?: { name: string; url: string; type: string; size: number },
    sharedPost?: SharedPostSnippet,
    replyTo?: { id: string; senderName: string; content: string }
  ) => {
    const content = rawContent.trim();
    if (!content && !attachment && !sharedPost) return;
    if (!selectedFriend) return;

    const newMsg: ChatMessage = {
      id: "msg_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5),
      senderId: currentUser.id,
      receiverId: selectedFriend.id,
      content: content || (sharedPost ? "分享了一則貼文" : `[檔案: ${attachment?.name || "附件"}]`),
      createdAt: new Date().toISOString(),
      ...(attachment ? { attachment } : {}),
      ...(sharedPost ? { sharedPost } : {}),
      ...(replyTo ? { replyTo } : {}),
    };

    setMessages((prev) => [...prev, newMsg]);

    try {
      const key1 = `ualbber_chat_${currentUser.id}_${selectedFriend.id}`;
      const saved1 = JSON.parse(localStorage.getItem(key1) || "[]");
      const nextList = [...(Array.isArray(saved1) ? saved1 : []), newMsg];
      try {
        localStorage.setItem(key1, JSON.stringify(nextList));
      } catch {
        // QuotaExceededError fallback: strip heavy inline dataURLs from older messages & trim to latest 50
        const trimmed = nextList.slice(-50).map((m: ChatMessage, idx: number, arr: ChatMessage[]) => {
          if (idx < arr.length - 5 && m?.attachment?.url?.startsWith("data:")) {
            return { ...m, attachment: { ...m.attachment, url: "" } };
          }
          return m;
        });
        localStorage.setItem(key1, JSON.stringify(trimmed));
      }
    } catch (e) {
      console.warn("LocalStorage save error:", e);
    }

    try {
      if (rtdb && auth.currentUser && auth.currentUser.emailVerified) {
        await sendChatMessageRtdb(newMsg, currentUser.id, selectedFriend.id);
      }
    } catch (err) {
      console.warn("RTDB send message error:", err);
    }
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if ((!inputText.trim() && !replyingToMessage) || !selectedFriend) return;
    const textToSend = inputText;
    const currentReplyTo = replyingToMessage
      ? {
          id: replyingToMessage.id,
          senderName:
            replyingToMessage.senderId === currentUser.id
              ? currentUser.name
              : selectedFriend.name,
          content: replyingToMessage.content.slice(0, 100),
        }
      : undefined;

    setInputText("");
    setReplyingToMessage(null);
    await sendMessageContent(textToSend, undefined, undefined, currentReplyTo);
  };

  const handleTogglePinMessage = async (msg: ChatMessage) => {
    const newPinnedState = !msg.isPinned;
    const updated = messages.map((m) =>
      m.id === msg.id ? { ...m, isPinned: newPinnedState, pinnedBy: currentUser.name } : m
    );
    setMessages(updated);

    try {
      if (rtdb && auth.currentUser && auth.currentUser.emailVerified && selectedFriend) {
        await updateChatMessageRtdb(currentUser.id, selectedFriend.id, msg.id, {
          isPinned: newPinnedState,
          pinnedBy: currentUser.name,
        });
      }
    } catch (err) {
      console.warn("Pin message RTDB error:", err);
    }
  };

  const handleEditMessage = async (msgId: string, newContent: string) => {
    const clean = newContent.trim();
    if (!clean) return;
    const updated = messages.map((m) =>
      m.id === msgId ? { ...m, content: clean, isEdited: true } : m
    );
    setMessages(updated);
    setEditingMessageId(null);
    setEditContentInput("");

    try {
      if (rtdb && auth.currentUser && auth.currentUser.emailVerified && selectedFriend) {
        await updateChatMessageRtdb(currentUser.id, selectedFriend.id, msgId, {
          content: clean,
          isEdited: true,
        });
      }
    } catch (err) {
      console.warn("Edit message RTDB error:", err);
    }
  };

  const handleDeleteMessage = async (msgId: string) => {
    const updated = messages.map((m) =>
      m.id === msgId ? { ...m, isDeleted: true, content: "此訊息已被收回", isPinned: false } : m
    );
    setMessages(updated);
    setActiveMessageMenuId(null);

    try {
      if (rtdb && auth.currentUser && auth.currentUser.emailVerified && selectedFriend) {
        await updateChatMessageRtdb(currentUser.id, selectedFriend.id, msgId, {
          isDeleted: true,
          content: "此訊息已被收回",
          isPinned: false,
        });
      }
    } catch (err) {
      console.warn("Delete message RTDB error:", err);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedFriend) return;

    const limits = getPlanLimits(currentUser);
    const maxMb = limits.chatUploadLimitMb;
    const maxBytes = maxMb * 1024 * 1024;
    if (file.size > maxBytes) {
      showToast(
        `檔案大小超過 ${formatUploadLimitLabel(maxMb)} 限制（目前為 ${limits.name}），升級方案可解鎖更大容量。`,
        "warning"
      );
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    if (file.size > 400 * 1024) {
      try {
        const downloadUrl = await uploadFileToStorage(file, "chat/attachments");
        await sendMessageContent("", {
          name: file.name,
          url: downloadUrl,
          type: file.type || "application/octet-stream",
          size: file.size,
        });
      } catch (err: any) {
        showToast(err?.message || "檔案上傳至雲端失敗，請稍後再試。", "error");
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      await sendMessageContent("", {
        name: file.name,
        url: dataUrl,
        type: file.type || "application/octet-stream",
        size: file.size,
      });
      if (fileInputRef.current) fileInputRef.current.value = "";
    };
    reader.readAsDataURL(file);
  };

  const triggerBackToMainApp = () => {
    setIsDrawerOpen(false);
    onCloseChat();
  };

  const isUserBlocked = (userId: string) => {
    if (!userId) return false;
    if (blockedUserIds?.includes(userId)) return true;
    if (currentUser?.blockedUserIds?.includes(userId)) return true;
    const target = allUsers.find((u) => u.id === userId);
    if (target) {
      if (currentUser?.id && target.blockedUserIds?.includes(currentUser.id)) return true;
      if (target.isBanned || (target.bannedUntil && new Date(target.bannedUntil).getTime() > Date.now())) return true;
      if (target.isMuted && target.mutedUntil && new Date(target.mutedUntil).getTime() > Date.now()) return true;
    }
    return false;
  };

  const myFriendsList = resolveFriendUsers(currentUser.friends, allUsers);
  useEffect(() => {
    if (!selectedFriend) return;
    const stillExists = myFriendsList.some((f) => f.id === selectedFriend.id);
    if (!stillExists) {
      setSelectedFriend(null);
    }
  }, [myFriendsList, selectedFriend]);
  const [presenceMap, setPresenceMap] = useState<Record<string, PresenceStatus>>({});

  const friendIdsKey = myFriendsList
    .map((f) => f.id)
    .sort()
    .join(",");

  useEffect(() => {
    if (!friendIdsKey) {
      setPresenceMap({});
      return;
    }
    const ids = friendIdsKey.split(",").filter(Boolean);
    const unsub = subscribeUsersPresenceRtdb(ids, (nextMap) => {
      setPresenceMap(nextMap);
    });
    return () => unsub();
  }, [friendIdsKey]);

  const isFriendOnline = (friend: User): boolean => {
    if (!friend) return false;
    const idLower = (friend.id || "").toLowerCase();
    const unameLower = (friend.username || "").replace(/^@+/, "").toLowerCase();
    if (idLower === "ualbber_ai_bot" || unameLower === "ualbber.ai") {
      return true;
    }
    return Boolean(presenceMap[friend.id]?.online);
  };

  const getFriendPresenceLabel = (friend: User): string => {
    if (isFriendOnline(friend)) return "目前上線中";
    const lastSeen = presenceMap[friend.id]?.lastSeen;
    if (!lastSeen) return "離線";
    const diffMin = Math.floor((Date.now() - lastSeen) / 60000);
    if (diffMin < 1) return "剛剛上線";
    if (diffMin < 60) return `${diffMin} 分鐘前上線`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr} 小時前上線`;
    const diffDay = Math.floor(diffHr / 24);
    return `${diffDay} 天前上線`;
  };

  const getSuggestions = () => {
    const friendIds = currentUser.friends || [];
    const sentIds = currentUser.sentFriendRequests || [];
    const receivedIds = currentUser.receivedFriendRequests || [];

    const candidateUsers = allUsers.filter(
      (u) =>
        u.id !== currentUser.id &&
        !checkIsGuest(u) &&
        !checkIsFriend(currentUser, u.id) &&
        !sentIds.includes(u.id) &&
        !receivedIds.includes(u.id) &&
        !isUserBlocked(u.id)
    );

    return candidateUsers
      .map((u) => {
        const uFriends = u.friends || [];
        const mutuals = uFriends.filter((fid) =>
          friendIds.some((myFid) => String(myFid).toLowerCase() === String(fid).toLowerCase())
        );
        return { user: u, mutualCount: mutuals.length };
      })
      .filter((item) => item.mutualCount > 0)
      .sort((a, b) => b.mutualCount - a.mutualCount);
  };

  const pendingReceivedUsers = allUsers.filter(
    (u) =>
      !isUserBlocked(u.id) &&
      (currentUser.receivedFriendRequests || []).some(
        (reqId) => reqId === u.id || (u.username && reqId === u.username)
      )
  );

  return (
    <div
      className="fixed left-0 right-0 top-0 z-[60] bg-slate-50 dark:bg-[#0b1117] flex flex-col w-screen overflow-hidden text-slate-800 dark:text-slate-100 animate-fadeIn font-sans"
      style={
        viewportBox
          ? {
              top: `${viewportBox.offsetTop}px`,
              height: `${viewportBox.height}px`,
            }
          : { height: "100dvh" }
      }
    >
      {/* In-App Floating Push Notification Toast */}
      {inAppPushToast && (
        <div className="fixed top-4 right-4 z-[99995] max-w-xs sm:max-w-sm bg-slate-900 text-white p-3.5 rounded-2xl shadow-2xl border border-emerald-500/40 flex items-start gap-3 animate-fadeIn">
          <div className="p-2 bg-emerald-500 text-slate-950 rounded-xl shrink-0">
            <Bell className="w-4 h-4 fill-slate-950" />
          </div>
          <div className="min-w-0 flex-1 text-left">
            <h4 className="text-xs font-bold text-emerald-400 truncate">{inAppPushToast.title}</h4>
            <p className="text-xs text-slate-200 leading-relaxed line-clamp-2 mt-0.5">
              {inAppPushToast.body}
            </p>
          </div>
          <button
            onClick={() => setInAppPushToast(null)}
            className="text-slate-400 hover:text-white p-0.5 cursor-pointer shrink-0"
            aria-label="關閉通知"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Share to Friend Modal */}
      {shareModalOpen && (
        <div className="fixed inset-0 z-[99998] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Share2 className="w-4 h-4 text-emerald-600" />
                <span>選擇好友分享</span>
              </h3>
              <button
                onClick={() => setShareModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="max-h-64 overflow-y-auto space-y-2">
              {myFriendsList.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-4">尚無好友可供分享</p>
              ) : (
                myFriendsList.map((friend) => (
                  <div
                    key={friend.id}
                    onClick={async () => {
                      setShareModalOpen(false);
                      // Send to this friend directly
                      const newMsg: ChatMessage = {
                        id: "msg_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5),
                        senderId: currentUser.id,
                        receiverId: friend.id,
                        content: shareItemContent || (shareItemSharedPost ? "分享了一則貼文" : "[分享內容]"),
                        createdAt: new Date().toISOString(),
                        ...(shareItemAttachment ? { attachment: shareItemAttachment } : {}),
                        ...(shareItemSharedPost ? { sharedPost: shareItemSharedPost } : {}),
                      };

                      try {
                        const key1 = `ualbber_chat_${currentUser.id}_${friend.id}`;
                        const saved1 = JSON.parse(localStorage.getItem(key1) || "[]");
                        localStorage.setItem(key1, JSON.stringify([...saved1, newMsg]));

                        if (rtdb && auth.currentUser && auth.currentUser.emailVerified) {
                          await sendChatMessageRtdb(newMsg, currentUser.id, friend.id);
                        }
                      } catch (err) {
                        console.warn("Share to friend error:", err);
                      }

                      showToast(`已成功分享給 ${friend.name}！`, "success");
                    }}
                    className="p-3 bg-slate-50 hover:bg-emerald-50 border border-slate-200/80 rounded-2xl flex items-center justify-between cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <img
                        src={friend.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80"}
                        alt={friend.name}
                        className="w-10 h-10 rounded-xl object-cover"
                      />
                      <div>
                        <h4 className="text-xs font-bold text-slate-900">{friend.name}</h4>
                        <p className="text-[10px] text-slate-500">@{friend.username}</p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-emerald-600 bg-emerald-100 px-3 py-1.5 rounded-xl">
                      分享
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Drawer Overlay */}
      {isDrawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/30 backdrop-blur-xs transition-opacity"
          onClick={() => setIsDrawerOpen(false)}
        >
          <div
            className="absolute top-0 left-0 bottom-0 w-80 bg-white border-r border-slate-200/80 p-5 flex flex-col justify-between shadow-2xl animate-slideRight"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <button
                  onClick={() => {
                    setIsDrawerOpen(false);
                    setViewMode("search");
                  }}
                  className="p-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-2xl flex items-center gap-2 text-xs font-bold transition-all shadow-sm cursor-pointer active:scale-95"
                  title="搜尋與交友建議"
                >
                  <Plus className="w-4 h-4" />
                  <span>新增/交友建議</span>
                </button>

                <button
                  onClick={() => setIsDrawerOpen(false)}
                  className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="mt-6 space-y-4">
                <div className="p-4 bg-emerald-50/70 rounded-2xl border border-emerald-100/80 flex items-center gap-3">
                  <img
                    src={
                      currentUser.avatar ||
                      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80"
                    }
                    alt={currentUser.name}
                    className="w-12 h-12 rounded-xl object-cover ring-2 ring-emerald-400/60"
                  />
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">{currentUser.name}</h4>
                    <p className="text-xs text-slate-500">@{currentUser.username}</p>
                    <span className="text-[11px] text-emerald-700 font-semibold">
                      好友數：{myFriendsList.length} 人
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <button
                    onClick={() => {
                      setIsDrawerOpen(false);
                      setViewMode("list");
                    }}
                    className={`w-full p-3 rounded-xl text-xs font-bold text-left flex items-center gap-3 transition-colors cursor-pointer ${
                      viewMode === "list"
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200/80"
                        : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>對話訊息列表</span>
                  </button>

                  <button
                    onClick={() => {
                      setIsDrawerOpen(false);
                      setViewMode("search");
                    }}
                    className={`w-full p-3 rounded-xl text-xs font-bold text-left flex items-center gap-3 transition-colors cursor-pointer ${
                      viewMode === "search"
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200/80"
                        : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <Users className="w-4 h-4" />
                    <span>搜尋與交友建議</span>
                  </button>

                  <button
                    onClick={() => {
                      setIsDrawerOpen(false);
                      setIsPushNotificationModalOpen(true);
                    }}
                    className="w-full p-3 rounded-xl text-xs font-bold text-left flex items-center gap-3 text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-emerald-600" />
                    <span>訊息推播通知權限設定</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex justify-end">
              <button
                onClick={triggerBackToMainApp}
                className="px-4 py-2.5 bg-slate-100 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 text-slate-700 border border-slate-200 rounded-2xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer active:scale-95 shadow-xs"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>返回主頁面</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW MODE 1: Chat List & Overview */}
      {viewMode === "list" && (
        <div className="flex-1 flex flex-col bg-slate-50 dark:bg-[#0b1117] text-slate-800 dark:text-slate-100 overflow-hidden">
          <div className="p-4 bg-white border-b border-slate-200/80 flex items-center justify-between shrink-0 shadow-xs">
            <button
              onClick={() => setIsDrawerOpen(true)}
              className="p-2 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
              title="選單"
            >
              <Menu className="w-6 h-6" />
            </button>

            <div className="flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-emerald-600" />
              <h2 className="text-base font-bold text-slate-900 tracking-wide">私訊對話</h2>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsPushNotificationModalOpen(true)}
                className="p-2 rounded-xl text-slate-600 hover:bg-emerald-50 hover:text-emerald-600 transition-colors cursor-pointer"
                title="推播通知設定"
                aria-label="推播通知設定"
              >
                <Bell className="w-5 h-5" />
              </button>
              <button
                onClick={() => setViewMode("search")}
                className="p-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-600 border border-emerald-200/80 transition-colors cursor-pointer"
                title="搜尋與好友建議"
              >
                <Plus className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
            {myFriendsList.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400 space-y-3">
                <div className="p-4 bg-white rounded-full border border-slate-200 shadow-xs">
                  <Users className="w-8 h-8 text-emerald-500" />
                </div>
                <p className="text-sm font-bold text-slate-700">目前尚無聊天好友</p>
                <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
                  點擊右上角「+」即可尋找用戶或查看交友建議並發送訊息！
                </p>
                <button
                  onClick={() => setViewMode("search")}
                  className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs rounded-xl transition-all shadow-xs mt-2 cursor-pointer"
                >
                  探索交友建議
                </button>
              </div>
            ) : (
              myFriendsList.map((friend) => {
                const lastMsg = recentMessagesMap[friend.id];
                return (
                  <div
                    key={friend.id}
                    onClick={() => handleEnterRoom(friend)}
                    className="p-3.5 bg-white hover:bg-emerald-50/40 border border-slate-200/80 rounded-2xl flex items-center justify-between transition-all cursor-pointer group shadow-xs active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      <div className="relative shrink-0">
                        {(() => {
                          const fFrame = getResolvedAvatarFrame(friend);
                          const hasFrame = fFrame.id !== "default";
                          const avatarSrc =
                            friend.avatar ||
                            "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80";
                          return hasFrame ? (
                            <div className={`p-[2px] rounded-[18px] ${fFrame.ringClass}`}>
                              <img
                                src={avatarSrc}
                                alt={friend.name}
                                className="w-12 h-12 rounded-2xl object-cover ring-2 ring-white bg-white"
                              />
                            </div>
                          ) : (
                            <img
                              src={avatarSrc}
                              alt={friend.name}
                              className="w-12 h-12 rounded-2xl object-cover ring-2 ring-slate-100 group-hover:ring-emerald-400 transition-all"
                            />
                          );
                        })()}
                        {(() => {
                          const online = isFriendOnline(friend);
                          return (
                            <span
                              className={`absolute bottom-0 right-0 w-3 h-3 rounded-full ring-2 ring-white dark:ring-slate-900 transition-colors ${
                                online ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"
                              }`}
                              title={getFriendPresenceLabel(friend)}
                              aria-label={online ? "上線中" : "離線"}
                            />
                          );
                        })()}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-sm font-bold text-slate-900 truncate flex items-center gap-1.5 min-w-0">
                            <span className="truncate">{friend.name}</span>
                            <TierBadge user={friend} compact />
                          </h4>
                          {lastMsg && (
                            <span className="text-[10px] text-slate-400 shrink-0 font-medium">
                              {new Date(lastMsg.createdAt).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 truncate mt-0.5">
                          {lastMsg ? lastMsg.content : "點擊開始聊天..."}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* VIEW MODE 2: Dedicated Chat Room (專屬聊天室) */}
      {viewMode === "room" && selectedFriend && (() => {
        const rawTheme = currentRoomSettings.theme || DEFAULT_THEMES[0];
        const useDarkAdaptiveDefault =
          isSiteDark &&
          (!currentRoomSettings.theme ||
            (rawTheme.id === "default-mint" && !rawTheme.backgroundImage));
        const activeTheme: ChatTheme = useDarkAdaptiveDefault
          ? {
              ...rawTheme,
              senderBubbleBg: "#10b981",
              senderTextColor: "#ffffff",
              receiverBubbleBg: "#1a2532",
              receiverTextColor: "#f1f5f9",
              backgroundColor: "#0b1117",
              sendButtonBg: "#10b981",
              sendButtonIconColor: "#ffffff",
              headerBg: "#131c26",
              headerTextColor: "#f1f5f9",
              inputAreaBg: "#131c26",
              inputFieldBg: "#1d2a38",
              inputPlaceholderColor: "#64748b",
            }
          : rawTheme;

        const isHeaderDark = isDarkBgColor(activeTheme.headerBg);
        const isCanvasDark = isDarkBgColor(activeTheme.backgroundColor || "#f8fafc");
        const isInputAreaDark = isDarkBgColor(activeTheme.inputAreaBg);
        const isInputFieldDark = isDarkBgColor(activeTheme.inputFieldBg);

        const displayFriendName = currentRoomSettings.nickname || selectedFriend.name;
        const activeDefaultEmoji = currentRoomSettings.defaultEmoji?.trim() || "👍";
        const hasInputText = inputText.trim().length > 0;

        // Pinned messages list
        const pinnedMessages = messages.filter((m) => m.isPinned && !m.isDeleted);

        return (
          <div className="flex-1 flex flex-col text-slate-800 dark:text-slate-100 overflow-hidden relative">
            {/* Header: Back Button, Avatar, Name & Right 3-dots Menu */}
            <div
              className={`px-4 py-3 border-b flex items-center justify-between shrink-0 z-10 shadow-xs transition-colors ${
                isHeaderDark ? "border-slate-700/60" : "border-slate-200/60"
              }`}
              style={{
                backgroundColor: activeTheme.headerBg,
                color: activeTheme.headerTextColor,
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <button
                  onClick={() => setViewMode("list")}
                  className={`p-1.5 rounded-xl transition-colors cursor-pointer ${
                    isHeaderDark ? "hover:bg-white/10" : "hover:bg-black/10"
                  }`}
                  title="返回對話列表"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>

                <div
                  onClick={() => onViewUserProfile?.(selectedFriend.id)}
                  className="flex items-center gap-2.5 cursor-pointer hover:opacity-80 transition-opacity min-w-0"
                >
                    <div className="relative shrink-0">
                      {(() => {
                        const sFrame = getResolvedAvatarFrame(selectedFriend);
                        const hasFrame = sFrame.id !== "default";
                        const avatarSrc =
                          selectedFriend.avatar ||
                          "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80";
                        return hasFrame ? (
                          <div className={`p-[2px] rounded-[14px] ${sFrame.ringClass}`}>
                            <img
                              src={avatarSrc}
                              alt={selectedFriend.name}
                              className="w-10 h-10 rounded-xl object-cover ring-1 ring-white bg-white"
                            />
                          </div>
                        ) : (
                          <img
                            src={avatarSrc}
                            alt={selectedFriend.name}
                            className="w-10 h-10 rounded-xl object-cover ring-2 ring-emerald-300"
                          />
                        );
                      })()}
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-white dark:ring-slate-900 ${
                          isFriendOnline(selectedFriend)
                            ? "bg-emerald-500"
                            : "bg-slate-300 dark:bg-slate-600"
                        }`}
                        title={getFriendPresenceLabel(selectedFriend)}
                      />
                    </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold truncate flex items-center gap-1.5 min-w-0">
                      <span className="truncate">{displayFriendName}</span>
                      <TierBadge user={selectedFriend} compact />
                      {currentRoomSettings.nickname && (
                        <span className="text-[10px] opacity-70 font-normal ml-1">
                          ({selectedFriend.name})
                        </span>
                      )}
                    </h3>
                    <p className="text-[10px] opacity-80 font-semibold flex items-center gap-1.5 truncate">
                      <span className="truncate">@{selectedFriend.username}</span>
                      <span>•</span>
                      <span className={isFriendOnline(selectedFriend) ? "text-emerald-400" : "opacity-75"}>
                        {getFriendPresenceLabel(selectedFriend)}
                      </span>
                    </p>
                  </div>
                </div>
              </div>

              <button
                onClick={() => setIsSettingsModalOpen(true)}
                className={`p-1.5 rounded-xl transition-colors cursor-pointer ${
                  isHeaderDark ? "hover:bg-white/10" : "hover:bg-black/10"
                }`}
                title="對話設定 (暱稱、對話風格、加入人員)"
              >
                <MoreVertical className="w-5 h-5" />
              </button>
            </div>

            {/* Pinned Messages Banner (Supports multiple pinned messages) */}
            {pinnedMessages.length > 0 && (
              <div className="bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-800/60 px-4 py-2 flex items-center gap-2 shrink-0 z-15 shadow-xs overflow-x-auto">
                <Pin className="w-4 h-4 text-amber-600 dark:text-amber-400 fill-amber-500 shrink-0" />
                <div className="flex items-center gap-3 overflow-x-auto flex-1 text-xs">
                  {pinnedMessages.map((pMsg) => (
                    <div
                      key={pMsg.id}
                      onClick={() => {
                        const el = document.getElementById(`chat-msg-${pMsg.id}`);
                        const container = messagesContainerRef.current;
                        if (el && container) {
                          const offsetTop =
                            el.offsetTop - container.clientHeight / 2 + el.clientHeight / 2;
                          container.scrollTo({
                            top: Math.max(0, offsetTop),
                            behavior: "smooth",
                          });
                          el.classList.add("ring-4", "ring-amber-400");
                          setTimeout(() => el.classList.remove("ring-4", "ring-amber-400"), 1800);
                        }
                      }}
                      className="bg-white/90 dark:bg-slate-900/90 border border-amber-200 dark:border-amber-700/60 rounded-xl px-3 py-1 flex items-center gap-2 shadow-2xs shrink-0 cursor-pointer hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors"
                    >
                      <span className="font-bold text-amber-800 dark:text-amber-300 truncate max-w-[160px]">
                        {pMsg.content}
                      </span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleTogglePinMessage(pMsg);
                        }}
                        className="text-amber-500 hover:text-amber-700 dark:text-amber-400 dark:hover:text-amber-200"
                        title="取消釘選"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Messages Feed */}
            <div
              ref={messagesContainerRef}
              className="flex-1 overflow-y-auto p-4 space-y-3 transition-colors relative"
              style={{
                backgroundColor: activeTheme.backgroundColor || (isSiteDark ? "#0b1117" : "#f8fafc"),
                backgroundImage: activeTheme.backgroundImage ? `url(${activeTheme.backgroundImage})` : undefined,
                backgroundSize: "cover",
                backgroundPosition: "center",
              }}
            >
              {messages.length === 0 ? (
                <div className="min-h-full flex items-center justify-center py-6">
                  <div
                    className={`flex flex-col items-center justify-center text-xs space-y-2.5 backdrop-blur-xs px-6 py-5 rounded-3xl max-w-xs w-full mx-auto shadow-xs border ${
                      isCanvasDark || isSiteDark
                        ? "bg-[#131c26]/90 border-slate-700/70 text-slate-300"
                        : "bg-white/85 border-slate-200/70 text-slate-500"
                    }`}
                  >
                    <Sparkles className="w-6 h-6 text-emerald-500" />
                    <p className="text-center font-medium leading-relaxed">
                      這是一段新對話的開始，快發送第一條訊息吧！
                    </p>
                  </div>
                </div>
              ) : (
                messages.map((msg) => {
                  const isMe = msg.senderId === currentUser.id;
                  const isSystemMsg = msg.senderId === "system" || msg.content.startsWith("📢");
                  const cleanSystemText = msg.content.replace(/^📢\s*/, "");

                  if (isSystemMsg) {
                    return (
                      <div key={msg.id} className="flex justify-center my-3">
                        <span className="px-3.5 py-1.5 bg-slate-900/70 text-white text-[11px] font-semibold rounded-full shadow-md backdrop-blur-md border border-white/20 inline-flex items-center gap-1.5">
                          <Megaphone className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                          <span>{cleanSystemText}</span>
                        </span>
                      </div>
                    );
                  }

                  if (msg.isDeleted) {
                    return (
                      <div key={msg.id} className="flex justify-center my-2">
                        <span className="px-3 py-1 bg-slate-200/80 dark:bg-slate-800/90 text-slate-500 dark:text-slate-400 text-[11px] rounded-xl font-medium shadow-2xs">
                          {isMe ? "你已收回一則訊息" : `${displayFriendName} 已收回一則訊息`}
                        </span>
                      </div>
                    );
                  }

                  const isEditing = editingMessageId === msg.id;

                  const isMenuOpen = activeMessageMenuId === msg.id;
                  const menuButton = (
                    <div className="relative shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveMessageMenuId(isMenuOpen ? null : msg.id);
                        }}
                        aria-label="訊息選項"
                        title="訊息選項"
                        className={`w-7 h-7 rounded-full flex items-center justify-center transition-all cursor-pointer border border-black/5 dark:border-white/10 shadow-2xs ${
                          isMenuOpen
                            ? "opacity-100 bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-white"
                            : "opacity-55 sm:opacity-60 group-hover:opacity-100 focus:opacity-100 bg-white/85 dark:bg-slate-800/85 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white"
                        }`}
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>

                      {/* Dropdown Menu Overlay */}
                      {isMenuOpen && (
                        <div
                          className={`absolute top-full mt-1.5 ${
                            isMe ? "right-0" : "left-0"
                          } bg-white dark:bg-[#131c26] border border-slate-200 dark:border-slate-700 rounded-2xl p-2 shadow-xl z-50 flex flex-col gap-1 min-w-[144px] text-slate-800 dark:text-slate-100`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleTogglePinMessage(msg);
                              setActiveMessageMenuId(null);
                            }}
                            className="px-3 py-2 text-left text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl flex items-center gap-2 cursor-pointer"
                          >
                            <Pin className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                            <span>{msg.isPinned ? "取消釘選" : "釘選訊息"}</span>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveMessageMenuId(null);
                              setReplyingToMessage(msg);
                            }}
                            className="px-3 py-2 text-left text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl flex items-center gap-2 cursor-pointer"
                          >
                            <CornerDownRight className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                            <span>回覆訊息</span>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveMessageMenuId(null);
                              setShareItemContent(msg.content);
                              setShareItemAttachment(msg.attachment || null);
                              setShareItemSharedPost(msg.sharedPost || null);
                              setShareModalOpen(true);
                            }}
                            className="px-3 py-2 text-left text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl flex items-center gap-2 cursor-pointer"
                          >
                            <Share2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>分享給好友</span>
                          </button>

                          {isMe && (
                            <>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveMessageMenuId(null);
                                  setEditingMessageId(msg.id);
                                  setEditContentInput(msg.content);
                                }}
                                className="px-3 py-2 text-left text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl flex items-center gap-2 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                                <span>編輯訊息</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteMessage(msg.id);
                                }}
                                className="px-3 py-2 text-left text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400 rounded-xl flex items-center gap-2 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>刪除訊息</span>
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );

                  return (
                    <div
                      key={msg.id}
                      id={`chat-msg-${msg.id}`}
                      className={`flex items-center gap-1.5 ${
                        isMe ? "justify-end" : "justify-start"
                      } group relative ${isMenuOpen ? "z-40" : "z-0"}`}
                    >
                      {isMe && menuButton}

                      {/* Message Bubble Container */}
                      <div
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setActiveMessageMenuId(isMenuOpen ? null : msg.id);
                        }}
                        className={`max-w-[75%] px-4 py-2.5 rounded-2xl font-medium leading-relaxed break-words shadow-xs relative transition-all ${
                          /^[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F\u200D]{1,4}$/u.test(
                            msg.content.trim()
                          ) && !msg.attachment
                            ? "text-2xl leading-snug"
                            : "text-xs"
                        } ${isMe ? "rounded-br-none" : "rounded-bl-none"}`}
                        style={{
                          backgroundColor: isMe ? activeTheme.senderBubbleBg : activeTheme.receiverBubbleBg,
                          color: isMe ? activeTheme.senderTextColor : activeTheme.receiverTextColor,
                        }}
                      >

                        {/* Inline Editing or Content */}
                        {isEditing ? (
                          <div className="space-y-2 my-1 pr-6">
                            <textarea
                              value={editContentInput}
                              onChange={(e) => setEditContentInput(e.target.value)}
                              className="w-full p-2 bg-white dark:bg-[#182330] text-slate-900 dark:text-slate-100 rounded-xl text-xs outline-none border border-emerald-400"
                              rows={2}
                              autoFocus
                            />
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => setEditingMessageId(null)}
                                className="px-2.5 py-1 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-bold rounded-lg cursor-pointer"
                              >
                                取消
                              </button>
                              <button
                                onClick={() => handleEditMessage(msg.id, editContentInput)}
                                className="px-2.5 py-1 bg-emerald-600 text-white text-[10px] font-bold rounded-lg cursor-pointer"
                              >
                                儲存
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            {/* Reply to Preview */}
                            {msg.replyTo && (
                              <div className="mb-2 p-2 rounded-xl bg-black/10 border-l-2 border-indigo-400 text-[11px] select-none text-left">
                                <div className="font-bold flex items-center gap-1 opacity-80 text-[10px]">
                                  <CornerDownRight className="w-3 h-3" />
                                  <span>回覆 {msg.replyTo.senderName}</span>
                                </div>
                                <div className="truncate opacity-90 italic mt-0.5">{msg.replyTo.content}</div>
                              </div>
                            )}

                            {/* Shared Post Card Preview */}
                            {msg.sharedPost && (
                              <div className="mb-2 rounded-2xl overflow-hidden border border-black/10 dark:border-slate-700/70 bg-white dark:bg-[#131c26] text-slate-800 dark:text-slate-100 shadow-xs text-left max-w-sm">
                                <div className="p-2.5 bg-slate-50/90 dark:bg-[#182330] border-b border-slate-100 dark:border-slate-700/60 flex items-center justify-between gap-2">
                                  {(() => {
                                    const sharedUser =
                                      msg.sharedPost?.authorId
                                        ? allUsers.find(
                                            (u) =>
                                              u.id === msg.sharedPost?.authorId ||
                                              (u.id || "").replace(/^google_/, "") ===
                                                (msg.sharedPost?.authorId || "").replace(/^google_/, "")
                                          )
                                        : undefined;
                                    const sName = sharedUser?.name || msg.sharedPost!.authorName;
                                    const sHandle = sharedUser?.username
                                      ? `@${sharedUser.username.replace(/^@+/, "")}`
                                      : msg.sharedPost!.authorHandle;
                                    const sAvatar =
                                      sharedUser?.avatar ||
                                      msg.sharedPost!.authorAvatar ||
                                      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80";
                                    return (
                                      <div className="flex items-center gap-2 min-w-0">
                                        <img
                                          src={sAvatar}
                                          alt={sName}
                                          className="w-5 h-5 rounded-full object-cover shrink-0"
                                        />
                                        <div className="min-w-0 flex items-center gap-1">
                                          <span className="text-xs font-bold truncate text-slate-900 dark:text-slate-100">{sName}</span>
                                          {sHandle && (
                                            <span className="text-[10px] text-slate-400 truncate">{sHandle}</span>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })()}
                                  <span className="shrink-0 text-[10px] font-bold text-indigo-600 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded-full">
                                    貼文
                                  </span>
                                </div>

                                {msg.sharedPost.imageUrl && (
                                  <div className="max-h-40 overflow-hidden bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                                    <img
                                      src={msg.sharedPost.imageUrl}
                                      alt="貼文圖片"
                                      className="w-full max-h-40 object-cover"
                                    />
                                  </div>
                                )}

                                {msg.sharedPost.content && (
                                  <div className="p-2.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed line-clamp-3">
                                    {msg.sharedPost.content}
                                  </div>
                                )}

                                <div className="px-2.5 py-1.5 bg-slate-100 dark:bg-[#182330] border-t border-slate-200 dark:border-slate-700/60 flex items-center justify-between">
                                  <span className="text-[10px] text-slate-400">分享貼文</span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onSelectPost?.(
                                        msg.sharedPost!.id,
                                        msg.content === "分享了一則留言"
                                      )
                                    }
                                    className="px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] transition-colors cursor-pointer flex items-center gap-1 shadow-xs"
                                  >
                                    <span>查看原文</span>
                                    <ArrowRight className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            )}

                            {msg.attachment && (
                              <div className="mb-2">
                                {msg.attachment.type.startsWith("image/") ? (
                                  <img
                                    src={sanitizeSafeUrl(msg.attachment.url)}
                                    alt={msg.attachment.name}
                                    className="max-h-48 rounded-xl object-cover cursor-pointer"
                                    onClick={() => {
                                      const safe = sanitizeSafeUrl(msg.attachment?.url);
                                      if (safe) window.open(safe, "_blank", "noopener,noreferrer");
                                    }}
                                  />
                                ) : (
                                  <a
                                    href={sanitizeSafeUrl(msg.attachment.url, false) || "#"}
                                    download={msg.attachment.name}
                                    className="p-2.5 bg-black/10 rounded-xl flex items-center gap-2 text-xs font-bold underline truncate"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  >
                                    <Paperclip className="w-4 h-4 shrink-0" />
                                    <span className="truncate">{msg.attachment.name}</span>
                                  </a>
                                )}
                              </div>
                            )}

                            <div>{msg.content}</div>
                          </>
                        )}

                        {msg.isEdited && (
                          <div
                            className="text-[9px] mt-1 text-right opacity-70 italic"
                            style={{
                              color: isMe ? activeTheme.senderTextColor : activeTheme.receiverTextColor,
                            }}
                          >
                            (已編輯)
                          </div>
                        )}
                      </div>

                      {!isMe && menuButton}
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            <style>{`
              .chat-input-placeholder-${selectedFriend.id}::placeholder {
                color: ${activeTheme.inputPlaceholderColor || "#94a3b8"} !important;
                opacity: 0.85;
              }
            `}</style>

            {/* Blocked User Banner / Input */}
            {selectedFriend && blockedUserIds.includes(selectedFriend.id) ? (
              <div className="shrink-0 p-3 bg-slate-100 dark:bg-[#131c26] border-t border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 z-20">
                <span>已被您封鎖，無法發送訊息與對話</span>
                <button
                  onClick={() => onToggleBlock?.(selectedFriend.id)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer transition-colors"
                >
                  解除封鎖
                </button>
              </div>
            ) : (
              <>
                {/* Replying banner */}
                {replyingToMessage && (
                  <div className="shrink-0 px-4 py-2 bg-indigo-50/95 dark:bg-indigo-950/75 border-t border-indigo-100 dark:border-indigo-800/60 flex items-center justify-between text-xs text-indigo-900 dark:text-indigo-100 z-20 animate-fadeIn">
                    <div className="flex items-center gap-2 min-w-0">
                      <CornerDownRight className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      <span className="font-semibold text-indigo-700 dark:text-indigo-300 shrink-0">
                        回覆 {replyingToMessage.senderId === currentUser.id ? "自己" : displayFriendName}：
                      </span>
                      <span className="truncate text-indigo-950/80 dark:text-indigo-200/80">
                        {replyingToMessage.sharedPost ? `[貼文] ${replyingToMessage.sharedPost.content || ""}` : replyingToMessage.content}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyingToMessage(null)}
                      className="p-1 text-indigo-400 hover:text-indigo-700 dark:text-indigo-300 dark:hover:text-white cursor-pointer"
                      title="取消回覆"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
                <form
                  onSubmit={handleSendMessage}
                  className={`shrink-0 p-3 border-t flex items-center gap-2 z-20 ${
                    isInputAreaDark ? "border-slate-700/60" : "border-slate-200/60"
                  }`}
                  style={{ backgroundColor: activeTheme.inputAreaBg }}
                >
                  {/* File Upload Attachment Input (Limit 1MB) */}
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileUpload}
                    className="hidden"
                    accept="image/*,.pdf,.txt,.doc,.docx"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className={`p-2 rounded-xl transition-colors cursor-pointer shrink-0 ${
                      isInputAreaDark
                        ? "text-slate-300 hover:text-emerald-400 hover:bg-white/10"
                        : "text-slate-500 hover:text-emerald-600 hover:bg-black/5"
                    }`}
                    title={`上傳檔案或圖片 (限制 ${formatUploadLimitLabel(getPlanLimits(currentUser).chatUploadLimitMb)})`}
                  >
                    <Paperclip className="w-5 h-5" />
                  </button>

                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder={`對 ${displayFriendName} 輸入訊息...`}
                    className={`flex-1 px-4 py-2.5 rounded-xl text-[15px] sm:text-xs outline-none transition-colors chat-input-placeholder-${selectedFriend.id}`}
                    style={{
                      backgroundColor: activeTheme.inputFieldBg,
                      color: isInputFieldDark ? "#f8fafc" : "#0f172a",
                    }}
                  />
                  <button
                    type={hasInputText ? "submit" : "button"}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={
                      !hasInputText
                        ? () => {
                            void sendMessageContent(activeDefaultEmoji);
                          }
                        : undefined
                    }
                    title={hasInputText ? "發送訊息" : `發送預設表情 ${activeDefaultEmoji}`}
                    aria-label={hasInputText ? "發送訊息" : `發送預設表情 ${activeDefaultEmoji}`}
                    className="h-9 min-w-[40px] px-2.5 rounded-xl transition-all cursor-pointer shadow-xs active:scale-95 flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: activeTheme.sendButtonBg,
                      color: activeTheme.sendButtonIconColor || "#ffffff",
                    }}
                  >
                    {hasInputText ? (
                      <Send className="w-4 h-4" />
                    ) : (
                      <span className="text-lg leading-none select-none">{activeDefaultEmoji}</span>
                    )}
                  </button>
                </form>
              </>
            )}
          </div>
        );
      })()}

      {/* VIEW MODE 3: Search & Suggestions (搜尋與交友建議頁面) */}
      {viewMode === "search" && (
        <div className="flex-1 flex flex-col bg-slate-50 dark:bg-[#0b1117] text-slate-800 dark:text-slate-100 overflow-hidden">
          <div className="p-4 bg-white border-b border-slate-200 flex items-center gap-3 shrink-0 shadow-xs">
            <button
              onClick={() => setViewMode("list")}
              className="p-2 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
              title="返回聊天"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <div className="flex-1 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜尋姓名或帳號..."
                className="w-full pl-10 pr-4 py-2 bg-slate-100 border border-slate-200 focus:border-emerald-500 focus:bg-white rounded-xl text-xs text-slate-800 placeholder-slate-400 outline-none transition-colors"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-5">
            {!searchQuery.trim() ? (
              <>
                {pendingReceivedUsers.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-600">
                      <Clock className="w-4 h-4" />
                      <span>待回應的好友邀請 ({pendingReceivedUsers.length})</span>
                    </div>

                    <div className="space-y-2">
                      {pendingReceivedUsers.map((pUser) => (
                        <div
                          key={pUser.id}
                          className="p-3.5 bg-white border border-indigo-100 rounded-2xl flex items-center justify-between gap-3 shadow-xs"
                        >
                          <div
                            onClick={() => onViewUserProfile?.(pUser.id)}
                            className="flex items-center gap-3 min-w-0 cursor-pointer hover:opacity-80"
                          >
                            <img
                              src={
                                pUser.avatar ||
                                "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80"
                              }
                              alt={pUser.name}
                              className="w-11 h-11 rounded-xl object-cover ring-2 ring-indigo-200"
                            />
                            <div className="min-w-0">
                              <h4 className="text-xs font-bold text-slate-900 truncate">
                                {pUser.name}
                              </h4>
                              <p className="text-[10px] text-slate-500">@{pUser.username}</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              onClick={() => onAcceptFriendRequest?.(pUser.id)}
                              className="px-2.5 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-[11px] font-bold transition-all shadow-xs cursor-pointer"
                            >
                              同意
                            </button>
                            <button
                              onClick={() => onRejectFriendRequest?.(pUser.id)}
                              className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-[11px] font-bold transition-all cursor-pointer"
                            >
                              拒絕
                            </button>
                            <button
                              onClick={() => handleEnterRoom(pUser)}
                              className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 border border-indigo-200 rounded-xl text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer"
                            >
                              <MessageSquare className="w-3 h-3" />
                              <span>訊息</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                    <Sparkles className="w-4 h-4 text-emerald-500" />
                    <span>交友建議 (朋友的朋友)</span>
                  </div>

                  {getSuggestions().length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400 bg-white rounded-2xl border border-slate-200">
                      目前沒有新的交友建議
                    </div>
                  ) : (
                    getSuggestions().map(({ user: sugUser, mutualCount }) => {
                      const isFriend = checkIsFriend(currentUser, sugUser.id);
                      const isSent = currentUser.sentFriendRequests?.includes(sugUser.id);

                      return (
                        <div
                          key={sugUser.id}
                          className="p-3.5 bg-white border border-slate-200/80 rounded-2xl flex items-center justify-between gap-3 shadow-xs"
                        >
                          <div
                            onClick={() => onViewUserProfile?.(sugUser.id)}
                            className="flex items-center gap-3 min-w-0 cursor-pointer hover:opacity-80"
                          >
                            <img
                              src={
                                sugUser.avatar ||
                                "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80"
                              }
                              alt={sugUser.name}
                              className="w-11 h-11 rounded-xl object-cover ring-2 ring-slate-100"
                            />
                            <div className="min-w-0">
                              <h4 className="text-xs font-bold text-slate-900 truncate">
                                {sugUser.name}
                              </h4>
                              <p className="text-[10px] text-slate-500">
                                @{sugUser.username}
                                {mutualCount > 0 && (
                                  <span className="ml-1.5 text-emerald-600 font-semibold">
                                    • {mutualCount} 個共同好友
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {!isFriend && (
                              <>
                                {isSent ? (
                                  <span className="px-2.5 py-1.5 bg-amber-50 text-amber-700 border border-amber-200 rounded-xl text-[10px] font-bold">
                                    已邀請
                                  </span>
                                ) : (
                                  <button
                                    onClick={() => onSendFriendRequest?.(sugUser.id)}
                                    className="px-2.5 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-[11px] font-bold transition-all shadow-xs flex items-center gap-1 cursor-pointer"
                                  >
                                    <UserPlus className="w-3 h-3" />
                                    <span>加好友</span>
                                  </button>
                                )}
                              </>
                            )}

                            <button
                              onClick={() => handleEnterRoom(sugUser)}
                              className="px-2.5 py-1.5 bg-slate-100 hover:bg-emerald-50 text-emerald-600 border border-slate-200 rounded-xl text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer"
                            >
                              <MessageSquare className="w-3 h-3" />
                              <span>發訊息</span>
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            ) : (
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-500">搜尋結果</div>
                {allUsers
                  .filter(
                    (u) =>
                      u.id !== currentUser.id &&
                      !checkIsGuest(u) &&
                      !isUserBlocked(u.id) &&
                      (u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                        u.username.toLowerCase().includes(searchQuery.toLowerCase()))
                  )
                  .map((searchedUser) => {
                    const isFriend = checkIsFriend(currentUser, searchedUser.id);
                    const isSent = currentUser.sentFriendRequests?.includes(searchedUser.id);

                    return (
                      <div
                        key={searchedUser.id}
                        className="p-3.5 bg-white border border-slate-200/80 rounded-2xl flex items-center justify-between gap-3 shadow-xs"
                      >
                        <div
                          onClick={() => onViewUserProfile?.(searchedUser.id)}
                          className="flex items-center gap-3 min-w-0 cursor-pointer hover:opacity-80"
                        >
                          <img
                            src={
                              searchedUser.avatar ||
                              "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80"
                            }
                            alt={searchedUser.name}
                            className="w-11 h-11 rounded-xl object-cover ring-2 ring-slate-100"
                          />
                          <div className="min-w-0">
                            <h4 className="text-xs font-bold text-slate-900 truncate">
                              {searchedUser.name}
                            </h4>
                            <p className="text-[10px] text-slate-500">
                              @{searchedUser.username}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {!isFriend && !isSent && (
                            <button
                              onClick={() => onSendFriendRequest?.(searchedUser.id)}
                              className="px-2.5 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-[11px] font-bold transition-all shadow-xs cursor-pointer"
                            >
                              加為好友
                            </button>
                          )}
                          <button
                            onClick={() => handleEnterRoom(searchedUser)}
                            className="px-2.5 py-1.5 bg-slate-100 hover:bg-emerald-50 text-emerald-600 border border-slate-200 rounded-xl text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer"
                          >
                            <MessageSquare className="w-3 h-3" />
                            <span>發訊息</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </div>
      )}

      <MintProgressBlindsTransition
        isActive={isRoomTransitionActive}
        isLoaded={isRoomDataLoaded}
        onMidpoint={() => {
          if (pendingFriend) {
            setSelectedFriend(pendingFriend);
            setViewMode("room");
          }
        }}
        onComplete={() => {
          setIsRoomTransitionActive(false);
        }}
      />

      {selectedFriend && (
        <ChatSettingsModal
          isOpen={isSettingsModalOpen}
          onClose={() => setIsSettingsModalOpen(false)}
          targetUser={selectedFriend}
          allFriends={myFriendsList}
          currentSettings={currentRoomSettings}
          onSaveNickname={(nickname) => {
            handleUpdateRoomSettings({ nickname });
            setIsSettingsModalOpen(false);
          }}
          onSaveDefaultEmoji={(defaultEmoji) => {
            handleUpdateRoomSettings({ defaultEmoji });
            setIsSettingsModalOpen(false);
          }}
          onOpenCustomStyle={() => {
            setIsSettingsModalOpen(false);
            setIsCustomStyleModalOpen(true);
          }}
          onOpenMarketplace={() => {
            setIsSettingsModalOpen(false);
            setIsMarketplaceModalOpen(true);
          }}
          onUpdateMembers={(memberIds) => {
            handleUpdateRoomSettings({ members: memberIds });
            setIsSettingsModalOpen(false);
          }}
        />
      )}

      <ChatThemeMarketplaceModal
        isOpen={isMarketplaceModalOpen}
        onClose={() => setIsMarketplaceModalOpen(false)}
        currentThemeId={currentRoomSettings.theme?.id}
        isAdmin={checkIsAdmin(currentUser)}
        onApplyTheme={(theme) => {
          handleApplyTheme(theme);
        }}
      />

      <ChatCustomStyleModal
        isOpen={isCustomStyleModalOpen}
        onClose={() => setIsCustomStyleModalOpen(false)}
        initialTheme={currentRoomSettings.theme}
        onApplyTheme={(theme) => {
          handleApplyTheme(theme);
        }}
      />

      <ChatPushNotificationModal
        isOpen={isPushNotificationModalOpen}
        onClose={() => setIsPushNotificationModalOpen(false)}
        onEnablePermission={handleEnablePushNotification}
        onEnableInAppOnly={handleEnableInAppOnlyNotification}
        onDisablePermission={handleDisablePushNotification}
      />
    </div>
  );
};
