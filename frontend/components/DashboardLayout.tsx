"use client";

import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import {
  AlertCircle,
  Bell,
  BookOpen,
  Calendar,
  CloudSun,
  Home,
  LogOut,
  MapPin,
  Menu,
  MessageCircle,
  Mic,
  MicOff,
  RefreshCw,
  Settings,
  ShoppingBasket,
  Sprout,
  Users,
  X,
} from "lucide-react";
import { supabase } from "../lib/supabase";

type NavItem = {
  name: string;
  icon: React.ElementType;
  href: string;
  badge?: number;
};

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
  { name: "Logout", icon: LogOut, href: "/login" },
];

const BROWSER_LANG_MAP: Record<string, string> = {
  en: "en-IN",
  hi: "hi-IN",
  kn: "kn-IN",
  mr: "mr-IN",
  te: "te-IN",
};

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

interface SpeechRecognitionErrorEvent extends Event {
  error: string;
  message?: string;
}

interface SpeechRecognitionEvent extends Event {
  resultIndex: number;
  results: {
    length: number;
    item(index: number): SpeechRecognitionResult;
    [index: number]: SpeechRecognitionResult;
  };
}

interface SpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  item(index: number): SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface ISpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  lang: string;
  start(): void;
  stop(): void;
  abort(): void;
  onstart: ((this: ISpeechRecognition, ev: Event) => void) | null;
  onresult: ((this: ISpeechRecognition, ev: SpeechRecognitionEvent) => void) | null;
  onerror: ((this: ISpeechRecognition, ev: SpeechRecognitionErrorEvent) => void) | null;
  onend: ((this: ISpeechRecognition, ev: Event) => void) | null;
}

