import React, { useEffect, useState, useRef } from "react";
import {
  Bell,
  Sparkles,
  CheckCircle2,
  Heart,
  MessageCircle,
  ShieldCheck,
  ArrowRight,
  CheckCheck,
  Flag,
  AlertOctagon,
  UserCheck,
  UserX,
  Mail,
  Send,
  ExternalLink,
  AtSign,
  UserPlus,
  UserCheck2,
  Check,
  X as XIcon,
  Crown,
  Users,
  Building2,
  BarChart3,
} from "lucide-react";
import { Notification, User } from "../types";
import { checkIsAdmin } from "../utils";
import { LegalFooter } from "./LegalFooter";
import { TermTab } from "./TermsModal";
import { showToast } from "../lib/appDialog";

interface NotificationsPageProps {
  notifications: Notification[];
  currentUser: User;
  onMarkAllRead: () => void;
  onSelectPost: (postId: string, openComments?: boolean) => void;
  onOpenFeedbackReply?: (notif: Notification) => void;
  onRequestManualReview?: (notifId: string, userReason: string) => void;
  onAdminResolveReview?: (notifId: string, action: "approve" | "reject") => void;
  onOpenTerms?: (tab: TermTab) => void;
  onAcceptFriendRequest?: (notif: Notification) => void;
  onRejectFriendRequest?: (notif: Notification) => void;
}

function formatNotificationTime(dateStr: string): string {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;

  const now = new Date();
  const isToday =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();

  const timeText = d.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  if (isToday) {
    return timeText;
  }

  const yearPrefix = d.getFullYear() !== now.getFullYear() ? `${d.getFullYear()}年` : "";
  return `${yearPrefix}${d.getMonth() + 1}月${d.getDate()}日 ${timeText}`;
}

