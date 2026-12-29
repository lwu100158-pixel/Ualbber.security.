import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Megaphone, Palette, Send, Settings } from "lucide-react";
import { ChatTheme } from "../types";
import { DEFAULT_THEMES } from "../lib/chatThemeTemplates";

type ChatAnimPhase =
  | "idle"
  | "ready"
  | "msg1"
  | "msg2"
  | "cursor_to_gear"
  | "gear_click"
  | "templates_open"
  | "cursor_to_template"
  | "template_click"
  | "templates_close"
  | "light_sweep"
  | "hold_transformed"
  | "slide_cycle";

const BASE_THEME: ChatTheme = DEFAULT_THEMES[0]; // 經典薄荷（預設未套用自訂風格）
const TARGET_THEME: ChatTheme =
  DEFAULT_THEMES.find((t) => t.id === "dark-night") || DEFAULT_THEMES[1]; // 暗夜星空

const EXTRA_SHOWCASE_THEMES: ChatTheme[] = [
  {
    id: "twilight-iris",
    name: "暮光紫韻",
    senderBubbleBg: "#8b5cf6",
    senderTextColor: "#ffffff",
    receiverBubbleBg: "#f5f3ff",
    receiverTextColor: "#4c1d95",
    backgroundColor: "#faf5ff",
    sendButtonBg: "#8b5cf6",
    sendButtonIconColor: "#ffffff",
    headerBg: "#ede9fe",
    headerTextColor: "#5b21b6",
    inputAreaBg: "#ede9fe",
    inputFieldBg: "#ffffff",
    inputPlaceholderColor: "#8b5cf6",
  },
  {
    id: "cocoa-latte",
    name: "可可拿鐵",
    senderBubbleBg: "#9a6b4c",
    senderTextColor: "#ffffff",
    receiverBubbleBg: "#fefaf6",
    receiverTextColor: "#4a3222",
    backgroundColor: "#f7efe6",
    sendButtonBg: "#9a6b4c",
    sendButtonIconColor: "#ffffff",
    headerBg: "#efe2d3",
    headerTextColor: "#4a3222",
    inputAreaBg: "#efe2d3",
    inputFieldBg: "#ffffff",
    inputPlaceholderColor: "#9a6b4c",
  },
  {
    id: "coral-sunset",
    name: "珊瑚夕陽",
    senderBubbleBg: "#f97316",
    senderTextColor: "#ffffff",
    receiverBubbleBg: "#fff7ed",
    receiverTextColor: "#7c2d12",
    backgroundColor: "#ffedd5",
    sendButtonBg: "#f97316",
    sendButtonIconColor: "#ffffff",
    headerBg: "#fed7aa",
    headerTextColor: "#9a3412",
    inputAreaBg: "#fed7aa",
    inputFieldBg: "#ffffff",
    inputPlaceholderColor: "#ea580c",
  },
];

// 9 張豐富模板，讓「大量模板」跳出畫面飽和有層次
const TEMPLATE_GALLERY: ChatTheme[] = [
  DEFAULT_THEMES[0], // 經典薄荷
  DEFAULT_THEMES[1], // 暗夜星空 (第 2 張，位於第一排中央偏左，游標落點極精準)
  DEFAULT_THEMES[2], // 櫻花浪漫
  DEFAULT_THEMES[3], // 日系抹茶
  DEFAULT_THEMES[4], // 溫暖日光
  DEFAULT_THEMES[5], // 湛藍海洋
  ...EXTRA_SHOWCASE_THEMES,
];

interface ChatWindowSurfaceProps {
  theme: ChatTheme;
  showMsg1: boolean;
  showMsg2: boolean;
  showSystemPill: boolean;
  gearActive?: boolean;
  gearHighlight?: boolean;
  isStarry?: boolean;
}

