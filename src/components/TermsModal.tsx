import React, { useState } from "react";
import { X, ShieldCheck, FileText, Lock, Users, CheckCircle, Info } from "lucide-react";
import { TermKey, TermsConfig } from "../types";
import { formatTermDate, loadCachedTermsConfig, TERM_LABELS } from "../lib/termsDefaults";

export type TermTab = TermKey;

interface TermsModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTab?: TermTab;
  onAcceptAll?: () => void;
  termsConfig?: TermsConfig | null;
}

export const TermsModal: React.FC<TermsModalProps> = ({
  isOpen,
  onClose,
  defaultTab = "about",
  onAcceptAll,
  termsConfig,
}) => {
  const [activeTab, setActiveTab] = useState<TermTab>(defaultTab);

  React.useEffect(() => {
    if (isOpen && defaultTab) {
      setActiveTab(defaultTab);
    }
  }, [isOpen, defaultTab]);

  if (!isOpen) return null;

  const resolvedConfig = termsConfig || loadCachedTermsConfig();
  const activeDoc = resolvedConfig.documents[activeTab];

  const tabIcon = (tab: TermTab) => {
    if (tab === "about") return <Info className="w-4 h-4 opacity-70" />;
    if (tab === "privacy") return <Lock className="w-4 h-4 opacity-70" />;
    if (tab === "disclaimer") return <FileText className="w-4 h-4 opacity-70" />;
    return <Users className="w-4 h-4 opacity-70" />;
  };

  return (
    <div className="fixed inset-0 z-[130] bg-white text-slate-900 flex flex-col w-screen h-screen overflow-hidden animate-fadeIn">
      {/* Top Header Bar */}
      <header className="bg-white border-b border-slate-100 px-6 sm:px-10 py-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
              ualbber 平台資訊與社群規範
            </h2>
            <p className="text-xs text-slate-400">
              關於我們、隱私權政策、免責條款與社群守則（版本 v{resolvedConfig.version}）
            </p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="p-2 text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded-full transition-colors cursor-pointer"
          title="關閉"
        >
          <X className="w-5 h-5" />
        </button>
      </header>

      {/* Clean Tab Bar */}
      <nav className="bg-white border-b border-slate-100 px-6 sm:px-10 flex items-center gap-6 overflow-x-auto shrink-0 no-scrollbar">
        {(["about", "privacy", "disclaimer", "guidelines"] as TermTab[]).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`py-3.5 font-semibold text-xs sm:text-sm border-b-2 transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === tab
                ? "border-emerald-600 text-emerald-700 font-bold"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {tabIcon(tab)}
            <span>{TERM_LABELS[tab]}</span>
          </button>
        ))}
      </nav>

      {/* Full-screen Reading Canvas */}
      <div className="flex-1 overflow-y-auto bg-white px-6 sm:px-12 py-8 text-slate-700 leading-relaxed font-sans max-w-4xl mx-auto w-full">
        <article className="space-y-8 text-sm sm:text-base animate-fadeIn pb-12">
          <header className="border-b border-slate-100 pb-5">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mb-2">
              {activeDoc.title}
            </h1>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 font-mono">
              <span>最後更新日期：{formatTermDate(activeDoc.updatedAt)}</span>
              <span>·</span>
              <span>文件版本 v{activeDoc.version}</span>
            </div>
            {activeDoc.changeSummary && (
              <div className="mt-4 bg-emerald-50 border border-emerald-200/80 rounded-xl px-4 py-3 text-xs sm:text-sm text-emerald-900">
                <span className="font-bold">本次更新摘要：</span>
                <span>{activeDoc.changeSummary}</span>
              </div>
            )}
          </header>

          {activeDoc.intro && (
            <div className="text-slate-600 leading-relaxed text-base whitespace-pre-line">
              {activeDoc.intro}
            </div>
          )}

          {activeDoc.sections.map((section, idx) => (
            <section key={`${activeTab}-${idx}`} className="space-y-3">
              <h3 className="text-lg font-bold text-slate-900 border-l-4 border-emerald-500 pl-3">
                {section.title}
              </h3>
              <div className="text-slate-600 leading-relaxed whitespace-pre-line">
                {section.body}
              </div>
            </section>
          ))}

          {activeTab === "about" && (
            <section className="space-y-3 bg-slate-50 p-5 rounded-2xl border border-slate-100">
              <h3 className="text-base font-bold text-slate-900">快速查閱其他規範</h3>
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <button
                  type="button"
                  onClick={() => setActiveTab("privacy")}
                  className="text-emerald-700 font-bold hover:underline cursor-pointer flex items-center gap-1.5 bg-white px-3 py-1.5 rounded-lg border border-slate-200"
                >
                  <Lock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>隱私權政策</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("disclaimer")}
                  className="text-emerald-700 font-bold hover:underline cursor-pointer flex items-center gap-1.5 bg-white px-3 py-1.5 rounded-lg border border-slate-200"
                >
                  <FileText className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>服務條款暨免責聲明</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("guidelines")}
                  className="text-emerald-700 font-bold hover:underline cursor-pointer flex items-center gap-1.5 bg-white px-3 py-1.5 rounded-lg border border-slate-200"
                >
                  <Users className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>社群守則</span>
                </button>
              </div>
            </section>
          )}

          {activeDoc.footerNote && (
            <div className="p-4 bg-slate-50 border border-slate-100 rounded-xl text-center text-slate-700 text-sm font-semibold whitespace-pre-line">
              {activeDoc.footerNote}
            </div>
          )}
        </article>
      </div>

      {/* Clean Fixed Action Bottom Bar */}
      <footer className="bg-white border-t border-slate-100 px-6 sm:px-10 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
        {onAcceptAll ? (
          <p className="text-xs text-slate-400 text-center sm:text-left">
            點擊下方「我已完整閱讀並同意條款」將確認您同意上述包含適齡貼文分級與免責內容。
          </p>
        ) : (
          <p className="text-xs text-slate-400 text-center sm:text-left">
            ualbber 平台政策與社群規範說明
          </p>
        )}

        <div className="flex items-center gap-3 w-full sm:w-auto">
          {onAcceptAll && (
            <button
              onClick={() => {
                onAcceptAll();
                onClose();
              }}
              className="flex-1 sm:flex-initial px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              <CheckCircle className="w-4 h-4" />
              <span>我已完整閱讀並同意條款</span>
            </button>
          )}

          <button
            onClick={onClose}
            className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 font-medium text-sm rounded-xl transition-colors cursor-pointer"
          >
            關閉視窗
          </button>
        </div>
      </footer>
    </div>
  );
};
