import { TermDocumentConfig, TermKey, TermsConfig } from "../types";

export const TERMS_CONFIG_STORAGE_KEY = "ualbber_terms_config";

export const TERM_KEYS: TermKey[] = ["about", "privacy", "disclaimer", "guidelines"];

export const TERM_LABELS: Record<TermKey, string> = {
  about: "關於我們",
  privacy: "隱私權政策",
  disclaimer: "服務條款暨免責聲明",
  guidelines: "社群守則",
};

export const DEFAULT_TERM_DOCUMENTS: Record<TermKey, TermDocumentConfig> = {
  about: {
    title: "關於我們｜About ualbber",
    subtitle: "平台理念、核心特色與經營團隊",
    intro:
      "ualbber 成立於 2026 年，是一個專注於人群互動與創新體驗的多人社交平台。我們致力於結合先進的 AI 技術與直覺的社群機制，打造一個更健康、安全且富有互動樂趣的數位空間。\n在 ualbber，我們相信每一次的連結與紀錄，都能為社群帶來獨特的價值。",
    sections: [
      {
        title: "【核心特色與服務】",
        body: "• 智能社群互動：導入 AI 審查機制與智慧輔助，確保優質、友善的社群交流環境。\n• 技術開發與實驗：持續探索前後端與 AI 應用的極限，將最新技術轉化為流暢的用戶體驗。\n• 平台動態與紀錄：透明的更新日誌與社群觀點，讓使用者與平台一同成長。",
      },
      {
        title: "【經營團隊】",
        body: "• 檸檬（Lemon）｜創辦人 / 技術總監：負責 ualbber 的整體架構設計、系統開發與 AI 應用導入。熱衷於將複雜技術轉化為好用的工具。\n• 凡哥｜核心開發者 / 營運維護：專注於前端用戶體驗優化與社群內容維護，確保平台穩定運行與使用者滿意度。",
      },
      {
        title: "【聯絡與社群條款】",
        body: "我們非常重視社群成員的意見與隱私安全。若您有任何合作建議、技術問題或平台回饋，歡迎隨時透過系統客服與我們聯繫。\n官方客服信箱：help.ualbber@nwn.tw",
      },
    ],
    footerNote: "ualbber 營運團隊敬上",
    updatedAt: "2026-08-12T00:00:00.000Z",
    version: 1,
  },
  privacy: {
    title: "ualbber 隱私權政策（Privacy Policy）",
    subtitle: "個人資料收集、使用方式與隱私保護原則",
    intro:
      "歡迎使用 ualbber（以下簡稱「本網站」或「我們」）。我們非常重視您的個人隱私與資料安全。本《隱私權政策》旨在說明我們如何收集、使用、儲存及保護您的個人資料，以及我們在提供社群服務、私人訊息與年齡適齡分級時的資料處理原則。",
    sections: [
      {
        title: "1. 我們收集的資料",
        body: "為了提供安全、個人化且順暢的社群與通訊體驗，我們可能會收集以下資訊：\n• 帳戶與身分驗證資訊：註冊時提供的電子郵件地址、使用者名稱，以及出生年月日（生日）。\n• 個人檔案資料：您主動填寫或上傳的大頭照、自我介紹或其他個人偏好設定。\n• 公開社群內容：您在本網站公開發佈的文章、動態、留言、照片、影片或公開互動紀錄。\n• 私人訊息（私訊功能）：您與其他使用者之間傳遞的私人文字訊息、圖片或通訊紀錄。我們重視您的通訊隱私，相關內容僅用於訊息發送與維護通訊安全。\n• 技術與使用數據：包括您的 IP 地址、裝置資訊、瀏覽器類型、登入時間以及您在網站上的互動紀錄（如按讚、分享、瀏覽紀錄）。\n• Cookie 與追蹤技術：我們使用 Cookie 與本機儲存維持您的登入狀態、記住偏好設定並優化整體服務體驗。",
      },
      {
        title: "2. 資料的使用方式（含年齡驗證與私訊服務）",
        body: "• 年齡審核與貼文分級投放：我們會根據您提供的出生年月日判斷您的年齡層，並透過內部審核機制為您投放符合您年齡區間的貼文與動態，以確保社群內容符合適齡保護標準。\n• 私人通訊服務：提供並維護使用者之間的私訊聊天功能，確保訊息能精準、即時傳遞。\n• 維護社群與通訊安全：確認用戶身分、防範詐欺、打擊騷擾或濫用行為、防止未成年人接觸不適當內容，並確保符合社群守則。\n• 營運與系統優化：維持社群與通訊功能運作、發送系統通知、安全警示與客服支援，並進行去識別化的數據分析以改進產品。\n\n【私訊隱私與安全聲明】我們承諾不會主動查閱使用者的私人通訊內容。僅在收到使用者舉報、涉及嚴重違反社群守則或法律法規強制要求時，為維護平台安全才會進行必要審核。",
      },
      {
        title: "3. 資料共享與揭露",
        body: "我們承諾絕不將您的個人資料或私人訊息出售給第三方。僅在以下情況下，我們可能會分享您的資訊：\n• 獲得您的明確同意。\n• 配合法院命令、司法機關或政府主管機關之合法程序要求。\n• 為保護本網站、其他使用者或公眾的安全、財產或合法權益。\n• 與協助我們營運網站的第三方服務商（如伺服器託管、訊息傳輸、資安防護）分享必要數據，該類第三方均受嚴格保密協議約束。",
      },
      {
        title: "4. 未成年人隱私與適齡保護",
        body: "• 我們透過生日審核機制識別用戶年齡。\n• 若您未達法定成年年齡，您所看到的貼文、互動內容與相關功能將受到適齡限制。我們鼓勵父母或法定監護人參與並指導未成年人的網路社群與通訊使用。",
      },
      {
        title: "5. 資料安全與儲存",
        body: "我們採用業界標準的技術與管理措施（如加密傳輸、嚴格存取控制）來保護您的個人資料、生日資訊及私訊對話紀錄，防止未授權的存取、洩漏或竄改。然而，網際網路傳輸無法保證 100% 安全，請您妥善保管自己的帳號與裝置。",
      },
      {
        title: "6. 您的權利",
        body: "• 您可以隨時檢視與更新您的個人檔案資訊。\n• 您可以隨時在帳戶設定中刪除您的帳戶及相關個人資料（含貼文、留言、粉專與通知）。\n• 您可以透過瀏覽器設定管理或拒絕 Cookie（但可能影響部分網站功能之使用）。",
      },
      {
        title: "7. 政策變更",
        body: "我們可能會不定期更新本《隱私權政策》。任何重大變更將透過網站公告彈窗及電子郵件通知您，您可以自由選擇接受並繼續使用，或不接受並刪除您的帳戶。",
      },
      {
        title: "8. 聯絡我們",
        body: "若您對本隱私權政策、年齡審核機制、私訊功能或個人資料保護有任何疑問，請聯繫：\n官方客服信箱：help.ualbber@nwn.tw",
      },
    ],
    footerNote: "官方客服信箱：help.ualbber@nwn.tw",
    updatedAt: "2026-08-12T00:00:00.000Z",
    version: 1,
  },
  disclaimer: {
    title: "ualbber 免責聲明（Disclaimer）",
    subtitle: "服務條款暨責任範圍說明",
    intro:
      "歡迎使用 ualbber（以下簡稱「本網站」或「我們」）。當您使用本網站的任何服務（包含發布貼文、瀏覽動態及私人訊息互動）時，即表示您已閱讀、理解並同意接受本《免責聲明》之所有條款。",
    sections: [
      {
        title: "1. 使用者發表內容（UGC）免責",
        body: "本網站為公開之社群互動平台，所有由使用者發布、上傳或傳輸之文字、圖片、影音及連結等內容，均代表該使用者個人之立場與觀點，不代表本網站之立場、意見或承諾。\n我們對使用者發表內容之真實性、正確性、完整性或合法性不負任何明示或暗示之擔保責任。使用者需對其發表之內容自負全責。",
      },
      {
        title: "2. 年齡審核與內容分級說明",
        body: "本網站會根據使用者提供的出生年月日進行適齡內容分級與貼文投放。然而，年齡驗證機制係依據使用者主動提供之資訊進行判斷。\n若使用者提供不實之生日資訊導致閱讀非預期年齡層之內容，本網站不承擔相關責任。如發現有帳號提供虛假年齡，本網站有權更正或停用該帳號。",
      },
      {
        title: "3. 私人訊息與使用者互動免責",
        body: "本網站提供之私人訊息（私訊）聊天功能僅作為使用者間之通訊管道。使用者於私訊中所進行之對話、資訊分享、交易或交友行為，均屬使用者個人行為。\n本網站對私人訊息中之任何互動結果、人身傷害、財產損失或詐欺事件不承擔任何法律與賠償責任。請使用者保持警覺，切勿輕易透露個人敏感資訊或進行不明財務轉帳。",
      },
      {
        title: "4. 服務中斷與系統風險",
        body: "我們致力於維護服務之穩定與安全，但對於下列情況導致之服務暫停、中斷、資料遺失或損害，本網站不負任何賠償責任：\n• 定期或緊急系統維護、升級與硬體設備故障。\n• 天災、事變、電信業者線路中斷或不可抗力之因素。\n• 遭第三方惡意攻擊（如駭客攻擊、電腦病毒注入）。\n• 使用者操作不當或帳號遭他人盜用。",
      },
      {
        title: "5. 第三方連結說明",
        body: "本網站貼文或訊息中可能包含連至第三方網站或服務之超連結。該等外部網站非由本網站營運或控制，我們對其內容、隱私權政策或安全性不負任何責任。\n\n【智慧財產權與違規處理】若您發現本網站上有任何內容侵犯了您的智慧財產權，或嚴重違反法律法規與社群守則，請立即透過客服信箱通知我們。",
      },
      {
        title: "6. 條款修改權",
        body: "本網站保留隨時修訂或變更本《免責聲明》內容之權利。重大修改將透過電子郵件與網站通知提醒您重新確認；若您不同意更新內容，可選擇刪除帳戶並停止使用本服務。",
      },
      {
        title: "7. 聯絡我們",
        body: "若您對本免責聲明有任何疑慮或法律事宜諮詢，請透過以下信箱與我們聯繫：\n官方客服信箱：help.ualbber@nwn.tw",
      },
    ],
    footerNote: "官方客服信箱：help.ualbber@nwn.tw",
    updatedAt: "2026-08-12T00:00:00.000Z",
    version: 1,
  },
  guidelines: {
    title: "ualbber 社群守則（Community Guidelines）",
    subtitle: "共同維護友善、安全與包容的交流空間",
    intro:
      "歡迎來到 ualbber！我們致力於打造一個安全、尊重且包容的社群環境。為了讓每位使用者都能享受良好的交流體驗，請在發表貼文、互動或使用私訊聊天功能時，遵守以下社群守則：",
    sections: [
      {
        title: "1. 尊重與包容",
        body: "• 禁止霸凌與騷擾：請勿對他人進行任何形式的言語攻擊、威脅、霸凌、惡意肉搜（Doxxing）或持續騷擾。\n• 禁止仇恨言論：我們不允許針對種族、族群、宗教、性別、性傾向、身心障礙或疾病等特徵發布歧視、仇恨或貶低性的言論。",
      },
      {
        title: "2. 內容安全與年齡保護",
        body: "• 適齡內容規範：ualbber 設有年齡分級審核機制。請勿試圖規避年齡審核或偽造生日資訊。\n• 禁止有害與不當內容：嚴禁發布過度暴力、血腥、色情、鼓勵自殘或宣揚非法行為的文字、圖片或影片。",
      },
      {
        title: "3. 私訊與個人隱私保護",
        body: "• 尊重私訊隱私：私訊功能是用於良性互動。請勿透過私訊傳送未經要求的騷擾訊息、垃圾廣告、詐騙連結或不當內容。\n• 保護個人隱私：未經允許，請勿公開或轉發他人的私人對話紀錄、聯絡方式或個人隱私資訊。",
      },
      {
        title: "4. 真實性與平台安全",
        body: "• 禁止詐欺與不實訊息：請勿冒充他人、散播惡意謠言、進行商業詐騙或建立假帳號干擾社群秩序。\n• 維護系統安全：請勿使用自動化程式（Bot）惡意洗版、干擾服務運作，或試圖入侵平台系統。",
      },
      {
        title: "違規處理機制",
        body: "若發現違反社群守則之行為，我們將視情節嚴重程度採取以下措施：\n• 內容處置：警告、隱藏或直接刪除違規貼文與訊息。\n• 帳號限制：暫時限制部分功能（如禁止發文或暫停私訊權限）。\n• 終止服務：針對嚴重或屢教不改之違規行為，我們將永久停權或刪除帳號。",
      },
      {
        title: "檢舉與聯絡",
        body: "若您在 ualbber 上遇到違規內容或遭遇騷擾，請善用網站內的檢舉功能，或透過以下信箱與我們聯繫：\n官方客服與檢舉信箱：help.ualbber@nwn.tw",
      },
    ],
    footerNote: "感謝您與我們一同維護 ualbber 的良好社群環境！",
    updatedAt: "2026-08-12T00:00:00.000Z",
    version: 1,
  },
};