const ChatWindowSurface: React.FC<ChatWindowSurfaceProps> = ({
  theme,
  showMsg1,
  showMsg2,
  showSystemPill,
  gearActive = false,
  gearHighlight = false,
  isStarry = false,
}) => {
  const isDarkTheme = theme.id === "dark-night";

  return (
    <div
      className="w-full h-full flex flex-col overflow-hidden relative select-none"
      style={{ backgroundColor: theme.backgroundColor || "#f8fafc" }}
    >
      {/* Subtle starry shimmer only on 暗夜星空 theme */}
      {isStarry && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-60"
          style={{
            backgroundImage:
              "radial-gradient(1.5px 1.5px at 18% 24%, rgba(224,231,255,0.85), transparent), radial-gradient(1px 1px at 78% 18%, rgba(165,180,252,0.8), transparent), radial-gradient(1.5px 1.5px at 64% 62%, rgba(255,255,255,0.7), transparent), radial-gradient(1px 1px at 28% 72%, rgba(199,210,254,0.75), transparent), radial-gradient(1.5px 1.5px at 88% 48%, rgba(129,140,248,0.85), transparent), radial-gradient(1px 1px at 46% 36%, rgba(255,255,255,0.6), transparent)",
          }}
        />
      )}

      {/* Header matching ChatSystem.tsx */}
      <div
        className={`px-4 py-3 border-b flex items-center justify-between shrink-0 relative z-10 ${
          isDarkTheme ? "border-slate-700/70" : "border-slate-200/60"
        }`}
        style={{
          backgroundColor: theme.headerBg,
          color: theme.headerTextColor,
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="p-1.5 rounded-xl opacity-80">
            <ArrowLeft className="w-4 h-4" />
          </span>
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 via-teal-400 to-sky-400 flex items-center justify-center text-white font-bold text-xs shrink-0 ring-2 ring-emerald-300/60">
            品言
          </div>
          <div className="min-w-0 text-left">
            <h3 className="text-xs sm:text-sm font-bold truncate leading-tight">
              陳品言
            </h3>
            <p className="text-[10px] opacity-75 font-semibold leading-tight mt-0.5">
              @pinyan_notes
            </p>
          </div>
        </div>

        {/* 右上角齒輪設定圖示 */}
        <div className="relative shrink-0">
          <div
            className={`p-2 rounded-xl transition-all duration-200 flex items-center justify-center ${
              gearActive
                ? isDarkTheme
                  ? "bg-white/15 scale-90"
                  : "bg-emerald-500/15 text-emerald-600 scale-90"
                : gearHighlight
                ? "bg-slate-900/5"
                : ""
            }`}
          >
            <Settings
              className={`w-4.5 h-4.5 transition-transform duration-300 ${
                gearActive ? "rotate-45" : "rotate-0"
              }`}
            />
          </div>
          {gearActive && (
            <span className="pointer-events-none absolute inset-0 rounded-xl border border-emerald-400 animate-landing-ripple" />
          )}
        </div>
      </div>

      {/* Messages Feed */}
      <div className="flex-1 px-4 py-4 space-y-3 overflow-hidden relative z-10 flex flex-col">
        <div className="flex justify-center">
          <span
            className={`px-2.5 py-0.5 rounded-full text-[10px] font-medium ${
              isDarkTheme
                ? "bg-white/10 text-slate-300"
                : "bg-slate-200/70 text-slate-500"
            }`}
          >
            今天 20:14
          </span>
        </div>

        {/* Message 1: Receiver (Left) */}
        <div
          className="flex items-end gap-2 transition-all duration-500"
          style={{
            transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
            opacity: showMsg1 ? 1 : 0,
            transform: showMsg1
              ? "translate3d(0, 0, 0) scale(1)"
              : "translate3d(-14px, 14px, 0) scale(0.95)",
          }}
        >
          <div className="w-7 h-7 rounded-full bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center text-white text-[10px] font-bold shrink-0">
            言
          </div>
          <div
            className="max-w-[78%] px-3.5 py-2.5 rounded-2xl rounded-bl-none text-xs font-medium leading-relaxed shadow-xs text-left"
            style={{
              backgroundColor: theme.receiverBubbleBg,
              color: theme.receiverTextColor,
            }}
          >
            今晚有空嗎？想去河濱走走吹吹風
            <div className="text-[9px] mt-1 text-right opacity-65">20:14</div>
          </div>
        </div>

        {/* Message 2: Sender (Right) */}
        <div
          className="flex justify-end transition-all duration-500"
          style={{
            transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
            opacity: showMsg2 ? 1 : 0,
            transform: showMsg2
              ? "translate3d(0, 0, 0) scale(1)"
              : "translate3d(14px, 14px, 0) scale(0.95)",
          }}
        >
          <div
            className="max-w-[78%] px-3.5 py-2.5 rounded-2xl rounded-br-none text-xs font-medium leading-relaxed shadow-xs text-left"
            style={{
              backgroundColor: theme.senderBubbleBg,
              color: theme.senderTextColor,
            }}
          >
            好啊！剛收完東西，順便幫聊天室換個夜晚氛圍
            <div className="text-[9px] mt-1 text-right opacity-75">20:15</div>
          </div>
        </div>

        {/* System Pill after theme switch */}
        <div
          className="flex justify-center pt-1 transition-all duration-500"
          style={{
            transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
            opacity: showSystemPill ? 1 : 0,
            transform: showSystemPill
              ? "translate3d(0, 0, 0) scale(1)"
              : "translate3d(0, 10px, 0) scale(0.94)",
          }}
        >
          <span className="px-3.5 py-1.5 bg-slate-900/75 text-white text-[10px] sm:text-[11px] font-semibold rounded-full shadow-md backdrop-blur-md border border-white/15 inline-flex items-center gap-1.5">
            <Megaphone className="w-3 h-3 text-emerald-300 shrink-0" />
            <span>你已將聊天室模板換為「暗夜星空」</span>
          </span>
        </div>
      </div>

      {/* Input Area */}
      <div
        className={`shrink-0 p-3 border-t flex items-center gap-2 relative z-10 ${
          isDarkTheme ? "border-slate-700/70" : "border-slate-200/50"
        }`}
        style={{ backgroundColor: theme.inputAreaBg }}
      >
        <div
          className="flex-1 px-3.5 py-2 rounded-xl text-xs text-left"
          style={{
            backgroundColor: theme.inputFieldBg,
            color: theme.inputPlaceholderColor || "#94a3b8",
          }}
        >
          對 陳品言 輸入訊息...
        </div>
        <div
          className="p-2 rounded-xl flex items-center justify-center shrink-0 shadow-xs"
          style={{
            backgroundColor: theme.sendButtonBg,
            color: theme.sendButtonIconColor || "#ffffff",
          }}
        >
          <Send className="w-4 h-4" />
        </div>
      </div>
    </div>
  );
};

interface CursorProps {
  xPct: number;
  yPct: number;
  visible: boolean;
  clicking: boolean;
  durationMs?: number;
}

const AnimatedCursor: React.FC<CursorProps> = ({
  xPct,
  yPct,
  visible,
  clicking,
  durationMs = 620,
}) => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute z-40 drop-shadow-[0_8px_16px_rgba(0,0,0,0.55)]"
      style={{
        left: `${xPct}%`,
        top: `${yPct}%`,
        opacity: visible ? 1 : 0,
        transform: `translate3d(-3px, -2px, 0) scale(${clicking ? 0.82 : 1})`,
        transitionProperty: "left, top, opacity, transform",
        transitionDuration: clicking ? "140ms" : `${durationMs}ms, ${durationMs}ms, 240ms, 180ms`,
        transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
      }}
    >
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
        <path
          d="M5 3L19 10.5L12.5 13L10 19.5L5 3Z"
          fill="#FFFFFF"
          stroke="#0F172A"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};

