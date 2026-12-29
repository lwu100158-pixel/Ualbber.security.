import React from "react";

interface UalbberLogoProps {
  className?: string;
  size?: "sm" | "md" | "lg" | "xl" | "2xl";
  light?: boolean;
}

// Red Origami Paper Plane SVG Component
export const RedPaperPlane: React.FC<{ className?: string; size?: number }> = ({
  className = "",
  size = 24,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 100 100"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`inline-block drop-shadow-sm ${className}`}
  >
    <path d="M92 12 L8 50 L48 62 L92 12 Z" fill="#FF1E27" />
    <path d="M92 12 L48 62 L66 88 L92 12 Z" fill="#D90416" />
    <path d="M48 62 L66 88 L60 60 Z" fill="#9E000C" />
    <path d="M92 12 L48 62" stroke="#FF6B72" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);

export const UalbberLogo: React.FC<UalbberLogoProps> = ({
  className = "",
  size = "md",
  light = false,
}) => {
  const sizeMap = {
    sm: { textBber: "text-[10px]", textUal: "text-lg", gap: "-space-y-0.5" },
    md: { textBber: "text-[13px]", textUal: "text-2xl", gap: "-space-y-1" },
    lg: { textBber: "text-[18px]", textUal: "text-4xl", gap: "-space-y-1.5" },
    xl: { textBber: "text-[28px]", textUal: "text-6xl", gap: "-space-y-2" },
    "2xl": { textBber: "text-[38px]", textUal: "text-8xl", gap: "-space-y-3" },
  };

  const current = sizeMap[size] || sizeMap.md;
  const textColor = light ? "text-white" : "text-slate-900";

  return (
    <div
      className={`inline-flex items-center select-none transition-transform hover:scale-105 active:scale-95 ${className}`}
      title="ualbber"
    >
      <div className={`flex flex-col items-start leading-none ${current.gap} ${textColor}`}>
        <span
          className={`font-normal tracking-[0.25em] ${current.textBber} leading-none pl-0.5`}
          style={{ fontFamily: "system-ui, -apple-system, sans-serif" }}
        >
          bber
        </span>
        <span
          className={`font-black tracking-tighter ${current.textUal} leading-none`}
          style={{ fontFamily: "system-ui, -apple-system, sans-serif", fontWeight: 900 }}
        >
          UAL
        </span>
      </div>
    </div>
  );
};

export const HappiLogo = UalbberLogo;
export const LifeoraLogo = UalbberLogo;