export default function DashboardLayout({
  children,
  pageTitle = "Farmer Dashboard",
  onVoiceClick,
}: {
  children: React.ReactNode;
  pageTitle?: string;
  onVoiceClick?: (transcript?: string) => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [farmerProfile, setFarmerProfile] = useState<Record<string, unknown> | null>(null);

  // Speech Recognition States
  const [recognitionStatus, setRecognitionStatus] = useState<"idle" | "listening" | "processing" | "error">("idle");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [finalTranscript, setFinalTranscript] = useState("");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<ISpeechRecognition | null>(null);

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
          const resolvedName = profile.name || session.user.user_metadata?.full_name || session.user.user_metadata?.name || "Farmer";
          setFarmerProfile({ ...profile, name: resolvedName });
        } else if (active) {
          const resolvedName = session.user.user_metadata?.full_name || session.user.user_metadata?.name || "Farmer";
          setFarmerProfile({ name: resolvedName, district: "", state: "" });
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

  // Clean up speech recognition on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch (_e) {}
      }
    };
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.replace("/login");
  };

  const handleVoiceAssistant = () => {
    // If currently listening, clicking the mic button stops recognition cleanly
    if (recognitionStatus === "listening" && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (_e) {}
      setRecognitionStatus("processing");
      return;
    }

    if (typeof window === "undefined") return;

    const win = window as unknown as {
      SpeechRecognition?: new () => ISpeechRecognition;
      webkitSpeechRecognition?: new () => ISpeechRecognition;
    };
    const SpeechRecognitionClass = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRecognitionClass) {
      setVoiceError("Voice recognition is not supported in your browser. Please use Chrome, Edge, or Safari.");
      setRecognitionStatus("error");
      return;
    }

    // Cancel any existing recognition session before starting a new one
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch (_e) {}
      recognitionRef.current = null;
    }

    try {
      const recognition = new SpeechRecognitionClass();
      recognitionRef.current = recognition;

      // Use user's preferred language if available
      const userLang = (farmerProfile?.language as string) || "en";
      recognition.lang = BROWSER_LANG_MAP[userLang] || "en-IN";
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      let capturedFinalText = "";

      recognition.onstart = () => {
        setRecognitionStatus("listening");
        setVoiceError(null);
        setInterimTranscript("");
        setFinalTranscript("");
      };

      recognition.onresult = (event: SpeechRecognitionEvent) => {
        let interim = "";
        let final = "";

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const transcriptText = result[0]?.transcript || "";
          if (result.isFinal) {
            final += transcriptText;
          } else {
            interim += transcriptText;
          }
        }

        if (interim) {
          setInterimTranscript(interim);
        }
        if (final) {
          capturedFinalText += (capturedFinalText ? " " : "") + final;
          setFinalTranscript(capturedFinalText);
          setInterimTranscript("");
        }
      };

      recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
        let friendlyErr = "Speech recognition error occurred.";
        switch (event.error) {
          case "not-allowed":
          case "service-not-allowed":
            friendlyErr = "Microphone access denied. Please allow microphone permission in browser settings.";
            break;
          case "no-speech":
            friendlyErr = "No speech detected. Please try again and speak clearly into your microphone.";
            break;
          case "audio-capture":
            friendlyErr = "No microphone found. Please ensure a microphone is connected.";
            break;
          case "network":
            friendlyErr = "Network error during speech recognition. Please check internet connection.";
            break;
          case "language-not-supported":
            friendlyErr = "Selected language is not supported by your browser's speech engine.";
            break;
          default:
            friendlyErr = `Speech recognition error: ${event.error || "Unknown error"}`;
        }
        setVoiceError(friendlyErr);
        setRecognitionStatus("error");
      };

      recognition.onend = () => {
        recognitionRef.current = null;

        const finalText = capturedFinalText.trim();

        // Only navigate if a valid FINAL transcript was received
        if (finalText) {
          setRecognitionStatus("processing");
          // Display final transcript visibly in header for 800ms before navigating
          setTimeout(() => {
            if (onVoiceClick) {
              onVoiceClick(finalText);
            } else {
              router.push(`/dashboard/ai?q=${encodeURIComponent(finalText)}`);
            }
            setTimeout(() => {
              setRecognitionStatus("idle");
              setInterimTranscript("");
              setFinalTranscript("");
            }, 1000);
          }, 800);
        } else {
          // Do not claim success if recognition ended without a final transcript
          setVoiceError("No final transcript was received. Please try speaking again.");
          setRecognitionStatus("error");
        }
      };

      recognition.start();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to initialize speech recognition.";
      setVoiceError(msg);
      setRecognitionStatus("error");
    }
  };

  const farmerName = (farmerProfile?.name as string) || "Farmer";
  const farmerDistrict = (farmerProfile?.district as string) || "";
  const farmerState = (farmerProfile?.state as string) || "";
  const greeting = getGreeting();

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
        {/* Mobile Header / Close */}
        <div className="mb-4 flex items-center justify-between lg:hidden">
          <div className="flex items-center gap-2 text-lg font-bold">
            <Sprout size={20} /> FarmSphere
          </div>
          <button onClick={() => setSidebarOpen(false)} aria-label="Close sidebar">
            <X size={20} />
          </button>
        </div>

        {/* Farmer profile chip */}
        <div className="mt-2 flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1DE527] text-sm font-bold text-[#12351A]">
            {farmerName.charAt(0)}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{farmerName}</p>
            <p className="flex items-center gap-1 truncate text-[11px] text-white/55">
              <MapPin size={10} />
              {farmerDistrict ? `${farmerDistrict}${farmerState ? `, ${farmerState}` : ""}` : "Location Pending"}
            </p>
          </div>
        </div>

        {/* Primary nav */}
        <nav className="mt-6 space-y-1" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <button
                key={item.name}
                onClick={() => {
                  setSidebarOpen(false);
                  router.push(item.href);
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
            const isActive = pathname === item.href;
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
                className={`group flex w-full items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-medium transition-all focus:outline-none focus:ring-2 focus:ring-white/40 ${
                  isActive
                    ? "bg-white/15 text-white"
                    : "text-white/60 hover:bg-white/10 hover:text-white"
                }`}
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
        <header className="sticky top-0 z-20 border-b border-[#16591B]/10 bg-white/50 backdrop-blur-xl">
          <div className="flex items-center justify-between px-6 py-4 lg:px-10">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSidebarOpen(true)}
                className="rounded-xl bg-white/70 p-2 text-[#16591B] shadow-sm focus:outline-none lg:hidden"
                aria-label="Open sidebar menu"
              >
                <Menu size={20} />
              </button>
              <div>
                <p className="text-xs text-[#52715A]">{greeting} 👋</p>
                <h1 className="text-lg font-bold leading-tight">{pageTitle}</h1>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {/* Notification bell */}
              <Link
                href="/dashboard/notifications"
                className="relative rounded-xl bg-white/70 p-2.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-[#1DE527]"
                aria-label="Notifications"
              >
                <Bell size={19} className="text-[#16591B]" />
                <span
                  className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#F93E3E] text-[9px] font-bold text-white"
                  aria-hidden="true"
                >
                  2
                </span>
              </Link>

              {/* Header Microphone / Voice button */}
              <button
                onClick={handleVoiceAssistant}
                className={`relative rounded-xl p-2.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-[#1DE527] ${
                  recognitionStatus === "listening"
                    ? "bg-[#F93E3E] text-white animate-pulse ring-2 ring-[#F93E3E]/40"
                    : recognitionStatus === "processing"
                    ? "bg-[#1DE527] text-[#12351A]"
                    : recognitionStatus === "error"
                    ? "bg-amber-100 text-amber-800"
                    : "bg-white/70 text-[#16591B]"
                }`}
                aria-label="Voice assistant"
                title={
                  recognitionStatus === "listening"
                    ? "Listening... Click to stop"
                    : recognitionStatus === "processing"
                    ? "Processing speech..."
                    : "Click to speak"
                }
              >
                {recognitionStatus === "listening" ? (
                  <MicOff size={19} />
                ) : recognitionStatus === "processing" ? (
                  <RefreshCw size={19} className="animate-spin" />
                ) : (
                  <Mic size={19} />
                )}
              </button>
            </div>
          </div>

          {/* Voice Recognition Live Overlay Banner */}
          {recognitionStatus !== "idle" && (
            <div className="border-t border-[#16591B]/10 bg-white/90 px-6 py-2.5 backdrop-blur-md">
              {recognitionStatus === "listening" && (
                <div className="flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2 text-[#16591B]">
                    <span className="relative flex h-2.5 w-2.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#F93E3E] opacity-75"></span>
                      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#F93E3E]"></span>
                    </span>
                    <span className="font-semibold">Listening...</span>
                    <span className="italic text-[#52715A] truncate max-w-xs sm:max-w-md">
                      {finalTranscript || interimTranscript || "Speak now..."}
                    </span>
                  </div>
                  <button
                    onClick={handleVoiceAssistant}
                    className="rounded-lg bg-[#16591B] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#124716]"
                  >
                    Done / Stop
                  </button>
                </div>
              )}

              {recognitionStatus === "processing" && (
                <div className="flex items-center gap-2 text-xs font-semibold text-[#16591B]">
                  <RefreshCw size={14} className="animate-spin" />
                  <span>Processing: &quot;{finalTranscript || interimTranscript}&quot; ... sending to AI Assistant</span>
                </div>
              )}

              {recognitionStatus === "error" && voiceError && (
                <div className="flex items-center justify-between gap-3 text-xs text-amber-800">
                  <div className="flex items-center gap-2">
                    <AlertCircle size={15} className="shrink-0 text-amber-600" />
                    <span>{voiceError}</span>
                  </div>
                  <button
                    onClick={() => {
                      setRecognitionStatus("idle");
                      setVoiceError(null);
                    }}
                    className="rounded bg-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-300"
                  >
                    Dismiss
                  </button>
                </div>
              )}
            </div>
          )}
        </header>

        {/* Page body */}
        <div className="p-5 lg:p-10">{children}</div>
      </section>
    </main>
  );
}

