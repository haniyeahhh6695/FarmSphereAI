"use client";

import { useState, useEffect, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Bug,
  Calendar,
  CheckCircle2,
  CloudSun,
  Compass,
  Droplets,
  ExternalLink,
  FileText,
  FlaskConical,
  Globe,
  History,
  Info,
  Landmark,
  Loader2,
  Printer,
  Search,
  Share2,
  ShieldCheck,
  ShoppingBasket,
  Users,
  Wheat,
} from "lucide-react";
import DashboardLayout from "../../../components/DashboardLayout";
import SearchableSelect from "../../../components/SearchableSelect";
import {
  AGRICULTURAL_CROPS,
  INDIAN_STATES,
  SCHEME_FOCUS_OPTIONS,
  getDistrictsForState,
  normalizeDistrictName,
} from "../../../lib/agri-options";
import { supabase } from "../../../lib/supabase";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

interface TopicFieldOption {
  value: string;
  label: string;
}

interface TopicField {
  name: string;
  label: string;
  type: "text" | "select" | "textarea" | "state" | "district" | "crop" | "focus";
  required: boolean;
  placeholder?: string;
  defaultValue?: string;
  options?: TopicFieldOption[];
}

interface HubTopic {
  id: string;
  title: string;
  shortTitle: string;
  description: string;
  dedicatedPath: string | null;
  fields: TopicField[];
}

interface LanguageOption {
  code: string;
  label: string;
}

interface ReportSource {
  name: string;
  url?: string;
  attribution?: string;
  note?: string;
  fetchedAt?: string;
  status?: string;
}

interface ReportSection {
  heading: string;
  items: string[];
}

interface ReportTable {
  title: string;
  columns: string[];
  rows: string[][];
}

interface HubReport {
  id: string;
  topicId: string;
  topicTitle: string;
  language: string;
  title: string;
  summary: string;
  aiEnhanced?: boolean;
  aiSummary?: string | null;
  sections: ReportSection[];
  tables?: ReportTable[];
  cautions?: string[];
  assumptions?: string[];
  missingData?: string[];
  sources: ReportSource[];
  generatedAt: string;
}

const TOPIC_ICONS: Record<string, React.ElementType> = {
  weather: CloudSun,
  market: ShoppingBasket,
  diseases: Bug,
  soil: FlaskConical,
  calendar: Calendar,
  irrigation: Droplets,
  schemes: Landmark,
  practices: BookOpen,
  harvest: Wheat,
};

