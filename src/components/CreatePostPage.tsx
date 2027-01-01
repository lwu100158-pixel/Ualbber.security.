import React, { useState } from "react";
import { showToast } from "../lib/appDialog";
import {
  ArrowLeft,
  Send,
  Image as ImageIcon,
  Video,
  BookOpen,
  Paperclip,
  BarChart2,
  Clock,
  MoreHorizontal,
  X,
  Trash2,
  Plus,
  Globe,
  Users,
  Lock,
  Sparkles,
  Edit3,
  Check,
  AlertTriangle,
  MapPin,
  Pencil,
  MoreVertical,
  Search,
  UserCheck,
  Building2,
  ChevronDown,
  Crown,
  CalendarClock,
  Star,
  Navigation,
} from "lucide-react";
import { extractHashtags } from "../data";
import { compressImage, isDarkBgColor, formatHandle } from "../utils";
import { Post, PostDraft, User, AttachmentItem, PollData, CardStyleConfig, PostVisibility, FanPage, SharedPostSnippet } from "../types";
import { MentionPopup, checkMentionTrigger } from "./MentionPopup";
import { MutedUserModal } from "./MutedUserModal";
import { uploadFileToStorage } from "../lib/storageUpload";
import { formatUploadLimitLabel, getPlanLimits, hasPlanTier } from "../lib/planConfig";
import { getAuthHeaders } from "../lib/apiAuth";
import { renderPairedInlineMarkdown } from "../lib/pairedMarkdown";
import { FileText, Wand2, Eye } from "lucide-react";

interface CreatePostPageProps {
  onBack: () => void;
  user?: User;
  pages?: FanPage[];
  initialPageId?: string | null;
  onSubmitPost: (data: {
    content: string;
    imageUrl?: string;
    videoUrl?: string;
    attachments?: AttachmentItem[];
    cardStyle?: CardStyleConfig;
    poll?: PollData;
    expiresAt?: string;
    scheduledAt?: string;
    location?: { name: string };
    imageLocation?: string;
    imageTaggedUserIds?: string[];
    visibility?: PostVisibility;
    isPrivate: boolean;
    hashtags: string[];
    postId?: string;
    pageId?: string;
    pageName?: string;
    pageAvatar?: string;
    pageHandle?: string;
    isPagePost?: boolean;
    fanClubOnly?: boolean;
    fanClubPriority?: boolean;
    sharedPost?: SharedPostSnippet;
  }) => Promise<void>;
  initialPost?: Post | null;
  initialDraft?: PostDraft | null;
  draftCount?: number;
  onSaveDraft?: (draft: Omit<PostDraft, "id" | "createdAt" | "updatedAt"> & { id?: string }) => Promise<void> | void;
  allUsers?: User[];
  onNavigateToNotifications?: () => void;
  quotedPost?: Post | null;
  onClearQuotedPost?: () => void;
}

const BG_COLORS = [
  // 經典純色
  { label: "純淨白", value: "#ffffff", border: "#e2e8f0" },
  { label: "純極黑", value: "#000000", border: "#334155" },
  { label: "夜空藍", value: "#1e293b", border: "#334155" },
  { label: "深紫羅蘭", value: "#2e1065", border: "#581c87" },
  { label: "森林深綠", value: "#064e3b", border: "#047857" },
  { label: "溫暖奶油", value: "#ffffec", border: "#fef08a" },
  { label: "清新薄荷", value: "#ecfdf5", border: "#a7f3d0" },
  { label: "薰衣草紫", value: "#f3e8ff", border: "#ddd6fe" },
  { label: "珊瑚粉", value: "#fff1f2", border: "#fecdd3" },
  { label: "莫蘭迪灰", value: "#f1f5f9", border: "#cbd5e1" },
  // 質感漸層
  { label: "夢幻夕陽", value: "linear-gradient(135deg, #f43f5e 0%, #fb923c 100%)", border: "#f43f5e" },
  { label: "星空霓虹", value: "linear-gradient(135deg, #4f46e5 0%, #7c3aed 50%, #db2777 100%)", border: "#7c3aed" },
  { label: "極光青綠", value: "linear-gradient(135deg, #0ea5e9 0%, #10b981 100%)", border: "#0ea5e9" },
  { label: "深海夜空", value: "linear-gradient(135deg, #0f172a 0%, #1e1b4b 50%, #311b92 100%)", border: "#311b92" },
  { label: "紫羅蘭星雲", value: "linear-gradient(135deg, #312e81 0%, #581c87 50%, #831843 100%)", border: "#581c87" },
  { label: "晨曦甜桃", value: "linear-gradient(135deg, #ffedd5 0%, #fbcfe8 100%)", border: "#fbcfe8" },
  { label: "薄荷晨露", value: "linear-gradient(135deg, #d1fae5 0%, #e0f2fe 100%)", border: "#a7f3d0" },
  { label: "暖陽金黃", value: "linear-gradient(135deg, #fef3c7 0%, #fed7aa 100%)", border: "#fef08a" },
];

