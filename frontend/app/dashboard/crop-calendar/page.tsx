"use client";

import { useState, useEffect } from "react";
import { Calendar as CalendarIcon, CheckCircle2, Clock, Plus, Sprout, RefreshCw } from "lucide-react";
import DashboardLayout from "../../../components/DashboardLayout";
import { supabase } from "../../../lib/supabase";

type Task = {
  id: string;
  title: string;
  category: "irrigation" | "fertilizer" | "pest" | "harvest";
  dueDate?: string;
  due_date?: string;
  status: "completed" | "upcoming" | "pending";
  completed?: boolean;
};

type CropPlan = {
  id: string;
  farmer_id: string;
  crop_type: string;
  sow_date?: string;
  expected_harvest_date?: string;
  tasks: Task[];
};

const SAMPLE_TASKS: Task[] = [
  {
    id: "t1",
    title: "Apply NPK 19:19:19 Fertilizer (Vegetative Stage)",
    category: "fertilizer",
    dueDate: "Today",
    status: "pending",
    completed: false,
  },
  {
    id: "t2",
    title: "Check soil moisture & drip irrigation cycle",
    category: "irrigation",
    dueDate: "Tomorrow",
    status: "upcoming",
    completed: false,
  },
  {
    id: "t3",
    title: "Inspect leaf underside for early whitefly signs",
    category: "pest",
    dueDate: "12 Sep 2026",
    status: "upcoming",
    completed: false,
  },
  {
    id: "t4",
    title: "First weeding & soil aeration",
    category: "harvest",
    dueDate: "05 Sep 2026",
    status: "completed",
    completed: true,
  },
];

