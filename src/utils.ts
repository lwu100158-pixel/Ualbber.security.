import { FeedbackItem, User } from "./types";

export function calculateAge(birthDateStr: string | null | undefined): number {
  if (!birthDateStr) return 0;
  const birthDate = new Date(birthDateStr);
  if (isNaN(birthDate.getTime())) return 0;

  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const m = today.getMonth() - birthDate.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  return age < 0 ? 0 : age;
}

export function isContentAgeRestricted(
  _ageRating: string | undefined,
  _userBirthDate: string | null | undefined
): boolean {
  return false;
}

export function compressImage(
  file: File,
  maxWidth = 800,
  maxHeight = 800,
  quality = 0.8
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        if (height > maxHeight) {
          width = Math.round((width * maxHeight) / height);
          height = maxHeight;
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(event.target?.result as string);
          return;
        }
        // 先填滿白色背景，避免透明 PNG/WebP 轉換為 JPEG 時底色變黑
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = (err) => reject(err);
    };
    reader.onerror = (err) => reject(err);
  });
}

import { TimeLimitCycle } from "./types";

export const CYCLE_TOTAL_MINUTES: Record<TimeLimitCycle, number> = {
  "1h": 60,
  "3h": 180,
  "1d": 1440,
};

export const CYCLE_NAMES: Record<TimeLimitCycle, string> = {
  "1h": "1 小時 (60 分鐘)",
  "3h": "3 小時 (180 分鐘)",
  "1d": "1 天 (24 小時 / 1440 分鐘)",
};

export function getTimeLimitBounds(cycle: TimeLimitCycle) {
  const total = CYCLE_TOTAL_MINUTES[cycle];
  const minMinutes = Math.ceil(total * 0.1); // 10%
  const maxMinutes = Math.floor(total * 0.9); // 90%
  return { total, minMinutes, maxMinutes };
}

export function formatHandle(handle?: string | null, fallback = "@ualbber_member"): string {
  if (!handle) return fallback;
  const clean = handle.replace(/^@+/, "").trim();
  return clean ? `@${clean}` : fallback;
}

