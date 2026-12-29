import React, { useEffect, useRef, useState } from "react";
import { Heart, Sparkles, ThumbsUp, Angry, CircleAlert } from "lucide-react";
import { ReactionType } from "../types";
import { ReactionIcon } from "./ReactionIcon";

export interface FloatingHeartItem {
  id: string;
  x: number; // starting X position (e.g. Like button)
  y: number; // starting Y position
  targetX: number; // target X position near post center
  targetY: number; // target Y position near post center
  reactionType?: ReactionType;
}

interface FloatingHeartBurstProps {
  hearts: FloatingHeartItem[];
  onRemove: (id: string) => void;
}

export const FloatingHeartBurst: React.FC<FloatingHeartBurstProps> = ({ hearts, onRemove }) => {
  return (
    <>
      {hearts.map((heart) => (
        <SingleFloatingHeart key={heart.id} heart={heart} onComplete={() => onRemove(heart.id)} />
      ))}
    </>
  );
};

const SingleFloatingHeart: React.FC<{
  heart: FloatingHeartItem;
  onComplete: () => void;
}> = ({ heart, onComplete }) => {
  const [showBurstParticles, setShowBurstParticles] = useState(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const deltaX = heart.targetX - heart.x;
  const deltaY = heart.targetY - heart.y;

  useEffect(() => {
    // 780ms 飄至貼文中央時觸發爆裂粒子
    const burstTimer = setTimeout(() => {
      setShowBurstParticles(true);
    }, 780);

    // 1180ms 清理這個動畫物件
    const removeTimer = setTimeout(() => {
      onCompleteRef.current();
    }, 1180);

    return () => {
      clearTimeout(burstTimer);
      clearTimeout(removeTimer);
    };
  }, []);

  const type = heart.reactionType || "heart";

  // 依不同表情定義爆裂粒子顏色
  const particles = [
    { dx: 0, dy: -42, rot: 0, color: type === "like" ? "text-blue-500" : type === "angry" ? "text-rose-600" : type === "surprised" ? "text-amber-400" : "text-rose-500", size: 16 },
    { dx: 30, dy: -30, rot: 30, color: type === "like" ? "text-sky-400" : type === "angry" ? "text-red-500" : type === "surprised" ? "text-yellow-400" : "text-pink-500", size: 14 },
    { dx: 42, dy: 0, rot: 60, color: type === "like" ? "text-indigo-400" : type === "angry" ? "text-orange-500" : type === "surprised" ? "text-amber-300" : "text-amber-400", size: 14 },
    { dx: 30, dy: 30, rot: 90, color: type === "like" ? "text-blue-400" : type === "angry" ? "text-rose-500" : type === "surprised" ? "text-orange-400" : "text-rose-400", size: 12 },
    { dx: 0, dy: 42, rot: 120, color: type === "like" ? "text-cyan-500" : type === "angry" ? "text-red-600" : type === "surprised" ? "text-yellow-500" : "text-rose-600", size: 14 },
    { dx: -30, dy: 30, rot: 150, color: type === "like" ? "text-sky-300" : type === "angry" ? "text-amber-600" : type === "surprised" ? "text-amber-400" : "text-pink-400", size: 12 },
    { dx: -42, dy: 0, rot: 180, color: type === "like" ? "text-blue-300" : type === "angry" ? "text-orange-400" : type === "surprised" ? "text-yellow-300" : "text-amber-300", size: 14 },
    { dx: -30, dy: -30, rot: 210, color: type === "like" ? "text-indigo-300" : type === "angry" ? "text-rose-400" : type === "surprised" ? "text-amber-200" : "text-rose-400", size: 12 },
    { dx: 18, dy: -38, rot: 15, color: type === "like" ? "text-blue-600" : type === "angry" ? "text-red-700" : type === "surprised" ? "text-yellow-600" : "text-pink-600", size: 10 },
    { dx: -18, dy: -38, rot: -15, color: type === "like" ? "text-cyan-400" : type === "angry" ? "text-orange-600" : type === "surprised" ? "text-amber-500" : "text-amber-400", size: 10 },
  ];

  return (
    <div
      className="absolute pointer-events-none z-50 select-none"
      style={{
        left: heart.x,
        top: heart.y,
      }}
    >
      {/* 1. 像氣球一樣輕柔擺動飄向貼文中央的表情圖標 */}
      <div
        className="absolute left-1/2 bottom-0 animate-balloon-rise transform-gpu drop-shadow-[0_4px_12px_rgba(0,0,0,0.2)]"
        style={{
          ["--tw-heart-dx" as any]: `${deltaX}px`,
          ["--tw-heart-dy" as any]: `${deltaY}px`,
        }}
      >
        <div className="animate-gentle-sway flex items-center justify-center">
          {type === "heart" ? (
            <Heart className="w-8 h-8 text-rose-500 fill-rose-500 drop-shadow-[0_4px_12px_rgba(244,63,94,0.4)]" />
          ) : (
            <ReactionIcon type={type} size="lg" variant="badge" />
          )}
        </div>
      </div>

      {/* 2. 貼文中央處爆破碎片 (Burst Particles) */}
      {showBurstParticles && (
        <div
          className="absolute left-1/2 bottom-0 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
          style={{
            transform: `translate(calc(-50% + ${deltaX}px), ${deltaY}px)`,
          }}
        >
          {particles.map((p, idx) => (
            <div
              key={idx}
              className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 ${p.color} transition-all duration-300 ease-out`}
              style={{
                animation: "heartParticlePop 0.38s cubic-bezier(0.1, 0.8, 0.3, 1) forwards",
                ["--tw-part-x" as any]: `${p.dx}px`,
                ["--tw-part-y" as any]: `${p.dy}px`,
                ["--tw-part-rot" as any]: `${p.rot}deg`,
              }}
            >
              {type === "like" ? (
                <ThumbsUp style={{ width: p.size, height: p.size }} className="fill-current" />
              ) : type === "angry" ? (
                <Angry style={{ width: p.size, height: p.size }} />
              ) : type === "surprised" ? (
                <CircleAlert style={{ width: p.size, height: p.size }} />
              ) : idx % 3 === 0 ? (
                <Sparkles style={{ width: p.size, height: p.size }} className="fill-current" />
              ) : (
                <Heart style={{ width: p.size, height: p.size }} className="fill-current" />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
