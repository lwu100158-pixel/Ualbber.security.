export type TimeLimitCycle = "1h" | "3h" | "1d";

export interface TimeLimitConfig {
  enabled: boolean;
  cycle: TimeLimitCycle;
  limitMinutes: number;
  usedMinutes?: number;
  cycleStartTime?: string;
}

export interface PersonalizationProfile {
  enabled: boolean;
  /** 專一性 (0~100，初始 50)：有停留新頻道會降低、快速滑過會提高 */
  specificity: number;
  /** 知名度偏好 (0~1，初始 0.5)：自動分析常看小眾創作者(趨近0)或大頻道(趨近1) */
  popularityPreference: number;
  /** 標籤興趣權重 */
  tagScores: Record<string, number>;
  /** 創作者／粉專興趣權重 */
  authorScores: Record<string, number>;
  /** 有按讚／互動的貼文 ID */
  likedPostIds: string[];
  /** 停留達看完全文時間的貼文 ID */
  dwellPostIds: string[];
  /** 標記為感興趣的貼文 ID */
  interestedPostIds: string[];
  /** 標記為不感興趣的貼文 ID */
  notInterestedPostIds: string[];
  /** 已觀看／接觸過的頻道或創作者 ID */
  seenCreatorIds: string[];
  updatedAt?: string;
}

export interface SecuritySession {
  id: string;
  deviceId: string;
  deviceLabel: string;
  browser: string;
  os: string;
  ip?: string;
  loginMethod: "google" | "email" | "other";
  createdAt: string;
  lastActiveAt: string;
}

export interface TrustedDevice {
  id: string;
  label: string;
  os: string;
  browser: string;
  ip?: string;
  hardware?: string;
  location?: string;
  timezone?: string;
  addedAt: string;
}

