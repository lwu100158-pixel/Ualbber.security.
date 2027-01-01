import {
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  onSnapshot,
  updateDoc,
  deleteDoc,
  deleteField,
  arrayUnion,
  arrayRemove,
  increment,
  writeBatch,
  query,
  where,
  limit,
} from "firebase/firestore";
import { db, auth } from "../firebase";
import { Post, Comment, Notification, User, FeedbackItem, ChatTheme, FanPage, ReactionType, MembershipConfig, TermsConfig, PostDraft, PlanApplication } from "../types";
import { DEFAULT_TERMS_CONFIG, normalizeTermsConfig } from "../lib/termsDefaults";

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  return errInfo;
}

// Helper to remove undefined fields before writing to Firestore
const sanitizeForFirestore = <T>(data: T): T => {
  return JSON.parse(JSON.stringify(data));
};

const isFirebaseAuthenticated = (): boolean => {
  return Boolean(auth.currentUser && auth.currentUser.emailVerified);
};

// Sync Posts
export const fetchPostsFromFirestore = async (currentUserId?: string): Promise<Post[]> => {
  if (!isFirebaseAuthenticated()) return [];
  try {
    const postsCollection = collection(db, "posts");
    const postMap = new Map<string, Post>();

    const publicQuery = query(postsCollection, where("isPrivate", "==", false), limit(200));
    const publicSnap = await getDocs(publicQuery);
    publicSnap.forEach((docSnap) => {
      const p = docSnap.data() as Post;
      postMap.set(p.id || docSnap.id, p);
    });

    if (currentUserId) {
      const ownQuery = query(postsCollection, where("authorId", "==", currentUserId), limit(100));
      const ownSnap = await getDocs(ownQuery);
      ownSnap.forEach((docSnap) => {
        const p = docSnap.data() as Post;
        postMap.set(p.id || docSnap.id, p);
      });
    }

    const posts = Array.from(postMap.values());
    posts.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    return posts;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, "posts");
    return [];
  }
};

export const subscribePosts = (
  onUpdate: (posts: Post[]) => void,
  currentUserId?: string
) => {
  if (!isFirebaseAuthenticated()) {
    return () => {};
  }

  const postsCollection = collection(db, "posts");
  const publicMap = new Map<string, Post>();
  const ownMap = new Map<string, Post>();

  const emitMerged = () => {
    const merged = new Map<string, Post>();
    publicMap.forEach((v, k) => merged.set(k, v));
    ownMap.forEach((v, k) => merged.set(k, v));
    const posts = Array.from(merged.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    onUpdate(posts);
  };

  const publicQuery = query(postsCollection, where("isPrivate", "==", false), limit(200));
  const unsubPublic = onSnapshot(
    publicQuery,
    (snapshot) => {
      publicMap.clear();
      snapshot.forEach((docSnap) => {
        const p = docSnap.data() as Post;
        publicMap.set(p.id || docSnap.id, p);
      });
      emitMerged();
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, "posts");
      onUpdate([]);
    }
  );

  let unsubOwn: (() => void) | null = null;
  if (currentUserId) {
    const ownQuery = query(postsCollection, where("authorId", "==", currentUserId), limit(100));
    unsubOwn = onSnapshot(
      ownQuery,
      (snapshot) => {
        ownMap.clear();
        snapshot.forEach((docSnap) => {
          const p = docSnap.data() as Post;
          ownMap.set(p.id || docSnap.id, p);
        });
        emitMerged();
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, "posts");
      }
    );
  }

  return () => {
    unsubPublic();
    if (unsubOwn) unsubOwn();
  };
};

export const savePostToFirestore = async (post: Post) => {
  if (!isFirebaseAuthenticated()) return;
  try {
    const cleanPost = sanitizeForFirestore(post);
    await setDoc(doc(db, "posts", post.id), cleanPost, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `posts/${post.id}`);
  }
};

export const updatePostReactionsInFirestore = async (
  post: Post,
  likes: number,
  likedUserIds: string[],
  reactions: Record<string, ReactionType>
) => {
  if (!isFirebaseAuthenticated()) return;
  const postRef = doc(db, "posts", post.id);
  try {
    await updateDoc(postRef, {
      likes,
      likedUserIds,
      reactions,
      likedByMe: deleteField(),
      userReaction: deleteField(),
    });
  } catch (err: any) {
    if (err?.code === "not-found") {
      try {
        const cleanPost = sanitizeForFirestore({
          ...post,
          likes,
          likedUserIds,
          reactions,
        });
        delete (cleanPost as any).likedByMe;
        delete (cleanPost as any).userReaction;
        await setDoc(postRef, cleanPost);
        return;
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.WRITE, `posts/${post.id}`);
        return;
      }
    }
    handleFirestoreError(err, OperationType.UPDATE, `posts/${post.id}`);
  }
};

export const deletePostFromFirestore = async (postId: string) => {
  if (!isFirebaseAuthenticated()) return;
  try {
    await deleteDoc(doc(db, "posts", postId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `posts/${postId}`);
  }
};

// Sync Comments
export const subscribeComments = (onUpdate: (comments: Comment[]) => void) => {
  if (!isFirebaseAuthenticated()) {
    return () => {};
  }
  const commentsCollection = query(collection(db, "comments"), limit(300));
  return onSnapshot(
    commentsCollection,
    (snapshot) => {
      const commentMap = new Map<string, Comment>();
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as Comment;
        commentMap.set(docSnap.id, { ...data, id: docSnap.id });
      });
      const comments = Array.from(commentMap.values());
      comments.sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
      onUpdate(comments);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, "comments");
    }
  );
};

