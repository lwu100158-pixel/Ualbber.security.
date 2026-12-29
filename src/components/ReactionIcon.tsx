import React from "react";
import { ThumbsUp, Heart, Angry, CircleAlert } from "lucide-react";
import { ReactionType } from "../types";

export const REACTION_META: Record<
  ReactionType,
  {
    label: string;
    activeTextClass: string;
    badgeBgClass: string;
  }
> = {
  like: {
    label: "讚",
    activeTextClass: "text-blue-500 font-bold",
    badgeBgClass: "bg-blue-500 text-white",
  },
  angry: {
    label: "生氣",
    activeTextClass: "text-rose-600 font-bold",
    badgeBgClass: "bg-rose-600 text-white",
  },
  surprised: {
    label: "驚訝",
    activeTextClass: "text-amber-500 font-bold",
    badgeBgClass: "bg-amber-500 text-white",
  },
  heart: {
    label: "愛心",
    activeTextClass: "text-rose-500 font-bold",
    badgeBgClass: "bg-rose-500 text-white",
  },
};

export const REACTION_ORDER: ReactionType[] = ["like", "heart", "surprised", "angry"];

interface ReactionIconProps {
  type: ReactionType;
  size?: "xs" | "sm" | "md" | "lg";
  variant?: "plain" | "badge";
  className?: string;
}

export const ReactionIcon: React.FC<ReactionIconProps> = ({
  type,
  size = "sm",
  variant = "plain",
  className = "",
}) => {
  if (variant === "badge") {
    const boxClass =
      size === "xs"
        ? "w-3.5 h-3.5"
        : size === "sm"
        ? "w-4 h-4"
        : size === "md"
        ? "w-5 h-5"
        : "w-8 h-8";
    const iconClass =
      size === "xs"
        ? "w-2 h-2"
        : size === "sm"
        ? "w-2.5 h-2.5"
        : size === "md"
        ? "w-3 h-3"
        : "w-4 h-4";

    return (
      <span
        className={`inline-flex items-center justify-center rounded-full shrink-0 shadow-2xs ${boxClass} ${REACTION_META[type].badgeBgClass} ${className}`}
      >
        {type === "like" && <ThumbsUp className={`${iconClass} fill-white`} />}
        {type === "heart" && <Heart className={`${iconClass} fill-white`} />}
        {type === "angry" && <Angry className={iconClass} />}
        {type === "surprised" && <CircleAlert className={iconClass} />}
      </span>
    );
  }

  const iconSizeClass =
    size === "xs"
      ? "w-3.5 h-3.5"
      : size === "sm"
      ? "w-4 h-4"
      : size === "md"
      ? "w-5 h-5"
      : "w-7 h-7";

  if (type === "like") {
    return (
      <ThumbsUp
        className={`${iconSizeClass} text-blue-500 fill-blue-500/20 ${className}`}
      />
    );
  }
  if (type === "heart") {
    return (
      <Heart
        className={`${iconSizeClass} text-rose-500 fill-rose-500 ${className}`}
      />
    );
  }
  if (type === "angry") {
    return (
      <Angry
        className={`${iconSizeClass} text-rose-600 ${className}`}
      />
    );
  }
  return (
    <CircleAlert
      className={`${iconSizeClass} text-amber-500 ${className}`}
    />
  );
};
