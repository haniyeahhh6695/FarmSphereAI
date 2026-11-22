"use client";

import Link from "next/link";
import {
  ArrowRight,
  Bell,
  BookOpen,
  Calendar,
  CloudSun,
  Droplets,
  Home,
  Leaf,
  LogOut,
  MapPin,
  MessageCircle,
  Mic,
  Settings,
  ShoppingBasket,
  Sprout,
  TrendingUp,
  Users,
  Wind,
  Zap,
} from "lucide-react";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";

// ─────────────────────────────────────────────────────────
// Types & Helpers
// ─────────────────────────────────────────────────────────

type NavItem = {
  name: string;
  icon: React.ElementType;
  href: string;
  badge?: number;
};

type QuickPrompt = {
  emoji: string;
  label: string;
};

type Notification = {
  id: string;
  type: "alert" | "scheme" | "ai" | "reminder";
  title: string;
  body: string;
  time: string;
  read: boolean;
};

type MarketRow = {
  crop: string;
  price: string;
  unit: string;
  change: "up" | "down" | "stable";
  pct: string;
};

interface SpeechRecognitionEvent {
  results: {
    [key: number]: {
      [key: number]: {
        transcript: string;
      };
    };
  };
}

function calculateProfileCompletion(profile: Record<string, unknown> | null): number {
  if (!profile) return 0;
  let filled = 0;
  const totalFields = 6;

  if (profile.name && typeof profile.name === "string" && profile.name.trim()) filled++;
  if (profile.state && typeof profile.state === "string" && profile.state.trim()) filled++;
  if (profile.district && typeof profile.district === "string" && profile.district.trim()) filled++;
  if (profile.land_size_acres !== null && profile.land_size_acres !== undefined && Number(profile.land_size_acres) > 0) filled++;
  if (profile.soil_type && typeof profile.soil_type === "string" && profile.soil_type.trim()) filled++;
  if (profile.primary_crops && Array.isArray(profile.primary_crops) && profile.primary_crops.length > 0) filled++;

  return Math.round((filled / totalFields) * 100);
}

// ─────────────────────────────────────────────────────────
// Static placeholder data
// ─────────────────────────────────────────────────────────

const NAV_ITEMS: NavItem[] = [
  { name: "Dashboard", icon: Home, href: "/dashboard" },
  { name: "AI Assistant", icon: MessageCircle, href: "/dashboard/ai" },
  { name: "My Farm", icon: Sprout, href: "/dashboard/farm" },
  { name: "Crop Calendar", icon: Calendar, href: "/dashboard/crop-calendar" },
  { name: "Weather", icon: CloudSun, href: "/dashboard/weather" },
  { name: "Market Prices", icon: ShoppingBasket, href: "/dashboard/market" },
  { name: "Consultants", icon: Users, href: "/dashboard/consultants" },
  { name: "Community", icon: BookOpen, href: "/dashboard/community" },
];

const BOTTOM_NAV: NavItem[] = [
  { name: "Settings", icon: Settings, href: "/dashboard/settings" },
  { name: "Logout", icon: LogOut, href: "/logout" },
];

const QUICK_PROMPTS: QuickPrompt[] = [
  { emoji: "🌱", label: "Crop health tips" },
  { emoji: "🌦️", label: "Weather impact" },
  { emoji: "🐛", label: "Pest problems" },
  { emoji: "📈", label: "Market prices" },
  { emoji: "💧", label: "Irrigation advice" },
  { emoji: "🏛️", label: "Government schemes" },
];

const NOTIFICATIONS: Notification[] = [
  {
    id: "n1",
    type: "alert",
    title: "District Alert",
    body: "Leaf curl reported in tomatoes across Pune district this week.",
    time: "2h ago",
    read: false,
  },
  {
    id: "n2",
    type: "scheme",
    title: "PM-KISAN Installment",
    body: "Your next PM-KISAN installment is due on 1 September.",
    time: "5h ago",
    read: false,
  },
  {
    id: "n3",
    type: "ai",
    title: "AI Tip",
    body: "Heavy rain forecast tomorrow. Consider harvesting ripe tomatoes today.",
    time: "Yesterday",
    read: true,
  },
  {
    id: "n4",
    type: "reminder",
    title: "Consultation Tomorrow",
    body: "Your appointment with Dr. Ramesh Patil is at 2:00 PM.",
    time: "Yesterday",
    read: true,
  },
];