export const LandingChatShowcase: React.FC = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const windowBoxRef = useRef<HTMLDivElement>(null);

  const [hasEntered, setHasEntered] = useState(false);
  const [cycleId, setCycleId] = useState(0);
  const [phase, setPhase] = useState<ChatAnimPhase>("idle");
  const [sweepProgress, setSweepProgress] = useState(0);
  const [boxSize, setBoxSize] = useState({ width: 420, height: 480 });

  // Track exact pixel size of the chat window for sub-pixel-accurate SVG light beam alignment
  useEffect(() => {
    const el = windowBoxRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setBoxSize({ width: rect.width, height: rect.height });
      }
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Trigger animation only when section scrolls into viewport
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setHasEntered(true);
          observer.disconnect();
        }
      },
      { threshold: 0.25 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Main staged timeline + 5-second hold + vertical slide cycle
  useEffect(() => {
    if (!hasEntered) return;

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

    if (reducedMotion) {
      setSweepProgress(1);
      setPhase("hold_transformed");
      return;
    }

    const timers: number[] = [];
    setSweepProgress(0);
    setPhase("ready");

    // 1. Two people send messages back and forth (~2 exchanges)
    timers.push(window.setTimeout(() => setPhase("msg1"), 320));
    timers.push(window.setTimeout(() => setPhase("msg2"), 1250));

    // 2. Mouse moves to top-right gear icon & clicks
    timers.push(window.setTimeout(() => setPhase("cursor_to_gear"), 2150));
    timers.push(window.setTimeout(() => setPhase("gear_click"), 2880));

    // 3. Large template gallery pops up with top banner "為你的聊天室加入色彩"
    timers.push(window.setTimeout(() => setPhase("templates_open"), 3240));

    // 4. Mouse selects "暗夜星空"
    timers.push(window.setTimeout(() => setPhase("cursor_to_template"), 4200));
    timers.push(window.setTimeout(() => setPhase("template_click"), 4900));

    // 5. Template sheet closes & diagonal light sweeps from bottom-left
    timers.push(window.setTimeout(() => setPhase("templates_close"), 5280));
    timers.push(window.setTimeout(() => setPhase("light_sweep"), 5620));

    // 6. Hold transformed "暗夜星空" room for 5 seconds (6950 -> 11950)
    timers.push(window.setTimeout(() => setPhase("hold_transformed"), 6950));

    // 7. After 5 seconds: current room slides up, fresh default room slides up from bottom
    timers.push(window.setTimeout(() => setPhase("slide_cycle"), 11950));

    // 8. Loop seamlessly (reset phase & sweepProgress in same render batch as cycleId)
    timers.push(
      window.setTimeout(() => {
        setSweepProgress(0);
        setPhase("ready");
        setCycleId((c) => c + 1);
      }, 12850)
    );

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [hasEntered, cycleId]);

  // Smooth RAF-driven diagonal light sweep (0 -> 1)
  useEffect(() => {
    if (phase !== "light_sweep") {
      if (phase === "hold_transformed" || phase === "slide_cycle") {
        setSweepProgress(1);
      } else {
        setSweepProgress(0);
      }
      return;
    }

    let frameId: number;
    const durationMs = 1280;
    const startTime = performance.now();

    const tick = (now: number) => {
      const t = Math.min((now - startTime) / durationMs, 1);
      // Smooth ease-in-out quintic for cinematic beam travel
      const eased =
        t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
      setSweepProgress(eased);
      if (t < 1) {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [phase]);

  const showMsg1 =
    phase !== "idle" && phase !== "ready";
  const showMsg2 =
    phase !== "idle" && phase !== "ready" && phase !== "msg1";

  const showTemplates =
    phase === "templates_open" ||
    phase === "cursor_to_template" ||
    phase === "template_click";

  const isTemplateSelected = phase === "template_click";
  const isSweepActive = phase === "light_sweep";
  const isTransformed =
    phase === "light_sweep" ||
    phase === "hold_transformed" ||
    phase === "slide_cycle";
  const showSystemPill =
    phase === "hold_transformed" || phase === "slide_cycle";
  const isSlidingCycle = phase === "slide_cycle";

  // Cursor position across phases (percentage within the chat window frame)
  let cursorVisible = false;
  let cursorX = 72;
  let cursorY = 74;
  let cursorClicking = false;

  if (phase === "cursor_to_gear") {
    cursorVisible = true;
    cursorX = 91.5;
    cursorY = 6.2;
  } else if (phase === "gear_click") {
    cursorVisible = true;
    cursorX = 91.5;
    cursorY = 6.2;
    cursorClicking = true;
  } else if (phase === "templates_open") {
    cursorVisible = true;
    cursorX = 91.5;
    cursorY = 6.2;
  } else if (phase === "cursor_to_template") {
    cursorVisible = true;
    // Center of 2nd template card ("暗夜星空") in row 1 of the 3-column grid
    cursorX = 50;
    cursorY = 26;
  } else if (phase === "template_click") {
    cursorVisible = true;
    cursorX = 50;
    cursorY = 26;
    cursorClicking = true;
  }

  // Exact polygon clip-path & pixel beam coordinates from bottom-left (0, H) -> top-right (W, 0)
  // Parameter p sweeps from -0.05 to 2.05 along normalized diagonal d = x + (1 - y)
  const p = isSweepActive
    ? -0.05 + sweepProgress * 2.1
    : isTransformed
    ? 2.05
    : -0.05;

  const clampedP = Math.max(0, Math.min(2, p));

  const getRevealClipPath = () => {
    if (p <= 0) return "polygon(0% 100%, 0% 100%, 0% 100%)";
    if (p >= 2) return "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)";
    if (p <= 1) {
      const yLeft = (1 - p) * 100;
      const xBottom = p * 100;
      return `polygon(0% 100%, 0% ${yLeft.toFixed(2)}%, ${xBottom.toFixed(2)}% 100%)`;
    }
    const xTop = (p - 1) * 100;
    const yRight = (2 - p) * 100;
    return `polygon(0% 100%, 0% 0%, ${xTop.toFixed(2)}% 0%, 100% ${yRight.toFixed(2)}%, 100% 100%)`;
  };

  // Beam line endpoints in pixels matching clip-path front
  const W = boxSize.width;
  const H = boxSize.height;
  const x1 = clampedP <= 1 ? 0 : (clampedP - 1) * W;
  const y1 = clampedP <= 1 ? (1 - clampedP) * H : 0;
  const x2 = clampedP <= 1 ? clampedP * W : W;
  const y2 = clampedP <= 1 ? H : (2 - clampedP) * H;

  // Fade out beam cleanly at very start and end of sweep
  const beamOpacity = !isSweepActive
    ? 0
    : sweepProgress < 0.08
    ? sweepProgress / 0.08
    : sweepProgress > 0.88
    ? (1 - sweepProgress) / 0.12
    : 1;

  return (
    <section
      id="styled-chat"
      ref={sectionRef}
      className="relative scroll-mt-16 min-h-[calc(100vh-4rem)] flex flex-col justify-center bg-[#070709] text-white py-12 sm:py-16 overflow-hidden border-t border-white/[0.06]"
    >
      {/* Ambient Indigo/Emerald Glow matching dark stage */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-[520px] opacity-60"
        style={{
          background:
            "radial-gradient(58% 54% at 50% 50%, rgba(99, 102, 241, 0.18) 0%, rgba(16, 185, 129, 0.10) 45%, rgba(7, 7, 9, 0) 100%)",
        }}
      />

      <div className="relative w-full max-w-5xl mx-auto px-4 sm:px-8">
        {/* Quiet Section Label */}
        <div className="mb-4 sm:mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <p className="text-xs sm:text-sm font-medium tracking-wide text-slate-400">
              02. 有風格的聊天
            </p>
            <h2
              className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-white"
              style={{ textWrap: "balance" }}
            >
              為每一段對話，換上專屬你們的色彩。
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-400 max-w-xs">
            端對端隱私守護之外，一鍵切換聊天室氛圍，讓每次回覆都賞心悅目。
          </p>
        </div>

        {/* Cinematic Stage Viewport */}
        <div className="relative min-h-[530px] h-[min(620px,calc(100vh-11.5rem))] flex items-center justify-center rounded-3xl border border-white/[0.08] bg-gradient-to-b from-white/[0.03] to-white/[0.01] px-4 sm:px-8 py-6 overflow-hidden">
          {/* Vertical Slide Carousel Container (handles 5s exit-up & fresh-from-bottom transition) */}
          <div className="relative w-full max-w-[430px] h-[465px] sm:h-[490px]">
            {/* ACTIVE CHAT WINDOW (Slides upward on cycle end) */}
            <div
              key={cycleId}
              ref={windowBoxRef}
              className="absolute inset-0 rounded-3xl border border-white/15 shadow-[0_32px_90px_-15px_rgba(0,0,0,0.9)] overflow-hidden"
              style={{
                transform: isSlidingCycle
                  ? "translate3d(0, -118%, 0)"
                  : "translate3d(0, 0, 0)",
                opacity: isSlidingCycle ? 0 : 1,
                transition: isSlidingCycle
                  ? "transform 820ms cubic-bezier(0.16, 1, 0.3, 1), opacity 620ms ease"
                  : "none",
              }}
            >
              {/* Layer 1: Base Unstyled (經典薄荷) Chat Room */}
              <div className="absolute inset-0">
                <ChatWindowSurface
                  theme={BASE_THEME}
                  showMsg1={showMsg1}
                  showMsg2={showMsg2}
                  showSystemPill={false}
                  gearActive={phase === "gear_click"}
                  gearHighlight={phase === "cursor_to_gear"}
                />
              </div>

              {/* Layer 2: Transformed (暗夜星空) Chat Room, clipped dynamically along diagonal sweep */}
              <div
                aria-hidden="true"
                className="absolute inset-0 pointer-events-none"
                style={{
                  clipPath: getRevealClipPath(),
                  WebkitClipPath: getRevealClipPath(),
                }}
              >
                <ChatWindowSurface
                  theme={TARGET_THEME}
                  showMsg1={showMsg1}
                  showMsg2={showMsg2}
                  showSystemPill={showSystemPill}
                  isStarry={true}
                />
              </div>

              {/* Diagonal Light Beam sweeping from bottom-left corner */}
              {isSweepActive && (
                <svg
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-30 w-full h-full overflow-visible"
                  viewBox={`0 0 ${W} ${H}`}
                  style={{ opacity: beamOpacity }}
                >
                  <defs>
                    <filter
                      id={`beam-blur-${cycleId}`}
                      x="-40%"
                      y="-40%"
                      width="180%"
                      height="180%"
                    >
                      <feGaussianBlur stdDeviation="14" />
                    </filter>
                    <filter
                      id={`beam-mid-${cycleId}`}
                      x="-30%"
                      y="-30%"
                      width="160%"
                      height="160%"
                    >
                      <feGaussianBlur stdDeviation="5" />
                    </filter>
                    <linearGradient
                      id={`beam-grad-${cycleId}`}
                      x1="0%"
                      y1="100%"
                      x2="100%"
                      y2="0%"
                    >
                      <stop offset="0%" stopColor="#34d399" />
                      <stop offset="50%" stopColor="#a5f3fc" />
                      <stop offset="100%" stopColor="#818cf8" />
                    </linearGradient>
                  </defs>

                  {/* Wide glowing aura */}
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={`url(#beam-grad-${cycleId})`}
                    strokeWidth="44"
                    strokeLinecap="round"
                    opacity="0.72"
                    filter={`url(#beam-blur-${cycleId})`}
                  />

                  {/* Mid-layer luminous prism beam */}
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="#67e8f9"
                    strokeWidth="12"
                    strokeLinecap="round"
                    opacity="0.9"
                    filter={`url(#beam-mid-${cycleId})`}
                  />

                  {/* Crisp bright white-hot leading edge */}
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="#ffffff"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                </svg>
              )}

              {/* Template Picker Popup Overlay with Banner "為你的聊天室加入色彩" */}
              <div
                className={`absolute inset-0 z-20 flex flex-col bg-white/97 backdrop-blur-md transition-all duration-350 ${
                  showTemplates ? "pointer-events-auto" : "pointer-events-none"
                }`}
                style={{
                  transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
                  opacity: showTemplates ? 1 : 0,
                  transform: showTemplates
                    ? "translate3d(0, 0, 0) scale(1)"
                    : "translate3d(0, 18px, 0) scale(0.95)",
                }}
              >
                {/* Top Banner */}
                <div className="px-4 py-3 bg-gradient-to-r from-emerald-500 via-teal-500 to-indigo-500 text-white flex items-center justify-between shrink-0 shadow-xs">
                  <div className="flex items-center gap-2">
                    <Palette className="w-4 h-4 shrink-0" />
                    <span className="text-xs sm:text-sm font-bold tracking-wide">
                      為你的聊天室加入色彩
                    </span>
                  </div>
                  <span className="text-[10px] font-medium bg-white/20 px-2 py-0.5 rounded-full">
                    精選模板
                  </span>
                </div>

                {/* Abundant Template Grid (3x3) */}
                <div className="flex-1 p-3 sm:p-3.5 grid grid-cols-3 gap-2 sm:gap-2.5 overflow-hidden bg-slate-50">
                  {TEMPLATE_GALLERY.map((tpl, idx) => {
                    const isDarkCard = tpl.id === "dark-night";
                    const isHighlighted =
                      isDarkCard &&
                      (phase === "cursor_to_template" ||
                        phase === "template_click");
                    const isClicked = isDarkCard && isTemplateSelected;

                    return (
                      <div
                        key={tpl.id}
                        className={`relative rounded-xl border-2 overflow-hidden flex flex-col bg-white transition-all duration-200 ${
                          isClicked
                            ? "border-indigo-500 ring-2 ring-indigo-500/35 scale-95 shadow-md"
                            : isHighlighted
                            ? "border-indigo-400 shadow-md scale-[1.03]"
                            : "border-slate-200/80"
                        }`}
                        style={{
                          transitionDelay: showTemplates ? `${idx * 28}ms` : "0ms",
                          opacity: showTemplates ? 1 : 0,
                          transform: showTemplates
                            ? isClicked
                              ? "translate3d(0, 0, 0) scale(0.95)"
                              : isHighlighted
                              ? "translate3d(0, 0, 0) scale(1.03)"
                              : "translate3d(0, 0, 0) scale(1)"
                            : "translate3d(0, 12px, 0) scale(0.92)",
                        }}
                      >
                        {/* Mini chat preview matching ChatThemeMarketplaceModal */}
                        <div
                          className="flex-1 p-1.5 flex flex-col justify-between relative overflow-hidden"
                          style={{
                            backgroundColor: tpl.backgroundColor || "#f8fafc",
                          }}
                        >
                          <div
                            className="px-1.5 py-0.5 rounded text-[7px] font-bold flex items-center justify-between"
                            style={{
                              backgroundColor: tpl.headerBg,
                              color: tpl.headerTextColor,
                            }}
                          >
                            <span className="truncate">對話</span>
                            <span className="w-1 h-1 rounded-full bg-emerald-400" />
                          </div>

                          <div className="space-y-1 my-1">
                            <div
                              className="w-[72%] px-1.5 py-0.5 rounded text-[6.5px] leading-tight truncate text-left"
                              style={{
                                backgroundColor: tpl.receiverBubbleBg,
                                color: tpl.receiverTextColor,
                              }}
                            >
                              嗨！換個色系
                            </div>
                            <div
                              className="w-[72%] px-1.5 py-0.5 rounded text-[6.5px] leading-tight ml-auto truncate text-left"
                              style={{
                                backgroundColor: tpl.senderBubbleBg,
                                color: tpl.senderTextColor,
                              }}
                            >
                              超有氣氛
                            </div>
                          </div>

                          <div
                            className="p-0.5 rounded flex items-center gap-1"
                            style={{ backgroundColor: tpl.inputAreaBg }}
                          >
                            <div
                              className="h-1.5 flex-1 rounded-xs"
                              style={{ backgroundColor: tpl.inputFieldBg }}
                            />
                            <div
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: tpl.sendButtonBg }}
                            />
                          </div>

                          {isClicked && (
                            <span className="pointer-events-none absolute inset-0 border-2 border-indigo-400 rounded-lg animate-landing-ripple" />
                          )}
                        </div>

                        {/* Template Name Footer */}
                        <div className="px-1.5 py-1 bg-white border-t border-slate-100 flex items-center justify-between gap-1">
                          <span className="text-[10px] font-bold text-slate-700 truncate">
                            {tpl.name}
                          </span>
                          {isClicked && (
                            <Check className="w-3 h-3 text-indigo-600 shrink-0" />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Animated Mouse Cursor */}
              <AnimatedCursor
                xPct={cursorX}
                yPct={cursorY}
                visible={cursorVisible}
                clicking={cursorClicking}
                durationMs={phase === "cursor_to_template" ? 640 : 620}
              />
            </div>

            {/* INCOMING FRESH UNSTYLED CHAT ROOM (Slides up from bottom during slide_cycle) */}
            {isSlidingCycle && (
              <div
                aria-hidden="true"
                className="absolute inset-0 rounded-3xl border border-white/15 shadow-[0_32px_90px_-15px_rgba(0,0,0,0.9)] overflow-hidden animate-landing-chat-enter"
              >
                <ChatWindowSurface
                  theme={BASE_THEME}
                  showMsg1={false}
                  showMsg2={false}
                  showSystemPill={false}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
