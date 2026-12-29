import React from "react";
import { ShieldCheck, Lock, FileText, Users, Info, HelpCircle } from "lucide-react";
import { TermTab } from "./TermsModal";

interface LegalFooterProps {
  onOpenTerms?: (tab: TermTab) => void;
  onOpenHelp?: () => void;
}

export const LegalFooter: React.FC<LegalFooterProps> = ({ onOpenTerms, onOpenHelp }) => {
  return (
    <footer className="mt-8 pt-6 pb-6 border-t border-slate-200/60 text-center space-y-3">
      <div className="flex items-center justify-center gap-1.5 text-slate-400 text-xs font-bold">
        <ShieldCheck className="w-4 h-4 text-emerald-500" />
        <span>ualbber 平台資訊與社群規範</span>
      </div>
      <div className="flex items-center justify-center flex-wrap gap-x-4 gap-y-2 text-xs text-slate-600">
        {onOpenHelp && (
          <>
            <button
              type="button"
              onClick={onOpenHelp}
              className="hover:text-emerald-600 underline underline-offset-4 decoration-slate-300 hover:decoration-emerald-500 transition-colors cursor-pointer flex items-center gap-1 font-semibold"
            >
              <HelpCircle className="w-3.5 h-3.5 text-emerald-500" />
              <span>幫助中心</span>
            </button>
            <span className="text-slate-300 font-light">|</span>
          </>
        )}
        <button
          type="button"
          onClick={() => onOpenTerms?.("about")}
          className="hover:text-emerald-600 underline underline-offset-4 decoration-slate-300 hover:decoration-emerald-500 transition-colors cursor-pointer flex items-center gap-1 font-semibold"
        >
          <Info className="w-3.5 h-3.5 text-slate-400" />
          <span>關於我們</span>
        </button>
        <span className="text-slate-300 font-light">|</span>
        <button
          type="button"
          onClick={() => onOpenTerms?.("guidelines")}
          className="hover:text-emerald-600 underline underline-offset-4 decoration-slate-300 hover:decoration-emerald-500 transition-colors cursor-pointer flex items-center gap-1 font-semibold"
        >
          <Users className="w-3.5 h-3.5 text-slate-400" />
          <span>社群守則</span>
        </button>
        <span className="text-slate-300 font-light">|</span>
        <button
          type="button"
          onClick={() => onOpenTerms?.("privacy")}
          className="hover:text-emerald-600 underline underline-offset-4 decoration-slate-300 hover:decoration-emerald-500 transition-colors cursor-pointer flex items-center gap-1 font-semibold"
        >
          <Lock className="w-3.5 h-3.5 text-slate-400" />
          <span>隱私權條款</span>
        </button>
        <span className="text-slate-300 font-light">|</span>
        <button
          type="button"
          onClick={() => onOpenTerms?.("disclaimer")}
          className="hover:text-emerald-600 underline underline-offset-4 decoration-slate-300 hover:decoration-emerald-500 transition-colors cursor-pointer flex items-center gap-1 font-semibold"
        >
          <FileText className="w-3.5 h-3.5 text-slate-400" />
          <span>免責條款</span>
        </button>
      </div>
      <p className="text-[11px] text-slate-400 font-normal">
        © {new Date().getFullYear()} ualbber. All rights reserved.
      </p>
    </footer>
  );
};
