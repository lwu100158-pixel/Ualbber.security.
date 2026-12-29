import React from "react";
import { Sparkles } from "lucide-react";

interface LoadingSpinnerProps {
  fullScreen?: boolean;
  message?: string;
}

export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({
  fullScreen = false,
  message = "ualbber 社群資料讀取與同步中...",
}) => {
  const content = (
    <div className="flex flex-col items-center justify-center p-6 text-center space-y-3.5 animate-fadeIn">
      {/* 16. 八角花瓣亮燈盤 */}
      <div className="relative w-10 h-10 animate-spin" style={{ animationDuration: "1s" }}>
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg, index) => (
          <span
            key={deg}
            className="absolute w-2.5 h-2.5 rounded-full bg-emerald-600"
            style={{
              top: `${50 - 38 * Math.cos((deg * Math.PI) / 180)}%`,
              left: `${50 + 38 * Math.sin((deg * Math.PI) / 180)}%`,
              transform: "translate(-50%, -50%)",
              opacity: 0.2 + (index / 8) * 0.8,
            }}
          />
        ))}
      </div>

      <div className="space-y-1">
        <p className="text-xs font-bold text-slate-700 tracking-wide flex items-center justify-center gap-1.5">
          <span>{message}</span>
          <Sparkles className="w-3.5 h-3.5 text-emerald-500 fill-emerald-500" />
        </p>
        <p className="text-[10px] text-slate-400 font-medium">請稍候，ualbber 正為您載入最新內容...</p>
      </div>
    </div>
  );

  if (fullScreen) {
    return (
      <div className="fixed inset-0 z-50 bg-white/90 backdrop-blur-md flex items-center justify-center">
        {content}
      </div>
    );
  }

  return content;
};
