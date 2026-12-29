import React, { useEffect, useState, useRef } from "react";

interface MintProgressBlindsTransitionProps {
  isActive: boolean;
  isLoaded?: boolean; // 資料是否擷取載入完成
  onMidpoint?: () => void;
  onComplete?: () => void;
  barCount?: number;
  skipProgressBar?: boolean;
}

export const MintProgressBlindsTransition: React.FC<MintProgressBlindsTransitionProps> = ({
  isActive,
  isLoaded,
  onMidpoint,
  onComplete,
  barCount = 6, // 6 條薄荷綠/黃漸層橫條
  skipProgressBar = false,
}) => {
  const [progress, setProgress] = useState(0);
  const [progressVisible, setProgressVisible] = useState(false);
  const [slidePhase, setSlidePhase] = useState<
    "idle" | "ready" | "covering" | "covered" | "uncovering"
  >("idle");

  const onMidpointRef = useRef(onMidpoint);
  const onCompleteRef = useRef(onComplete);
  const isLoadedRef = useRef(isLoaded);

  useEffect(() => {
    onMidpointRef.current = onMidpoint;
    onCompleteRef.current = onComplete;
    isLoadedRef.current = isLoaded;
  });

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    let cancelled = false;

    const schedule = (fn: () => void, delayMs: number) => {
      const id = setTimeout(() => {
        if (!cancelled) fn();
      }, delayMs);
      timers.push(id);
      return id;
    };

    if (!isActive) {
      setProgress(0);
      setProgressVisible(false);
      setSlidePhase("idle");
      return () => {
        cancelled = true;
        timers.forEach(clearTimeout);
      };
    }

    const startBlindsCoverAndUncover = () => {
      setProgressVisible(false);
      setSlidePhase("covering");

      const totalCoverTime = 600 + (barCount - 1) * 100;

      schedule(() => {
        setSlidePhase("covered");
        if (onMidpointRef.current) onMidpointRef.current();

        // 短暫停頓讓新畫面完成掛載，再一條一條向右滑出揭示新頁面
        schedule(() => {
          setSlidePhase("uncovering");
          const totalUncoverTime = 600 + (barCount - 1) * 100;

          schedule(() => {
            setSlidePhase("idle");
            if (onCompleteRef.current) onCompleteRef.current();
          }, totalUncoverTime + 100);
        }, 160);
      }, totalCoverTime);
    };

    // 當開啟 skipProgressBar 時 (例如登出告別影片結束後)
    if (skipProgressBar) {
      setProgress(100);
      setProgressVisible(false);
      setSlidePhase("ready");

      // 等待一幀確保右側初始位置已渲染，再啟動從右向左滑入
      schedule(() => {
        startBlindsCoverAndUncover();
      }, 50);

      return () => {
        cancelled = true;
        timers.forEach(clearTimeout);
      };
    }

    // 一般充能進度條模式：等待進度條跑滿（若有傳入 isLoaded 則等候準備完成）才開始滑條遮罩與換頁
    setProgress(0);
    setProgressVisible(true);
    setSlidePhase("ready");

    let current = 0;
    let elapsedMs = 0;

    const runProgressStep = () => {
      if (cancelled) return;
      elapsedMs += 45;

      const hasExternalLoadedProp = typeof isLoadedRef.current === "boolean";
      const isLoadedNow = isLoadedRef.current || elapsedMs > 15000;

      if (hasExternalLoadedProp) {
        if (!isLoadedNow) {
          // 尚未準備完成前，進度條平穩推進至 88% 等待
          if (current < 88) {
            current = Math.min(88, current + Math.floor(Math.random() * 10) + 6);
          }
        } else {
          // 已準備完成：加速推進至 100%
          current = Math.min(100, current + Math.floor(Math.random() * 18) + 16);
        }
      } else {
        // 無外部載入條件（純頁面切換）：穩健跑完約 500~600ms，確保視覺上清楚看見進度條完成
        current = Math.min(100, current + Math.floor(Math.random() * 10) + 8);
      }

      setProgress(current);

      if (current >= 100) {
        // 進度條抵達 100% 後短暫定格，再啟動百葉窗遮蓋與換頁
        schedule(() => {
          startBlindsCoverAndUncover();
        }, 180);
      } else {
        const nextInterval =
          hasExternalLoadedProp && isLoadedNow
            ? 28
            : Math.floor(Math.random() * 35) + 35;
        schedule(runProgressStep, nextInterval);
      }
    };

    schedule(runProgressStep, 45);

    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
    };
  }, [isActive, barCount, skipProgressBar]);

  if (!isActive && slidePhase === "idle" && !progressVisible) {
    return null;
  }

  const bars = Array.from({ length: barCount }, (_, i) => i);

  return (
    <>
      {/* 1. 頂部隨機充能進度條 */}
      {progressVisible && (
        <div className="fixed top-0 left-0 right-0 z-[99999] h-2.5 bg-slate-950/15 backdrop-blur-xs pointer-events-none transition-opacity duration-300">
          <div
            className="h-full bg-gradient-to-r from-emerald-500 via-teal-400 to-amber-300 shadow-[0_0_20px_rgba(16,185,129,0.9)] transition-all ease-out duration-150"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {/* 2. 6 條橫幅遮罩（從右側一條一條依次滑入，蓋滿後再一條一條向右滑出） */}
      {slidePhase !== "idle" && (
        <div className="fixed inset-0 z-[99990] flex flex-col pointer-events-none overflow-hidden select-none">
          {bars.map((index) => {
            const staggerDelay = index * 100;

            let transformValue = "translate3d(100%, 0, 0)";
            if (slidePhase === "covering" || slidePhase === "covered") {
              transformValue = "translate3d(0, 0, 0)";
            } else if (slidePhase === "uncovering") {
              transformValue = "translate3d(100%, 0, 0)";
            }

            return (
              <div
                key={index}
                className="flex-1 w-full relative overflow-hidden transform-gpu transition-transform duration-600 ease-[cubic-bezier(0.25,1,0.5,1)]"
                style={{
                  transform: transformValue,
                  transitionDelay: `${staggerDelay}ms`,
                }}
              >
                <div className="w-full h-full bg-gradient-to-r from-emerald-400 via-teal-300 to-amber-200 shadow-[-12px_0_30px_rgba(16,185,129,0.25)] relative">
                  <div className="absolute inset-0 bg-white/10 backdrop-blur-xs" />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
};
