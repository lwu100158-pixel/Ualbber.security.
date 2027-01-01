import { Comment, FanPage, PersonalizationProfile, Post, User } from "../types";
import { getPlanLimits } from "./planConfig";

export const DEFAULT_SPECIFICITY = 50;
export const DEFAULT_POPULARITY_PREF = 0.5;

export const createDefaultPersonalization = (
  enabled = true
): PersonalizationProfile => ({
  enabled,
  specificity: DEFAULT_SPECIFICITY,
  popularityPreference: DEFAULT_POPULARITY_PREF,
  tagScores: {},
  authorScores: {},
  likedPostIds: [],
  dwellPostIds: [],
  interestedPostIds: [],
  notInterestedPostIds: [],
  seenCreatorIds: [],
  updatedAt: new Date().toISOString(),
});

export const normalizePersonalization = (
  profile?: Partial<PersonalizationProfile> | null
): PersonalizationProfile => {
  const base = createDefaultPersonalization(profile?.enabled ?? true);
  if (!profile) return base;
  return {
    enabled: profile.enabled ?? true,
    specificity:
      typeof profile.specificity === "number"
        ? Math.min(100, Math.max(0, profile.specificity))
        : DEFAULT_SPECIFICITY,
    popularityPreference:
      typeof profile.popularityPreference === "number"
        ? Math.min(1, Math.max(0, profile.popularityPreference))
        : DEFAULT_POPULARITY_PREF,
    tagScores: profile.tagScores ? { ...profile.tagScores } : {},
    authorScores: profile.authorScores ? { ...profile.authorScores } : {},
    likedPostIds: Array.isArray(profile.likedPostIds) ? [...profile.likedPostIds] : [],
    dwellPostIds: Array.isArray(profile.dwellPostIds) ? [...profile.dwellPostIds] : [],
    interestedPostIds: Array.isArray(profile.interestedPostIds) ? [...profile.interestedPostIds] : [],
    notInterestedPostIds: Array.isArray(profile.notInterestedPostIds)
      ? [...profile.notInterestedPostIds]
      : [],
    seenCreatorIds: Array.isArray(profile.seenCreatorIds) ? [...profile.seenCreatorIds] : [],
    updatedAt: profile.updatedAt || base.updatedAt,
  };
};

export const resetPersonalizationData = (
  current?: Partial<PersonalizationProfile> | null
): PersonalizationProfile => {
  return createDefaultPersonalization(current?.enabled ?? true);
};

/**
 * 估算使用者「約看完全文的時間」(毫秒)
 * 依照貼文字數、引用貼文、圖片/影片/投票等媒體動態計算，介於 2.5 秒 ~ 20 秒之間
 */
export const estimatePostReadTimeMs = (post: Post): number => {
  const cleanText = (post.content || "").replace(/https?:\/\/\S+/g, "").trim();
  const quotedText = (post.sharedPost?.content || "").trim();

  // 基礎瀏覽啟動時間 1.5s + 內文閱讀時間 (約每秒 16 字，最高 12s)
  let ms = 1500 + Math.min(cleanText.length * 60, 12000);

  if (quotedText.length > 0) {
    ms += 600 + Math.min(quotedText.length * 45, 3500);
  }
  if (post.imageUrl || post.sharedPost?.imageUrl) {
    ms += 1800;
  }
  if (post.videoUrl) {
    ms += 3000;
  }
  if (post.poll || (post.attachments && post.attachments.length > 0)) {
    ms += 1000;
  }

  return Math.min(20000, Math.max(2500, Math.round(ms)));
};

const getCreatorKey = (post: Post): string => post.pageId || post.authorId;

const capList = (list: string[], max = 200): string[] =>
  list.length > max ? list.slice(list.length - max) : list;

const capScoreMap = (map: Record<string, number>, maxKeys = 120): Record<string, number> => {
  const entries = Object.entries(map);
  if (entries.length <= maxKeys) return map;
  entries.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  return Object.fromEntries(entries.slice(0, maxKeys));
};

const appendUnique = (list: string[], item: string, max = 200): string[] => {
  if (!item) return list;
  const filtered = list.filter((x) => x !== item);
  filtered.push(item);
  return capList(filtered, max);
};

/**
 * 分析平台內每位創作者／粉專的知名度 (0 ~ 1)
 * 0 代表小眾／新創作者，1 代表高人氣大頻道
 */
