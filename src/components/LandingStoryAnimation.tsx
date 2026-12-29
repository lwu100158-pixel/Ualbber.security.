import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Bookmark,
  Globe,
  Languages,
  MessageCircle,
  MoreVertical,
  Send,
  Share2,
  SmilePlus,
  Sparkles,
  ThumbsUp,
  Smile,
  Heart,
  Sun,
  Leaf,
  Palette,
  Star,
  Camera,
  Music,
} from "lucide-react";
import { ReactionIcon } from "./ReactionIcon";

type StoryPhase =
  | "idle"
  | "compose"
  | "button_in"
  | "cursor_move"
  | "cursor_click"
  | "collapse_others"
  | "activity"
  | "finale";

interface LandingStoryAnimationProps {
  onStartLogin: () => void;
}

interface InlineRollingNumberProps {
  start: number;
  target: number;
  active: boolean;
  durationMs?: number;
  suffix?: string;
}

const InlineRollingNumber: React.FC<InlineRollingNumberProps> = ({
  start,
  target,
  active,
  durationMs = 2800,
  suffix = "",
}) => {
  const [displayValue, setDisplayValue] = useState(start);
  const [offsetY, setOffsetY] = useState(0);

  useEffect(() => {
    if (!active) {
      setDisplayValue(start);
      setOffsetY(0);
      return;
    }

    let frameId: number;
    const startTime = performance.now();
    let lastShown = start;

    const update = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / durationMs, 1);
      const eased =
        progress < 0.5
          ? 2 * progress * progress
          : 1 - Math.pow(-2 * progress + 2, 2) / 2;

      const current = Math.round(start + (target - start) * eased);
      if (current !== lastShown) {
        lastShown = current;
        setDisplayValue(current);
        setOffsetY(progress < 0.96 ? -2.5 : 0);
      }
      if (progress < 1) {
        frameId = requestAnimationFrame(update);
      } else {
        setOffsetY(0);
      }
    };

    frameId = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frameId);
  }, [active, start, target, durationMs]);

  return (
    <span className="inline-flex items-center h-4 overflow-hidden align-middle">
      <span
        style={{
          transform: `translate3d(0, ${offsetY}px, 0)`,
          transition: "transform 85ms ease-out",
        }}
        className="tabular-nums font-semibold inline-block"
      >
        {displayValue}
        {suffix}
      </span>
    </span>
  );
};

const BACKGROUND_COMMENTS = [
  {
    id: "bc1",
    user: "wei_lin",
    initials: "WL",
    color: "bg-sky-500",
    text: "這杯咖啡看起來超療癒！",
    posStyle: { top: "5%", left: "4%" },
    delayMs: 0,
    floatDur: "4.8s",
    floatDelay: "0s",
  },
  {
    id: "bc2",
    user: "chloe_h",
    initials: "CH",
    color: "bg-emerald-500",
    text: "終於不用被演算法追著跑",
    posStyle: { top: "16%", right: "4%" },
    delayMs: 280,
    floatDur: "5.2s",
    floatDelay: "-1.1s",
  },
  {
    id: "bc3",
    user: "kevin.tw",
    initials: "KT",
    color: "bg-amber-500",
    text: "午後的陽光剛剛好",
    posStyle: { top: "42%", left: "2.5%" },
    delayMs: 560,
    floatDur: "4.5s",
    floatDelay: "-0.7s",
  },
  {
    id: "bc4",
    user: "momo_92",
    initials: "MM",
    color: "bg-rose-500",
    text: "喜歡這種乾淨安靜的步調",
    posStyle: { top: "46%", right: "2.5%" },
    delayMs: 840,
    floatDur: "5.0s",
    floatDelay: "-1.9s",
  },
  {
    id: "bc5",
    user: "yuna_art",
    initials: "YA",
    color: "bg-violet-500",
    text: "週末也想找間小店坐坐",
    posStyle: { bottom: "16%", left: "5%" },
    delayMs: 1120,
    floatDur: "4.9s",
    floatDelay: "-0.4s",
  },
  {
    id: "bc6",
    user: "han_chen",
    initials: "HC",
    color: "bg-teal-500",
    text: "把時間還給生活真的好棒",
    posStyle: { bottom: "5%", right: "5%" },
    delayMs: 1400,
    floatDur: "5.4s",
    floatDelay: "-2.3s",
  },
];

