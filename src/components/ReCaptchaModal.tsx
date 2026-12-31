import React, { useEffect, useState, useCallback, useRef } from "react";
import { ShieldCheck, X, RefreshCw, AlertCircle, LockKeyhole } from "lucide-react";
import {
  FraudDefenseAction,
  getFraudDefenseConfig,
  loadRecaptchaEnterpriseScript,
  executeRecaptchaEnterprise,
} from "../lib/fraudDefense";

interface ReCaptchaModalProps {
  isOpen: boolean;
  onClose: () => void;
  onVerifySuccess: (challengeToken: string) => void;
  action?: FraudDefenseAction;
  title?: string;
  reason?: string;
}

type ChallengeMode = "loading" | "checkbox" | "svg";

export const ReCaptchaModal: React.FC<ReCaptchaModalProps> = ({
  isOpen,
  onClose,
  onVerifySuccess,
  action = "login",
  title = "真人安全驗證",
  reason = "為了防止機器人與異常大量操作，請完成以下安全驗證以繼續。",
}) => {
  const [mode, setMode] = useState<ChallengeMode>("loading");
  const [checkboxSiteKey, setCheckboxSiteKey] = useState("");
  const [checkboxToken, setCheckboxToken] = useState("");
  const [fallbackNotice, setFallbackNotice] = useState("");

  // SVG Fallback state
  const [challengeId, setChallengeId] = useState("");
  const [imageDataUrl, setImageDataUrl] = useState("");
  const [answerInput, setAnswerInput] = useState("");
  const [isLoadingChallenge, setIsLoadingChallenge] = useState(false);

  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const checkboxContainerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<number | null>(null);
  const mountedSessionRef = useRef(0);

  const fetchSvgChallenge = useCallback(
    async (notice?: string) => {
      setMode("svg");
      setIsLoadingChallenge(true);
      setErrorMessage("");
      setAnswerInput("");
      if (notice) {
        setFallbackNotice(notice);
      }
      try {
        const res = await fetch(
          `/api/security/challenge?action=${encodeURIComponent(action)}`
        );
        const data = await res.json();
        if (data?.challengeId && data?.imageDataUrl) {
          setChallengeId(data.challengeId);
          setImageDataUrl(data.imageDataUrl);
        } else {
          setErrorMessage("安全驗證碼載入失敗，請點擊重新整理。");
        }
      } catch {
        setErrorMessage("無法連線至安全驗證伺服器，請重試。");
      } finally {
        setIsLoadingChallenge(false);
      }
    },
    [action]
  );

  useEffect(() => {
    if (!isOpen) {
      widgetIdRef.current = null;
      setCheckboxToken("");
      setErrorMessage("");
      setFallbackNotice("");
      setAnswerInput("");
      return;
    }

    const sessionId = ++mountedSessionRef.current;
    setMode("loading");
    setCheckboxToken("");
    setErrorMessage("");
    setFallbackNotice("");
    widgetIdRef.current = null;

    let cancelled = false;

    const initVerification = async () => {
      const config = await getFraudDefenseConfig();
      if (cancelled || mountedSessionRef.current !== sessionId) return;

      const resolvedCheckboxKey = (config.checkboxSiteKey || "").trim();
      if (
        !config.hasCloudApiKey ||
        !resolvedCheckboxKey ||
        !resolvedCheckboxKey.startsWith("6L")
      ) {
        fetchSvgChallenge(
          "已自動切換為安全圖形驗證碼，請輸入下方圖片字元。"
        );
        return;
      }

      setCheckboxSiteKey(resolvedCheckboxKey);

      const scriptLoaded = await loadRecaptchaEnterpriseScript();
      if (cancelled || mountedSessionRef.current !== sessionId) return;

      if (!scriptLoaded || !window.grecaptcha?.enterprise?.render) {
        fetchSvgChallenge(
          "安全驗證元件暫時無法載入，已自動切換為圖形驗證碼。"
        );
        return;
      }

      setMode("checkbox");

      // Wait one animation frame for container div to mount
      requestAnimationFrame(() => {
        if (cancelled || mountedSessionRef.current !== sessionId) return;
        const container = checkboxContainerRef.current;
        if (!container) {
          fetchSvgChallenge();
          return;
        }

        try {
          container.innerHTML = "";
          window.grecaptcha.enterprise.ready(() => {
            if (cancelled || mountedSessionRef.current !== sessionId) return;
            const currentContainer = checkboxContainerRef.current;
            if (!currentContainer) return;

            try {
              const isDarkTheme = document.documentElement.classList.contains("dark");
              const id = window.grecaptcha.enterprise.render(currentContainer, {
                sitekey: resolvedCheckboxKey,
                theme: isDarkTheme ? "dark" : "light",
                callback: (token: string) => {
                  if (mountedSessionRef.current !== sessionId) return;
                  setCheckboxToken(token || "");
                  setErrorMessage("");
                },
                "expired-callback": () => {
                  if (mountedSessionRef.current !== sessionId) return;
                  setCheckboxToken("");
                  setErrorMessage("驗證已過期，請重新勾選「我不是機器人」。");
                },
                "error-callback": () => {
                  if (mountedSessionRef.current !== sessionId) return;
                  fetchSvgChallenge(
                    "驗證元件載入失敗，已自動切換為安全圖形驗證碼。"
                  );
                },
              });
              widgetIdRef.current = typeof id === "number" ? id : 0;
            } catch {
              fetchSvgChallenge(
                "驗證元件初始化異常，已自動切換為安全圖形驗證碼。"
              );
            }
          });
        } catch {
          fetchSvgChallenge(
            "驗證元件無法啟動，已自動切換為安全圖形驗證碼。"
          );
        }
      });
    };

    initVerification();

    return () => {
      cancelled = true;
    };
  }, [isOpen, fetchSvgChallenge]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (mode === "checkbox") {
      if (!checkboxToken) {
        setErrorMessage("請先勾選上方的「我不是機器人」方框完成驗證");
        return;
      }

      setIsVerifying(true);
      setErrorMessage("");

      try {
        const res = await fetch("/api/security/verify-challenge", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            challengeType: "checkbox",
            action,
            recaptchaToken: checkboxToken,
            siteKey: checkboxSiteKey,
          }),
        });

        const data = await res.json();
        if (res.ok && data?.verified && data?.challengeToken) {
          onVerifySuccess(data.challengeToken);
        } else if (data?.requireSvgFallback) {
          fetchSvgChallenge(data?.error || "已自動切換為安全圖形驗證碼，請輸入下方圖片字元。");
        } else {
          setErrorMessage(data?.error || "驗證失敗，請重新勾選再試一次。");
          setCheckboxToken("");
          if (
            widgetIdRef.current !== null &&
            window.grecaptcha?.enterprise?.reset
          ) {
            try {
              window.grecaptcha.enterprise.reset(widgetIdRef.current);
            } catch {
              // ignore reset error
            }
          }
        }
      } catch {
        setErrorMessage("驗證連線發生錯誤，請稍後再試。");
      } finally {
        setIsVerifying(false);
      }
      return;
    }

    // SVG Fallback submission
    if (!answerInput.trim()) {
      setErrorMessage("請輸入上方圖片顯示的驗證字元");
      return;
    }

    setIsVerifying(true);
    setErrorMessage("");

    try {
      const enterpriseToken = await executeRecaptchaEnterprise(
        action as FraudDefenseAction
      );
      const res = await fetch("/api/security/verify-challenge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeType: "svg",
          challengeId,
          answer: answerInput.trim(),
          action,
          recaptchaToken: enterpriseToken || undefined,
        }),
      });

      const data = await res.json();
      if (res.ok && data?.verified && data?.challengeToken) {
        onVerifySuccess(data.challengeToken);
      } else {
        setErrorMessage(data?.error || "驗證失敗，請再試一次。");
        if (data?.error?.includes("過期") || data?.error?.includes("次數過多")) {
          fetchSvgChallenge();
        }
      }
    } catch {
      setErrorMessage("驗證連線發生錯誤，請稍後再試。");
    } finally {
      setIsVerifying(false);
    }
  };

  const isSubmitDisabled =
    isVerifying ||
    mode === "loading" ||
    (mode === "checkbox" ? !checkboxToken : isLoadingChallenge || !answerInput.trim());

  return (
    <div className="fixed inset-0 z-[99995] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800 relative space-y-4 animate-scaleUp"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-bold text-sm">
            <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{title}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="關閉驗證視窗"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Trigger Reason Notice */}
        <div className="p-3 bg-amber-50 dark:bg-amber-950/45 border border-amber-200/80 dark:border-amber-700/60 rounded-2xl text-xs text-amber-900 dark:text-amber-200 leading-relaxed flex items-start gap-2">
          <LockKeyhole className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <span>{reason}</span>
        </div>

        {/* Loading State */}
        {mode === "loading" && (
          <div className="flex flex-col items-center justify-center min-h-[104px] bg-slate-50 dark:bg-slate-800/70 rounded-2xl border border-slate-200/80 dark:border-slate-700 gap-2 text-xs font-semibold text-slate-500 dark:text-slate-300">
            <RefreshCw className="w-5 h-5 animate-spin text-emerald-600 dark:text-emerald-400" />
            <span>載入安全驗證中...</span>
          </div>
        )}

        {/* Primary Mode: Checkbox */}
        {mode === "checkbox" && (
          <div className="flex items-center justify-center min-h-[88px] bg-slate-50/70 dark:bg-slate-800/70 rounded-2xl border border-slate-200/80 dark:border-slate-700 p-2 overflow-x-auto">
            <div ref={checkboxContainerRef} className="min-h-[78px]" />
          </div>
        )}

        {/* Fallback Mode: Graphic Captcha Challenge */}
        {mode === "svg" && (
          <div className="space-y-2.5">
            {fallbackNotice && (
              <p className="text-[11px] text-slate-500 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700 rounded-xl px-3 py-2 leading-relaxed">
                {fallbackNotice}
              </p>
            )}

            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                請輸入圖片中的驗證碼
              </span>
              <button
                type="button"
                onClick={() => fetchSvgChallenge()}
                disabled={isLoadingChallenge || isVerifying}
                className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isLoadingChallenge ? "animate-spin" : ""}`}
                />
                <span>換一張</span>
              </button>
            </div>

            <div className="flex items-center justify-center min-h-[68px] bg-emerald-50/50 dark:bg-slate-800/90 rounded-2xl border border-emerald-200/70 dark:border-slate-700 p-2">
              {isLoadingChallenge ? (
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-300">
                  <RefreshCw className="w-4 h-4 animate-spin text-emerald-600 dark:text-emerald-400" />
                  <span>產生安全驗證碼中...</span>
                </div>
              ) : imageDataUrl ? (
                <img
                  src={imageDataUrl}
                  alt="安全驗證碼"
                  className="h-[54px] w-[200px] rounded-xl select-none pointer-events-none"
                />
              ) : (
                <span className="text-xs text-slate-400">尚未載入驗證碼</span>
              )}
            </div>

            <input
              type="text"
              value={answerInput}
              onChange={(e) => {
                setAnswerInput(e.target.value.toUpperCase());
                if (errorMessage) setErrorMessage("");
              }}
              maxLength={6}
              autoFocus
              autoComplete="off"
              placeholder="輸入上方 5 位英數字"
              className="w-full px-4 py-2.5 text-center tracking-[0.35em] font-mono font-bold text-base bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 text-slate-900 dark:text-white uppercase"
            />
          </div>
        )}

        {errorMessage && (
          <div className="text-xs text-red-600 dark:text-rose-400 font-semibold flex items-center gap-1.5 px-1">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold text-xs rounded-xl cursor-pointer transition-colors"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={isSubmitDisabled}
            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white font-bold text-xs rounded-xl cursor-pointer transition-colors flex items-center gap-1.5"
          >
            {isVerifying ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>驗證中...</span>
              </>
            ) : (
              <span>確認並繼續</span>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};
