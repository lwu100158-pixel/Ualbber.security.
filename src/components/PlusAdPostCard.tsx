import React, { useEffect, useRef, useState } from "react";
import {
  FileText,
  Film,
  FileArchive,
  Image as ImageIcon,
  FileSpreadsheet,
  FileCode2,
  RotateCcw,
  Sparkles,
  ArrowRight,
  ThumbsUp,
  MessageCircle,
  Bookmark,
  Share2,
} from "lucide-react";

interface PlusAdPostCardProps {
  onOpenPlan: () => void;
  onVisibleSegmentBoundary?: () => void;
  segmentIndex?: number;
}

type AdScene = 1 | 2 | 3 | 4 | 5;

const FILE_ICONS = [
  { id: "f1", label: "DOC", color: "bg-sky-500", Icon: FileText },
  { id: "f2", label: "MP4", color: "bg-emerald-500", Icon: Film },
  { id: "f3", label: "IMG", color: "bg-teal-500", Icon: ImageIcon },
  { id: "f4", label: "ZIP", color: "bg-amber-500", Icon: FileArchive },
  { id: "f5", label: "PDF", color: "bg-rose-500", Icon: FileCode2 },
  { id: "f6", label: "XLS", color: "bg-indigo-500", Icon: FileSpreadsheet },
  { id: "f7", label: "DOC", color: "bg-sky-500", Icon: FileText },
  { id: "f8", label: "IMG", color: "bg-teal-500", Icon: ImageIcon },
  { id: "f9", label: "MP4", color: "bg-emerald-500", Icon: Film },
  { id: "f10", label: "ZIP", color: "bg-amber-500", Icon: FileArchive },
  { id: "f11", label: "DOC", color: "bg-indigo-500", Icon: FileText },
  { id: "f12", label: "PDF", color: "bg-rose-500", Icon: FileCode2 },
];

const AD_FREE_SAMPLE_POSTS = [
  {
    id: "ad-post-1",
    author: "晨光攝影筆記",
    handle: "@morning_lens",
    initials: "晨",
    avatarGrad: "from-emerald-400 to-teal-500",
    time: "剛剛",
    text: "今天日出雲海的顏色太夢幻了，順手紀錄下來。",
    tag: "#日常風景",
    likes: 48,
    comments: 6,
  },
  {
    id: "ad-post-2",
    author: "小葉日常",
    handle: "@leaf_life",
    initials: "葉",
    avatarGrad: "from-sky-400 to-indigo-500",
    time: "2 分鐘前",
    text: "剛完成週末露營的裝備清單，終於可以好好出發！",
    tag: "#露營生活",
    likes: 32,
    comments: 4,
  },
  {
    id: "ad-post-3",
    author: "Kenji",
    handle: "@kenji_brew",
    initials: "K",
    avatarGrad: "from-amber-400 to-orange-500",
    time: "5 分鐘前",
    text: "分享一間安靜又好喝的手沖咖啡店，午後待著超舒服。",
    tag: "#咖啡時光",
    likes: 67,
    comments: 11,
  },
  {
    id: "ad-post-4",
    author: "Mina",
    handle: "@mina_reads",
    initials: "M",
    avatarGrad: "from-rose-400 to-pink-500",
    time: "8 分鐘前",
    text: "沒有廣告干擾，專心讀完這本書的感覺真棒。",
    tag: "#閱讀筆記",
    likes: 91,
    comments: 14,
  },
  {
    id: "ad-post-5",
    author: "ualbber 社群",
    handle: "@ualbber",
    initials: "U",
    avatarGrad: "from-emerald-400 via-teal-400 to-emerald-500",
    time: "剛剛",
    text: "純淨動態牆，把專注與時間留給真正重要的每一刻。",
    tag: "#ualbberplus",
    likes: 128,
    comments: 23,
  },
];

/**
 * PlusAdPostCard
 * 會員廣告貼文動畫卡片（每 7 則貼文為一個段落出現一次）
 * Note: Future Google AdSense unit can be mounted in this slot wrapper when AdSense is integrated.
 */
