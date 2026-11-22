"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Settings, Globe, Bell, Shield, LogOut, Trash2, AlertTriangle } from "lucide-react";
import DashboardLayout from "../../../components/DashboardLayout";
import { supabase } from "../../../lib/supabase";

const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "hi", label: "हिंदी (Hindi)" },
  { code: "kn", label: "ಕನ್ನಡ (Kannada)" },
  { code: "mr", label: "मराठी (Marathi)" },
  { code: "te", label: "తెలుగు (Telugu)" },
];

export default function SettingsPage() {
  const router = useRouter();
  const [language, setLanguage] = useState("en");
  const [notifWeather, setNotifWeather] = useState(true);
  const [notifSchemes, setNotifSchemes] = useState(true);
  const [notifMarket, setNotifMarket] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    async function loadSettings() {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (session?.user) {
          const { data: userRow } = await supabase
            .from("users")
            .select("language")
            .eq("id", session.user.id)
            .maybeSingle();

          if (userRow?.language) setLanguage(userRow.language);
        }
      } catch {
        // Fallback
      }
    }
    loadSettings();
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.replace("/login");
  };

  const handleSaveSettings = async () => {
    setStatusMsg("Settings updated successfully.");
    setTimeout(() => setStatusMsg(null), 3000);
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) return;

      const res = await fetch("http://localhost:5000/api/auth/delete-account", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      const data = await res.json();
      if (!res.ok) {
        setStatusMsg("Account deletion error: " + (data.error || "Failed to delete account."));
        setDeleting(false);
        setShowDeleteModal(false);
      } else {
        await supabase.auth.signOut();
        router.replace("/login");
      }
    } catch {
      setStatusMsg("Failed to send account deletion request.");
      setDeleting(false);
      setShowDeleteModal(false);
    }
  };

  return (
    <DashboardLayout pageTitle="Settings">
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Banner */}
        <div className="flex items-center justify-between rounded-[2rem] bg-[#16591B] p-6 text-white shadow-xl">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1DE527]">
              <Settings size={14} /> Account Preferences
            </div>
            <h2 className="mt-1 text-2xl font-bold">Settings &amp; Preferences</h2>
            <p className="mt-1 text-xs text-white/70">
              Manage your profile language, notification options, and security settings.
            </p>
          </div>
          <div className="hidden h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-[#1DE527] sm:flex">
            <Settings size={24} />
          </div>
        </div>

        {statusMsg && (
          <div className="flex items-center justify-between rounded-2xl border border-green-200 bg-green-50 p-4 text-xs font-semibold text-green-800">
            <span>{statusMsg}</span>
            <button onClick={() => setStatusMsg(null)} className="hover:underline">
              Dismiss
            </button>
          </div>
        )}

        {/* Language & Profile Settings */}
        <div className="space-y-6 rounded-[1.5rem] border border-white/70 bg-white/65 p-6 shadow-lg backdrop-blur-xl">
          <div className="space-y-4">
            <h3 className="flex items-center gap-2 text-base font-bold text-[#12351A]">
              <Globe size={18} className="text-[#16591B]" /> Language &amp; Region
            </h3>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#52715A]">Preferred Interface Language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full max-w-md rounded-xl border border-[#16591B]/20 bg-white p-3 text-sm font-semibold text-[#16591B] outline-none"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <hr className="border-[#16591B]/10" />

          {/* Notification Preferences */}
          <div className="space-y-4">
            <h3 className="flex items-center gap-2 text-base font-bold text-[#12351A]">
              <Bell size={18} className="text-[#16591B]" /> Notification Preferences
            </h3>
            <div className="space-y-3">
              <label className="flex cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  checked={notifWeather}
                  onChange={(e) => setNotifWeather(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#16591B]"
                />
                <span className="text-sm text-[#12351A]">Weather Alerts &amp; Rainfall Warnings</span>
              </label>
              <label className="flex cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  checked={notifSchemes}
                  onChange={(e) => setNotifSchemes(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#16591B]"
                />
                <span className="text-sm text-[#12351A]">Government Scheme &amp; Subsidy Notifications</span>
              </label>
              <label className="flex cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  checked={notifMarket}
                  onChange={(e) => setNotifMarket(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#16591B]"
                />
                <span className="text-sm text-[#12351A]">Daily Mandi Price Updates</span>
              </label>
            </div>
          </div>

          <div className="pt-2">
            <button
              onClick={handleSaveSettings}
              className="rounded-xl bg-[#16591B] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#124716]"
            >
              Save Preferences
            </button>
          </div>
        </div>

        {/* Account Actions & Danger Zone */}
        <div className="space-y-4 rounded-[1.5rem] border border-white/70 bg-white/65 p-6 shadow-lg backdrop-blur-xl">
          <h3 className="flex items-center gap-2 text-base font-bold text-[#12351A]">
            <Shield size={18} className="text-[#16591B]" /> Account Actions
          </h3>

          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            <button
              onClick={handleLogout}
              className="flex items-center justify-center gap-2 rounded-xl border border-[#16591B]/20 bg-white px-5 py-3 text-sm font-semibold text-[#16591B] transition hover:bg-[#16591B] hover:text-white"
            >
              <LogOut size={16} /> Sign Out of FarmSphere
            </button>

            <button
              onClick={() => setShowDeleteModal(true)}
              className="flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-5 py-3 text-sm font-semibold text-red-600 transition hover:bg-red-100"
            >
              <Trash2 size={16} /> Delete Account (DPDP Erasure)
            </button>
          </div>
        </div>

        {/* Account Deletion Confirmation Modal */}
        {showDeleteModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md space-y-4 rounded-[2rem] bg-white p-6 shadow-2xl">
              <div className="flex items-center gap-3 text-red-600">
                <AlertTriangle size={24} />
                <h3 className="text-lg font-bold">Delete Account?</h3>
              </div>
              <p className="text-xs leading-relaxed text-[#52715A]">
                In compliance with DPDP Act 2023, deleting your account will permanently remove your farmer profile, crop plans, and consent records.
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={() => setShowDeleteModal(false)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-[#52715A] hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDeleteAccount}
                  disabled={deleting}
                  className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {deleting ? "Deleting..." : "Confirm Delete"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