export function isDarkBgColor(colorStr?: string): boolean {
  if (!colorStr) return false;
  const str = colorStr.trim();

  // Extract all hex colors in string (3 or 6 digits)
  const hexMatches = str.match(/#[0-9a-fA-F]{3,6}\b/g);
  if (hexMatches && hexMatches.length > 0) {
    let totalBrightness = 0;
    let validCount = 0;

    for (const rawHex of hexMatches) {
      let hex = rawHex.replace("#", "");
      if (hex.length === 3) {
        hex = hex.split("").map((c) => c + c).join("");
      }
      if (hex.length === 6) {
        const r = parseInt(hex.substring(0, 2), 16);
        const g = parseInt(hex.substring(2, 4), 16);
        const b = parseInt(hex.substring(4, 6), 16);
        if (!isNaN(r) && !isNaN(g) && !isNaN(b)) {
          totalBrightness += (r * 299 + g * 587 + b * 114) / 1000;
          validCount++;
        }
      }
    }

    if (validCount > 0) {
      const avgBrightness = totalBrightness / validCount;
      return avgBrightness < 165;
    }
  }

  const darkKeywords = ["#1e293b", "#000000", "#0f172a", "#111827", "#18181b", "#2e1065", "#064e3b", "black", "dark"];
  return darkKeywords.some((d) => str.toLowerCase().includes(d));
}

export function checkIsAdmin(user?: { username?: string; id?: string; email?: string; name?: string; isAdmin?: boolean } | null): boolean {
  if (!user) return false;

  // 1. Explicit boolean flag
  if ("isAdmin" in user && typeof user.isAdmin === "boolean" && user.isAdmin) {
    return true;
  }

  // 2. Email check (synchronized with firestore.rules isAdmin)
  if (user.email) {
    const email = user.email.toLowerCase().trim();
    if (
      email === "lwu100158@gmail.com" ||
      email === "yifan.liu0808@gmail.com" ||
      email === "admin@happi.com" ||
      email === "admin@lifeora.com"
    ) {
      return true;
    }
  }

  // 3. User ID check (in case user.id is email or admin UID)
  if (user.id) {
    const id = user.id.toLowerCase().trim();
    if (id === "lwu100158@gmail.com" || id === "yifan.liu0808@gmail.com") {
      return true;
    }
  }

  // 4. Username / handle check
  if (user.username) {
    const username = user.username.toLowerCase().trim().replace(/^@+/, "");
    if (
      username === "lwu100158@gmail.com" ||
      username === "yifan.liu0808@gmail.com" ||
      username === "lwu100158" ||
      username === "yifan.liu0808" ||
      username === "admin" ||
      username === "ualbber_admin"
    ) {
      return true;
    }
  }

  // 5. Display Name check
  if (user.name) {
    const name = user.name.toLowerCase().trim();
    if (
      name.includes("lwu100158") ||
      name.includes("yifan.liu0808") ||
      name.includes("ualbber 官方") ||
      name.includes("官方帳號") ||
      name.includes("官方帳號") ||
      name === "管理員" ||
      name === "admin"
    ) {
      return true;
    }
  }

  return false;
}

export function isReportProtectedTarget(
  target?: {
    id?: string;
    name?: string;
    username?: string;
    handle?: string;
    email?: string;
    isAdmin?: boolean;
    isPage?: boolean;
  } | null,
  post?: { isPagePost?: boolean; pageId?: string } | null
): boolean {
  if (!target && !post) return false;
  if (post?.isPagePost || post?.pageId) return true;
  if (!target) return false;
  if (target.isPage) return true;

  const idLower = (target.id || "").toLowerCase().trim();
  if (idLower.startsWith("page_")) return true;

  const handleLower = (target.username || target.handle || "")
    .toLowerCase()
    .trim()
    .replace(/^@+/, "");
  if (
    handleLower === "ualbber_official" ||
    handleLower === "ualbber.official" ||
    handleLower === "ualbber.ai" ||
    handleLower === "ualbber_ai"
  ) {
    return true;
  }

  return checkIsAdmin({
    id: target.id,
    name: target.name,
    username: target.username || target.handle,
    email: target.email,
    isAdmin: target.isAdmin,
  });
}

export function sanitizeSafeUrl(
  rawUrl?: string | null,
  allowSafeMediaData = true
): string | undefined {
  if (!rawUrl || typeof rawUrl !== "string") return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;

  // Allow relative app paths starting with "/" (reject protocol-relative "//")
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }

  const lower = trimmed.toLowerCase();
  if (lower.startsWith("https://") || lower.startsWith("http://") || lower.startsWith("blob:")) {
    return trimmed;
  }

  if (
    allowSafeMediaData &&
    (lower.startsWith("data:image/png;") ||
      lower.startsWith("data:image/jpeg;") ||
      lower.startsWith("data:image/jpg;") ||
      lower.startsWith("data:image/gif;") ||
      lower.startsWith("data:image/webp;") ||
      lower.startsWith("data:video/"))
  ) {
    return trimmed;
  }

  return undefined;
}

function inferImageExtension(url: string, mimeType?: string): string {
  const mime = (mimeType || "").toLowerCase();
  if (mime.includes("png")) return "png";
  if (mime.includes("webp")) return "webp";
  if (mime.includes("gif")) return "gif";
  if (mime.includes("jpeg") || mime.includes("jpg")) return "jpg";

  const dataMatch = url.match(/^data:image\/([a-zA-Z0-9+.-]+);/);
  if (dataMatch?.[1]) {
    const sub = dataMatch[1].toLowerCase();
    if (sub === "jpeg") return "jpg";
    if (sub === "png" || sub === "webp" || sub === "gif" || sub === "jpg") return sub;
  }

  const pathMatch = url.split("?")[0].match(/\.([a-zA-Z0-9]{2,5})$/);
  if (pathMatch?.[1]) {
    const ext = pathMatch[1].toLowerCase();
    if (["png", "jpg", "jpeg", "webp", "gif"].includes(ext)) {
      return ext === "jpeg" ? "jpg" : ext;
    }
  }
  return "jpg";
}

