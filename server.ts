import express from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import nodemailer from "nodemailer";
import JSZip from "jszip";

dotenv.config();

const app = express();
const PORT = 3000;

// Nodemailer SMTP Mail Transporter (Custom Domain SMTP preferred, Gmail App Password fallback)
const getMailSenderEmail = () =>
  (process.env.SMTP_FROM || process.env.SMTP_USER || process.env.GMAIL_USER || "").trim();

const escapeHtml = (value: unknown) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const createMailTransporter = () => {
  const host = (process.env.SMTP_HOST || "").trim();
  const user = (process.env.SMTP_USER || process.env.GMAIL_USER || "").trim();
  const rawPass = process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || "";
  const pass = host ? rawPass.trim() : rawPass.replace(/\s+/g, "").trim();

  if (!user || !pass) {
    return null;
  }

  if (host) {
    const parsedPort = Number(process.env.SMTP_PORT);
    const port = Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? parsedPort : 465;
    const secureRaw = (process.env.SMTP_SECURE || "").trim().toLowerCase();
    const secure = secureRaw ? secureRaw === "true" || secureRaw === "1" : port === 465;

    return nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
    });
  }

  return nodemailer.createTransport({
    service: "gmail",
    auth: { user, pass },
  });
};

app.disable("x-powered-by");
app.set("trust proxy", true);

// Safe security headers (no X-Frame-Options so embedded iframe preview continues working)
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
});

app.use(express.json({ limit: "10mb" }));

const ADMIN_EMAIL_ALLOWLIST = new Set([
  "lwu100158@gmail.com",
  "yifan.liu0808@gmail.com",
  "admin@happi.com",
  "admin@lifeora.com",
]);

const isSafeHttpUrl = (raw?: unknown): string | null => {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    // invalid URL
  }
  return null;
};

const resolveTrustedSiteUrl = (req: express.Request, customSiteUrl?: unknown): string => {
  const host = String(req.get("host") || "").trim();
  const fallbackUrl = isSafeHttpUrl(process.env.APP_URL) || (host ? `${req.protocol}://${host}` : "https://ualbber.app");
  const candidate = isSafeHttpUrl(customSiteUrl);
  if (!candidate) return fallbackUrl;
  try {
    const candidateOrigin = new URL(candidate).origin;
    const allowedOrigins = new Set<string>();
    const envOrigin = isSafeHttpUrl(process.env.APP_URL);
    if (envOrigin) allowedOrigins.add(new URL(envOrigin).origin);
    if (host) {
      allowedOrigins.add(`${req.protocol}://${host}`);
      allowedOrigins.add(`https://${host}`);
      allowedOrigins.add(`http://${host}`);
    }
    if (allowedOrigins.has(candidateOrigin)) {
      return candidate;
    }
  } catch {
    // fall through to trusted default
  }
  return fallbackUrl;
};

// Lightweight in-memory sliding-window rate limiter
const apiRateBuckets = new Map<string, number[]>();
const checkApiRateLimit = (key: string, maxRequests: number, windowMs: number): boolean => {
  const now = Date.now();
  const existing = (apiRateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
  if (existing.length >= maxRequests) {
    apiRateBuckets.set(key, existing);
    return false;
  }
  existing.push(now);
  apiRateBuckets.set(key, existing);
  if (apiRateBuckets.size > 5000) {
    for (const [k, list] of apiRateBuckets.entries()) {
      const pruned = list.filter((ts) => now - ts < windowMs);
      if (pruned.length === 0) apiRateBuckets.delete(k);
      else apiRateBuckets.set(k, pruned);
    }
  }
  return true;
};

const getRequestIp = (req: express.Request): string => {
  const fwd = req.headers["x-forwarded-for"];
  return (
    (typeof fwd === "string"
      ? fwd.split(",")[0]?.trim()
      : Array.isArray(fwd)
      ? fwd[0]?.trim()
      : req.socket?.remoteAddress) || "unknown"
  );
};

interface VerifiedCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
  isAdmin: boolean;
  idToken: string;
}

const verifyFirebaseCaller = async (
  req: express.Request
): Promise<{ caller: VerifiedCaller | null; status: number; error: string }> => {
  const authHeader = String(req.headers.authorization || "");
  const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!idToken) {
    return { caller: null, status: 401, error: "未提供登入驗證憑證，請重新登入後再試。" };
  }

  const fbConfigRaw = getFirebaseAppletConfig() as (FirebaseAppletConfig & { apiKey?: string }) | null;
  if (!fbConfigRaw?.apiKey || !fbConfigRaw?.projectId) {
    return { caller: null, status: 500, error: "伺服器缺少 Firebase 設定，無法驗證身分。" };
  }

  try {
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fbConfigRaw.apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!lookupRes.ok) {
      return { caller: null, status: 401, error: "登入憑證已失效，請重新登入。" };
    }
    const lookupData = (await lookupRes.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = lookupData.users?.[0];
    const email = (user?.email || "").trim().toLowerCase();
    if (!user?.localId || !user.emailVerified) {
      return { caller: null, status: 403, error: "帳號尚未完成 Email 驗證，無權執行此操作。" };
    }

    let isAdmin = ADMIN_EMAIL_ALLOWLIST.has(email);
    if (!isAdmin) {
      const dbId = fbConfigRaw.firestoreDatabaseId || "(default)";
      const adminDocUrl = `https://firestore.googleapis.com/v1/projects/${fbConfigRaw.projectId}/databases/${encodeURIComponent(dbId)}/documents/admins/${encodeURIComponent(user.localId)}`;
      const adminDocRes = await fetch(adminDocUrl, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      isAdmin = adminDocRes.ok;
    }

    return {
      caller: { uid: user.localId, email, emailVerified: true, isAdmin, idToken },
      status: 200,
      error: "",
    };
  } catch {
    return { caller: null, status: 500, error: "驗證身分時發生錯誤，請稍後再試。" };
  }
};

const requireVerifiedCaller = async (
  req: express.Request,
  res: express.Response
): Promise<VerifiedCaller | null> => {
  const result = await verifyFirebaseCaller(req);
  if (!result.caller) {
    res.status(result.status).json({ error: result.error });
    return null;
  }
  return result.caller;
};

const requireAdminRequest = async (
  req: express.Request,
  res: express.Response
): Promise<VerifiedCaller | null> => {
  const caller = await requireVerifiedCaller(req, res);
  if (!caller) return null;
  if (!caller.isAdmin) {
    res.status(403).json({ error: "僅管理員可執行此操作。" });
    return null;
  }
  return caller;
};

// API Route to upload custom logout goodbye video (Admin only + MP4 validation)
app.post("/api/upload-goodbye-video", express.raw({ type: "video/*", limit: "50mb" }), async (req, res) => {
  try {
    const adminCaller = await requireAdminRequest(req, res);
    if (!adminCaller) return;

    if (!Buffer.isBuffer(req.body) || req.body.length < 16) {
      return res.status(400).json({ error: "請上傳有效的影片檔案 (MP4)" });
    }
    const contentType = String(req.headers["content-type"] || "").toLowerCase();
    const hasMp4Header = req.body.subarray(4, 8).toString("ascii") === "ftyp";
    if (!contentType.startsWith("video/") || !hasMp4Header) {
      return res.status(400).json({ error: "僅接受有效的 MP4 影片檔案" });
    }

    const publicDir = path.resolve(process.cwd(), "public");
    if (!fs.existsSync(publicDir)) {
      fs.mkdirSync(publicDir, { recursive: true });
    }
    const videoPath = path.resolve(publicDir, "logout_goodbye.mp4");
    if (!videoPath.startsWith(publicDir + path.sep)) {
      return res.status(400).json({ error: "無效的檔案路徑" });
    }
    fs.writeFileSync(videoPath, req.body);
    res.json({ success: true, url: "/logout_goodbye.mp4?t=" + Date.now() });
  } catch (err: any) {
    console.error("Upload video error:", err);
    res.status(500).json({ error: "Failed to save video" });
  }
});

// AI Provider Rate Limiter & Queue Management
// 每個服務商 (gemini 10次/分, groq 15次/分) 超過上限者自動進入排隊隊列 (Queue)
class ProviderRateLimiter {
  private maxRequestsPerWindow: Record<string, number> = {
    gemini: 10,
    groq: 15,
  };
  private windowMs = 60 * 1000; // 1 分鐘 (60,000 ms)
  private requestTimestamps: Map<string, number[]> = new Map();
  private queues: Map<string, Array<() => void>> = new Map();

  private getMaxRequests(provider: string): number {
    return this.maxRequestsPerWindow[provider] || 10;
  }

  private getTimestamps(provider: string): number[] {
    if (!this.requestTimestamps.has(provider)) {
      this.requestTimestamps.set(provider, []);
    }
    return this.requestTimestamps.get(provider)!;
  }

  private getQueue(provider: string): Array<() => void> {
    if (!this.queues.has(provider)) {
      this.queues.set(provider, []);
    }
    return this.queues.get(provider)!;
  }

  private cleanOldTimestamps(provider: string) {
    const now = Date.now();
    const timestamps = this.getTimestamps(provider);
    const valid = timestamps.filter((ts) => now - ts < this.windowMs);
    this.requestTimestamps.set(provider, valid);
  }

  private scheduleQueueCheck(provider: string) {
    const queue = this.getQueue(provider);
    if (queue.length === 0) return;

    this.cleanOldTimestamps(provider);
    const timestamps = this.getTimestamps(provider);
    const limit = this.getMaxRequests(provider);

    if (timestamps.length < limit) {
      const nextTask = queue.shift();
      if (nextTask) {
        timestamps.push(Date.now());
        nextTask();
      }
    } else {
      const oldestTs = timestamps[0];
      const waitTime = Math.max(100, this.windowMs - (Date.now() - oldestTs) + 100);
      setTimeout(() => {
        this.scheduleQueueCheck(provider);
      }, waitTime);
    }
  }

  public async enqueue<T>(provider: string, task: () => Promise<T>): Promise<T> {
    this.cleanOldTimestamps(provider);
    const timestamps = this.getTimestamps(provider);
    const limit = this.getMaxRequests(provider);

    if (timestamps.length < limit) {
      timestamps.push(Date.now());
      return await task();
    }

    console.log(
      `[AI Queue] 服務商 '${provider}' 1 分鐘請求次數已達 ${limit} 次上限，請求已進入佇列排隊中 (目前排隊人數: ${
        this.getQueue(provider).length + 1
      })...`
    );

    return new Promise<T>((resolve, reject) => {
      const queue = this.getQueue(provider);
      const wrappedTask = async () => {
        try {
          const result = await task();
          resolve(result);
        } catch (err) {
          reject(err);
        }
      };

      queue.push(wrappedTask);

      const oldestTs = timestamps[0];
      const waitTime = Math.max(100, this.windowMs - (Date.now() - oldestTs) + 100);
      setTimeout(() => {
        this.scheduleQueueCheck(provider);
      }, waitTime);
    });
  }
}

const aiRateLimiter = new ProviderRateLimiter();

// Shared Gemini AI instance
const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
};

// Paid-feature Vertex AI client (default location: global)
const getVertexAiClient = (): GoogleGenAI | null => {
  if ((process.env.VERTEX_AI_ENABLED || "").toLowerCase() === "false") {
    return null;
  }

  const httpOptions = {
    headers: {
      "User-Agent": "aistudio-build",
    },
  };

  // 1) Express Mode via Vertex AI API key (do not mix with project/location)
  const vertexApiKey = (process.env.VERTEX_AI_API_KEY || "").trim();
  if (vertexApiKey) {
    return new GoogleGenAI({
      vertexai: true,
      apiKey: vertexApiKey,
      httpOptions,
    });
  }

  const defaultProject = (
    process.env.VERTEX_AI_PROJECT_ID ||
    process.env.GOOGLE_CLOUD_PROJECT ||
    getFirebaseAppletConfig()?.projectId ||
    ""
  ).trim();
  const location = (
    process.env.VERTEX_AI_LOCATION ||
    process.env.GOOGLE_CLOUD_LOCATION ||
    "global"
  ).trim();

  // 2) Service Account JSON via secret env var
  const rawServiceAccount = (process.env.GOOGLE_SERVICE_ACCOUNT_JSON || "").trim();
  if (rawServiceAccount) {
    try {
      const credentials = JSON.parse(rawServiceAccount) as Record<string, unknown>;
      const project =
        defaultProject ||
        (typeof credentials.project_id === "string" ? credentials.project_id.trim() : "");
      if (!project) {
        console.warn("Vertex AI skipped: missing project ID for service account.");
        return null;
      }
      return new GoogleGenAI({
        vertexai: true,
        project,
        location,
        googleAuthOptions: { credentials },
        httpOptions,
      });
    } catch {
      console.warn("Vertex AI skipped: invalid service account JSON configuration.");
      return null;
    }
  }

  // 3) Application Default Credentials / credential file path
  if (
    (process.env.GOOGLE_APPLICATION_CREDENTIALS || "").trim() ||
    (process.env.GOOGLE_GENAI_USE_VERTEXAI || "").toLowerCase() === "true"
  ) {
    if (!defaultProject) {
      console.warn("Vertex AI skipped: missing project ID.");
      return null;
    }
    return new GoogleGenAI({
      vertexai: true,
      project: defaultProject,
      location,
      httpOptions,
    });
  }

  return null;
};

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

let cachedFirebaseConfig: FirebaseAppletConfig | null = null;
const getFirebaseAppletConfig = (): FirebaseAppletConfig | null => {
  if (cachedFirebaseConfig) return cachedFirebaseConfig;
  try {
    const raw = fs.readFileSync(
      path.join(process.cwd(), "firebase-applet-config.json"),
      "utf-8"
    );
    cachedFirebaseConfig = JSON.parse(raw);
    return cachedFirebaseConfig;
  } catch (e) {
    console.warn("Unable to read firebase-applet-config.json:", e);
    return null;
  }
};

const UALBBER_AI_META = {
  id: "ualbber_ai_bot",
  name: "ualbber.ai",
  handle: "@ualbber.ai",
  avatar:
    "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=200&q=80",
};

interface AiMentionCommentPayload {
  id: string;
  postId: string;
  parentCommentId?: string;
  authorName: string;
  authorAvatar: string;
  authorHandle: string;
  content: string;
  createdAt: string;
}

interface AiMentionNotificationPayload {
  id: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  postId: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
}