export const NotificationsPage: React.FC<NotificationsPageProps> = ({
  notifications,
  currentUser,
  onMarkAllRead,
  onSelectPost,
  onOpenFeedbackReply,
  onRequestManualReview,
  onAdminResolveReview,
  onOpenTerms,
  onAcceptFriendRequest,
  onRejectFriendRequest,
}) => {
  const [reviewingNotifId, setReviewingNotifId] = useState<string | null>(null);
  const [appealReason, setAppealReason] = useState("");
  const latestNotificationRef = useRef<HTMLDivElement>(null);
  const onMarkAllReadRef = useRef(onMarkAllRead);
  onMarkAllReadRef.current = onMarkAllRead;
  const markedUnreadIdsRef = useRef<Set<string>>(new Set());

  // Auto-scroll to the latest notification when entering the notifications page
  useEffect(() => {
    if (notifications.length > 0) {
      const timer = setTimeout(() => {
        latestNotificationRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      }, 100);
      return () => clearTimeout(timer);
    }
  }, []);

  // Auto-mark notifications as read when viewing notifications page
  useEffect(() => {
    const newUnread = notifications.filter(
      (n) => !n.read && !markedUnreadIdsRef.current.has(n.id)
    );
    if (newUnread.length > 0) {
      newUnread.forEach((n) => markedUnreadIdsRef.current.add(n.id));
      onMarkAllReadRef.current();
    }
  }, [notifications]);

  const handleSendManualReview = (notifId: string) => {
    if (!onRequestManualReview) return;
    onRequestManualReview(notifId, appealReason.trim() || "請求官方 ualbber 團隊人工覆核");
    setReviewingNotifId(null);
    setAppealReason("");
  };

  const isAdmin = checkIsAdmin(currentUser);
  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleManualMarkAllRead = () => {
    if (unreadCount === 0) return;
    notifications.forEach((n) => {
      if (!n.read) markedUnreadIdsRef.current.add(n.id);
    });
    onMarkAllRead();
    showToast("已將所有通知標示為已讀", "success");
  };

  return (
    <div className="max-w-xl mx-auto p-4 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2.5 bg-white p-3.5 sm:p-4 rounded-3xl border border-slate-100 shadow-xs">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center font-bold shrink-0">
            <Bell className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-800 leading-tight">通知中心</h2>
            {isAdmin && (
              <span className="inline-flex items-center gap-1 text-[10px] bg-purple-100 text-purple-800 font-bold px-2 py-0.5 rounded-full whitespace-nowrap mt-1 max-w-full">
                <Crown className="w-3 h-3 text-purple-600 shrink-0" />
                <span className="truncate">ualbber 官方管理團隊</span>
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleManualMarkAllRead}
          disabled={unreadCount === 0}
          className={`flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-xl transition-colors whitespace-nowrap shrink-0 ${
            unreadCount > 0
              ? "text-emerald-600 hover:text-emerald-700 bg-emerald-50 hover:bg-emerald-100 cursor-pointer"
              : "text-slate-400 bg-slate-100 cursor-default"
          }`}
        >
          <CheckCheck className="w-3.5 h-3.5 shrink-0" />
          <span>{unreadCount > 0 ? `全部已讀 (${unreadCount})` : "全部已讀"}</span>
        </button>
      </div>

      {/* Notifications List */}
      <div className="space-y-2.5">
        {notifications.length === 0 ? (
          <div className="bg-white p-8 rounded-3xl text-center border border-slate-100 text-slate-400 space-y-2">
            <Bell className="w-8 h-8 mx-auto stroke-1 text-slate-300" />
            <p className="text-xs">目前沒有任何通知訊息</p>
          </div>
        ) : (
          notifications.map((n, index) => (
            <div
              key={n.id}
              ref={index === 0 ? latestNotificationRef : undefined}
              className={`p-4 rounded-2xl border transition-all relative ${
                !n.read
                  ? "bg-emerald-50/60 border-emerald-200 shadow-xs"
                  : "bg-white border-slate-100 hover:border-slate-200"
              }`}
            >
              <div className="flex items-start gap-3">
                {/* Icon based on notification type */}
                <div className="mt-0.5 shrink-0">
                  {n.type === "moderation_complete" && (
                    <div className="w-8 h-8 rounded-xl bg-emerald-500 text-white flex items-center justify-center shadow-xs">
                      <Sparkles className="w-4 h-4 fill-white/20" />
                    </div>
                  )}
                  {n.type === "appeal_complete" && (
                    <div className="w-8 h-8 rounded-xl bg-purple-600 text-white flex items-center justify-center shadow-xs">
                      <ShieldCheck className="w-4 h-4" />
                    </div>
                  )}
                  {n.type === "report_result" && (
                    <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
                      <Flag className="w-4 h-4" />
                    </div>
                  )}
                  {n.type === "penalty_notice" && (
                    <div className="w-8 h-8 rounded-xl bg-rose-600 text-white flex items-center justify-center shadow-xs">
                      <AlertOctagon className="w-4 h-4" />
                    </div>
                  )}
                  {n.type === "manual_review_request" && (
                    <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-xs">
                      <Mail className="w-4 h-4" />
                    </div>
                  )}
                  {n.type === "like" && (
                    <div className="w-8 h-8 rounded-xl bg-rose-500 text-white flex items-center justify-center shadow-xs">
                      <Heart className="w-4 h-4 fill-white" />
                    </div>
                  )}
                  {n.type === "comment" && (
                    <div className="w-8 h-8 rounded-xl bg-teal-500 text-white flex items-center justify-center shadow-xs">
                      <MessageCircle className="w-4 h-4" />
                    </div>
                  )}
                  {n.type === "mention" && (
                    <div className="w-8 h-8 rounded-xl bg-purple-500 text-white flex items-center justify-center shadow-xs">
                      <AtSign className="w-4 h-4" />
                    </div>
                  )}
                  {n.type === "friend_request" && (
                    <div className="w-8 h-8 rounded-xl bg-teal-500 text-white flex items-center justify-center shadow-xs">
                      <UserPlus className="w-4 h-4" />
                    </div>
                  )}
                  {n.type === "friend_accept" && (
                    <div className="w-8 h-8 rounded-xl bg-emerald-500 text-white flex items-center justify-center shadow-xs">
                      <UserCheck2 className="w-4 h-4" />
                    </div>
                  )}
                  {n.type === "system" && (
                    <div
                      className={`w-8 h-8 rounded-xl text-white flex items-center justify-center shadow-xs ${
                        /排程貼文/.test(n.title || "")
                          ? "bg-emerald-500"
                          : "bg-slate-700"
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                  )}
                  {n.type === "page_approved" && (
                    <div className="w-8 h-8 rounded-xl bg-emerald-500 text-white flex items-center justify-center shadow-xs">
                      <Building2 className="w-4 h-4" />
                    </div>
                  )}
                  {n.type === "page_rejected" && (
                    <div className="w-8 h-8 rounded-xl bg-rose-500 text-white flex items-center justify-center shadow-xs">
                      <XIcon className="w-4 h-4" />
                    </div>
                  )}
                  {n.type === "page_post" && (
                    <div className="w-8 h-8 rounded-xl bg-teal-500 text-white flex items-center justify-center shadow-xs">
                      <Building2 className="w-4 h-4" />
                    </div>
                  )}
                  {n.type === "poll_result" && (
                    <div className="w-8 h-8 rounded-xl bg-indigo-500 text-white flex items-center justify-center shadow-xs">
                      <BarChart3 className="w-4 h-4" />
                    </div>
                  )}
                  {![
                    "moderation_complete",
                    "appeal_complete",
                    "report_result",
                    "penalty_notice",
                    "manual_review_request",
                    "like",
                    "comment",
                    "mention",
                    "friend_request",
                    "friend_accept",
                    "system",
                    "page_approved",
                    "page_rejected",
                    "page_post",
                    "poll_result",
                  ].includes(n.type) && (
                    <div className="w-8 h-8 rounded-xl bg-slate-600 text-white flex items-center justify-center shadow-xs">
                      <Bell className="w-4 h-4" />
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-xs font-bold text-slate-800 leading-snug min-w-0 break-words">{n.title}</h4>
                    <span
                      className="text-[10px] text-slate-400 whitespace-nowrap shrink-0 mt-0.5"
                      title={new Date(n.createdAt).toLocaleString("zh-TW")}
                    >
                      {formatNotificationTime(n.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{n.message}</p>

                  {n.ageRating && (
                    <div className="inline-block mt-1 bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-md">
                      分級判定：{n.ageRating} ({n.stage || "安全審查"})
                    </div>
                  )}

                  {/* Friend Request Action Buttons */}
                  {n.type === "friend_request" && (
                    <div className="pt-2">
                      {n.friendRequestStatus === "accepted" ? (
                        <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] text-emerald-800 font-bold flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>已成為好友</span>
                          <Users className="w-3.5 h-3.5 text-emerald-600" />
                        </div>
                      ) : n.friendRequestStatus === "rejected" ? (
                        <div className="p-2 bg-slate-100 border border-slate-200 rounded-xl text-[11px] text-slate-500 font-bold">
                          已拒絕好友邀請
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => onAcceptFriendRequest?.(n)}
                            className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold rounded-xl transition-all shadow-xs flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>同意加為好友</span>
                          </button>
                          <button
                            onClick={() => onRejectFriendRequest?.(n)}
                            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold rounded-xl transition-all flex items-center gap-1 cursor-pointer"
                          >
                            <XIcon className="w-3.5 h-3.5" />
                            <span>拒絕</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Manual Review Appeal Action for Penalty Notices */}
                  {n.type === "penalty_notice" && (
                    <div className="pt-2">
                      {n.appealStatus === "pending" ? (
                        <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900 font-semibold flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-amber-600" />
                          已申請人工審查（案件已提交至 ualbber 官方團隊）
                        </div>
                      ) : n.appealStatus === "approved" ? (
                        <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] text-emerald-900 font-semibold flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          官方人工複審結果：申訴通過，處罰已解除！
                        </div>
                      ) : n.appealStatus === "rejected" ? (
                        <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-[11px] text-rose-900 font-semibold">
                          官方人工複審結果：維護 AI 原判（維持處分）。
                        </div>
                      ) : (
                        <div>
                          {reviewingNotifId === n.id ? (
                            <div className="space-y-2 p-3 bg-amber-50/80 border border-amber-200 rounded-2xl mt-1">
                              <label className="block text-[11px] font-bold text-amber-900">
                                向 ualbber 官方管理團隊說明申訴事由：
                              </label>
                              <textarea
                                value={appealReason}
                                onChange={(e) => setAppealReason(e.target.value)}
                                placeholder="請說明認為處分不合理的具體原因..."
                                className="w-full p-2 bg-white border border-amber-200 rounded-xl text-xs text-slate-800 focus:outline-none resize-none h-16"
                              />
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  onClick={() => setReviewingNotifId(null)}
                                  className="px-2.5 py-1 text-slate-600 font-semibold text-xs hover:bg-slate-200/50 rounded-lg cursor-pointer"
                                >
                                  取消
                                </button>
                                <button
                                  onClick={() => handleSendManualReview(n.id)}
                                  className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                                >
                                  <Send className="w-3 h-3" />
                                  送出人工審查申請
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              onClick={() => setReviewingNotifId(n.id)}
                              className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
                            >
                              <Mail className="w-3.5 h-3.5 text-amber-600" />
                              <span>請求 ualbber 官方團隊人工審查</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Admin Resolution Panel for Manual Review Requests */}
                  {n.type === "manual_review_request" && isAdmin && (
                    <div className="mt-2.5 p-3 bg-slate-900 text-white rounded-2xl space-y-2">
                      <div className="text-[11px] font-bold text-amber-400 flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5">
                          <Crown className="w-3.5 h-3.5 text-amber-400" />
                          <span>管理員專屬審核 (ualbber_official)</span>
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {n.appealStatus === "approved"
                            ? "已審定：撤銷處分"
                            : n.appealStatus === "rejected"
                            ? "已審定：維持原判"
                            : "待審核案"}
                        </span>
                      </div>
                      {n.appealReason && (
                        <p className="text-xs bg-white/10 p-2 rounded-xl italic text-slate-200">
                          用戶申訴理由："{n.appealReason}"
                        </p>
                      )}

                      {n.appealStatus === "pending" || !n.appealStatus ? (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            onClick={() => onAdminResolveReview?.(n.id, "approve")}
                            className="flex-1 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1 cursor-pointer transition-colors"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            核准 (撤銷封鎖/禁言)
                          </button>
                          <button
                            onClick={() => onAdminResolveReview?.(n.id, "reject")}
                            className="flex-1 py-1.5 bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1 cursor-pointer transition-colors"
                          >
                            <UserX className="w-3.5 h-3.5" />
                            駁回 (維持原處分)
                          </button>
                        </div>
                      ) : (
                        <div className="text-[11px] text-emerald-400 font-bold pt-1">
                          此審查案件已結案。
                        </div>
                      )}
                    </div>
                  )}
                  {/* Button to go to post / replies / feedback reply channel */}
                  {n.postId ? (
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() =>
                          onSelectPost(n.postId!, n.type === "comment" || n.type === "mention")
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>
                          {n.type === "comment" || n.type === "mention"
                            ? "前往查看回覆"
                            : "前往貼文"}
                        </span>
                      </button>
                    </div>
                  ) : (
                    (Boolean(n.feedbackId) ||
                      n.id?.startsWith("notif_fb_") ||
                      n.id?.startsWith("notif_fbchat_") ||
                      (n.type === "system" && /反饋|客服頻道/.test(n.title || ""))) &&
                    onOpenFeedbackReply && (
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => onOpenFeedbackReply(n)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>前往查看回覆</span>
                        </button>
                      </div>
                    )
                  )}
                </div>

                {n.postId ? (
                  <button
                    type="button"
                    onClick={() =>
                      onSelectPost(n.postId!, n.type === "comment" || n.type === "mention")
                    }
                    className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 shrink-0 cursor-pointer"
                    title={
                      n.type === "comment" || n.type === "mention"
                        ? "前往查看回覆"
                        : "前往貼文"
                    }
                  >
                    <ArrowRight className="w-4 h-4 text-slate-400" />
                  </button>
                ) : (
                  (Boolean(n.feedbackId) ||
                    n.id?.startsWith("notif_fb_") ||
                    n.id?.startsWith("notif_fbchat_") ||
                    (n.type === "system" && /反饋|客服頻道/.test(n.title || ""))) &&
                  onOpenFeedbackReply && (
                    <button
                      type="button"
                      onClick={() => onOpenFeedbackReply(n)}
                      className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 shrink-0 cursor-pointer"
                      title="前往查看回覆"
                    >
                      <ArrowRight className="w-4 h-4 text-slate-400" />
                    </button>
                  )
                )}
              </div>
            </div>
          ))
        )}
      </div>

      <LegalFooter onOpenTerms={onOpenTerms} />
    </div>
  );
};