const MARKET_ROWS: MarketRow[] = [
  { crop: "Tomato", price: "₹1,840", unit: "per quintal", change: "up", pct: "+4.2%" },
  { crop: "Onion", price: "₹2,100", unit: "per quintal", change: "down", pct: "-1.8%" },
  { crop: "Rice (Basmati)", price: "₹3,650", unit: "per quintal", change: "stable", pct: "0.0%" },
  { crop: "Wheat", price: "₹2,275", unit: "per quintal", change: "up", pct: "+0.9%" },
];

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function notifTypeStyle(type: Notification["type"]): string {
  switch (type) {
    case "alert":
      return "bg-red-50 text-red-600 border-red-100";
    case "scheme":
      return "bg-blue-50 text-blue-600 border-blue-100";
    case "ai":
      return "bg-[#1DE527]/10 text-[#16591B] border-[#1DE527]/20";
    case "reminder":
      return "bg-amber-50 text-amber-600 border-amber-100";
  }
}

function notifDotColor(type: Notification["type"]): string {
  switch (type) {
    case "alert":   return "bg-red-500";
    case "scheme":  return "bg-blue-500";
    case "ai":      return "bg-[#1DE527]";
    case "reminder": return "bg-amber-500";
  }
}

function changeColor(change: MarketRow["change"]): string {
  if (change === "up")     return "text-[#16591B]";
  if (change === "down")   return "text-[#F93E3E]";
  return "text-[#52715A]";
}

function changeBg(change: MarketRow["change"]): string {
  if (change === "up")   return "bg-[#1DE527]/10";
  if (change === "down") return "bg-red-50";
  return "bg-[#F2F2E7]";
}