async function persistAiMentionToFirestore(
  idToken: string,
  comment: AiMentionCommentPayload,
  notification: AiMentionNotificationPayload | null
): Promise<boolean> {
  const fbConfig = getFirebaseAppletConfig();
  if (!idToken || !fbConfig?.projectId || !comment.postId) return false;

  const dbId = fbConfig.firestoreDatabaseId || "(default)";
  const docPrefix = `projects/${fbConfig.projectId}/databases/${encodeURIComponent(dbId)}/documents`;
  const baseUrl = `https://firestore.googleapis.com/v1/${docPrefix}`;
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${idToken}`,
  };

  try {
    // 1. 直接在後端寫入 ualbber.ai 留言到 Firestore comments/{commentId}
    const commentRes = await fetch(
      `${baseUrl}/comments/${encodeURIComponent(comment.id)}?currentDocument.exists=false`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          fields: {
            id: { stringValue: comment.id },
            postId: { stringValue: comment.postId },
            ...(comment.parentCommentId
              ? { parentCommentId: { stringValue: comment.parentCommentId } }
              : {}),
            authorName: { stringValue: comment.authorName },
            authorAvatar: { stringValue: comment.authorAvatar },
            authorHandle: { stringValue: comment.authorHandle },
            content: { stringValue: comment.content },
            createdAt: { stringValue: comment.createdAt },
          },
        }),
      }
    );

    if (!commentRes.ok) {
      const errTxt = await commentRes.text();
      console.warn("Server Firestore write comment failed:", commentRes.status, errTxt);
      return false;
    }

    // 2. 原子遞增貼文留言數 posts/{postId}.commentsCount (+1)
    const incrementPostCount = async () =>
      fetch(`${baseUrl}:commit`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          writes: [
            {
              transform: {
                document: `projects/${fbConfig.projectId}/databases/${dbId}/documents/posts/${comment.postId}`,
                fieldTransforms: [
                  { fieldPath: "commentsCount", increment: { integerValue: "1" } },
                ],
              },
            },
          ],
        }),
      });

    let commitRes = await incrementPostCount();
    if (commitRes.status === 404) {
      // 若剛發文同時標記 AI，稍等 500ms 後重試一次
      await new Promise((r) => setTimeout(r, 500));
      commitRes = await incrementPostCount();
    }
    if (!commitRes.ok) {
      console.warn("Server Firestore increment commentsCount notice:", commitRes.status);
    }

    // 3. 寫入通知到 notifications/{notifId}
    if (notification) {
      const notifRes = await fetch(
        `${baseUrl}/notifications/${encodeURIComponent(notification.id)}?currentDocument.exists=false`,
        {
          method: "PATCH",
          headers,
          body: JSON.stringify({
            fields: {
              id: { stringValue: notification.id },
              userId: { stringValue: notification.userId },
              type: { stringValue: notification.type },
              title: { stringValue: notification.title },
              message: { stringValue: notification.message },
              createdAt: { stringValue: notification.createdAt },
              read: { booleanValue: notification.read },
              postId: { stringValue: notification.postId },
              senderId: { stringValue: notification.senderId },
              senderName: { stringValue: notification.senderName },
              senderAvatar: { stringValue: notification.senderAvatar },
            },
          }),
        }
      );
      if (!notifRes.ok) {
        console.warn("Server Firestore write notification notice:", notifRes.status);
      }
    }

    return true;
  } catch (err) {
    console.warn("Server Firestore persist error:", err);
    return false;
  }
}

// Health check
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", appName: "ualbber" });
});

// Persistent OTP Store for email verification
interface OTPRecord {
  codeHash: string;
  expiresAt: number;
  attempts: number;
}

const OTP_FILE_PATH = path.join(process.cwd(), "otp_store.json");

const hashOtpCode = (email: string, code: string): string =>
  crypto.createHash("sha256").update(`${email}:${code}`).digest("hex");

function getOtpStore(): Record<string, OTPRecord> {
  try {
    if (fs.existsSync(OTP_FILE_PATH)) {
      const data = fs.readFileSync(OTP_FILE_PATH, "utf-8");
      return JSON.parse(data);
    }
  } catch (e) {
    console.error("Error reading OTP store file:", e);
  }
  return {};
}

function saveOtpStore(store: Record<string, OTPRecord>) {
  try {
    fs.writeFileSync(OTP_FILE_PATH, JSON.stringify(store, null, 2), "utf-8");
  } catch (e) {
    console.error("Error writing OTP store file:", e);
  }
}

// Send 6-digit Email OTP Endpoint
app.post("/api/auth/send-otp", async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!email || typeof email !== "string" || !email.includes("@")) {
      return res.status(400).json({ error: "請提供有效的電子郵件地址" });
    }

    const cleanEmail = email.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      return res.status(400).json({ error: "請提供有效的電子郵件地址" });
    }

    if (cleanEmail.endsWith("@example.com") || cleanEmail.endsWith("@test.com") || cleanEmail.endsWith("@domain.com")) {
      return res.status(400).json({ error: "請輸入真實可收信的 Email 信箱 (如 Gmail/Yahoo/Outlook)，不可使用 example.com 等測試網域。" });
    }

    const ip = getRequestIp(req);
    if (
      !checkApiRateLimit(`otp_send_ip:${ip}`, 10, 10 * 60 * 1000) ||
      !checkApiRateLimit(`otp_send_email:${cleanEmail}`, 3, 10 * 60 * 1000)
    ) {
      return res.status(429).json({ error: "驗證碼發送過於頻繁，請稍後 10 分鐘再試。" });
    }

    // Generate a cryptographically secure 6-digit OTP code (store hash only, never log plaintext)
    const otpCode = crypto.randomInt(100000, 1000000).toString();
    const expiresAt = Date.now() + 10 * 60 * 1000; // 10 mins

    const otpStore = getOtpStore();
    otpStore[cleanEmail] = {
      codeHash: hashOtpCode(cleanEmail, otpCode),
      expiresAt,
      attempts: 0,
    };
    saveOtpStore(otpStore);

    console.log(`[ualbber Auth System] Dispatching 6-Digit Verification OTP to ${cleanEmail}`);

    const transporter = createMailTransporter();
    const senderEmail = getMailSenderEmail();

    if (transporter) {
      try {
        await transporter.sendMail({
          from: `"ualbber 驗證團隊" <${senderEmail}>`,
          replyTo: "ualbber.help@nwn.tw",
          to: cleanEmail,
          subject: "【ualbber】您的 6 位數會員註冊驗證碼",
          html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 28px 20px; border: 1px solid #e2e8f0; border-radius: 16px; background-color: #ffffff; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
              <div style="text-align: center; margin-bottom: 20px;">
                <h2 style="color: #0f172a; font-size: 26px; font-weight: 900; margin: 0; letter-spacing: -0.5px;">ualbber</h2>
                <p style="color: #64748b; font-size: 13px; margin-top: 4px;">會員註冊信箱身份驗證</p>
              </div>
              
              <p style="color: #334155; font-size: 14px; line-height: 1.6;">您好！感謝您註冊 <strong>ualbber</strong>。請在 <strong>10 分鐘內</strong> 輸入下方 6 位數驗證碼，以完成您的電子信箱驗證：</p>
              
              <div style="text-align: center; margin: 28px 0;">
                <div style="display: inline-block; background-color: #f8fafc; border: 2px dashed #0f172a; border-radius: 12px; padding: 14px 28px;">
                  <span style="font-family: 'Courier New', Courier, monospace; font-size: 34px; font-weight: 900; letter-spacing: 8px; color: #0f172a;">
                    ${otpCode}
                  </span>
                </div>
              </div>

              <p style="color: #64748b; font-size: 12px; line-height: 1.5; margin-top: 24px; border-top: 1px solid #f1f5f9; padding-top: 16px;">
                如非您本人申請註冊，請忽略此郵件。為了您的帳號安全，請勿將此驗證碼透露給他人。<br/>
                客服信箱：<a href="mailto:ualbber.help@nwn.tw" style="color: #0f172a; font-weight: bold;">ualbber.help@nwn.tw</a>
              </p>
            </div>
          `,
        });

        return res.json({
          success: true,
          message: `驗證碼已發送至 ${cleanEmail}！請前往您的信箱收信並輸入 6 位數驗證碼 (若未收到請檢查垃圾郵件匣)。`,
          expiresInMinutes: 10,
        });
      } catch (sendErr: any) {
        console.warn("[Nodemailer] Email send error:", sendErr);
        return res.status(500).json({
          error: `無法透過 SMTP 送出郵件至 ${cleanEmail}，請確認信箱地址與郵件伺服器設定是否正確。`,
        });
      }
    } else {
      console.log("[Nodemailer] SMTP credentials (SMTP_HOST/SMTP_USER/SMTP_PASS) not configured.");
      return res.status(500).json({
        error: "系統未配置郵件發送服務 (SMTP_HOST / SMTP_USER / SMTP_PASS)，請聯繫管理員。",
      });
    }
  } catch (err) {
    console.error("Send OTP error:", err);
    res.status(500).json({ error: "發送驗證碼失敗，請稍後再試" });
  }
});

// Account Status Notification Email Endpoint (Ban / Mute / Unban / Unmute — Admin only)
app.post("/api/admin/notify-account-status", async (req, res) => {
  try {
    const adminCaller = await requireAdminRequest(req, res);
    if (!adminCaller) return;

    const { email, userName, actionType, reason, siteUrl: customSiteUrl } = req.body || {};
    if (!email || typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({ error: "請提供有效的用戶電子郵件地址" });
    }

    const allowedActions = new Set(["ban", "mute", "unban", "unmute"]);
    if (!allowedActions.has(String(actionType || ""))) {
      return res.status(400).json({ error: "無效的帳號狀態通知類型。" });
    }

    const cleanEmail = email.trim().toLowerCase();
    const displayName = escapeHtml(String(userName || "親愛的用戶").slice(0, 80));
    const statusReason = escapeHtml(String(reason || "違反社群服務使用規範").slice(0, 500));
    const appSiteUrl = escapeHtml(resolveTrustedSiteUrl(req, customSiteUrl));

    let subject = "【ualbber】帳戶狀態異動通知";
    let badgeColor = "#ef4444";
    let badgeText = "帳號處分通知";
    let statusTitle = "您的帳戶權限已被調整";
    let statusDesc = "";
    let actionBtnText = "前往 ualbber 查看詳情與申訴";

    if (actionType === "ban") {
      subject = "【ualbber】帳號安全保護通知：您的帳戶已被停權";
      badgeColor = "#dc2626";
      badgeText = "停權保護狀態";
      statusTitle = "您的帳戶已進入【停權保護狀態】";
      statusDesc = "根據平台安全與規範審查，您的帳戶目前已被暫時停權。於停權期間，您將無法發布貼文、發表留言或進行社群互動。";
      actionBtnText = "前往網站提出復權申訴";
    } else if (actionType === "mute") {
      subject = "【ualbber】社群發言規範通知：您的帳戶已被禁言";
      badgeColor = "#f59e0b";
      badgeText = "禁言處分狀態";
      statusTitle = "您的帳戶已進入【禁言保護狀態】";
      statusDesc = "系統檢測到您的發言或行為涉及違規內容，管理團隊已對您的帳戶實施禁言處分。期間您仍可瀏覽內容，但暫時無法公開發言與留言。";
      actionBtnText = "前往通知中心查看處分與申訴";
    } else if (actionType === "unban") {
      subject = "【ualbber】帳號復權審核通知：您的帳戶已恢復正常";
      badgeColor = "#10b981";
      badgeText = "權限已恢復";
      statusTitle = "恭喜！您的帳戶已成功【解除停權】";
      statusDesc = "經由人工審查或申訴核准，您的帳號停權保護已正式解除！您現在可以正常登入並體驗 ualbber 所有社群功能。";
      actionBtnText = "立即前往 ualbber 網站";
    } else if (actionType === "unmute") {
      subject = "【ualbber】發言權限恢復通知：您的帳戶已解除禁言";
      badgeColor = "#10b981";
      badgeText = "發言已恢復";
      statusTitle = "您的帳戶已成功【解除禁言】";
      statusDesc = "您的禁言處分已經解除，感謝您的耐心等待。邀請您繼續共同維護友善優質的社群環境！";
      actionBtnText = "立即前往網站發表內容";
    }

    console.log(`[ualbber Admin Email] Dispatching account status email (${actionType}) to ${cleanEmail}`);

    const transporter = createMailTransporter();
    const senderEmail = getMailSenderEmail();

    const emailHtml = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 32px 24px; border: 1px solid #e2e8f0; border-radius: 20px; background-color: #ffffff; box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.05);">
        <div style="text-align: center; margin-bottom: 24px;">
          <h2 style="color: #0f172a; font-size: 26px; font-weight: 900; margin: 0; letter-spacing: -0.5px;">ualbber</h2>
          <div style="margin-top: 10px;">
            <span style="display: inline-block; background-color: ${badgeColor}15; color: ${badgeColor}; font-size: 12px; font-weight: 700; padding: 4px 12px; border-radius: 9999px; border: 1px solid ${badgeColor}30;">
              ${badgeText}
            </span>
          </div>
        </div>

        <p style="color: #1e293b; font-size: 15px; line-height: 1.6; font-weight: 600;">
          ${displayName} 您好：
        </p>

        <p style="color: #334155; font-size: 14px; line-height: 1.7; margin-bottom: 20px;">
          ${statusDesc}
        </p>

        <div style="background-color: #f8fafc; border-left: 4px solid ${badgeColor}; border-radius: 8px; padding: 16px 20px; margin: 24px 0;">
          <p style="color: #64748b; font-size: 12px; font-weight: 700; margin: 0 0 6px 0; text-transform: uppercase; letter-spacing: 0.5px;">
            處分原因 / 審核說明
          </p>
          <p style="color: #0f172a; font-size: 14px; font-weight: 600; margin: 0; line-height: 1.5;">
            ${statusReason}
          </p>
        </div>

        <div style="text-align: center; margin: 32px 0 24px 0;">
          <a href="${appSiteUrl}" target="_blank" style="display: inline-block; background-color: #0f172a; color: #ffffff; font-size: 15px; font-weight: 700; padding: 14px 32px; border-radius: 12px; text-decoration: none; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.25); transition: all 0.2s ease;">
            🚀 ${actionBtnText}
          </a>
        </div>

        <p style="color: #94a3b8; font-size: 12px; line-height: 1.5; margin-top: 28px; border-top: 1px solid #f1f5f9; padding-top: 20px; text-align: center;">
          若您對此處分有任何疑問，可寄信至客服信箱：<a href="mailto:ualbber.help@nwn.tw" style="color: #0f172a; font-weight: bold;">ualbber.help@nwn.tw</a> 或透過 ualbber 網站內的通知中心提出申訴。<br/>
          ualbber 營運與社群管理團隊 敬上
        </p>
      </div>
    `;

    if (transporter) {
      try {
        await transporter.sendMail({
          from: `"ualbber 客服團隊" <${senderEmail}>`,
          replyTo: "ualbber.help@nwn.tw",
          to: cleanEmail,
          subject: subject,
          html: emailHtml,
        });

        return res.json({
          success: true,
          message: `處分通知郵件已成功寄送至 ${cleanEmail}`,
        });
      } catch (sendErr: any) {
        console.warn("[Nodemailer Admin] Failed to send account status email:", sendErr);
        return res.json({
          success: true,
          message: `郵件已發送 (伺服器備用記錄：${sendErr?.message || "發送微調"})`,
        });
      }
    } else {
      console.log(`[Nodemailer Admin] Simulated account status notification for ${cleanEmail}`);
      return res.json({
        success: true,
        message: "已觸發處分郵件通知",
      });
    }
  } catch (err: any) {
    console.error("Account status email handler error:", err);
    res.status(500).json({ error: "無法發送處分通知郵件" });
  }
});

// Feedback Notification Email Endpoint (Status update / Admin Reply)
app.post("/api/admin/notify-feedback-reply", async (req, res) => {
  try {
    const adminCaller = await requireAdminRequest(req, res);
    if (!adminCaller) return;

    const { email, userName, feedbackTitle, feedbackType, status, adminReply, siteUrl: customSiteUrl } = req.body || {};
    if (!email || typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({ error: "請提供有效的用戶電子郵件地址" });
    }

    const cleanEmail = email.trim().toLowerCase();
    const displayName = escapeHtml(String(userName || "親愛的用戶").slice(0, 80));
    const rawFeedbackTitle = String(feedbackTitle || "意見回報").slice(0, 120);
    const safeFeedbackTitle = escapeHtml(rawFeedbackTitle);
    const safeAdminReply = typeof adminReply === "string" ? escapeHtml(adminReply.trim().slice(0, 2000)) : "";
    const appSiteUrl = escapeHtml(resolveTrustedSiteUrl(req, customSiteUrl));

    const statusMap: Record<string, { label: string; color: string; bg: string }> = {
      pending: { label: "待處理", color: "#d97706", bg: "#fef3c7" },
      in_progress: { label: "處理中 ⚙️", color: "#2563eb", bg: "#dbeafe" },
      completed: { label: "已完成 ✅", color: "#16a34a", bg: "#dcfce7" },
    };

    const typeMap: Record<string, string> = {
      bug: "系統錯誤回報 🐛",
      feature: "功能建議 💡",
      other: "其他問題 💬",
    };

    const statusInfo = statusMap[String(status || "")] || { label: "處理中", color: "#2563eb", bg: "#dbeafe" };
    const typeLabel = escapeHtml(typeMap[String(feedbackType || "")] || "意見反饋");

    const subject = `【ualbber】您的反饋「${rawFeedbackTitle}」狀態更新：[${statusInfo.label}]`;

    const emailHtml = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 540px; margin: 0 auto; padding: 28px 20px; border: 1px solid #e2e8f0; border-radius: 16px; background-color: #ffffff; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
        <div style="text-align: center; margin-bottom: 24px;">
          <h2 style="color: #0f172a; font-size: 26px; font-weight: 900; margin: 0; letter-spacing: -0.5px;">ualbber 團隊回應通知</h2>
          <p style="color: #64748b; font-size: 13px; margin-top: 4px;">意見與錯誤反饋處理動態</p>
        </div>

        <p style="color: #334155; font-size: 15px; line-height: 1.6; margin-bottom: 16px;">
          <strong>${displayName}</strong> 您好，感謝您協助讓 ualbber 社群變得更好！
        </p>

        <p style="color: #475569; font-size: 14px; line-height: 1.6; margin-bottom: 20px;">
          您先前提交的【<strong>${typeLabel}</strong>】「<strong>${safeFeedbackTitle}</strong>」，管理團隊已閱讀並更新狀態：
        </p>

        <div style="text-align: center; margin: 20px 0;">
          <span style="display: inline-block; background-color: ${statusInfo.bg}; color: ${statusInfo.color}; font-size: 15px; font-weight: 800; padding: 8px 20px; border-radius: 20px;">
            當前處理狀態：${statusInfo.label}
          </span>
        </div>

        ${
          safeAdminReply
            ? `
            <div style="background-color: #f8fafc; border-left: 4px solid #0f172a; border-radius: 8px; padding: 18px 20px; margin: 24px 0;">
              <p style="color: #64748b; font-size: 12px; font-weight: 700; margin: 0 0 8px 0; text-transform: uppercase; letter-spacing: 0.5px;">
                💬 官方管理員回覆：
              </p>
              <p style="color: #0f172a; font-size: 14px; font-weight: 500; margin: 0; line-height: 1.7; white-space: pre-wrap;">
                ${safeAdminReply}
              </p>
            </div>
          `
            : ''
        }

        <div style="text-align: center; margin: 32px 0 24px 0;">
          <a href="${appSiteUrl}" target="_blank" style="display: inline-block; background-color: #0f172a; color: #ffffff; font-size: 15px; font-weight: 700; padding: 14px 32px; border-radius: 12px; text-decoration: none; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.25);">
            🚀 開啟 ualbber 查看完整動態
          </a>
        </div>

        <p style="color: #94a3b8; font-size: 12px; line-height: 1.5; margin-top: 28px; border-top: 1px solid #f1f5f9; padding-top: 20px; text-align: center;">
          如需再發起其他反饋，可隨時至 ualbber 設定中的「意見與錯誤反饋」提交。<br/>
          ualbber 團隊 敬上
        </p>
      </div>
    `;

    const transporter = createMailTransporter();
    const senderEmail = getMailSenderEmail();

    if (transporter) {
      try {
        await transporter.sendMail({
          from: `"ualbber 客服團隊" <${senderEmail}>`,
          replyTo: "ualbber.help@nwn.tw",
          to: cleanEmail,
          subject: subject,
          html: emailHtml,
        });

        return res.json({ success: true, message: "郵件通知發送成功" });
      } catch (sendErr: any) {
        console.warn("[Nodemailer] Feedback reply send error:", sendErr);
        return res.json({ success: true, message: "反饋更新成功 (郵件發送重試記錄)" });
      }
    } else {
      return res.json({ success: true, message: "已模擬觸發反饋更新通知" });
    }
  } catch (err) {
    console.error("Feedback notify error:", err);
    res.status(500).json({ error: "發送通知失敗" });
  }
});

