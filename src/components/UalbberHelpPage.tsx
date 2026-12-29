import React, { useEffect, useMemo, useState } from "react";
import {
  HelpCircle,
  Search,
  Sparkles,
  ShieldCheck,
  MessageSquarePlus,
  ChevronDown,
  ArrowLeft,
  ArrowRight,
  Check,
  Lock,
  Smartphone,
  BellRing,
  UserX,
  KeyRound,
  Clock,
  CheckCircle2,
  Tag,
  X,
  FileText,
  Users,
  Info,
  Image as ImageIcon,
  MessageCircle,
} from "lucide-react";
import { FeedbackItem, User } from "../types";
import { TermTab } from "./TermsModal";
import { FeedbackChatModal } from "./FeedbackChatModal";
import { getFeedbackTicketNumber } from "../utils";

export type HelpSection = "faq" | "membership" | "security" | "feedback";

interface UalbberHelpPageProps {
  user: User;
  membershipEnabled: boolean;
  userFeedbacks: FeedbackItem[];
  initialSection?: HelpSection;
  onOpenPlan: () => void;
  onOpenSecuritySettings: () => void;
  onOpenFeedbackModal: () => void;
  onOpenTerms: (tab: TermTab) => void;
  onBack: () => void;
}

interface FaqItem {
  id: string;
  category: "一般與發文" | "粉專與社群" | "ualbber.ai 助手" | "隱私與通知";
  question: string;
  answer: string;
  keywords: string[];
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: "faq-post-limit",
    category: "一般與發文",
    question: "發布貼文或私訊可以上傳多大的檔案？",
    answer:
      "免費版會員在貼文中單次可上傳最高 25MB 的檔案，私訊聊天室上限為 1MB。升級 ualbber plus 後，貼文與私訊分別額外增加 25MB（貼文最高 50MB、私訊最高 26MB），並透過雲端儲存空間安全傳送。",
    keywords: ["上傳", "檔案", "大小", "MB", "附件", "限制", "plus"],
  },
  {
    id: "faq-edit-delete",
    category: "一般與發文",
    question: "貼文發布後可以編輯、刪除或收藏嗎？",
    answer:
      "可以！在自己的貼文右上角選單即可編輯內容或刪除貼文；瀏覽其他人的貼文時，也可以點擊「儲存」將內容加入「儲存紀錄」方便日後回顧。",
    keywords: ["編輯", "刪除", "收藏", "儲存", "貼文"],
  },
  {
    id: "faq-moderation",
    category: "一般與發文",
    question: "如果貼文被系統標記分級或限制，該怎麼申訴？",
    answer:
      "貼文發布後會自動進行內容與年齡分級檢查。若您認為判定有誤，可在貼文卡片或通知中心點擊「提出申訴」，系統會進行二次審查；仍有異議時也可申請人工複審。",
    keywords: ["申訴", "審核", "分級", "限制", "停權", "禁言"],
  },
  {
    id: "faq-pages",
    category: "粉專與社群",
    question: "如何申請建立自己的粉絲專頁（粉專）？",
    answer:
      "前往「粉絲專頁」頁面並點擊申請按鈕，填寫粉專名稱、Handle 帳號、簡介與分類標籤後送出，等待管理員審核通過即可開始經營粉專、發文與開啟粉絲俱樂部功能。",
    keywords: ["粉專", "粉絲專頁", "申請", "建立", "俱樂部"],
  },
  {
    id: "faq-friends-block",
    category: "粉專與社群",
    question: "怎麼管理好友邀請與封鎖名單？",
    answer:
      "好友邀請會出現在通知中心，接受後即可使用私訊聊天室互動。若不想看到特定使用者的內容，可在對方頭像選單或「個人主頁 → 帳號設定與安全」中管理封鎖名單。",
    keywords: ["好友", "封鎖", "名單", "私訊", "聊天"],
  },
  {
    id: "faq-ai-how",
    category: "ualbber.ai 助手",
    question: "要怎麼在貼文或留言中呼叫 ualbber.ai？",
    answer:
      "在發布貼文或留言內容中輸入 @ualbber.ai 並加上你的問題，送出後 AI 助手就會自動回覆你。免費版每日可使用 15 次，ualbber plus 會員每日可使用 30 次。",
    keywords: ["ai", "ualbber.ai", "標記", "次數", "額度", "上限"],
  },
  {
    id: "faq-notifications",
    category: "隱私與通知",
    question: "找不到好友邀請、回覆或處分通知怎麼辦？",
    answer:
      "所有互動、粉專審核結果、AI 分級與申訴進度都會即時彙整在「通知中心」。未讀通知會在鈴鐺與選單圖示上顯示提醒圓點。",
    keywords: ["通知", "鈴鐺", "提醒", "未讀", "找不到"],
  },
  {
    id: "faq-timelimit",
    category: "隱私與通知",
    question: "健康使用時間限制功能是什麼？",
    answer:
      "您可以在帳號設定中開啟使用時間管理，設定 1 小時、3 小時或 1 天週期的使用上限。距離額度不足 10 分鐘時會進入保護鎖定，時間歸零後會提醒您先休息一下。",
    keywords: ["時間", "限制", "健康", "鎖定", "休息"],
  },
];

