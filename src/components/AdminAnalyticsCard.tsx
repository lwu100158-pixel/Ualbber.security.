import React, { useMemo, useState } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { TrendingUp, Activity, Users, MessageSquare } from "lucide-react";
import { Comment, Post, User } from "../types";
import { checkIsGuest } from "../utils";

type RangeDays = 7 | 14 | 30;

interface AdminAnalyticsCardProps {
  allUsers: User[];
  posts: Post[];
  comments?: Comment[];
}

interface DailyPoint {
  dateKey: string;
  label: string;
  totalUsers: number;
  newUsers: number;
  posts: number;
  comments: number;
  activeUsers: number;
}

const toLocalDayKey = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const toShortLabel = (date: Date): string =>
  `${date.getMonth() + 1}/${date.getDate()}`;

const safeParseDate = (value?: string | null): Date | null => {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

const CustomTooltip = ({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string }>;
  label?: string;
}) => {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="bg-white/95 backdrop-blur-sm border border-slate-200 rounded-xl shadow-lg px-3.5 py-2.5 text-xs space-y-1.5">
      <p className="font-bold text-slate-900 border-b border-slate-100 pb-1">
        {label}
      </p>
      {payload.map((entry, idx) => (
        <div key={`${entry.name}-${idx}`} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-600">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: entry.color || "#10b981" }}
            />
            {entry.name}
          </span>
          <span className="font-bold text-slate-900 tabular-nums">
            {entry.value ?? 0}
          </span>
        </div>
      ))}
    </div>
  );
};