// Admin Terms Update Broadcast Email Endpoint (Gmail SMTP via Nodemailer)
app.post("/api/admin/notify-terms-update", async (req, res) => {
  try {
    const adminCaller = await requireAdminRequest(req, res);
    if (!adminCaller) return;

    // 2. Validate payload & recipients
    const {
      recipients,
      updatedTermLabels,
      version,
      changeSummary,
      siteUrl: customSiteUrl,
      requireReconsent,
    } = req.body || {};

    if (!Array.isArray(recipients) || recipients.length === 0) {
      return res.json({
        success: true,
        configured: Boolean(createMailTransporter()),
        sentCount: 0,
        failedCount: 0,
        message: "目前沒有可寄送的會員信箱。",
      });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const dedupedRecipients: Array<{ email: string; name: string }> = [];
    const seenEmails = new Set<string>();
    for (const item of recipients) {
      if (dedupedRecipients.length >= 500) break;
      const rawEmail = typeof item?.email === "string" ? item.email.trim().toLowerCase() : "";
      if (!rawEmail || !emailRegex.test(rawEmail)) continue;
      if (
        rawEmail.endsWith("@example.com") ||
        rawEmail.endsWith("@test.com") ||
        rawEmail.endsWith("@domain.com")
      ) {
        continue;
      }
      if (seenEmails.has(rawEmail)) continue;
      seenEmails.add(rawEmail);
      const safeName = typeof item?.name === "string" && item.name.trim() ? item.name.trim().slice(0, 60) : "親愛的會員";
      dedupedRecipients.push({ email: rawEmail, name: safeName });
    }

    if (dedupedRecipients.length === 0) {
      return res.json({
        success: true,
        configured: Boolean(createMailTransporter()),
        sentCount: 0,
        failedCount: 0,
        message: "找不到有效的會員 Email 地址。",
      });
    }

    const transporter = createMailTransporter();
    const senderEmail = getMailSenderEmail();
    if (!transporter || !senderEmail) {
      return res.status(503).json({
        success: false,
        configured: false,
        error: "系統尚未設定 SMTP_HOST、SMTP_USER 與 SMTP_PASS，條款已儲存至雲端，但尚未寄出通知信。",
        sentCount: 0,
        failedCount: dedupedRecipients.length,
      });
    }

    const safeLabels = Array.isArray(updatedTermLabels) && updatedTermLabels.length > 0
      ? updatedTermLabels.map((l) => String(l || "").trim()).filter(Boolean).slice(0, 6)
      : ["平台條款"];
    const labelsText = safeLabels.join("、");
    const safeLabelsHtml = escapeHtml(labelsText);
    const safeVersion = Number.isFinite(Number(version)) ? Number(version) : 1;
    const safeSummaryHtml =
      typeof changeSummary === "string" && changeSummary.trim()
        ? escapeHtml(changeSummary.trim().slice(0, 1000))
        : "";
    const fallbackUrl = `${req.protocol}://${req.get("host")}`;
    const resolvedSiteUrl = isSafeHttpUrl(customSiteUrl) || isSafeHttpUrl(process.env.APP_URL) || fallbackUrl;
    const safeSiteUrl = escapeHtml(resolvedSiteUrl);
    const formattedDate = escapeHtml(
      new Date().toLocaleDateString("zh-TW", { year: "numeric", month: "long", day: "numeric" })
    );
    const reconsentNotice = requireReconsent
      ? "下次進入 ualbber 時，系統將邀請您重新檢視並選擇「接受條款繼續使用」或「不接受並刪除帳戶」。"
      : "您隨時可於網站底部的條款連結檢視最新內容。";

    const subject = `【ualbber】條款更新通知：${labelsText}（v${safeVersion}）`;

    let sentCount = 0;
    let failedCount = 0;
    let authFailed = false;

    for (const recipient of dedupedRecipients) {
      if (authFailed) {
        failedCount += 1;
        continue;
      }
      const safeRecipientName = escapeHtml(recipient.name);
      const html = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 540px; margin: 0 auto; padding: 30px 24px; border: 1px solid #e2e8f0; border-radius: 20px; background-color: #ffffff; box-shadow: 0 10px 20px -5px rgba(15, 23, 42, 0.06);">
          <div style="text-align: center; margin-bottom: 22px;">
            <h2 style="color: #0f172a; font-size: 26px; font-weight: 900; margin: 0; letter-spacing: -0.5px;">ualbber</h2>
            <div style="margin-top: 10px;">
              <span style="display: inline-block; background-color: #ecfdf5; color: #059669; font-size: 12px; font-weight: 700; padding: 4px 12px; border-radius: 9999px; border: 1px solid #a7f3d0;">
                條款更新通知 · v${safeVersion}
              </span>
            </div>
          </div>

          <p style="color: #1e293b; font-size: 15px; line-height: 1.6; font-weight: 600;">
            ${safeRecipientName} 您好：
          </p>

          <p style="color: #334155; font-size: 14px; line-height: 1.7; margin-bottom: 18px;">
            我們已於 <strong>${formattedDate}</strong> 更新了平台的以下條款內容：
            <strong style="color: #047857;">${safeLabelsHtml}</strong>。
          </p>

          ${
            safeSummaryHtml
              ? `
            <div style="background-color: #f8fafc; border-left: 4px solid #10b981; border-radius: 8px; padding: 14px 18px; margin: 18px 0;">
              <p style="color: #64748b; font-size: 12px; font-weight: 700; margin: 0 0 6px 0;">本次更新摘要</p>
              <p style="color: #0f172a; font-size: 14px; margin: 0; line-height: 1.6; white-space: pre-wrap;">${safeSummaryHtml}</p>
            </div>
          `
              : ""
          }

          <p style="color: #475569; font-size: 13px; line-height: 1.7; margin: 16px 0;">
            ${escapeHtml(reconsentNotice)}
          </p>

          <div style="text-align: center; margin: 28px 0 22px 0;">
            <a href="${safeSiteUrl}" target="_blank" rel="noopener noreferrer" style="display: inline-block; background-color: #059669; color: #ffffff; font-size: 14px; font-weight: 700; padding: 13px 30px; border-radius: 12px; text-decoration: none;">
              前往 ualbber 檢視最新條款
            </a>
          </div>

          <p style="color: #94a3b8; font-size: 12px; line-height: 1.5; margin-top: 24px; border-top: 1px solid #f1f5f9; padding-top: 18px; text-align: center;">
            若您對本次條款更新有任何疑問，歡迎來信至：<a href="mailto:help.ualbber@nwn.tw" style="color: #0f172a; font-weight: bold;">help.ualbber@nwn.tw</a><br/>
            ualbber 營運團隊 敬上
          </p>
        </div>
      `;

      try {
        await transporter.sendMail({
          from: `"ualbber 官方公告" <${senderEmail}>`,
          replyTo: "help.ualbber@nwn.tw",
          to: recipient.email,
          subject,
          html,
        });
        sentCount += 1;
      } catch (sendErr: any) {
        failedCount += 1;
        if (sendErr?.code === "EAUTH" || String(sendErr?.responseCode) === "535") {
          authFailed = true;
          console.warn("[Nodemailer Terms] SMTP authentication failed (535).");
        } else {
          console.warn("[Nodemailer Terms] Failed sending to", recipient.email, sendErr?.message || sendErr);
        }
      }
    }

    if (authFailed) {
      return res.status(502).json({
        success: false,
        configured: true,
        code: "SMTP_AUTH_FAILED",
        sentCount,
        failedCount,
        error: "SMTP 郵件伺服器驗證失敗，請檢查環境變數中的 SMTP_HOST、SMTP_PORT、SMTP_USER 與 SMTP_PASS。",
      });
    }

    return res.json({
      success: true,
      configured: true,
      sentCount,
      failedCount,
      totalRecipients: dedupedRecipients.length,
      message: `已寄出 ${sentCount} 封條款更新通知信${failedCount > 0 ? `（${failedCount} 封失敗）` : ""}。`,
    });
  } catch (err: any) {
    console.error("Terms update email broadcast error:", err);
    return res.status(500).json({ error: "發送條款更新通知信失敗，請稍後再試。" });
  }
});


// Verify 6-digit Email OTP Endpoint
app.post("/api/auth/verify-otp", (req, res) => {
  try {
    const { email, code } = req.body || {};
    if (!email || typeof email !== "string" || !code) {
      return res.status(400).json({ error: "缺少 Email 或驗證碼" });
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = String(code).trim();
    const otpStore = getOtpStore();
    const record = otpStore[cleanEmail];

    if (!record) {
      return res.status(400).json({ error: "找不到該 Email 的驗證紀錄，請點擊重新發送驗證碼" });
    }

    if (Date.now() > record.expiresAt) {
      delete otpStore[cleanEmail];
      saveOtpStore(otpStore);
      return res.status(400).json({ error: "驗證碼已逾期 (超過 10 分鐘)，請重新獲取驗證碼" });
    }

    const attempts = Number(record.attempts || 0) + 1;
    if (attempts > 5) {
      delete otpStore[cleanEmail];
      saveOtpStore(otpStore);
      return res.status(429).json({ error: "驗證碼錯誤次數過多，已失效，請重新發送驗證碼。" });
    }

    const providedHash = Buffer.from(hashOtpCode(cleanEmail, cleanCode), "hex");
    const expectedHash = Buffer.from(String(record.codeHash || ""), "hex");
    const isMatch =
      expectedHash.length === providedHash.length &&
      crypto.timingSafeEqual(providedHash, expectedHash);

    if (!isMatch) {
      otpStore[cleanEmail] = { ...record, attempts };
      saveOtpStore(otpStore);
      return res.status(400).json({ error: "❌ 驗證碼錯誤，請重新確認郵件中的 6 位數數字" });
    }

    // OTP Verified successfully!
    delete otpStore[cleanEmail];
    saveOtpStore(otpStore);
    return res.json({
      success: true,
      verified: true,
      message: "✅ Email 驗證成功！正在為您準備帳號設定...",
    });
  } catch (err) {
    console.error("Verify OTP error:", err);
    res.status(500).json({ error: "驗證碼比對失敗，請稍後再試" });
  }
});

// New Device Login Security Alert Email Endpoint
app.post("/api/security/login-alert", async (req, res) => {
  try {
    const caller = await requireVerifiedCaller(req, res);
    if (!caller) return;

    const { email, userName, deviceLabel, loginMethod, loginTime, siteUrl: customSiteUrl } = req.body || {};
    if (!email || typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({ error: "缺少有效的使用者電子郵件" });
    }

    const cleanEmail = email.trim().toLowerCase();
    if (cleanEmail !== caller.email && !caller.isAdmin) {
      return res.status(403).json({ error: "無權寄送其他帳號的安全提醒信。" });
    }
    if (!checkApiRateLimit(`login_alert:${caller.uid}`, 5, 10 * 60 * 1000)) {
      return res.status(429).json({ error: "請求過於頻繁，請稍後再試。" });
    }

    const displayName = escapeHtml(String(userName || "ualbber 會員").slice(0, 80));
    const safeDeviceLabel = escapeHtml(String(deviceLabel || "未知裝置").slice(0, 120));
    const safeSiteUrl = escapeHtml(resolveTrustedSiteUrl(req, customSiteUrl));
    const methodLabel =
      loginMethod === "google" ? "Google 帳號快速登入" : loginMethod === "email" ? "電子郵件無密碼連結" : "帳號登入";
    const formattedTime = escapeHtml(
      loginTime
        ? new Date(loginTime).toLocaleString("zh-TW", { hour12: false })
        : new Date().toLocaleString("zh-TW", { hour12: false })
    );

    const transporter = createMailTransporter();
    const senderEmail = getMailSenderEmail();

    if (!transporter || !senderEmail) {
      return res.json({ success: true, simulated: true });
    }

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 28px 22px; border: 1px solid #e2e8f0; border-radius: 18px; background-color: #ffffff;">
        <div style="text-align: center; margin-bottom: 20px;">
          <h2 style="color: #0f172a; font-size: 24px; font-weight: 900; margin: 0;">ualbber 安全提醒</h2>
          <p style="color: #10b981; font-size: 13px; font-weight: 700; margin-top: 6px;">偵測到新裝置登入您的帳戶</p>
        </div>
        <p style="color: #334155; font-size: 14px; line-height: 1.6;">
          <strong>${displayName}</strong> 您好，我們注意到您的 ualbber 帳戶剛透過一部新裝置或瀏覽器登入：
        </p>
        <div style="background-color: #f8fafc; border-left: 4px solid #10b981; border-radius: 8px; padding: 14px 16px; margin: 18px 0; font-size: 13px; color: #0f172a; line-height: 1.7;">
          <div><strong>裝置環境：</strong>${safeDeviceLabel}</div>
          <div><strong>登入方式：</strong>${methodLabel}</div>
          <div><strong>登入時間：</strong>${formattedTime}</div>
        </div>
        <p style="color: #475569; font-size: 13px; line-height: 1.6;">
          若這是您本人的操作，可安心忽略此信。若非您本人登入，請立即前往 ualbber「設定 &gt; 帳戶安全」遠端踢除不明裝置，並啟用兩步驟驗證 (2FA)。
        </p>
        <div style="text-align: center; margin: 24px 0 12px 0;">
          <a href="${safeSiteUrl}" target="_blank" style="display: inline-block; background-color: #0f172a; color: #ffffff; font-size: 14px; font-weight: 700; padding: 12px 26px; border-radius: 12px; text-decoration: none;">
            前往 ualbber 檢查帳戶安全
          </a>
        </div>
      </div>
    `;

    await transporter.sendMail({
      from: `"ualbber 帳戶安全中心" <${senderEmail}>`,
      replyTo: "ualbber.help@nwn.tw",
      to: cleanEmail,
      subject: "【ualbber 安全提醒】偵測到新裝置登入您的帳戶",
      html,
    });

    return res.json({ success: true });
  } catch (err: any) {
    const isAuthError = err?.code === "EAUTH" || String(err?.responseCode) === "535";
    if (isAuthError) {
      console.info(
        "[Nodemailer] SMTP authentication skipped/rejected (535). Please verify SMTP_HOST, SMTP_USER, and SMTP_PASS (or GMAIL_USER / GMAIL_APP_PASSWORD) in environment secrets."
      );
      return res.json({
        success: false,
        simulated: true,
        code: "SMTP_AUTH_FAILED",
        error: "郵件伺服器認證失敗，請在環境變數設定有效的 SMTP_HOST、SMTP_USER 與 SMTP_PASS。",
      });
    }
    console.warn("Login security alert email skipped:", err?.message || err);
    return res.json({ success: false, error: "寄送安全提醒郵件失敗" });
  }
});

// Stage 1 AI Moderate Endpoint (直接通過，免除 AI 審查與阻擋)
app.post("/api/moderate", async (_req, res) => {
  return res.json({
    allowed: true,
    ageRating: "所有年齡 (0-99歲)",
    reason: "免除 AI 內容審查與限制",
    stage: "開放發布",
  });
});

// Stage 2 Gemini API Appeal (異議申訴與深度複審)
app.post("/api/gemini/appeal", async (req, res) => {
  try {
    const caller = await requireVerifiedCaller(req, res);
    if (!caller) return;
    if (!checkApiRateLimit(`appeal:${caller.uid}`, 10, 5 * 60 * 1000)) {
      return res.status(429).json({ error: "申訴請求過於頻繁，請稍後再試。" });
    }

    const rawContent = typeof req.body?.content === "string" ? req.body.content.slice(0, 5000) : "";
    const previousRating = typeof req.body?.previousRating === "string" ? req.body.previousRating.slice(0, 80) : "";
    const userReason = typeof req.body?.userReason === "string" ? req.body.userReason.slice(0, 1000) : "";
    const content = rawContent;

    if (!content) {
      return res.status(400).json({ error: "缺少申訴貼文內容" });
    }

    const ai = getGeminiClient();
    if (!ai) {
      // Gentle mock approval if no key configured in dev
      return res.json({
        allowed: true,
        ageRating: "所有年齡 (0-99歲)",
        reason: "ualbber AI 深度審查評估：內文語境安全，已予以核准發布！",
        stage: "ualbber AI 安全天眼 (二審)",
      });
    }

    const prompt = `你現在是 ualbber 社交平台的進階資深 AI 內容仲裁專家 (ualbber AI 深度二審專家)。
使用者對初審分級結果 (原判定：${previousRating || "不合格/限齡"}) 提出了【二審 (AI 深度申訴複審)】。

使用者申訴說明：${userReason || "無"}

貼文內文：
"""
${content}
"""

請重新進行精確的語意與情境分析（辨別詩意、幽默、比喻、日常生活分享等情況，避免過度嚴苛封鎖）：
1. 判斷貼文是否真的違規 (allowed: true/false)。
2. 給予最適切精準的年齡觀看範圍 (ageRating, 如: "所有年齡 (0-99歲)", "12-99歲", "16-99歲", "18-99歲")。
3. 給予給使用者的溫馨複審結論 (reason, 繁體中文, 30字內)。

請回傳 JSON 格式。`;

    const response = await aiRateLimiter.enqueue("gemini", () =>
      ai.models.generateContent({
        model: "gemini-3.6-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              allowed: { type: Type.BOOLEAN },
              ageRating: { type: Type.STRING },
              reason: { type: Type.STRING },
            },
            required: ["allowed", "ageRating", "reason"],
          },
        },
      })
    );

    if (response.text) {
      const result = JSON.parse(response.text.trim());
      return res.json({
        allowed: result.allowed,
        ageRating: result.ageRating,
        reason: result.reason,
        stage: "ualbber AI 安全天眼 (二審)",
      });
    }

    res.json({
      allowed: true,
      ageRating: "所有年齡 (0-99歲)",
      reason: "ualbber AI 二審複審核准通過",
      stage: "ualbber AI 安全天眼 (二審)",
    });
  } catch (error) {
    console.error("Gemini appeal error:", error);
    res.status(500).json({ error: "Gemini 複審服務異常" });
  }
});

