"use client";

import { useState, useEffect } from "react";
import { Bell, CheckCircle2 } from "lucide-react";
import DashboardLayout from "../../../components/DashboardLayout";
import { supabase } from "../../../lib/supabase";

type Notification = {
  id: string;
  type: "alert" | "scheme" | "ai" | "reminder";
  title: string;
  body: string;
  time: string;
  read: boolean;
  is_read?: boolean;
};

const SAMPLE_NOTIFICATIONS: Notification[] = [
  {
    id: "n1",
    type: "alert",
    title: "District Advisory: Tomato Leaf Curl",
    body: "Leaf curl viral outbreak reported in tomatoes across Pune district. Inspect under leaves for whitefly activity.",
    time: "2h ago",
    read: false,
  },
  {
    id: "n2",
    type: "scheme",
    title: "PM-KISAN Installment Update",
    body: "16th installment release date announced for registered farmers.",
    time: "5h ago",
    read: false,
  },
  {
    id: "n3",
    type: "ai",
    title: "Smart Moisture Tip",
    body: "Moderate rainfall forecast tomorrow. Pause drip irrigation cycles for 24 hours.",
    time: "Yesterday",
    read: true,
  },
  {
    id: "n4",
    type: "reminder",
    title: "Fertilizer Schedule Reminder",
    body: "Second NPK dose due for your tomato crop stage today.",
    time: "Yesterday",
    read: true,
  },
];

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[]>(SAMPLE_NOTIFICATIONS);

  useEffect(() => {
    async function fetchNotifications() {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (session?.access_token) {
          headers["Authorization"] = `Bearer ${session.access_token}`;
        }

        const res = await fetch("http://localhost:5000/api/notifications", { headers });
        const data = await res.json();

        if (data.notifications && Array.isArray(data.notifications) && data.notifications.length > 0) {
          const mapped = data.notifications.map((n: Notification & { is_read?: boolean }) => ({
            ...n,
            read: n.is_read !== undefined ? n.is_read : n.read,
          }));
          setNotifications(mapped);
        }
      } catch {
        // Fallback to sample notification list
      }
    }

    fetchNotifications();
  }, []);

  const markAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (session?.access_token) {
        headers["Authorization"] = `Bearer ${session.access_token}`;
      }

      await fetch("http://localhost:5000/api/notifications/read-all", {
        method: "PATCH",
        headers,
      });
    } catch {
      // Revert if network error
    }
  };

  const markAsRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (session?.access_token) {
        headers["Authorization"] = `Bearer ${session.access_token}`;
      }

      await fetch(`http://localhost:5000/api/notifications/${encodeURIComponent(id)}/read`, {
        method: "PATCH",
        headers,
      });
    } catch {
      // Revert if network error
    }
  };

  return (
    <DashboardLayout pageTitle="Notifications">
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Banner */}
        <div className="flex items-center justify-between rounded-[2rem] bg-[#16591B] p-6 text-white shadow-xl">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1DE527]">
              <Bell size={14} /> Alerts &amp; Updates
            </div>
            <h2 className="mt-1 text-2xl font-bold">Farm Notifications</h2>
            <p className="mt-1 text-xs text-white/70">
              Stay updated with pest warnings, weather alerts, and crop reminders.
            </p>
          </div>
          <button
            onClick={markAllRead}
            className="flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 text-xs font-semibold transition hover:bg-white/20"
          >
            <CheckCircle2 size={14} /> Mark All Read
          </button>
        </div>

        {/* Notifications List */}
        <div className="rounded-[1.5rem] border border-white/70 bg-white/65 p-6 shadow-lg backdrop-blur-xl">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-bold text-[#12351A]">Inbox</h3>
            <span className="text-xs font-semibold text-[#52715A]">
              {notifications.filter((n) => !n.read).length} unread
            </span>
          </div>

          <div className="space-y-3">
            {notifications.map((n) => (
              <div
                key={n.id}
                onClick={() => markAsRead(n.id)}
                className={`cursor-pointer rounded-2xl border p-4 transition ${
                  n.read ? "border-white/60 bg-white/40" : "border-white/80 bg-white/90 shadow-sm"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        n.type === "alert"
                          ? "bg-red-100 text-red-700"
                          : n.type === "scheme"
                          ? "bg-blue-100 text-blue-700"
                          : n.type === "ai"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {n.type.toUpperCase()}
                    </span>
                    {!n.read && <span className="h-2 w-2 rounded-full bg-[#F93E3E]" />}
                  </div>
                  <span className="text-[11px] text-[#52715A]">{n.time}</span>
                </div>

                <p className={`mt-2 text-sm font-bold ${n.read ? "text-[#52715A]" : "text-[#12351A]"}`}>{n.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-[#52715A]">{n.body}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