function HubWorkbench() {
  const searchParams = useSearchParams();
  const initialTopicParam = searchParams.get("topic");
  const initialQueryParam = searchParams.get("q");

  const [topics, setTopics] = useState<HubTopic[]>([]);
  const [languages, setLanguages] = useState<LanguageOption[]>([
    { code: "en", label: "English" },
    { code: "hi", label: "हिन्दी (Hindi)" },
    { code: "kn", label: "ಕನ್ನಡ (Kannada)" },
    { code: "mr", label: "मराठी (Marathi)" },
    { code: "te", label: "తెలుగు (Telugu)" },
  ]);
  const [selectedTopicId, setSelectedTopicId] = useState<string>(
    initialTopicParam || "weather"
  );
  const [selectedLanguage, setSelectedLanguage] = useState<string>("en");
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [defaults, setDefaults] = useState<Record<string, string>>({});
  const [searchQuery, setSearchQuery] = useState<string>(initialQueryParam || "");

  const [loadingTopics, setLoadingTopics] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const [report, setReport] = useState<HubReport | null>(null);
  const [history, setHistory] = useState<HubReport[]>([]);
  const [showHistory, setShowHistory] = useState<boolean>(false);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(false);

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string> | null> => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.access_token) return null;
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
    };
  }, []);

  const applyDefaultsToFields = useCallback(
    (topic: HubTopic | undefined, baseDefaults: Record<string, string>) => {
      if (!topic) return;
      const nextValues: Record<string, string> = {};
      for (const field of topic.fields) {
        if (field.name === "district" && baseDefaults.district) {
          nextValues[field.name] = normalizeDistrictName(baseDefaults.district);
        } else if (field.name === "state" && baseDefaults.state) {
          const matchedState = INDIAN_STATES.find(
            (s) => s.toLowerCase() === baseDefaults.state.trim().toLowerCase()
          );
          nextValues[field.name] = matchedState || baseDefaults.state;
        } else if (
          (field.name === "crop" || field.name === "commodity") &&
          baseDefaults.primaryCrop
        ) {
          nextValues[field.name] = baseDefaults.primaryCrop;
        } else if (field.name === "soilType" && baseDefaults.soilType) {
          nextValues[field.name] = baseDefaults.soilType;
        } else if (field.defaultValue) {
          nextValues[field.name] = field.defaultValue;
        } else {
          nextValues[field.name] = "";
        }
      }
      setFormValues(nextValues);
    },
    []
  );

  const runOneShotSearch = useCallback(
    async (queryText: string, lang: string) => {
      if (!queryText.trim()) return;
      setSubmitting(true);
      setError(null);
      setShowHistory(false);

      try {
        const headers = await getAuthHeaders();
        if (!headers) {
          throw new Error("Please sign in to access agricultural reports.");
        }

        const res = await fetch(`${API_URL}/api/hub/search`, {
          method: "POST",
          headers,
          body: JSON.stringify({ query: queryText.trim(), language: lang }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(data?.error || "Unable to find information for that query.");
        }

        if (data?.matchedTopic) {
          setSelectedTopicId(data.matchedTopic);
        }
        if (data?.report) {
          setReport(data.report);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Search failed. Please try again.");
      } finally {
        setSubmitting(false);
      }
    },
    [getAuthHeaders]
  );

  useEffect(() => {
    let active = true;

    async function loadInitial() {
      setLoadingTopics(true);
      setError(null);
      try {
        const headers = await getAuthHeaders();
        if (!headers) {
          if (active) setError("Please sign in to use the Farmer Information Hub.");
          return;
        }

        const res = await fetch(`${API_URL}/api/hub/topics`, { headers });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(data?.error || "Failed to load agricultural topics.");
        }

        if (!active) return;

        const loadedTopics: HubTopic[] = Array.isArray(data?.topics) ? data.topics : [];
        setTopics(loadedTopics);
        if (Array.isArray(data?.languages)) {
          setLanguages(data.languages);
        }

        const loadedDefaults = data?.defaults || {};
        setDefaults(loadedDefaults);
        const preferredLang = loadedDefaults.language || "en";
        setSelectedLanguage(preferredLang);

        const targetId =
          initialTopicParam && loadedTopics.some((t) => t.id === initialTopicParam)
            ? initialTopicParam
            : loadedTopics[0]?.id || "weather";

        setSelectedTopicId(targetId);
        applyDefaultsToFields(
          loadedTopics.find((t) => t.id === targetId),
          loadedDefaults
        );

        if (initialQueryParam && initialQueryParam.trim()) {
          await runOneShotSearch(initialQueryParam.trim(), preferredLang);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load Information Hub.");
        }
      } finally {
        if (active) setLoadingTopics(false);
      }
    }

    loadInitial();
    return () => {
      active = false;
    };
  }, [applyDefaultsToFields, getAuthHeaders, initialQueryParam, initialTopicParam, runOneShotSearch]);

  const activeTopic = topics.find((t) => t.id === selectedTopicId);

  const handleSelectTopic = (topic: HubTopic) => {
    setSelectedTopicId(topic.id);
    setError(null);
    setShowHistory(false);
    applyDefaultsToFields(topic, defaults);
  };

  const handleGenerateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTopic) return;

    setSubmitting(true);
    setError(null);
    setShowHistory(false);

    try {
      const headers = await getAuthHeaders();
      if (!headers) {
        throw new Error("Please sign in to generate reports.");
      }

      const res = await fetch(`${API_URL}/api/hub/report`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          topic: activeTopic.id,
          inputs: formValues,
          language: selectedLanguage,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || "Failed to generate agricultural report.");
      }

      setReport(data.report);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate report.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoadHistory = async () => {
    const nextOpen = !showHistory;
    setShowHistory(nextOpen);
    if (!nextOpen) return;

    setLoadingHistory(true);
    try {
      const headers = await getAuthHeaders();
      if (!headers) return;
      const res = await fetch(`${API_URL}/api/hub/reports`, { headers });
      const data = await res.json().catch(() => null);
      if (res.ok && Array.isArray(data?.reports)) {
        setHistory(data.reports);
      }
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleShareReport = async () => {
    if (!report) return;
    const text = `${report.title}\n\n${report.summary}\n\nSources: ${report.sources
      .map((s) => s.name)
      .join(", ")}`;

    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title: report.title, text });
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        setShareFeedback("Report summary copied to clipboard.");
        setTimeout(() => setShareFeedback(null), 3000);
      }
    } catch {
      // User cancelled share
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl bg-[#16591B] p-6 text-white shadow-sm sm:p-8 print:hidden">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#9BE7A0]">
              <Compass size={15} /> Farmer Information Hub
            </div>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl">
              What do you need help with today?
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-white/85">
              Choose a farming topic below, confirm your crop and location, and
              receive a clear, source-backed report.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-2 rounded-xl bg-white/15 px-3 py-2 text-xs font-medium">
              <Globe size={14} className="text-[#1DE527]" />
              <select
                value={selectedLanguage}
                onChange={(e) => setSelectedLanguage(e.target.value)}
                aria-label="Report language"
                className="bg-transparent text-xs font-semibold text-white focus:outline-none"
              >
                {languages.map((lang) => (
                  <option key={lang.code} value={lang.code} className="text-[#12351A]">
                    {lang.label}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={handleLoadHistory}
              className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/25 focus:outline-none focus:ring-2 focus:ring-[#1DE527]"
            >
              <History size={14} />
              Previous Reports
            </button>
          </div>
        </div>

        {/* Optional One-Shot Search */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runOneShotSearch(searchQuery, selectedLanguage);
          }}
          className="mt-5 flex flex-col gap-2 rounded-2xl bg-white/10 p-2 sm:flex-row sm:items-center"
        >
          <div className="flex flex-1 items-center gap-2.5 px-2">
            <Search size={17} className="shrink-0 text-[#1DE527]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Quick search: e.g. Tomato mandi price in Pune, wheat rust, PM-KISAN..."
              className="w-full bg-transparent py-1.5 text-sm text-white placeholder:text-white/60 focus:outline-none"
              aria-label="One-shot agricultural topic search"
            />
          </div>
          <button
            type="submit"
            disabled={submitting || !searchQuery.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1DE527] px-5 py-2.5 text-xs font-bold text-[#12351A] transition hover:bg-[#19cf22] disabled:opacity-50"
          >
            {submitting ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
            Find Information
          </button>
        </form>
      </div>

      {/* Previous Reports Panel */}
      {showHistory && (
        <div className="rounded-2xl border border-[#16591B]/12 bg-white p-5 shadow-sm print:hidden">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-base font-bold text-[#12351A]">Previous Reports</h3>
            <button
              type="button"
              onClick={() => setShowHistory(false)}
              className="text-xs font-semibold text-[#52715A] hover:text-[#12351A]"
            >
              Close
            </button>
          </div>
          {loadingHistory ? (
            <p className="text-xs text-[#52715A]">Loading your saved reports...</p>
          ) : history.length === 0 ? (
            <p className="text-xs text-[#52715A]">
              No previous reports saved yet. Generate a report below to save it here.
            </p>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {history.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setReport(item);
                    setSelectedTopicId(item.topicId);
                    setShowHistory(false);
                  }}
                  className="rounded-xl border border-[#16591B]/15 bg-white p-3.5 text-left transition hover:border-[#16591B]/40 hover:shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#16591B]">
                      {item.topicTitle}
                    </span>
                    <span className="text-[11px] text-[#52715A]">
                      {new Date(item.generatedAt).toLocaleDateString("en-IN")}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-bold text-[#12351A]">{item.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-[#52715A]">{item.summary}</p>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 9 Topic Selector Grid */}
      <div className="print:hidden">
        {loadingTopics ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="h-20 animate-pulse rounded-2xl border border-white/70 bg-white/60"
              />
            ))}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" role="tablist" aria-label="Agricultural topics">
            {topics.map((topic) => {
              const Icon = TOPIC_ICONS[topic.id] || Compass;
              const isSelected = topic.id === selectedTopicId;
              return (
                <button
                  key={topic.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleSelectTopic(topic)}
                  className={`flex items-start gap-3.5 rounded-2xl border p-4 text-left transition focus:outline-none focus:ring-2 focus:ring-[#1DE527] ${
                    isSelected
                      ? "border-[#16591B] bg-[#16591B] text-white shadow-lg"
                      : "border-white/70 bg-white/75 text-[#12351A] hover:border-[#16591B]/30 hover:bg-white"
                  }`}
                >
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                      isSelected
                        ? "bg-white/15 text-[#1DE527]"
                        : "bg-[#16591B]/10 text-[#16591B]"
                    }`}
                  >
                    <Icon size={20} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold">{topic.title}</p>
                    <p
                      className={`mt-0.5 text-xs leading-snug ${
                        isSelected ? "text-white/80" : "text-[#52715A]"
                      }`}
                    >
                      {topic.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Error Alert */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 print:hidden"
        >
          <AlertCircle size={18} className="mt-0.5 shrink-0 text-red-600" />
          <div>
            <p className="font-bold">Could not complete request</p>
            <p className="mt-0.5 text-xs">{error}</p>
          </div>
        </div>
      )}

      {/* Guided Request Form + Report Output */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Guided Form */}
        {activeTopic && (
          <section className="rounded-2xl border border-[#16591B]/12 bg-white p-6 shadow-sm lg:col-span-5 print:hidden">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-[#12351A]">
                  {activeTopic.title}
                </h3>
                <p className="mt-1 text-xs text-[#52715A]">
                  Fill in the relevant details below and select Get Report.
                </p>
              </div>
              {activeTopic.dedicatedPath && (
                <Link
                  href={activeTopic.dedicatedPath}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#16591B]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#16591B] hover:bg-[#16591B]/20"
                >
                  Full Page <ArrowUpRight size={12} />
                </Link>
              )}
            </div>

            <form onSubmit={handleGenerateReport} className="mt-5 space-y-4">
              {activeTopic.fields.map((field) => {
                const value = formValues[field.name] ?? "";

                if (field.type === "state" || field.name === "state") {
                  return (
                    <SearchableSelect
                      key={field.name}
                      id={`hub-field-${field.name}`}
                      label={field.label}
                      required={field.required}
                      value={value}
                      onChange={(val) =>
                        setFormValues((prev) => ({
                          ...prev,
                          [field.name]: val,
                          ...(prev.district !== undefined ? { district: "" } : {}),
                        }))
                      }
                      options={INDIAN_STATES}
                      placeholder={field.placeholder || "Select State"}
                    />
                  );
                }

                if (field.type === "district" || field.name === "district") {
                  const selectedState = formValues.state || "";
                  return (
                    <SearchableSelect
                      key={field.name}
                      id={`hub-field-${field.name}`}
                      label={field.label}
                      required={field.required}
                      value={value}
                      onChange={(val) =>
                        setFormValues((prev) => ({
                          ...prev,
                          [field.name]: normalizeDistrictName(val),
                        }))
                      }
                      options={getDistrictsForState(selectedState)}
                      disabled={!selectedState}
                      placeholder={
                        selectedState
                          ? field.placeholder || "Select District"
                          : "Select State first"
                      }
                      emptyMessage="No districts found for this state"
                    />
                  );
                }

                if (
                  field.type === "crop" ||
                  field.name === "crop" ||
                  field.name === "commodity"
                ) {
                  return (
                    <SearchableSelect
                      key={field.name}
                      id={`hub-field-${field.name}`}
                      label={field.label}
                      required={field.required}
                      value={value}
                      onChange={(val) =>
                        setFormValues((prev) => ({
                          ...prev,
                          [field.name]: val,
                        }))
                      }
                      options={AGRICULTURAL_CROPS}
                      placeholder={field.placeholder || "Select Crop"}
                    />
                  );
                }

                if (field.type === "focus") {
                  return (
                    <SearchableSelect
                      key={field.name}
                      id={`hub-field-${field.name}`}
                      label={field.label}
                      required={field.required}
                      value={value}
                      onChange={(val) =>
                        setFormValues((prev) => ({
                          ...prev,
                          [field.name]: val,
                        }))
                      }
                      options={SCHEME_FOCUS_OPTIONS}
                      allowOther
                      otherPlaceholder="Enter custom subsidy or scheme need..."
                      placeholder={field.placeholder || "Select Need / Focus"}
                    />
                  );
                }

                return (
                  <div key={field.name}>
                    <label
                      htmlFor={`hub-field-${field.name}`}
                      className="mb-1.5 block text-xs font-bold text-[#12351A]"
                    >
                      {field.label}
                      {field.required && (
                        <span className="ml-1 text-[#F93E3E]">*</span>
                      )}
                    </label>
                    {field.type === "select" ? (
                      <SearchableSelect
                        id={`hub-field-${field.name}`}
                        required={field.required}
                        value={value}
                        onChange={(val) =>
                          setFormValues((prev) => ({
                            ...prev,
                            [field.name]: val,
                          }))
                        }
                        options={field.options || []}
                        placeholder={`Select ${field.label}`}
                      />
                    ) : field.type === "textarea" ? (
                      <textarea
                        id={`hub-field-${field.name}`}
                        rows={3}
                        value={value}
                        required={field.required}
                        placeholder={field.placeholder}
                        onChange={(e) =>
                          setFormValues((prev) => ({
                            ...prev,
                            [field.name]: e.target.value,
                          }))
                        }
                        className="w-full rounded-xl border border-[#16591B]/20 bg-white px-3.5 py-2.5 text-sm text-[#12351A] placeholder:text-[#52715A]/70 focus:border-[#16591B] focus:outline-none focus:ring-2 focus:ring-[#1DE527]/40"
                      />
                    ) : (
                      <input
                        id={`hub-field-${field.name}`}
                        type="text"
                        value={value}
                        required={field.required}
                        placeholder={field.placeholder}
                        onChange={(e) =>
                          setFormValues((prev) => ({
                            ...prev,
                            [field.name]: e.target.value,
                          }))
                        }
                        className="w-full rounded-xl border border-[#16591B]/20 bg-white px-3.5 py-2.5 text-sm text-[#12351A] placeholder:text-[#52715A]/70 focus:border-[#16591B] focus:outline-none focus:ring-2 focus:ring-[#1DE527]/40"
                      />
                    )}
                  </div>
                );
              })}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#16591B] px-5 py-3 text-sm font-bold text-white shadow-md transition hover:bg-[#124716] focus:outline-none focus:ring-2 focus:ring-[#1DE527] disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <FileText size={16} />
                )}
                {submitting ? "Generating Report..." : "Get Report"}
              </button>
            </form>
          </section>
        )}

        {/* Structured Report Output */}
        <section className="rounded-[1.5rem] border border-white/70 bg-white/85 p-6 shadow-lg backdrop-blur-xl lg:col-span-7 print:col-span-12 print:border-0 print:shadow-none">
          {!report ? (
            <div className="flex min-h-[320px] flex-col items-center justify-center text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#16591B]/10 text-[#16591B]">
                <FileText size={26} />
              </div>
              <h3 className="mt-4 text-base font-bold text-[#12351A]">
                Your Structured Report Will Appear Here
              </h3>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#52715A]">
                Select any agricultural topic on the left, review your location or
                crop details, and click <strong>Get Report</strong> to view
                verified data, tables, and source links.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Report Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#16591B]/10 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[#16591B]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#16591B]">
                      {report.topicTitle}
                    </span>
                    <span className="text-[11px] text-[#52715A]">
                      Generated:{" "}
                      {new Date(report.generatedAt).toLocaleString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  <h3 className="mt-2 text-xl font-bold text-[#12351A]">
                    {report.title}
                  </h3>
                </div>

                <div className="flex items-center gap-2 print:hidden">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#16591B]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#16591B] hover:bg-[#F2F2E7]"
                  >
                    <Printer size={13} /> Print
                  </button>
                  <button
                    type="button"
                    onClick={handleShareReport}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#16591B]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#16591B] hover:bg-[#F2F2E7]"
                  >
                    <Share2 size={13} /> Share
                  </button>
                </div>
              </div>

              {shareFeedback && (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 size={14} /> {shareFeedback}
                </div>
              )}

              {/* Summary */}
              <div className="rounded-2xl bg-[#F2F2E7] p-4">
                <p className="text-sm font-medium leading-relaxed text-[#12351A]">
                  {report.aiSummary || report.summary}
                </p>
              </div>

              {/* Data Tables (Weather / Mandi) */}
              {Array.isArray(report.tables) &&
                report.tables.map((table) => (
                  <div key={table.title} className="space-y-2">
                    <h4 className="text-sm font-bold text-[#12351A]">
                      {table.title}
                    </h4>
                    <div className="overflow-x-auto rounded-xl border border-[#16591B]/15">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#16591B]/10 text-[#12351A]">
                          <tr>
                            {table.columns.map((col) => (
                              <th key={col} className="px-3 py-2.5 font-bold">
                                {col}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#16591B]/10 bg-white">
                          {table.rows.map((row, idx) => (
                            <tr key={idx} className="hover:bg-[#F2F2E7]/50">
                              {row.map((cell, cIdx) => (
                                <td key={cIdx} className="px-3 py-2 text-[#12351A]">
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}

              {/* Report Sections */}
              {Array.isArray(report.sections) &&
                report.sections.map((section) => (
                  <div key={section.heading} className="space-y-2">
                    <h4 className="text-sm font-bold text-[#12351A]">
                      {section.heading}
                    </h4>
                    <ul className="space-y-1.5">
                      {section.items.map((item, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2 rounded-xl bg-white/80 p-3 text-xs leading-relaxed text-[#12351A]"
                        >
                          <CheckCircle2
                            size={14}
                            className="mt-0.5 shrink-0 text-[#16591B]"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}

              {/* Cautions / Disclaimers */}
              {Array.isArray(report.cautions) && report.cautions.length > 0 && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/90 p-4">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                    <AlertTriangle size={14} /> Important Guidance &amp; Limits
                  </div>
                  <ul className="mt-2 space-y-1 text-xs text-amber-900">
                    {report.cautions.map((c, idx) => (
                      <li key={idx}>• {c}</li>
                    ))}
                  </ul>
                  {(report.topicId === "diseases" || report.topicId === "soil") && (
                    <Link
                      href="/dashboard/consultants"
                      className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-950 print:hidden"
                    >
                      <Users size={13} /> Consult an Agricultural Expert
                    </Link>
                  )}
                </div>
              )}

              {/* Missing Data & Assumptions */}
              {((report.missingData && report.missingData.length > 0) ||
                (report.assumptions && report.assumptions.length > 0)) && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {report.assumptions && report.assumptions.length > 0 && (
                    <div className="rounded-xl border border-[#16591B]/15 bg-white/70 p-3">
                      <p className="flex items-center gap-1.5 text-[11px] font-bold text-[#12351A]">
                        <Info size={12} /> Context Used
                      </p>
                      <ul className="mt-1.5 space-y-0.5 text-[11px] text-[#52715A]">
                        {report.assumptions.map((a, idx) => (
                          <li key={idx}>• {a}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {report.missingData && report.missingData.length > 0 && (
                    <div className="rounded-xl border border-[#16591B]/15 bg-white/70 p-3">
                      <p className="flex items-center gap-1.5 text-[11px] font-bold text-[#12351A]">
                        <AlertCircle size={12} /> Missing Information
                      </p>
                      <ul className="mt-1.5 space-y-0.5 text-[11px] text-[#52715A]">
                        {report.missingData.map((m, idx) => (
                          <li key={idx}>• {m}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Source Attribution */}
              {Array.isArray(report.sources) && report.sources.length > 0 && (
                <div className="border-t border-[#16591B]/10 pt-4">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-[#12351A]">
                    <ShieldCheck size={14} className="text-[#16591B]" />{" "}
                    Supporting Sources
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {report.sources.map((src, idx) => (
                      <div
                        key={idx}
                        className="inline-flex items-center gap-2 rounded-xl border border-[#16591B]/15 bg-white px-3 py-1.5 text-[11px]"
                      >
                        <span className="font-semibold text-[#12351A]">
                          {src.name}
                        </span>
                        {src.status && (
                          <span className="rounded-full bg-[#16591B]/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#16591B]">
                            {src.status}
                          </span>
                        )}
                        {src.url && (
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 font-semibold text-[#16591B] hover:underline"
                          >
                            Link <ExternalLink size={10} />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default function FarmerInformationHubPage() {
  return (
    <DashboardLayout pageTitle="Farmer Information Hub">
      <Suspense fallback={null}>
        <HubWorkbench />
      </Suspense>
    </DashboardLayout>
  );
}