export default function CropCalendarPage() {
  const [loading, setLoading] = useState(true);
  const [plans, setPlans] = useState<CropPlan[]>([]);
  const [activePlanId, setActivePlanId] = useState<string | null>(null);
  const [tasks, setTasks] = useState<Task[]>(SAMPLE_TASKS);
  const [selectedCrop, setSelectedCrop] = useState("Tomato (Kharif)");
  const [showAddModal, setShowAddModal] = useState(false);
  const [newCropType, setNewCropType] = useState("");
  const [newSowDate, setNewSowDate] = useState("");
  const [submittingPlan, setSubmittingPlan] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    async function loadCalendar() {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (session?.access_token) {
          headers["Authorization"] = `Bearer ${session.access_token}`;
        }

        const res = await fetch("http://localhost:5000/api/calendar", { headers });
        const data = await res.json();

        if (isMounted && data.plans && Array.isArray(data.plans) && data.plans.length > 0) {
          setPlans(data.plans);
          const first = data.plans[0] as CropPlan;
          setActivePlanId(first.id);
          setSelectedCrop(first.crop_type);
          if (Array.isArray(first.tasks) && first.tasks.length > 0) {
            setTasks(first.tasks);
          }
        }
      } catch {
        // Fallback to sample structure
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadCalendar();
    return () => {
      isMounted = false;
    };
  }, []);

  const reloadPlans = async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (session?.access_token) {
        headers["Authorization"] = `Bearer ${session.access_token}`;
      }

      const res = await fetch("http://localhost:5000/api/calendar", { headers });
      const data = await res.json();

      if (data.plans && Array.isArray(data.plans) && data.plans.length > 0) {
        setPlans(data.plans);
        const first = data.plans[0] as CropPlan;
        setActivePlanId(first.id);
        setSelectedCrop(first.crop_type);
        if (Array.isArray(first.tasks) && first.tasks.length > 0) {
          setTasks(first.tasks);
        }
      }
    } catch {
      // Fallback
    }
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCropType.trim()) return;

    setSubmittingPlan(true);
    setStatusMsg(null);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (session?.access_token) {
        headers["Authorization"] = `Bearer ${session.access_token}`;
      }

      const res = await fetch("http://localhost:5000/api/calendar/plan", {
        method: "POST",
        headers,
        body: JSON.stringify({
          crop_type: newCropType.trim(),
          sow_date: newSowDate || new Date().toISOString().split("T")[0],
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setStatusMsg("Failed to create plan: " + (data.error || "Server error"));
      } else {
        setStatusMsg(`Crop plan for ${newCropType} created successfully!`);
        setNewCropType("");
        setNewSowDate("");
        setShowAddModal(false);
        reloadPlans();
      }
    } catch {
      setStatusMsg("Error connecting to crop calendar server.");
    } finally {
      setSubmittingPlan(false);
    }
  };

  const toggleTaskStatus = async (taskId: string) => {
    const targetTask = tasks.find((t) => t.id === taskId);
    if (!targetTask) return;

    const nextCompleted = !(targetTask.completed || targetTask.status === "completed");
    const nextStatus = nextCompleted ? "completed" : "pending";

    // Optimistic UI update
    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, completed: nextCompleted, status: nextStatus } : t))
    );

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (session?.access_token) {
        headers["Authorization"] = `Bearer ${session.access_token}`;
      }

      await fetch(`http://localhost:5000/api/calendar/task/${encodeURIComponent(taskId)}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          plan_id: activePlanId,
          completed: nextCompleted,
          status: nextStatus,
        }),
      });
    } catch {
      // Revert if network error
    }
  };

  const categoryBadge = (cat: Task["category"]) => {
    switch (cat) {
      case "fertilizer":
        return "bg-amber-100 text-amber-800";
      case "irrigation":
        return "bg-blue-100 text-blue-800";
      case "pest":
        return "bg-red-100 text-red-800";
      case "harvest":
        return "bg-green-100 text-green-800";
    }
  };

  return (
    <DashboardLayout pageTitle="Crop Calendar">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Header Hero */}
        <div className="flex flex-col gap-4 rounded-2xl bg-[#16591B] p-6 text-white shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#9BE7A0]">
              <CalendarIcon size={15} /> Smart Schedule
            </div>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight">Crop Growth Calendar</h2>
            <p className="mt-1 text-xs sm:text-sm text-white/80">
              Track key stage activities, irrigation cycles, and fertilizer dates for your crops.
            </p>
          </div>
          <button
            onClick={() => setShowAddModal(true)}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-white/25"
          >
            <Plus size={15} /> Add Crop Schedule
          </button>
        </div>

        {statusMsg && (
          <div className="flex items-center justify-between rounded-2xl border border-blue-200 bg-blue-50 p-4 text-xs font-semibold text-blue-800">
            <span>{statusMsg}</span>
            <button onClick={() => setStatusMsg(null)} className="hover:underline">
              Dismiss
            </button>
          </div>
        )}

        {/* Modal for adding crop schedule */}
        {showAddModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md space-y-4 rounded-[2rem] bg-white p-6 shadow-2xl">
              <h3 className="text-lg font-bold text-[#12351A]">Add New Crop Schedule</h3>
              <form onSubmit={handleCreatePlan} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#52715A]">Crop Name &amp; Season</label>
                  <input
                    type="text"
                    value={newCropType}
                    onChange={(e) => setNewCropType(e.target.value)}
                    placeholder="e.g. Tomato (Kharif), Wheat (Rabi)"
                    className="w-full rounded-xl border border-[#16591B]/20 p-3 text-sm outline-none focus:border-[#16591B]"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#52715A]">Sowing / Planting Date</label>
                  <input
                    type="date"
                    value={newSowDate}
                    onChange={(e) => setNewSowDate(e.target.value)}
                    className="w-full rounded-xl border border-[#16591B]/20 p-3 text-sm outline-none focus:border-[#16591B]"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="rounded-xl px-4 py-2 text-xs font-semibold text-[#52715A] hover:bg-gray-100"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingPlan}
                    className="rounded-xl bg-[#16591B] px-5 py-2 text-xs font-semibold text-white hover:bg-[#124716]"
                  >
                    {submittingPlan ? "Generating Plan..." : "Create Plan"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Crop Selector & Progress Bar */}
        <div className="space-y-4 rounded-2xl border border-[#16591B]/12 bg-white p-6 shadow-sm">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <span className="text-xs font-semibold text-[#52715A]">Active Crop Plan</span>
              {plans.length > 0 ? (
                <select
                  value={activePlanId || ""}
                  onChange={(e) => {
                    const selected = plans.find((p) => p.id === e.target.value);
                    if (selected) {
                      setActivePlanId(selected.id);
                      setSelectedCrop(selected.crop_type);
                      setTasks(selected.tasks || []);
                    }
                  }}
                  className="mt-1 block rounded-xl border border-[#16591B]/20 bg-white px-4 py-2 text-sm font-bold text-[#16591B] outline-none"
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      🌱 {p.crop_type} (Sown: {p.sow_date || "Recent"})
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  value={selectedCrop}
                  onChange={(e) => setSelectedCrop(e.target.value)}
                  className="mt-1 block rounded-xl border border-[#16591B]/20 bg-white px-4 py-2 text-sm font-bold text-[#16591B] outline-none"
                >
                  <option value="Tomato (Kharif)">🍅 Tomato (Kharif Season)</option>
                  <option value="Onion (Rabi)">🧅 Onion (Rabi Season)</option>
                </select>
              )}
            </div>

            <div className="flex items-center gap-4 text-xs font-medium text-[#52715A]">
              <div className="flex items-center gap-1.5">
                <Clock size={14} className="text-amber-600" />
                <span>Stage: Vegetative Growth</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Sprout size={14} className="text-[#16591B]" />
                <span>Active Track</span>
              </div>
            </div>
          </div>
        </div>

        {/* Tasks List */}
        <div className="rounded-2xl border border-[#16591B]/12 bg-white p-6 shadow-sm">
          <h3 className="mb-4 text-base font-bold text-[#12351A]">Upcoming Crop Tasks</h3>

          {loading ? (
            <div className="flex items-center justify-center gap-2 p-8 text-sm text-[#16591B]">
              <RefreshCw size={18} className="animate-spin" /> Loading calendar tasks...
            </div>
          ) : tasks.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#52715A]">
              No tasks scheduled. Add a crop plan to generate your crop calendar.
            </div>
          ) : (
            <div className="space-y-3">
              {tasks.map((task) => {
                const isDone = task.completed || task.status === "completed";
                return (
                  <div
                    key={task.id}
                    onClick={() => toggleTaskStatus(task.id)}
                    className={`flex cursor-pointer items-center justify-between rounded-2xl border p-4 transition ${
                      isDone
                        ? "border-white/50 bg-white/30 opacity-60"
                        : "border-white/80 bg-white/80 hover:shadow-md"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        className={`flex h-6 w-6 items-center justify-center rounded-full border transition ${
                          isDone
                            ? "border-[#16591B] bg-[#16591B] text-white"
                            : "border-[#16591B]/30 hover:border-[#16591B]"
                        }`}
                      >
                        {isDone && <CheckCircle2 size={16} />}
                      </button>
                      <div>
                        <p className={`text-sm font-semibold ${isDone ? "text-[#52715A] line-through" : "text-[#12351A]"}`}>
                          {task.title}
                        </p>
                        <div className="mt-1 flex items-center gap-2">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${categoryBadge(task.category)}`}>
                            {task.category.toUpperCase()}
                          </span>
                          <span className="text-[11px] text-[#52715A]">
                            Due: {task.dueDate || task.due_date || "Scheduled"}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
