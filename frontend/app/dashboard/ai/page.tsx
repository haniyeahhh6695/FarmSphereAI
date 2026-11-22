"use client";

import { useState, useEffect, useRef, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { MessageCircle, Send, Mic, Sparkles, AlertCircle, Bot, User, RotateCcw, AlertTriangle } from "lucide-react";
import DashboardLayout from "../../../components/DashboardLayout";
import { supabase } from "../../../lib/supabase";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

type Message = {
  id: string;
  sender: "user" | "ai";
  text: string;
  timestamp: string;
};

type AiServiceStatus = {
  selectedProvider: string;
  available: boolean;
  isDemonstration: boolean;
  liveAiEnabled: boolean;
  configurationIssue: string | null;
  environment: string;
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

const QUICK_PROMPTS = [
  "🌱 What fertilizer should I apply for tomatoes?",
  "🌦️ How will upcoming rain affect my crop?",
  "🐛 How to treat leaf curl in tomato plants?",
  "📈 What is the market outlook for basmati rice?",
];

const INITIAL_GREETING: Message = {
  id: "m0",
  sender: "ai",
  text: "Namaste! I am your FarmSphere AI assistant. How can I help you with your crop health, weather decisions, or farming practices today?",
  timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
};

function AiChatContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") || "";
  const initialQueryRef = useRef(initialQuery);

  const [input, setInput] = useState(initialQuery);
  const [messages, setMessages] = useState<Message[]>([INITIAL_GREETING]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [aiStatus, setAiStatus] = useState<AiServiceStatus | null>(null);
  const [isListening, setIsListening] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Fetch provider readiness status on mount
  useEffect(() => {
    let isMounted = true;
    async function checkStatus() {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const headers: Record<string, string> = {};
        if (session?.access_token) {
          headers["Authorization"] = `Bearer ${session.access_token}`;
        }

        const res = await fetch(`${API_URL}/api/ai/status`, { headers });
        if (res.ok) {
          const data: AiServiceStatus = await res.json();
          if (isMounted) setAiStatus(data);
        }
      } catch {
        // Leave null on connection error
      }
    }
    checkStatus();
    return () => {
      isMounted = false;
    };
  }, []);

  // Load conversation history on mount
  useEffect(() => {
    let isMounted = true;
    async function loadHistory() {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session?.access_token) return;

        const res = await fetch(`${API_URL}/api/ai/history`, {
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        });
        const data = await res.json();
        if (isMounted && data.messages && Array.isArray(data.messages) && data.messages.length > 0) {
          setMessages(data.messages);
        }
      } catch {
        // Retain initial welcome greeting on fetch error
      }
    }
    loadHistory();
    return () => {
      isMounted = false;
    };
  }, []);

  const clearChatHistory = async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session?.access_token) {
        await fetch(`${API_URL}/api/ai/history`, {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        });
      }
      setMessages([INITIAL_GREETING]);
      setErrorMsg(null);
    } catch {
      setMessages([INITIAL_GREETING]);
    }
  };

  const sendQuestion = useCallback(async (questionText: string) => {
    if (!questionText.trim()) return;

    const userMsg: Message = {
      id: "u-" + Date.now(),
      sender: "user",
      text: questionText.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);
    setErrorMsg(null);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (session?.access_token) {
        headers["Authorization"] = `Bearer ${session.access_token}`;
      }

      const res = await fetch(`${API_URL}/api/ai/chat`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          message: questionText,
          history: messages,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setErrorMsg(data.error || "AI service is currently unavailable.");
      } else {
        const aiMsg: Message = {
          id: "ai-" + Date.now(),
          sender: "ai",
          text: data.reply || "No response received.",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        };
        setMessages((prev) => [...prev, aiMsg]);
      }
    } catch {
      setErrorMsg("Unable to connect to FarmSphere backend server.");
    } finally {
      setLoading(false);
    }
  }, [messages]);

  useEffect(() => {
    const q = initialQueryRef.current;
    if (q) {
      initialQueryRef.current = "";
      sendQuestion(q);
    }
  }, [sendQuestion]);

  const handleVoiceInput = () => {
    if (typeof window !== "undefined") {
      const win = window as unknown as {
        SpeechRecognition?: new () => unknown;
        webkitSpeechRecognition?: new () => unknown;
      };
      const SpeechRecognitionClass = win.SpeechRecognition || win.webkitSpeechRecognition;

      if (!SpeechRecognitionClass) {
        alert("Voice recognition is not supported in your browser. Please use Chrome or Edge.");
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
            setInput(transcript);
            sendQuestion(transcript);
          }
        };

        recognition.onerror = () => setIsListening(false);
        recognition.onend = () => setIsListening(false);
      } catch {
        setIsListening(false);
      }
    }
  };

  const isLiveDisabled = aiStatus !== null && !aiStatus.available;
  const isDemonstration = aiStatus?.isDemonstration ?? false;

  return (
    <div className="mx-auto flex h-[calc(100vh-140px)] max-w-4xl flex-col rounded-[2rem] border border-white/70 bg-white/65 shadow-xl backdrop-blur-xl">
      {/* Header */}
      <div className="flex items-center justify-between rounded-t-[2rem] border-b border-[#16591B]/10 bg-[#16591B] p-6 text-white">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#1DE527]/20 text-[#1DE527]">
            <Sparkles size={20} />
          </div>
          <div>
            <h2 className="text-base font-bold">FarmSphere AI Advisory</h2>
            <p className="text-xs text-white/70">
              {isDemonstration
                ? "Development Prototype · Predefined Demonstration Heuristics"
                : isLiveDisabled
                ? "AI Advisory Service · Currently Offline"
                : "Multilingual Agricultural Companion"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={clearChatHistory}
            className="flex items-center gap-1 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-semibold text-white/90 hover:bg-white/20 transition"
            title="Reset conversation history"
          >
            <RotateCcw size={13} />
            <span className="hidden sm:inline">Reset</span>
          </button>

          {isDemonstration && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-semibold text-amber-200 border border-amber-300/30">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              Mock Mode (Demonstration)
            </span>
          )}

          {isLiveDisabled && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-red-400/20 px-3 py-1 text-xs font-semibold text-red-200 border border-red-300/30">
              <span className="h-2 w-2 rounded-full bg-red-400" />
              Live AI: Unavailable
            </span>
          )}

          {!isDemonstration && !isLiveDisabled && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1DE527]/20 px-3 py-1 text-xs font-semibold text-[#1DE527]">
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#1DE527]" />
              Live AI Active
            </span>
          )}
        </div>
      </div>

      {/* Demonstration Banner */}
      {isDemonstration && (
        <div className="flex items-center justify-between border-b border-amber-200 bg-amber-50 px-6 py-2.5 text-[11px] font-medium text-amber-900">
          <div className="flex items-center gap-2">
            <AlertTriangle size={14} className="shrink-0 text-amber-700" />
            <span>
              <strong>Demonstration Mode Active</strong>: Responses are predefined illustrative templates for testing and UI evaluation. They are <strong>NOT</strong> generated by a live AI model or verified by an agronomist.
            </span>
          </div>
        </div>
      )}

      {/* Unavailable Live AI Banner */}
      {isLiveDisabled && (
        <div className="flex items-center justify-between border-b border-red-200 bg-red-50 px-6 py-3 text-xs font-medium text-red-900">
          <div className="flex items-center gap-2">
            <AlertCircle size={16} className="shrink-0 text-red-600" />
            <span>
              <strong>Live AI Unavailable</strong>: {aiStatus?.configurationIssue || "No operational AI provider configured."}
            </span>
          </div>
        </div>
      )}

      {/* Messages Scroll Area */}
      <div className="flex-1 space-y-4 overflow-y-auto p-6">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex items-start gap-3 ${msg.sender === "user" ? "flex-row-reverse" : "flex-row"}`}
          >
            <div
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                msg.sender === "user" ? "bg-[#16591B] text-white" : "bg-[#1DE527] text-[#12351A]"
              }`}
            >
              {msg.sender === "user" ? <User size={14} /> : <Bot size={14} />}
            </div>
            <div
              className={`max-w-[80%] rounded-2xl p-4 text-xs leading-relaxed shadow-sm ${
                msg.sender === "user"
                  ? "rounded-tr-none bg-[#16591B] text-white"
                  : "rounded-tl-none border border-white/80 bg-white text-[#12351A]"
              }`}
            >
              <p className="whitespace-pre-wrap">{msg.text}</p>
              <p
                className={`mt-2 text-right text-[10px] ${
                  msg.sender === "user" ? "text-white/60" : "text-[#52715A]"
                }`}
              >
                {msg.timestamp}
              </p>
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1DE527] text-[#12351A]">
              <Bot size={14} />
            </div>
            <div className="flex items-center gap-2 rounded-2xl border border-white/80 bg-white p-4 text-xs text-[#52715A] shadow-sm">
              <span className="h-2 w-2 animate-bounce rounded-full bg-[#16591B]" />
              <span className="h-2 w-2 animate-bounce rounded-full bg-[#16591B] [animation-delay:0.2s]" />
              <span className="h-2 w-2 animate-bounce rounded-full bg-[#16591B] [animation-delay:0.4s]" />
              <span className="ml-1">Analyzing farming request...</span>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
            <AlertCircle size={16} className="shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Quick Prompts */}
      <div className="flex gap-2 overflow-x-auto border-t border-[#16591B]/10 bg-white/40 p-3">
        {QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            onClick={() => sendQuestion(prompt.replace(/^[^\s]+\s*/, ""))}
            disabled={loading || isLiveDisabled}
            className="shrink-0 rounded-full border border-[#16591B]/15 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#12351A] shadow-sm transition hover:bg-[#1DE527]/10 disabled:opacity-40"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendQuestion(input);
        }}
        className="flex items-center gap-2 rounded-b-[2rem] border-t border-[#16591B]/10 bg-white/70 p-4"
      >
        <button
          type="button"
          onClick={handleVoiceInput}
          disabled={isLiveDisabled}
          className={`rounded-xl p-3 shadow-sm transition disabled:opacity-40 ${
            isListening ? "animate-pulse bg-[#1DE527] text-[#12351A]" : "bg-[#F2F2E7] text-[#16591B] hover:bg-emerald-100"
          }`}
          title="Voice input"
        >
          <Mic size={18} />
        </button>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={isLiveDisabled}
          placeholder={
            isLiveDisabled
              ? "Live AI service is unavailable..."
              : isDemonstration
              ? "Type an inquiry for mock demonstration (e.g. fertilizer, leaf curl, rain)..."
              : "Type your farming question in English, Hindi, Kannada, Marathi..."
          }
          className="flex-1 rounded-xl border border-[#16591B]/20 bg-white px-4 py-3 text-xs text-[#12351A] outline-none focus:border-[#16591B] disabled:bg-gray-100 disabled:text-gray-400"
        />

        <button
          type="submit"
          disabled={!input.trim() || loading || isLiveDisabled}
          className="rounded-xl bg-[#16591B] p-3 text-white shadow-md transition hover:bg-[#124716] disabled:opacity-40"
        >
          <Send size={18} />
        </button>
      </form>
    </div>
  );
}

export default function AiAssistantPage() {
  return (
    <DashboardLayout pageTitle="AI Assistant">
      <Suspense
        fallback={
          <div className="flex items-center justify-center p-12 text-sm text-[#16591B]">
            <MessageCircle className="mr-2 animate-spin" size={20} /> Loading AI Assistant...
          </div>
        }
      >
        <AiChatContent />
      </Suspense>
    </DashboardLayout>
  );
}
