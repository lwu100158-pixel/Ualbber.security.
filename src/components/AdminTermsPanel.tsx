import React, { useEffect, useMemo, useState } from "react";
import {
  FileText,
  Lock,
  Users,
  Info,
  Plus,
  Trash2,
  Mail,
  Bell,
  CheckCircle2,
  AlertCircle,
  Eye,
  Edit3,
  Send,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";
import { TermDocumentConfig, TermKey, TermsConfig, User } from "../types";
import {
  DEFAULT_TERMS_CONFIG,
  formatTermDate,
  TERM_KEYS,
  TERM_LABELS,
} from "../lib/termsDefaults";
import { showConfirm, showToast } from "../lib/appDialog";
import { auth } from "../firebase";
import { checkIsGuest } from "../utils";

interface AdminTermsPanelProps {
  currentUser: User;
  allUsers: User[];
  termsConfig: TermsConfig;
  onSaveTermsConfig: (
    nextConfig: TermsConfig,
    options: { sendBroadcastNotification: boolean }
  ) => Promise<void>;
}

export const AdminTermsPanel: React.FC<AdminTermsPanelProps> = ({
  currentUser,
  allUsers,
  termsConfig,
  onSaveTermsConfig,
}) => {
  const [selectedKey, setSelectedKey] = useState<TermKey>("privacy");
  const [draftDocs, setDraftDocs] = useState<Record<TermKey, TermDocumentConfig>>(
    () => JSON.parse(JSON.stringify(termsConfig?.documents || DEFAULT_TERMS_CONFIG.documents))
  );
  const [changeSummary, setChangeSummary] = useState("");
  const [requireReconsent, setRequireReconsent] = useState(true);
  const [sendGmail, setSendGmail] = useState(true);
  const [sendInAppNotif, setSendInAppNotif] = useState(true);
  const [isPreview, setIsPreview] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [lastResult, setLastResult] = useState<{
    tone: "emerald" | "amber" | "rose";
    text: string;
  } | null>(null);

  // Sync incoming cloud updates only when admin has no unsaved edits
  const modifiedKeys = useMemo<TermKey[]>(() => {
    const baseDocs = termsConfig?.documents || DEFAULT_TERMS_CONFIG.documents;
    return TERM_KEYS.filter((key) => {
      const a = baseDocs[key];
      const b = draftDocs[key];
      if (!a || !b) return false;
      return (
        a.title !== b.title ||
        a.intro !== b.intro ||
        (a.footerNote || "") !== (b.footerNote || "") ||
        JSON.stringify(a.sections) !== JSON.stringify(b.sections)
      );
    });
  }, [termsConfig, draftDocs]);

  useEffect(() => {
    if (modifiedKeys.length === 0 && termsConfig?.documents) {
      setDraftDocs(JSON.parse(JSON.stringify(termsConfig.documents)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [termsConfig?.version, termsConfig?.updatedAt]);

  const validMemberRecipients = useMemo(() => {
    const seen = new Set<string>();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const out: Array<{ email: string; name: string }> = [];
    for (const u of allUsers || []) {
      if (!u || checkIsGuest(u)) continue;
      if (u.id === "ualbber_ai_bot" || u.id === "ualbber.ai") continue;
      const email = (u.email || "").trim().toLowerCase();
      if (!email || !emailRegex.test(email)) continue;
      if (
        email.endsWith("@example.com") ||
        email.endsWith("@test.com") ||
        email.endsWith("@domain.com")
      ) {
        continue;
      }
      if (seen.has(email)) continue;
      seen.add(email);
      out.push({ email, name: u.name || u.username || "會員" });
    }
    return out;
  }, [allUsers]);

  const activeDoc = draftDocs[selectedKey];

  const updateActiveDoc = (patch: Partial<TermDocumentConfig>) => {
    setDraftDocs((prev) => ({
      ...prev,
      [selectedKey]: {
        ...prev[selectedKey],
        ...patch,
      },
    }));
  };

  const updateSection = (idx: number, field: "title" | "body", value: string) => {
    const nextSections = activeDoc.sections.map((sec, i) =>
      i === idx ? { ...sec, [field]: value } : sec
    );
    updateActiveDoc({ sections: nextSections });
  };

  const addSection = () => {
    updateActiveDoc({
      sections: [
        ...activeDoc.sections,
        { title: `${activeDoc.sections.length + 1}. 新增條款章節`, body: "" },
      ],
    });
  };

  const removeSection = (idx: number) => {
    if (activeDoc.sections.length <= 1) {
      showToast("每份條款至少需保留一個章節。", "warning");
      return;
    }
    updateActiveDoc({
      sections: activeDoc.sections.filter((_, i) => i !== idx),
    });
  };

  const resetCurrentDoc = () => {
    const base = termsConfig?.documents?.[selectedKey] || DEFAULT_TERMS_CONFIG.documents[selectedKey];
    setDraftDocs((prev) => ({
      ...prev,
      [selectedKey]: JSON.parse(JSON.stringify(base)),
    }));
  };

  const getIcon = (key: TermKey) => {
    if (key === "privacy") return <Lock className="w-3.5 h-3.5" />;
    if (key === "disclaimer") return <FileText className="w-3.5 h-3.5" />;
    if (key === "guidelines") return <Users className="w-3.5 h-3.5" />;
    return <Info className="w-3.5 h-3.5" />;
  };

  const handlePublish = async () => {
    const targetKeys: TermKey[] = modifiedKeys.length > 0 ? modifiedKeys : [selectedKey];
    const targetNames = targetKeys.map((k) => TERM_LABELS[k]).join("、");
    const nextVersion = requireReconsent
      ? (termsConfig?.version || 1) + 1
      : termsConfig?.version || 1;

    const ok = await showConfirm({
      title: `確定發布「${targetNames}」更新？`,
      message: [
        `• 文件版本將設為 v${nextVersion}`,
        requireReconsent ? "• 會員下次進入網站時會跳出同意彈窗（不接受將引導刪除帳戶）" : "• 本次不會強制要求會員重新同意",
        sendGmail
          ? `• 系統將透過後台 SMTP 寄送更新通知給 ${validMemberRecipients.length} 位會員`
          : "• 本次不寄送 Email 通知",
        sendInAppNotif ? "• 同時發送站內系統公告通知" : "",
      ]
        .filter(Boolean)
        .join("\n"),
      confirmText: "確定發布",
      cancelText: "取消",
      tone: "default",
    });

    if (!ok) return;

    setIsPublishing(true);
    setLastResult(null);
    const nowIso = new Date().toISOString();
    const trimmedSummary = changeSummary.trim();

    try {
      const nextDocs = {} as Record<TermKey, TermDocumentConfig>;
      for (const key of TERM_KEYS) {
        const isEdited = targetKeys.includes(key);
        const docDraft = draftDocs[key];
        nextDocs[key] = {
          title: docDraft.title.trim() || DEFAULT_TERMS_CONFIG.documents[key].title,
          subtitle: docDraft.subtitle || "",
          intro: docDraft.intro,
          sections: docDraft.sections.map((s) => ({
            title: s.title.trim() || "條款內容",
            body: s.body,
          })),
          footerNote: docDraft.footerNote || "",
          updatedAt: isEdited ? nowIso : docDraft.updatedAt,
          version: isEdited ? nextVersion : docDraft.version || 1,
          changeSummary: isEdited ? trimmedSummary : docDraft.changeSummary,
        };
      }

      const nextConfig: TermsConfig = {
        id: "terms",
        version: nextVersion,
        updatedAt: nowIso,
        updatedTerms: targetKeys,
        changeSummary: trimmedSummary,
        requireReconsent,
        updatedBy: currentUser.email || currentUser.name || currentUser.id,
        documents: nextDocs,
      };

      await onSaveTermsConfig(nextConfig, {
        sendBroadcastNotification: sendInAppNotif,
      });

      setDraftDocs(JSON.parse(JSON.stringify(nextDocs)));

      // Send email notifications via backend SMTP route
      if (sendGmail) {
        const idToken = await auth.currentUser?.getIdToken().catch(() => "");
        if (!idToken) {
          setLastResult({
            tone: "amber",
            text: "條款已成功儲存，但無法取得登入憑證，尚未寄出通知信。",
          });
          showToast("條款已儲存，但通知信未寄出。", "warning", 5000);
          return;
        }

        const resp = await fetch("/api/admin/notify-terms-update", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            recipients: validMemberRecipients,
            updatedTermLabels: targetKeys.map((k) => TERM_LABELS[k]),
            version: nextVersion,
            changeSummary: trimmedSummary,
            requireReconsent,
            siteUrl: window.location.origin,
          }),
        });

        const data = await resp.json().catch(() => ({}));
        if (resp.ok && data?.success) {
          const msg = `條款 v${nextVersion} 已發布！${data.message || ""}`;
          setLastResult({ tone: "emerald", text: msg });
          showToast(msg, "success", 6000);
        } else {
          const errMsg =
            data?.error || "通知信發送失敗，但條款內容已成功儲存至雲端。";
          setLastResult({ tone: "amber", text: `條款已儲存。${errMsg}` });
          showToast(errMsg, "warning", 7000);
        }
      } else {
        const msg = `條款 v${nextVersion} 已發布並同步至雲端。`;
        setLastResult({ tone: "emerald", text: msg });
        showToast(msg, "success", 4500);
      }

      setChangeSummary("");
    } catch (err: any) {
      const msg = err?.message || "儲存條款時發生錯誤，請確認您具有管理員權限。";
      setLastResult({ tone: "rose", text: msg });
      showToast(msg, "error", 6000);
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Header Banner */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base sm:text-lg font-black text-slate-900">
              條款與隱私權政策管理
            </h2>
            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
              目前版本 v{termsConfig?.version || 1}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            修改後可同步透過後台 SMTP 信箱通知全體會員（目前偵測到 {validMemberRecipients.length} 個有效會員信箱），並在會員進入網站時要求重新同意。
          </p>
          <p className="text-[11px] text-slate-400">
            上次更新：{formatTermDate(termsConfig?.updatedAt)}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsPreview((v) => !v)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer transition-colors ${
              isPreview
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            {isPreview ? <Edit3 className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{isPreview ? "返回編輯" : "預覽內容"}</span>
          </button>
        </div>
      </div>

      {lastResult && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs sm:text-sm font-medium flex items-start gap-2.5 ${
            lastResult.tone === "emerald"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : lastResult.tone === "amber"
              ? "bg-amber-50 border-amber-200 text-amber-900"
              : "bg-rose-50 border-rose-200 text-rose-900"
          }`}
        >
          {lastResult.tone === "emerald" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{lastResult.text}</span>
        </div>
      )}

      {/* Document Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        {(["privacy", "disclaimer", "guidelines", "about"] as TermKey[]).map((key) => {
          const isDirty = modifiedKeys.includes(key);
          const isActive = selectedKey === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setSelectedKey(key)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer transition-all ${
                isActive
                  ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {getIcon(key)}
              <span>{TERM_LABELS[key]}</span>
              {isDirty && (
                <span
                  className={`w-2 h-2 rounded-full ${
                    isActive ? "bg-amber-300" : "bg-amber-500"
                  }`}
                  title="有未發布的修改"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Editor or Preview Card */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-5">
        {isPreview ? (
          <article className="space-y-6 max-w-3xl">
            <header className="border-b border-slate-100 pb-4">
              <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                {activeDoc.title}
              </h3>
              <p className="text-xs text-slate-400 font-mono mt-1">
                預覽版本：v{requireReconsent ? (termsConfig?.version || 1) + 1 : termsConfig?.version || 1}
              </p>
            </header>
            {activeDoc.intro && (
              <p className="text-sm text-slate-600 whitespace-pre-line leading-relaxed">
                {activeDoc.intro}
              </p>
            )}
            {activeDoc.sections.map((s, i) => (
              <section key={i} className="space-y-2">
                <h4 className="text-base font-bold text-slate-900 border-l-4 border-emerald-500 pl-3">
                  {s.title}
                </h4>
                <p className="text-sm text-slate-600 whitespace-pre-line leading-relaxed">
                  {s.body}
                </p>
              </section>
            ))}
            {activeDoc.footerNote && (
              <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl text-center text-xs font-semibold text-slate-700 whitespace-pre-line">
                {activeDoc.footerNote}
              </div>
            )}
          </article>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-bold text-slate-700">
                正在編輯：{TERM_LABELS[selectedKey]}
                {modifiedKeys.includes(selectedKey) && (
                  <span className="ml-2 text-amber-600 font-semibold">（已修改，尚未發布）</span>
                )}
              </span>
              {modifiedKeys.includes(selectedKey) && (
                <button
                  type="button"
                  onClick={resetCurrentDoc}
                  className="text-xs text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>還原此份修改</span>
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">文件標題</label>
              <input
                type="text"
                value={activeDoc.title}
                onChange={(e) => updateActiveDoc({ title: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-400"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">前言說明</label>
              <textarea
                rows={3}
                value={activeDoc.intro}
                onChange={(e) => updateActiveDoc({ intro: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-400 resize-y"
              />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700">
                  條款章節 ({activeDoc.sections.length})
                </label>
                <button
                  type="button"
                  onClick={addSection}
                  className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1.5 rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>新增章節</span>
                </button>
              </div>

              {activeDoc.sections.map((sec, idx) => (
                <div
                  key={`${selectedKey}-sec-${idx}`}
                  className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={sec.title}
                      onChange={(e) => updateSection(idx, "title", e.target.value)}
                      placeholder="章節標題"
                      className="flex-1 px-3 py-1.5 text-xs sm:text-sm font-bold bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-400"
                    />
                    <button
                      type="button"
                      onClick={() => removeSection(idx)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                      title="刪除此章節"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    value={sec.body}
                    onChange={(e) => updateSection(idx, "body", e.target.value)}
                    placeholder="章節內容（可使用 • 條列與換行）"
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-400 resize-y leading-relaxed"
                  />
                </div>
              ))}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">底部備註</label>
              <input
                type="text"
                value={activeDoc.footerNote || ""}
                onChange={(e) => updateActiveDoc({ footerNote: e.target.value })}
                className="w-full px-3.5 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-400"
              />
            </div>
          </div>
        )}
      </div>

      {/* Publish & Notification Controls */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
        <h3 className="text-sm font-black text-slate-900">發布設定與會員通知</h3>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700">
            更新摘要說明（將顯示於會員彈窗與通知信）
          </label>
          <textarea
            rows={2}
            value={changeSummary}
            onChange={(e) => setChangeSummary(e.target.value)}
            placeholder="例如：更新私訊隱私保護條款與帳戶刪除資料處理說明。"
            className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-400 resize-y"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer hover:bg-slate-50">
            <input
              type="checkbox"
              checked={requireReconsent}
              onChange={(e) => setRequireReconsent(e.target.checked)}
              className="mt-0.5 accent-emerald-600"
            />
            <span className="text-xs text-slate-700 leading-snug">
              <strong className="flex items-center gap-1 text-slate-900">
                <ShieldAlert className="w-3.5 h-3.5 text-emerald-600" />
                要求重新同意
              </strong>
              會員進站時跳出彈窗；不接受將引導刪除帳戶。
            </span>
          </label>

          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer hover:bg-slate-50">
            <input
              type="checkbox"
              checked={sendGmail}
              onChange={(e) => setSendGmail(e.target.checked)}
              className="mt-0.5 accent-emerald-600"
            />
            <span className="text-xs text-slate-700 leading-snug">
              <strong className="flex items-center gap-1 text-slate-900">
                <Mail className="w-3.5 h-3.5 text-emerald-600" />
                寄送 Email 通知
              </strong>
              透過後台 SMTP 寄給 {validMemberRecipients.length} 位會員信箱。
            </span>
          </label>

          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer hover:bg-slate-50">
            <input
              type="checkbox"
              checked={sendInAppNotif}
              onChange={(e) => setSendInAppNotif(e.target.checked)}
              className="mt-0.5 accent-emerald-600"
            />
            <span className="text-xs text-slate-700 leading-snug">
              <strong className="flex items-center gap-1 text-slate-900">
                <Bell className="w-3.5 h-3.5 text-emerald-600" />
                站內系統公告
              </strong>
              同步在所有會員的通知中心留存紀錄。
            </span>
          </label>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <p className="text-xs text-slate-500">
            {modifiedKeys.length > 0
              ? `本次將發布：${modifiedKeys.map((k) => TERM_LABELS[k]).join("、")}`
              : `目前無偵測到內容變更；若仍按發布，將針對「${TERM_LABELS[selectedKey]}」發送更新通知。`}
          </p>

          <button
            type="button"
            disabled={isPublishing}
            onClick={() => {
              void handlePublish();
            }}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm shrink-0"
          >
            <Send className="w-4 h-4" />
            <span>
              {isPublishing
                ? sendGmail
                  ? "發布並寄送通知信中..."
                  : "發布中..."
                : sendGmail
                ? "發布條款並寄送 Email 通知"
                : "發布條款更新"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