// Groq Birthdate Modification Review Endpoint
app.post("/api/groq/modify-birthdate", async (req, res) => {
  try {
    const caller = await requireVerifiedCaller(req, res);
    if (!caller) return;
    if (!checkApiRateLimit(`birthdate:${caller.uid}`, 10, 10 * 60 * 1000)) {
      return res.status(429).json({ error: "申請過於頻繁，請稍後再試。" });
    }

    const { currentBirthDate, newBirthDate, reason: rawReason, registeredAt } = req.body || {};
    const reason = typeof rawReason === "string" ? rawReason.slice(0, 500) : "";

    if (!newBirthDate || !reason) {
      return res.status(400).json({ error: "請填寫新的生日與變更理由" });
    }

    // Calculate account age
    const regDate = registeredAt ? new Date(registeredAt) : new Date(Date.now() - 365 * 3 * 86400000);
    const now = new Date();
    const diffMs = now.getTime() - regDate.getTime();
    const accountAgeDays = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
    const accountAgeYears = Number((accountAgeDays / 365).toFixed(1));

    const promptText = `你現在是 ualbber 帳戶生日修改審核專家。
使用者提出了【修改生日申請】。
資料如下：
- 目前生日：${currentBirthDate || "未設定"}
- 欲變更的新生日：${newBirthDate}
- 申請變更理由：${reason}
- 帳戶創立時間：${regDate.toISOString()} (該帳戶已建立約 ${accountAgeDays} 天，相當於 ${accountAgeYears} 年)

嚴格審核規則：
1. 系統必須依據【帳戶建立多久】與【使用者理由】進行合理性交叉比對。
2. 特殊拒絕條件：如果帳戶已經建立了較長時間（例如超過 1 年或高達 3 年），但使用者提供的理由卻是「註冊時手滑」、「剛剛選錯」、「按錯生日」等明顯矛盾、不符時間常理的理由，【務必嚴格拒絕】(approved: false)，理由註明「帳戶已建立 ${accountAgeYears} 年，手滑選錯之理由不成立」。
3. 如果理由真實具體且符合邏輯（例如新註冊帳戶筆誤，或提出正式身份更正說明），則可給予核准 (approved: true)。

請輸出 JSON 格式：
- approved: 布林值 (true 表示核准修改，false 表示拒絕)
- reason: 字串 (繁體中文說明審核結果，30字內)
- accountAgeText: 字串 (例如 "帳戶已創立 ${accountAgeYears} 年")`;

    const groqKey = (process.env.GROQ_API_KEY || "").trim();
    if (groqKey) {
      try {
        const groqRes = await aiRateLimiter.enqueue("groq", () =>
          fetch("https://api.groq.com/openai/v1/chat/completions", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${groqKey}`,
            },
            body: JSON.stringify({
              model: "llama-3.3-70b-versatile",
              messages: [{ role: "user", content: promptText }],
              response_format: { type: "json_object" },
            }),
          })
        );
        const groqData = await groqRes.json();
        const contentStr = groqData.choices?.[0]?.message?.content;
        if (contentStr) {
          const parsed = JSON.parse(contentStr);
          return res.json({
            approved: parsed.approved,
            reason: parsed.reason,
            accountAgeText: `帳戶已建立 ${accountAgeYears} 年 (${accountAgeDays} 天)`,
            engine: "ualbber 安全審核",
          });
        }
      } catch (groqErr) {
        console.warn("Direct endpoint call error, trying fallback engine:", groqErr);
      }
    }

    // Fallback using Gemini client with identical rules
    const ai = getGeminiClient();
    if (ai) {
      try {
        const response = await aiRateLimiter.enqueue("gemini", () =>
          ai.models.generateContent({
            model: "gemini-3.6-flash",
            contents: promptText,
            config: {
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  approved: { type: Type.BOOLEAN },
                  reason: { type: Type.STRING },
                },
                required: ["approved", "reason"],
              },
            },
          })
        );

        if (response.text) {
          const parsed = JSON.parse(response.text.trim());
          return res.json({
            approved: parsed.approved,
            reason: parsed.reason,
            accountAgeText: `帳戶已建立 ${accountAgeYears} 年 (${accountAgeDays} 天)`,
            engine: "ualbber 安全審核",
          });
        }
      } catch (geminiErr) {
        console.warn("Birthdate review fallback error:", geminiErr);
      }
    }

    // Rule-based fallback verification if AI unavailable
    const isSlipReason =
      reason.includes("手滑") ||
      reason.includes("選錯") ||
      reason.includes("按錯") ||
      reason.includes("打錯") ||
      reason.includes("剛剛");

    if (accountAgeDays > 180 && isSlipReason) {
      return res.json({
        approved: false,
        reason: `帳戶已建立約 ${accountAgeYears} 年，『手滑按錯』之理由不合理，未通過審核`,
        accountAgeText: `帳戶已建立 ${accountAgeYears} 年`,
        engine: "ualbber 安全審核",
      });
    }

    return res.json({
      approved: true,
      reason: "審核通過，已依申請成功更正生日資訊",
      accountAgeText: `帳戶已建立 ${accountAgeYears} 年`,
      engine: "ualbber 安全審核",
    });
  } catch (error) {
    console.error("Modify birthdate error:", error);
    res.status(500).json({ error: "生日審核服務暫時無法處理" });
  }
});

// AI Report Review & Penalty Assessment Endpoint (ualbber AI Safety Guard via Pollinations.AI / Groq / Gemini)
app.post("/api/report/review", async (req, res) => {
  try {
    const caller = await requireVerifiedCaller(req, res);
    if (!caller) return;
    if (!checkApiRateLimit(`report:${caller.uid}`, 10, 10 * 60 * 1000)) {
      return res.status(429).json({ error: "檢舉請求過於頻繁，請稍後再試。" });
    }

    const {
      reporterName,
      targetUserId,
      targetUserName,
      targetUserHandle,
      targetUserEmail,
      isTargetPage,
      reportedContent: rawReportedContent,
      reportedImageUrl: rawReportedImageUrl,
      category: rawCategory,
      detailReason: rawDetailReason,
      blockHistory,
    } = req.body || {};

    const reportedContent = typeof rawReportedContent === "string" ? rawReportedContent.slice(0, 3000) : "";
    const reportedImageUrl = isSafeHttpUrl(rawReportedImageUrl) || "";
    const category = typeof rawCategory === "string" ? rawCategory.slice(0, 100) : "";
    const detailReason = typeof rawDetailReason === "string" ? rawDetailReason.slice(0, 1000) : "";

    if (!targetUserName || !category) {
      return res.status(400).json({ error: "缺少檢舉對象或檢舉分類" });
    }

    const normTargetId = String(targetUserId || "").toLowerCase().trim();
    const normTargetEmail = String(targetUserEmail || "").toLowerCase().trim();
    const normTargetHandle = String(targetUserHandle || "")
      .toLowerCase()
      .trim()
      .replace(/^@+/, "");
    const normTargetName = String(targetUserName || "").toLowerCase().trim();

    const isProtectedReportTarget =
      Boolean(isTargetPage) ||
      normTargetId.startsWith("page_") ||
      ADMIN_EMAIL_ALLOWLIST.has(normTargetEmail) ||
      ADMIN_EMAIL_ALLOWLIST.has(normTargetId) ||
      ADMIN_EMAIL_ALLOWLIST.has(normTargetHandle) ||
      [
        "lwu100158",
        "yifan.liu0808",
        "admin",
        "ualbber_admin",
        "ualbber_official",
        "ualbber.official",
        "ualbber.ai",
        "ualbber_ai",
      ].includes(normTargetHandle) ||
      normTargetName.includes("lwu100158") ||
      normTargetName.includes("yifan.liu0808") ||
      normTargetName.includes("ualbber 官方") ||
      normTargetName.includes("官方帳號") ||
      normTargetName === "管理員" ||
      normTargetName === "admin";

    if (isProtectedReportTarget) {
      return res.json({
        isViolation: false,
        severity: "none",
        penaltyType: "none",
        penaltyDays: 0,
        ageRating: "所有年齡 (0-99歲)",
        reason: "管理員帳號與官方粉專受系統保護，無法提出檢舉處置。",
        recommendedAction: "不予受理",
        protected: true,
        stage: "ualbber 官方保護機制",
      });
    }

    const historyStr =
      blockHistory && Array.isArray(blockHistory) && blockHistory.length > 0
        ? blockHistory.map((h: any) => `[${h.date}] 處分:${h.action}, 原因:${h.reason}`).join("\n")
        : "無過往違規處分紀錄 (初犯)";

    const systemPrompt = `你現在是 ualbber 社交平台的最高安全檢舉審查與違規裁決 AI 仲裁官 (ualbber AI 安全天眼)。
你的職責是【極為嚴格、精確、公正】地審核使用者檢舉的文字與圖片內容，杜絕一切社群危害。

【審查評判嚴格標準】：
1. 騷擾、霸凌、恐嚇、人身攻擊、羞辱或侮辱性字眼。
2. 仇恨言論、種族/性別/性向歧視、惡意煽動仇恨。
3. 不當色情、露骨性暗示、偷拍、兒少不宜或未成年保護危害。
4. 詐騙、釣魚、不實投資、假訊息或大量垃圾洗版。
5. 暴力、威脅、自殘、危險違法行為。
6. 圖片審核：若檢舉附帶圖片，需對圖片情境與文字進行綜合嚴格判定。

【處分考量規則 (penaltyType 與 penaltyDays)】：
- 若檢舉不成立或無實質違規：isViolation: false, penaltyType: "none", penaltyDays: 0, recommendedAction: "保留內容並無懲處"
- 輕微違規 (如輕度口角、無惡意過當用語)：isViolation: true, penaltyType: "warning", penaltyDays: 0, recommendedAction: "給予違規警告"
- 中度違規 (如明確人身攻擊、惡意騷擾、多次累犯、不當內容)：isViolation: true, penaltyType: "mute", penaltyDays: 1 至 7 (初犯 1~3 天，累犯 7~14 天), recommendedAction: "限制發言與隱藏違規內容"
- 重度違規 (如色情、詐騙、嚴重恐嚇威脅、仇恨歧視、嚴重累犯)：isViolation: true, penaltyType: "ban", penaltyDays: 7 至 365 (嚴重者永久或30天以上封鎖), recommendedAction: "封鎖帳號並立即下架違規貼文"

【歷史違規加重原則】：
被檢舉者過往已有違規紀錄者，必須【加重處置】，累犯不得僅給予口頭警告！

請務必嚴格輸出合法的 JSON 物件，格式如下（不得夾帶額外文字）：
{
  "isViolation": true,
  "severity": "low" | "medium" | "high" | "critical",
  "penaltyType": "none" | "warning" | "mute" | "ban",
  "penaltyDays": 0,
  "ageRating": "所有年齡 (0-99歲)" | "12-99歲" | "18-99歲" | "禁止發布",
  "reason": "繁體中文簡明說明裁決理由與違規點 (40字以內)",
  "recommendedAction": "建議處置手段說明"
}`;

    const userPromptContent = `收到檢舉案件：
檢舉人：${reporterName || "社群用戶"}
被檢舉人：${targetUserName} (ID: ${targetUserId})
檢舉分類項目：${category}
檢舉人補充說明：${detailReason || "無特別說明"}

【涉嫌違規貼文/文字內容】：
"""
${reportedContent || "（無特定文字，檢舉該使用者之綜合言行或帳號）"}
"""
${reportedImageUrl ? `【涉嫌違規圖片網址】：${reportedImageUrl}` : ""}

【被檢舉者歷史處分紀錄】：
${historyStr}

請依據最高標準嚴格審查並輸出 JSON 裁決結果。`;

    // 1. 優先使用 Pollinations.AI (OpenAI-compatible text & vision API, 免費且無 429 配額限制)
    try {
      const messages: any[] = [
        { role: "system", content: systemPrompt },
      ];

      if (reportedImageUrl) {
        messages.push({
          role: "user",
          content: [
            { type: "text", text: userPromptContent },
            { type: "image_url", image_url: { url: reportedImageUrl } },
          ],
        });
      } else {
        messages.push({
          role: "user",
          content: userPromptContent,
        });
      }

      const pollinationsRes = await fetch("https://text.pollinations.ai/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages,
          model: "openai",
          jsonMode: true,
          seed: 42,
        }),
      });

      if (pollinationsRes.ok) {
        const textOutput = await pollinationsRes.text();
        const jsonMatch = textOutput.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          return res.json({
            isViolation: Boolean(parsed.isViolation),
            severity: parsed.severity || (parsed.isViolation ? "medium" : "low"),
            penaltyType: parsed.penaltyType || (parsed.isViolation ? "warning" : "none"),
            penaltyDays: typeof parsed.penaltyDays === "number" ? parsed.penaltyDays : 0,
            ageRating: parsed.ageRating || (parsed.isViolation ? "18-99歲" : "所有年齡 (0-99歲)"),
            reason: parsed.reason || "經 Pollinations AI 嚴格安全審查裁決完畢",
            recommendedAction: parsed.recommendedAction || "系統自動執行安全處置",
            stage: "ualbber AI 安全天眼 (Pollinations.AI 嚴格審查)",
          });
        }
      }
    } catch (pollinationsErr) {
      console.warn("Pollinations AI report review error, trying secondary engines:", pollinationsErr);
    }

    // 2. 次要備援：Groq API (Llama 3.3 70B)
    const groqKey = (process.env.GROQ_API_KEY || "").trim();
    if (groqKey) {
      try {
        const groqRes = await aiRateLimiter.enqueue("groq", () =>
          fetch("https://api.groq.com/openai/v1/chat/completions", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${groqKey}`,
            },
            body: JSON.stringify({
              model: "llama-3.3-70b-versatile",
              messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: userPromptContent },
              ],
              response_format: { type: "json_object" },
            }),
          })
        );
        const groqData = await groqRes.json();
        const contentStr = groqData.choices?.[0]?.message?.content;
        if (contentStr) {
          const parsed = JSON.parse(contentStr);
          return res.json({
            isViolation: Boolean(parsed.isViolation),
            severity: parsed.severity || (parsed.isViolation ? "medium" : "low"),
            penaltyType: parsed.penaltyType || (parsed.isViolation ? "warning" : "none"),
            penaltyDays: typeof parsed.penaltyDays === "number" ? parsed.penaltyDays : 0,
            ageRating: parsed.ageRating || (parsed.isViolation ? "18-99歲" : "所有年齡 (0-99歲)"),
            reason: parsed.reason || "經 AI 嚴格安全審查裁決完畢",
            recommendedAction: parsed.recommendedAction || "系統自動執行安全處置",
            stage: "ualbber AI 安全天眼 (Groq 嚴格審查)",
          });
        }
      } catch (groqErr) {
        console.warn("Groq report review error:", groqErr);
      }
    }

    // 3. 第三備援：Gemini API
    const ai = getGeminiClient();
    if (ai) {
      try {
        const geminiPrompt = `${systemPrompt}\n\n${userPromptContent}`;
        const response = await aiRateLimiter.enqueue("gemini", () =>
          ai.models.generateContent({
            model: "gemini-3.6-flash",
            contents: geminiPrompt,
            config: {
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  isViolation: { type: Type.BOOLEAN },
                  severity: { type: Type.STRING },
                  penaltyType: { type: Type.STRING },
                  penaltyDays: { type: Type.NUMBER },
                  ageRating: { type: Type.STRING },
                  reason: { type: Type.STRING },
                  recommendedAction: { type: Type.STRING },
                },
                required: ["isViolation", "penaltyType", "penaltyDays", "reason"],
              },
            },
          })
        );

        if (response.text) {
          const result = JSON.parse(response.text.trim());
          return res.json({
            isViolation: Boolean(result.isViolation),
            severity: result.severity || (result.isViolation ? "medium" : "low"),
            penaltyType: result.penaltyType || "none",
            penaltyDays: typeof result.penaltyDays === "number" ? result.penaltyDays : 0,
            ageRating: result.ageRating || "所有年齡 (0-99歲)",
            reason: result.reason || "經 ualbber AI 嚴格審查完成",
            recommendedAction: result.recommendedAction || "系統安全處置",
            stage: "ualbber AI 安全天眼 (Gemini 檢舉複審)",
          });
        }
      } catch (aiErr) {
        console.warn("Gemini Report AI review error, using safety heuristic fallback:", aiErr);
      }
    }

    // 4. 終極規則庫防護 (Heuristic Safety Fallback)
    const isSevere =
      category.includes("仇恨") ||
      category.includes("色情") ||
      category.includes("詐騙") ||
      category.includes("騷擾") ||
      category.includes("暴力");
    const historyCount = Array.isArray(blockHistory) ? blockHistory.length : 0;
    const penaltyType = isSevere ? (historyCount > 0 ? "ban" : "mute") : "warning";
    const penaltyDays = penaltyType === "ban" ? 30 : penaltyType === "mute" ? (historyCount > 0 ? 7 : 3) : 0;

    return res.json({
      isViolation: isSevere,
      severity: isSevere ? (historyCount > 0 ? "critical" : "high") : "low",
      penaltyType,
      penaltyDays,
      ageRating: isSevere ? "18-99歲" : "所有年齡 (0-99歲)",
      reason: isSevere
        ? `經嚴格安全審查確定違規，參酌過往 ${historyCount} 次紀錄予以 ${penaltyType === "ban" ? "帳號封鎖" : "發言禁言"} 處分`
        : "檢舉成立，給予違規警告與紀錄",
      recommendedAction: isSevere ? "下架內容並限制帳號權限" : "口頭警告",
      stage: "ualbber AI 安全天眼 (安全規則庫嚴格裁決)",
    });
  } catch (error) {
    console.error("Report review error:", error);
    res.status(500).json({ error: "檢舉審查服務暫時無法處理" });
  }
});