export const CreatePostPage: React.FC<CreatePostPageProps> = ({
  onBack,
  user,
  pages = [],
  initialPageId,
  onSubmitPost,
  initialPost,
  initialDraft,
  draftCount = 0,
  onSaveDraft,
  allUsers = [],
  onNavigateToNotifications,
  quotedPost,
  onClearQuotedPost,
}) => {
  const isEditMode = !!initialPost;
  const planLimits = getPlanLimits(user);
  const canRewriteAi = hasPlanTier(user, "pro");
  const canBrandVoiceAi = hasPlanTier(user, "max");
  const [content, setContent] = useState(initialPost ? initialPost.content : initialDraft?.content || "");
  const [selectedImage, setSelectedImage] = useState<string | undefined>(initialPost?.imageUrl || initialDraft?.imageUrl);
  const [videoUrl, setVideoUrl] = useState<string | undefined>(initialPost?.videoUrl || initialDraft?.videoUrl);
  const [attachments, setAttachments] = useState<AttachmentItem[]>(initialPost?.attachments || []);
  const [currentQuotedPost, setCurrentQuotedPost] = useState<Post | null>(quotedPost || null);
  const [isAiPolishing, setIsAiPolishing] = useState(false);
  const [showFormatPreview, setShowFormatPreview] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  
  // Filter pages that current user owns or is an admin/editor of
  const myManageablePages = pages.filter(
    (p) =>
      p.status === "approved" &&
      user &&
      (p.ownerId === user.id || p.members?.some((m) => m.userId === user.id && (m.role === "admin" || m.role === "editor")))
  );

  // Identity selector state (personal user vs fan page)
  const [selectedPageId, setSelectedPageId] = useState<string | null>(
    initialPost?.pageId || initialPageId || null
  );
  const [showIdentityMenu, setShowIdentityMenu] = useState(false);
  const [fanClubOnly, setFanClubOnly] = useState<boolean>(!!initialPost?.fanClubOnly);
  const [fanClubPriority, setFanClubPriority] = useState<boolean>(!!initialPost?.fanClubPriority);

  const activeSelectedPage = myManageablePages.find((p) => p.id === selectedPageId) || null;
  
  // Book / Card style states
  const [showCardStylePanel, setShowCardStylePanel] = useState(!!initialPost?.cardStyle);
  const [cardBg, setCardBg] = useState(initialPost?.cardStyle?.bg || "#ffffff");
  const [cardTitle, setCardTitle] = useState(initialPost?.cardStyle?.title || "");

  // Poll states
  const [showPollPanel, setShowPollPanel] = useState(!!initialPost?.poll);
  const [pollOptions, setPollOptions] = useState<string[]>(
    initialPost?.poll?.options?.map((o) => o.text) || ["選項 1", "選項 2"]
  );
  const [pollDurationMinutes, setPollDurationMinutes] = useState<number>(
    initialPost?.poll?.durationMinutes || 1440 // Default 24 hours
  );

  // Expiration / Clock states
  const [showClockPanel, setShowClockPanel] = useState(!!initialPost?.expiresAt);
  const [storyDurationHours, setStoryDurationHours] = useState<number>(24);

  // Scheduled Publish states
  const toDateTimeLocalValue = (date: Date) => {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
      date.getHours()
    )}:${pad(date.getMinutes())}`;
  };

  const getDefaultScheduledValue = () => {
    const d = new Date(Date.now() + 60 * 60 * 1000);
    d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5, 0, 0);
    return toDateTimeLocalValue(d);
  };

  const initialScheduledFuture =
    initialPost?.scheduledAt && new Date(initialPost.scheduledAt).getTime() > Date.now()
      ? toDateTimeLocalValue(new Date(initialPost.scheduledAt))
      : "";

  const [showSchedulePanel, setShowSchedulePanel] = useState(!!initialScheduledFuture);
  const [scheduledDateTime, setScheduledDateTime] = useState<string>(
    initialScheduledFuture || getDefaultScheduledValue()
  );

  // Location states
  const [postLocation, setPostLocation] = useState<string>(initialPost?.location?.name || "");
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [locationInputText, setLocationInputText] = useState("");
  const [isLocatingGps, setIsLocatingGps] = useState(false);
  const [locationMode, setLocationMode] = useState<"choose" | "input">("choose");

  // Image location & tagged users states
  const [selectedImageLocation, setSelectedImageLocation] = useState<string>(initialPost?.imageLocation || "");
  const [selectedImageTaggedUserIds, setSelectedImageTaggedUserIds] = useState<string[]>(initialPost?.imageTaggedUserIds || []);
  const [showImageMenu, setShowImageMenu] = useState(false);
  const [showImageLocationModal, setShowImageLocationModal] = useState(false);
  const [imageLocationInput, setImageLocationInput] = useState("");
  const [showImageTagUserModal, setShowImageTagUserModal] = useState(false);
  const [tagUserSearch, setTagUserSearch] = useState("");
  const [showTaggedUsersPreviewModal, setShowTaggedUsersPreviewModal] = useState(false);
  const resolvedImageTaggedUsers = React.useMemo(() => {
    const seen = new Set<string>();
    const list: User[] = [];
    selectedImageTaggedUserIds.forEach((uId) => {
      if (!uId || seen.has(uId)) return;
      const found = allUsers.find((x) => x.id === uId);
      if (found) {
        seen.add(uId);
        list.push(found);
      }
    });
    return list;
  }, [selectedImageTaggedUserIds, allUsers]);

  const handleFetchGpsLocation = () => {
    if (!navigator.geolocation) {
      showToast("您的瀏覽器不支援 GPS 地理定位，請手動輸入地點名稱。", "warning");
      setLocationMode("input");
      return;
    }
    setIsLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const lat = pos.coords.latitude;
          const lon = pos.coords.longitude;
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&accept-language=zh-TW`
          );
          if (res.ok) {
            const data = await res.json();
            const addr = data.address || {};
            const locName =
              addr.city ||
              addr.town ||
              addr.suburb ||
              addr.county ||
              addr.district ||
              addr.road ||
              data.display_name?.split(",")[0] ||
              "目前位置";
            setPostLocation(locName);
            setShowLocationModal(false);
          } else {
            setPostLocation("目前位置");
            setShowLocationModal(false);
          }
        } catch {
          setPostLocation("目前位置");
          setShowLocationModal(false);
        } finally {
          setIsLocatingGps(false);
        }
      },
      (err) => {
        console.warn("GPS error:", err);
        setIsLocatingGps(false);
        showToast("無法取得 GPS 定位權限，請改為手動輸入地點名稱。", "warning");
        setLocationMode("input");
      },
      { timeout: 8000 }
    );
  };

  // Visibility & Bottom sheet states
  const [visibility, setVisibility] = useState<PostVisibility>(
    initialPost?.visibility || (initialPost?.isPrivate ? "private" : "public")
  );
  const [showVisibilityBottomSheet, setShowVisibilityBottomSheet] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<string>("");
  const [uploadProgressText, setUploadProgressText] = useState<string>("");
  const [showMutedNoticeModal, setShowMutedNoticeModal] = useState(false);

  // Mention Popup states
  const [showMentionPopup, setShowMentionPopup] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const [mentionIndex, setMentionIndex] = useState(-1);

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setContent(val);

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
      const prefix = content.slice(0, mentionIndex);
      const textAfterMention = content.slice(mentionIndex);
      const restOfText = textAfterMention.replace(/^@[^\s]*/, "");
      setContent(prefix + handleToInsert + restOfText);
    }
    setShowMentionPopup(false);
  };

  const currentHashtags = extractHashtags(content);

  // 1. Image upload
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const compressedDataUrl = await compressImage(file, 1200, 1200, 0.85);
        setSelectedImage(compressedDataUrl);
      } catch (err) {
        console.error("Post image compression failed:", err);
      }
    }
  };

  const [warningModal, setWarningModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
  }>({
    isOpen: false,
    title: "",
    message: "",
  });

  const showWarning = (title: string, message: string) => {
    setWarningModal({
      isOpen: true,
      title,
      message,
    });
  };

  // 2. Video upload (4-tier limit: 25MB / 50MB / 200MB / 1GB)
  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const maxMb = planLimits.postUploadLimitMb;
    const maxSizeBytes = maxMb * 1024 * 1024;
    if (file.size > maxSizeBytes) {
      showWarning(
        "檔案容量超過限制",
        `目前方案（${planLimits.name}）的單一影片上傳上限為 ${formatUploadLimitLabel(maxMb)}！您選取的影片為 ${(file.size / (1024 * 1024)).toFixed(1)}MB。升級方案可解鎖更大容量。`
      );
      e.target.value = "";
      return;
    }

    if (file.size > 400 * 1024) {
      try {
        setUploadProgressText(`影片上傳至雲端中 (0%)...`);
        const downloadUrl = await uploadFileToStorage(file, "posts/videos", (pct) => {
          setUploadProgressText(`影片上傳至雲端中 (${pct}%)...`);
        });
        setVideoUrl(downloadUrl);
      } catch (err: any) {
        showWarning("影片上傳失敗", err?.message || "請確認網路連線或稍後再試");
      } finally {
        setUploadProgressText("");
        e.target.value = "";
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      if (event.target?.result) {
        setVideoUrl(event.target.result as string);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  // 3. Attachment file upload (4-tier limit: 25MB / 50MB / 200MB / 1GB)
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const maxMb = planLimits.postUploadLimitMb;
    const maxSizeBytes = maxMb * 1024 * 1024;

    for (const file of Array.from(files) as File[]) {
      if (file.size > maxSizeBytes) {
        showWarning(
          "檔案容量超過限制",
          `目前方案（${planLimits.name}）的檔案上傳上限為 ${formatUploadLimitLabel(maxMb)}！「${file.name}」大小為 ${(file.size / (1024 * 1024)).toFixed(1)}MB。升級方案可解鎖更大容量。`
        );
        continue;
      }

      const isImg = file.type.startsWith("image/");
      if (file.size > 400 * 1024) {
        try {
          setUploadProgressText(`附件「${file.name}」上傳中 (0%)...`);
          const url = await uploadFileToStorage(file, "posts/attachments", (pct) => {
            setUploadProgressText(`附件「${file.name}」上傳中 (${pct}%)...`);
          });
          const newAttachment: AttachmentItem = {
            id: `att_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
            name: file.name,
            type: file.type || "application/octet-stream",
            size: file.size,
            url,
            isImage: isImg,
          };
          setAttachments((prev) => [...prev, newAttachment]);
        } catch (err: any) {
          showWarning("附件上傳失敗", err?.message || "檔案上傳至雲端失敗，請重試");
        } finally {
          setUploadProgressText("");
        }
      } else {
        await new Promise<void>((resolve) => {
          const reader = new FileReader();
          reader.onload = (event) => {
            const url = (event.target?.result as string) || "";
            const newAttachment: AttachmentItem = {
              id: `att_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
              name: file.name,
              type: file.type || "application/octet-stream",
              size: file.size,
              url,
              isImage: isImg,
            };
            setAttachments((prev) => [...prev, newAttachment]);
            resolve();
          };
          reader.readAsDataURL(file);
        });
      }
    }
    e.target.value = "";
  };

  const handleRemoveAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  };

  // Poll handlers
  const handleAddPollOption = () => {
    if (pollOptions.length >= 5) return;
    setPollOptions((prev) => [...prev, `選項 ${prev.length + 1}`]);
  };

  const handleRemovePollOption = (index: number) => {
    if (pollOptions.length <= 2) return; // Keep at least 2
    setPollOptions((prev) => prev.filter((_, i) => i !== index));
  };

  const handlePollOptionChange = (index: number, val: string) => {
    if (val.length > 15) return; // Max 15 chars
    const updated = [...pollOptions];
    updated[index] = val;
    setPollOptions(updated);
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() && !cardTitle.trim()) return;

    const muteUntilMs = user?.mutedUntil ? new Date(user.mutedUntil).getTime() : NaN;
    const isMutedActive = Boolean(
      user?.isMuted && (!user.mutedUntil || isNaN(muteUntilMs) || muteUntilMs > Date.now())
    );
    if (isMutedActive) {
      setShowMutedNoticeModal(true);
      return;
    }

    // Validate poll options if poll panel is active
    if (showPollPanel && pollOptions.length >= 2) {
      const trimmedOpts = pollOptions.map((opt) => opt.trim());
      if (trimmedOpts.some((opt) => opt.length === 0)) {
        showWarning(
          "投票選項不可空白",
          "投票活動的選項長方條內不能包含空白選項，請為每個長方條輸入選項名稱！"
        );
        return;
      }

      const lowerOpts = trimmedOpts.map((opt) => opt.toLowerCase());
      const uniqueOpts = new Set(lowerOpts);
      if (uniqueOpts.size < lowerOpts.length) {
        showWarning(
          "投票選項名稱重複",
          "票選活動的選項內容不可以重複！請修改重複的長方條選項名稱，確保每一個選項皆不相同。"
        );
        return;
      }
    }

    // Validate scheduled publish time if enabled
    let scheduledAtIso: string | undefined = undefined;
    if (showSchedulePanel) {
      if (!scheduledDateTime) {
        showWarning("尚未選擇排程時間", "請選擇要發布的日期與時間，或取消排程改為立即發布。");
        return;
      }
      const parsedMs = new Date(scheduledDateTime).getTime();
      if (Number.isNaN(parsedMs) || parsedMs <= Date.now() + 30 * 1000) {
        showWarning(
          "排程時間必須在未來",
          "請選擇晚於目前時間至少 1 分鐘的日期與時間，或點擊「取消排程」改為立即發布。"
        );
        return;
      }
      if (planLimits.maxScheduleDays <= 0) {
        showWarning(
          "目前方案不支援排程發文",
          "升級至 ualbber plus 以上即可使用排程發文功能（最長可排程 365 天）。"
        );
        return;
      }
      const maxFutureMs = Date.now() + planLimits.maxScheduleDays * 24 * 60 * 60 * 1000;
      if (parsedMs > maxFutureMs) {
        showWarning(
          "超過排程天數上限",
          `目前方案（${planLimits.name}）最長可排程 ${planLimits.maxScheduleDays} 天內發布。`
        );
        return;
      }
      scheduledAtIso = new Date(parsedMs).toISOString();
    }

    setIsSubmitting(true);
    const isPrivate = visibility === "private";

    setSubmitStatus(
      scheduledAtIso
        ? isEditMode
          ? "正在更新排程貼文..."
          : "正在儲存排程貼文..."
        : isPrivate
        ? isEditMode
          ? "正為您更新私人貼文..."
          : "正為您發布私人貼文..."
        : isEditMode
        ? "安全審查中：正在檢查更新後內容..."
        : "安全審查中：正在檢查內容與分級..."
    );

    const basePublishTimeMs = scheduledAtIso ? new Date(scheduledAtIso).getTime() : Date.now();

    // Prepare poll object if poll enabled
    let pollData: PollData | undefined = undefined;
    if (showPollPanel && pollOptions.length >= 2) {
      const existingPoll = initialPost?.poll;
      const existingTexts = existingPoll?.options?.map((o) => o.text.trim()) || [];
      const newTexts = pollOptions.map((o) => o.trim());
      const pollUnchanged =
        !!existingPoll &&
        existingTexts.length === newTexts.length &&
        existingTexts.every((t, i) => t === newTexts[i]) &&
        existingPoll.durationMinutes === pollDurationMinutes;

      if (pollUnchanged && existingPoll) {
        pollData = existingPoll;
      } else {
        const expiresAt = new Date(basePublishTimeMs + pollDurationMinutes * 60 * 1000).toISOString();
        pollData = {
          id: existingPoll?.id || `poll_${Date.now()}`,
          options: newTexts.map((optText, idx) => ({
            id: `opt_${idx}_${Date.now()}`,
            text: optText,
            votes: 0,
            votedUserIds: [],
          })),
          durationMinutes: pollDurationMinutes,
          expiresAt,
          isEnded: false,
        };
      }
    }

    // Prepare card style if book icon used
    let cardStyle: CardStyleConfig | undefined = undefined;
    if (showCardStylePanel) {
      cardStyle = {
        bg: cardBg,
        title: cardTitle.trim() || undefined,
      };
    }

    // Prepare expiresAt if clock story duration enabled
    let expiresAt: string | undefined = undefined;
    if (showClockPanel) {
      expiresAt = new Date(basePublishTimeMs + storyDurationHours * 60 * 60 * 1000).toISOString();
    }

    try {
      await onSubmitPost({
        content: content.trim(),
        imageUrl: selectedImage,
        videoUrl,
        attachments: attachments.length > 0 ? attachments : undefined,
        cardStyle,
        poll: pollData,
        expiresAt,
        scheduledAt: scheduledAtIso,
        location: postLocation.trim() ? { name: postLocation.trim() } : undefined,
        imageLocation: selectedImageLocation.trim() || undefined,
        imageTaggedUserIds: resolvedImageTaggedUsers.length > 0 ? resolvedImageTaggedUsers.map((u) => u.id) : undefined,
        visibility,
        isPrivate,
        hashtags: currentHashtags,
        postId: initialPost?.id,
        pageId: activeSelectedPage ? activeSelectedPage.id : undefined,
        pageName: activeSelectedPage ? activeSelectedPage.name : undefined,
        pageAvatar: activeSelectedPage ? activeSelectedPage.avatar : undefined,
        pageHandle: activeSelectedPage ? formatHandle(activeSelectedPage.handle || activeSelectedPage.name, "@page") : undefined,
        isPagePost: !!activeSelectedPage,
        fanClubOnly: !!activeSelectedPage && fanClubOnly,
        fanClubPriority: !!activeSelectedPage && fanClubPriority,
        sharedPost: currentQuotedPost
          ? {
              id: currentQuotedPost.id,
              authorId: currentQuotedPost.authorId,
              authorName: currentQuotedPost.authorName,
              authorAvatar: currentQuotedPost.authorAvatar,
              authorHandle: currentQuotedPost.authorHandle,
              content: currentQuotedPost.content,
              imageUrl: currentQuotedPost.imageUrl,
              createdAt: currentQuotedPost.createdAt,
            }
          : initialPost?.sharedPost,
      });
    } catch (err) {
      console.error(err);
      setSubmitStatus(isEditMode ? "修改更新遭遇問題，請稍後重試" : "發布遭遇問題，請稍後重試");
    } finally {
      setIsSubmitting(false);
    }
  };

  const getVisibilityLabel = (vis: PostVisibility) => {
    switch (vis) {
      case "public":
        return "大家都可以看";
      case "friends":
        return "只有我的朋友才能看";
      case "private":
        return "只有我自己能看";
    }
  };

  const getVisibilityIcon = (vis: PostVisibility) => {
    switch (vis) {
      case "public":
        return <Globe className="w-4 h-4 text-emerald-600" />;
      case "friends":
        return <Users className="w-4 h-4 text-blue-600" />;
      case "private":
        return <Lock className="w-4 h-4 text-slate-600" />;
    }
  };

  const selectedBgObj = BG_COLORS.find((c) => c.value === cardBg) || BG_COLORS[0];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Header Navigation */}
      <header className="sticky top-0 z-30 bg-white border-b border-emerald-100 px-4 py-3 shadow-xs">
        <div className="max-w-xl mx-auto flex items-center justify-between">
          <button
            onClick={onBack}
            disabled={isSubmitting}
            className="flex items-center gap-1.5 text-slate-600 hover:text-emerald-600 text-sm font-medium transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>返回</span>
          </button>

          <h1 className="text-base font-bold text-slate-800 flex items-center gap-1">
            {isEditMode ? "修改貼文內容" : "發布新貼文"}
            {isEditMode ? <Edit3 className="w-4 h-4 text-emerald-500" /> : <Sparkles className="w-4 h-4 text-emerald-500" />}
          </h1>

          <button
            onClick={handleSubmit}
            disabled={isSubmitting || (!content.trim() && !cardTitle.trim())}
            className={`flex items-center gap-1.5 text-white text-sm font-bold px-4 py-1.5 rounded-full shadow-sm transition-all cursor-pointer disabled:bg-slate-300 ${
              showSchedulePanel
                ? "bg-indigo-600 hover:bg-indigo-700 shadow-indigo-200"
                : "bg-emerald-500 hover:bg-emerald-600 shadow-emerald-200"
            }`}
          >
            {isSubmitting ? (
              <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : showSchedulePanel ? (
              <CalendarClock className="w-4 h-4" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span>
              {isSubmitting
                ? showSchedulePanel
                  ? "排程儲存中"
                  : isEditMode
                  ? "更新審查中"
                  : "審查發布中"
                : showSchedulePanel
                ? isEditMode
                  ? "更新排程"
                  : "排程發布"
                : isEditMode
                ? "儲存修改"
                : "發布"}
            </span>
          </button>
        </div>
      </header>

      {/* Main Form Content */}
      <main className="flex-1 max-w-xl w-full mx-auto p-4 space-y-4 pb-24">
        {/* Status notice card when submitting or uploading large file */}
        {(isSubmitting || uploadProgressText) && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-3 animate-pulse">
            <Sparkles className="w-5 h-5 text-emerald-600 shrink-0" />
            <div className="text-xs text-emerald-800 font-medium">
              {uploadProgressText || submitStatus}
            </div>
          </div>
        )}

        {/* Identity Selector Banner (Personal vs Fan Pages) */}
        {user && myManageablePages.length > 0 && !isEditMode && (
          <div className="bg-white rounded-2xl p-3 border border-slate-200 shadow-xs relative">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-xs font-semibold text-slate-500 shrink-0">發布身分：</span>
                <button
                  type="button"
                  onClick={() => setShowIdentityMenu((prev) => !prev)}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-all cursor-pointer border border-slate-200/80 min-w-0"
                >
                  <img
                    src={
                      activeSelectedPage
                        ? activeSelectedPage.avatar
                        : user.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=100&q=80"
                    }
                    alt={activeSelectedPage ? activeSelectedPage.name : user.name}
                    className="w-5 h-5 rounded-full object-cover shrink-0 border border-white"
                  />
                  <span className="truncate max-w-[140px] sm:max-w-[200px]">
                    {activeSelectedPage ? activeSelectedPage.name : user.name}
                  </span>
                  {activeSelectedPage && (
                    <span className="bg-emerald-100 text-emerald-800 text-[10px] px-1.5 py-0.5 rounded-md font-bold shrink-0">
                      粉專
                    </span>
                  )}
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                </button>
              </div>

              {activeSelectedPage && (
                <button
                  type="button"
                  onClick={() => setSelectedPageId(null)}
                  className="text-[11px] font-semibold text-slate-500 hover:text-emerald-600 transition-colors cursor-pointer"
                >
                  切換回個人
                </button>
              )}
            </div>

            {/* Dropdown Identity Menu */}
            {showIdentityMenu && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowIdentityMenu(false)}
                />
                <div className="absolute left-3 right-3 top-full mt-1.5 z-[45] bg-white rounded-2xl shadow-xl border border-slate-200 p-2 space-y-1 animate-fadeIn">
                  <div className="text-[11px] font-bold text-slate-400 px-2 py-1">
                    選擇發文身分
                  </div>

                  {/* Option: Personal Account */}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPageId(null);
                      setShowIdentityMenu(false);
                    }}
                    className={`w-full p-2.5 rounded-xl text-left flex items-center justify-between transition-colors cursor-pointer ${
                      selectedPageId === null ? "bg-emerald-50 text-emerald-950 font-bold border border-emerald-200" : "hover:bg-slate-50 text-slate-800"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <img
                        src={user.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=100&q=80"}
                        alt={user.name}
                        className="w-7 h-7 rounded-full object-cover border"
                      />
                      <div>
                        <p className="text-xs font-bold text-slate-800">{user.name} (個人帳號)</p>
                        <p className="text-[10px] text-slate-400">@{user.username || "user"}</p>
                      </div>
                    </div>
                    {selectedPageId === null && <Check className="w-4 h-4 text-emerald-600" />}
                  </button>

                  <div className="border-t border-slate-100 my-1 pt-1">
                    <div className="text-[11px] font-bold text-slate-400 px-2 py-1 flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5 text-emerald-600" />
                      您管理的粉絲專頁 ({myManageablePages.length})
                    </div>
                    {myManageablePages.map((page) => (
                      <button
                        key={page.id}
                        type="button"
                        onClick={() => {
                          setSelectedPageId(page.id);
                          setShowIdentityMenu(false);
                        }}
                        className={`w-full p-2.5 rounded-xl text-left flex items-center justify-between transition-colors cursor-pointer ${
                          selectedPageId === page.id ? "bg-emerald-50 text-emerald-950 font-bold border border-emerald-200" : "hover:bg-slate-50 text-slate-800"
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <img
                            src={page.avatar}
                            alt={page.name}
                            className="w-7 h-7 rounded-full object-cover border"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-800 truncate">{page.name}</p>
                            <p className="text-[10px] text-slate-400">{formatHandle(page.handle || page.name, "@page")} • {page.ownerId === user.id ? "建立者/管理員" : "編輯者"}</p>
                          </div>
                        </div>
                        {selectedPageId === page.id && <Check className="w-4 h-4 text-emerald-600" />}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* Fan Club exclusive options if fan page selected */}
            {activeSelectedPage && activeSelectedPage.fanClubSettings?.enabled && (
              <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-3 text-xs">
                <label className="flex items-center gap-1.5 cursor-pointer text-amber-900 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-xl font-medium hover:bg-amber-100 transition-colors">
                  <input
                    type="checkbox"
                    checked={fanClubOnly}
                    onChange={(e) => {
                      setFanClubOnly(e.target.checked);
                      if (e.target.checked) setFanClubPriority(false);
                    }}
                    className="rounded text-amber-600 focus:ring-amber-500 w-3.5 h-3.5"
                  />
                  <Crown className="w-3.5 h-3.5 text-amber-600" />
                  <span>僅限粉絲俱樂部會員可看</span>
                </label>

                {!fanClubOnly && (
                  <label className="flex items-center gap-1.5 cursor-pointer text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-xl font-medium hover:bg-emerald-100 transition-colors">
                    <input
                      type="checkbox"
                      checked={fanClubPriority}
                      onChange={(e) => setFanClubPriority(e.target.checked)}
                      className="rounded text-emerald-600 focus:ring-emerald-500 w-3.5 h-3.5"
                    />
                    <Star className="w-3.5 h-3.5 text-emerald-600" />
                    <span>粉絲俱樂部優先排序置頂</span>
                  </label>
                )}
              </div>
            )}
          </div>
        )}

        {/* Text / Card Editor Area */}
        {(() => {
          const hasCustomCardBg = showCardStylePanel && cardBg !== "#ffffff";
          const isCustomDarkCard = hasCustomCardBg && isDarkBgColor(cardBg);
          return (
        <div
          className={`relative rounded-2xl border p-4 shadow-xs transition-all duration-300 min-h-[220px] flex flex-col justify-between ${
            hasCustomCardBg
              ? ""
              : "bg-white border-slate-200 text-slate-900"
          }`}
          style={
            hasCustomCardBg
              ? {
                  background: cardBg,
                  borderColor: selectedBgObj?.border || "#e2e8f0",
                  color: isCustomDarkCard ? "#ffffff" : "#0f172a",
                }
              : undefined
          }
        >
          {/* Centered Top Title if Book / Card Style enabled */}
          {showCardStylePanel && (
            <div className="mb-3 text-center">
              <input
                type="text"
                value={cardTitle}
                onChange={(e) => setCardTitle(e.target.value)}
                placeholder="輸入文章/貼文標題..."
                className={`w-full text-center text-lg font-extrabold bg-transparent focus:outline-none border-b border-slate-200/40 pb-1 ${
                  hasCustomCardBg
                    ? isCustomDarkCard
                      ? "placeholder-slate-300/80 text-white"
                      : "placeholder-slate-400 !text-slate-900"
                    : "placeholder-slate-400 text-slate-900"
                }`}
              />
            </div>
          )}

          {/* Main Content Text Area */}
          <div className="relative">
            <textarea
              value={content}
              onChange={handleTextChange}
              placeholder="分享此刻的快樂心情...（輸入 @ 可標記好友或 AI，輸入 #hashtag 可建立標籤）"
              className={`w-full min-h-[140px] resize-none bg-transparent text-sm focus:outline-none leading-relaxed ${
                hasCustomCardBg
                  ? isCustomDarkCard
                    ? "placeholder-slate-300/70 text-white"
                    : "placeholder-slate-400 !text-slate-800"
                  : "placeholder-slate-400 text-slate-800"
              }`}
            />
            {showMentionPopup && (
              <MentionPopup
                users={allUsers}
                currentUser={user}
                query={mentionQuery}
                onSelectUser={handleSelectMentionUser}
                onClose={() => setShowMentionPopup(false)}
                placement="bottom"
              />
            )}
          </div>

          {/* Inserted Quoted Post Preview in Editor */}
          {currentQuotedPost && (
            <div className="relative mt-2 p-3 bg-slate-50 border border-slate-200 rounded-2xl text-slate-800 text-xs shadow-xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200/60 mb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={currentQuotedPost.authorAvatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80"}
                    alt={currentQuotedPost.authorName}
                    className="w-6 h-6 rounded-full object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <span className="font-bold text-slate-900 mr-1 truncate">{currentQuotedPost.authorName}</span>
                    <span className="text-[10px] text-slate-400 truncate">{currentQuotedPost.authorHandle}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[10px] font-bold text-violet-700 bg-violet-100 px-2 py-0.5 rounded-full">
                    已引用貼文
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentQuotedPost(null);
                      onClearQuotedPost?.();
                    }}
                    className="p-1 hover:bg-slate-200 text-slate-400 hover:text-slate-600 rounded-full cursor-pointer transition-colors"
                    title="移除引用貼文"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <p className="line-clamp-3 text-slate-700 whitespace-pre-line leading-relaxed">
                {currentQuotedPost.content}
              </p>
              {currentQuotedPost.imageUrl && (
                <div className="mt-2 rounded-xl overflow-hidden max-h-36 bg-slate-100 border border-slate-200/60">
                  <img
                    src={currentQuotedPost.imageUrl}
                    alt="引用貼文圖片"
                    className="w-full max-h-36 object-cover"
                  />
                </div>
              )}
            </div>
          )}

          {/* Image preview in creator */}
          {selectedImage && (
            <div className="relative mt-2 rounded-xl overflow-hidden max-h-64 border border-slate-200/80 group">
              <img src={selectedImage} alt="Image Preview" className="w-full h-full object-cover" />

              {/* Top-Right: Three Dots Menu Button */}
              <div className="absolute top-2 right-2 flex items-center gap-1.5 z-10">
                <button
                  type="button"
                  onClick={() => setShowImageMenu((prev) => !prev)}
                  className="bg-slate-900/70 hover:bg-slate-900 text-white p-1.5 rounded-full transition-colors cursor-pointer backdrop-blur-xs shadow-md"
                  title="圖片選項 (連結景點 / 標記使用者 / 刪除)"
                >
                  <MoreVertical className="w-4 h-4" />
                </button>

                {/* Dropdown Menu */}
                {showImageMenu && (
                  <>
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setShowImageMenu(false)}
                    />
                    <div className="absolute right-0 top-full mt-1 z-20 w-48 bg-white rounded-2xl shadow-xl border border-slate-100 py-1.5 text-xs text-slate-700 font-medium animate-fadeIn">
                      <button
                        type="button"
                        onClick={() => {
                          setShowImageMenu(false);
                          setImageLocationInput(selectedImageLocation);
                          setShowImageLocationModal(true);
                        }}
                        className="w-full px-3.5 py-2 flex items-center gap-2 hover:bg-slate-50 transition-colors text-left cursor-pointer"
                      >
                        <MapPin className="w-4 h-4 text-emerald-500" />
                        <span>連結景點地點</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowImageMenu(false);
                          setShowImageTagUserModal(true);
                        }}
                        className="w-full px-3.5 py-2 flex items-center gap-2 hover:bg-slate-50 transition-colors text-left cursor-pointer"
                      >
                        <UserCheck className="w-4 h-4 text-blue-500" />
                        <span>標記使用者 (@)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowImageMenu(false);
                          setSelectedImage(undefined);
                          setSelectedImageLocation("");
                          setSelectedImageTaggedUserIds([]);
                        }}
                        className="w-full px-3.5 py-2 flex items-center gap-2 hover:bg-rose-50 text-rose-600 transition-colors text-left cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4 text-rose-500" />
                        <span>刪除照片</span>
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* Bottom-Right Overlay: Image Location & Tagged Users Badges */}
              <div className="absolute bottom-2 right-2 flex flex-col items-end gap-1 z-10 pointer-events-auto">
                {selectedImageLocation && (
                  <span className="bg-slate-900/80 backdrop-blur-md text-white text-[11px] font-semibold px-2.5 py-1 rounded-full flex items-center gap-1 shadow-md">
                    <MapPin className="w-3 h-3 text-emerald-400" />
                    <span>{selectedImageLocation}</span>
                  </span>
                )}

                {resolvedImageTaggedUsers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowTaggedUsersPreviewModal(true)}
                    className="bg-slate-900/80 hover:bg-slate-900 backdrop-blur-md text-white text-[11px] font-semibold px-2.5 py-1 rounded-full flex items-center gap-1.5 shadow-md cursor-pointer transition-transform active:scale-95"
                  >
                    {resolvedImageTaggedUsers.length >= 3 ? (
                      <div className="flex items-center -space-x-1.5">
                        {resolvedImageTaggedUsers.slice(0, 3).map((u) => (
                          <img
                            key={u.id}
                            src={u.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=100&q=80"}
                            alt={u.name}
                            className="w-4 h-4 rounded-full border border-white object-cover"
                          />
                        ))}
                      </div>
                    ) : null}
                    <span>
                      {resolvedImageTaggedUsers.length === 1
                        ? resolvedImageTaggedUsers[0].name
                        : resolvedImageTaggedUsers.length === 2
                        ? `${resolvedImageTaggedUsers[0].name} 和 ${resolvedImageTaggedUsers[1].name} 的合照`
                        : `等 ${resolvedImageTaggedUsers.length} 人的合照`}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Post Location Tag Badge with Pencil edit button */}
          {postLocation && (
            <div className="mt-2.5 flex items-center gap-2">
              <p className="text-xs font-semibold text-emerald-800 bg-emerald-50/90 border border-emerald-200/90 rounded-xl px-3 py-1.5 inline-flex items-center gap-2 shadow-2xs">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>{postLocation}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setLocationInputText(postLocation);
                    setLocationMode("input");
                    setShowLocationModal(true);
                  }}
                  className="p-0.5 text-emerald-600 hover:text-emerald-950 transition-colors cursor-pointer"
                  title="修改地點"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPostLocation("")}
                  className="p-0.5 text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
                  title="移除地點"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </p>
            </div>
          )}

          {/* Video preview in creator */}
          {videoUrl && (
            <div className="relative mt-2 rounded-xl overflow-hidden max-h-56 border border-slate-200/80 bg-black">
              <video src={videoUrl} controls className="w-full max-h-56 object-contain" />
              <button
                type="button"
                onClick={() => setVideoUrl(undefined)}
                className="absolute top-2 right-2 bg-slate-900/80 hover:bg-rose-600 text-white p-1.5 rounded-full transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Attachment list displayed inside <p> / box with thumbnail left & name/format right */}
          {attachments.length > 0 && (
            <div className="mt-3 pt-3 border-t border-slate-200/60 space-y-2">
              <p className="text-xs font-semibold text-slate-500 mb-1">夾帶附件檔案 ({attachments.length})：</p>
              <div className="space-y-1.5">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center justify-between p-2 rounded-xl bg-slate-50/80 border border-slate-200/70"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {att.isImage ? (
                        <img src={att.url} alt={att.name} className="w-9 h-9 rounded-lg object-cover shrink-0 border" />
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                          <Paperclip className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0 text-left">
                        <p className="text-xs font-bold text-slate-700 truncate">{att.name}</p>
                        <p className="text-[11px] text-slate-400">
                          {att.type.split("/")[1] || "FILE"} • {formatFileSize(att.size)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveAttachment(att.id)}
                      className="p-1 text-slate-400 hover:text-rose-500 transition-colors cursor-pointer ml-2"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Hashtags & Paired Markdown Format Preview */}
          {(currentHashtags.length > 0 || showFormatPreview) && (
            <div className="mt-2 pt-2 border-t border-slate-100 space-y-2">
              {currentHashtags.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-400 font-medium">偵測標籤：</span>
                  {currentHashtags.map((tag) => (
                    <span
                      key={tag}
                      className="bg-emerald-50 text-emerald-700 text-xs px-2 py-0.5 rounded-md font-medium border border-emerald-200"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
              {showFormatPreview && content.trim() && (
                <div className="p-3 rounded-xl bg-slate-50/90 border border-slate-200/80 text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                  <div className="text-[10px] font-bold text-slate-400 mb-1">
                    成對排版預覽（**加粗**・*斜體*・`代碼`・~~刪除線~~）
                  </div>
                  {renderPairedInlineMarkdown(content, {}, "compose-prev")}
                </div>
              )}
            </div>
          )}

          {/* Tiered Writing & Draft Quick Bar */}
          {!isEditMode && (
            <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {onSaveDraft && user && (
                  <button
                    type="button"
                    disabled={isSavingDraft || (!content.trim() && !selectedImage && !videoUrl)}
                    onClick={async () => {
                      if (!initialDraft && draftCount >= planLimits.maxDrafts) {
                        showWarning(
                          "草稿箱已滿",
                          `目前方案（${planLimits.name}）最多可儲存 ${planLimits.maxDrafts} 篇草稿，升級可擴充容量。`
                        );
                        return;
                      }
                      setIsSavingDraft(true);
                      try {
                        await onSaveDraft({
                          id: initialDraft?.id,
                          authorId: user.id,
                          content,
                          hashtags: currentHashtags,
                          imageUrl: selectedImage,
                          videoUrl,
                          visibility,
                        });
                        showToast("已儲存至草稿箱！", "success");
                      } finally {
                        setIsSavingDraft(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{isSavingDraft ? "儲存中..." : `存草稿 (${draftCount}/${planLimits.maxDrafts})`}</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={isAiPolishing || !content.trim()}
                  onClick={async () => {
                    if (!canRewriteAi) {
                      showWarning("PRO 專屬功能", "升級至 ualbber pro 以上即可使用語氣改寫功能。");
                      return;
                    }
                    setIsAiPolishing(true);
                    try {
                      const headers = await getAuthHeaders(true);
                      const resp = await fetch("/api/ai/studio-assist", {
                        method: "POST",
                        headers,
                        body: JSON.stringify({
                          mode: "rewrite_tone",
                          content: content.trim(),
                          tone: "自然親切、易讀且有互動感",
                        }),
                      });
                      const data = await resp.json();
                      if (!resp.ok || !data?.result) {
                        showToast(data?.error || "改寫失敗，請稍後再試。", "error");
                        return;
                      }
                      setContent(String(data.result));
                      setShowFormatPreview(true);
                      showToast("已完成語氣改寫！", "success");
                    } catch {
                      showToast("連線失敗，請稍後再試。", "error");
                    } finally {
                      setIsAiPolishing(false);
                    }
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                    canRewriteAi
                      ? "bg-violet-50 hover:bg-violet-100 text-violet-700 border border-violet-200"
                      : "bg-slate-50 text-slate-400 border border-slate-200"
                  }`}
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>{isAiPolishing ? "處理中..." : "語氣改寫"}</span>
                </button>

                <button
                  type="button"
                  disabled={isAiPolishing || !content.trim()}
                  onClick={async () => {
                    if (!canBrandVoiceAi) {
                      showWarning("MAX 專屬功能", "升級至 ualbber max 官方認證即可套用品牌風格記憶潤飾文案。");
                      return;
                    }
                    setIsAiPolishing(true);
                    try {
                      const headers = await getAuthHeaders(true);
                      const resp = await fetch("/api/ai/studio-assist", {
                        method: "POST",
                        headers,
                        body: JSON.stringify({
                          mode: "brand_voice_draft",
                          content: content.trim(),
                          brandVoice: user?.brandVoice,
                        }),
                      });
                      const data = await resp.json();
                      if (!resp.ok || !data?.result) {
                        showToast(data?.error || "潤飾失敗，請稍後再試。", "error");
                        return;
                      }
                      setContent(String(data.result));
                      setShowFormatPreview(true);
                      showToast("已套用品牌風格潤飾！", "success");
                    } catch {
                      showToast("連線失敗，請稍後再試。", "error");
                    } finally {
                      setIsAiPolishing(false);
                    }
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                    canBrandVoiceAi
                      ? "bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200"
                      : "bg-slate-50 text-slate-400 border border-slate-200"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>品牌風格</span>
                </button>

                {content.trim() && (
                  <button
                    type="button"
                    onClick={() => setShowFormatPreview((prev) => !prev)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer border ${
                      showFormatPreview
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-white hover:bg-slate-50 text-slate-600 border-slate-200"
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{showFormatPreview ? "隱藏預覽" : "排版預覽"}</span>
                  </button>
                )}
              </div>
              <span className="text-[10px] font-bold text-slate-400">
                單檔上限 {formatUploadLimitLabel(planLimits.postUploadLimitMb)}
              </span>
            </div>
          )}
        </div>
          );
        })()}

        {/* Book / Card Style Settings Drawer */}
        {showCardStylePanel && (
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 space-y-2.5 animate-fadeIn">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
              <span className="flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-emerald-500" />
                文章背景顏色與設定
              </span>
              <button
                type="button"
                onClick={() => setShowCardStylePanel(false)}
                className="text-slate-400 hover:text-slate-600 text-xs"
              >
                關閉樣式
              </button>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              {BG_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setCardBg(c.value)}
                  className={`w-8 h-8 rounded-full border-2 flex items-center justify-center transition-all cursor-pointer ${
                    cardBg === c.value ? "ring-2 ring-emerald-500 scale-110" : "hover:scale-105"
                  }`}
                  style={{ background: c.value, borderColor: c.border }}
                  title={c.label}
                >
                  {cardBg === c.value && (
                    <Check className={`w-4 h-4 ${isDarkBgColor(c.value) ? "text-white" : "text-emerald-700"}`} />
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Poll System Editor Drawer */}
        {showPollPanel && (
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 space-y-3 animate-fadeIn">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <BarChart2 className="w-4 h-4 text-emerald-500" />
                建立投票活動 (最多 5 個選項)
              </span>
              <button
                type="button"
                onClick={() => setShowPollPanel(false)}
                className="text-slate-400 hover:text-rose-500 transition-colors p-1"
                title="刪除整個投票"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            {/* Poll options list */}
            <div className="space-y-2">
              {pollOptions.map((opt, idx) => {
                const trimmed = opt.trim().toLowerCase();
                const isDuplicate =
                  trimmed.length > 0 &&
                  pollOptions.some(
                    (other, oIdx) => oIdx !== idx && other.trim().toLowerCase() === trimmed
                  );

                return (
                  <div key={idx} className="flex items-center gap-2">
                    <div className="flex-1 relative">
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) => handlePollOptionChange(idx, e.target.value)}
                        placeholder={`選項 ${idx + 1} (最多 15 字)`}
                        maxLength={15}
                        className={`w-full bg-slate-50 border rounded-xl px-3 py-2 text-xs font-medium transition-all ${
                          isDuplicate
                            ? "border-rose-400 bg-rose-50/50 text-rose-900 focus:outline-none focus:ring-1 focus:ring-rose-500"
                            : "border-slate-200 text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-400"
                        }`}
                      />
                      <span
                        className={`absolute right-2.5 top-2.5 text-[10px] font-mono ${
                          isDuplicate ? "text-rose-500 font-bold" : "text-slate-400"
                        }`}
                      >
                        {opt.length}/15
                      </span>
                    </div>
                    {pollOptions.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleRemovePollOption(idx)}
                        className="p-2 text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
                        title="刪除此選項"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Duplicate warning helper message */}
            {pollOptions.some((opt, idx) => {
              const trimmed = opt.trim().toLowerCase();
              return (
                trimmed.length > 0 &&
                pollOptions.some(
                  (other, oIdx) => oIdx !== idx && other.trim().toLowerCase() === trimmed
                )
              );
            }) && (
              <p className="text-[11px] font-bold text-rose-600 flex items-center gap-1 pt-0.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                選項名稱不能相同，請為選項設定不同的名稱
              </p>
            )}

            {pollOptions.length < 5 && (
              <button
                type="button"
                onClick={handleAddPollOption}
                className="w-full py-2 border border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/50 text-emerald-700 text-xs font-bold rounded-xl flex items-center justify-center gap-1 transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                新增選項 ({pollOptions.length}/5)
              </button>
            )}

            {/* Poll Duration selector */}
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600">活動時間 (限時)</span>
              <select
                value={pollDurationMinutes}
                onChange={(e) => setPollDurationMinutes(Number(e.target.value))}
                className="bg-slate-100 border border-slate-200 text-slate-700 text-xs rounded-lg px-2.5 py-1 focus:outline-none font-medium"
              >
                <option value={60}>1 小時</option>
                <option value={360}>6 小時</option>
                <option value={1440}>24 小時 (1 天)</option>
                <option value={4320}>3 天</option>
              </select>
            </div>
          </div>
        )}

        {/* Story Clock Panel */}
        {showClockPanel && (
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 flex items-center justify-between animate-fadeIn">
            <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-emerald-500" />
              設定限時動態存活時間
            </span>
            <div className="flex items-center gap-2">
              <select
                value={storyDurationHours}
                onChange={(e) => setStoryDurationHours(Number(e.target.value))}
                className="bg-slate-100 border border-slate-200 text-slate-700 text-xs rounded-lg px-2.5 py-1 focus:outline-none font-medium"
              >
                <option value={12}>12 小時後自動刪除</option>
                <option value={24}>24 小時後自動刪除</option>
                <option value={48}>48 小時後自動刪除</option>
              </select>
              <button
                type="button"
                onClick={() => setShowClockPanel(false)}
                className="text-xs text-rose-500 hover:underline font-medium"
              >
                取消限時
              </button>
            </div>
          </div>
        )}

        {/* Compact Schedule Summary Banner (shown only when scheduled) */}
        {showSchedulePanel && (
          <div className="bg-indigo-50/90 px-4 py-3 rounded-2xl border border-indigo-200/90 flex items-center justify-between gap-3 animate-fadeIn">
            <div className="flex items-center gap-2 min-w-0">
              <CalendarClock className="w-4 h-4 text-indigo-600 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-indigo-900 truncate">
                  {scheduledDateTime && !Number.isNaN(new Date(scheduledDateTime).getTime())
                    ? `將於 ${new Date(scheduledDateTime).toLocaleString("zh-TW", {
                        year: "numeric",
                        month: "2-digit",
                        day: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit",
                        hour12: false,
                      })} 自動發布`
                    : "已開啟排程發布"}
                </p>
                <p className="text-[10px] text-indigo-700/80">
                  公開權限：{getVisibilityLabel(visibility)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowVisibilityBottomSheet(true)}
                className="text-xs font-bold text-indigo-700 hover:text-indigo-900 bg-white border border-indigo-200 px-2.5 py-1 rounded-lg cursor-pointer"
              >
                調整
              </button>
              <button
                type="button"
                onClick={() => setShowSchedulePanel(false)}
                className="text-xs font-semibold text-rose-500 hover:underline cursor-pointer"
              >
                取消
              </button>
            </div>
          </div>
        )}

        <p className="text-[11px] text-slate-400 text-center leading-relaxed pt-2">
          發文受自動安全防護保護，適用 Google{" "}
          <a
            href="https://policies.google.com/privacy"
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-slate-600"
          >
            隱私權政策
          </a>{" "}
          與{" "}
          <a
            href="https://policies.google.com/terms"
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-slate-600"
          >
            服務條款
          </a>
          。
        </p>
      </main>

      {/* Bottom Floating Bar with 5 Left Icons + 1 Right Three Dots Icon */}
      <footer className="fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 px-4 py-2.5 shadow-lg z-20">
        <div className="max-w-xl mx-auto flex items-center justify-between">
          {/* Left toolbar 5 icons */}
          <div className="flex items-center gap-1 sm:gap-2">
            {/* 1. Image upload icon */}
            <label
              className="p-2 text-slate-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-xl transition-colors cursor-pointer"
              title="上傳圖片"
            >
              <ImageIcon className="w-5 h-5" />
              <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
            </label>

            {/* 2. Video upload icon */}
            <label
              className="p-2 text-slate-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-xl transition-colors cursor-pointer"
              title={`上傳影片 (限${user?.isPlus ? "50" : "25"}MB)`}
            >
              <Video className="w-5 h-5" />
              <input type="file" accept="video/*" onChange={handleVideoUpload} className="hidden" />
            </label>

            {/* 3. Book icon (custom background & centered title) */}
            <button
              type="button"
              onClick={() => setShowCardStylePanel((prev) => !prev)}
              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                showCardStylePanel
                  ? "bg-emerald-100 text-emerald-700"
                  : "text-slate-600 hover:text-emerald-600 hover:bg-emerald-50"
              }`}
              title="書籍文章樣式"
            >
              <BookOpen className="w-5 h-5" />
            </button>

            {/* 4. Paperclip icon (attachments) */}
            <label
              className="p-2 text-slate-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-xl transition-colors cursor-pointer"
              title={`上傳檔案 (限${user?.isPlus ? "50" : "25"}MB)`}
            >
              <Paperclip className="w-5 h-5" />
              <input type="file" multiple onChange={handleFileUpload} className="hidden" />
            </label>

            {/* 5. Poll icon (3 lines icon) */}
            <button
              type="button"
              onClick={() => setShowPollPanel((prev) => !prev)}
              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                showPollPanel
                  ? "bg-emerald-100 text-emerald-700"
                  : "text-slate-600 hover:text-emerald-600 hover:bg-emerald-50"
              }`}
              title="新增投票活動"
            >
              <BarChart2 className="w-5 h-5" />
            </button>

            {/* 6. MapPin icon (post location) */}
            <button
              type="button"
              onClick={() => {
                setLocationMode("choose");
                setShowLocationModal(true);
              }}
              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                postLocation
                  ? "bg-emerald-100 text-emerald-700"
                  : "text-slate-600 hover:text-emerald-600 hover:bg-emerald-50"
              }`}
              title="標記貼文地點"
            >
              <MapPin className="w-5 h-5" />
            </button>

            {/* 7. Clock icon (story duration) */}
            <button
              type="button"
              onClick={() => setShowClockPanel((prev) => !prev)}
              className={`p-2 rounded-xl transition-colors cursor-pointer ${
                showClockPanel
                  ? "bg-emerald-100 text-emerald-700"
                  : "text-slate-600 hover:text-emerald-600 hover:bg-emerald-50"
              }`}
              title="限時動態設定"
            >
              <Clock className="w-5 h-5" />
            </button>
          </div>

          {/* Right side: Combined Privacy / Visibility & Schedule Trigger */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowVisibilityBottomSheet(true)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                showSchedulePanel
                  ? "bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border-indigo-200"
                  : "bg-slate-100 hover:bg-slate-200 text-slate-700 border-transparent"
              }`}
              title="設定公開權限與排程發布"
            >
              {getVisibilityIcon(visibility)}
              <span className="hidden xs:inline">{getVisibilityLabel(visibility)}</span>
              {showSchedulePanel && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-indigo-600 text-white text-[10px] font-bold">
                  <CalendarClock className="w-3 h-3" />
                  <span>
                    {scheduledDateTime && !Number.isNaN(new Date(scheduledDateTime).getTime())
                      ? new Date(scheduledDateTime).toLocaleString("zh-TW", {
                          month: "2-digit",
                          day: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                          hour12: false,
                        })
                      : "排程"}
                  </span>
                </span>
              )}
              <MoreHorizontal className="w-4 h-4 ml-0.5 text-slate-500" />
            </button>
          </div>
        </div>
      </footer>

      {/* Combined Visibility & Schedule Bottom Sheet Modal */}
      {showVisibilityBottomSheet && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-end justify-center animate-fadeIn"
          onClick={() => setShowVisibilityBottomSheet(false)}
        >
          <div
            className="w-full max-w-xl bg-white rounded-t-3xl p-5 space-y-5 shadow-2xl animate-slideUp max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-800">發布權限與排程設定</h3>
              <button
                type="button"
                onClick={() => setShowVisibilityBottomSheet(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-full cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Section 1: Visibility */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-500 px-0.5">貼文觀看權限</p>

              {/* Option 1: Public */}
              <button
                type="button"
                onClick={() => setVisibility("public")}
                className={`w-full p-3.5 rounded-2xl border text-left flex items-center justify-between transition-all cursor-pointer ${
                  visibility === "public"
                    ? "bg-emerald-50 border-emerald-300 text-emerald-900 font-bold"
                    : "bg-slate-50/80 border-slate-200 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center">
                    <Globe className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold">大家都可以看 (公開)</p>
                    <p className="text-xs text-slate-400 font-normal">社群所有人皆可公開檢視與留言</p>
                  </div>
                </div>
                {visibility === "public" && <Check className="w-5 h-5 text-emerald-600" />}
              </button>

              {/* Option 2: Friends only */}
              <button
                type="button"
                onClick={() => setVisibility("friends")}
                className={`w-full p-3.5 rounded-2xl border text-left flex items-center justify-between transition-all cursor-pointer ${
                  visibility === "friends"
                    ? "bg-blue-50 border-blue-300 text-blue-900 font-bold"
                    : "bg-slate-50/80 border-slate-200 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center">
                    <Users className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold">只有我的朋友才能看 (僅限好友)</p>
                    <p className="text-xs text-slate-400 font-normal">只有互為好友的使用者可瀏覽</p>
                  </div>
                </div>
                {visibility === "friends" && <Check className="w-5 h-5 text-blue-600" />}
              </button>

              {/* Option 3: Private */}
              <button
                type="button"
                onClick={() => setVisibility("private")}
                className={`w-full p-3.5 rounded-2xl border text-left flex items-center justify-between transition-all cursor-pointer ${
                  visibility === "private"
                    ? "bg-slate-100 border-slate-300 text-slate-900 font-bold"
                    : "bg-slate-50/80 border-slate-200 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-slate-200 text-slate-700 flex items-center justify-center">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold">只有我自己能看 (私人)</p>
                    <p className="text-xs text-slate-400 font-normal">僅自己可見，免經 AI 安全分級審查</p>
                  </div>
                </div>
                {visibility === "private" && <Check className="w-5 h-5 text-slate-700" />}
              </button>
            </div>

            {/* Section 2: Scheduled Publish */}
            <div className="pt-4 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                    <CalendarClock className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-800">排程發布貼文</p>
                    <p className="text-xs text-slate-400">指定未來時間自動發布到動態牆</p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showSchedulePanel}
                  onClick={() => {
                    setShowSchedulePanel((prev) => {
                      const next = !prev;
                      if (next && !scheduledDateTime) {
                        setScheduledDateTime(getDefaultScheduledValue());
                      }
                      return next;
                    });
                  }}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    showSchedulePanel ? "bg-indigo-600" : "bg-slate-200"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                      showSchedulePanel ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              {showSchedulePanel && (
                <div className="p-3.5 rounded-2xl bg-indigo-50/60 border border-indigo-200/80 space-y-3 animate-fadeIn">
                  {/* Quick Presets */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {[
                      {
                        label: "1 小時後",
                        getValue: () => toDateTimeLocalValue(new Date(Date.now() + 60 * 60 * 1000)),
                      },
                      {
                        label: "3 小時後",
                        getValue: () => toDateTimeLocalValue(new Date(Date.now() + 3 * 60 * 60 * 1000)),
                      },
                      {
                        label: "明天 09:00",
                        getValue: () => {
                          const d = new Date();
                          d.setDate(d.getDate() + 1);
                          d.setHours(9, 0, 0, 0);
                          return toDateTimeLocalValue(d);
                        },
                      },
                      {
                        label: "明天 20:00",
                        getValue: () => {
                          const d = new Date();
                          d.setDate(d.getDate() + 1);
                          d.setHours(20, 0, 0, 0);
                          return toDateTimeLocalValue(d);
                        },
                      },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setScheduledDateTime(preset.getValue())}
                        className="px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-100 text-indigo-700 border border-indigo-200/80 text-[11px] font-bold transition-colors cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <input
                      type="datetime-local"
                      value={scheduledDateTime}
                      min={toDateTimeLocalValue(new Date(Date.now() + 60 * 1000))}
                      onChange={(e) => setScheduledDateTime(e.target.value)}
                      className="w-full sm:w-auto bg-white border border-indigo-200 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/15 text-slate-800 text-xs font-semibold rounded-xl px-3 py-2"
                    />
                    {scheduledDateTime && !Number.isNaN(new Date(scheduledDateTime).getTime()) && (
                      <span className="text-[11px] text-indigo-700 font-semibold">
                        將於{" "}
                        {new Date(scheduledDateTime).toLocaleString("zh-TW", {
                          year: "numeric",
                          month: "2-digit",
                          day: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                          hour12: false,
                        })}{" "}
                        發布
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-500 leading-relaxed">
                    排程期間僅您本人可在「個人主頁」看到此貼文，也能隨時編輯或取消排程；到達時間後將自動公開顯示於動態牆。
                  </p>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowVisibilityBottomSheet(false)}
              className={`w-full py-3 rounded-2xl text-white text-sm font-bold transition-colors cursor-pointer ${
                showSchedulePanel
                  ? "bg-indigo-600 hover:bg-indigo-700"
                  : "bg-slate-900 hover:bg-emerald-600"
              }`}
            >
              完成設定
            </button>
          </div>
        </div>
      )}

      {user && (
        <MutedUserModal
          user={user}
          isOpen={showMutedNoticeModal}
          onClose={() => setShowMutedNoticeModal(false)}
          onNavigateToNotifications={() => {
            if (onNavigateToNotifications) {
              onNavigateToNotifications();
            } else {
              onBack();
            }
          }}
        />
      )}

      {/* 1. Post Location Tag Modal */}
      {showLocationModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl border border-slate-100 space-y-4 animate-scaleUp">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center font-bold">
                  <MapPin className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-slate-800 text-base">標記貼文地點</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowLocationModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-full cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {locationMode === "choose" ? (
              <div className="space-y-3 pt-1">
                <button
                  type="button"
                  disabled={isLocatingGps}
                  onClick={handleFetchGpsLocation}
                  className="w-full p-3.5 rounded-2xl bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200 text-emerald-800 font-bold text-sm flex items-center justify-between transition-all cursor-pointer shadow-2xs"
                >
                  <div className="flex items-center gap-2.5">
                    <Navigation className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{isLocatingGps ? "定位中..." : "快速定位 (GPS)"}</span>
                  </div>
                  {isLocatingGps && (
                    <span className="w-4 h-4 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setLocationMode("input")}
                  className="w-full p-3.5 rounded-2xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 font-bold text-sm flex items-center justify-between transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <Edit3 className="w-4 h-4 text-slate-500 shrink-0" />
                    <span>自行輸入地點名稱</span>
                  </div>
                  <Pencil className="w-4 h-4 text-slate-400" />
                </button>
              </div>
            ) : (
              <div className="space-y-3 pt-1">
                <div>
                  <label className="text-xs font-semibold text-slate-500 mb-1 block">輸入打卡地點名稱：</label>
                  <input
                    type="text"
                    value={locationInputText}
                    onChange={(e) => setLocationInputText(e.target.value)}
                    placeholder="例如：台北 101、台中勤美、高雄駁二..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                    autoFocus
                  />
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setLocationMode("choose")}
                    className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                  >
                    切換模式
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (locationInputText.trim()) {
                        setPostLocation(locationInputText.trim());
                      }
                      setShowLocationModal(false);
                    }}
                    className="flex-1 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-xl text-xs transition-colors shadow-md cursor-pointer"
                  >
                    確定設定
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. Image Location Modal */}
      {showImageLocationModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl border border-slate-100 space-y-4 animate-scaleUp">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center font-bold">
                  <MapPin className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-slate-800 text-base">連結景點地點</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowImageLocationModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-full cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <label className="text-xs font-semibold text-slate-500 block">輸入這張照片拍攝的景點名稱：</label>
              <input
                type="text"
                value={imageLocationInput}
                onChange={(e) => setImageLocationInput(e.target.value)}
                placeholder="例如：日月潭、九份老街、阿里山..."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                autoFocus
              />
              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedImageLocation("");
                    setShowImageLocationModal(false);
                  }}
                  className="px-3 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                >
                  清除地點
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedImageLocation(imageLocationInput.trim());
                    setShowImageLocationModal(false);
                  }}
                  className="flex-1 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-xl text-xs transition-colors shadow-md cursor-pointer"
                >
                  儲存景點地點
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. Image Tag Users Modal */}
      {showImageTagUserModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl border border-slate-100 space-y-3 animate-scaleUp max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b pb-2.5 shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center font-bold">
                  <UserCheck className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-slate-800 text-base">標記照片中的好友/使用者</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowImageTagUserModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-full cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Search Input */}
            <div className="relative shrink-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={tagUserSearch}
                onChange={(e) => setTagUserSearch(e.target.value)}
                placeholder="搜尋使用者名稱..."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-400"
              />
            </div>

            {/* User List Checklist */}
            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 py-1">
              {allUsers
                .filter((u) => u && u.id !== user?.id && !u.isGuest && !u.isBanned)
                .filter(
                  (u) =>
                    !tagUserSearch ||
                    u.name?.toLowerCase().includes(tagUserSearch.toLowerCase()) ||
                    u.username?.toLowerCase().includes(tagUserSearch.toLowerCase())
                )
                .map((u) => {
                  const isChecked = selectedImageTaggedUserIds.includes(u.id);
                  return (
                    <div
                      key={u.id}
                      onClick={() => {
                        if (isChecked) {
                          setSelectedImageTaggedUserIds((prev) => prev.filter((id) => id !== u.id));
                        } else {
                          setSelectedImageTaggedUserIds((prev) => [...prev, u.id]);
                        }
                      }}
                      className={`p-2.5 rounded-2xl border flex items-center justify-between transition-all cursor-pointer ${
                        isChecked
                          ? "bg-blue-50/80 border-blue-300 text-blue-900"
                          : "bg-slate-50/60 border-slate-200 hover:bg-slate-100 text-slate-700"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={u.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=100&q=80"}
                          alt={u.name}
                          className="w-8 h-8 rounded-full object-cover shrink-0 border"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">{u.name}</p>
                          <p className="text-[10px] text-slate-400 font-mono">@{u.username || u.id}</p>
                        </div>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
                          isChecked ? "bg-blue-600 border-blue-600 text-white" : "border-slate-300 bg-white"
                        }`}
                      >
                        {isChecked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </div>
                  );
                })}
            </div>

            <button
              type="button"
              onClick={() => setShowImageTagUserModal(false)}
              className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs transition-colors shadow-md cursor-pointer shrink-0"
            >
              完成標記 ({resolvedImageTaggedUsers.length} 人)
            </button>
          </div>
        </div>
      )}

      {/* 4. Tagged Users List Preview Modal */}
      {showTaggedUsersPreviewModal && resolvedImageTaggedUsers.length > 0 && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 shadow-2xl border border-slate-100 space-y-3 animate-scaleUp">
            <div className="flex items-center justify-between border-b pb-2.5">
              <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600 shrink-0" />
                <span>這張照片中的人</span>
                <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full font-bold">
                  {resolvedImageTaggedUsers.length} 人
                </span>
              </h3>
              <button
                type="button"
                onClick={() => setShowTaggedUsersPreviewModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-full cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {resolvedImageTaggedUsers.map((u) => (
                <div key={u.id} className="flex items-center justify-between p-2 rounded-2xl bg-slate-50 border border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <img
                      src={u.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=100&q=80"}
                      alt={u.name}
                      className="w-9 h-9 rounded-full object-cover border"
                    />
                    <div>
                      <p className="text-xs font-bold text-slate-800">{u.name}</p>
                      <p className="text-[10px] text-slate-400 font-mono">@{u.username || u.id}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Warning Modal for duplicated options & video size limits */}
      {warningModal.isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-amber-100 text-center space-y-4 animate-scaleUp">
            <div className="w-14 h-14 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mx-auto shadow-sm">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-lg font-bold text-slate-800">
                {warningModal.title}
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                {warningModal.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setWarningModal({ isOpen: false, title: "", message: "" })}
              className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-2xl text-sm transition-all shadow-md active:scale-98 cursor-pointer"
            >
              我知道了
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
