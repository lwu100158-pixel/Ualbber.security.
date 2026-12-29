export interface PushPermissionResult {
  permission: NotificationPermission | "unsupported";
  inIframe: boolean;
  error?: string;
}

export interface PushDeliveryResult {
  delivered: boolean;
  method: "sw" | "window" | "blocked" | "unsupported";
  reason?: string;
}

export const isNotificationApiSupported = (): boolean => {
  return typeof window !== "undefined" && "Notification" in window;
};

export const isInIframeContext = (): boolean => {
  if (typeof window === "undefined") return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
};

export const requestPushNotificationPermission = async (): Promise<PushPermissionResult> => {
  const inIframe = isInIframeContext();
  if (!isNotificationApiSupported()) {
    return {
      permission: "unsupported",
      inIframe,
      error: "目前瀏覽器或裝置環境不支援系統桌面推播通知。",
    };
  }

  try {
    const permission = await new Promise<NotificationPermission>((resolve, reject) => {
      try {
        const maybePromise = Notification.requestPermission((cbPerm) => {
          resolve(cbPerm);
        });
        if (maybePromise && typeof maybePromise.then === "function") {
          maybePromise.then(resolve, reject);
        }
      } catch (err) {
        reject(err);
      }
    });

    return { permission, inIframe };
  } catch (err: any) {
    return {
      permission: Notification.permission || "denied",
      inIframe,
      error: err?.message || "無法呼叫瀏覽器推播權限視窗",
    };
  }
};

export const deliverPushNotification = async (
  title: string,
  body: string,
  icon?: string
): Promise<PushDeliveryResult> => {
  if (!isNotificationApiSupported()) {
    return { delivered: false, method: "unsupported", reason: "瀏覽器不支援桌面推播通知" };
  }

  if (Notification.permission !== "granted") {
    return {
      delivered: false,
      method: "blocked",
      reason:
        Notification.permission === "denied"
          ? "瀏覽器推播權限目前為封鎖狀態"
          : "尚未取得瀏覽器推播權限",
    };
  }

  const safeIcon = icon && icon.trim() ? icon : "/favicon.ico";
  const options: NotificationOptions = {
    body,
    icon: safeIcon,
    badge: "/favicon.ico",
    tag: "ualbber-chat-" + Date.now(),
  };

  if ("serviceWorker" in navigator) {
    try {
      const existingReg = await navigator.serviceWorker.getRegistration();
      const reg =
        existingReg ||
        (await Promise.race<ServiceWorkerRegistration | null>([
          navigator.serviceWorker.ready,
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 1200)),
        ]));

      if (reg && typeof reg.showNotification === "function") {
        await reg.showNotification(title, options);
        return { delivered: true, method: "sw" };
      }
    } catch (swErr) {
      console.warn("ServiceWorker showNotification fallback:", swErr);
    }
  }

  try {
    new Notification(title, options);
    return { delivered: true, method: "window" };
  } catch (err: any) {
    return {
      delivered: false,
      method: "blocked",
      reason: err?.message || "系統無法建立桌面通知",
    };
  }
};