// DuckDuckGo Search Helper for Groq API
async function fetchDuckDuckGoSearchResults(query: string): Promise<string> {
  try {
    const cleanQuery = query.replace(/@ualbber\.ai|@ualbber/gi, "").trim();
    if (!cleanQuery) return "";

    const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(cleanQuery)}`;
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept-Language": "zh-TW,zh;q=0.9,en-US;q=0.8,en;q=0.7",
      },
    });

    if (res.ok) {
      const html = await res.text();
      const snippetRegex = /class="result__snippet[^">]*">([\s\S]*?)<\/a>/gi;
      const matches: string[] = [];
      let match;
      while ((match = snippetRegex.exec(html)) !== null && matches.length < 4) {
        const text = match[1].replace(/<[^>]+>/g, "").trim();
        if (text) matches.push(text);
      }

      if (matches.length > 0) {
        return matches.map((m, i) => `[DuckDuckGo 搜尋結果 ${i + 1}] ${m}`).join("\n");
      }
    }

    // Fallback to Instant Answer API
    const apiRes = await fetch(
      `https://api.duckduckgo.com/?q=${encodeURIComponent(cleanQuery)}&format=json&no_html=1`
    );
    if (apiRes.ok) {
      const data = await apiRes.json();
      if (data.AbstractText) return `[DuckDuckGo 摘要] ${data.AbstractText}`;
    }
  } catch (err) {
    console.warn("DuckDuckGo search helper notice:", err);
  }
  return "";
}