function triggerAnchorDownload(href: string, filename: string): void {
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  a.rel = "noopener noreferrer";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function downloadImageFile(rawUrl: string, baseName = "feedback-image"): Promise<boolean> {
  const safeUrl = sanitizeSafeUrl(rawUrl, true);
  if (!safeUrl) return false;

  const cleanedBase = baseName
    .replace(/[\\/:*?"<>|#\s]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60) || "feedback-image";

  const buildFilename = (mimeType?: string) => {
    const ext = inferImageExtension(safeUrl, mimeType);
    return cleanedBase.toLowerCase().endsWith(`.${ext}`) ? cleanedBase : `${cleanedBase}.${ext}`;
  };

  if (safeUrl.startsWith("data:") || safeUrl.startsWith("blob:")) {
    triggerAnchorDownload(safeUrl, buildFilename());
    return true;
  }

  try {
    const res = await fetch(safeUrl, { mode: "cors" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    triggerAnchorDownload(objectUrl, buildFilename(blob.type));
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    return true;
  } catch {
    // Fallback to direct anchor download when remote server blocks CORS blob fetches
    triggerAnchorDownload(safeUrl, buildFilename());
    return true;
  }
}

export function checkIsGuest(user?: Partial<User> | { username?: string; id?: string; name?: string; isGuest?: boolean } | null): boolean {
  if (!user) return false;
  if (user.isGuest) return true;
  const username = (user.username || "").toLowerCase();
  const id = (user.id || "").toLowerCase();
  const name = (user.name || "").toLowerCase();
  return (
    username === "guest" ||
    username === "ualbber_guest" ||
    id === "guest" ||
    id.startsWith("guest_") ||
    id.startsWith("u_guest_") ||
    name === "訪客" ||
    name.includes("訪客") ||
    name.includes("guest")
  );
}

export const isGuestUser = checkIsGuest;

export const PRESET_AVATARS = [
  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
  "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=200&q=80",
  "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=200&q=80",
  "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=200&q=80",
  "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80",
  "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=200&q=80",
];

export function validateTimeLimitMinutes(cycle: TimeLimitCycle, minutes: number): string | null {
  const { minMinutes, maxMinutes } = getTimeLimitBounds(cycle);
  if (isNaN(minutes) || minutes < minMinutes) {
    return `時限不能低於該週期的 10%（最小 ${minMinutes} 分鐘）`;
  }
  if (minutes > maxMinutes) {
    return `時限不能高於該週期的 90%（最大 ${maxMinutes} 分鐘）`;
  }
  return null;
}

export function compressImageFile(file: File, maxWidth = 1000, maxHeight = 1000, quality = 0.7): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxWidth || height > maxHeight) {
          if (width / height > maxWidth / maxHeight) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(event.target?.result as string);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        const compressedBase64 = canvas.toDataURL("image/jpeg", quality);
        resolve(compressedBase64);
      };
      img.onerror = (err) => reject(err);
    };
    reader.onerror = (err) => reject(err);
  });
}