export const updatePostCommentsCountInFirestore = async (
  postId: string,
  commentsCount: number
) => {
  if (!isFirebaseAuthenticated() || !postId) return;
  try {
    await updateDoc(doc(db, "posts", postId), {
      commentsCount: Math.max(0, Math.floor(commentsCount)),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `posts/${postId}`);
  }
};

export const saveCommentToFirestore = async (comment: Comment) => {
  if (!isFirebaseAuthenticated()) return;
  try {
    const cleanComment = sanitizeForFirestore(comment);
    await setDoc(doc(db, "comments", comment.id), cleanComment, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `comments/${comment.id}`);
  }
};

export const updateCommentReactionsInFirestore = async (
  comment: Comment,
  likes: number,
  likedUserIds: string[],
  reactions: Record<string, ReactionType>
) => {
  if (!isFirebaseAuthenticated()) return;
  const commentRef = doc(db, "comments", comment.id);
  try {
    await updateDoc(commentRef, {
      likes,
      likedUserIds,
      reactions,
    });
  } catch (err: any) {
    if (err?.code === "not-found") {
      try {
        const cleanComment = sanitizeForFirestore({
          ...comment,
          likes,
          likedUserIds,
          reactions,
        });
        await setDoc(commentRef, cleanComment);
        return;
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.WRITE, `comments/${comment.id}`);
        return;
      }
    }
    handleFirestoreError(err, OperationType.UPDATE, `comments/${comment.id}`);
  }
};

export const deleteCommentFromFirestore = async (commentId: string) => {
  if (!isFirebaseAuthenticated()) return;
  try {
    await deleteDoc(doc(db, "comments", commentId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `comments/${commentId}`);
  }
};

// Sync Notifications
export const subscribeNotifications = (
  userId: string,
  onUpdate: (notifications: Notification[]) => void,
  isAdmin = false
) => {
  if (!isFirebaseAuthenticated() || !userId) {
    return () => {};
  }
  const notificationsBase = collection(db, "notifications");
  const targetUserIds = isAdmin
    ? Array.from(new Set([userId, "all", "admin", "u_admin_ualbber"]))
    : Array.from(new Set([userId, "all"]));

  const notificationsQuery = query(
    notificationsBase,
    where("userId", "in", targetUserIds),
    limit(150)
  );

  return onSnapshot(
    notificationsQuery,
    (snapshot) => {
      const notifications: Notification[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as Notification;
        const normalized: Notification = { ...data, id: docSnap.id };
        const isOwnOrBroadcast = normalized.userId === userId || normalized.userId === "all";
        const isAdminChannel =
          isAdmin &&
          (normalized.userId === "admin" || normalized.userId === "u_admin_ualbber") &&
          normalized.type !== "penalty_notice";
        if (isOwnOrBroadcast || isAdminChannel) {
          notifications.push(normalized);
        }
      });
      notifications.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      onUpdate(notifications);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, "notifications");
    }
  );
};

export const saveNotificationToFirestore = async (notification: Notification) => {
  if (!isFirebaseAuthenticated()) return;
  try {
    const cleanNotification = sanitizeForFirestore({
      ...notification,
      title: String(notification.title || "").slice(0, 200),
      message: String(notification.message || "").slice(0, 1000),
    });
    await setDoc(doc(db, "notifications", notification.id), cleanNotification, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `notifications/${notification.id}`);
  }
};

export const markAllNotificationsReadInFirestore = async (notifications: Notification[]) => {
  if (!isFirebaseAuthenticated()) return;
  const unread = notifications.filter((n) => !n.read && Boolean(n.id));
  if (unread.length === 0) return;

  const results = await Promise.allSettled(
    unread.map((notif) =>
      updateDoc(doc(db, "notifications", notif.id), { read: true })
    )
  );

  results.forEach((result, idx) => {
    if (result.status === "rejected") {
      const notif = unread[idx];
      handleFirestoreError(result.reason, OperationType.UPDATE, `notifications/${notif.id}`);
    }
  });
};

// Fields stored exclusively in users/{userId}/private/security (owner + admin read/write only)
const PRIVATE_USER_FIELDS = [
  "email",
  "birthDate",
  "securitySessions",
  "trustedDevices",
  "knownDeviceIds",
  "revokedSessionIds",
  "sessionRevokedBefore",
  "blockHistory",
  "muteReason",
  "mutedUntil",
  "banReason",
  "bannedUntil",
  "totpSecret",
  "email2faEnabled",
  "device2faEnabled",
  "loginAlertEnabled",
  "blockedUserIds",
  "personalization",
  "brandVoice",
  "autoReplyRules",
  "teamMembers",
] as const;

const ADMIN_ONLY_PENALTY_FIELDS = new Set<string>([
  "blockHistory",
  "muteReason",
  "mutedUntil",
  "banReason",
  "bannedUntil",
]);

const splitUserPublicAndPrivate = (user: User) => {
  const { password: _removedPassword, ...rest } = user as any;
  const cleanAll = sanitizeForFirestore(rest) as Record<string, any>;
  const publicData: Record<string, any> = {};
  const privateData: Record<string, any> = {};
  const privateKeySet = new Set<string>(PRIVATE_USER_FIELDS as unknown as string[]);

  Object.entries(cleanAll).forEach(([k, v]) => {
    if (privateKeySet.has(k)) {
      privateData[k] = v;
    } else {
      publicData[k] = v;
    }
  });

  // Explicitly clear private fields from public doc so legacy copies are scrubbed on save
  PRIVATE_USER_FIELDS.forEach((field) => {
    publicData[field] = deleteField();
  });

  if (!user.isMuted || user.muteReason === undefined) {
    privateData.muteReason = deleteField();
  }
  if (!user.isMuted || user.mutedUntil === undefined) {
    privateData.mutedUntil = deleteField();
  }
  if (!user.isBanned || user.banReason === undefined) {
    privateData.banReason = deleteField();
  }
  if (!user.isBanned || user.bannedUntil === undefined) {
    privateData.bannedUntil = deleteField();
  }

  return { publicData, privateData };
};

const isCurrentAuthUserId = (userId: string): boolean => {
  const uid = auth.currentUser?.uid;
  if (!uid || !userId) return false;
  return userId === uid || userId === `google_${uid}`;
};

const isCurrentAuthAdminEmail = (): boolean => {
  const email = (auth.currentUser?.email || "").toLowerCase();
  if (!auth.currentUser?.emailVerified || !email) return false;
  return [
    "lwu100158@gmail.com",
    "yifan.liu0808@gmail.com",
    "admin@happi.com",
    "admin@lifeora.com",
  ].includes(email);
};