export interface MembershipConfig {
  id: string;
  membershipEnabled: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export type TermKey = "about" | "privacy" | "disclaimer" | "guidelines";

export interface TermSection {
  title: string;
  body: string;
}

export interface TermDocumentConfig {
  title: string;
  subtitle?: string;
  intro: string;
  sections: TermSection[];
  footerNote?: string;
  updatedAt: string;
  version: number;
  changeSummary?: string;
}

export interface TermsConfig {
  id: "terms";
  version: number;
  updatedAt: string;
  updatedTerms: TermKey[];
  changeSummary?: string;
  requireReconsent?: boolean;
  updatedBy?: string;
  documents: Record<TermKey, TermDocumentConfig>;
}

export interface User {
  id: string;
  username: string;
  name: string;
  avatar: string;
  banner?: string;
  birthDate: string | null;
  bio?: string;
  registeredAt: string;
  hasCompletedBirthDatePrompt: boolean;
  hasCompletedAccountSetup?: boolean;
  isGuest?: boolean;
  timeLimit?: TimeLimitConfig;
  personalization?: PersonalizationProfile;
  email?: string;
  password?: string;
  isAdmin?: boolean;
  isMuted?: boolean;
  muteReason?: string;
  mutedUntil?: string;
  isBanned?: boolean;
  banReason?: string;
  bannedUntil?: string;
  unbanAppeal?: {
    status: "none" | "pending" | "approved" | "rejected";
    reason: string;
    createdAt: string;
    reviewNote?: string;
  };
  blockHistory?: { date: string; reason: string; action: string }[];
  blockedUserIds?: string[]; // 被該使用者封鎖的名單 ID 列表
  friends?: string[]; // 好友的使用者 ID 列表
  sentFriendRequests?: string[]; // 發出中的好友邀請 ID 列表
  receivedFriendRequests?: string[]; // 收到待處理的好友邀請 ID 列表
  // Account Security Management
  loginAlertEnabled?: boolean;
  securitySessions?: SecuritySession[];
  revokedSessionIds?: string[];
  sessionRevokedBefore?: string;
  knownDeviceIds?: string[];
  trustedDevices?: TrustedDevice[];
  device2faEnabled?: boolean;
  email2faEnabled?: boolean;
  // Ualbber Plan Membership & AI Quota (free / plus / pro / max)
  isPlus?: boolean;
  planTier?: "free" | "plus" | "pro" | "max";
  plusPlan?: "monthly" | "yearly" | "free";
  plusSubscribedAt?: string;
  plusExpiresAt?: string;
  plusAutoRenew?: boolean;
  plusCanceledAt?: string;
  isVerifiedOfficial?: boolean;
  verifiedAt?: string;
  avatarFrame?: "default" | "mint" | "sunset" | "ocean" | "royal" | "aurora";
  profileThemeColor?: "emerald" | "sky" | "violet" | "rose" | "amber" | "slate";
  creatorTag?: string;
  pinnedPostIds?: string[];
  officialLinks?: OfficialProfileLinks;
  brandVoice?: BrandVoiceConfig;
  autoReplyRules?: AutoReplyRule[];
  teamMembers?: AccountTeamMember[];
  aiUsageDate?: string; // YYYY-MM-DD
  aiUsageCount?: number;
  // Saved Post Collection Folders
  savedFolders?: SavedFolder[];
  // Terms acceptance tracking
  acceptedTermsVersion?: number;
  acceptedTermsAt?: string;
}

export interface OfficialProfileLinks {
  website?: string;
  websiteLabel?: string;
  store?: string;
  storeLabel?: string;
  contact?: string;
  contactLabel?: string;
}

export interface BrandVoiceConfig {
  tone?: string;
  keywords?: string;
  styleNotes?: string;
}

export interface AutoReplyRule {
  id: string;
  keyword: string;
  replyText: string;
  enabled: boolean;
  createdAt: string;
}

export interface AccountTeamMember {
  id: string;
  userId?: string;
  handle: string;
  name: string;
  role: "admin" | "editor" | "responder";
  addedAt: string;
}

export interface PostDraft {
  id: string;
  authorId: string;
  content: string;
  hashtags?: string[];
  imageUrl?: string;
  videoUrl?: string;
  visibility?: PostVisibility;
  updatedAt: string;
  createdAt: string;
}

export interface PlanApplication {
  id: string;
  userId: string;
  userName: string;
  userHandle?: string;
  requestedTier: "plus" | "pro" | "max";
  billingCycle: "monthly" | "yearly";
  orgName?: string;
  officialSite?: string;
  verificationNote?: string;
  contactInfo?: string;
  antiImpersonationPriority?: boolean;
  status: "pending" | "approved" | "rejected";
  reviewNote?: string;
  createdAt: string;
  reviewedAt?: string;
}

export interface SavedFolder {
  id: string;
  name: string;
  postIds: string[];
  createdAt: string;
}

export type ModerationStatus = "pending" | "approved" | "restricted" | "blocked";

export interface PostModeration {
  status: ModerationStatus;
  ageRating: string;
  reason: string;
  stage: string;
  hasAppealed?: boolean;
  userAppealReason?: string;
  appealStage?: "none" | "second_completed" | "third_requested" | "third_completed";
  secondStageReason?: string;
  thirdStageReason?: string;
}

export interface AttachmentItem {
  id: string;
  name: string;
  type: string;
  size: number;
  url: string;
  isImage: boolean;
}

export interface PollOption {
  id: string;
  text: string;
  votes: number;
  votedUserIds: string[];
}

export interface PollData {
  id: string;
  options: PollOption[];
  durationMinutes: number;
  expiresAt: string;
  isEnded?: boolean;
  notifiedParticipants?: boolean;
}

export interface CardStyleConfig {
  bg: string;
  title?: string;
}

export type PostVisibility = "public" | "friends" | "private";

export type ReactionType = "heart" | "like" | "angry" | "surprised";

export interface SharedPostSnippet {
  id: string;
  authorId?: string;
  authorName: string;
  authorAvatar: string;
  authorHandle?: string;
  content: string;
  imageUrl?: string;
  createdAt?: string;
}

export interface Post {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  authorHandle: string;
  content: string;
  hashtags: string[];
  imageUrl?: string;
  videoUrl?: string;
  attachments?: AttachmentItem[];
  cardStyle?: CardStyleConfig;
  poll?: PollData;
  location?: {
    name: string;
  };
  imageLocation?: string;
  imageTaggedUserIds?: string[];
  pageId?: string;
  pageName?: string;
  pageAvatar?: string;
  pageHandle?: string;
  isPagePost?: boolean;
  fanClubOnly?: boolean;
  fanClubPriority?: boolean;
  expiresAt?: string;
  scheduledAt?: string;
  visibility?: PostVisibility;
  isPrivate: boolean;
  createdAt: string;
  editedAt?: string;
  likes: number;
  likedByMe: boolean;
  savedByMe: boolean;
  likedUserIds?: string[];
  savedUserIds?: string[];
  reactions?: Record<string, ReactionType>;
  userReaction?: ReactionType;
  commentsCount: number;
  viewCount?: number;
  linkClickCount?: number;
  sourceCounts?: Record<string, number>;
  moderation: PostModeration;
  sharedPost?: SharedPostSnippet;
}

export interface FanPageMember {
  userId: string;
  role: "admin" | "editor" | "moderator";
  addedAt: string;
}

export interface FanPageFollower {
  userId: string;
  followedAt: string;
}

export interface FanClubSettings {
  enabled: boolean;
  minFollowDays: number;
  requireCheckIn: boolean;
  minCheckInDays: number;
  welcomeMessage?: string;
}

export interface FanPage {
  id: string;
  name: string;
  handle: string;
  avatar: string;
  banner?: string;
  bio: string;
  tags?: string[];
  ownerId: string;
  ownerName?: string;
  status: "pending" | "approved" | "rejected";
  rejectReason?: string;
  followerCount?: number;
  followers?: FanPageFollower[];
  members?: FanPageMember[];
  checkIns?: { [userId: string]: string[] }; // userId -> array of date strings 'YYYY-MM-DD'
  fanClubSettings?: FanClubSettings;
  createdAt: string;
  updatedAt?: string;
}

export interface Comment {
  id: string;
  postId: string;
  authorId?: string;
  parentCommentId?: string;
  authorName: string;
  authorAvatar: string;
  authorHandle: string;
  content: string;
  createdAt: string;
  likes?: number;
  likedUserIds?: string[];
  reactions?: Record<string, ReactionType>;
  attachments?: AttachmentItem[];
}

export interface Notification {
  id: string;
  userId: string;
  type:
    | "moderation_complete"
    | "appeal_complete"
    | "like"
    | "comment"
    | "mention"
    | "system"
    | "report_result"
    | "penalty_notice"
    | "manual_review_request"
    | "friend_request"
    | "friend_accept"
    | "poll_result"
    | "page_post"
    | "page_approved"
    | "page_rejected";
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  postId?: string;
  feedbackId?: string;
  ageRating?: string;
  stage?: string;
  reportId?: string;
  targetUserId?: string;
  targetUserName?: string;
  penaltyType?: "none" | "warning" | "mute" | "ban";
  penaltyDurationDays?: number;
  reporterId?: string;
  reporterName?: string;
  appealStatus?: "none" | "pending" | "approved" | "rejected";
  appealReason?: string;
  senderId?: string;
  senderName?: string;
  senderAvatar?: string;
  senderHandle?: string;
  friendRequestStatus?: "pending" | "accepted" | "rejected";
  pageId?: string;
  pageName?: string;
}

export type ActiveTab = "home" | "explore" | "create" | "notifications" | "profile" | "saved" | "admin" | "pages" | "plan" | "help";

export type FeedbackType = "bug" | "feature" | "other";
export type FeedbackStatus = "pending" | "in_progress" | "completed";

export interface ChatTheme {
  id: string;
  name: string;
  senderBubbleBg: string;       // 發送者泡泡背景色 (Hex or CSS color/gradient)
  senderTextColor: string;      // 發送者文字顏色
  receiverBubbleBg: string;     // 接收者泡泡背景色
  receiverTextColor: string;    // 接收者文字顏色
  backgroundImage?: string;     // 本地上傳壓縮 Base64 或圖網址
  backgroundColor?: string;     // 背景顏色
  sendButtonBg: string;         // 發送按鈕顏色
  sendButtonIconColor: string;  // 發送按鈕圖示顏色
  headerBg: string;             // 導覽列背景色
  headerTextColor: string;      // 導覽列文字顏色
  inputAreaBg: string;          // 下方輸入區域背景色
  inputFieldBg: string;         // 輸入框本身背景色
  inputPlaceholderColor?: string; // 輸入框提示文字顏色 (placeholder)
  isCustom?: boolean;
}

export interface ChatRoomSettings {
  nickname?: string;
  theme: ChatTheme;
  members: string[]; // 人員的使用者 ID 列表
  defaultEmoji?: string; // 預設快速聊天表情符號
}

export interface ChatMessage {
  id: string;
  senderId: string;
  receiverId: string;
  content: string;
  createdAt: string;
  read?: boolean;
  isPinned?: boolean;
  pinnedBy?: string;
  isEdited?: boolean;
  isDeleted?: boolean;
  attachment?: {
    name: string;
    url: string;
    type: string;
    size: number;
  };
  sharedPost?: SharedPostSnippet;
  replyTo?: {
    id: string;
    senderName: string;
    content: string;
  };
}

export interface FeedbackItem {
  id: string;
  userId: string;
  userName: string;
  userEmail?: string;
  userAvatar?: string;
  type: FeedbackType;
  ticketNumber?: string;
  title?: string;
  content: string;
  imageUrl?: string;
  images?: string[];
  videos?: string[];
  status: FeedbackStatus;
  createdAt: string;
  updatedAt?: string;
  adminReply?: string;
  repliedAt?: string;
  chatRoomId?: string;
  isPlus?: boolean;
  planTier?: "free" | "plus" | "pro" | "max";
  priority?: "high" | "normal";
}

export interface FeedbackReplyTemplate {
  id: string;
  title: string;
  content: string;
  suggestedStatus?: FeedbackStatus;
  updatedAt?: string;
}