export const DEFAULT_TERMS_CONFIG: TermsConfig = {
  id: "terms",
  version: 1,
  updatedAt: "2026-08-12T00:00:00.000Z",
  updatedTerms: [],
  changeSummary: "",
  requireReconsent: false,
  documents: DEFAULT_TERM_DOCUMENTS,
};

export function normalizeTermsConfig(raw?: Partial<TermsConfig> | null): TermsConfig {
  const base = DEFAULT_TERMS_CONFIG;
  if (!raw || typeof raw !== "object") {
    return base;
  }

  const docs = {} as Record<TermKey, TermDocumentConfig>;
  for (const key of TERM_KEYS) {
    const incoming = raw.documents?.[key];
    const fallback = DEFAULT_TERM_DOCUMENTS[key];
    docs[key] = {
      title: typeof incoming?.title === "string" && incoming.title.trim() ? incoming.title : fallback.title,
      subtitle: typeof incoming?.subtitle === "string" ? incoming.subtitle : fallback.subtitle,
      intro: typeof incoming?.intro === "string" ? incoming.intro : fallback.intro,
      sections:
        Array.isArray(incoming?.sections) && incoming.sections.length > 0
          ? incoming.sections.map((s) => ({
              title: String(s?.title || "").trim() || "條款內容",
              body: String(s?.body || ""),
            }))
          : fallback.sections,
      footerNote: typeof incoming?.footerNote === "string" ? incoming.footerNote : fallback.footerNote,
      updatedAt: typeof incoming?.updatedAt === "string" ? incoming.updatedAt : fallback.updatedAt,
      version: typeof incoming?.version === "number" && incoming.version >= 1 ? incoming.version : 1,
      changeSummary: typeof incoming?.changeSummary === "string" ? incoming.changeSummary : undefined,
    };
  }

  return {
    id: "terms",
    version: typeof raw.version === "number" && raw.version >= 1 ? raw.version : 1,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : base.updatedAt,
    updatedTerms: Array.isArray(raw.updatedTerms)
      ? raw.updatedTerms.filter((k): k is TermKey => TERM_KEYS.includes(k as TermKey))
      : [],
    changeSummary: typeof raw.changeSummary === "string" ? raw.changeSummary : "",
    requireReconsent: Boolean(raw.requireReconsent),
    updatedBy: typeof raw.updatedBy === "string" ? raw.updatedBy : undefined,
    documents: docs,
  };
}

export function loadCachedTermsConfig(): TermsConfig {
  try {
    const raw = localStorage.getItem(TERMS_CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_TERMS_CONFIG;
    return normalizeTermsConfig(JSON.parse(raw));
  } catch {
    return DEFAULT_TERMS_CONFIG;
  }
}

export function saveCachedTermsConfig(config: TermsConfig) {
  try {
    localStorage.setItem(TERMS_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export function formatTermDate(iso?: string): string {
  if (!iso) return "未設定";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}