function GlassCard({
  children,
  className = "",
  onClick,
}: {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  return (
    <div
      onClick={onClick}
      className={`rounded-[1.5rem] border border-white/70 bg-white/65 shadow-lg backdrop-blur-xl ${className}`}
    >
      {children}
    </div>
  );
}

function SectionHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex items-start justify-between">
      <div>
        <h2 className="text-base font-bold text-[#12351A]">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-[#52715A]">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeNav, setActiveNav] = useState("Dashboard");
  const [aiInput, setAiInput] = useState("");
  const [farmerProfile, setFarmerProfile] = useState<Record<string, unknown> | null>(null);
  const [isListening, setIsListening] = useState(false);

  useEffect(() => {
    let active = true;

    async function checkAuthAndLoadProfile() {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session && active) {
        router.replace("/login");
        return;
      }

      if (session?.user && active) {
        const { data: profile } = await supabase
          .from("farmer_profiles")
          .select("*")
          .eq("user_id", session.user.id)
          .maybeSingle();

        if (profile && active) {
          setFarmerProfile(profile);
        }
        setLoadingAuth(false);
      }
    }

    checkAuthAndLoadProfile();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session && active) {
        router.replace("/login");
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [router]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.replace("/login");
  };

  const handleVoiceAssistant = () => {
    if (typeof window !== "undefined") {
      const win = window as unknown as {
        SpeechRecognition?: new () => unknown;
        webkitSpeechRecognition?: new () => unknown;
      };
      const SpeechRecognitionClass = win.SpeechRecognition || win.webkitSpeechRecognition;

      if (!SpeechRecognitionClass) {
        alert("Voice recognition is not supported in your browser. Please use Google Chrome or Edge.");
        return;
      }

      try {
        const recognition = new SpeechRecognitionClass() as {
          lang: string;
          interimResults: boolean;
          maxAlternatives: number;
          start: () => void;
          onresult: (event: SpeechRecognitionEvent) => void;
          onerror: () => void;
          onend: () => void;
        };

        recognition.lang = "en-IN";
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;

        setIsListening(true);
        recognition.start();

        recognition.onresult = (event: SpeechRecognitionEvent) => {
          setIsListening(false);
          const transcript = event.results[0][0].transcript;
          if (transcript) {
            router.push(`/dashboard/ai?q=${encodeURIComponent(transcript)}`);
          }
        };

        recognition.onerror = () => setIsListening(false);
        recognition.onend = () => setIsListening(false);
      } catch {
        setIsListening(false);
      }
    }
  };

  const handleAiSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (aiInput.trim()) {
      router.push(`/dashboard/ai?q=${encodeURIComponent(aiInput.trim())}`);
    }
  };

  const unreadCount = NOTIFICATIONS.filter((n) => !n.read).length;
  const greeting = getGreeting();

  const farmerName = (farmerProfile?.name as string) || "Farmer";
  const farmerDistrict = (farmerProfile?.district as string) || "Pune";
  const farmerState = (farmerProfile?.state as string) || "Maharashtra";
  const farmerCrops: string[] =
    farmerProfile?.primary_crops && Array.isArray(farmerProfile.primary_crops) && farmerProfile.primary_crops.length > 0
      ? (farmerProfile.primary_crops as string[])
      : [];
  const farmerLandAcres = farmerProfile?.land_size_acres !== null && farmerProfile?.land_size_acres !== undefined ? Number(farmerProfile.land_size_acres) : 0;
  const profileCompletionPct = calculateProfileCompletion(farmerProfile);

  if (loadingAuth) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F2F2E7] text-[#16591B]">
        <div className="flex flex-col items-center gap-3">
          <Sprout className="animate-bounce" size={40} />
          <p className="text-sm font-semibold">Loading your farm dashboard...</p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F2F2E7] text-[#12351A]">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/30 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex h-full w-64 flex-col overflow-y-auto bg-[#16591B] p-6 text-white transition-transform duration-300 lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Mobile close button */}
        <button
          onClick={() => setSidebarOpen(false)}
          className="mb-4 self-end rounded-lg p-1 text-white/70 hover:bg-white/10 lg:hidden"
          aria-label="Close sidebar"
        >
          ✕
        </button>

        {/* Brand */}
        <div className="flex items-center gap-2 text-lg font-bold">
          <Sprout className="text-[#1DE527]" size={24} />
          <span>FarmSphere AI</span>
        </div>

        {/* Farmer profile chip */}
        <div className="mt-6 flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1DE527] text-sm font-bold text-[#12351A]">
            {farmerName.charAt(0)}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{farmerName}</p>
            <p className="flex items-center gap-1 truncate text-[11px] text-white/55">
              <MapPin size={10} />
              {farmerDistrict}, {farmerState}
            </p>
          </div>
        </div>

        {/* Primary nav */}
        <nav className="mt-6 space-y-1" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.name;
            return (
              <button
                key={item.name}
                onClick={() => {
                  setActiveNav(item.name);
                  setSidebarOpen(false);
                  if (item.href && item.href !== "/dashboard") {
                    router.push(item.href);
                  }
                }}
                className={`group flex w-full items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-medium transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-white/40 ${
                  isActive
                    ? "bg-white/15 text-white"
                    : "text-white/65 hover:bg-white/10 hover:text-white"
                }`}
                aria-current={isActive ? "page" : undefined}
              >
                <Icon
                  size={17}
                  className={`shrink-0 transition-transform duration-150 ${
                    isActive ? "" : "group-hover:scale-110"
                  }`}
                />
                <span className="truncate">{item.name}</span>
                {item.badge ? (
                  <span className="ml-auto flex h-5 w-5 items-center justify-center rounded-full bg-[#F93E3E] text-[10px] font-bold">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Bottom nav */}
        <div className="mt-auto space-y-1 border-t border-white/10 pt-4">
          {BOTTOM_NAV.map((item) => {
            const Icon = item.icon;
            const isLogout = item.name === "Logout";
            return (
              <button
                key={item.name}
                onClick={() => {
                  setSidebarOpen(false);
                  if (isLogout) {
                    handleLogout();
                  } else {
                    router.push(item.href);
                  }
                }}
                className="group flex w-full items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-medium text-white/60 transition-all hover:bg-white/10 hover:text-white focus:outline-none focus:ring-2 focus:ring-white/40"
              >
                <Icon size={17} className="shrink-0 transition-transform group-hover:scale-110" />
                {item.name}
              </button>
            );
          })}
        </div>
      </aside>

      {/* Main content */}
      <section className="min-h-screen lg:ml-64">
        {/* Top bar */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[#16591B]/10 bg-white/50 px-6 py-4 backdrop-blur-xl lg:px-10">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-[#16591B] hover:bg-white/80 lg:hidden"
              aria-label="Open menu"
            >
              ☰
            </button>
            <div>
              <p className="text-xs text-[#52715A]">{greeting} 👋</p>
              <h1 className="text-lg font-bold leading-tight">Farmer Dashboard</h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Notification bell */}
            <button
              onClick={() => router.push("/dashboard/notifications")}
              className="relative rounded-xl bg-white/70 p-2.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-[#1DE527]"
              aria-label={`Notifications — ${unreadCount} unread`}
            >
              <Bell size={19} className="text-[#16591B]" />
              {unreadCount > 0 && (
                <span
                  className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#F93E3E] text-[9px] font-bold text-white"
                  aria-hidden="true"
                >
                  {unreadCount}
                </span>
              )}
            </button>

            {/* Voice button */}
            <button
              onClick={handleVoiceAssistant}
              className={`rounded-xl p-2.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-[#1DE527] ${
                isListening ? "animate-pulse bg-[#1DE527] text-[#12351A]" : "bg-white/70 text-[#16591B]"
              }`}
              aria-label="Voice assistant"
              title={isListening ? "Listening..." : "Click to speak"}
            >
              <Mic size={19} />
            </button>
          </div>
        </header>

        {/* Page body */}
        <div className="space-y-8 p-5 lg:p-10">
          {/* 1. Today's Farm Summary hero */}
          <div className="relative overflow-hidden rounded-[2rem] bg-[#16591B] p-8 text-white shadow-2xl lg:p-10">
            {/* Decorative circles */}
            <div className="pointer-events-none absolute -right-10 -top-10 h-52 w-52 rounded-full bg-white/5" />
            <div className="pointer-events-none absolute -bottom-8 right-16 h-36 w-36 rounded-full bg-white/5" />
            <div className="pointer-events-none absolute bottom-4 right-4 h-16 w-16 rounded-full bg-[#1DE527]/20" />

            <div className="relative max-w-2xl">
              <p className="text-xs font-medium uppercase tracking-widest text-white/50">
                Today&apos;s Farm Summary
              </p>

              <h2 className="mt-2 text-2xl font-bold lg:text-3xl">
                {greeting}, {farmerName}! 🌱
              </h2>

              <p className="mt-3 max-w-md text-sm leading-7 text-white/70">
                Here&apos;s everything you need to stay informed, make smarter
                decisions, and grow better today.
              </p>

              {/* Crop tags */}
              <div className="mt-5 flex flex-wrap gap-2">
                {farmerCrops.length > 0 ? (
                  farmerCrops.map((crop) => (
                    <span
                      key={crop}
                      className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium"
                    >
                      <Sprout size={11} />
                      {crop}
                    </span>
                  ))
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium">
                    <Sprout size={11} />
                    No crops added yet
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium">
                  <MapPin size={11} />
                  {farmerLandAcres > 0 ? `${farmerLandAcres} acres` : "Land size pending"} · {farmerDistrict}
                </span>
              </div>
            </div>
          </div>

          {/* 2. Quick-stat cards */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {/* Weather */}
            <GlassCard
              onClick={() => router.push("/dashboard/weather")}
              className="cursor-pointer p-5 transition-all hover:-translate-y-1 hover:shadow-xl"
            >
              <div className="flex items-start justify-between">
                <div className="rounded-xl bg-[#4FC3F7]/15 p-3 text-[#0d6fa3]">
                  <CloudSun size={21} />
                </div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#52715A]">
                  Weather
                </span>
              </div>
              <p className="mt-5 text-3xl font-bold tracking-tight">--°C</p>
              <p className="mt-1 text-xs text-[#52715A]">
                Weather data coming soon
              </p>
              <div className="mt-4 flex items-center gap-3 text-xs text-[#52715A]">
                <span className="flex items-center gap-1">
                  <Droplets size={11} />
                  --%
                </span>
                <span className="flex items-center gap-1">
                  <Wind size={11} />
                  -- km/h
                </span>
              </div>
            </GlassCard>

            {/* My Farm / Crops */}
            <GlassCard
              onClick={() => router.push("/dashboard/farm")}
              className="cursor-pointer p-5 transition-all hover:-translate-y-1 hover:shadow-xl"
            >
              <div className="flex items-start justify-between">
                <div className="rounded-xl bg-[#1DE527]/10 p-3 text-[#16591B]">
                  <Sprout size={21} />
                </div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#52715A]">
                  My Farm
                </span>
              </div>
              <p className="mt-5 text-3xl font-bold tracking-tight">
                {farmerCrops.length}
              </p>
              <p className="mt-1 text-xs text-[#52715A]">
                Crops registered
              </p>
              <div className="mt-4 flex flex-wrap gap-1">
                {farmerCrops.length > 0 ? (
                  farmerCrops.map((c) => (
                    <span
                      key={c}
                      className="rounded-full bg-[#1DE527]/10 px-2 py-0.5 text-[10px] font-medium text-[#16591B]"
                    >
                      {c}
                    </span>
                  ))
                ) : (
                  <span className="text-[10px] text-[#52715A]">
                    Add crops in profile
                  </span>
                )}
              </div>
            </GlassCard>

            {/* Market */}
            <GlassCard
              onClick={() => router.push("/dashboard/market")}
              className="cursor-pointer p-5 transition-all hover:-translate-y-1 hover:shadow-xl"
            >
              <div className="flex items-start justify-between">
                <div className="rounded-xl bg-amber-50 p-3 text-amber-600">
                  <ShoppingBasket size={21} />
                </div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#52715A]">
                  Market
                </span>
              </div>
              <p className="mt-5 text-3xl font-bold tracking-tight">--</p>
              <p className="mt-1 text-xs text-[#52715A]">
                Market data coming soon
              </p>
              <div className="mt-4 flex items-center gap-1 text-[11px] text-[#52715A]">
                <TrendingUp size={11} />
                Live mandi prices soon
              </div>
            </GlassCard>

            {/* Notifications */}
            <GlassCard
              onClick={() => router.push("/dashboard/notifications")}
              className="cursor-pointer p-5 transition-all hover:-translate-y-1 hover:shadow-xl"
            >
              <div className="flex items-start justify-between">
                <div className="rounded-xl bg-[#F93E3E]/10 p-3 text-[#F93E3E]">
                  <Bell size={21} />
                </div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#52715A]">
                  Notifications
                </span>
              </div>
              <p className="mt-5 text-3xl font-bold tracking-tight">
                {unreadCount}
              </p>
              <p className="mt-1 text-xs text-[#52715A]">
                Unread alerts
              </p>
              <div className="mt-4 flex items-center gap-1 text-[11px] font-medium text-[#F93E3E]">
                <Zap size={11} />
                {unreadCount} need your attention
              </div>
            </GlassCard>
          </div>

          {/* 3. AI Assistant + Farm Profile row */}
          <div className="grid gap-6 xl:grid-cols-3">
            {/* AI Assistant panel */}
            <GlassCard className="p-7 xl:col-span-2">
              <SectionHeader
                title="Ask FarmSphere AI"
                subtitle="Get intelligent farming guidance in your language"
                action={
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1DE527]/15 px-3 py-1 text-[11px] font-semibold text-[#16591B]">
                    <Zap size={10} />
                    Powered by Gemini
                  </span>
                }
              />

              {/* Input area */}
              <form onSubmit={handleAiSubmit} className="rounded-2xl bg-[#F2F2E7] p-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#16591B] text-white">
                    <MessageCircle size={16} />
                  </div>
                  <input
                    type="text"
                    value={aiInput}
                    onChange={(e) => setAiInput(e.target.value)}
                    placeholder="What would you like help with today?"
                    className="flex-1 bg-transparent text-sm text-[#12351A] placeholder:text-[#52715A] focus:outline-none"
                    aria-label="Ask FarmSphere AI"
                  />
                  <button
                    type="submit"
                    className="shrink-0 rounded-xl bg-[#16591B] p-2.5 text-white shadow-sm transition hover:bg-[#124716] focus:outline-none focus:ring-2 focus:ring-[#1DE527]"
                    aria-label="Send message"
                  >
                    <ArrowRight size={15} />
                  </button>
                </div>

                {/* Quick prompt chips */}
                <div className="mt-4 flex flex-wrap gap-2">
                  {QUICK_PROMPTS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => router.push(`/dashboard/ai?q=${encodeURIComponent(p.label)}`)}
                      className="rounded-full bg-white px-3 py-1.5 text-[11px] font-medium text-[#12351A] shadow-sm transition hover:bg-[#1DE527]/10 hover:shadow focus:outline-none focus:ring-2 focus:ring-[#1DE527]"
                    >
                      {p.emoji} {p.label}
                    </button>
                  ))}
                </div>
              </form>

              {/* Open full assistant button */}
              <button
                onClick={() => router.push("/dashboard/ai")}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#16591B] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#124716] focus:outline-none focus:ring-2 focus:ring-[#1DE527]"
              >
                <MessageCircle size={16} />
                Open Full AI Assistant
                <ArrowRight size={14} className="ml-auto" />
              </button>
            </GlassCard>

            {/* Farm Profile completion */}
            <GlassCard className="p-7">
              <SectionHeader
                title="Farm Profile"
                subtitle="Complete your farm details"
              />

              {/* Avatar + name */}
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#1DE527]/15 text-[#16591B]">
                  <Leaf size={22} />
                </div>
                <div>
                  <p className="font-semibold">{farmerName}</p>
                  <p className="text-xs text-[#52715A]">
                    {farmerDistrict}, {farmerState}
                  </p>
                </div>
              </div>

              {/* Farm stats */}
              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-[#F2F2E7] p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#52715A]">
                    Crops
                  </p>
                  <p className="mt-1 text-lg font-bold">{farmerCrops.length}</p>
                </div>
                <div className="rounded-xl bg-[#F2F2E7] p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#52715A]">
                    Land
                  </p>
                  <p className="mt-1 text-lg font-bold">{farmerLandAcres} ac</p>
                </div>
              </div>

              {/* Profile completion progress */}
              <div className="mt-5">
                <div className="flex justify-between text-xs">
                  <span className="text-[#52715A]">Profile completion</span>
                  <span className="font-bold text-[#16591B]">
                    {profileCompletionPct}%
                  </span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#16591B]/10">
                  <div
                    className="h-full rounded-full bg-[#16591B] transition-all duration-500"
                    style={{ width: `${profileCompletionPct}%` }}
                    role="progressbar"
                    aria-valuenow={profileCompletionPct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Profile completion"
                  />
                </div>
                <p className="mt-1.5 text-[10px] text-[#52715A]">
                  Add soil type, crop details &amp; farm photo to unlock AI
                  recommendations.
                </p>
              </div>

              <Link
                href="/dashboard/farm"
                className="mt-5 flex w-full items-center justify-center rounded-xl bg-[#16591B] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#124716] focus:outline-none focus:ring-2 focus:ring-[#1DE527]"
              >
                {profileCompletionPct === 100 ? "Edit Farm Profile" : "Complete Farm Profile"}
              </Link>
            </GlassCard>
          </div>

          {/* 4. Notifications + Market row */}
          <div className="grid gap-6 xl:grid-cols-2">
            {/* Recent notifications */}
            <GlassCard className="p-7">
              <SectionHeader
                title="Recent Notifications"
                subtitle="Alerts, reminders &amp; AI tips"
                action={
                  <button
                    onClick={() => router.push("/dashboard/notifications")}
                    className="text-xs font-semibold text-[#16591B] hover:underline focus:outline-none"
                  >
                    View all
                  </button>
                }
              />

              <ul className="space-y-3" aria-label="Notifications">
                {NOTIFICATIONS.map((n) => (
                  <li key={n.id}>
                    <div
                      onClick={() => router.push("/dashboard/notifications")}
                      className={`flex cursor-pointer gap-3 rounded-2xl border p-4 transition hover:shadow-md ${
                        n.read
                          ? "border-white/60 bg-white/40"
                          : "border-white/80 bg-white/70"
                      }`}
                    >
                      {/* Type dot */}
                      <div className="flex flex-col items-center pt-1">
                        <span
                          className={`h-2.5 w-2.5 shrink-0 rounded-full ${notifDotColor(n.type)}`}
                          aria-hidden="true"
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold ${notifTypeStyle(n.type)}`}
                          >
                            {n.type === "ai"
                              ? "AI Tip"
                              : n.type.charAt(0).toUpperCase() + n.type.slice(1)}
                          </span>
                          <span className="shrink-0 text-[10px] text-[#52715A]">
                            {n.time}
                          </span>
                        </div>
                        <p
                          className={`mt-1.5 text-xs font-semibold ${
                            n.read ? "text-[#52715A]" : "text-[#12351A]"
                          }`}
                        >
                          {n.title}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-[#52715A]">
                          {n.body}
                        </p>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </GlassCard>

            {/* Market price placeholder */}
            <GlassCard className="p-7">
              <SectionHeader
                title="Market Prices"
                subtitle="Indicative mandi prices — live data coming soon"
                action={
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-600">
                    <TrendingUp size={9} />
                    Indicative
                  </span>
                }
              />

              <div className="overflow-hidden rounded-2xl border border-white/60">
                {/* Table header */}
                <div className="grid grid-cols-3 bg-[#F2F2E7] px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider text-[#52715A]">
                  <span>Crop</span>
                  <span className="text-center">Price</span>
                  <span className="text-right">Change</span>
                </div>

                {/* Rows */}
                <ul>
                  {MARKET_ROWS.map((row, i) => (
                    <li
                      key={row.crop}
                      onClick={() => router.push("/dashboard/market")}
                      className={`grid cursor-pointer grid-cols-3 items-center px-4 py-3.5 text-sm transition hover:bg-[#F2F2E7]/60 ${
                        i < MARKET_ROWS.length - 1
                          ? "border-b border-[#16591B]/5"
                          : ""
                      }`}
                    >
                      <span className="font-medium text-[#12351A]">
                        {row.crop}
                      </span>
                      <div className="text-center">
                        <p className="font-bold">{row.price}</p>
                        <p className="text-[10px] text-[#52715A]">{row.unit}</p>
                      </div>
                      <div className="flex justify-end">
                        <span
                          className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${changeBg(
                            row.change
                          )} ${changeColor(row.change)}`}
                        >
                          {row.pct}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <p className="mt-4 text-center text-[11px] text-[#52715A]">
                Live Agmarknet prices will replace these placeholders when the
                market API is connected.
              </p>

              <button
                onClick={() => router.push("/dashboard/market")}
                className="mt-3 w-full rounded-xl border border-[#16591B]/20 bg-white/50 px-4 py-2.5 text-sm font-semibold text-[#16591B] transition hover:bg-[#16591B] hover:text-white focus:outline-none focus:ring-2 focus:ring-[#1DE527]"
              >
                View Full Market Prices
              </button>
            </GlassCard>
          </div>
        </div>
      </section>
    </main>
  );
}