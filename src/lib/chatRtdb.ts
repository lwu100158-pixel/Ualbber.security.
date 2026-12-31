import {
  ref,
  set,
  get,
  update,
  remove,
  onValue,
  onDisconnect,
  serverTimestamp,
  query,
  limitToLast,
  orderByChild,
} from "firebase/database";
import { auth, rtdb } from "../firebase";
import { ChatMessage } from "../types";

export const encodeRtdbKey = (raw: string): string =>
  String(raw || "")
    .trim()
    .replace(/[.#$\[\]/]/g, "_");

export const getChatRoomId = (userA: string, userB: string): string =>
  [encodeRtdbKey(userA), encodeRtdbKey(userB)].sort().join("__");

const stripUndefined = <T>(obj: T): T => JSON.parse(JSON.stringify(obj));

const isRtdbReady = (): boolean =>
  Boolean(rtdb && auth.currentUser && auth.currentUser.emailVerified);

const normalizeRtdbMessage = (id: string, raw: any): ChatMessage => ({
  id: raw?.id || id,
  senderId: String(raw?.senderId || ""),
  receiverId: String(raw?.receiverId || ""),
  content: String(raw?.content || ""),
  createdAt:
    typeof raw?.createdAt === "string"
      ? raw.createdAt
      : new Date(raw?.createdAt || Date.now()).toISOString(),
  isPinned: Boolean(raw?.isPinned),
  ...(raw?.pinnedBy ? { pinnedBy: raw.pinnedBy } : {}),
  isEdited: Boolean(raw?.isEdited),
  isDeleted: Boolean(raw?.isDeleted),
  ...(raw?.attachment ? { attachment: raw.attachment } : {}),
  ...(raw?.sharedPost ? { sharedPost: raw.sharedPost } : {}),
  ...(raw?.replyTo ? { replyTo: raw.replyTo } : {}),
});

/**
 * 將聊天訊息寫入 RTDB (`chats/{roomId}/messages/{msgId}`)
 * 並同步更新雙方好友列表的最後一則訊息摘要 (`user_chats/{uid}/{otherId}/lastMessage`)
 */
export const sendChatMessageRtdb = async (
  msg: ChatMessage,
  participantA: string,
  participantB: string
): Promise<void> => {
  if (!isRtdbReady()) return;

  const roomId = getChatRoomId(participantA, participantB);
  const cleanMsg = stripUndefined(msg);

  await set(
    ref(rtdb, `chats/${roomId}/messages/${encodeRtdbKey(msg.id)}`),
    cleanMsg
  );

  // 更新雙方的最近對話預覽索引（供好友列表預覽與即時推播提醒）
  const keyA = encodeRtdbKey(participantA);
  const keyB = encodeRtdbKey(participantB);
  const preview = stripUndefined({
    ...cleanMsg,
    roomId,
    updatedAt: cleanMsg.createdAt,
  });

  await Promise.all([
    set(ref(rtdb, `user_chats/${keyA}/${keyB}/lastMessage`), preview),
    set(ref(rtdb, `user_chats/${keyB}/${keyA}/lastMessage`), preview),
  ]);
};

/**
 * 更新 RTDB 內特定聊天訊息的欄位（釘選、編輯、收回），
 * 並可視需要同步更新好友預覽中的最後一則訊息（若恰好為最後一則）
 */
export const updateChatMessageRtdb = async (
  participantA: string,
  participantB: string,
  msgId: string,
  patch: Partial<ChatMessage>,
  alsoUpdatePreviewIfMatches = true
): Promise<void> => {
  if (!isRtdbReady()) return;

  const roomId = getChatRoomId(participantA, participantB);
  const cleanPatch = stripUndefined(patch);

  await update(
    ref(rtdb, `chats/${roomId}/messages/${encodeRtdbKey(msgId)}`),
    cleanPatch
  );

  if (alsoUpdatePreviewIfMatches) {
    const keyA = encodeRtdbKey(participantA);
    const keyB = encodeRtdbKey(participantB);
    await Promise.all([
      get(ref(rtdb, `user_chats/${keyA}/${keyB}/lastMessage`))
        .then((snap) => {
          if (snap.exists() && snap.val()?.id === msgId) {
            return update(ref(rtdb, `user_chats/${keyA}/${keyB}/lastMessage`), cleanPatch);
          }
        })
        .catch(() => {}),
      get(ref(rtdb, `user_chats/${keyB}/${keyA}/lastMessage`))
        .then((snap) => {
          if (snap.exists() && snap.val()?.id === msgId) {
            return update(ref(rtdb, `user_chats/${keyB}/${keyA}/lastMessage`), cleanPatch);
          }
        })
        .catch(() => {}),
    ]);
  }
};

/**
 * 即時訂閱單一聊天室的訊息列表（RTDB）
 */
export const subscribeRoomMessagesRtdb = (
  participantA: string,
  participantB: string,
  onMessages: (msgs: ChatMessage[]) => void,
  onError?: (err: unknown) => void,
  maxMessages = 200
): (() => void) => {
  if (!isRtdbReady()) {
    return () => {};
  }

  const roomId = getChatRoomId(participantA, participantB);
  const messagesQuery = query(
    ref(rtdb, `chats/${roomId}/messages`),
    orderByChild("createdAt"),
    limitToLast(maxMessages)
  );

  return onValue(
    messagesQuery,
    (snapshot) => {
      const list: ChatMessage[] = [];
      snapshot.forEach((child) => {
        const val = child.val();
        if (val && child.key) {
          list.push(normalizeRtdbMessage(child.key, val));
        }
      });
      list.sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
      onMessages(list);
    },
    (err) => {
      if (onError) onError(err);
      else console.warn("RTDB room subscription error:", err);
    }
  );
};

/**
 * 即時訂閱目前使用者的所有好友最近一則訊息（用於好友清單預覽與新訊息推播提示）
 */
export const subscribeUserChatPreviewsRtdb = (
  userId: string,
  onPreviews: (previewsByOtherId: Record<string, ChatMessage>) => void,
  onError?: (err: unknown) => void
): (() => void) => {
  if (!isRtdbReady() || !userId) {
    return () => {};
  }

  const userChatsRef = ref(rtdb, `user_chats/${encodeRtdbKey(userId)}`);
  return onValue(
    userChatsRef,
    (snapshot) => {
      const previews: Record<string, ChatMessage> = {};
      snapshot.forEach((child) => {
        if (!child.key || child.key === "_status") return;
        const val = child.val();
        const last = val?.lastMessage;
        if (last) {
          const msg = normalizeRtdbMessage(last.id || child.key, last);
          const otherId =
            msg.senderId === userId
              ? msg.receiverId
              : msg.senderId !== "system"
              ? msg.senderId
              : child.key;
          if (otherId) {
            previews[otherId] = msg;
          }
        }
      });
      onPreviews(previews);
    },
    (err) => {
      if (onError) onError(err);
      else console.warn("RTDB user previews subscription error:", err);
    }
  );
};

export interface PresenceStatus {
  online: boolean;
  lastSeen?: number;
}

/**
 * 註冊目前使用者的即時在線狀態（支援多分頁連線與斷線自動轉離線）
 * 儲存在 user_chats/{uid}/_status 以相容現有 RTDB 規則
 */
export const registerUserPresenceRtdb = (
  userId: string,
  sessionId: string
): (() => void) => {
  if (!isRtdbReady() || !userId || !sessionId) {
    return () => {};
  }

  const key = encodeRtdbKey(userId);
  const safeSid = encodeRtdbKey(sessionId);
  const connRef = ref(rtdb, `user_chats/${key}/_status/connections/${safeSid}`);
  const lastSeenRef = ref(rtdb, `user_chats/${key}/_status/lastSeen`);
  const connectedRef = ref(rtdb, ".info/connected");

  const unsub = onValue(connectedRef, (snap) => {
    if (snap.val() !== true) return;
    onDisconnect(connRef).remove().catch(() => {});
    onDisconnect(lastSeenRef).set(serverTimestamp()).catch(() => {});
    set(connRef, true).catch(() => {});
    set(lastSeenRef, serverTimestamp()).catch(() => {});
  });

  const handleVisibility = () => {
    if (document.visibilityState === "visible" && isRtdbReady()) {
      set(connRef, true).catch(() => {});
      set(lastSeenRef, serverTimestamp()).catch(() => {});
    }
  };
  document.addEventListener("visibilitychange", handleVisibility);

  return () => {
    document.removeEventListener("visibilitychange", handleVisibility);
    unsub();
    if (isRtdbReady()) {
      remove(connRef).catch(() => {});
      set(lastSeenRef, serverTimestamp()).catch(() => {});
    }
  };
};

export const setUserOfflineRtdb = async (
  userId: string,
  sessionId: string
): Promise<void> => {
  if (!isRtdbReady() || !userId || !sessionId) return;
  const key = encodeRtdbKey(userId);
  const safeSid = encodeRtdbKey(sessionId);
  await Promise.allSettled([
    remove(ref(rtdb, `user_chats/${key}/_status/connections/${safeSid}`)),
    set(ref(rtdb, `user_chats/${key}/_status/lastSeen`), serverTimestamp()),
  ]);
};

export const subscribeUsersPresenceRtdb = (
  userIds: string[],
  onUpdate: (statusByUserId: Record<string, PresenceStatus>) => void
): (() => void) => {
  if (!isRtdbReady() || !userIds.length) {
    return () => {};
  }

  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  const statusMap: Record<string, PresenceStatus> = {};
  const unsubs: Array<() => void> = [];

  for (const uid of uniqueIds) {
    const statusRef = ref(rtdb, `user_chats/${encodeRtdbKey(uid)}/_status`);
    const unsub = onValue(
      statusRef,
      (snap) => {
        const val = snap.val();
        const connections = val?.connections;
        const isOnline = Boolean(
          connections &&
            typeof connections === "object" &&
            Object.values(connections).some((v) => v === true)
        );
        const lastSeen =
          typeof val?.lastSeen === "number" ? val.lastSeen : undefined;
        statusMap[uid] = { online: isOnline, lastSeen };
        onUpdate({ ...statusMap });
      },
      () => {
        statusMap[uid] = { online: false };
        onUpdate({ ...statusMap });
      }
    );
    unsubs.push(unsub);
  }

  return () => {
    unsubs.forEach((u) => u());
  };
};

// ===== Feedback Support Chat Channels (chats/feedback_{ownerUid}__{feedbackId}/messages) =====

export const getFeedbackChatRoomId = (feedbackId: string, ownerUserId?: string): string => {
  const safeOwner = encodeRtdbKey(ownerUserId || auth.currentUser?.uid || "guest");
  return `feedback_${safeOwner}__${encodeRtdbKey(feedbackId)}`;
};

const normalizeFeedbackChatMessage = (id: string, raw: any): ChatMessage => ({
  id: raw?.id || id,
  senderId: String(raw?.senderId || ""),
  receiverId: String(raw?.receiverId || ""),
  content: String(raw?.content || ""),
  createdAt:
    typeof raw?.createdAt === "string"
      ? raw.createdAt
      : new Date(raw?.createdAt || Date.now()).toISOString(),
  ...(raw?.attachment ? { attachment: raw.attachment } : {}),
  ...(raw?.replyTo ? { replyTo: raw.replyTo } : {}),
});

const getLocalFeedbackChatKey = (feedbackId: string) =>
  `ualbber_fb_chat_${feedbackId}`;

const readLocalFeedbackChat = (feedbackId: string): ChatMessage[] => {
  try {
    const raw = localStorage.getItem(getLocalFeedbackChatKey(feedbackId));
    return raw ? (JSON.parse(raw) as ChatMessage[]) : [];
  } catch {
    return [];
  }
};

const writeLocalFeedbackChat = (feedbackId: string, msgs: ChatMessage[]) => {
  try {
    localStorage.setItem(getLocalFeedbackChatKey(feedbackId), JSON.stringify(msgs));
  } catch {
    // ignore quota errors
  }
};

export const sendFeedbackChatMessageRtdb = async (
  feedbackId: string,
  ownerUserId: string,
  msg: ChatMessage
): Promise<void> => {
  const local = readLocalFeedbackChat(feedbackId);
  if (!local.some((m) => m.id === msg.id)) {
    writeLocalFeedbackChat(feedbackId, [...local, msg]);
  }
  if (!isRtdbReady()) return;

  const roomId = getFeedbackChatRoomId(feedbackId, ownerUserId);
  const cleanMsg = stripUndefined(msg);
  await set(
    ref(rtdb, `chats/${roomId}/messages/${encodeRtdbKey(msg.id)}`),
    cleanMsg
  );
};

export const initFeedbackChatChannelRtdb = async (params: {
  feedbackId: string;
  userId: string;
  userName: string;
  title: string;
  content: string;
  ticketNumber?: string;
}): Promise<string> => {
  const roomId = getFeedbackChatRoomId(params.feedbackId, params.userId);
  const now = Date.now();
  const ticketLabel = params.ticketNumber ? `（專案編號 ${params.ticketNumber}）` : "";

  const systemMsg: ChatMessage = {
    id: `fbsys_${now}`,
    senderId: "system",
    receiverId: params.userId,
    content: `已自動建立專屬客服聊天頻道${ticketLabel}！您可以隨時在此補充截圖或細節，管理員團隊收到後將直接在此與您對話。`,
    createdAt: new Date(now).toISOString(),
  };

  const userOpeningMsg: ChatMessage = {
    id: `fbusr_${now + 1}`,
    senderId: params.userId,
    receiverId: "admin",
    content: `【${params.title || "意見反饋"}】\n${params.content}`,
    createdAt: new Date(now + 100).toISOString(),
  };

  await sendFeedbackChatMessageRtdb(params.feedbackId, params.userId, systemMsg);
  await sendFeedbackChatMessageRtdb(params.feedbackId, params.userId, userOpeningMsg);
  return roomId;
};

export const subscribeFeedbackChatRtdb = (
  feedbackId: string,
  ownerUserId: string,
  onMessages: (msgs: ChatMessage[]) => void
): (() => void) => {
  const localMsgs = readLocalFeedbackChat(feedbackId);
  if (localMsgs.length > 0) {
    onMessages(
      [...localMsgs].sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      )
    );
  }

  if (!isRtdbReady()) {
    return () => {};
  }

  const roomId = getFeedbackChatRoomId(feedbackId, ownerUserId);
  const messagesQuery = query(
    ref(rtdb, `chats/${roomId}/messages`),
    orderByChild("createdAt"),
    limitToLast(200)
  );

  return onValue(
    messagesQuery,
    (snapshot) => {
      const list: ChatMessage[] = [];
      snapshot.forEach((child) => {
        const val = child.val();
        if (val && child.key) {
          list.push(normalizeFeedbackChatMessage(child.key, val));
        }
      });
      list.sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
      writeLocalFeedbackChat(feedbackId, list);
      onMessages(list);
    },
    (err) => {
      console.warn("RTDB feedback chat subscription error:", err);
    }
  );
};

