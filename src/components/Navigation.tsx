import React from "react";
import {
  Home,
  Search,
  Building2,
  Bell,
  User as UserIcon,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { ActiveTab } from "../types";

interface NavigationProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  unreadNotificationsCount: number;
  isAdmin?: boolean;
  membershipEnabled?: boolean;
}

export const Navigation: React.FC<NavigationProps> = ({
  activeTab,
  onTabChange,
  unreadNotificationsCount,
  isAdmin = false,
  membershipEnabled = false,
}) => {
  const tabs: Array<{
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: "home", label: "首頁", icon: Home },
    { id: "explore", label: "搜尋", icon: Search },
    { id: "pages", label: "粉專", icon: Building2 },
    {
      id: "notifications",
      label: "通知",
      icon: Bell,
      badge: unreadNotificationsCount,
    },
    ...(membershipEnabled ? [{ id: "plan" as ActiveTab, label: "Plus", icon: Sparkles }] : []),
    { id: "profile", label: "個人", icon: UserIcon },
    ...(isAdmin ? [{ id: "admin" as ActiveTab, label: "後台", icon: ShieldCheck }] : []),
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-emerald-100 shadow-lg px-1.5 py-2 md:hidden">
      <div className="max-w-xl mx-auto flex items-center justify-around gap-0.5">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => onTabChange(tab.id)}
              className={`flex-1 min-w-0 flex flex-col items-center justify-center py-1 rounded-2xl transition-all relative cursor-pointer ${
                isActive
                  ? "text-emerald-600 font-bold bg-emerald-50/80"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <Icon className={`w-5 h-5 shrink-0 ${isActive ? "stroke-[2.5]" : "stroke-2"}`} />
              <span className="text-[10px] mt-0.5 whitespace-nowrap leading-tight">
                {tab.label}
              </span>

              {tab.badge && tab.badge > 0 ? (
                <span className="absolute top-1 right-2.5 w-2 h-2 bg-emerald-500 rounded-full ring-2 ring-white" />
              ) : null}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