export const AdminAnalyticsCard: React.FC<AdminAnalyticsCardProps> = ({
  allUsers,
  posts,
  comments = [],
}) => {
  const [rangeDays, setRangeDays] = useState<RangeDays>(14);

  const { series, summary } = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startDate = new Date(todayStart);
    startDate.setDate(todayStart.getDate() - (rangeDays - 1));
    const startKey = toLocalDayKey(startDate);

    // Filter out AI bot and guest placeholders
    const realUsers = (allUsers || []).filter(
      (u) =>
        u &&
        !checkIsGuest(u) &&
        u.id !== "ualbber_ai_bot" &&
        u.id !== "ualbber.ai"
    );

    const newUsersByDay = new Map<string, number>();
    const postsByDay = new Map<string, number>();
    const commentsByDay = new Map<string, number>();
    const activeSetByDay = new Map<string, Set<string>>();

    const markActive = (dayKey: string, actorId: string) => {
      if (!actorId) return;
      let s = activeSetByDay.get(dayKey);
      if (!s) {
        s = new Set<string>();
        activeSetByDay.set(dayKey, s);
      }
      s.add(actorId);
    };

    let usersBeforeRange = 0;
    let undatedUsers = 0;
    const userIdByHandle = new Map<string, string>();

    for (const u of realUsers) {
      if (u.username) {
        const cleanU = u.username.replace(/^@+/, "").trim().toLowerCase();
        if (cleanU) {
          userIdByHandle.set(cleanU, u.id);
          userIdByHandle.set(`@${cleanU}`, u.id);
        }
      }
      if (u.name) {
        userIdByHandle.set(u.name.trim().toLowerCase(), u.id);
      }

      const regDate = safeParseDate(u.registeredAt);
      if (!regDate) {
        undatedUsers += 1;
      } else {
        const key = toLocalDayKey(regDate);
        if (key < startKey) {
          usersBeforeRange += 1;
        } else {
          newUsersByDay.set(key, (newUsersByDay.get(key) || 0) + 1);
          markActive(key, u.id);
        }
      }

      if (Array.isArray(u.securitySessions)) {
        for (const sess of u.securitySessions) {
          const lastActive = safeParseDate(sess?.lastActiveAt);
          if (lastActive) {
            const key = toLocalDayKey(lastActive);
            if (key >= startKey) {
              markActive(key, u.id);
            }
          }
        }
      }
    }

    for (const p of posts || []) {
      const d = safeParseDate(p?.createdAt);
      if (!d) continue;
      const key = toLocalDayKey(d);
      if (key < startKey) continue;
      postsByDay.set(key, (postsByDay.get(key) || 0) + 1);
      if (p.authorId) {
        markActive(key, p.authorId);
      }
    }

    for (const c of comments || []) {
      const d = safeParseDate(c?.createdAt);
      if (!d) continue;
      const key = toLocalDayKey(d);
      if (key < startKey) continue;
      commentsByDay.set(key, (commentsByDay.get(key) || 0) + 1);
      const rawHandle = (c.authorHandle || "").trim().toLowerCase();
      const rawName = (c.authorName || "").trim().toLowerCase();
      if (
        rawHandle &&
        rawHandle !== "@ualbber.ai" &&
        rawHandle !== "ualbber.ai"
      ) {
        const cleanH = rawHandle.replace(/^@+/, "");
        const resolvedId =
          userIdByHandle.get(rawHandle) ||
          userIdByHandle.get(cleanH) ||
          userIdByHandle.get(rawName) ||
          `comment_${cleanH}`;
        markActive(key, resolvedId);
      }
    }

    const points: DailyPoint[] = [];
    let runningTotal = usersBeforeRange + undatedUsers;
    let periodNewUsers = 0;
    let periodPosts = 0;
    let periodComments = 0;
    let peakActiveUsers = 0;

    for (let i = 0; i < rangeDays; i++) {
      const day = new Date(startDate);
      day.setDate(startDate.getDate() + i);
      const key = toLocalDayKey(day);

      const newU = newUsersByDay.get(key) || 0;
      const pCount = postsByDay.get(key) || 0;
      const cCount = commentsByDay.get(key) || 0;
      const activeCount = activeSetByDay.get(key)?.size || 0;

      runningTotal += newU;
      periodNewUsers += newU;
      periodPosts += pCount;
      periodComments += cCount;
      if (activeCount > peakActiveUsers) {
        peakActiveUsers = activeCount;
      }

      points.push({
        dateKey: key,
        label: toShortLabel(day),
        totalUsers: runningTotal,
        newUsers: newU,
        posts: pCount,
        comments: cCount,
        activeUsers: activeCount,
      });
    }

    return {
      series: points,
      summary: {
        totalUsers: runningTotal,
        periodNewUsers,
        avgNewUsers: (periodNewUsers / rangeDays).toFixed(1),
        periodPosts,
        periodComments,
        peakActiveUsers,
      },
    };
  }, [allUsers, posts, comments, rangeDays]);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 sm:p-6 space-y-6">
      {/* Card Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black text-slate-900">
              使用者成長與每日活躍互動趨勢
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              依據實際註冊時間、登入紀錄、貼文與留言數據即時統計
            </p>
          </div>
        </div>

        {/* Range Switcher */}
        <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl self-start sm:self-auto shrink-0">
          {([7, 14, 30] as RangeDays[]).map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setRangeDays(days)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                rangeDays === days
                  ? "bg-white text-emerald-700 shadow-xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              近 {days} 天
            </button>
          ))}
        </div>
      </div>

      {/* Quick Period Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-emerald-50/70 border border-emerald-100 px-3.5 py-2.5">
          <span className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
            <Users className="w-3.5 h-3.5" />
            期間新增用戶
          </span>
          <p className="text-xl font-black text-emerald-900 tabular-nums mt-0.5">
            +{summary.periodNewUsers}
          </p>
          <span className="text-[10px] text-emerald-700/80">
            日均 {summary.avgNewUsers} 人
          </span>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3.5 py-2.5">
          <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
            <Activity className="w-3.5 h-3.5" />
            單日活躍峰值
          </span>
          <p className="text-xl font-black text-slate-900 tabular-nums mt-0.5">
            {summary.peakActiveUsers}
          </p>
          <span className="text-[10px] text-slate-500">
            不重複活躍指標
          </span>
        </div>

        <div className="rounded-xl bg-indigo-50/70 border border-indigo-100 px-3.5 py-2.5">
          <span className="text-[11px] font-bold text-indigo-700">
            期間新增貼文
          </span>
          <p className="text-xl font-black text-indigo-900 tabular-nums mt-0.5">
            {summary.periodPosts}
          </p>
          <span className="text-[10px] text-indigo-700/80">
            近 {rangeDays} 天累計
          </span>
        </div>

        <div className="rounded-xl bg-amber-50/70 border border-amber-100 px-3.5 py-2.5">
          <span className="text-[11px] font-bold text-amber-700 flex items-center gap-1">
            <MessageSquare className="w-3.5 h-3.5" />
            期間新增留言
          </span>
          <p className="text-xl font-black text-amber-900 tabular-nums mt-0.5">
            {summary.periodComments}
          </p>
          <span className="text-[10px] text-amber-700/80">
            近 {rangeDays} 天累計
          </span>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* User Growth Chart */}
        <div className="rounded-2xl border border-slate-100 bg-slate-50/50 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-slate-800">
              使用者成長曲線
            </h4>
            <span className="text-[11px] text-slate-400 font-medium">
              累積用戶：{summary.totalUsers} 人
            </span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={series}
                margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="totalUsersGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="newUsersGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "#64748b", fontSize: 11 }}
                  axisLine={{ stroke: "#e2e8f0" }}
                  tickLine={false}
                  interval="preserveStartEnd"
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: "#64748b", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<CustomTooltip />} />
                <Legend
                  wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }}
                  iconType="circle"
                />
                <Area
                  type="monotone"
                  dataKey="totalUsers"
                  name="累積總用戶"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  fill="url(#totalUsersGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="newUsers"
                  name="每日新增"
                  stroke="#0ea5e9"
                  strokeWidth={2}
                  fill="url(#newUsersGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Daily Active Engagement Chart */}
        <div className="rounded-2xl border border-slate-100 bg-slate-50/50 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-slate-800">
              每日活躍與互動量
            </h4>
            <span className="text-[11px] text-slate-400 font-medium">
              貼文＋留言＋活躍人數
            </span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={series}
                margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "#64748b", fontSize: 11 }}
                  axisLine={{ stroke: "#e2e8f0" }}
                  tickLine={false}
                  interval="preserveStartEnd"
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: "#64748b", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<CustomTooltip />} />
                <Legend
                  wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }}
                  iconType="circle"
                />
                <Bar
                  dataKey="posts"
                  name="貼文數"
                  fill="#6366f1"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={20}
                />
                <Bar
                  dataKey="comments"
                  name="留言數"
                  fill="#f59e0b"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={20}
                />
                <Line
                  type="monotone"
                  dataKey="activeUsers"
                  name="活躍用戶數"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: "#10b981" }}
                  activeDot={{ r: 5 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