export const computeCreatorFameMap = (
  posts: Post[],
  allUsers: User[],
  pages: FanPage[]
): Record<string, number> => {
  const stats: Record<
    string,
    { followers: number; totalEngagement: number; postCount: number }
  > = {};

  for (const pg of pages) {
    stats[pg.id] = {
      followers: pg.followers?.length ?? pg.followerCount ?? 0,
      totalEngagement: 0,
      postCount: 0,
    };
  }

  for (const u of allUsers) {
    if (!stats[u.id]) {
      stats[u.id] = {
        followers: u.friends?.length ?? 0,
        totalEngagement: 0,
        postCount: 0,
      };
    }
  }

  for (const p of posts) {
    const key = getCreatorKey(p);
    if (!stats[key]) {
      stats[key] = { followers: 0, totalEngagement: 0, postCount: 0 };
    }
    const reactionCount = p.reactions ? Object.keys(p.reactions).length : 0;
    const engagement =
      Math.max(p.likes || 0, reactionCount) + (p.commentsCount || 0) * 2;
    stats[key].totalEngagement += engagement;
    stats[key].postCount += 1;
  }

  const rawScores: Record<string, number> = {};
  let maxRaw = 0;

  for (const [key, s] of Object.entries(stats)) {
    const avgEng = s.postCount > 0 ? s.totalEngagement / s.postCount : 0;
    // 結合追蹤/好友數與平均互動量取對數尺度
    const raw = Math.log10(1 + s.followers * 3 + avgEng * 2 + s.totalEngagement * 0.25);
    rawScores[key] = raw;
    if (raw > maxRaw) maxRaw = raw;
  }

  const normalized: Record<string, number> = {};
  for (const [key, raw] of Object.entries(rawScores)) {
    normalized[key] = maxRaw > 0 ? Math.min(1, Math.max(0, raw / maxRaw)) : 0.5;
  }
  return normalized;
};

export type ExplicitSignalType =
  | "like"
  | "unlike"
  | "save"
  | "comment"
  | "interested"
  | "not_interested";

/**
 * 記錄明確互動訊號 (按讚／收藏／留言／感興趣／不感興趣)
 * 按讚等明確互動擁有比純停留更高的權重
 */
export const applyExplicitSignal = (
  profile: PersonalizationProfile,
  post: Post,
  signal: ExplicitSignalType,
  creatorFame: number
): PersonalizationProfile => {
  if (!profile.enabled) return profile;

  const next = normalizePersonalization(profile);
  const creatorKey = getCreatorKey(post);
  const tags = (post.hashtags || []).map((t) => t.toLowerCase());

  if (signal === "unlike") {
    next.likedPostIds = next.likedPostIds.filter((id) => id !== post.id);
    next.authorScores[creatorKey] = (next.authorScores[creatorKey] || 0) - 2.0;
    for (const tag of tags) {
      next.tagScores[tag] = (next.tagScores[tag] || 0) - 2.0;
    }
    next.updatedAt = new Date().toISOString();
    return next;
  }

  if (signal === "not_interested") {
    next.notInterestedPostIds = appendUnique(next.notInterestedPostIds, post.id, 300);
    next.seenCreatorIds = appendUnique(next.seenCreatorIds, creatorKey, 250);
    next.authorScores[creatorKey] = Math.max(-20, (next.authorScores[creatorKey] || 0) - 8.0);
    for (const tag of tags) {
      next.tagScores[tag] = Math.max(-20, (next.tagScores[tag] || 0) - 5.0);
    }
    next.specificity = Math.min(100, next.specificity + 4);
    next.tagScores = capScoreMap(next.tagScores);
    next.authorScores = capScoreMap(next.authorScores);
    next.updatedAt = new Date().toISOString();
    return next;
  }

  const deltaMap: Record<
    Exclude<ExplicitSignalType, "unlike" | "not_interested">,
    { tag: number; author: number; emaRate: number }
  > = {
    like: { tag: 3.5, author: 3.0, emaRate: 0.16 },
    save: { tag: 4.0, author: 3.2, emaRate: 0.16 },
    comment: { tag: 4.5, author: 3.8, emaRate: 0.18 },
    interested: { tag: 5.5, author: 5.0, emaRate: 0.2 },
  };

  const weights = deltaMap[signal];
  if (signal === "like") {
    next.likedPostIds = appendUnique(next.likedPostIds, post.id, 250);
  }
  if (signal === "interested") {
    next.interestedPostIds = appendUnique(next.interestedPostIds, post.id, 200);
  }

  next.seenCreatorIds = appendUnique(next.seenCreatorIds, creatorKey, 250);
  next.authorScores[creatorKey] = Math.min(
    40,
    (next.authorScores[creatorKey] || 0) + weights.author
  );
  for (const tag of tags) {
    next.tagScores[tag] = Math.min(40, (next.tagScores[tag] || 0) + weights.tag);
  }

  const safeFame = Number.isFinite(creatorFame) ? Math.min(1, Math.max(0, creatorFame)) : 0.5;

  // 更新使用者常看頻道的知名度分析
  next.popularityPreference = Number(
    (
      next.popularityPreference * (1 - weights.emaRate) +
      safeFame * weights.emaRate
    ).toFixed(4)
  );

  next.tagScores = capScoreMap(next.tagScores);
  next.authorScores = capScoreMap(next.authorScores);
  next.updatedAt = new Date().toISOString();
  return next;
};

