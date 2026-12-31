import React, { useState, useEffect } from "react";
import {
  Bell,
  BellOff,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  X,
  Send,
  AlertTriangle,
  ExternalLink,
} from "lucide-react";
import { playNotificationSound } from "../lib/audioChime";
import {
  deliverPushNotification,
  isInIframeContext,
  isNotificationApiSupported,
  requestPushNotificationPermission,
} from "../lib/pushNotification";

export interface PushPermissionEnableResult {
  granted: boolean;
  permission: NotificationPermission | "unsupported";
  inIframe: boolean;
  error?: string;
}

interface ChatPushNotificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onEnablePermission: () => Promise<PushPermissionEnableResult>;
  onEnableInAppOnly?: () => void;
  onDisablePermission: () => void;
}

export const ChatPushNotificationModal: React.FC<ChatPushNotificationModalProps> = ({
  isOpen,
  onClose,
  onEnablePermission,
  onEnableInAppOnly,
  onDisablePermission,
}) => {
  const [testSent, setTestSent] = useState(false);
  const [isRequesting, setIsRequesting] = useState(false);
  const [testToast, setTestToast] = useState<{ title: string; body: string } | null>(null);
  const [permissionState, setPermissionState] = useState<NotificationPermission | "unsupported">(
    () => (isNotificationApiSupported() ? Notification.permission : "unsupported")
  );
  const [userDisabled, setUserDisabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem("push_notification_enabled") === "false";
    } catch {
      return false;
    }
  });
  const [statusNotice, setStatusNotice] = useState<{
    type: "success" | "warning" | "error";
    title: string;
    detail: string;
    showOpenTabHint?: boolean;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setPermissionState(isNotificationApiSupported() ? Notification.permission : "unsupported");
      try {
        setUserDisabled(localStorage.getItem("push_notification_enabled") === "false");
      } catch {
        setUserDisabled(false);
      }
      setStatusNotice(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const inIframe = isInIframeContext();

  const handleRequestEnable = async () => {
    setIsRequesting(true);
    setStatusNotice(null);
    try {
      const result = await onEnablePermission();
      setPermissionState(result.permission);

      if (result.granted) {
        setUserDisabled(false);
        playNotificationSound();
        setTestToast({
          title: "訊息推播通知已啟用！",
          body: "當有好友傳送訊息給您時，系統會即時透過桌面通知與站內提醒通知您。",
        });
        setTimeout(() => setTestToast(null), 4500);
        setStatusNotice({
          type: "success",
          title: "已開啟推播通知",
          detail: "系統已同步發送測試通知，之後離開頁面或收到新訊息時都會自動提醒您。",
        });
        setTimeout(() => {
          onClose();
        }, 1200);
      } else if (result.permission === "unsupported") {
        setStatusNotice({
          type: "warning",
          title: "目前裝置不支援系統推播視窗",
          detail: "您可以改為啟用「站內即時推播提醒」，在瀏覽頁面時依然能即時收到音效與懸浮訊息提醒。",
        });
      } else {
        setStatusNotice({
          type: "warning",
          title: result.inIframe
            ? "目前視窗無法開啟系統通知"
            : "系統通知目前為關閉狀態",
          detail: result.inIframe
            ? "目前網頁正在嵌入框架中執行，您可以直接開啟「站內即時推播」，或在新分頁開啟網站來啟用系統通知。"
            : "如需開啟系統通知，可在網址列左側的網站設定中打開「通知」，或先使用「站內即時推播提醒」。",
          showOpenTabHint: result.inIframe,
        });
      }
    } finally {
      setIsRequesting(false);
    }
  };

  const triggerTestNotification = async () => {
    playNotificationSound();
    const title = "ualbber 測試訊息推播";
    const body = "這是一則推播訊息，當好友發送新動態或聊天內容時將由此提醒您！";

    setTestToast({ title, body });
    setTestSent(true);
    setTimeout(() => {
      setTestToast(null);
      setTestSent(false);
    }, 5000);

    if (!isNotificationApiSupported()) {
      setPermissionState("unsupported");
      setStatusNotice({
        type: "warning",
        title: "已觸發站內測試推播",
        detail: "此環境不支援系統層級桌面推播，已為您示範站內即時懸浮通知效果。",
      });
      return;
    }

    let perm = Notification.permission;
    if (perm === "default") {
      const req = await requestPushNotificationPermission();
      perm = req.permission === "unsupported" ? "denied" : req.permission;
      setPermissionState(req.permission);
    }

    if (perm === "granted") {
      const delivery = await deliverPushNotification(title, body);
      if (delivery.delivered) {
        setStatusNotice({
          type: "success",
          title: "系統與站內測試推播皆已送出",
          detail:
            delivery.method === "sw"
              ? "已透過 Service Worker 發送背景推播通知。"
              : "已透過瀏覽器原生通知發送推播。",
        });
      } else {
        setStatusNotice({
          type: "warning",
          title: "已觸發站內測試推播",
          detail: delivery.reason || "瀏覽器暫時無法建立桌面彈窗，但站內提醒正常運作中。",
        });
      }
    } else {
      setStatusNotice({
        type: "warning",
        title: "已發送站內測試通知",
        detail: inIframe
          ? "目前處於預覽視窗，無法顯示系統桌面通知；若要在離開頁面時收到通知，請在新分頁開啟。"
          : "系統通知目前尚未開啟，已先於站內為您顯示測試提醒。",
        showOpenTabHint: inIframe,
      });
    }
  };

  return (
    <div className="fixed inset-0 z-[99990] w-screen h-screen bg-slate-50 dark:bg-[#0b1117] bg-gradient-to-b from-slate-50 via-emerald-50/60 to-teal-50/40 dark:from-[#0b1117] dark:via-[#0f1c24] dark:to-[#0d191e] text-slate-800 dark:text-slate-100 flex flex-col justify-between p-6 sm:p-12 select-none animate-fadeIn overflow-y-auto">
      {/* Visual Toast Notification Banner */}
      {testToast && (
        <div className="fixed top-6 right-6 z-[99999] max-w-sm bg-slate-900 text-white p-4 rounded-2xl shadow-2xl border border-emerald-500/40 flex items-start gap-3 animate-fadeIn">
          <div className="p-2 bg-emerald-500 text-slate-950 rounded-xl shrink-0 mt-0.5">
            <Bell className="w-5 h-5 fill-slate-950" />
          </div>
          <div className="space-y-1 text-left">
            <h4 className="text-sm font-bold text-emerald-400">{testToast.title}</h4>
            <p className="text-xs text-slate-200 leading-relaxed">{testToast.body}</p>
          </div>
        </div>
      )}

      {/* Background Decorative Ripples */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-emerald-300/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-10 right-10 w-80 h-80 bg-teal-300/20 rounded-full blur-2xl pointer-events-none" />

      {/* Top Header: Close Button */}
      <div className="flex items-center justify-between relative z-10 w-full max-w-2xl mx-auto">
        <div className="flex items-center gap-2 bg-emerald-100/80 text-emerald-800 border border-emerald-200/80 px-3.5 py-1.5 rounded-full text-xs font-bold backdrop-blur-md shadow-2xs">
          <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
          <span>訊息即時通知功能</span>
        </div>

        <button
          onClick={onDisablePermission}
          className="p-2.5 bg-slate-200/80 hover:bg-slate-300/80 text-slate-600 hover:text-slate-900 rounded-full transition-all cursor-pointer backdrop-blur-md shadow-2xs"
          title="關閉此說明視窗"
        >
          <X className="w-6 h-6" />
        </button>
      </div>

      {/* Center Body */}
      <div className="relative z-10 flex flex-col items-center justify-center text-center max-w-xl mx-auto my-auto space-y-5 py-4">
        {/* Static Icon Ring */}
        <div className="relative">
          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-xl shadow-emerald-500/20 border border-emerald-300/50">
            <Bell className="w-12 h-12 sm:w-14 sm:h-14 text-white" />
          </div>
          <div className="absolute -bottom-2 -right-2 bg-white text-slate-900 p-2 rounded-2xl shadow-md border border-slate-200">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
          </div>
        </div>

        {/* Text Area */}
        <div className="space-y-2.5">
          <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-900 leading-tight">
            隨時收到好友的訊息
          </h2>
          <p className="text-emerald-700 text-base sm:text-lg font-bold">
            開啟通知權限
          </p>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-md mx-auto font-normal">
            當您離開網站或切換至其他應用程式時，系統可在背景將好友發送的新對話即時推播至您的手機與電腦桌面，確保重要訊息不漏接！
          </p>
        </div>

        {/* Permission State Badge & Test Button */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 w-full">
          <div className="px-3.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 shadow-2xs flex items-center gap-2">
            <span>目前通知狀態：</span>
            <span
              className={`font-bold px-2 py-0.5 rounded ${
                userDisabled
                  ? "bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                  : permissionState === "granted"
                  ? "bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300"
                  : "bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
              }`}
            >
              {userDisabled
                ? "已關閉"
                : permissionState === "granted"
                ? "已開啟"
                : permissionState === "denied"
                ? "已關閉"
                : permissionState === "unsupported"
                ? "未支援"
                : "未開啟"}
            </span>
          </div>

          <button
            onClick={triggerTestNotification}
            className="px-4 py-2 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70 font-bold text-xs rounded-xl shadow-2xs transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>{testSent ? "已發送測試推播！" : "發送測試推播"}</span>
          </button>
        </div>

        {/* Inline Status Notice / Fallback Actions */}
        {statusNotice && (
          <div
            className={`w-full text-left p-4 rounded-2xl border shadow-xs space-y-2.5 ${
              statusNotice.type === "success"
                ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/70 text-emerald-950 dark:text-emerald-100"
                : statusNotice.type === "error"
                ? "bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800/70 text-rose-950 dark:text-rose-100"
                : "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/70 text-amber-950 dark:text-amber-100"
            }`}
          >
            <div className="flex items-start gap-2.5">
              {statusNotice.type === "success" ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1 flex-1">
                <h4 className="text-xs sm:text-sm font-bold">{statusNotice.title}</h4>
                <p className="text-xs leading-relaxed opacity-90">{statusNotice.detail}</p>
              </div>
            </div>

            {statusNotice.type !== "success" && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {onEnableInAppOnly && (
                  <button
                    onClick={onEnableInAppOnly}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs"
                  >
                    啟用站內即時推播（音效＋懸浮提醒）
                  </button>
                )}
                {statusNotice.showOpenTabHint && typeof window !== "undefined" && (
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>在新分頁開啟以授權系統推播</span>
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        {/* Features Checklist */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left w-full pt-1">
          <div className="p-3.5 bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-700/80 rounded-2xl flex items-center gap-3 shadow-2xs backdrop-blur-md">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">不在網站時亦能發送推播</span>
          </div>
          <div className="p-3.5 bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-700/80 rounded-2xl flex items-center gap-3 shadow-2xs backdrop-blur-md">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">手機與電腦桌面系統原生地支援</span>
          </div>
        </div>
      </div>

      {/* Bottom Action Buttons */}
      <div className="relative z-10 w-full max-w-xl mx-auto space-y-3 pt-2">
        {/* 按鈕一：開啟（詢問權限） */}
        <button
          onClick={handleRequestEnable}
          disabled={isRequesting}
          className="w-full py-4 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-60 active:scale-98 text-white font-black text-base sm:text-lg rounded-2xl shadow-xl shadow-emerald-600/25 transition-all flex items-center justify-center gap-2.5 cursor-pointer"
        >
          <Bell className="w-5 h-5 fill-white" />
          <span>{isRequesting ? "正在請求權限..." : "開啟（詢問權限）"}</span>
        </button>

        {/* 按鈕二：關閉（不詢問） */}
        <button
          onClick={onDisablePermission}
          className="w-full py-3.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 active:scale-98 text-slate-600 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 font-bold text-sm sm:text-base rounded-2xl shadow-2xs transition-all flex items-center justify-center gap-2 cursor-pointer"
        >
          <BellOff className="w-4 h-4 text-slate-500" />
          <span>關閉（不詢問）</span>
        </button>
      </div>
    </div>
  );
};