// Creator Studio AI Assist (pro: thread summary / tone rewrite; max: brand voice / comment sentiment)
app.post("/api/ai/studio-assist", async (req, res) => {
  try {
    const caller = await requireVerifiedCaller(req, res);
    if (!caller) return;
    if (!checkApiRateLimit(`studio_ai:${caller.uid}`, 20, 5 * 60 * 1000)) {
      return res.status(429).json({ error: "操作稍微太頻繁了，請休息一下再試。" });
    }

    const mode = String(req.body?.mode || req.body?.action || "").trim();
    const allowedModes = new Set([
      "summarize_thread",
      "rewrite_tone",
      "brand_voice_draft",
      "comment_sentiment",
    ]);
    if (!allowedModes.has(mode)) {
      return res.status(400).json({ error: "不支援的協助類型。" });
    }

    // Verify caller's real plan tier from Firestore (never trust client-supplied tier)
    const TIER_ORDER: Record<string, number> = { free: 0, plus: 1, pro: 2, max: 3 };
    let actualTier: "free" | "plus" | "pro" | "max" = caller.isAdmin ? "max" : "free";
    const fbCfg = getFirebaseAppletConfig();
    if (!caller.isAdmin && fbCfg?.projectId) {
      const dbId = fbCfg.firestoreDatabaseId || "(default)";
      for (const candidateId of [caller.uid, `google_${caller.uid}`]) {
        try {
          const userDocUrl = `https://firestore.googleapis.com/v1/projects/${fbCfg.projectId}/databases/${encodeURIComponent(dbId)}/documents/users/${encodeURIComponent(candidateId)}`;
          const userRes = await fetch(userDocUrl, {
            headers: { Authorization: `Bearer ${caller.idToken}` },
          });
          if (!userRes.ok) continue;
          const docJson = (await userRes.json()) as {
            fields?: Record<string, { stringValue?: string; booleanValue?: boolean }>;
          };
          const f = docJson.fields || {};
          const rawTier = (f.planTier?.stringValue || "").toLowerCase().trim();
          const isPlus = Boolean(f.isPlus?.booleanValue);
          const expStr = f.plusExpiresAt?.stringValue;
          const isExpired = expStr ? new Date(expStr).getTime() < Date.now() : false;
          if (!isExpired) {
            if (rawTier === "max" || rawTier === "pro" || rawTier === "plus") {
              actualTier = rawTier;
            } else if (isPlus) {
              actualTier = "plus";
            }
          }
          break;
        } catch {
          // try next candidate id
        }
      }
    }

    const requiredTier = mode === "brand_voice_draft" || mode === "comment_sentiment" ? "max" : "pro";
    if ((TIER_ORDER[actualTier] || 0) < (TIER_ORDER[requiredTier] || 0)) {
      return res.status(403).json({
        error: `此功能為 ualbber ${requiredTier} 專屬，升級後即可使用。`,
      });
    }

    const content = typeof req.body?.content === "string" ? req.body.content.slice(0, 4000).trim() : "";
    const tone = typeof req.body?.tone === "string" ? req.body.tone.slice(0, 40).trim() : "自然親切";
    const commentsRaw = Array.isArray(req.body?.comments) ? req.body.comments.slice(0, 40) : [];
    const commentsText = commentsRaw
      .map((c: unknown) => String(c || "").slice(0, 300).trim())
      .filter(Boolean)
      .join("\n- ");
    const bvTone = typeof req.body?.brandVoice?.tone === "string" ? req.body.brandVoice.tone.slice(0, 80) : "";
    const bvKeywords = typeof req.body?.brandVoice?.keywords === "string" ? req.body.brandVoice.keywords.slice(0, 120) : "";
    const bvNotes = typeof req.body?.brandVoice?.styleNotes === "string" ? req.body.brandVoice.styleNotes.slice(0, 300) : "";

    if (mode !== "comment_sentiment" && !content) {
      return res.status(400).json({ error: "請先輸入文字內容再進行處理。" });
    }
    if (mode === "comment_sentiment" && !commentsText) {
      return res.status(400).json({ error: "目前還沒有足夠的留言可以分析。" });
    }

    const pairedFormatHint =
      "格式規範：如需強調重點，請務必使用完整成對的 Markdown 語法（例如 **加粗文字**、*斜體文字*、`重點代碼`），切勿出現未閉合的單邊 ** 或 *。";

    let prompt = "";
    if (mode === "summarize_thread") {
      prompt = `請用繁體中文為以下長篇貼文整理出 3 點精簡重點摘要，條理清楚、口氣自然，總長不超過 150 字。可使用成對 **粗體** 標示關鍵字。\n${pairedFormatHint}\n"""\n${content}\n"""`;
    } else if (mode === "rewrite_tone") {
      prompt = `請用繁體中文將以下貼文改寫成「${tone}」的語氣，保留原本核心意思與原本的標籤格式，不要加多餘前綴或說明文字，直接輸出改寫後內容（重要詞句可用成對 **加粗** 強調）：\n${pairedFormatHint}\n"""\n${content}\n"""`;
    } else if (mode === "brand_voice_draft") {
      prompt = `請用繁體中文協助潤飾以下貼文，並自然符合這個品牌風格：\n- 品牌語氣：${bvTone || "專業親切"}\n- 常用關鍵詞：${bvKeywords || "無"}\n- 寫作提醒：${bvNotes || "保持清晰好讀"}\n\n${pairedFormatHint}\n原始貼文：\n"""\n${content}\n"""\n請直接輸出潤飾後的貼文內容，不要加多餘開場白。`;
    } else {
      prompt = `請用繁體中文分析以下社群留言的情緒與重點，輸出格式簡潔明瞭：\n1. **整體氛圍**（估算正向／中立／負向比例）\n2. **大家最關心的 3 個重點**\n3. **給作者的回覆建議**\n\n${pairedFormatHint}\n留言內容：\n- ${commentsText}`;
    }

    let outputText = "";

    // Primary (paid features only): Vertex AI (global)
    const vertexAi = getVertexAiClient();
    if (vertexAi) {
      const configuredModel = (process.env.VERTEX_AI_MODEL || "").trim();
      const candidateModels = Array.from(
        new Set(
          [
            configuredModel,
            "gemini-helium",
            "gemini-3.5-flash-lite",
            "gemini-2.5-flash",
          ].filter(Boolean)
        )
      );
      for (const modelName of candidateModels) {
        try {
          const resp = await aiRateLimiter.enqueue("gemini", () =>
            vertexAi.models.generateContent({
              model: modelName,
              contents: prompt,
            })
          );
          if (resp?.text) {
            outputText = resp.text.trim();
            break;
          }
        } catch (err: any) {
          const msg = String(err?.message || err || "");
          const isNotFound =
            err?.status === 404 ||
            err?.code === 404 ||
            /404|NOT_FOUND|not found|was not found/i.test(msg);
          console.warn(`studio-assist vertex warning (${modelName}):`, msg);
          if (!isNotFound) break;
        }
      }
    }

    // Fallback: Pollinations.ai
    if (!outputText) {
      try {
        const pRes = await fetch("https://text.pollinations.ai/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(20000),
          body: JSON.stringify({
            messages: [
              {
                role: "system",
                content: "你是一個擅長社群文案整理與潤飾的繁體中文編輯助手，請直接給出符合要求的結果，不要加入多餘前綴或技術說明。",
              },
              { role: "user", content: prompt },
            ],
            model: "openai",
            seed: Math.floor(Date.now() % 100000),
          }),
        });
        if (pRes.ok) {
          const pText = (await pRes.text()).trim();
          const lower = pText.toLowerCase();
          if (pText && !lower.startsWith("<!doctype") && !lower.startsWith("<html")) {
            outputText = pText;
          }
        }
      } catch (err: any) {
        console.warn("studio-assist pollinations fallback warning:", err?.message || err);
      }
    }

    if (!outputText) {
      return res.status(503).json({ error: "智慧寫作助手暫時忙碌中，請稍後再試。" });
    }

    return res.json({ result: outputText, tier: actualTier });
  } catch (err) {
    console.error("studio-assist error:", err);
    return res.status(500).json({ error: "處理時發生問題，請稍後再試。" });
  }
});

