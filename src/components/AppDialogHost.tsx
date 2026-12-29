import React, { useEffect, useState, useCallback, useRef } from "react";
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from "lucide-react";
import {
  ConfirmRequest,
  ToastItem,
  ToastVariant,
  registerDialogHandlers,
} from "../lib/appDialog";

const TOAST_STYLES: Record<
  ToastVariant,
  { container: string; iconWrap: string; icon: React.ReactNode }
> = {
  success: {
    container: "bg-white border-emerald-200/90 text-slate-800 shadow-emerald-950/10",
    iconWrap: "bg-emerald-100 text-emerald-600",
    icon: <CheckCircle2 className="w-4 h-4" />,
  },
  error: {
    container: "bg-white border-rose-200/90 text-slate-800 shadow-rose-950/10",
    iconWrap: "bg-rose-100 text-rose-600",
    icon: <AlertCircle className="w-4 h-4" />,
  },
  warning: {
    container: "bg-white border-amber-200/90 text-slate-800 shadow-amber-950/10",
    iconWrap: "bg-amber-100 text-amber-600",
    icon: <AlertTriangle className="w-4 h-4" />,
  },
  info: {
    container: "bg-white border-slate-200/90 text-slate-800 shadow-slate-950/10",
    iconWrap: "bg-slate-100 text-slate-600",
    icon: <Info className="w-4 h-4" />,
  },
};

export const AppDialogHost: React.FC = () => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmQueue, setConfirmQueue] = useState<ConfirmRequest[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (item: ToastItem) => {
      setToasts((prev) => {
        const next = [...prev, item];
        if (next.length > 4) {
          const removed = next.shift();
          if (removed) {
            const oldTimer = timersRef.current.get(removed.id);
            if (oldTimer) {
              window.clearTimeout(oldTimer);
              timersRef.current.delete(removed.id);
            }
          }
        }
        return next;
      });
      const timerId = window.setTimeout(() => {
        dismissToast(item.id);
      }, item.duration);
      timersRef.current.set(item.id, timerId);
    },
    [dismissToast]
  );

  const pushConfirm = useCallback((req: ConfirmRequest) => {
    setConfirmQueue((prev) => [...prev, req]);
  }, []);

  useEffect(() => {
    registerDialogHandlers(pushToast, pushConfirm);
    return () => {
      registerDialogHandlers(null, null);
      timersRef.current.forEach((timerId) => window.clearTimeout(timerId));
      timersRef.current.clear();
    };
  }, [pushToast, pushConfirm]);

  const activeConfirm = confirmQueue[0] || null;

  const resolveActiveConfirm = useCallback((confirmed: boolean) => {
    setConfirmQueue((prev) => {
      if (prev.length === 0) return prev;
      const [current, ...rest] = prev;
      current.resolve(confirmed);
      return rest;
    });
  }, []);

  useEffect(() => {
    if (!activeConfirm) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        resolveActiveConfirm(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeConfirm, resolveActiveConfirm]);

  return (
    <>
      {/* Toast Notification Stack */}
      {toasts.length > 0 && (
        <div
          className="fixed top-4 left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:right-4 z-[100000] flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
          aria-live="polite"
          aria-atomic="false"
        >
          {toasts.map((toast) => {
            const style = TOAST_STYLES[toast.variant];
            return (
              <div
                key={toast.id}
                role={toast.variant === "error" ? "alert" : "status"}
                className={`pointer-events-auto rounded-2xl border px-3.5 py-3 shadow-xl flex items-start gap-2.5 animate-fadeIn backdrop-blur-xs ${style.container}`}
              >
                <div
                  className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${style.iconWrap}`}
                >
                  {style.icon}
                </div>
                <p className="flex-1 min-w-0 text-xs sm:text-[13px] font-semibold leading-relaxed whitespace-pre-line pt-0.5">
                  {toast.message}
                </p>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  className="p-1 text-slate-400 hover:text-slate-700 rounded-lg transition-colors cursor-pointer shrink-0"
                  aria-label="關閉提示"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Centered Confirmation Modal */}
      {activeConfirm && (
        <div
          className="fixed inset-0 z-[100001] bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn"
          onClick={() => resolveActiveConfirm(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="app-confirm-title"
        >
          <div
            className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-slate-100 space-y-4 animate-scaleUp"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                  activeConfirm.tone === "danger"
                    ? "bg-rose-100 text-rose-600"
                    : "bg-emerald-100 text-emerald-600"
                }`}
              >
                {activeConfirm.tone === "danger" ? (
                  <AlertTriangle className="w-5 h-5" />
                ) : (
                  <Info className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <h3
                  id="app-confirm-title"
                  className="text-sm sm:text-base font-black text-slate-900"
                >
                  {activeConfirm.title}
                </h3>
                <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed whitespace-pre-line">
                  {activeConfirm.message}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => resolveActiveConfirm(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold transition-colors cursor-pointer"
              >
                {activeConfirm.cancelText}
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => resolveActiveConfirm(true)}
                className={`px-4 py-2 rounded-xl text-white text-xs font-bold transition-colors shadow-xs cursor-pointer ${
                  activeConfirm.tone === "danger"
                    ? "bg-rose-500 hover:bg-rose-600"
                    : "bg-emerald-500 hover:bg-emerald-600"
                }`}
              >
                {activeConfirm.confirmText}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
