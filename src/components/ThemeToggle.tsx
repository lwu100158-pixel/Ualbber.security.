import React, { useEffect, useState } from "react";
import { Sun, Moon, Monitor } from "lucide-react";
import { ThemeMode, getThemeMode, setThemeMode, subscribeTheme } from "../lib/theme";

const THEME_OPTIONS: {
  id: ThemeMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "system", label: "跟隨系統", icon: Monitor },
  { id: "light", label: "淺色模式", icon: Sun },
  { id: "dark", label: "深色模式", icon: Moon },
];

export const SettingsThemeSelector: React.FC = () => {
  const [mode, setMode] = useState<ThemeMode>(() => getThemeMode());

  useEffect(() => {
    return subscribeTheme((nextMode) => setMode(nextMode));
  }, []);

  return (
    <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-bold text-slate-800">外觀主題</p>
          <p className="text-xs text-slate-500 mt-0.5">
            可選擇跟隨系統自動切換，或手動固定淺色／深色模式
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {THEME_OPTIONS.map(({ id, label, icon: Icon }) => {
          const active = mode === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setThemeMode(id)}
              className={`py-2.5 px-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                active
                  ? "bg-emerald-600 text-white border-emerald-500 shadow-xs"
                  : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