/**
 * 記錄貼文停留時間訊號
 * - 若停留 >= 約看完全文時間：未按讚時自動累積隱性興趣；若是未看過的新頻道，降低專一性
 * - 若短暫看到 (>=750ms) 就滑過未看完全文且沒按互動：若是未看過的新頻道，提高專一性
 */
export const applyDwellSignal = (
  profile: PersonalizationProfile,
  post: Post,
  dwellMs: number,
  creatorFame: number,
  isKnownRelation: boolean
): PersonalizationProfile | null => {
  if (!profile.enabled) return null;
  if (!Number.isFinite(dwellMs) || dwellMs < 750) return null;

  const safeFame = Number.isFinite(creatorFame) ? Math.min(1, Math.max(0, creatorFame)) : 0.5;
  const creatorKey = getCreatorKey(post);
  const isUnseenCreator =
    !isKnownRelation && !profile.seenCreatorIds.includes(creatorKey);
  const readTimeMs = estimatePostReadTimeMs(post);
  const reachedFullRead = dwellMs >= readTimeMs;
  const alreadyInteracted =
    profile.likedPostIds.includes(post.id) ||
    profile.interestedPostIds.includes(post.id);

  // 如果看過的頻道且已經紀錄過有效停留，避免重複寫入造成浪費
  if (!isUnseenCreator && (!reachedFullRead || profile.dwellPostIds.includes(post.id))) {
    return null;
  }

  const next = normalizePersonalization(profile);
  const tags = (post.hashtags || []).map((t) => t.toLowerCase());

  if (reachedFullRead) {
    next.dwellPostIds = appendUnique(next.dwellPostIds, post.id, 250);

    // 沒按讚的使用者：透過停留時間累積興趣 (權重低於主動按讚)
    if (!alreadyInteracted) {
      const dwellBonusMultiplier = Math.min(1.6, dwellMs / readTimeMs);
      next.authorScores[creatorKey] = Math.min(
        40,
        (next.authorScores[creatorKey] || 0) + 1.6 * dwellBonusMultiplier
      );
      for (const tag of tags) {
        next.tagScores[tag] = Math.min(
          40,
          (next.tagScores[tag] || 0) + 1.5 * dwellBonusMultiplier
        );
      }
      // 根據停留對象更新知名度偏好
      next.popularityPreference = Number(
        (next.popularityPreference * 0.88 + safeFame * 0.12).toFixed(4)
      );
    }

    // 系統推薦沒看過的頻道且使用者有停留：專一性下降 (更樂於接收多元內容)
    if (isUnseenCreator) {
      next.specificity = Math.max(0, next.specificity - 4);
    }
  } else {
    // 沒停留就滑過了未看過的推薦頻道：專一性上升 (收斂回原本偏好的領域)
    if (isUnseenCreator && !alreadyInteracted) {
      next.specificity = Math.min(100, next.specificity + 3);
    }
  }

  next.seenCreatorIds = appendUnique(next.seenCreatorIds, creatorKey, 250);
  next.tagScores = capScoreMap(next.tagScores);
  next.authorScores = capScoreMap(next.authorScores);
  next.updatedAt = new Date().toISOString();
  return next;
};

const hash01 = (seedStr: string): number => {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
};

export interface RankFeedInput {
  posts: Post[];
  user: User;
  pages: FanPage[];
  allUsers: User[];
  personalization: PersonalizationProfile;
  comments: Comment[];
  focusedPostId?: string | null;
  sessionSeed: string;
}

/**
 * 演算法排序核心：
 * 1. 使用者興趣（最高權重：優先按讚/互動，未按讚則依停留時間計算）
 * 2. 熱度 ＋ 新鮮度平衡
 * 3. 好友與追蹤關係
 * 4. 多樣性（專一性 0~100 控制新頻道隨機探索比例 ＋ 知名度契合分析）
 */
