import React, { useEffect, useState, useRef } from "react";

interface IntroAnimationProps {
  onComplete: () => void;
}

export const IntroAnimation: React.FC<IntroAnimationProps> = ({ onComplete }) => {
  const [isExiting, setIsExiting] = useState<boolean>(false);
  const isCompletedRef = useRef<boolean>(false);

  const handleComplete = () => {
    if (isCompletedRef.current) return;
    isCompletedRef.current = true;
    setIsExiting(true);
    setTimeout(() => {
      onComplete();
    }, 500);
  };

  useEffect(() => {
    // Automatically finish after 1.8 seconds
    const timer = setTimeout(() => {
      handleComplete();
    }, 1800);

    return () => clearTimeout(timer);
  }, []);

  return (
    <div
      onClick={handleComplete}
      className={`fixed inset-0 z-[99999] flex items-center justify-center bg-white dark:bg-[#0b1117] select-none transition-opacity duration-500 cursor-pointer overflow-hidden ${
        isExiting ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none hidden dark:block absolute w-[420px] h-[220px] rounded-full blur-[95px] opacity-40"
        style={{
          background:
            "radial-gradient(circle, rgba(16,185,129,0.55) 0%, rgba(20,184,166,0.22) 50%, rgba(11,17,23,0) 80%)",
        }}
      />
      <h1 className="relative text-4xl sm:text-6xl font-black text-black dark:text-white tracking-tight font-sans drop-shadow-[0_2px_20px_rgba(16,185,129,0.18)]">
        Ualbber
      </h1>
    </div>
  );
};
