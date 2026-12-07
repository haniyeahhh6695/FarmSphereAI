"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  Inbox,
  Info,
  Loader2,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import DashboardLayout from "../../../components/DashboardLayout";
import { supabase } from "../../../lib/supabase";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";
const PAGE_LIMIT = 20;

type NotificationType = "emergency" | "reminder" | "scheme" | "ai" | "system";
type FilterKey = "all" | "unread" | NotificationType;

interface NotificationRecord {
  id: string;
  user_id?: string;
  type: NotificationType | string;
  title: string;
  body: string;
  language?: string;
  is_read: boolean;
  link?: string | null;
  created_at: string;
}

interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

const CATEGORY_META: Record<
  NotificationType,
  {
    label: string;
    Icon: React.ElementType;
    badgeClass: string;
  }
> = {
  emergency: {
    label: "Weather & Alert",
    Icon: AlertTriangle,
    badgeClass: "border-red-200 bg-red-50 text-red-700",
  },
  reminder: {
    label: "Crop Calendar",
    Icon: Calendar,
    badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
  },
  scheme: {
    label: "Market & Scheme",
    Icon: TrendingUp,
    badgeClass: "border-sky-200 bg-sky-50 text-sky-800",
  },
  ai: {
    label: "Farm Activity & AI",
    Icon: Sparkles,
    badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  system: {
    label: "System",
    Icon: Info,
    badgeClass: "border-slate-200 bg-slate-100 text-slate-700",
  },
};

const FILTER_TABS: { key: FilterKey; label: string }[] = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "emergency", label: "Alerts" },
  { key: "reminder", label: "Crop Calendar" },
  { key: "scheme", label: "Market & Schemes" },
  { key: "ai", label: "Farm & AI" },
  { key: "system", label: "System" },
];

function getCategoryMeta(type: string) {
  if (type in CATEGORY_META) {
    return CATEGORY_META[type as NotificationType];
  }
  return {
    label: type ? type.charAt(0).toUpperCase() + type.slice(1) : "Notification",
    Icon: Bell,
    badgeClass: "border-slate-200 bg-slate-100 text-slate-700",
  };
}

function formatRelativeTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "Unknown time";

  const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSeconds < 60) return "Just now";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;
  const diffWeeks = Math.floor(diffDays / 7);
  if (diffWeeks < 5) return `${diffWeeks}w ago`;
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function formatActualDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    totalPages: 0,
    hasMore: false,
  });
  const [activeFilter, setActiveFilter] = useState<FilterKey>("all");
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [markingAll, setMarkingAll] = useState<boolean>(false);
  const [markingIds, setMarkingIds] = useState<Record<string, boolean>>({});
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    type: "error" | "success";
    message: string;
  } | null>(null);

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string> | null> => {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.access_token) {
      return null;
    }

    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
    };
  }, []);

  const fetchNotifications = useCallback(
    async (page = 1, append = false, filter: FilterKey = activeFilter) => {
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setFetchError(null);

      try {
        const headers = await getAuthHeaders();
        if (!headers) {
          setFetchError("Please sign in to view your notifications.");
          if (!append) {
            setNotifications([]);
            setUnreadCount(0);
          }
          return;
        }

        const params = new URLSearchParams({
          page: String(page),
          limit: String(PAGE_LIMIT),
        });
        if (filter === "unread") {
          params.set("unread_only", "true");
        } else if (filter !== "all") {
          params.set("type", filter);
        }

        const res = await fetch(`${API_URL}/api/notifications?${params.toString()}`, {
          headers,
        });

        const data = await res.json().catch(() => null);

        if (!res.ok) {
          throw new Error(data?.error || `Failed to load notifications (HTTP ${res.status}).`);
        }

        const list: NotificationRecord[] = Array.isArray(data?.notifications)
          ? data.notifications
          : [];

        setNotifications((prev) => (append ? [...prev, ...list] : list));
        setUnreadCount(typeof data?.unreadCount === "number" ? data.unreadCount : 0);
        if (data?.pagination) {
          setPagination(data.pagination);
        }
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Unable to load notifications. Please check your connection and try again.";
        setFetchError(message);
        if (!append) {
          setNotifications([]);
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [activeFilter, getAuthHeaders]
  );

  useEffect(() => {
    fetchNotifications(1, false, activeFilter);
  }, [activeFilter, fetchNotifications]);

  const handleMarkAsRead = async (id: string) => {
    const target = notifications.find((n) => n.id === id);
    if (!target || target.is_read || markingIds[id]) return;

    setActionFeedback(null);
    setMarkingIds((prev) => ({ ...prev, [id]: true }));

    // Optimistic update
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));

    try {
      const headers = await getAuthHeaders();
      if (!headers) {
        throw new Error("Your session has expired. Please sign in again.");
      }

      const res = await fetch(
        `${API_URL}/api/notifications/${encodeURIComponent(id)}/read`,
        {
          method: "PATCH",
          headers,
        }
      );

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || "Failed to mark notification as read.");
      }

      // If filtering by unread, remove it cleanly after marking read
      if (activeFilter === "unread") {
        setNotifications((prev) => prev.filter((n) => n.id !== id));
      }
    } catch (err) {
      // Revert optimistic update on failure
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: false } : n))
      );
      setUnreadCount((prev) => prev + 1);
      setActionFeedback({
        type: "error",
        message:
          err instanceof Error ? err.message : "Could not mark notification as read.",
      });
    } finally {
      setMarkingIds((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
  };

  const handleMarkAllRead = async () => {
    if (markingAll || unreadCount === 0) return;

    setActionFeedback(null);
    setMarkingAll(true);

    const previousNotifications = notifications;
    const previousUnreadCount = unreadCount;

    // Optimistic update
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);

    try {
      const headers = await getAuthHeaders();
      if (!headers) {
        throw new Error("Your session has expired. Please sign in again.");
      }

      const res = await fetch(`${API_URL}/api/notifications/read-all`, {
        method: "PATCH",
        headers,
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || "Failed to mark all notifications as read.");
      }

      if (activeFilter === "unread") {
        setNotifications([]);
      }

      setActionFeedback({
        type: "success",
        message: "All notifications marked as read.",
      });
    } catch (err) {
      // Revert optimistic update
      setNotifications(previousNotifications);
      setUnreadCount(previousUnreadCount);
      setActionFeedback({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "Could not mark all notifications as read.",
      });
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <DashboardLayout pageTitle="Notifications">
      <div className="mx-auto max-w-4xl space-y-5">
        {/* Banner */}
        <div className="flex flex-col gap-4 rounded-2xl bg-[#16591B] p-6 text-white shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#9BE7A0]">
              <Bell size={15} /> Alerts &amp; Updates
            </div>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight">Farm Notifications</h2>
            <p className="mt-1 text-xs sm:text-sm text-white/80">
              Weather alerts, crop calendar reminders, market updates, and farm activity notices.
            </p>
          </div>
          <button
            type="button"
            onClick={handleMarkAllRead}
            disabled={markingAll || unreadCount === 0 || loading}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-white/25 focus:outline-none focus:ring-2 focus:ring-white/40 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {markingAll ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <CheckCircle2 size={14} />
            )}
            {markingAll ? "Marking..." : "Mark All Read"}
          </button>
        </div>

        {/* Main Inbox Card */}
        <div className="rounded-2xl border border-[#16591B]/12 bg-white p-4 shadow-sm sm:p-6">
          {/* Header & Filter Tabs */}
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <h3 className="text-base font-bold text-[#12351A]">Inbox</h3>
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  unreadCount > 0
                    ? "bg-[#F93E3E]/10 text-[#F93E3E]"
                    : "bg-[#16591B]/10 text-[#16591B]"
                }`}
              >
                {unreadCount} unread
              </span>
            </div>
            <button
              type="button"
              onClick={() => fetchNotifications(1, false, activeFilter)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 self-start rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#52715A] transition hover:bg-white/70 hover:text-[#12351A] focus:outline-none focus:ring-2 focus:ring-[#16591B]/30 disabled:opacity-50 sm:self-auto"
              aria-label="Refresh notifications"
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
          </div>

          {/* Category Filter Pills */}
          <div
            className="mb-4 flex flex-wrap gap-1.5"
            role="tablist"
            aria-label="Filter notifications by category"
          >
            {FILTER_TABS.map((tab) => {
              const isSelected = activeFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveFilter(tab.key)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-[#16591B]/30 ${
                    isSelected
                      ? "bg-[#16591B] text-white shadow-sm"
                      : "bg-white/70 text-[#52715A] hover:bg-white hover:text-[#12351A]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Action Feedback Banner */}
          {actionFeedback && (
            <div
              role="alert"
              className={`mb-4 flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                actionFeedback.type === "error"
                  ? "border-red-200 bg-red-50 text-red-700"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800"
              }`}
            >
              <span className="flex items-center gap-2">
                {actionFeedback.type === "error" ? (
                  <AlertCircle size={14} className="shrink-0" />
                ) : (
                  <CheckCircle2 size={14} className="shrink-0" />
                )}
                {actionFeedback.message}
              </span>
              <button
                type="button"
                onClick={() => setActionFeedback(null)}
                className="text-xs font-semibold underline opacity-80 hover:opacity-100"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Loading Skeletons */}
          {loading ? (
            <div className="space-y-3" aria-label="Loading notifications">
              {[1, 2, 3, 4].map((item) => (
                <div
                  key={item}
                  className="animate-pulse rounded-2xl border border-white/70 bg-white/60 p-4"
                >
                  <div className="flex items-center justify-between">
                    <div className="h-5 w-28 rounded-full bg-[#16591B]/10" />
                    <div className="h-3 w-20 rounded bg-[#16591B]/10" />
                  </div>
                  <div className="mt-3 h-4 w-3/5 rounded bg-[#16591B]/15" />
                  <div className="mt-2 h-3 w-full rounded bg-[#16591B]/10" />
                  <div className="mt-1.5 h-3 w-4/5 rounded bg-[#16591B]/10" />
                </div>
              ))}
            </div>
          ) : fetchError ? (
            /* Error State */
            <div className="rounded-2xl border border-red-200 bg-red-50/80 p-6 text-center">
              <AlertCircle size={28} className="mx-auto text-red-600" />
              <p className="mt-2 text-sm font-bold text-red-900">
                Unable to load notifications
              </p>
              <p className="mt-1 text-xs text-red-700">{fetchError}</p>
              <button
                type="button"
                onClick={() => fetchNotifications(1, false, activeFilter)}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#16591B] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#124715] focus:outline-none focus:ring-2 focus:ring-[#1DE527]"
              >
                <RefreshCw size={13} /> Retry
              </button>
            </div>
          ) : notifications.length === 0 ? (
            /* Empty State */
            <div className="rounded-2xl border border-white/70 bg-white/50 p-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#16591B]/10 text-[#16591B]">
                <Inbox size={22} />
              </div>
              <p className="mt-3 text-sm font-bold text-[#12351A]">
                {activeFilter === "all"
                  ? "No notifications yet"
                  : "No matching notifications"}
              </p>
              <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#52715A]">
                {activeFilter === "all"
                  ? "When weather alerts, crop calendar reminders, market updates, or system notices arrive for your farm, they will appear here."
                  : "There are no notifications in this category right now."}
              </p>
              {activeFilter !== "all" && (
                <button
                  type="button"
                  onClick={() => setActiveFilter("all")}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#16591B] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#124715]"
                >
                  View all notifications
                </button>
              )}
            </div>
          ) : (
            /* Notification Feed */
            <div className="space-y-3">
              {notifications.map((n) => {
                const { label, Icon, badgeClass } = getCategoryMeta(n.type);
                const isMarking = Boolean(markingIds[n.id]);
                const safeInternalLink =
                  typeof n.link === "string" && n.link.startsWith("/") ? n.link : null;

                return (
                  <article
                    key={n.id}
                    className={`rounded-2xl border p-4 transition ${
                      n.is_read
                        ? "border-white/60 bg-white/45"
                        : "border-[#1DE527]/45 bg-white/95 shadow-sm"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badgeClass}`}
                        >
                          <Icon size={12} />
                          {label}
                        </span>
                        {!n.is_read && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#F93E3E]">
                            <span
                              className="h-2 w-2 rounded-full bg-[#F93E3E]"
                              aria-hidden="true"
                            />
                            Unread
                          </span>
                        )}
                      </div>
                      <time
                        dateTime={n.created_at}
                        title={formatActualDate(n.created_at)}
                        className="text-[11px] text-[#52715A]"
                      >
                        {formatRelativeTime(n.created_at)}
                        {formatActualDate(n.created_at)
                          ? ` · ${formatActualDate(n.created_at)}`
                          : ""}
                      </time>
                    </div>

                    <h4
                      className={`mt-2 text-sm font-bold ${
                        n.is_read ? "text-[#52715A]" : "text-[#12351A]"
                      }`}
                    >
                      {n.title}
                    </h4>
                    <p className="mt-1 text-xs leading-relaxed text-[#52715A]">
                      {n.body}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        {safeInternalLink && (
                          <Link
                            href={safeInternalLink}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#16591B] hover:underline"
                          >
                            View details <ArrowUpRight size={12} />
                          </Link>
                        )}
                      </div>

                      {!n.is_read && (
                        <button
                          type="button"
                          onClick={() => handleMarkAsRead(n.id)}
                          disabled={isMarking}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#16591B]/20 bg-[#16591B]/5 px-3 py-1.5 text-xs font-semibold text-[#16591B] transition hover:bg-[#16591B] hover:text-white focus:outline-none focus:ring-2 focus:ring-[#16591B]/30 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {isMarking ? (
                            <Loader2 size={12} className="animate-spin" />
                          ) : (
                            <Check size={12} />
                          )}
                          {isMarking ? "Updating..." : "Mark as read"}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}

              {/* Pagination */}
              {pagination.hasMore && (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() =>
                      fetchNotifications(pagination.page + 1, true, activeFilter)
                    }
                    disabled={loadingMore}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#16591B]/20 bg-white/80 px-5 py-2 text-xs font-semibold text-[#16591B] transition hover:bg-white focus:outline-none focus:ring-2 focus:ring-[#16591B]/30 disabled:opacity-50"
                  >
                    {loadingMore && <Loader2 size={13} className="animate-spin" />}
                    {loadingMore
                      ? "Loading more..."
                      : `Load more (${notifications.length} of ${pagination.total})`}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