const MEMBERSHIP_PERKS = [
  {
    feature: "ualbber.AI 每日使用額度",
    free: "15 次 / 天",
    plus: "30 次 / 天",
  },
  {
    feature: "貼文檔案上傳上限",
    free: "25 MB",
    plus: "50 MB（+25 MB）",
  },
  {
    feature: "私訊聊天檔案上傳上限",
    free: "1 MB",
    plus: "26 MB（+25 MB）",
  },
  {
    feature: "動態牆廣告體驗",
    free: "每 7 則貼文出現廣告",
    plus: "完全免廣告，專注當下",
  },
  {
    feature: "個人頭像專屬造型",
    free: "標準外框",
    plus: "薄荷綠漸層專屬外框",
  },
];

export const UalbberHelpPage: React.FC<UalbberHelpPageProps> = ({
  user,
  membershipEnabled,
  userFeedbacks,
  initialSection = "faq",
  onOpenPlan,
  onOpenSecuritySettings,
  onOpenFeedbackModal,
  onOpenTerms,
  onBack,
}) => {
  const [activeSection, setActiveSection] = useState<HelpSection>(initialSection);
  const [searchQuery, setSearchQuery] = useState("");
  const [openFaqId, setOpenFaqId] = useState<string | null>(FAQ_ITEMS[0].id);
  const [selectedFaqCategory, setSelectedFaqCategory] = useState<string>("全部");
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [activeChatFeedback, setActiveChatFeedback] = useState<FeedbackItem | null>(null);

  useEffect(() => {
    setActiveSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    const rafId = window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const faqCategories = ["全部", "一般與發文", "粉專與社群", "ualbber.ai 助手", "隱私與通知"];

  const filteredFaqs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return FAQ_ITEMS.filter((item) => {
      const matchCategory = selectedFaqCategory === "全部" || item.category === selectedFaqCategory;
      if (!matchCategory) return false;
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.keywords.some((kw) => kw.toLowerCase().includes(q))
      );
    });
  }, [searchQuery, selectedFaqCategory]);

  const activeSessionCount = Array.isArray(user?.securitySessions)
    ? user.securitySessions.length
    : 0;
  const blockedCount = Array.isArray(user?.blockedUserIds)
    ? user.blockedUserIds.length
    : 0;

  const statusBadge = (status: string) => {
    switch (status) {
      case "completed":
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200 shrink-0">
            <CheckCircle2 className="w-3 h-3" /> 已完成
          </span>
        );
      case "in_progress":
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200 shrink-0">
            <Clock className="w-3 h-3" /> 處理中
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200 shrink-0">
            <Clock className="w-3 h-3" /> 待處理
          </span>
        );
    }
  };

  const navTabs: {
    id: HelpSection;
    label: string;
    desc: string;
    icon: React.FC<{ className?: string }>;
  }[] = [
    { id: "faq", label: "常見問題", desc: "功能教學與疑難排解", icon: HelpCircle },
    { id: "membership", label: "會員說明", desc: "ualbber plus 權益", icon: Sparkles },
    { id: "security", label: "帳號安全", desc: "兩步驟驗證、裝置與封鎖", icon: ShieldCheck },
    { id: "feedback", label: "意見回報", desc: "問題追蹤與建議", icon: MessageSquarePlus },
  ];

  return (
    <div className="w-full max-w-3xl mx-auto pt-2 pb-12 px-1 sm:px-0 space-y-5 animate-fadeIn">
      {/* Top Hero Header */}
      <div className="bg-white rounded-3xl border border-emerald-100 shadow-xs p-5 sm:p-7 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-emerald-600 transition-colors cursor-pointer mb-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>返回動態牆</span>
            </button>
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200/80 text-emerald-600 flex items-center justify-center shrink-0">
                <HelpCircle className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">
                  ualbber help
                </h1>
                <p className="text-xs sm:text-sm text-slate-500">
                  常見問題、會員權益、帳號安全指南與意見回報一次看懂
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Instant FAQ Search Bar */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              if (e.target.value.trim() && activeSection !== "faq") {
                setActiveSection("faq");
              }
            }}
            placeholder="搜尋關鍵字，例如：上傳、兩步驟驗證、AI、粉專、申訴..."
            className="w-full pl-10 pr-9 py-3 rounded-2xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/15 text-xs sm:text-sm text-slate-800 placeholder-slate-400 transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 rounded-full cursor-pointer"
              aria-label="清除搜尋"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* 4 Category Navigation Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSection(tab.id)}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex flex-col gap-1 ${
                  isActive
                    ? "bg-emerald-50 border-emerald-300 text-emerald-900 shadow-2xs"
                    : "bg-slate-50/70 border-slate-200/70 text-slate-700 hover:bg-white hover:border-emerald-200"
                }`}
              >
                <div className="flex items-center justify-between">
                  <Icon
                    className={`w-4 h-4 ${
                      isActive ? "text-emerald-600" : "text-slate-400"
                    }`}
                  />
                  {tab.id === "feedback" && userFeedbacks.length > 0 && (
                    <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full bg-white text-emerald-700 border border-emerald-200">
                      {userFeedbacks.length}
                    </span>
                  )}
                </div>
                <span className="text-xs sm:text-sm font-black">{tab.label}</span>
                <span className="text-[10px] text-slate-500 leading-tight">{tab.desc}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* SECTION 1: FAQ */}
      {activeSection === "faq" && (
        <div className="bg-white rounded-3xl border border-slate-100 shadow-xs p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-emerald-600" />
              <span>常見問題</span>
            </h2>
            <span className="text-[11px] font-semibold text-slate-400">
              共 {filteredFaqs.length} 則說明
            </span>
          </div>

          {/* Topic Filter Strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {faqCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedFaqCategory(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                  selectedFaqCategory === cat
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* FAQ Two-Column Grid Cards */}
          {filteredFaqs.length === 0 ? (
            <div className="py-10 text-center space-y-3 border border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
              <p className="text-xs sm:text-sm font-bold text-slate-600">
                找不到與「{searchQuery}」相符的常見問題
              </p>
              <button
                type="button"
                onClick={() => setActiveSection("feedback")}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer transition-colors"
              >
                直接向我們提問或回報
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 items-start">
              {filteredFaqs.map((item) => {
                const isOpen = openFaqId === item.id;
                const categoryTone =
                  item.category === "ualbber.ai 助手"
                    ? "bg-teal-50 text-teal-700 border-teal-200/80"
                    : item.category === "粉專與社群"
                    ? "bg-sky-50 text-sky-700 border-sky-200/80"
                    : item.category === "隱私與通知"
                    ? "bg-indigo-50 text-indigo-700 border-indigo-200/80"
                    : "bg-emerald-50 text-emerald-700 border-emerald-200/80";

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                    aria-expanded={isOpen}
                    className={`group w-full text-left rounded-2xl border p-4 sm:p-5 transition-all cursor-pointer flex flex-col gap-3 ${
                      isOpen
                        ? "border-emerald-300 bg-gradient-to-br from-emerald-50/60 via-white to-teal-50/30 shadow-sm shadow-emerald-100/80"
                        : "border-slate-200/80 bg-white hover:border-emerald-200 hover:shadow-xs"
                    }`}
                  >
                    {/* Card Header: Category badge + Toggle icon */}
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-bold border ${categoryTone}`}
                      >
                        {item.category}
                      </span>
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                          isOpen
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-slate-100 text-slate-400 group-hover:bg-emerald-50 group-hover:text-emerald-600"
                        }`}
                      >
                        <ChevronDown
                          className={`w-4 h-4 transition-transform duration-200 ${
                            isOpen ? "rotate-180" : ""
                          }`}
                        />
                      </span>
                    </div>

                    {/* Question */}
                    <h3 className="text-sm font-black text-slate-900 leading-snug group-hover:text-emerald-900 transition-colors">
                      {item.question}
                    </h3>

                    {/* Answer preview or full expanded text */}
                    <p
                      className={`text-xs leading-relaxed transition-colors ${
                        isOpen
                          ? "text-slate-700 pt-2.5 border-t border-emerald-100/90"
                          : "text-slate-500 line-clamp-2"
                      }`}
                    >
                      {item.answer}
                    </p>

                    {/* Subtle action hint */}
                    <div className="flex items-center justify-between pt-0.5 text-[10px] font-bold">
                      <span className={isOpen ? "text-emerald-600" : "text-slate-400 group-hover:text-emerald-600"}>
                        {isOpen ? "點擊收合" : "閱讀完整說明"}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION 2: MEMBERSHIP GUIDE */}
      {activeSection === "membership" && (
        <div className="bg-white rounded-3xl border border-emerald-100 shadow-xs p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-slate-900">
                  ualbber plus 會員說明
                </h2>
                {user?.isPlus ? (
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-gradient-to-r from-emerald-400 to-teal-400 text-white">
                    目前方案：PLUS
                  </span>
                ) : (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                    目前方案：免費版
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                定價為 NT$30 / 月 或 NT$300 / 年（年制省 2 個月），隨時可升級體驗完整福利。
              </p>
            </div>

            {membershipEnabled && !user?.isGuest && (
              <button
                type="button"
                onClick={onOpenPlan}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-500 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-black shadow-xs transition-all cursor-pointer inline-flex items-center gap-1.5"
              >
                <span>前往 ualbber plan</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Comparison Table */}
          <div className="rounded-2xl border border-slate-200/80 overflow-hidden">
            <div className="grid grid-cols-3 bg-slate-50 px-4 py-2.5 text-[11px] font-black text-slate-600 border-b border-slate-200/80">
              <span>項目</span>
              <span>免費版</span>
              <span className="text-emerald-700">ualbber plus</span>
            </div>
            <div className="divide-y divide-slate-100">
              {MEMBERSHIP_PERKS.map((row) => (
                <div
                  key={row.feature}
                  className="grid grid-cols-3 px-4 py-3 text-xs items-center gap-2"
                >
                  <span className="font-bold text-slate-800">{row.feature}</span>
                  <span className="text-slate-500">{row.free}</span>
                  <span className="font-bold text-emerald-700 flex items-center gap-1">
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span>{row.plus}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Important Billing Note */}
          <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200/70 space-y-1.5 text-xs text-emerald-900">
            <p className="font-black">目前訂閱與開通說明</p>
            <p className="text-emerald-800/90 leading-relaxed">
              現階段 ualbber plus 採用先行體驗開通機制，點擊「立即訂閱」後系統會直接給予 Plus 權限，尚未串接實際信用卡扣款。未來正式串接金流與訂閱到期管理後，我們會於此頁面同步公告。
            </p>
          </div>
        </div>
      )}

      {/* SECTION 3: ACCOUNT SECURITY */}
      {activeSection === "security" && (
        <div className="bg-white rounded-3xl border border-slate-100 shadow-xs p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="space-y-1">
              <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                <span>帳號安全與保護指南</span>
              </h2>
              <p className="text-xs text-slate-500">
                了解 ualbber 提供的帳號防護工具，確保您的登入與社群資料安全無虞。
              </p>
            </div>
            {!user?.isGuest && (
              <button
                type="button"
                onClick={onOpenSecuritySettings}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-emerald-600 text-white text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5"
              >
                <span>前往個人主頁設定</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/50 space-y-1.5">
              <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                <KeyRound className="w-4 h-4 text-emerald-600" />
                <span>兩步驟驗證</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                綁定驗證器 App 後，每次登入都需輸入 6 位數動態驗證碼，大幅降低帳號被盜風險。
              </p>
            </div>

            <div className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/50 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                  <Smartphone className="w-4 h-4 text-emerald-600" />
                  <span>登入紀錄與遠端登出</span>
                </div>
                {!user?.isGuest && activeSessionCount > 0 && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                    {activeSessionCount} 台裝置
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                隨時檢視目前登入中的裝置與瀏覽器環境，發現可疑登入可立即遠端踢除該裝置。
              </p>
            </div>

            <div className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/50 space-y-1.5">
              <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                <Lock className="w-4 h-4 text-emerald-600" />
                <span>敏感操作二次確認</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                刪除帳號、變更安全性設定或遠端登出等重要操作，系統都會要求重新驗證身分。
              </p>
            </div>

            <div className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/50 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                  <BellRing className="w-4 h-4 text-emerald-600" />
                  <span>新裝置登入警示</span>
                </div>
                {!user?.isGuest && (
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      user?.loginAlertEnabled !== false
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {user?.loginAlertEnabled !== false ? "已開啟" : "已關閉"}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                偵測到新裝置登入時，會自動寄送安全提醒通知到您的註冊信箱。
              </p>
            </div>

            <div className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/50 space-y-1.5 sm:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                  <UserX className="w-4 h-4 text-emerald-600" />
                  <span>已封鎖名單管理</span>
                </div>
                {!user?.isGuest && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-700">
                    已封鎖 {blockedCount} 人
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                被封鎖的帳號無法干擾您的動態牆與互動，您可隨時在「個人主頁 → 帳號設定與安全」中解除封鎖。
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4: FEEDBACK & TICKETS */}
      {activeSection === "feedback" && (
        <div className="bg-white rounded-3xl border border-slate-100 shadow-xs p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="space-y-1">
              <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                <MessageSquarePlus className="w-5 h-5 text-emerald-600" />
                <span>意見回報與處理進度</span>
              </h2>
              <p className="text-xs text-slate-500">
                遇到 Bug、想建議新功能，或有任何使用問題？直接送出回報即可在這裡追蹤管理員回覆。
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenFeedbackModal}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer inline-flex items-center gap-1.5"
            >
              <MessageSquarePlus className="w-4 h-4" />
              <span>提交新回報</span>
            </button>
          </div>

          {userFeedbacks.length === 0 ? (
            <div className="py-10 text-center space-y-2 border border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
              <MessageSquarePlus className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-xs font-bold text-slate-600">目前還沒有您的回報紀錄</p>
              <p className="text-[11px] text-slate-400">
                點擊右上角「提交新回報」，附上截圖能讓我們更快協助您！
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {userFeedbacks.map((fb) => {
                const ticketNum = getFeedbackTicketNumber(fb, userFeedbacks);
                return (
                  <div
                    key={fb.id}
                    className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/60 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap min-w-0 flex-1">
                        {ticketNum && (
                          <span className="font-mono text-[10px] font-black px-2 py-0.5 rounded bg-rose-600 text-white inline-flex items-center gap-1 shrink-0">
                            <Tag className="w-2.5 h-2.5" />
                            {ticketNum}
                          </span>
                        )}
                        <span className="text-xs font-bold text-slate-900 truncate">{fb.title}</span>
                      </div>
                      {statusBadge(fb.status)}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">
                      {fb.content}
                    </p>
                    {fb.images && fb.images.length > 0 && (
                      <div className="flex items-center gap-2 pt-1 overflow-x-auto">
                        {fb.images.map((img, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setPreviewImage(img)}
                            className="relative w-12 h-12 rounded-lg overflow-hidden border border-slate-200 shrink-0 cursor-pointer hover:opacity-90"
                            title="查看附圖"
                          >
                            <img src={img} alt="回報附圖" className="w-full h-full object-cover" />
                          </button>
                        ))}
                        <span className="text-[10px] text-slate-400 inline-flex items-center gap-1">
                          <ImageIcon className="w-3 h-3" />
                          點擊放大
                        </span>
                      </div>
                    )}
                    {fb.adminReply && (
                      <div className="p-3 rounded-xl bg-white border border-emerald-200 space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-bold text-emerald-700">
                          <span>官方管理員回覆</span>
                          {fb.repliedAt && (
                            <span className="text-slate-400 font-normal">
                              {new Date(fb.repliedAt).toLocaleString()}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-700 whitespace-pre-wrap">
                          {fb.adminReply}
                        </p>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/60">
                      <button
                        type="button"
                        onClick={() => setActiveChatFeedback(fb)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>開啟聊天頻道</span>
                      </button>
                      <div className="text-[10px] text-slate-400 text-right">
                        提交時間：{new Date(fb.createdAt).toLocaleString()}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Quick Platform Policy Links */}
      <div className="bg-white rounded-3xl border border-slate-100 shadow-xs p-4 sm:p-5 flex items-center justify-between flex-wrap gap-3">
        <span className="text-xs font-bold text-slate-500">想查看平台規範與條款？</span>
        <div className="flex items-center flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onOpenTerms("about")}
            className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200/80 text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            <Info className="w-3.5 h-3.5" />
            關於我們
          </button>
          <button
            type="button"
            onClick={() => onOpenTerms("guidelines")}
            className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200/80 text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            <Users className="w-3.5 h-3.5" />
            社群守則
          </button>
          <button
            type="button"
            onClick={() => onOpenTerms("privacy")}
            className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200/80 text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            <Lock className="w-3.5 h-3.5" />
            隱私權條款
          </button>
          <button
            type="button"
            onClick={() => onOpenTerms("disclaimer")}
            className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200/80 text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            <FileText className="w-3.5 h-3.5" />
            免責條款
          </button>
        </div>
      </div>

      {/* In-app image preview overlay */}
      {previewImage && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="relative max-w-2xl w-full flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewImage(null)}
              className="self-end mb-2 p-2 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer"
              aria-label="關閉預覽"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={previewImage}
              alt="附圖預覽"
              className="max-h-[80vh] w-auto rounded-2xl shadow-2xl border border-white/15"
            />
          </div>
        </div>
      )}

      <FeedbackChatModal
        isOpen={Boolean(activeChatFeedback)}
        onClose={() => setActiveChatFeedback(null)}
        feedback={activeChatFeedback}
        currentUser={user}
        ticketNumber={
          activeChatFeedback
            ? getFeedbackTicketNumber(activeChatFeedback, userFeedbacks)
            : null
        }
      />
    </div>
  );
};