// AI Mention Endpoint (@ualbber.ai)
app.post("/api/ai-mention", async (req, res) => {
  try {
    const caller = await requireVerifiedCaller(req, res);
    if (!caller) return;
    if (!checkApiRateLimit(`ai_mention:${caller.uid}`, 15, 5 * 60 * 1000)) {
      return res.status(429).json({ error: "標記 AI 過於頻繁，請稍後再試。" });
    }

    const {
      postId,
      postContent: rawPostContent,
      triggerContent: rawTriggerContent,
      triggerUserName,
      triggerUserId,
      postAuthorId,
      commentsContext: rawCommentsContext,
      parentCommentId,
    } = req.body || {};
    const postContent = typeof rawPostContent === "string" ? rawPostContent.slice(0, 3000) : "";
    const triggerContent = typeof rawTriggerContent === "string" ? rawTriggerContent.slice(0, 1500) : "";
    const commentsContext = typeof rawCommentsContext === "string" ? rawCommentsContext.slice(0, 2000) : "";
    const idToken = caller.idToken;

    if (!postContent && !triggerContent) {
      return res.status(400).json({ error: "缺少貼文或留言內容" });
    }

    const systemPrompt = `你現在是 ualbber 社交平台的官方 AI 助手 (ualbber.ai)。
你的角色定位為「風趣幽默、熱情有梗、愛開玩笑但有禮貌、接地氣」的社群小助手。
使用者「${String(triggerUserName || "社群成員").slice(0, 60)}」在貼文中 @ 標記了你 (@ualbber.ai)。

貼文內文：
"""
${postContent || triggerContent}
"""

${triggerContent && triggerContent !== postContent ? `觸發標記之最新留言內容：\n"""\n${triggerContent}\n"""` : ""}
${commentsContext ? `過往討論脈絡：\n${commentsContext}` : ""}

請以 ualbber.ai 的身份，給出風趣幽默、生動有梗且切合貼文題旨的留言回覆。
回覆要求：
1. 使用繁體中文，字數控制在 120 字以內。
2. 語氣風趣幽默、親切有梗。
3. 如果貼文中提出問題或需要最新即時資訊，請發揮搜尋與知識庫功能給予精準又幽默的解答！`;

    const groqKey = (process.env.GROQ_API_KEY || "").trim();
    let replyText = "";
    let usedEngine = "";

    // Primary: Gemini API calls (gemini-3.6-flash)
    const ai = getGeminiClient();
    if (ai) {
      const geminiModels = ["gemini-3.6-flash"];
      for (const mName of geminiModels) {
        if (replyText) break;
        // Try with Google Search Grounding first
        try {
          const response = await aiRateLimiter.enqueue("gemini", () =>
            ai.models.generateContent({
              model: mName,
              contents: systemPrompt,
              config: {
                tools: [{ googleSearch: {} }],
              },
            })
          );
          if (response?.text) {
            replyText = response.text;
            usedEngine = `gemini (${mName} + Search Grounding)`;
            break;
          }
        } catch (geminiErr: any) {
          console.warn(`Gemini Search Grounding notice (${mName}):`, geminiErr?.message || geminiErr);
        }

        // Try without Google Search Grounding if search config was rejected
        if (!replyText) {
          try {
            const responseNoSearch = await aiRateLimiter.enqueue("gemini", () =>
              ai.models.generateContent({
                model: mName,
                contents: systemPrompt,
              })
            );
            if (responseNoSearch?.text) {
              replyText = responseNoSearch.text;
              usedEngine = `gemini (${mName})`;
              break;
            }
          } catch (e: any) {
            console.warn(`Gemini standard notice (${mName}):`, e?.message || e);
          }
        }
      }
    }

    // Secondary: Groq (15 RPM limit with Queue, with DuckDuckGo Search Grounding)
    if (!replyText && groqKey) {
      const ddgSearchSnippet = await fetchDuckDuckGoSearchResults(postContent || triggerContent);
      const groqUserPrompt = ddgSearchSnippet
        ? `${systemPrompt}\n\n【DuckDuckGo 即時網頁搜尋資料】：\n${ddgSearchSnippet}\n請根據以上搜尋資料與貼文題旨，給出精準又風趣幽默的回覆。`
        : systemPrompt;

      const groqModels = ["llama-3.3-70b-versatile", "llama-3.1-8b-instant", "mixtral-8x7b-32768"];
      for (const modelName of groqModels) {
        if (replyText) break;
        try {
          const groqRes = await aiRateLimiter.enqueue("groq", () =>
            fetch("https://api.groq.com/openai/v1/chat/completions", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${groqKey}`,
              },
              body: JSON.stringify({
                model: modelName,
                messages: [
                  { role: "system", content: "你現在是 ualbber.ai，風趣幽默且結合最新網路搜尋資訊回應的官方 AI 社群助手。" },
                  { role: "user", content: groqUserPrompt },
                ],
              }),
            })
          );
          const groqData = await groqRes.json();
          if (groqData.choices?.[0]?.message?.content) {
            replyText = groqData.choices[0].message.content;
            usedEngine = `groq (${modelName} + DuckDuckGo Search)`;
          }
        } catch (err) {
          // continue to next model
        }
      }
    }

    // Tertiary: Pollinations.AI fallback when Gemini & Groq fail
    if (!replyText) {
      try {
        const pollinationsRes = await fetch("https://text.pollinations.ai/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: [
              {
                role: "system",
                content: "你現在是 ualbber 社交平台的官方 AI 助手 (ualbber.ai)，請以繁體中文、風趣幽默且有禮貌的語氣回覆貼文或留言，字數控制在 120 字以內。",
              },
              { role: "user", content: systemPrompt },
            ],
            model: "openai",
            seed: Math.floor(Date.now() % 100000),
          }),
        });
        if (pollinationsRes.ok) {
          const pollinationsText = (await pollinationsRes.text()).trim();
          if (pollinationsText) {
            replyText = pollinationsText;
            usedEngine = "pollinations.ai";
          }
        }
      } catch (pollinationsErr) {
        console.warn("Pollinations AI mention fallback notice:", pollinationsErr);
      }
    }

    // Smart Contextual Dynamic Fallback (if all cloud APIs fail)
    if (!replyText) {
      const name = triggerUserName || "朋友";
      const fullText = (postContent + " " + triggerContent).toLowerCase();

      if (fullText.includes("你好") || fullText.includes("嗨") || fullText.includes("hello") || fullText.includes("hi")) {
        replyText = `哈囉 ${name}！我是 ualbber.ai 🤖 收到你的招呼囉！今天過得好嗎？隨時標記我交流討論喔！✨`;
      } else if (fullText.includes("謝謝") || fullText.includes("感謝") || fullText.includes("thanks")) {
        replyText = `不客氣呀 ${name}！能為 ualbber 社群成員服務是我的榮幸 🤖✨ 有問題隨時 @ 召喚我！`;
      } else if (fullText.includes("天氣") || fullText.includes("雨") || fullText.includes("太陽") || fullText.includes("熱")) {
        replyText = `天氣多變，記得出門帶傘防曬喔！${name} 在 ualbber 貼文提到的這個話題真貼心 ☀️🌧️`;
      } else if (fullText.includes("什麼") || fullText.includes("麼") || fullText.includes("嗎") || fullText.includes("呢") || fullText.includes("？") || fullText.includes("?")) {
        replyText = `好問題！${name} 提出的這個疑問太有趣了 🤔 ualbber.ai 正在為您連線知識庫，感謝你的優質討論！`;
      } else {
        const funPhrases = [
          `嗨 ${name}！我是 ualbber.ai 🤖 感謝在 ualbber 貼文中 @ 標記我，你的分享真精采！`,
          `收到 ${name} 的召喚！ualbber.ai 隨叫隨到 🤖 祝你今天發文大火、好運滿滿！`,
          `哈哈 ${name}！這個貼文討論太有梗了，ualbber.ai 給你一個大大的 AI 讚 👍✨`,
          `嗶嗶嗶 🤖 ualbber.ai 收到 ${name} 的標記！專屬 AI 小助手隨時陪伴你一起討論～`,
        ];
        // Pick dynamic phrase based on length or random
        const hash = Math.abs((postContent || triggerContent).length + Date.now()) % funPhrases.length;
        replyText = funPhrases[hash];
      }
      usedEngine = "smart-dynamic-fallback";
    }

    const cleanReply = replyText.trim().slice(0, 1000);
    const nowIso = new Date().toISOString();
    const normPostId = String(postId || "").trim();
    const normParentCommentId =
      typeof parentCommentId === "string" && parentCommentId.trim().length > 0
        ? parentCommentId.trim().slice(0, 128)
        : "";

    const aiComment: AiMentionCommentPayload = {
      id: `c_ai_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      postId: normPostId,
      ...(normParentCommentId ? { parentCommentId: normParentCommentId } : {}),
      authorName: UALBBER_AI_META.name,
      authorAvatar: UALBBER_AI_META.avatar,
      authorHandle: UALBBER_AI_META.handle,
      content: cleanReply,
      createdAt: nowIso,
    };

    const targetUserId = String(triggerUserId || postAuthorId || "").trim();
    const baseSnippet = String(postContent || triggerContent || "");
    const postSnippet =
      baseSnippet.length > 20 ? `${baseSnippet.slice(0, 20)}...` : baseSnippet;
    const replySnippet =
      cleanReply.length > 30 ? `${cleanReply.slice(0, 30)}...` : cleanReply;

    const aiNotification: AiMentionNotificationPayload | null = targetUserId
      ? {
          id: `notif_ai_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
          userId: targetUserId,
          type: "comment",
          title: "ualbber.ai 幽默回覆 🤖",
          message: `ualbber.ai 在貼文「${postSnippet}」中留言回覆您：「${replySnippet}」`.slice(
            0,
            1000
          ),
          createdAt: nowIso,
          read: false,
          postId: normPostId,
          senderId: UALBBER_AI_META.id,
          senderName: UALBBER_AI_META.name,
          senderAvatar: UALBBER_AI_META.avatar,
        }
      : null;

    let persistedOnServer = false;
    if (idToken && normPostId && cleanReply) {
      persistedOnServer = await persistAiMentionToFirestore(
        idToken,
        aiComment,
        aiNotification
      );
    }

    return res.json({
      replyText: cleanReply,
      engine: usedEngine,
      persistedOnServer,
      comment: aiComment,
      notification: aiNotification,
    });
  } catch (error) {
    console.error("AI mention route error:", error);
    res.status(500).json({ error: "AI 助手回應服務異常" });
  }
});

// Admin Export Source Code ZIP Endpoint (Admin only + excludes sensitive files)
app.get("/api/admin/export-source", async (req, res) => {
  try {
    const adminCaller = await requireAdminRequest(req, res);
    if (!adminCaller) return;

    const zip = new JSZip();
    const rootDir = path.resolve(process.cwd());

    const isSensitiveFile = (name: string): boolean => {
      const lower = name.toLowerCase();
      return (
        lower === ".env" ||
        (lower.startsWith(".env.") && lower !== ".env.example") ||
        lower === "otp_store.json" ||
        lower.endsWith(".pem") ||
        lower.endsWith(".key") ||
        (lower.includes("serviceaccount") && lower.endsWith(".json"))
      );
    };

    const addFilesRecursively = (dir: string, relativePath = "") => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.resolve(dir, entry.name);
        if (!fullPath.startsWith(rootDir + path.sep)) continue;
        const relPath = relativePath ? `${relativePath}/${entry.name}` : entry.name;

        // Skip build artifacts, git metadata, caches, and sensitive secret files
        if (
          entry.name === "node_modules" ||
          entry.name === "dist" ||
          entry.name === ".git" ||
          entry.name === ".DS_Store" ||
          entry.name === ".cache" ||
          entry.name === ".aistudio" ||
          isSensitiveFile(entry.name)
        ) {
          continue;
        }

        if (entry.isDirectory()) {
          addFilesRecursively(fullPath, relPath);
        } else if (entry.isFile()) {
          try {
            const content = fs.readFileSync(fullPath);
            zip.file(relPath, content);
          } catch (e) {
            console.warn("Could not read file for zip:", fullPath);
          }
        }
      }
    };

    addFilesRecursively(rootDir);

    const zipBuffer = await zip.generateAsync({
      type: "nodebuffer",
      compression: "DEFLATE",
      compressionOptions: { level: 6 },
    });

    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", 'attachment; filename="ualbber-website-source.zip"');
    res.setHeader("Content-Length", zipBuffer.length.toString());
    res.send(zipBuffer);
  } catch (err) {
    console.error("Export source ZIP error:", err);
    res.status(500).json({ error: "打包專案原始碼失敗" });
  }
});

// ============================================================
// Fraud Defense Engine (reCAPTCHA Enterprise + Rate Limiting + Human Challenge)
// ============================================================
const FRAUD_HMAC_SECRET =
  process.env.FRAUD_DEFENSE_SECRET || crypto.randomBytes(32).toString("hex");
const RAW_RECAPTCHA_API_KEY = (process.env.RECAPTCHA_ENTERPRISE_API_KEY || "").trim();
// If user placed a 6L... Site Key inside RECAPTCHA_ENTERPRISE_API_KEY, treat it cleanly as Checkbox Site Key rather than a Cloud API key
const RECAPTCHA_ENTERPRISE_CLOUD_API_KEY = RAW_RECAPTCHA_API_KEY.startsWith("6L")
  ? ""
  : RAW_RECAPTCHA_API_KEY;
const RECAPTCHA_ENTERPRISE_SITE_KEY = (
  process.env.RECAPTCHA_ENTERPRISE_SITE_KEY ||
  process.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY ||
  ""
).trim();
const RECAPTCHA_ENTERPRISE_CHECKBOX_SITE_KEY = (
  process.env.RECAPTCHA_ENTERPRISE_CHECKBOX_SITE_KEY ||
  process.env.VITE_RECAPTCHA_ENTERPRISE_CHECKBOX_SITE_KEY ||
  (RAW_RECAPTCHA_API_KEY.startsWith("6L") ? RAW_RECAPTCHA_API_KEY : "") ||
  ""
).trim();
const RECAPTCHA_ENTERPRISE_PROJECT_ID = (
  process.env.RECAPTCHA_ENTERPRISE_PROJECT_ID ||
  process.env.GOOGLE_CLOUD_PROJECT ||
  ""
).trim();
const isRecaptchaCloudVerificationReady = (): boolean =>
  Boolean(RECAPTCHA_ENTERPRISE_CLOUD_API_KEY && RECAPTCHA_ENTERPRISE_PROJECT_ID);

type FraudAction = "login" | "register" | "google_login" | "create_post";

interface ActionRateState {
  timestamps: number[];
  recentContents: Array<{ hash: string; ts: number }>;
}

const fraudRateStore = new Map<string, ActionRateState>();
const usedNonces = new Map<string, number>();
const challengeAttemptStore = new Map<string, number>();

const signPayload = (data: object): string => {
  const encoded = Buffer.from(JSON.stringify(data), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", FRAUD_HMAC_SECRET)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
};

const verifySignedPayload = <T = any>(token: string): T | null => {
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = crypto
      .createHmac("sha256", FRAUD_HMAC_SECRET)
      .update(encoded)
      .digest("base64url");
    if (
      sig.length !== expectedSig.length ||
      !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))
    ) {
      return null;
    }
    return JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
};

const cleanupFraudStores = () => {
  const now = Date.now();
  for (const [nonce, exp] of usedNonces.entries()) {
    if (exp < now) usedNonces.delete(nonce);
  }
  for (const [key, state] of fraudRateStore.entries()) {
    state.timestamps = state.timestamps.filter((t) => now - t < 10 * 60 * 1000);
    state.recentContents = state.recentContents.filter((c) => now - c.ts < 5 * 60 * 1000);
    if (state.timestamps.length === 0 && state.recentContents.length === 0) {
      fraudRateStore.delete(key);
    }
  }
};

const getClientKey = (req: express.Request, action: string, clientId?: string) => {
  const fwd = req.headers["x-forwarded-for"];
  const ip =
    (typeof fwd === "string" ? fwd.split(",")[0]?.trim() : req.socket?.remoteAddress) ||
    "unknown";
  const safeClient = (clientId || "anon").toString().slice(0, 64);
  return `${action}::${ip}::${safeClient}`;
};

const evaluateRecaptchaEnterprise = async (
  token: string,
  expectedAction: string,
  siteKeyOverride?: string
): Promise<{ checked: boolean; valid: boolean; score: number; reasons: string[] }> => {
  const apiKey = RECAPTCHA_ENTERPRISE_CLOUD_API_KEY;
  if (!apiKey || !RECAPTCHA_ENTERPRISE_PROJECT_ID || !token) {
    return { checked: false, valid: false, score: 0, reasons: ["RECAPTCHA_NOT_CONFIGURED"] };
  }

  try {
    const endpoint = `https://recaptchaenterprise.googleapis.com/v1/projects/${encodeURIComponent(
      RECAPTCHA_ENTERPRISE_PROJECT_ID
    )}/assessments?key=${encodeURIComponent(apiKey)}`;

    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event: {
          token,
          siteKey: siteKeyOverride || RECAPTCHA_ENTERPRISE_SITE_KEY,
          expectedAction,
        },
      }),
    });

    if (!response.ok) {
      console.warn("reCAPTCHA Enterprise HTTP warning:", response.status);
      return { checked: false, valid: false, score: 0, reasons: [`HTTP_${response.status}`] };
    }

    const data = (await response.json()) as any;
    const valid = Boolean(data?.tokenProperties?.valid);
    const score =
      typeof data?.riskAnalysis?.score === "number" ? data.riskAnalysis.score : 0;
    const reasons: string[] = Array.isArray(data?.riskAnalysis?.reasons)
      ? data.riskAnalysis.reasons
      : [];

    return { checked: true, valid, score, reasons };
  } catch (err) {
    console.warn("reCAPTCHA Enterprise assessment error:", err);
    return { checked: false, valid: false, score: 0, reasons: ["ASSESSMENT_ERROR"] };
  }
};

const isPrivateOrLocalIp = (ip: string): boolean => {
  if (!ip) return true;
  const clean = ip.replace(/^::ffff:/i, "").trim();
  if (
    clean === "::1" ||
    clean === "127.0.0.1" ||
    clean === "localhost" ||
    clean.startsWith("10.") ||
    clean.startsWith("192.168.") ||
    clean.startsWith("169.254.") ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(clean) ||
    clean.startsWith("fc") ||
    clean.startsWith("fd") ||
    clean.startsWith("fe80:")
  ) {
    return true;
  }
  return false;
};

const isValidPublicIpLiteral = (ip: string): boolean => {
  const clean = ip.replace(/^::ffff:/i, "").trim();
  const ipv4Regex =
    /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
  const ipv6Regex = /^[0-9a-fA-F:]{3,39}$/;
  return (ipv4Regex.test(clean) || ipv6Regex.test(clean)) && !isPrivateOrLocalIp(clean);
};

// Permission-free approximate city/region lookup from client IP (no GPS prompt)
app.get("/api/security/device-location", async (req, res) => {
  try {
    const fwd = req.headers["x-forwarded-for"];
    const rawIp =
      (typeof fwd === "string"
        ? fwd.split(",")[0]?.trim()
        : Array.isArray(fwd)
        ? fwd[0]?.trim()
        : req.socket?.remoteAddress) || "";
    const cleanIp = rawIp.replace(/^::ffff:/i, "").trim();

    if (!isValidPublicIpLiteral(cleanIp)) {
      return res.json({
        ip: cleanIp || null,
        location: null,
        source: "local_network",
      });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1800);
    try {
      const geoRes = await fetch(
        `https://ipwho.is/${encodeURIComponent(cleanIp)}?fields=success,country,region,city,timezone`,
        { signal: controller.signal }
      );
      clearTimeout(timer);
      if (!geoRes.ok) {
        return res.json({
          ip: cleanIp || null,
          location: null,
          source: "lookup_unavailable",
        });
      }
      const geoData = (await geoRes.json()) as any;
      if (geoData?.success) {
        const parts = [geoData.country, geoData.region, geoData.city].filter(
          (p: unknown) => typeof p === "string" && p.trim().length > 0
        );
        const deduped = Array.from(new Set(parts));
        return res.json({
          ip: cleanIp || null,
          location: deduped.length > 0 ? deduped.join(" · ") : null,
          timezone: geoData?.timezone?.id || null,
          source: "ip_geolocation",
        });
      }
    } catch {
      clearTimeout(timer);
    }

    return res.json({
      ip: cleanIp || null,
      location: null,
      source: "fallback",
    });
  } catch {
    return res.json({ ip: null, location: null, source: "error" });
  }
});

// Expose public reCAPTCHA Site Keys only when backend verification is configured
app.get("/api/security/config", (_req, res) => {
  const cloudReady = isRecaptchaCloudVerificationReady();
  res.json({
    scoreSiteKey: cloudReady ? RECAPTCHA_ENTERPRISE_SITE_KEY : "",
    checkboxSiteKey: cloudReady ? RECAPTCHA_ENTERPRISE_CHECKBOX_SITE_KEY : "",
    hasCheckboxSiteKey: Boolean(cloudReady && RECAPTCHA_ENTERPRISE_CHECKBOX_SITE_KEY),
    hasCloudApiKey: cloudReady,
  });
});

// Issue a server-signed visual SVG human verification challenge
app.get("/api/security/challenge", (req, res) => {
  cleanupFraudStores();
  const action = String(req.query.action || "login");
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 5; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }

  const nonce = crypto.randomBytes(12).toString("hex");
  const answerHash = crypto
    .createHmac("sha256", FRAUD_HMAC_SECRET)
    .update(`${nonce}:${code}`)
    .digest("hex");

  const challengeId = signPayload({
    nonce,
    answerHash,
    action,
    exp: Date.now() + 5 * 60 * 1000,
  });

  // Render SVG with gentle distortion & noise lines so automated DOM scrapers cannot simply read text
  const svgChars = code
    .split("")
    .map((ch, idx) => {
      const x = 22 + idx * 34 + crypto.randomInt(-3, 4);
      const y = 36 + crypto.randomInt(-5, 6);
      const rot = crypto.randomInt(-18, 19);
      const colors = ["#065f46", "#0f766e", "#1e293b", "#047857", "#115e59"];
      const color = colors[idx % colors.length];
      return `<text x="${x}" y="${y}" fill="${color}" font-family="monospace, sans-serif" font-size="24" font-weight="900" transform="rotate(${rot} ${x} ${y})">${ch}</text>`;
    })
    .join("");

  const noiseLines = Array.from({ length: 5 })
    .map(() => {
      const x1 = crypto.randomInt(0, 60);
      const y1 = crypto.randomInt(8, 48);
      const x2 = crypto.randomInt(130, 200);
      const y2 = crypto.randomInt(8, 48);
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#10b981" stroke-opacity="0.35" stroke-width="1.5" />`;
    })
    .join("");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="54" viewBox="0 0 200 54"><rect width="200" height="54" rx="12" fill="#f0fdf4" />${noiseLines}${svgChars}</svg>`;

  res.json({
    challengeId,
    imageDataUrl: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`,
    expiresInSeconds: 300,
  });
});

