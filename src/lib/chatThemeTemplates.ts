import { ChatTheme } from "../types";

export const DEFAULT_THEMES: ChatTheme[] = [
  {
    id: "default-mint",
    name: "經典薄荷",
    senderBubbleBg: "#10b981",
    senderTextColor: "#ffffff",
    receiverBubbleBg: "#ffffff",
    receiverTextColor: "#0f172a",
    backgroundColor: "#f8fafc",
    sendButtonBg: "#10b981",
    sendButtonIconColor: "#ffffff",
    headerBg: "#ffffff",
    headerTextColor: "#0f172a",
    inputAreaBg: "#ffffff",
    inputFieldBg: "#f1f5f9",
    inputPlaceholderColor: "#94a3b8",
  },
  {
    id: "dark-night",
    name: "暗夜星空",
    senderBubbleBg: "#6366f1",
    senderTextColor: "#ffffff",
    receiverBubbleBg: "#1e293b",
    receiverTextColor: "#f1f5f9",
    backgroundColor: "#0f172a",
    sendButtonBg: "#6366f1",
    sendButtonIconColor: "#ffffff",
    headerBg: "#1e293b",
    headerTextColor: "#f8fafc",
    inputAreaBg: "#1e293b",
    inputFieldBg: "#334155",
    inputPlaceholderColor: "#94a3b8",
  },
  {
    id: "sakura-pink",
    name: "櫻花浪漫",
    senderBubbleBg: "#f43f5e",
    senderTextColor: "#ffffff",
    receiverBubbleBg: "#fff1f2",
    receiverTextColor: "#881337",
    backgroundColor: "#fff5f5",
    sendButtonBg: "#f43f5e",
    sendButtonIconColor: "#ffffff",
    headerBg: "#ffe4e6",
    headerTextColor: "#9f1239",
    inputAreaBg: "#ffe4e6",
    inputFieldBg: "#ffffff",
    inputPlaceholderColor: "#f43f5e",
  },
  {
    id: "matcha-green",
    name: "日系抹茶",
    senderBubbleBg: "#65a30d",
    senderTextColor: "#ffffff",
    receiverBubbleBg: "#f7fee7",
    receiverTextColor: "#365314",
    backgroundColor: "#f4fce3",
    sendButtonBg: "#65a30d",
    sendButtonIconColor: "#ffffff",
    headerBg: "#ecfccb",
    headerTextColor: "#3f6212",
    inputAreaBg: "#ecfccb",
    inputFieldBg: "#ffffff",
    inputPlaceholderColor: "#65a30d",
  },
  {
    id: "warm-sunlight",
    name: "溫暖日光",
    senderBubbleBg: "#f59e0b",
    senderTextColor: "#ffffff",
    receiverBubbleBg: "#fffbeb",
    receiverTextColor: "#78350f",
    backgroundColor: "#fef3c7",
    sendButtonBg: "#f59e0b",
    sendButtonIconColor: "#ffffff",
    headerBg: "#fef3c7",
    headerTextColor: "#92400e",
    inputAreaBg: "#fef3c7",
    inputFieldBg: "#ffffff",
    inputPlaceholderColor: "#d97706",
  },
  {
    id: "ocean-blue",
    name: "湛藍海洋",
    senderBubbleBg: "#0284c7",
    senderTextColor: "#ffffff",
    receiverBubbleBg: "#f0f9ff",
    receiverTextColor: "#0c4a6e",
    backgroundColor: "#e0f2fe",
    sendButtonBg: "#0284c7",
    sendButtonIconColor: "#ffffff",
    headerBg: "#e0f2fe",
    headerTextColor: "#0369a1",
    inputAreaBg: "#e0f2fe",
    inputFieldBg: "#ffffff",
    inputPlaceholderColor: "#0284c7",
  },
];

const LOCAL_STORAGE_KEY = "ualbber_admin_chat_templates";

export const getStoredAdminTemplates = (): ChatTheme[] => {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (err) {
    console.error("Failed to load admin templates", err);
  }
  return [];
};

export const saveAdminTemplate = (newTheme: ChatTheme): ChatTheme[] => {
  const current = getStoredAdminTemplates();
  const existingIndex = current.findIndex((t) => t.id === newTheme.id);
  let updated: ChatTheme[];
  if (existingIndex >= 0) {
    updated = [...current];
    updated[existingIndex] = newTheme;
  } else {
    updated = [newTheme, ...current];
  }
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updated));
  } catch (err) {
    console.error("Failed to save admin template", err);
  }
  return updated;
};

export const deleteAdminTemplate = (templateId: string): ChatTheme[] => {
  const current = getStoredAdminTemplates();
  const updated = current.filter((t) => t.id !== templateId);
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updated));
  } catch (err) {
    console.error("Failed to delete admin template", err);
  }
  return updated;
};

export const getAllChatTemplates = (customDbTemplates?: ChatTheme[]): ChatTheme[] => {
  const adminTemplates = customDbTemplates && customDbTemplates.length > 0
    ? customDbTemplates
    : getStoredAdminTemplates();
  const adminIds = new Set(adminTemplates.map((a) => a.id));
  const filteredDefaults = DEFAULT_THEMES.filter((d) => !adminIds.has(d.id));
  return [...adminTemplates, ...filteredDefaults];
};
