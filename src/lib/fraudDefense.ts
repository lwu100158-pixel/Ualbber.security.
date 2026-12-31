import { getAuthHeaders } from "./apiAuth";

export const RECAPTCHA_ENTERPRISE_SITE_KEY =
  import.meta.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY || "";

export const RECAPTCHA_ENTERPRISE_CHECKBOX_SITE_KEY =
  import.meta.env.VITE_RECAPTCHA_ENTERPRISE_CHECKBOX_SITE_KEY || "";

export type FraudDefenseAction = "login" | "register" | "google_login" | "create_post";

export interface FraudDefenseConfig {
  scoreSiteKey: string;
  checkboxSiteKey: string;
  hasCheckboxSiteKey: boolean;
  hasCloudApiKey: boolean;
}

export interface FraudDefenseResult {
  allowed: boolean;
  requireChallenge: boolean;
  blocked?: boolean;
  reason?: string;
  score?: number;
  source?: string;
}

declare global {
  interface Window {
    grecaptcha?: any;
  }
}

let cachedConfig: FraudDefenseConfig | null = null;
let configPromise: Promise<FraudDefenseConfig> | null = null;

export const getFraudDefenseConfig = async (): Promise<FraudDefenseConfig> => {
  if (cachedConfig) return cachedConfig;
  if (configPromise) return configPromise;

  const fallbackConfig: FraudDefenseConfig = {
    scoreSiteKey: "",
    checkboxSiteKey: "",
    hasCheckboxSiteKey: false,
    hasCloudApiKey: false,
  };

  configPromise = fetch("/api/security/config")
    .then(async (res) => {
      if (!res.ok) throw new Error("Failed to load security config");
      const data = (await res.json()) as Partial<FraudDefenseConfig>;
      const hasCloud = Boolean(data.hasCloudApiKey);
      const resolved: FraudDefenseConfig = {
        scoreSiteKey: hasCloud ? data.scoreSiteKey || RECAPTCHA_ENTERPRISE_SITE_KEY : "",
        checkboxSiteKey: hasCloud
          ? data.checkboxSiteKey || RECAPTCHA_ENTERPRISE_CHECKBOX_SITE_KEY
          : "",
        hasCheckboxSiteKey: Boolean(
          hasCloud && (data.checkboxSiteKey || RECAPTCHA_ENTERPRISE_CHECKBOX_SITE_KEY)
        ),
        hasCloudApiKey: hasCloud,
      };
      cachedConfig = resolved;
      return resolved;
    })
    .catch(() => {
      configPromise = null;
      return fallbackConfig;
    });

  return configPromise;
};

let enterpriseScriptPromise: Promise<boolean> | null = null;

export const loadRecaptchaEnterpriseScript = (renderKey?: string): Promise<boolean> => {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.grecaptcha?.enterprise?.ready && window.grecaptcha?.enterprise?.render) {
    return Promise.resolve(true);
  }
  if (enterpriseScriptPromise) return enterpriseScriptPromise;

  enterpriseScriptPromise = new Promise<boolean>((resolve) => {
    const existing = document.getElementById(
      "recaptcha-enterprise-script"
    ) as HTMLScriptElement | null;

    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      if (!ok) {
        enterpriseScriptPromise = null;
      }
      resolve(ok);
    };

    const timeoutId = window.setTimeout(() => finish(false), 6000);

    const waitForReady = () => {
      try {
        if (window.grecaptcha?.enterprise?.ready) {
          window.grecaptcha.enterprise.ready(() => finish(true));
        } else {
          finish(false);
        }
      } catch {
        finish(false);
      }
    };

    if (existing) {
      if (window.grecaptcha?.enterprise?.ready) {
        waitForReady();
        return;
      }
      existing.addEventListener("load", waitForReady, { once: true });
      existing.addEventListener("error", () => finish(false), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.id = "recaptcha-enterprise-script";
    const renderParam = renderKey ? encodeURIComponent(renderKey) : "explicit";
    script.src = `https://www.google.com/recaptcha/enterprise.js?render=${renderParam}`;
    script.async = true;
    script.defer = true;
    script.onload = waitForReady;
    script.onerror = () => finish(false);
    document.head.appendChild(script);
  });

  return enterpriseScriptPromise;
};

export const executeRecaptchaEnterprise = async (
  action: FraudDefenseAction
): Promise<string | null> => {
  try {
    const config = await getFraudDefenseConfig();
    if (!config.scoreSiteKey) {
      return null;
    }
    const loaded = await loadRecaptchaEnterpriseScript(config.scoreSiteKey);
    if (!loaded || !window.grecaptcha?.enterprise?.execute) {
      return null;
    }

    return await new Promise<string | null>((resolve) => {
      const timer = window.setTimeout(() => resolve(null), 3500);
      try {
        window.grecaptcha.enterprise.ready(async () => {
          try {
            const token = await window.grecaptcha.enterprise.execute(
              config.scoreSiteKey,
              { action }
            );
            window.clearTimeout(timer);
            resolve(token || null);
          } catch {
            window.clearTimeout(timer);
            resolve(null);
          }
        });
      } catch {
        window.clearTimeout(timer);
        resolve(null);
      }
    });
  } catch {
    return null;
  }
};

export const checkFraudDefense = async (params: {
  action: FraudDefenseAction;
  challengeToken?: string;
  honeypot?: string;
  clientId?: string;
  content?: string;
}): Promise<FraudDefenseResult> => {
  try {
    const enterpriseToken = params.challengeToken
      ? undefined
      : await executeRecaptchaEnterprise(params.action);

    const headers =
      params.action === "create_post"
        ? await getAuthHeaders(true)
        : { "Content-Type": "application/json" };

    const res = await fetch("/api/security/fraud-defense", {
      method: "POST",
      headers,
      body: JSON.stringify({
        action: params.action,
        token: enterpriseToken || undefined,
        challengeToken: params.challengeToken,
        honeypot: params.honeypot,
        clientId: params.clientId,
        content: params.content,
      }),
    });

    const data = (await res.json()) as FraudDefenseResult;
    if (res.status === 403 || data.blocked) {
      return {
        allowed: false,
        blocked: true,
        requireChallenge: false,
        reason: data.reason || "偵測到異常自動化請求，系統已拒絕操作。",
      };
    }

    return data;
  } catch (err) {
    console.warn("Fraud defense request fallback:", err);
    if (
      (params.action === "login" || params.action === "google_login") &&
      !params.challengeToken
    ) {
      return {
        allowed: false,
        requireChallenge: true,
        reason: "為確保帳號登入安全，請先完成真人安全驗證。",
      };
    }
    return {
      allowed: true,
      requireChallenge: false,
    };
  }
};