export function formatThreadsTime(dateStr: string): string {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  const now = Date.now();
  const diffMs = now - d.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHr = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHr / 24);

  if (diffMin < 1) return "剛剛";
  if (diffMin < 60) return `${diffMin}分鐘前`;
  if (diffHr < 24) return `${diffHr}小時前`;
  if (diffDay < 7) return `${diffDay}天前`;

  const yy = String(d.getFullYear()).slice(-2);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yy}/${mm}/${dd}`;
}

export function getFeedbackTicketNumber(fb: FeedbackItem, allFeedbacks?: FeedbackItem[]): string | undefined {
  if (fb.ticketNumber) return fb.ticketNumber;
  if (fb.type !== "bug") return undefined;

  if (allFeedbacks && allFeedbacks.length > 0) {
    const sorted = [...allFeedbacks]
      .filter((item) => item.type === "bug")
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    const idx = sorted.findIndex((item) => item.id === fb.id);
    if (idx !== -1) {
      return `#${String(idx + 1).padStart(4, "0")}`;
    }
  }

  const numericMatch = fb.id.match(/\d+/);
  if (numericMatch) {
    const num = (parseInt(numericMatch[0].slice(-4) || "1", 10) % 9999) + 1;
    return `#${String(num).padStart(4, "0")}`;
  }

  return "#0001";
}

/**
 * Robustly resolves friend User objects from friend IDs by searching in allUsers,
 * local storage, or fallback records so that friends are never shown as empty.
 */
export function resolveFriendUsers(
  friendIds: string[] = [],
  allUsers: User[] = []
): User[] {
  if (!friendIds || !Array.isArray(friendIds) || friendIds.length === 0) {
    return [];
  }

  const result: User[] = [];
  const seenIds = new Set<string>();

  // Only consult local cached users when cloud allUsers hasn't populated real users yet
  const hasRealCloudUsers = allUsers.some(
    (u) => u && u.id !== "ualbber_ai_bot" && u.id !== "ualbber.ai"
  );
  let localUsers: User[] = [];
  if (!hasRealCloudUsers) {
    try {
      const raw =
        localStorage.getItem("ualbber_registered_users") ||
        localStorage.getItem("happi_registered_users");
      if (raw) {
        localUsers = JSON.parse(raw) || [];
      }
    } catch {
      // ignore storage errors
    }
  }

  friendIds.forEach((friendId) => {
    if (!friendId || seenIds.has(friendId)) return;

    const trimmedFriendId = String(friendId).trim();
    if (!trimmedFriendId) return;
    const lowerFriendId = trimmedFriendId.toLowerCase();

    // 1. Check in live allUsers
    let found = allUsers.find(
      (u) =>
        u &&
        (u.id === trimmedFriendId ||
          (u.username && u.username.toLowerCase() === lowerFriendId) ||
          (u.email && u.email.toLowerCase() === lowerFriendId) ||
          (u.name && u.name.toLowerCase() === lowerFriendId))
    );

    // 2. Fallback to local cache only before cloud users finish loading
    if (!found && localUsers.length > 0) {
      found = localUsers.find(
        (u) =>
          u &&
          (u.id === trimmedFriendId ||
            (u.username && u.username.toLowerCase() === lowerFriendId) ||
            (u.email && u.email.toLowerCase() === lowerFriendId) ||
            (u.name && u.name.toLowerCase() === lowerFriendId))
      );
    }

    // 3. Preserve official AI bot entry even if absent from users collection
    if (
      !found &&
      (lowerFriendId === "ualbber.ai" ||
        lowerFriendId === "ualbber-ai" ||
        lowerFriendId === "ualbber_ai_bot")
    ) {
      found = {
        id: "ualbber_ai_bot",
        name: "ualbber.ai",
        username: "ualbber.ai",
        avatar:
          "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=200&q=80",
        bio: "ualbber 官方智慧小助手",
        birthDate: null,
        registeredAt: new Date().toISOString(),
        hasCompletedBirthDatePrompt: true,
        isGuest: false,
        isAdmin: false,
      };
    }

    // If a friend account was deleted / no longer exists, skip it cleanly instead of rendering a fake robot entry
    if (found && !seenIds.has(found.id)) {
      seenIds.add(found.id);
      seenIds.add(trimmedFriendId);
      result.push(found);
    }
  });

  return result;
}

/**
 * Checks whether targetUserId is in currentUser.friends, supporting ID/username matching.
 */