export const rankFeedPosts = ({
  posts,
  user,
  pages,
  allUsers,
  personalization,
  comments,
  focusedPostId,
  sessionSeed,
}: RankFeedInput): Post[] => {
  // 若使用者關閉個人化功能，直接回到純時間由新到舊排序
  if (!personalization.enabled) {
    return [...posts].sort((a, b) => {
      if (focusedPostId) {
        const aF = String(a.id).trim() === String(focusedPostId).trim();
        const bF = String(b.id).trim() === String(focusedPostId).trim();
        if (aF && !bF) return -1;
        if (!aF && bF) return 1;
      }
      const ta = new Date(a.createdAt).getTime();
      const tb = new Date(b.createdAt).getTime();
      return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
    });
  }

  const now = Date.now();
  const friendSet = new Set(user.friends || []);
  const followedPageIds = new Set(
    pages
      .filter((pg) => pg.followers?.some((f) => f.userId === user.id))
      .map((pg) => pg.id)
  );
  const notInterestedSet = new Set(personalization.notInterestedPostIds || []);
  const seenCreatorSet = new Set(personalization.seenCreatorIds || []);
  const likedSet = new Set(personalization.likedPostIds || []);
  const dwellSet = new Set(personalization.dwellPostIds || []);

  // 即時補齊使用者已在貼文上按讚/留言的標籤基礎權重
  const liveTagWeights: Record<string, number> = { ...personalization.tagScores };
  const liveAuthorWeights: Record<string, number> = { ...personalization.authorScores };

  const userCommentedPostIds = new Set(
    comments
      .filter(
        (c) =>
          (c.authorId && c.authorId === user.id) ||
          (!c.authorId && Boolean(user.username) && c.authorHandle === `@${user.username}`)
      )
      .map((c) => String(c.postId).trim())
  );

  for (const p of posts) {
    const isLiked =
      p.likedByMe ||
      !!p.userReaction ||
      (Array.isArray(p.likedUserIds) && p.likedUserIds.includes(user.id)) ||
      (user.id && p.reactions?.[user.id]);
    const isSaved =
      p.savedByMe ||
      (Array.isArray(p.savedUserIds) && p.savedUserIds.includes(user.id));
    const isCommented = userCommentedPostIds.has(String(p.id).trim());

    if ((isLiked || isSaved || isCommented) && !likedSet.has(p.id)) {
      const cKey = getCreatorKey(p);
      liveAuthorWeights[cKey] = (liveAuthorWeights[cKey] || 0) + 3.0;
      for (const t of p.hashtags || []) {
        const lt = t.toLowerCase();
        liveTagWeights[lt] = (liveTagWeights[lt] || 0) + 3.0;
      }
    }
  }

  const fameMap = computeCreatorFameMap(posts, allUsers, pages);
  const visiblePosts = posts.filter((p) => !notInterestedSet.has(p.id));

  interface ScoredItem {
    post: Post;
    score: number;
    creatorKey: string;
    isUnseenCreator: boolean;
  }

  const scored: ScoredItem[] = visiblePosts.map((post) => {
    const creatorKey = getCreatorKey(post);
    const isFriend = friendSet.has(post.authorId);
    const isFollowedPage = post.pageId ? followedPageIds.has(post.pageId) : false;
    const isOwnPost = post.authorId === user.id;
    const isKnownCreator =
      isOwnPost || isFriend || isFollowedPage || seenCreatorSet.has(creatorKey);
    const isUnseenCreator = !isKnownCreator;

    // 1. 使用者興趣分數 (最高權重，上限約 55 分)
    const tagScoreSum = (post.hashtags || []).reduce((sum, tag) => {
      const w = liveTagWeights[tag.toLowerCase()] || 0;
      return sum + w;
    }, 0);
    const authorInterest = liveAuthorWeights[creatorKey] || 0;
    const rawInterest = tagScoreSum * 1.45 + authorInterest * 1.25;
    const interestScore =
      rawInterest >= 0
        ? Math.min(55, Math.log1p(rawInterest) * 15)
        : Math.max(-35, rawInterest * 2);

    // 2. 熱度 ＋ 新鮮度平衡 (上限約 28 分)
    const reactionCount = post.reactions ? Object.keys(post.reactions).length : 0;
    const pollVotes = post.poll
      ? post.poll.options.reduce((sum, opt) => sum + (opt.votes || 0), 0)
      : 0;
    const engagement =
      Math.max(post.likes || 0, reactionCount) +
      (post.commentsCount || 0) * 2 +
      pollVotes * 0.5;
    const createdMs = new Date(post.createdAt).getTime();
    const ageHours = Number.isFinite(createdMs)
      ? Math.max(0, (now - createdMs) / (1000 * 60 * 60))
      : 24 * 30;
    const hotnessComponent =
      (Math.log10(1 + engagement) * 14) / Math.pow(ageHours / 12 + 1, 0.85);
    const freshnessComponent = 14 * Math.exp(-ageHours / 18);
    const hotFreshScore = Math.min(28, hotnessComponent + freshnessComponent);

    // 3. 好友與追蹤關係 (上限約 16 分)
    let relationScore = 0;
    if (isFriend) relationScore += 12;
    if (isFollowedPage) relationScore += 10;
    if (post.fanClubPriority) relationScore += 4;
    if (isOwnPost && ageHours < 0.5) relationScore += 16; // 剛發佈自己的貼文保持在最前

    // 4. 多樣性：知名度契合 + 專一性探索 (上限約 14 分)
    const creatorFame = fameMap[creatorKey] ?? 0.5;
    const fameDistance = Math.abs(creatorFame - personalization.popularityPreference);
    const fameAlignmentScore = (1 - fameDistance) * 7;

    const explorationRatio = (100 - personalization.specificity) / 100; // 0 ~ 1
    let explorationScore = 0;
    if (isUnseenCreator) {
      const jitter = hash01(`${post.id}_${sessionSeed}`);
      explorationScore =
        explorationRatio * (6 + jitter * 6) + (1 - fameDistance) * 2;
    }

    // 稍微降低已經讀完並看過的貼文，讓還沒看過的新內容更容易浮上來
    const alreadyReadPenalty =
      dwellSet.has(post.id) || likedSet.has(post.id) ? -6 : 0;

    // Plus 會員溫和推薦加權（不影響爆款與好友貼文的自然排序）
    const authorRecord = !post.isPagePost
      ? allUsers.find((u) => u.id === post.authorId)
      : undefined;
    const plusBoostScore = getPlanLimits(authorRecord).feedBoost;

    const totalScore =
      interestScore +
      hotFreshScore +
      relationScore +
      fameAlignmentScore +
      explorationScore +
      plusBoostScore +
      alreadyReadPenalty;

    return {
      post,
      score: totalScore,
      creatorKey,
      isUnseenCreator,
    };
  });

  // 先依分數由高到低排序
  scored.sort((a, b) => b.score - a.score);

  // 若有通知指定置頂的貼文，維持在第一位
  let focusedItem: ScoredItem | null = null;
  const remaining: ScoredItem[] = [];
  for (const item of scored) {
    if (
      focusedPostId &&
      String(item.post.id).trim() === String(focusedPostId).trim()
    ) {
      focusedItem = item;
    } else {
      remaining.push(item);
    }
  }

  // 依據專一性計算「隨機穿插沒看過的頻道」的間隔頻率，並避免同一創作者連續洗版
  const discoveryInterval =
    personalization.specificity <= 25
      ? 3
      : personalization.specificity <= 55
      ? 4
      : personalization.specificity <= 80
      ? 6
      : 8;

  const finalResult: Post[] = [];
  if (focusedItem) {
    finalResult.push(focusedItem.post);
  }

  const pool = [...remaining];
  let lastCreator = focusedItem?.creatorKey || "";

  while (pool.length > 0) {
    const slotIndex = finalResult.length;
    const shouldTryDiscovery =
      slotIndex > 0 && slotIndex % discoveryInterval === 0;

    let chosenIdx = -1;

    if (shouldTryDiscovery) {
      chosenIdx = pool.findIndex(
        (item) => item.isUnseenCreator && item.creatorKey !== lastCreator
      );
      if (chosenIdx === -1) {
        chosenIdx = pool.findIndex((item) => item.isUnseenCreator);
      }
    }

    if (chosenIdx === -1) {
      // 防洗版：盡量避免同一位作者連續兩篇緊鄰
      chosenIdx = pool.findIndex((item) => item.creatorKey !== lastCreator);
      if (chosenIdx === -1) chosenIdx = 0;
    }

    const [picked] = pool.splice(chosenIdx, 1);
    finalResult.push(picked.post);
    lastCreator = picked.creatorKey;
  }

  return finalResult;
};