// Sync User (splits public profile and private security doc)
export const saveUserToFirestore = async (user: User, isAdminWrite = false) => {
  if (!isFirebaseAuthenticated() || !user?.id) return;
  try {
    const { publicData, privateData } = splitUserPublicAndPrivate(user);
    const canWriteAdminPenalty = isAdminWrite || isCurrentAuthAdminEmail();
    const filteredPrivate: Record<string, any> = {};
    Object.entries(privateData).forEach(([k, v]) => {
      if (!canWriteAdminPenalty && ADMIN_ONLY_PENALTY_FIELDS.has(k)) {
        return;
      }
      filteredPrivate[k] = v;
    });

    await setDoc(doc(db, "users", user.id), publicData, { merge: true });

    if (Object.keys(filteredPrivate).length > 0 && (isCurrentAuthUserId(user.id) || canWriteAdminPenalty)) {
      await setDoc(doc(db, "users", user.id, "private", "security"), filteredPrivate, { merge: true });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.id}`);
  }
};

// Targeted minimal friend-list delta updates (so Firestore rules strictly verify self-UID only)
export const addFriendRequestToTargetUser = async (targetUserId: string, myUserId: string) => {
  if (!isFirebaseAuthenticated() || !targetUserId || !myUserId) return;
  try {
    await updateDoc(doc(db, "users", targetUserId), {
      receivedFriendRequests: arrayUnion(myUserId),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUserId}`);
  }
};

export const removeFriendRequestFromTargetUser = async (targetUserId: string, myUserId: string) => {
  if (!isFirebaseAuthenticated() || !targetUserId || !myUserId) return;
  try {
    await updateDoc(doc(db, "users", targetUserId), {
      receivedFriendRequests: arrayRemove(myUserId),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUserId}`);
  }
};

export const acceptFriendRequestOnSenderUser = async (senderUserId: string, myUserId: string) => {
  if (!isFirebaseAuthenticated() || !senderUserId || !myUserId) return;
  try {
    await updateDoc(doc(db, "users", senderUserId), {
      sentFriendRequests: arrayRemove(myUserId),
      friends: arrayUnion(myUserId),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${senderUserId}`);
  }
};

export const removeSelfFromTargetFriends = async (targetUserId: string, myUserId: string) => {
  if (!isFirebaseAuthenticated() || !targetUserId || !myUserId) return;
  try {
    await updateDoc(doc(db, "users", targetUserId), {
      friends: arrayRemove(myUserId),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUserId}`);
  }
};

export const removeFriendAtomic = async (myUserId: string, targetUserId: string) => {
  if (!isFirebaseAuthenticated() || !myUserId || !targetUserId) return;
  try {
    const myRef = doc(db, "users", myUserId);
    const targetRef = doc(db, "users", targetUserId);
    const batch = writeBatch(db);
    batch.update(myRef, { friends: arrayRemove(targetUserId) });

    let shouldUpdateTarget = targetUserId !== "ualbber_ai_bot" && targetUserId !== "ualbber.ai";
    if (shouldUpdateTarget) {
      try {
        const targetSnap = await getDoc(targetRef);
        shouldUpdateTarget = targetSnap.exists();
      } catch {
        // Proceed with batch update if read fails; fallback handles missing docs
      }
    }
    if (shouldUpdateTarget) {
      batch.update(targetRef, { friends: arrayRemove(myUserId) });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${myUserId}->removeFriend(${targetUserId})`);
    // Fallback to updating own doc so caller's unfriend persists even if target doc was deleted
    try {
      await updateDoc(doc(db, "users", myUserId), {
        friends: arrayRemove(targetUserId),
      });
    } catch {
      // ignore secondary error
    }
  }
};

export interface ReportTicket {
  id: string;
  reporterId: string;
  reporterName: string;
  targetUserId: string;
  targetUserName: string;
  targetUserHandle?: string;
  category: string;
  detailReason?: string;
  reportedContent?: string;
  reportedImageUrl?: string;
  isViolation?: boolean;
  suggestedPenaltyType?: string;
  suggestedPenaltyDays?: number;
  aiReason?: string;
  stage?: string;
  status: "pending" | "reviewed" | "resolved" | "dismissed";
  createdAt: string;
}

export const saveReportTicketToFirestore = async (ticket: ReportTicket) => {
  if (!isFirebaseAuthenticated() || !ticket?.id) return;
  try {
    await setDoc(doc(db, "reports", ticket.id), sanitizeForFirestore(ticket), { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `reports/${ticket.id}`);
  }
};

export const fetchUserFromFirestore = async (userId: string): Promise<User | null> => {
  if (!isFirebaseAuthenticated()) return null;
  try {
    const docRef = doc(db, "users", userId);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      const publicUser = docSnap.data() as User;
      if (isCurrentAuthUserId(userId) || isCurrentAuthAdminEmail()) {
        try {
          const privSnap = await getDoc(doc(db, "users", userId, "private", "security"));
          if (privSnap.exists()) {
            return { ...publicUser, ...(privSnap.data() as Partial<User>) };
          }
        } catch {
          // ignore if private doc doesn't exist yet or isn't readable
        }
      }
      return publicUser;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${userId}`);
  }
  return null;
};

export const fetchAllUsersFromFirestore = async (): Promise<User[]> => {
  if (!isFirebaseAuthenticated()) return [];
  try {
    const querySnapshot = await getDocs(query(collection(db, "users"), limit(300)));
    const users: User[] = [];
    querySnapshot.forEach((docSnap) => {
      users.push(docSnap.data() as User);
    });
    return users;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, "users");
    return [];
  }
};

export const subscribeAllUsers = (
  onUpdate: (users: User[]) => void,
  options?: { currentUserId?: string; isAdmin?: boolean }
) => {
  if (!isFirebaseAuthenticated()) {
    return () => {};
  }
  const currentUserId = options?.currentUserId || "";
  const isAdmin = Boolean(options?.isAdmin || isCurrentAuthAdminEmail());
  let latestPublicUsers: User[] = [];
  let ownPrivateData: Partial<User> | null = null;
  const adminPrivateCache = new Map<string, Partial<User>>();

  const emitMerged = () => {
    const merged = latestPublicUsers.map((u) => {
      if (u.id === currentUserId && ownPrivateData) {
        return { ...u, ...ownPrivateData };
      }
      if (isAdmin && adminPrivateCache.has(u.id)) {
        return { ...u, ...adminPrivateCache.get(u.id) };
      }
      return u;
    });
    onUpdate(merged);
  };

  let unsubOwnPrivate: (() => void) | null = null;
  if (currentUserId && (isCurrentAuthUserId(currentUserId) || isAdmin)) {
    unsubOwnPrivate = onSnapshot(
      doc(db, "users", currentUserId, "private", "security"),
      (privSnap) => {
        ownPrivateData = privSnap.exists() ? (privSnap.data() as Partial<User>) : null;
        if (latestPublicUsers.length > 0) emitMerged();
      },
      () => {
        // ignore if doc missing or permission denied
      }
    );
  }

  const usersCollection = query(collection(db, "users"), limit(300));
  const unsubPublic = onSnapshot(
    usersCollection,
    (snapshot) => {
      const users: User[] = [];
      snapshot.forEach((docSnap) => {
        users.push(docSnap.data() as User);
      });
      latestPublicUsers = users;
      emitMerged();

      if (isAdmin && users.length > 0) {
        const missingIds = users
          .map((u) => u.id)
          .filter((id) => id && id !== currentUserId && !adminPrivateCache.has(id));
        if (missingIds.length > 0) {
          void Promise.allSettled(
            missingIds.map(async (uid) => {
              const snap = await getDoc(doc(db, "users", uid, "private", "security"));
              if (snap.exists()) {
                adminPrivateCache.set(uid, snap.data() as Partial<User>);
              } else {
                adminPrivateCache.set(uid, {});
              }
            })
          ).then(() => {
            emitMerged();
          });
        }
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, "users");
      onUpdate([]);
    }
  );

  return () => {
    unsubPublic();
    if (unsubOwnPrivate) unsubOwnPrivate();
  };
};

export const deleteUserFromFirestore = async (userId: string) => {
  if (!isFirebaseAuthenticated()) return;
  try {
    await deleteDoc(doc(db, "users", userId, "private", "security")).catch(() => {});
    await deleteDoc(doc(db, "users", userId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${userId}`);
  }
};