export function checkIsFriend(
  currentUser: User | null | undefined,
  targetUserId: string | null | undefined
): boolean {
  if (!currentUser || !targetUserId) return false;
  const friends = currentUser.friends || [];
  if (friends.includes(targetUserId)) return true;

  const targetLower = targetUserId.toLowerCase();
  return friends.some((f) => String(f).toLowerCase() === targetLower);
}

export interface DetectedLanguage {
  code: string;
  name: string;
  isTraditionalChinese: boolean;
}

/**
 * Automatically detects the language of the post content
 */
export function detectPostLanguage(text: string): DetectedLanguage {
  if (!text || !text.trim()) {
    return { code: "zh-TW", name: "繁體中文", isTraditionalChinese: true };
  }
  const clean = text.trim();

  // 1. 日文 (平假名 \u3040-\u309F, 片假名 \u30A0-\u30FF)
  if (/[\u3040-\u309F\u30A0-\u30FF]/.test(clean)) {
    return { code: "ja", name: "日文", isTraditionalChinese: false };
  }

  // 2. 韓文 (\uAC00-\uD7AF, \u1100-\u11FF)
  if (/[\uAC00-\uD7AF\u1100-\u11FF]/.test(clean)) {
    return { code: "ko", name: "韓文", isTraditionalChinese: false };
  }

  // 3. 泰文 (\u0E00-\u0E7F)
  if (/[\u0E00-\u0E7F]/.test(clean)) {
    return { code: "th", name: "泰文", isTraditionalChinese: false };
  }

  // 4. 阿拉伯文 (\u0600-\u06FF)
  if (/[\u0600-\u06FF]/.test(clean)) {
    return { code: "ar", name: "阿拉伯文", isTraditionalChinese: false };
  }

  // 5. 俄文 (\u0400-\u04FF)
  if (/[\u0400-\u04FF]/.test(clean)) {
    return { code: "ru", name: "俄文", isTraditionalChinese: false };
  }

  // 6. 越南文 (含特殊聲調拉丁字母)
  if (/[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(clean)) {
    return { code: "vi", name: "越南文", isTraditionalChinese: false };
  }

  // 7. 中文辨識 (\u4E00-\u9FFF)
  const chineseMatch = clean.match(/[\u4E00-\u9FFF]/g);
  const chineseCount = chineseMatch ? chineseMatch.length : 0;
  const latinMatch = clean.match(/[a-zA-Z]/g);
  const latinCount = latinMatch ? latinMatch.length : 0;

  if (chineseCount > 0 && chineseCount >= latinCount * 0.3) {
    // 檢測是否為簡體中文特徵字符
    const simplifiedRegex = /[爱罢备笔毕边惨仓尝长彻陈衬称惩迟齿冲丑出处触词聪带单当档党导灯邓敌递颠点电垫钓调动栋冻斗读独吨夺堕儿尔矾范贩饭访纺放非废费纷氛坟奋愤风封丰冯缝抚复负妇附岗纲钢割格构沟购谷鼓顾关馆观惯广规归龟国过海孩汉号合轰后户护华画划话怀坏欢环还黄会秽荤获货击机积饥级极辑几夹家价驾坚监渐简见茧减键舰将讲降酱浇胶骄饺教阶皆节截借斤仅进尽京惊井景敬境净局纠举具惧据距剧决绝觉开凯慨刊看砍抗靠壳克客肯空孔控夸跨块宽框亏扩阔蜡来赖蓝栏兰阑览烂揽浪劳牢姥老乐勒累垒类冷礼历丽厉恋辽僚療嘹镣列劣烈林临淋灵龄令领岭琉硫留流刘柳六龙楼陋陆驴录乱轮伦仑罗逻螺箩落妈麻马玛买卖迈满曼慢芒猫毛么门们梦迷密觅免苗灭民敏名明命鸣磨蘑摩莫谋某木母亩目牟难喃男南囊闹脑挠闹内嫩能泥倪拟你年捻念娘酿鸟捏聂孽拧甯泞纽脓浓奴怒女暖疟挪诺殴欧爬帕怕拍排牌攀盘判盼庞旁胖抛庖袍跑炮胚陪培佩辔配喷盆砰烹碰批皮脾痞匹片偏篇漂票撇品贫频苹瓶萍坡泼颇迫破瓶迫仆扑铺葡莆普谱凄七期欺漆齐戚凄妻凄旗器鳍岂歧契气迁牵铅钱潜浅堑谴钳前欠枪腔強抢橇乔侨悄桥瞧巧撬切茄惬亲勤琴侵青倾轻氢晴清庆琼秋囚求仇球区驱屈岖屈曲蛆躯取娶龋圈全权诠劝券缺雀榷确群然燃冉染让饶娆扰热人忍认任仁刃韧日荣融绒冗柔肉辱乳入如儒软锐闰若撒洒萨腮赛伞散桑丧扫骚扫嗓瑟塞色森涩杀杉衫刹砂筛晒扇缮珊苫闪陕扇善伤商赏上尚裳稍捎烧梢勺少绍邵奢蛇捨舍慑涉社设摄申伸身呻神审渗升胜声绳圣盛甥剩尸师诗狮施十石时识实食蚀史使驶始试视市适士氏室世逝誓手守首寿兽售授受收手受獣狩殊树枢抒蔬输数术束述术鼠树竖数双水税顺顺说烁铄丝司私思撕思撕死四寺似嗣松耸送宋诵诉素肃俗宿诉酥酸蒜算损孙荪笋缩所索锁]/;
    if (simplifiedRegex.test(clean)) {
      return { code: "zh-CN", name: "簡體中文", isTraditionalChinese: false };
    }
    return { code: "zh-TW", name: "繁體中文", isTraditionalChinese: true };
  }

  // 8. 拉丁語系判斷
  if (latinCount > 0) {
    // 德文特徵
    if (/[äöüß]/i.test(clean) || /\b(der|die|das|und|nicht|ist|ein|eine|wir|sie)\b/i.test(clean)) {
      return { code: "de", name: "德文", isTraditionalChinese: false };
    }
    // 法文特徵
    if (/[éèêëàâôûùïç]/i.test(clean) || /\b(le|la|les|un|une|des|est|sont|avec|pour|dans)\b/i.test(clean)) {
      return { code: "fr", name: "法文", isTraditionalChinese: false };
    }
    // 西班牙文特徵
    if (/[ñáéíóú¿¡]/i.test(clean) || /\b(el|la|los|las|un|una|es|son|con|para|por)\b/i.test(clean)) {
      return { code: "es", name: "西班牙文", isTraditionalChinese: false };
    }
    return { code: "en", name: "英文", isTraditionalChinese: false };
  }

  return { code: "auto", name: "外語", isTraditionalChinese: false };
}

/**
 * Translates post text into Traditional Chinese (or target language)
 */
export async function translatePostText(text: string, targetLang = "zh-TW"): Promise<string> {
  if (!text || !text.trim()) return text;
  
  // 1. Try Google Translate endpoint
  try {
    const encoded = encodeURIComponent(text);
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${targetLang}&dt=t&q=${encoded}`;
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && Array.isArray(data[0])) {
        const translated = data[0].map((chunk: any) => chunk?.[0] || "").join("");
        if (translated && translated.trim()) {
          return translated;
        }
      }
    }
  } catch (err) {
    console.warn("Primary translate fetch failed, trying fallback:", err);
  }

  // 2. Fallback: MyMemory Translation API
  try {
    const encoded = encodeURIComponent(text);
    const url = `https://api.mymemory.translated.net/get?q=${encoded}&langpair=autodetect|${targetLang === "zh-TW" ? "zh-TW" : targetLang}`;
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      if (data?.responseData?.translatedText) {
        return data.responseData.translatedText;
      }
    }
  } catch (err) {
    console.warn("Secondary translation failed:", err);
  }

  return text;
}

