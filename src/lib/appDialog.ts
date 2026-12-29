export type ToastVariant = "success" | "error" | "warning" | "info";

export interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
  duration: number;
}

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  tone?: "default" | "danger";
}

export interface ConfirmRequest extends ConfirmOptions {
  id: string;
  resolve: (confirmed: boolean) => void;
}

type ToastHandler = (toast: ToastItem) => void;
type ConfirmHandler = (request: ConfirmRequest) => void;

let toastHandler: ToastHandler | null = null;
let confirmHandler: ConfirmHandler | null = null;

export function registerDialogHandlers(
  onToast: ToastHandler | null,
  onConfirm: ConfirmHandler | null
) {
  toastHandler = onToast;
  confirmHandler = onConfirm;
}

function inferToastVariant(message: string): ToastVariant {
  if (/失敗|錯誤|異常|無法|不能|不支援|超過/.test(message)) {
    return "error";
  }
  if (/停權|禁言|有誤|請輸入|請上傳|請先|上限/.test(message)) {
    return "warning";
  }
  if (/成功|已為您|已發送|已儲存|已切換|已取消|已發布|🎉|✅/.test(message)) {
    return "success";
  }
  return "info";
}

export function showToast(message: string, variant?: ToastVariant, duration?: number) {
  const cleanMessage = message.trim();
  if (!cleanMessage) return;
  const resolvedVariant = variant || inferToastVariant(cleanMessage);
  const resolvedDuration =
    duration ?? (resolvedVariant === "error" || resolvedVariant === "warning" ? 4500 : 3200);

  const item: ToastItem = {
    id: `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    message: cleanMessage,
    variant: resolvedVariant,
    duration: resolvedDuration,
  };

  if (toastHandler) {
    toastHandler(item);
  } else {
    console.info(`[Toast:${resolvedVariant}]`, cleanMessage);
  }
}

export function showConfirm(options: ConfirmOptions | string): Promise<boolean> {
  const normalized: ConfirmOptions =
    typeof options === "string" ? { message: options } : options;

  if (!confirmHandler) {
    return Promise.resolve(false);
  }

  return new Promise<boolean>((resolve) => {
    confirmHandler?.({
      id: `confirm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      title: normalized.title || "請確認操作",
      message: normalized.message,
      confirmText: normalized.confirmText || "確定",
      cancelText: normalized.cancelText || "取消",
      tone: normalized.tone || "default",
      resolve,
    });
  });
}