export interface DeleteUserContentResult {
  deletedPostIds: string[];
  deletedCommentIds: string[];
  deletedPageIds: string[];
}

export const deleteUserContentFromFirestore = async (
  targetUser: User,
  knownPosts: Post[] = [],
  knownComments: Comment[] = [],
  knownPages: FanPage[] = []
): Promise<DeleteUserContentResult> => {
  const deletedPostIds = new Set<string>();
  const deletedCommentIds = new Set<string>();
  const deletedPageIds = new Set<string>();

  if (!isFirebaseAuthenticated() || !targetUser?.id) {
    return { deletedPostIds: [], deletedCommentIds: [], deletedPageIds: [] };
  }

  const candidateUserIds = new Set<string>();
  candidateUserIds.add(targetUser.id);
  const authUid = auth.currentUser?.uid;
  if (authUid) {
    candidateUserIds.add(authUid);
    candidateUserIds.add(`google_${authUid}`);
  }

  // 1. Collect owned fan pages
  for (const page of knownPages || []) {
    if (page?.id && candidateUserIds.has(page.ownerId)) {
      deletedPageIds.add(page.id);
    }
  }
  for (const uid of candidateUserIds) {
    try {
      const snap = await getDocs(query(collection(db, "pages"), where("ownerId", "==", uid)));
      snap.forEach((d) => deletedPageIds.add(d.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, "pages");
    }
  }

  // 2. Collect user's own posts and owned fan page posts
  for (const p of knownPosts || []) {
    if (!p?.id) continue;
    if (candidateUserIds.has(p.authorId) || (p.pageId && deletedPageIds.has(p.pageId))) {
      deletedPostIds.add(p.id);
    }
  }
  for (const uid of candidateUserIds) {
    try {
      const snap = await getDocs(query(collection(db, "posts"), where("authorId", "==", uid)));
      snap.forEach((d) => deletedPostIds.add(d.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, "posts");
    }
  }
  for (const pageId of deletedPageIds) {
    try {
      const snap = await getDocs(
        query(
          collection(db, "posts"),
          where("authorId", "==", pageId),
          where("isPrivate", "==", false)
        )
      );
      snap.forEach((d) => deletedPostIds.add(d.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, "posts");
    }
    try {
      const snap = await getDocs(
        query(
          collection(db, "posts"),
          where("pageId", "==", pageId),
          where("isPrivate", "==", false)
        )
      );
      snap.forEach((d) => deletedPostIds.add(d.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, "posts");
    }
  }

  // 3. Collect comments authored by this user and comments attached to deleted posts
  const cleanUsername = (targetUser.username || "").replace(/^@+/, "").trim();
  const isUniqueUsername =
    cleanUsername.length > 0 &&
    !["ualbber_member", "guest", "ualbber_guest"].includes(cleanUsername.toLowerCase());
  const lowerHandles = isUniqueUsername
    ? new Set([cleanUsername.toLowerCase(), `@${cleanUsername.toLowerCase()}`])
    : new Set<string>();

  const affectedPostIds = new Set<string>();
  const trackCommentDeletion = (commentId: string, postId?: string) => {
    deletedCommentIds.add(commentId);
    if (postId && !deletedPostIds.has(postId)) {
      affectedPostIds.add(postId);
    }
  };

  for (const c of knownComments || []) {
    if (!c?.id) continue;
    if (deletedPostIds.has(c.postId)) {
      deletedCommentIds.add(c.id);
      continue;
    }
    if (c.authorId && candidateUserIds.has(c.authorId)) {
      trackCommentDeletion(c.id, c.postId);
      continue;
    }
    if (isUniqueUsername && c.authorHandle && lowerHandles.has(c.authorHandle.trim().toLowerCase())) {
      trackCommentDeletion(c.id, c.postId);
    }
  }

  for (const uid of candidateUserIds) {
    try {
      const snap = await getDocs(query(collection(db, "comments"), where("authorId", "==", uid)));
      snap.forEach((d) => {
        const data = d.data() as Comment;
        trackCommentDeletion(d.id, data?.postId);
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, "comments");
    }
  }

  if (isUniqueUsername) {
    for (const handleVal of [`@${cleanUsername}`, cleanUsername]) {
      try {
        const snap = await getDocs(
          query(collection(db, "comments"), where("authorHandle", "==", handleVal))
        );
        snap.forEach((d) => {
          const data = d.data() as Comment;
          trackCommentDeletion(d.id, data?.postId);
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, "comments");
      }
    }
  }

  for (const postId of deletedPostIds) {
    try {
      const snap = await getDocs(query(collection(db, "comments"), where("postId", "==", postId)));
      snap.forEach((d) => deletedCommentIds.add(d.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, "comments");
    }
  }

  // 4. Delete collected comments, posts, and owned pages in parallel batches
  await Promise.allSettled(
    Array.from(deletedCommentIds).map(async (commentId) => {
      try {
        await deleteDoc(doc(db, "comments", commentId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `comments/${commentId}`);
      }
    })
  );

  await Promise.allSettled(
    Array.from(deletedPostIds).map(async (postId) => {
      try {
        await deleteDoc(doc(db, "posts", postId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `posts/${postId}`);
      }
    })
  );

  await Promise.allSettled(
    Array.from(deletedPageIds).map(async (pageId) => {
      try {
        await deleteDoc(doc(db, "pages", pageId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `pages/${pageId}`);
      }
    })
  );

  // 5. Delete notifications addressed to the user
  const notifIdsToDelete = new Set<string>();
  for (const uid of candidateUserIds) {
    try {
      const snap = await getDocs(query(collection(db, "notifications"), where("userId", "==", uid)));
      snap.forEach((d) => notifIdsToDelete.add(d.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, "notifications");
    }
  }
  await Promise.allSettled(
    Array.from(notifIdsToDelete).map(async (notifId) => {
      try {
        await deleteDoc(doc(db, "notifications", notifId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `notifications/${notifId}`);
      }
    })
  );

  // 6. Build ID/handle scrub matcher for remaining users, posts, comments, and fan pages
  const idsToScrub = new Set<string>();
  candidateUserIds.forEach((uid) => idsToScrub.add(uid.toLowerCase()));
  if (isUniqueUsername) {
    idsToScrub.add(cleanUsername.toLowerCase());
    idsToScrub.add(`@${cleanUsername.toLowerCase()}`);
  }
  const shouldScrub = (val: unknown) =>
    typeof val === "string" && idsToScrub.has(val.trim().toLowerCase());

  // 6a. Scrub deleted user reactions/likes from remaining comments
  const commentScrubTasks: Promise<void>[] = [];
  for (const c of knownComments || []) {
    if (!c?.id || deletedCommentIds.has(c.id) || deletedPostIds.has(c.postId)) continue;
    const origLiked = Array.isArray(c.likedUserIds) ? c.likedUserIds : [];
    const origReactions = c.reactions && typeof c.reactions === "object" ? c.reactions : {};
    const nextLiked = origLiked.filter((id) => !shouldScrub(id));
    const nextReactions: Record<string, ReactionType> = {};
    let reactionsChanged = false;
    Object.entries(origReactions).forEach(([k, v]) => {
      if (shouldScrub(k)) {
        reactionsChanged = true;
      } else {
        nextReactions[k] = v;
      }
    });
    if (nextLiked.length !== origLiked.length || reactionsChanged) {
      const nextLikes = Math.max(
        nextLiked.length,
        Object.keys(nextReactions).length
      );
      commentScrubTasks.push(
        updateDoc(doc(db, "comments", c.id), {
          likes: nextLikes,
          likedUserIds: nextLiked,
          reactions: nextReactions,
        }).catch((err) => {
          handleFirestoreError(err, OperationType.UPDATE, `comments/${c.id}`);
        })
      );
    }
  }
  await Promise.allSettled(commentScrubTasks);

  // 6b. Update commentsCount and scrub likes/saves/reactions/poll votes on remaining posts
  //     (Note: imageTaggedUserIds on other users' posts is restricted by Firestore rules to owners/admins,
  //      so UI components also filter deleted user IDs against live allUsers.)
  const postUpdateMap = new Map<string, Record<string, unknown>>();
  for (const p of knownPosts || []) {
    if (!p?.id || deletedPostIds.has(p.id)) continue;
    const updates: Record<string, unknown> = {};

    const origLiked = Array.isArray(p.likedUserIds) ? p.likedUserIds : [];
    const nextLiked = origLiked.filter((id) => !shouldScrub(id));
    const origSaved = Array.isArray(p.savedUserIds) ? p.savedUserIds : [];
    const nextSaved = origSaved.filter((id) => !shouldScrub(id));
    const origReactions = p.reactions && typeof p.reactions === "object" ? p.reactions : {};
    const nextReactions: Record<string, ReactionType> = {};
    let reactionsChanged = false;
    Object.entries(origReactions).forEach(([k, v]) => {
      if (shouldScrub(k)) {
        reactionsChanged = true;
      } else {
        nextReactions[k] = v;
      }
    });

    if (nextLiked.length !== origLiked.length || reactionsChanged) {
      updates.likedUserIds = nextLiked;
      updates.reactions = nextReactions;
      updates.likes = Math.max(nextLiked.length, Object.keys(nextReactions).length);
    }
    if (nextSaved.length !== origSaved.length) {
      updates.savedUserIds = nextSaved;
    }

    if (p.poll && Array.isArray(p.poll.options)) {
      let pollChanged = false;
      const nextOptions = p.poll.options.map((opt) => {
        const origVotes = Array.isArray(opt.votedUserIds) ? opt.votedUserIds : [];
        const nextVotes = origVotes.filter((id) => !shouldScrub(id));
        if (nextVotes.length !== origVotes.length) {
          pollChanged = true;
          return { ...opt, votedUserIds: nextVotes, votes: nextVotes.length };
        }
        return opt;
      });
      if (pollChanged) {
        updates.poll = { ...p.poll, options: nextOptions };
      }
    }

    if (Object.keys(updates).length > 0) {
      postUpdateMap.set(p.id, updates);
    }
  }

  for (const postId of affectedPostIds) {
    if (deletedPostIds.has(postId)) continue;
    try {
      const snap = await getDocs(query(collection(db, "comments"), where("postId", "==", postId)));
      let remainingCount = 0;
      snap.forEach((d) => {
        if (!deletedCommentIds.has(d.id)) remainingCount += 1;
      });
      const existing = postUpdateMap.get(postId) || {};
      existing.commentsCount = remainingCount;
      postUpdateMap.set(postId, existing);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, "comments");
    }
  }

  await Promise.allSettled(
    Array.from(postUpdateMap.entries()).map(([postId, updates]) =>
      updateDoc(doc(db, "posts", postId), updates).catch((err) => {
        handleFirestoreError(err, OperationType.UPDATE, `posts/${postId}`);
      })
    )
  );

  // 6c. Scrub deleted user from remaining fan pages' followers & checkIns
  const pageScrubTasks: Promise<void>[] = [];
  for (const pg of knownPages || []) {
    if (!pg?.id || deletedPageIds.has(pg.id)) continue;
    const origFollowers = Array.isArray(pg.followers) ? pg.followers : [];
    const nextFollowers = origFollowers.filter((f) => !shouldScrub(f?.userId));
    const origCheckIns = pg.checkIns && typeof pg.checkIns === "object" ? pg.checkIns : {};
    const nextCheckIns: Record<string, string[]> = {};
    let checkInsChanged = false;
    Object.entries(origCheckIns).forEach(([k, v]) => {
      if (shouldScrub(k)) {
        checkInsChanged = true;
      } else {
        nextCheckIns[k] = v;
      }
    });
    if (nextFollowers.length !== origFollowers.length || checkInsChanged) {
      pageScrubTasks.push(
        updateDoc(doc(db, "pages", pg.id), {
          followers: nextFollowers,
          followerCount: nextFollowers.length,
          checkIns: nextCheckIns,
          updatedAt: new Date().toISOString(),
        }).catch((err) => {
          handleFirestoreError(err, OperationType.UPDATE, `pages/${pg.id}`);
        })
      );
    }
  }
  await Promise.allSettled(pageScrubTasks);

  // 6d. Remove deleted user IDs/handles from other users' friends & friend requests lists
  try {
    const usersSnap = await getDocs(query(collection(db, "users"), limit(300)));
    const scrubTasks: Promise<void>[] = [];
    usersSnap.forEach((docSnap) => {
      const otherData = docSnap.data() as User;
      if (!docSnap.id || candidateUserIds.has(docSnap.id)) return;

      const origFriends = Array.isArray(otherData.friends) ? otherData.friends : [];
      const origSent = Array.isArray(otherData.sentFriendRequests) ? otherData.sentFriendRequests : [];
      const origRecv = Array.isArray(otherData.receivedFriendRequests) ? otherData.receivedFriendRequests : [];

      const nextFriends = origFriends.filter((id) => !shouldScrub(id));
      const nextSent = origSent.filter((id) => !shouldScrub(id));
      const nextRecv = origRecv.filter((id) => !shouldScrub(id));

      const changed =
        nextFriends.length !== origFriends.length ||
        nextSent.length !== origSent.length ||
        nextRecv.length !== origRecv.length;

      if (changed) {
        scrubTasks.push(
          updateDoc(doc(db, "users", docSnap.id), {
            friends: nextFriends,
            sentFriendRequests: nextSent,
            receivedFriendRequests: nextRecv,
          }).catch((err) => {
            handleFirestoreError(err, OperationType.UPDATE, `users/${docSnap.id}`);
          })
        );
      }
    });
    await Promise.allSettled(scrubTasks);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, "users");
  }

  return {
    deletedPostIds: Array.from(deletedPostIds),
    deletedCommentIds: Array.from(deletedCommentIds),
    deletedPageIds: Array.from(deletedPageIds),
  };
};

export const subscribeUser = (userId: string, onUpdate: (user: User) => void) => {
  if (!isFirebaseAuthenticated()) {
    return () => {};
  }
  let publicData: User | null = null;
  let privateData: Partial<User> | null = null;
  const emit = () => {
    if (publicData) {
      onUpdate({ ...publicData, ...(privateData || {}) });
    }
  };
  const unsubPublic = onSnapshot(
    doc(db, "users", userId),
    (docSnap) => {
      if (docSnap.exists()) {
        publicData = docSnap.data() as User;
        emit();
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, `users/${userId}`);
    }
  );
  let unsubPrivate: (() => void) | null = null;
  if (isCurrentAuthUserId(userId) || isCurrentAuthAdminEmail()) {
    unsubPrivate = onSnapshot(
      doc(db, "users", userId, "private", "security"),
      (privSnap) => {
        privateData = privSnap.exists() ? (privSnap.data() as Partial<User>) : null;
        emit();
      },
      () => {}
    );
  }
  return () => {
    unsubPublic();
    if (unsubPrivate) unsubPrivate();
  };
};

// Feedback Helpers
export const saveFeedbackToFirestore = async (feedback: FeedbackItem) => {
  if (!isFirebaseAuthenticated()) return;
  try {
    const docRef = doc(db, "feedbacks", feedback.id);
    await setDoc(docRef, sanitizeForFirestore(feedback), { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `feedbacks/${feedback.id}`);
  }
};

export const subscribeAllFeedback = (
  onUpdate: (feedbacks: FeedbackItem[]) => void,
  currentUserId?: string,
  isAdmin = false
) => {
  if (!isFirebaseAuthenticated()) {
    return () => {};
  }
  const feedbacksBase = collection(db, "feedbacks");
  const feedbacksQuery = isAdmin
    ? query(feedbacksBase, limit(200))
    : currentUserId
    ? query(feedbacksBase, where("userId", "==", currentUserId), limit(100))
    : null;

  if (!feedbacksQuery) {
    return () => {};
  }

  return onSnapshot(
    feedbacksQuery,
    (snapshot) => {
      const items: FeedbackItem[] = [];
      snapshot.forEach((docSnap) => {
        items.push(docSnap.data() as FeedbackItem);
      });
      items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onUpdate(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, "feedbacks");
    }
  );
};

export const deleteFeedbackFromFirestore = async (feedbackId: string) => {
  if (!isFirebaseAuthenticated()) return;
  try {
    await deleteDoc(doc(db, "feedbacks", feedbackId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `feedbacks/${feedbackId}`);
  }
};

// Chat Templates Helpers
export const saveChatTemplateToFirestore = async (theme: ChatTheme) => {
  if (!isFirebaseAuthenticated()) {
    throw new Error("請先登入已驗證的管理員帳號，才能將模板儲存到雲端。");
  }
  try {
    const cleanTheme = sanitizeForFirestore(theme);
    await setDoc(doc(db, "chat_templates", theme.id), cleanTheme, { merge: true });
  } catch (err) {
    const errInfo = handleFirestoreError(err, OperationType.WRITE, `chat_templates/${theme.id}`);
    throw new Error(errInfo.error || "寫入雲端模板資料庫失敗");
  }
};

export const subscribeChatTemplates = (onUpdate: (templates: ChatTheme[]) => void) => {
  if (!isFirebaseAuthenticated()) {
    return () => {};
  }
  const templatesCol = query(collection(db, "chat_templates"), limit(100));
  return onSnapshot(
    templatesCol,
    (snapshot) => {
      const templates: ChatTheme[] = [];
      snapshot.forEach((docSnap) => {
        templates.push(docSnap.data() as ChatTheme);
      });
      onUpdate(templates);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, "chat_templates");
    }
  );
};

export const deleteChatTemplateFromFirestore = async (templateId: string) => {
  if (!isFirebaseAuthenticated()) {
    throw new Error("請先登入已驗證的管理員帳號，才能從雲端刪除模板。");
  }
  try {
    await deleteDoc(doc(db, "chat_templates", templateId));
  } catch (err) {
    const errInfo = handleFirestoreError(err, OperationType.DELETE, `chat_templates/${templateId}`);
    throw new Error(errInfo.error || "從雲端刪除模板失敗");
  }
};

// Chat Room Theme Synchronizer
export const saveChatRoomThemeToFirestore = async (roomId: string, theme: ChatTheme) => {
  if (!isFirebaseAuthenticated()) return;
  try {
    const cleanTheme = sanitizeForFirestore(theme);
    await setDoc(doc(db, "chat_room_themes", roomId), { theme: cleanTheme, updatedAt: new Date().toISOString() }, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `chat_room_themes/${roomId}`);
  }
};

export const subscribeChatRoomTheme = (roomId: string, onUpdate: (theme: ChatTheme | null) => void) => {
  if (!isFirebaseAuthenticated()) {
    return () => {};
  }
  const roomDoc = doc(db, "chat_room_themes", roomId);
  return onSnapshot(
    roomDoc,
    (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data && data.theme) {
          onUpdate(data.theme as ChatTheme);
        } else {
          onUpdate(null);
        }
      } else {
        onUpdate(null);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, `chat_room_themes/${roomId}`);
    }
  );
};

// Fan Pages
export const fetchPagesFromFirestore = async (): Promise<FanPage[]> => {
  if (!isFirebaseAuthenticated()) return [];
  try {
    const pagesCollection = query(collection(db, "pages"), limit(150));
    const querySnapshot = await getDocs(pagesCollection);
    const pages: FanPage[] = [];
    querySnapshot.forEach((docSnap) => {
      pages.push(docSnap.data() as FanPage);
    });
    return pages;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, "pages");
    return [];
  }
};

export const subscribePages = (onUpdate: (pages: FanPage[]) => void) => {
  if (!isFirebaseAuthenticated()) {
    return () => {};
  }
  const pagesCollection = query(collection(db, "pages"), limit(150));
  return onSnapshot(
    pagesCollection,
    (snapshot) => {
      const pages: FanPage[] = [];
      snapshot.forEach((docSnap) => {
        pages.push(docSnap.data() as FanPage);
      });
      pages.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      onUpdate(pages);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, "pages");
    }
  );
};

export const savePageToFirestore = async (page: FanPage) => {
  if (!isFirebaseAuthenticated()) return;
  try {
    const cleanPage = sanitizeForFirestore(page);
    await setDoc(doc(db, "pages", page.id), cleanPage, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `pages/${page.id}`);
  }
};

export const deletePageFromFirestore = async (pageId: string) => {
  if (!isFirebaseAuthenticated()) return;
  try {
    await deleteDoc(doc(db, "pages", pageId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `pages/${pageId}`);
  }
};

// App Config: Membership Toggle (app_config/membership)
export const saveMembershipConfigToFirestore = async (config: MembershipConfig) => {
  if (!isFirebaseAuthenticated()) return;
  try {
    const cleanConfig = sanitizeForFirestore({
      ...config,
      id: "membership",
      updatedAt: config.updatedAt || new Date().toISOString(),
    });
    await setDoc(doc(db, "app_config", "membership"), cleanConfig, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, "app_config/membership");
  }
};

export const subscribeMembershipConfig = (
  onUpdate: (config: MembershipConfig) => void
) => {
  if (!isFirebaseAuthenticated()) {
    return () => {};
  }
  const docRef = doc(db, "app_config", "membership");
  return onSnapshot(
    docRef,
    (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data() as MembershipConfig;
        onUpdate({
          id: "membership",
          membershipEnabled: Boolean(data.membershipEnabled),
          updatedAt: data.updatedAt,
          updatedBy: data.updatedBy,
        });
      } else {
        onUpdate({ id: "membership", membershipEnabled: false });
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, "app_config/membership");
    }
  );
};

// App Config: Legal Terms & Policies (app_config/terms)
export const saveTermsConfigToFirestore = async (config: TermsConfig) => {
  if (!isFirebaseAuthenticated()) {
    throw new Error("請先登入已驗證的管理員帳號再儲存條款");
  }
  const cleanConfig = sanitizeForFirestore({
    ...config,
    id: "terms",
    updatedAt: config.updatedAt || new Date().toISOString(),
  });
  try {
    await setDoc(doc(db, "app_config", "terms"), cleanConfig, { merge: false });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, "app_config/terms");
    throw err;
  }
};

export const subscribeTermsConfig = (
  onUpdate: (config: TermsConfig) => void
) => {
  if (!isFirebaseAuthenticated()) {
    return () => {};
  }
  const docRef = doc(db, "app_config", "terms");
  return onSnapshot(
    docRef,
    (docSnap) => {
      if (docSnap.exists()) {
        onUpdate(normalizeTermsConfig(docSnap.data() as Partial<TermsConfig>));
      } else {
        onUpdate(DEFAULT_TERMS_CONFIG);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, "app_config/terms");
    }
  );
};

// App Config: Admin Feedback Reply Templates (app_config/feedback_reply_templates)
export const DEFAULT_FEEDBACK_REPLY_TEMPLATES = [
  {
    id: "tpl_received",
    title: "已收到處理中",
    content: "您好！我們已經收到您的回報，目前工程團隊正在排查與處理中，若有進度會第一時間通知您！",
    suggestedStatus: "in_progress" as const,
  },
  {
    id: "tpl_fixed",
    title: "已修復上線",
    content: "感謝您的回報！此問題已經修復並更新上線，請您重新整理頁面確認。若仍有問題歡迎隨時在這裡告訴我們！",
    suggestedStatus: "completed" as const,
  },
  {
    id: "tpl_need_info",
    title: "需要更多資訊",
    content: "您好！為了更快協助您定位問題，方便提供您使用的裝置／瀏覽器版本、發生時間，或補充操作截圖嗎？謝謝您！",
    suggestedStatus: "in_progress" as const,
  },
  {
    id: "tpl_feature_noted",
    title: "建議已收錄",
    content: "非常感謝您的寶貴建議！我們已將這個想法收錄到後續版本規劃清單中，評估後會持續優化產品體驗。",
    suggestedStatus: "completed" as const,
  },
  {
    id: "tpl_cannot_repro",
    title: "暫時無法重現",
    content: "您好，我們目前測試尚無法穩定重現此狀況，方便提供更詳細的操作步驟嗎？我們會持續關注並協助處理。",
    suggestedStatus: "in_progress" as const,
  },
];

export const saveFeedbackReplyTemplatesToFirestore = async (
  templates: import("../types").FeedbackReplyTemplate[]
) => {
  if (!isFirebaseAuthenticated()) {
    throw new Error("請先登入已驗證的管理員帳號再儲存回覆範本");
  }
  const cleanPayload = sanitizeForFirestore({
    id: "feedback_reply_templates",
    templates: templates.slice(0, 50),
    updatedAt: new Date().toISOString(),
  });
  try {
    await setDoc(doc(db, "app_config", "feedback_reply_templates"), cleanPayload, {
      merge: true,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, "app_config/feedback_reply_templates");
    throw err;
  }
};

export const subscribeFeedbackReplyTemplates = (
  onUpdate: (templates: import("../types").FeedbackReplyTemplate[]) => void
) => {
  if (!isFirebaseAuthenticated()) {
    onUpdate(DEFAULT_FEEDBACK_REPLY_TEMPLATES);
    return () => {};
  }
  const docRef = doc(db, "app_config", "feedback_reply_templates");
  return onSnapshot(
    docRef,
    (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (Array.isArray(data?.templates) && data.templates.length > 0) {
          onUpdate(data.templates as import("../types").FeedbackReplyTemplate[]);
          return;
        }
      }
      onUpdate(DEFAULT_FEEDBACK_REPLY_TEMPLATES);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, "app_config/feedback_reply_templates");
      onUpdate(DEFAULT_FEEDBACK_REPLY_TEMPLATES);
    }
  );
};

// ===== Post Analytics Counters (views, link clicks, traffic sources) =====
export const incrementPostViewInFirestore = async (
  postId: string,
  source: "feed" | "search" | "profile" | "share" = "feed"
) => {
  if (!isFirebaseAuthenticated() || !postId) return;
  try {
    await updateDoc(doc(db, "posts", postId), {
      viewCount: increment(1),
      [`sourceCounts.${source}`]: increment(1),
    });
  } catch {
    // Non-critical analytics metric — silently skip on failure
  }
};

export const incrementPostLinkClickInFirestore = async (postId: string) => {
  if (!isFirebaseAuthenticated() || !postId) return;
  try {
    await updateDoc(doc(db, "posts", postId), {
      linkClickCount: increment(1),
    });
  } catch {
    // Non-critical analytics metric — silently skip on failure
  }
};

// ===== Post Drafts (owner-only) =====
export const savePostDraftToFirestore = async (draft: PostDraft) => {
  if (!isFirebaseAuthenticated() || !draft?.id) return;
  try {
    await setDoc(doc(db, "post_drafts", draft.id), sanitizeForFirestore(draft), { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `post_drafts/${draft.id}`);
    throw err;
  }
};

export const deletePostDraftFromFirestore = async (draftId: string) => {
  if (!isFirebaseAuthenticated() || !draftId) return;
  try {
    await deleteDoc(doc(db, "post_drafts", draftId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `post_drafts/${draftId}`);
  }
};

export const subscribePostDrafts = (
  userId: string,
  onUpdate: (drafts: PostDraft[]) => void
) => {
  if (!isFirebaseAuthenticated() || !userId) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, "post_drafts"),
    where("authorId", "==", userId),
    limit(100)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: PostDraft[] = [];
      snapshot.forEach((docSnap) => {
        items.push({ ...(docSnap.data() as PostDraft), id: docSnap.id });
      });
      items.sort(
        (a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime()
      );
      onUpdate(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, "post_drafts");
    }
  );
};

// ===== Plan Upgrade & Official Verification Applications =====
export const savePlanApplicationToFirestore = async (app: PlanApplication) => {
  if (!isFirebaseAuthenticated() || !app?.id) return;
  try {
    await setDoc(doc(db, "plan_applications", app.id), sanitizeForFirestore(app), { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `plan_applications/${app.id}`);
    throw err;
  }
};

export const subscribePlanApplications = (
  onUpdate: (apps: PlanApplication[]) => void,
  options?: { userId?: string; isAdmin?: boolean }
) => {
  if (!isFirebaseAuthenticated()) {
    onUpdate([]);
    return () => {};
  }
  const col = collection(db, "plan_applications");
  const q = options?.isAdmin
    ? query(col, limit(200))
    : options?.userId
    ? query(col, where("userId", "==", options.userId), limit(50))
    : null;
  if (!q) {
    onUpdate([]);
    return () => {};
  }
  return onSnapshot(
    q,
    (snapshot) => {
      const items: PlanApplication[] = [];
      snapshot.forEach((docSnap) => {
        items.push({ ...(docSnap.data() as PlanApplication), id: docSnap.id });
      });
      items.sort((a, b) => {
        if (Boolean(a.antiImpersonationPriority) !== Boolean(b.antiImpersonationPriority)) {
          return a.antiImpersonationPriority ? -1 : 1;
        }
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
      onUpdate(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, "plan_applications");
    }
  );
};

export const updatePlanApplicationStatusInFirestore = async (
  appId: string,
  status: "approved" | "rejected",
  reviewNote?: string
) => {
  if (!isFirebaseAuthenticated() || !appId) return;
  try {
    await updateDoc(doc(db, "plan_applications", appId), {
      status,
      reviewNote: (reviewNote || "").slice(0, 500),
      reviewedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `plan_applications/${appId}`);
    throw err;
  }
};