const WANDERING_EXPRESSIONS = [
  { id: "w1", Icon: Smile, color: "text-amber-300", top: "10%", left: "10%", anim: "animate-landing-wander-a", duration: "6.4s", delay: "-1.2s" },
  { id: "w2", Icon: Heart, color: "text-rose-400", top: "14%", left: "84%", anim: "animate-landing-wander-b", duration: "7.1s", delay: "-0.4s" },
  { id: "w3", Icon: Sparkles, color: "text-emerald-300", top: "74%", left: "12%", anim: "animate-landing-wander-c", duration: "5.8s", delay: "-2.1s" },
  { id: "w4", Icon: Star, color: "text-yellow-300", top: "76%", left: "83%", anim: "animate-landing-wander-d", duration: "6.9s", delay: "-0.8s" },
  { id: "w5", Icon: Camera, color: "text-sky-300", top: "12%", left: "34%", anim: "animate-landing-wander-b", duration: "7.5s", delay: "-3.2s" },
  { id: "w6", Icon: Leaf, color: "text-emerald-400", top: "48%", left: "6%", anim: "animate-landing-wander-d", duration: "6.2s", delay: "-1.7s" },
  { id: "w7", Icon: MessageCircle, color: "text-teal-300", top: "45%", left: "89%", anim: "animate-landing-wander-a", duration: "6.7s", delay: "-2.6s" },
  { id: "w8", Icon: Sun, color: "text-amber-400", top: "82%", left: "32%", anim: "animate-landing-wander-c", duration: "7.8s", delay: "-1.1s" },
  { id: "w9", Icon: ThumbsUp, color: "text-indigo-300", top: "11%", left: "64%", anim: "animate-landing-wander-d", duration: "6.0s", delay: "-2.9s" },
  { id: "w10", Icon: Palette, color: "text-pink-300", top: "81%", left: "63%", anim: "animate-landing-wander-a", duration: "7.2s", delay: "-0.3s" },
  { id: "w11", Icon: Music, color: "text-violet-300", top: "24%", left: "14%", anim: "animate-landing-wander-c", duration: "6.5s", delay: "-3.6s" },
];