export const PlusAdPostCard: React.FC<PlusAdPostCardProps> = ({
  onOpenPlan,
  onVisibleSegmentBoundary,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const hasReportedBoundaryRef = useRef(false);
  const onVisibleSegmentBoundaryRef = useRef(onVisibleSegmentBoundary);
  onVisibleSegmentBoundaryRef.current = onVisibleSegmentBoundary;

  const [runId, setRunId] = useState(0);
  const [hasStarted, setHasStarted] = useState(false);

  // Timeline sub-states
  const [scene, setScene] = useState<AdScene>(1);
  const [showAiReply, setShowAiReply] = useState(false);
  const [activeFileCount, setActiveFileCount] = useState(0);
  const [fileTrackShift, setFileTrackShift] = useState(0);
  const [showUploadSubtitle, setShowUploadSubtitle] = useState(false);
  const [poppedFeedCount, setPoppedFeedCount] = useState(0);
  const [isWhiteCanvas, setIsWhiteCanvas] = useState(false);
  const [isPlusGradientActive, setIsPlusGradientActive] = useState(false);

  // Trigger segment boundary load & start animation when scrolled into viewport
  useEffect(() => {
    const el = cardRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setHasStarted(true);
      if (!hasReportedBoundaryRef.current) {
        hasReportedBoundaryRef.current = true;
        onVisibleSegmentBoundaryRef.current?.();
      }
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) {
          setHasStarted(true);
          if (!hasReportedBoundaryRef.current) {
            hasReportedBoundaryRef.current = true;
            onVisibleSegmentBoundaryRef.current?.();
          }
        }
      },
      { threshold: 0.25 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Choreographed 5-scene animation timeline
  useEffect(() => {
    if (!hasStarted) return;

    const timers: number[] = [];
    const schedule = (ms: number, fn: () => void) => {
      const id = window.setTimeout(fn, ms);
      timers.push(id);
    };

    // Reset state at start of playback
    setScene(1);
    setShowAiReply(false);
    setActiveFileCount(0);
    setFileTrackShift(0);
    setShowUploadSubtitle(false);
    setPoppedFeedCount(0);
    setIsWhiteCanvas(false);
    setIsPlusGradientActive(false);

    // Scene 1 (0s ~ 2.1s): User bubble slides up fast -> AI bubble slides up fast (~2s total)
    schedule(750, () => setShowAiReply(true));

    // Scene 2 (2.1s ~ 5.65s): Rapid continuous wave of file icons popping up every 220ms
    // while camera tracks smoothly left, followed right behind by "更高的檔案上傳"
    const fileStartMs = 2100;
    const fileStepMs = 220;
    FILE_ICONS.forEach((_, idx) => {
      schedule(fileStartMs + idx * fileStepMs, () => {
        if (idx === 0) setScene(2);
        setActiveFileCount(idx + 1);
        setFileTrackShift(idx);
      });
    });

    const subtitleMs = fileStartMs + FILE_ICONS.length * fileStepMs + 60; // ~4800ms
    schedule(subtitleMs, () => {
      setShowUploadSubtitle(true);
      setFileTrackShift(FILE_ICONS.length + 0.6);
    });

    // Scene 3 (~5.65s ~ 6.3s): Everything slides upward & disappears
    schedule(5650, () => {
      setScene(3);
    });

    // Scene 4 (~6.3s ~ 9.0s): "無廣告，專心享受當下" + ualbber-format post cards pop up fast
    schedule(6300, () => {
      setScene(4);
      setPoppedFeedCount(1);
    });
    schedule(6780, () => setPoppedFeedCount(2));
    schedule(7260, () => setPoppedFeedCount(3));
    schedule(7740, () => setPoppedFeedCount(4));
    schedule(8220, () => setPoppedFeedCount(5));

    // Scene 5 (9.0s+): Screen turns pure white, "ualbber plus" handwrites,
    // then 0.5s after "plus" finishes writing, "plus" shifts to mint-green gradient.
    schedule(9000, () => {
      setIsWhiteCanvas(true);
      setScene(5);
    });
    // Handwriting draw: ualbber (50..800ms) + plus (750..1450ms) -> 0.5s later = 1950ms -> 10950ms
    schedule(10950, () => {
      setIsPlusGradientActive(true);
    });

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [hasStarted, runId]);

  return (
    <article
      ref={cardRef}
      className="bg-white rounded-3xl border border-emerald-200/80 shadow-xs overflow-hidden transition-all"
      aria-label="ualbber plus 會員介紹廣告"
    >
      {/* Subtle Ad Card Header */}
      <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/60">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-black">
            <Sparkles className="w-3 h-3" />
            贊助推薦 • ualbber plus
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            setHasStarted(true);
            setRunId((n) => n + 1);
          }}
          className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400 hover:text-emerald-600 transition-colors cursor-pointer"
          title="重新播放動畫"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>重播</span>
        </button>
      </div>

      {/* Main Animated Stage */}
      <div
        onClick={onOpenPlan}
        className={`relative h-[276px] sm:h-[296px] overflow-hidden cursor-pointer transition-colors duration-700 flex flex-col justify-between ${
          isWhiteCanvas
            ? "bg-white text-slate-900"
            : "bg-gradient-to-br from-slate-900 via-slate-950 to-emerald-950 text-white"
        }`}
      >
        {/* SCENE 1: AI Dialogue Bubbles (both slide up fast!) + "更高的 ualbber.AI 使用權限" */}
        {scene === 1 && (
          <div className="absolute inset-0 p-5 sm:p-6 flex flex-col justify-between">
            <div className="flex-1 flex flex-col justify-center gap-3 max-w-md mx-auto w-full">
              {/* User Question Bubble */}
              <div className="self-end max-w-[85%] bg-emerald-500 text-white px-4 py-2.5 rounded-2xl rounded-br-sm shadow-lg text-xs sm:text-sm font-semibold animate-ad-pop">
                @ualbber.ai 幫我把這份會議草稿整理成重點！
              </div>

              {/* AI Answer Bubble */}
              {showAiReply && (
                <div className="self-start max-w-[88%] bg-white/10 backdrop-blur-md border border-emerald-400/30 text-emerald-50 px-4 py-2.5 rounded-2xl rounded-bl-sm shadow-lg text-xs sm:text-sm leading-relaxed animate-ad-pop">
                  <span className="text-[10px] font-black text-emerald-300 block mb-0.5">
                    ualbber.AI
                  </span>
                  沒問題！已替您濃縮成 3 個核心結論與時程建議
                </div>
              )}
            </div>

            <div className="text-center pt-2">
              <span className="inline-block px-3.5 py-1 rounded-full bg-white/10 border border-white/15 text-xs sm:text-sm font-black tracking-wide text-emerald-200 animate-ad-pop">
                更高的 ualbber.AI 使用權限
              </span>
            </div>
          </div>
        )}

        {/* SCENE 2 & 3: File Icons hopping fast + Camera shifts left + "更高的檔案上傳" right behind them -> Slide Up & Disappear */}
        {(scene === 2 || scene === 3) && (
          <div
            className={`absolute inset-0 p-5 sm:p-6 flex items-center overflow-hidden transition-all duration-600 ease-in ${
              scene === 3 ? "-translate-y-28 opacity-0" : "translate-y-0 opacity-100"
            }`}
          >
            <div
              className="flex items-center gap-4 pl-[42%] transition-transform duration-300 ease-out"
              style={{
                transform: `translateX(-${fileTrackShift * 72}px)`,
              }}
            >
              {FILE_ICONS.slice(0, activeFileCount).map((item) => {
                const IconComp = item.Icon;
                return (
                  <div
                    key={item.id}
                    className={`w-14 h-16 rounded-2xl ${item.color} text-white shadow-xl flex flex-col items-center justify-center gap-1 shrink-0 animate-ad-file-hop`}
                  >
                    <IconComp className="w-6 h-6" />
                    <span className="text-[10px] font-black tracking-wider">
                      {item.label}
                    </span>
                  </div>
                );
              })}

              {/* "更高的檔案上傳" directly follows the bouncing file icons on the scrolling track */}
              {showUploadSubtitle && (
                <div className="shrink-0 pl-2 pr-6 animate-ad-pop">
                  <div className="px-4 py-2.5 rounded-2xl bg-white/12 backdrop-blur-md border border-emerald-300/35 shadow-xl flex items-center gap-2 whitespace-nowrap">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span className="text-sm sm:text-base font-black tracking-wide text-emerald-200">
                      更高的檔案上傳
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* SCENE 4: Authentic ualbber PostCard-format posts popping out + "無廣告，專心享受當下" */}
        {scene === 4 && (
          <div className="absolute inset-0 p-3.5 sm:p-5 flex flex-col justify-between">
            <div className="flex-1 flex flex-col justify-end gap-2 max-w-md mx-auto w-full overflow-hidden">
              {AD_FREE_SAMPLE_POSTS.slice(
                Math.max(0, poppedFeedCount - 2),
                poppedFeedCount
              ).map((card) => (
                <div
                  key={card.id}
                  className="bg-white rounded-2xl border border-slate-100 shadow-md text-slate-800 overflow-hidden animate-ad-pop"
                >
                  {/* ualbber PostCard Header */}
                  <div className="px-3 py-1.5 flex items-center justify-between border-b border-slate-50">
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`w-6 h-6 rounded-full bg-gradient-to-br ${card.avatarGrad} text-white text-[10px] font-black flex items-center justify-center shrink-0 ring-2 ring-emerald-200`}
                      >
                        {card.initials}
                      </div>
                      <div className="min-w-0 flex items-center gap-1.5">
                        <span className="font-bold text-slate-800 text-[11px] truncate">
                          {card.author}
                        </span>
                        <span className="text-[9px] text-slate-400 truncate">
                          {card.handle} • {card.time}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* ualbber PostCard Body */}
                  <div className="px-3 py-1.5 text-[11px] text-slate-700 leading-snug truncate">
                    {card.text}{" "}
                    <span className="text-emerald-600 font-semibold">{card.tag}</span>
                  </div>

                  {/* ualbber PostCard Action Footer */}
                  <div className="px-3 py-1 border-t border-slate-50 flex items-center justify-between text-[10px] text-slate-500">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1 font-medium">
                        <ThumbsUp className="w-3 h-3 text-emerald-500" />
                        {card.likes}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MessageCircle className="w-3 h-3" />
                        {card.comments}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Bookmark className="w-3 h-3" />
                        儲存
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1">
                      <Share2 className="w-3 h-3" />
                      分享
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="text-center pt-2">
              <span className="inline-block px-3.5 py-1 rounded-full bg-white/10 border border-white/15 text-xs sm:text-sm font-black tracking-wide text-emerald-200">
                無廣告，專心享受當下
              </span>
            </div>
          </div>
        )}

        {/* SCENE 5: Pure white background + handwriting "ualbber plus" -> 0.5s later mint-green gradient on "plus" */}
        {scene === 5 && (
          <div className="absolute inset-0 bg-white flex flex-col items-center justify-center p-6 animate-fadeIn">
            <div className="flex items-baseline justify-center gap-2.5 sm:gap-3 select-none">
              {/* Handwriting reveal for "ualbber" */}
              <div className="overflow-hidden ualbber-handwrite-word">
                <span
                  className="text-4xl sm:text-5xl font-black tracking-tight text-slate-900 inline-block"
                  style={{ fontFamily: "'Georgia', 'Times New Roman', cursive, serif", fontStyle: "italic" }}
                >
                  ualbber
                </span>
              </div>

              {/* Handwriting reveal for "plus" -> shifts to Mint Green Gradient 0.5s after finishing */}
              <div className="overflow-hidden ualbber-handwrite-plus">
                <span
                  className={`text-4xl sm:text-5xl font-black tracking-tight inline-block transition-all duration-700 ${
                    isPlusGradientActive
                      ? "bg-gradient-to-r from-emerald-300 via-teal-400 to-emerald-500 bg-clip-text text-transparent scale-105"
                      : "text-slate-900"
                  }`}
                  style={{ fontFamily: "'Georgia', 'Times New Roman', cursive, serif", fontStyle: "italic" }}
                >
                  plus
                </span>
              </div>
            </div>

            {/* Subtle SVG handwriting pen underline stroke */}
            <svg
              viewBox="0 0 260 22"
              className="w-48 sm:w-56 h-5 mt-1 overflow-visible"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="plusMintUnderline" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#6ee7b7" />
                  <stop offset="50%" stopColor="#2dd4bf" />
                  <stop offset="100%" stopColor="#10b981" />
                </linearGradient>
              </defs>
              <path
                d="M10 14 Q 80 4, 150 12 T 250 9"
                fill="none"
                stroke={isPlusGradientActive ? "url(#plusMintUnderline)" : "#0f172a"}
                strokeWidth="3.2"
                strokeLinecap="round"
                className="ualbber-handwrite-stroke transition-colors duration-700"
              />
            </svg>

            <p className="text-xs text-slate-500 mt-3 font-medium">
              點擊立即升級，解鎖完整無廣告與高配額體驗
            </p>
          </div>
        )}
      </div>

      {/* Bottom CTA Bar */}
      <div className="px-4 py-3 bg-white border-t border-slate-100 flex items-center justify-between gap-3">
        <div className="text-xs text-slate-600 font-medium truncate">
          <strong className="text-slate-900 font-black">ualbber plus</strong> • NT$30/月 或 NT$300/年
        </div>
        <button
          type="button"
          onClick={onOpenPlan}
          className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-500 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-black shadow-xs transition-all cursor-pointer inline-flex items-center gap-1 shrink-0"
        >
          <span>了解方案</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </article>
  );
};