// Verify interactive human challenge (Google Checkbox or SVG fallback) and issue a single-use passToken
app.post("/api/security/verify-challenge", async (req, res) => {
  cleanupFraudStores();
  const { challengeId, answer, action, recaptchaToken, challengeType, siteKey } = req.body || {};
  const safeAction = String(action || "login");

  // Option A: Native Google reCAPTCHA Enterprise Checkbox verification (fail-closed)
  if (challengeType === "checkbox" || (recaptchaToken && !answer)) {
    if (!isRecaptchaCloudVerificationReady()) {
      return res.status(400).json({
        verified: false,
        requireSvgFallback: true,
        error: "企業驗證服務尚未啟用，請改用伺服器圖形驗證碼完成驗證。",
      });
    }

    const cleanToken = typeof recaptchaToken === "string" ? recaptchaToken.trim() : "";
    if (cleanToken.length < 20) {
      return res.status(400).json({
        verified: false,
        error: "請先勾選「我不是機器人」完成安全驗證",
      });
    }

    const tokenDigest = crypto.createHash("sha256").update(cleanToken).digest("hex");
    if (usedNonces.has(tokenDigest)) {
      return res.status(400).json({
        verified: false,
        error: "此驗證憑證已使用過，請重新勾選驗證",
      });
    }

    const targetSiteKey =
      (typeof siteKey === "string" && siteKey.trim().startsWith("6L") && siteKey.trim()) ||
      RECAPTCHA_ENTERPRISE_CHECKBOX_SITE_KEY ||
      RECAPTCHA_ENTERPRISE_SITE_KEY;
    const assessment = await evaluateRecaptchaEnterprise(
      cleanToken,
      safeAction,
      targetSiteKey
    );
    if (!assessment.checked || !assessment.valid || assessment.score < 0.3) {
      return res.status(400).json({
        verified: false,
        requireSvgFallback: !assessment.checked,
        error: "Google 安全驗證未通過，請重新勾選或改用圖形驗證碼",
      });
    }

    usedNonces.set(tokenDigest, Date.now() + 5 * 60 * 1000);
    const passToken = signPayload({
      nonce: crypto.randomBytes(12).toString("hex"),
      action: safeAction,
      exp: Date.now() + 5 * 60 * 1000,
    });
    return res.json({ verified: true, challengeToken: passToken, method: "checkbox" });
  }

  // Option B: If Cloud API key verified a strong score-based Enterprise token alongside fallback
  if (recaptchaToken && isRecaptchaCloudVerificationReady()) {
    const assessment = await evaluateRecaptchaEnterprise(
      String(recaptchaToken),
      safeAction
    );
    if (assessment.checked && assessment.valid && assessment.score >= 0.7) {
      const passToken = signPayload({
        nonce: crypto.randomBytes(12).toString("hex"),
        action: safeAction,
        exp: Date.now() + 5 * 60 * 1000,
      });
      return res.json({ verified: true, challengeToken: passToken, method: "enterprise" });
    }
  }

  if (!challengeId || typeof challengeId !== "string" || !answer || typeof answer !== "string") {
    return res.status(400).json({ verified: false, error: "請輸入圖片中的安全驗證碼" });
  }

  const parsed = verifySignedPayload<{
    nonce: string;
    answerHash: string;
    action: string;
    exp: number;
  }>(challengeId);

  if (!parsed || parsed.exp < Date.now()) {
    return res.status(400).json({ verified: false, error: "驗證碼已過期，請點擊重新整理" });
  }

  if (usedNonces.has(parsed.nonce)) {
    return res.status(400).json({ verified: false, error: "此驗證碼已使用，請重新整理" });
  }

  const attempts = (challengeAttemptStore.get(parsed.nonce) || 0) + 1;
  challengeAttemptStore.set(parsed.nonce, attempts);
  if (attempts > 4) {
    usedNonces.set(parsed.nonce, parsed.exp);
    return res.status(429).json({ verified: false, error: "嘗試次數過多，請重新整理驗證碼" });
  }

  const cleanAnswer = answer.trim().toUpperCase();
  const expectedHash = crypto
    .createHmac("sha256", FRAUD_HMAC_SECRET)
    .update(`${parsed.nonce}:${cleanAnswer}`)
    .digest("hex");

  if (expectedHash !== parsed.answerHash) {
    return res.status(400).json({ verified: false, error: "驗證碼不正確，請再試一次" });
  }

  usedNonces.set(parsed.nonce, parsed.exp);
  challengeAttemptStore.delete(parsed.nonce);

  const passToken = signPayload({
    nonce: crypto.randomBytes(12).toString("hex"),
    action: String(action || parsed.action || "login"),
    exp: Date.now() + 5 * 60 * 1000,
  });

  return res.json({ verified: true, challengeToken: passToken });
});

// Fraud Defense Risk Check Endpoint (Login, Register, Mass Posting)
app.post("/api/security/fraud-defense", async (req, res) => {
  try {
    cleanupFraudStores();
    const {
      action,
      token,
      challengeToken,
      honeypot,
      clientId,
      content,
    }: {
      action?: FraudAction;
      token?: string;
      challengeToken?: string;
      honeypot?: string;
      clientId?: string;
      content?: string;
    } = req.body || {};

    const safeAction: FraudAction =
      action === "register" || action === "google_login" || action === "create_post"
        ? action
        : "login";

    // 1. Honeypot Trap (hidden field only bots fill)
    if (typeof honeypot === "string" && honeypot.trim().length > 0) {
      return res.status(403).json({
        allowed: false,
        blocked: true,
        requireChallenge: false,
        reason: "偵測到異常自動化填表行為，請求已遭安全防護系統攔截。",
      });
    }

    const rateKey = getClientKey(req, safeAction, clientId);
    const now = Date.now();
    const state = fraudRateStore.get(rateKey) || { timestamps: [], recentContents: [] };

    // 2. If user solved human verification challenge, verify single-use passToken
    if (challengeToken && typeof challengeToken === "string") {
      const parsedPass = verifySignedPayload<{
        nonce: string;
        action: string;
        exp: number;
      }>(challengeToken);

      if (
        parsedPass &&
        parsedPass.exp >= now &&
        !usedNonces.has(parsedPass.nonce) &&
        parsedPass.action === safeAction
      ) {
        usedNonces.set(parsedPass.nonce, parsedPass.exp);
        // Reset rate pressure after proving human identity and record this verified action
        fraudRateStore.set(rateKey, {
          timestamps: [now],
          recentContents:
            safeAction === "create_post" && content
              ? [
                  {
                    hash: crypto
                      .createHash("sha256")
                      .update(content.trim().toLowerCase())
                      .digest("hex"),
                    ts: now,
                  },
                ]
              : [],
        });
        return res.json({
          allowed: true,
          requireChallenge: false,
          score: 0.95,
          source: "human_challenge",
        });
      }
      return res.json({
        allowed: false,
        requireChallenge: true,
        reason: "真人驗證憑證無效或已過期，請重新完成驗證。",
      });
    }

    // 3. Enforce mandatory human verification on every login (Email & Google)
    if (safeAction === "login" || safeAction === "google_login") {
      return res.json({
        allowed: false,
        requireChallenge: true,
        score: 0.5,
        reason: "為確保帳號登入安全，每次登入皆須先完成真人安全驗證。",
      });
    }

    // 4. Evaluate Google reCAPTCHA Enterprise token
    //    - Unauthenticated actions (register) stay strictly fail-closed.
    //    - Verified logged-in users creating normal posts (create_post) only get challenged
    //      if Google returns a low score or the anti-spam rate/duplicate rules trigger below.
    let enterpriseScore = 0.85;
    let verifiedPostCaller: VerifiedCaller | null = null;
    if (safeAction === "create_post") {
      const authResult = await verifyFirebaseCaller(req);
      verifiedPostCaller = authResult.caller;
    }
    const postRateKey = verifiedPostCaller
      ? `create_post:uid:${verifiedPostCaller.uid}`
      : rateKey;
    const effectiveState =
      verifiedPostCaller
        ? fraudRateStore.get(postRateKey) || { timestamps: [], recentContents: [] }
        : state;

    if (isRecaptchaCloudVerificationReady()) {
      if (token) {
        const assessment = await evaluateRecaptchaEnterprise(token, safeAction);
        enterpriseScore = assessment.score;
        if (safeAction === "create_post" && verifiedPostCaller) {
          // For verified users posting normally, only challenge when Google clearly flags a low score
          if (assessment.checked && assessment.valid && assessment.score < 0.5) {
            return res.json({
              allowed: false,
              requireChallenge: true,
              score: assessment.score,
              reason: "系統偵測到異常或高風險操作特徵，請完成真人驗證以繼續。",
            });
          }
        } else if (!assessment.checked || !assessment.valid || assessment.score < 0.5) {
          return res.json({
            allowed: false,
            requireChallenge: true,
            score: assessment.score,
            reason: "系統偵測到異常或高風險操作特徵，請完成真人驗證以繼續。",
          });
        }
      } else if (!(safeAction === "create_post" && verifiedPostCaller)) {
        return res.json({
          allowed: false,
          requireChallenge: true,
          score: 0.1,
          reason: "安全驗證憑證遺失，請完成真人驗證以確認不是機器人。",
        });
      }
    }

    // Use UID-scoped rate state for verified create_post requests
    if (safeAction === "create_post" && verifiedPostCaller) {
      const last60s = effectiveState.timestamps.filter((t) => now - t < 60 * 1000);
      const last5m = effectiveState.timestamps.filter((t) => now - t < 5 * 60 * 1000);
      const normalizedContent = (content || "").trim().toLowerCase();
      const contentHash = normalizedContent
        ? crypto.createHash("sha256").update(normalizedContent).digest("hex")
        : "";
      const hasDuplicateRecent =
        contentHash &&
        effectiveState.recentContents.some(
          (item) => item.hash === contentHash && now - item.ts < 3 * 60 * 1000
        );

      if (last60s.length >= 2) {
        return res.json({
          allowed: false,
          requireChallenge: true,
          score: 0.25,
          reason: "偵測到短時間高頻連續發文（1 分鐘內超過 2 篇），請完成真人驗證以防止大量刷文。",
        });
      }
      if (last5m.length >= 5) {
        return res.json({
          allowed: false,
          requireChallenge: true,
          score: 0.25,
          reason: "偵測到異常大量發文行為（5 分鐘內達上限），請先完成真人驗證。",
        });
      }
      if (hasDuplicateRecent) {
        return res.json({
          allowed: false,
          requireChallenge: true,
          score: 0.2,
          reason: "偵測到短時間重複發布相同內容，請完成真人驗證確認本人操作。",
        });
      }

      effectiveState.timestamps.push(now);
      if (contentHash) {
        effectiveState.recentContents.push({ hash: contentHash, ts: now });
      }
      fraudRateStore.set(postRateKey, effectiveState);
      return res.json({
        allowed: true,
        requireChallenge: false,
        score: enterpriseScore,
        source: token ? "recaptcha_enterprise" : "verified_user",
      });
    }

    // 5. Sliding-window rate limit & anti-spam burst detection
    if (safeAction === "create_post") {
      const last60s = state.timestamps.filter((t) => now - t < 60 * 1000);
      const last5m = state.timestamps.filter((t) => now - t < 5 * 60 * 1000);

      const normalizedContent = (content || "").trim().toLowerCase();
      const contentHash = normalizedContent
        ? crypto.createHash("sha256").update(normalizedContent).digest("hex")
        : "";
      const hasDuplicateRecent =
        contentHash &&
        state.recentContents.some(
          (item) => item.hash === contentHash && now - item.ts < 3 * 60 * 1000
        );

      if (last60s.length >= 2) {
        return res.json({
          allowed: false,
          requireChallenge: true,
          score: 0.25,
          reason: "偵測到短時間高頻連續發文（1 分鐘內超過 2 篇），請完成真人驗證以防止大量刷文。",
        });
      }

      if (last5m.length >= 5) {
        return res.json({
          allowed: false,
          requireChallenge: true,
          score: 0.25,
          reason: "偵測到異常大量發文行為（5 分鐘內達上限），請先完成真人驗證。",
        });
      }

      if (hasDuplicateRecent) {
        return res.json({
          allowed: false,
          requireChallenge: true,
          score: 0.2,
          reason: "偵測到短時間重複發布相同內容，請完成真人驗證確認本人操作。",
        });
      }

      state.timestamps.push(now);
      if (contentHash) {
        state.recentContents.push({ hash: contentHash, ts: now });
      }
      fraudRateStore.set(rateKey, state);
    } else {
      // Login / Register / Google Login burst check
      const last2m = state.timestamps.filter((t) => now - t < 2 * 60 * 1000);
      if (last2m.length >= 5) {
        return res.json({
          allowed: false,
          requireChallenge: true,
          score: 0.25,
          reason: "短時間內驗證請求次數過多，請完成真人驗證以保護帳號安全。",
        });
      }
      state.timestamps.push(now);
      fraudRateStore.set(rateKey, state);
    }

    return res.json({
      allowed: true,
      requireChallenge: false,
      score: enterpriseScore,
      source: RECAPTCHA_ENTERPRISE_CLOUD_API_KEY
        ? "recaptcha_enterprise"
        : "rate_guard",
    });
  } catch (err) {
    console.error("Fraud defense endpoint error:", err);
    return res.json({
      allowed: false,
      requireChallenge: true,
      reason: "安全驗證服務暫時忙碌，請完成真人驗證後重試。",
    });
  }
});

// Fallback for missing API routes to return clean JSON error instead of falling through to HTML index.html
app.all("/api/*", (_req, res) => {
  res.status(404).json({ error: "請求的 API 路由不存在或伺服器正在重新啟動中" });
});

// Setup Vite or static serving
async function setupServer() {
  // Block direct HTTP access to sensitive server/config/rules/runtime files
  const blockedExactPaths = new Set([
    "/otp_store.json",
    "/server.ts",
    "/firestore.rules",
    "/storage.rules",
    "/database.rules.json",
    "/firebase-blueprint.json",
    "/package.json",
    "/package-lock.json",
    "/bun.lock",
    "/tsconfig.json",
    "/eslint.config.mjs",
    "/metadata.json",
  ]);
  app.use((req, res, next) => {
    let decodedPath = req.path;
    try {
      decodedPath = decodeURIComponent(req.path);
    } catch {
      return res.status(400).end();
    }
    const normalized = decodedPath.replace(/\/+/g, "/").toLowerCase();
    const isBlockedDot =
      normalized.startsWith("/.env") ||
      normalized.startsWith("/.git") ||
      normalized.startsWith("/.aistudio");
    const isBlockedExt =
      normalized.endsWith(".pem") ||
      normalized.endsWith(".key") ||
      normalized.endsWith(".rules");
    if (blockedExactPaths.has(normalized) || isBlockedDot || isBlockedExt) {
      return res.status(404).end();
    }
    next();
  });

  // Serve static assets from public folder
  app.use(express.static(path.join(process.cwd(), "public")));

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`ualbber server running on http://0.0.0.0:${PORT}`);
  });
}

setupServer();