export const LandingStoryAnimation: React.FC<LandingStoryAnimationProps> = ({
  onStartLogin,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [hasEntered, setHasEntered] = useState(false);
  const [phase, setPhase] = useState<StoryPhase>("idle");

  useEffect(() => {
    const el = containerRef.current;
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

  useEffect(() => {
    if (!hasEntered) return;

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

    if (reducedMotion) {
      setPhase("finale");
      return;
    }

    const timers: number[] = [];
    setPhase("compose");

    timers.push(window.setTimeout(() => setPhase("button_in"), 650));
    timers.push(window.setTimeout(() => setPhase("cursor_move"), 1250));
    timers.push(window.setTimeout(() => setPhase("cursor_click"), 1950));
    timers.push(window.setTimeout(() => setPhase("collapse_others"), 2350));
    timers.push(window.setTimeout(() => setPhase("activity"), 2750));
    timers.push(window.setTimeout(() => setPhase("finale"), 6100));

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [hasEntered]);

  const isCollapsed =
    phase === "collapse_others" || phase === "activity" || phase === "finale";
  const isActivity = phase === "activity" || phase === "finale";
  const isFinale = phase === "finale";

  const showCompose = phase !== "idle";
  const showButton =
    phase === "button_in" ||
    phase === "cursor_move" ||
    phase === "cursor_click";
  const isCursorAtButton =
    phase === "cursor_move" || phase === "cursor_click";
  const isCursorClicking = phase === "cursor_click";

  return (
    <section
      id="story-stage"
      ref={containerRef}
      className="relative scroll-mt-16 min-h-[calc(100vh-4rem)] flex flex-col justify-center bg-[#070709] text-white py-8 sm:py-10 overflow-hidden border-t border-white/[0.06]"
    >
      {/* Subtle ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[420px] opacity-65"
        style={{
          background:
            "radial-gradient(60% 55% at 50% 82%, rgba(16, 185, 129, 0.18) 0%, rgba(56, 189, 248, 0.10) 42%, rgba(7, 7, 9, 0) 100%)",
        }}
      />

      <div className="relative w-full max-w-5xl mx-auto px-4 sm:px-8">
        {/* Quiet Section Label */}
        <div className="mb-4 sm:mb-6">
          <p className="text-xs sm:text-sm font-medium tracking-wide text-slate-400">
            01. 一篇貼文的旅程
          </p>
        </div>

        {/* Cinematic Stage Viewport */}
        <div className="relative min-h-[490px] h-[min(600px,calc(100vh-11rem))] flex flex-col items-center justify-center rounded-3xl border border-white/[0.08] bg-gradient-to-b from-white/[0.03] to-white/[0.01] px-4 sm:px-10 py-8 overflow-hidden">
          {/* Emerging Comments in the Background Space */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 transition-all duration-1000"
            style={{
              transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
              opacity: isFinale ? 0 : isActivity ? 1 : 0,
              transform: isFinale
                ? "translate3d(0, 150px, 0) scale(0.9)"
                : "translate3d(0, 0, 0) scale(1)",
            }}
          >
            {BACKGROUND_COMMENTS.map((comment) => (
              <div
                key={comment.id}
                className="absolute transition-all duration-700"
                style={{
                  ...comment.posStyle,
                  transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
                  transitionDelay: isActivity ? `${comment.delayMs}ms` : "0ms",
                  opacity: isActivity ? 0.92 : 0,
                  transform: isActivity
                    ? "translate3d(0, 0, 0) scale(1)"
                    : "translate3d(0, 18px, 0) scale(0.92)",
                }}
              >
                <div
                  className={`${
                    isActivity ? "animate-landing-bg-comment" : ""
                  } flex items-center gap-2.5 px-3.5 py-2 rounded-2xl border border-white/12 bg-[#12161F]/80 backdrop-blur-md shadow-[0_12px_32px_rgba(0,0,0,0.45)] max-w-[235px] sm:max-w-[260px]`}
                  style={
                    {
                      "--cmt-dur": comment.floatDur,
                      "--cmt-delay": comment.floatDelay,
                    } as React.CSSProperties
                  }
                >
                  <span
                    className={`w-6 h-6 rounded-full ${comment.color} text-white text-[10px] font-bold flex items-center justify-center shrink-0`}
                  >
                    {comment.initials}
                  </span>
                  <div className="min-w-0 text-left">
                    <div className="text-[10px] font-medium text-slate-400 leading-none">
                      @{comment.user}
                    </div>
                    <div className="text-xs text-slate-100 truncate mt-1">
                      {comment.text}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Foreground Post Stage (Pans downward & fades when Camera lifts on Finale) */}
          <div
            className="relative z-10 w-full max-w-lg flex flex-col items-center justify-center transition-all duration-1000"
            style={{
              transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
              transform: isFinale
                ? "translate3d(0, 195px, 0) scale(0.82)"
                : "translate3d(0, 0, 0) scale(1)",
              opacity: isFinale ? 0.16 : 1,
            }}
          >
            {/* Surrounding Compose Chrome (Collapses and vanishes after Publish click) */}
            <div
              className="w-full flex items-center justify-between px-4 py-2.5 mb-3 rounded-xl border border-white/10 bg-white/[0.04] text-xs text-slate-300 pointer-events-none transition-all duration-500"
              style={{
                transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
                opacity: !showCompose || isCollapsed ? 0 : 1,
                transform: !showCompose
                  ? "translate3d(0, 24px, 0) scale(0.96)"
                  : isCollapsed
                  ? "translate3d(0, -14px, 0) scale(0.72)"
                  : "translate3d(0, 0, 0) scale(1)",
              }}
            >
              <span className="font-medium text-slate-200">建立新貼文</span>
              <span className="text-slate-400">全齡安全視野 · 公開分享</span>
            </div>

            {/* AUTHENTIC INTERNAL POSTCARD — Upright, with rolling reaction & comment numbers directly inside footer */}
            <article
              className="relative w-full bg-white rounded-3xl border border-slate-100 shadow-[0_32px_80px_-18px_rgba(0,0,0,0.85)] text-left transition-all duration-700"
              style={{
                transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
                opacity: showCompose ? 1 : 0,
                transform: !showCompose
                  ? "translate3d(0, 56px, 0)"
                  : isActivity
                  ? "translate3d(0, 0, 0) scale(1.01)"
                  : "translate3d(0, 0, 0) scale(1)",
              }}
            >
              {/* PostCard Header */}
              <div className="p-4 flex items-center justify-between border-b border-slate-50">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-emerald-400 via-teal-400 to-sky-400 flex items-center justify-center text-white font-bold text-sm shrink-0 shadow-xs ring-2 ring-emerald-50">
                    LY
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-slate-800 text-sm truncate">
                        林予晴
                      </span>
                      <span className="bg-emerald-100 text-emerald-700 text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0">
                        感興趣
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5 flex-wrap">
                      <span>@yuqing</span>
                      <span>•</span>
                      <span>14:32</span>
                      <span>•</span>
                      <span className="flex items-center gap-0.5 text-slate-400 font-normal">
                        <Globe className="w-3 h-3" />
                        公開
                      </span>
                    </div>
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className="p-1.5 rounded-full text-slate-400"
                >
                  <MoreVertical className="w-4 h-4" />
                </span>
              </div>

              {/* PostCard Body */}
              <div className="p-4 space-y-2.5">
                <p className="text-sm sm:text-base leading-relaxed whitespace-pre-line text-slate-900 font-normal">
                  把午後留給陽光和一杯手沖咖啡。沒有無止盡的演算法推播，今天只想安靜寫下生活裡的小瞬間。
                </p>
                <div className="flex items-center gap-1 text-[11px] text-slate-400">
                  <Languages className="w-3 h-3" />
                  <span>繁體中文</span>
                </div>
              </div>

              {/* PostCard Action Footer (Rolling expression count directly inside the footer) */}
              <div className="px-4 py-3 border-t border-slate-50 flex items-center justify-between gap-2 text-xs font-semibold text-slate-500">
                <div className="flex items-center gap-3 sm:gap-5 min-w-0">
                  {/* Like / Vector Reaction Cluster */}
                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className={`flex items-center gap-1.5 py-1 px-1.5 rounded-lg transition-colors duration-300 ${
                        isActivity ? "text-rose-500" : "text-slate-500"
                      }`}
                    >
                      {isActivity ? (
                        <ReactionIcon type="heart" size="sm" />
                      ) : (
                        <ThumbsUp className="w-4 h-4 shrink-0" />
                      )}
                      {isActivity && (
                        <span className="flex items-center -space-x-1">
                          <span className="rounded-full ring-1 ring-white inline-flex">
                            <ReactionIcon type="like" size="xs" variant="badge" />
                          </span>
                          <span className="rounded-full ring-1 ring-white inline-flex">
                            <ReactionIcon type="heart" size="xs" variant="badge" />
                          </span>
                          <span className="rounded-full ring-1 ring-white inline-flex">
                            <ReactionIcon type="surprised" size="xs" variant="badge" />
                          </span>
                        </span>
                      )}
                      <InlineRollingNumber
                        start={0}
                        target={248}
                        active={isActivity}
                        durationMs={2900}
                      />
                    </span>
                    <span className="p-1 text-slate-400">
                      <SmilePlus className="w-3.5 h-3.5" />
                    </span>
                  </div>

                  {/* Comment */}
                  <div className="flex items-center gap-1.5 whitespace-nowrap shrink-0">
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <InlineRollingNumber
                      start={0}
                      target={64}
                      active={isActivity}
                      durationMs={2900}
                    />
                    <span className="hidden sm:inline">討論</span>
                  </div>

                  {/* Save */}
                  <div className="flex items-center gap-1.5 whitespace-nowrap shrink-0">
                    <Bookmark className="w-4 h-4 shrink-0" />
                    <span className="hidden sm:inline">儲存</span>
                  </div>
                </div>

                {/* Share */}
                <div className="flex items-center gap-1 whitespace-nowrap shrink-0">
                  <Share2 className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline">分享</span>
                </div>
              </div>
            </article>

            {/* Publish Button + Animated Mouse Cursor (Collapses after click) */}
            <div
              className="relative mt-4 flex justify-end w-full transition-all duration-400"
              style={{
                transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
                opacity: !showButton || isCollapsed ? 0 : 1,
                transform: isCollapsed
                  ? "scale(0.68) translate3d(0, -10px, 0)"
                  : showButton
                  ? "scale(1) translate3d(0, 0, 0)"
                  : "scale(0.95) translate3d(0, 28px, 0)",
                pointerEvents: "none",
              }}
            >
              <div className="relative">
                <div
                  className={`inline-flex items-center gap-2 px-6 py-2.5 rounded-xl font-semibold text-sm transition-all duration-150 ${
                    isCursorClicking
                      ? "bg-emerald-400 text-slate-950 scale-95"
                      : "bg-white text-slate-950 scale-100"
                  } shadow-lg`}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>發佈</span>
                </div>

                {/* Click Ripple */}
                {isCursorClicking && (
                  <span className="pointer-events-none absolute inset-0 rounded-xl border border-emerald-400 animate-landing-ripple" />
                )}

                {/* Simulated Cursor Moving In & Clicking */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2 bottom-0 z-20 drop-shadow-[0_6px_12px_rgba(0,0,0,0.65)] transition-all"
                  style={{
                    transitionDuration: isCursorClicking ? "140ms" : "580ms",
                    transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
                    opacity: isCursorAtButton ? 1 : 0,
                    transform: isCursorClicking
                      ? "translate3d(18px, 14px, 0) scale(0.84)"
                      : isCursorAtButton
                      ? "translate3d(18px, 14px, 0) scale(1)"
                      : "translate3d(96px, 64px, 0) scale(1)",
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
              </div>
            </div>
          </div>

          {/* FINALE OVERLAY: Camera pans upward -> Headline + Free-Wandering Expressions + Rising Start CTA */}
          <div
            className={`absolute inset-0 flex flex-col items-center justify-center px-6 text-center z-20 transition-all duration-700 ${
              isFinale ? "opacity-100" : "opacity-0 pointer-events-none"
            }`}
            style={{
              transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
              transform: isFinale
                ? "translate3d(0, 0, 0)"
                : "translate3d(0, 36px, 0)",
            }}
          >
            {/* Randomly Wandering Colorful Expressions Across the Stage */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden"
            >
              {isFinale &&
                WANDERING_EXPRESSIONS.map(({ id, Icon, color, top, left, anim, duration, delay }) => (
                  <div
                    key={id}
                    style={
                      {
                        top,
                        left,
                        "--expr-dur": duration,
                        "--expr-delay": delay,
                      } as React.CSSProperties
                    }
                    className={`${anim} absolute flex items-center justify-center w-11 h-11 rounded-full bg-white/10 backdrop-blur-md border border-white/15 shadow-[0_8px_24px_rgba(0,0,0,0.45)] select-none`}
                  >
                    <Icon className={`w-5 h-5 ${color}`} />
                  </div>
                ))}
            </div>

            <h2
              className="relative z-10 text-3xl sm:text-5xl md:text-6xl font-bold tracking-tight text-white max-w-3xl leading-[1.15] transition-all duration-700"
              style={{
                textWrap: "balance",
                transitionDelay: "120ms",
                opacity: isFinale ? 1 : 0,
                transform: isFinale
                  ? "translate3d(0, 0, 0)"
                  : "translate3d(0, 22px, 0)",
              }}
            >
              在 ualbber 分享你的生活
            </h2>

            <p
              className="relative z-10 mt-4 text-sm sm:text-base text-slate-300 max-w-lg leading-relaxed transition-all duration-700"
              style={{
                textWrap: "balance",
                transitionDelay: "260ms",
                opacity: isFinale ? 1 : 0,
                transform: isFinale
                  ? "translate3d(0, 0, 0)"
                  : "translate3d(0, 18px, 0)",
              }}
            >
              把真實的情緒與日常留給真正懂得傾聽的人，讓每一次分享都安心無負擔。
            </p>

            {/* Rising "立即開始" CTA Button */}
            <div
              className="relative z-10 mt-8 transition-all duration-700"
              style={{
                transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)",
                transitionDelay: "480ms",
                opacity: isFinale ? 1 : 0,
                transform: isFinale
                  ? "translate3d(0, 0, 0)"
                  : "translate3d(0, 52px, 0)",
              }}
            >
              <button
                type="button"
                onClick={onStartLogin}
                className="group inline-flex items-center gap-2.5 px-8 py-3.5 rounded-full bg-white text-slate-950 hover:bg-emerald-300 font-semibold text-sm shadow-[0_0_40px_rgba(16,185,129,0.3)] transition-all duration-200 cursor-pointer active:scale-95 whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4 text-emerald-600" />
                <span>立即開始</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
