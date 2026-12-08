"use client";

import { useState, useEffect, useCallback } from "react";
import {
  AlertCircle,
  Award,
  Building2,
  CheckCircle2,
  ExternalLink,
  Languages,
  MapPin,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Sprout,
  Star,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import DashboardLayout from "../../../components/DashboardLayout";
import SearchableSelect from "../../../components/SearchableSelect";
import { supabase } from "../../../lib/supabase";
import {
  AGRICULTURAL_CROPS,
  CONSULTANT_SPECIALIZATIONS,
  INDIAN_STATES,
  PREFERRED_LANGUAGES,
  getDistrictsForState,
  normalizeDistrictName,
} from "../../../lib/agri-options";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

const FARMER_CONCERNS = [
  "Crop disease",
  "Pest management",
  "Soil health",
  "Fertilizer and nutrients",
  "Irrigation",
  "Crop cultivation",
  "Horticulture",
  "Agricultural planning",
  "Organic farming",
  "Harvest & storage",
];

type GeoScope = "district" | "nearby" | "state" | "all";

type Consultant = {
  user_id: string;
  name: string;
  qualification?: string | null;
  state?: string | null;
  district?: string | null;
  specializations: string[];
  crop_expertise?: string[];
  languages: string[];
  experience_years: number;
  rating: number;
  review_count: number;
  bio?: string;
  verification_status: string;
  recommendationScore?: number;
  matchScope?: "exact_district" | "nearby_district" | "same_state" | "national";
  recommendationReasons?: string[];
};

type OfficialSupportItem = {
  id: string;
  name: string;
  type: string;
  scope: string;
  contact: string;
  url: string;
  description: string;
};

type OfficialSupportPayload = {
  districtNote?: string;
  stateSupport: OfficialSupportItem[];
  nationalSupport: OfficialSupportItem[];
};

const SCOPE_LABELS: Record<string, { label: string; className: string }> = {
  exact_district: {
    label: "Your District",
    className: "bg-emerald-100 text-emerald-800",
  },
  nearby_district: {
    label: "Nearby District",
    className: "bg-sky-100 text-sky-800",
  },
  same_state: {
    label: "Same State",
    className: "bg-amber-100 text-amber-800",
  },
  national: {
    label: "Other State",
    className: "bg-slate-100 text-slate-700",
  },
};

export default function ConsultantsPage() {
  const [activeTab, setActiveTab] = useState<"directory" | "apply">("directory");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [recommendations, setRecommendations] = useState<Consultant[]>([]);
  const [officialSupport, setOfficialSupport] = useState<OfficialSupportPayload | null>(
    null
  );
  const [bookingMsg, setBookingMsg] = useState<string | null>(null);

  // Primary Farmer Requirement Form State
  const [selectedConcern, setSelectedConcern] = useState("");
  const [selectedCrop, setSelectedCrop] = useState("");
  const [selectedState, setSelectedState] = useState("");
  const [selectedDistrict, setSelectedDistrict] = useState("");
  const [selectedLang, setSelectedLang] = useState("");
  const [geoScope, setGeoScope] = useState<GeoScope>("state");

  // Secondary optional name filter (empty by default, narrows already-fetched results)
  const [optionalNameFilter, setOptionalNameFilter] = useState("");
  const [profileInitialized, setProfileInitialized] = useState(false);

  // Consultant Application Form State
  const [myApplication, setMyApplication] = useState<Consultant | null>(null);
  const [appName, setAppName] = useState("");
  const [appQual, setAppQual] = useState("");
  const [appState, setAppState] = useState("");
  const [appDistrict, setAppDistrict] = useState("");
  const [appSpec, setAppSpec] = useState("");
  const [appCrop, setAppCrop] = useState("");
  const [appLang, setAppLang] = useState("en");
  const [appExp, setAppExp] = useState("");
  const [appBio, setAppBio] = useState("");
  const [applying, setApplying] = useState(false);
  const [applyFeedback, setApplyFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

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

  // Prepopulate location & crop from farmer profile
  useEffect(() => {
    let active = true;
    async function loadFarmerDefaults() {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (session?.user && active) {
          const { data: profile } = await supabase
            .from("farmer_profiles")
            .select("state, district, primary_crops")
            .eq("user_id", session.user.id)
            .maybeSingle();

          if (profile && active) {
            if (profile.state) {
              const matched = INDIAN_STATES.find(
                (s) => s.toLowerCase() === String(profile.state).trim().toLowerCase()
              );
              setSelectedState(matched || profile.state);
            }
            if (profile.district) {
              setSelectedDistrict(normalizeDistrictName(profile.district));
            }
            if (Array.isArray(profile.primary_crops) && profile.primary_crops[0]) {
              setSelectedCrop(profile.primary_crops[0]);
            }
          }
        }
      } finally {
        if (active) setProfileInitialized(true);
      }
    }
    loadFarmerDefaults();
    return () => {
      active = false;
    };
  }, []);

  const fetchRecommendations = useCallback(
    async (scopeOverride?: GeoScope) => {
      if (!profileInitialized) return;
      setLoading(true);
      setErrorMsg(null);

      try {
        const headers = await getAuthHeaders();
        if (!headers) {
          setErrorMsg("Please sign in to find agricultural experts for your farm.");
          setRecommendations([]);
          return;
        }

        const effectiveScope = scopeOverride || (selectedState ? geoScope : "all");
        const params = new URLSearchParams();
        if (selectedConcern) params.set("concern", selectedConcern);
        if (selectedCrop) params.set("crop", selectedCrop);
        if (selectedState) params.set("state", selectedState);
        if (selectedDistrict) params.set("district", normalizeDistrictName(selectedDistrict));
        if (selectedLang) params.set("language", selectedLang);
        params.set("scope", effectiveScope);

        const res = await fetch(
          `${API_URL}/api/consultant/recommended?${params.toString()}`,
          { headers }
        );
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(data?.error || "Failed to load expert recommendations.");
        }

        setRecommendations(
          Array.isArray(data?.recommendations) ? data.recommendations : []
        );
        if (data?.officialSupport) {
          setOfficialSupport(data.officialSupport);
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Unable to load expert recommendations."
        );
        setRecommendations([]);
      } finally {
        setLoading(false);
      }
    },
    [
      geoScope,
      getAuthHeaders,
      profileInitialized,
      selectedConcern,
      selectedCrop,
      selectedDistrict,
      selectedLang,
      selectedState,
    ]
  );

  const fetchMyApplication = useCallback(async () => {
    try {
      const headers = await getAuthHeaders();
      if (!headers) return;
      const res = await fetch(`${API_URL}/api/consultant/me`, { headers });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.application) {
        setMyApplication(data.application);
      }
    } catch {
      // Non-fatal
    }
  }, [getAuthHeaders]);

  useEffect(() => {
    fetchRecommendations();
  }, [fetchRecommendations]);

  useEffect(() => {
    if (activeTab === "apply") {
      fetchMyApplication();
    }
  }, [activeTab, fetchMyApplication]);

  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApplyFeedback(null);
    if (!appName.trim() || !appQual.trim() || !appState || !appDistrict || !appSpec) {
      setApplyFeedback({
        type: "error",
        message: "Full name, qualification, state, district, and specialization are required.",
      });
      return;
    }

    setApplying(true);
    try {
      const headers = await getAuthHeaders();
      if (!headers) {
        throw new Error("Please sign in to submit a consultant application.");
      }

      const res = await fetch(`${API_URL}/api/consultant/apply`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          name: appName.trim(),
          qualification: appQual.trim(),
          state: appState,
          district: normalizeDistrictName(appDistrict),
          specializations: [appSpec],
          crop_expertise: appCrop ? [appCrop] : [],
          languages: [appLang || "en"],
          experience_years: Number(appExp) || 0,
          bio: appBio.trim(),
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || "Failed to submit application.");
      }

      setMyApplication(data.application);
      setApplyFeedback({
        type: "success",
        message:
          data.message ||
          "Application submitted. It remains pending until verified by an administrator.",
      });
    } catch (err) {
      setApplyFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Application failed.",
      });
    } finally {
      setApplying(false);
    }
  };

  // Secondary optional client-side name narrowing on already-fetched recommendations
  const visibleRecommendations = optionalNameFilter.trim()
    ? recommendations.filter((c) =>
        (c.name || "").toLowerCase().includes(optionalNameFilter.trim().toLowerCase())
      )
    : recommendations;

  return (
    <DashboardLayout pageTitle="Agricultural Consultants">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Banner */}
        <div className="flex flex-col gap-4 rounded-2xl bg-[#16591B] p-6 text-white shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#9BE7A0]">
              <Users size={15} /> Expert Recommendation System
            </div>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight">
              Tell us what help you need. We&apos;ll find the right agricultural expert.
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-white/80">
              Describe your crop, location, and problem below — FarmSphere automatically ranks verified specialists and official KVK support.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("directory")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                activeTab === "directory"
                  ? "bg-[#1DE527] text-[#12351A]"
                  : "bg-white/15 text-white hover:bg-white/25"
              }`}
            >
              <UserCheck size={14} /> Find Experts
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("apply")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                activeTab === "apply"
                  ? "bg-[#1DE527] text-[#12351A]"
                  : "bg-white/15 text-white hover:bg-white/25"
              }`}
            >
              <UserPlus size={14} /> Apply as Consultant
            </button>
          </div>
        </div>

        {bookingMsg && (
          <div className="flex items-center justify-between rounded-2xl border border-green-200 bg-green-50 p-4 text-xs text-green-800">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={18} className="text-green-600" />
              <span>{bookingMsg}</span>
            </div>
            <button onClick={() => setBookingMsg(null)} className="font-bold hover:underline">
              Dismiss
            </button>
          </div>
        )}

        {activeTab === "directory" ? (
          <>
            {/* Primary Guided Requirement Form (NO consultant name required) */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                fetchRecommendations();
              }}
              className="rounded-2xl border border-[#16591B]/12 bg-white p-5 shadow-sm"
            >
              <div className="mb-4">
                <h3 className="flex items-center gap-2 text-base font-bold text-[#12351A]">
                  <Sparkles size={16} className="text-[#16591B]" />
                  Your Farm &amp; Advisory Requirement
                </h3>
                <p className="mt-0.5 text-xs text-[#52715A]">
                  Location and crop are pre-filled from your profile. Select your concern and click Find Right Experts.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <SearchableSelect
                  id="consultant-concern"
                  label="What agricultural problem do you need help with?"
                  value={selectedConcern}
                  onChange={setSelectedConcern}
                  options={FARMER_CONCERNS}
                  placeholder="Select problem (e.g. Crop disease, Soil health)"
                />
                <SearchableSelect
                  id="consultant-crop"
                  label="Which crop are you growing?"
                  value={selectedCrop}
                  onChange={setSelectedCrop}
                  options={AGRICULTURAL_CROPS}
                  placeholder="Select Crop"
                />
                <SearchableSelect
                  id="consultant-state"
                  label="Which state are you in?"
                  value={selectedState}
                  onChange={(val) => {
                    setSelectedState(val);
                    setSelectedDistrict("");
                  }}
                  options={INDIAN_STATES}
                  placeholder="Select State"
                />
                <SearchableSelect
                  id="consultant-district"
                  label="Which district are you in?"
                  value={selectedDistrict}
                  onChange={(val) => setSelectedDistrict(normalizeDistrictName(val))}
                  options={getDistrictsForState(selectedState)}
                  disabled={!selectedState}
                  placeholder={selectedState ? "Select District" : "Select State first"}
                />
                <SearchableSelect
                  id="consultant-lang"
                  label="Preferred language (optional)"
                  value={selectedLang}
                  onChange={setSelectedLang}
                  options={PREFERRED_LANGUAGES}
                  placeholder="Any Language"
                />
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#16591B] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#124716] disabled:opacity-50"
                  >
                    {loading ? (
                      <RefreshCw size={14} className="animate-spin" />
                    ) : (
                      <Sparkles size={14} />
                    )}
                    {loading ? "Finding Experts..." : "Find Right Experts"}
                  </button>
                </div>
              </div>
            </form>

            {/* Section 1: FarmSphere-Verified Agricultural Consultants */}
            <div className="rounded-2xl border border-[#16591B]/12 bg-white p-6 shadow-sm">
              <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <h3 className="text-base font-bold text-[#12351A]">
                    Recommended FarmSphere-Verified Experts ({visibleRecommendations.length})
                  </h3>
                  <p className="text-xs text-[#52715A]">
                    Ranked by specialization, crop expertise, exact district, nearby districts, state, and language.
                  </p>
                </div>

                {/* Geographic Scope Controls */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { key: "district", label: "This District" },
                      { key: "nearby", label: "Nearby Districts" },
                      { key: "state", label: "Entire State" },
                      { key: "all", label: "All India" },
                    ] as { key: GeoScope; label: string }[]
                  ).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        setGeoScope(item.key);
                        fetchRecommendations(item.key);
                      }}
                      className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                        geoScope === item.key
                          ? "bg-[#16591B] text-white"
                          : "bg-[#F2F2E7] text-[#12351A] hover:bg-[#e3e3d2]"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Secondary Optional Name Filter (only narrows already-loaded results) */}
              {recommendations.length > 0 && (
                <div className="mb-4 flex items-center gap-2 rounded-xl border border-[#16591B]/15 bg-[#F2F2E7]/50 px-3 py-2">
                  <Search size={14} className="shrink-0 text-[#52715A]" />
                  <input
                    id="consultant-optional-name-filter"
                    type="text"
                    value={optionalNameFilter}
                    onChange={(e) => setOptionalNameFilter(e.target.value)}
                    placeholder="Optional: filter this recommended list by expert name..."
                    className="w-full bg-transparent text-xs text-[#12351A] outline-none placeholder:text-[#52715A]/75"
                  />
                </div>
              )}

              {loading ? (
                <div className="flex items-center justify-center gap-2 p-8 text-sm text-[#16591B]">
                  <RefreshCw size={18} className="animate-spin" /> Matching verified agricultural experts...
                </div>
              ) : errorMsg ? (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-xs text-red-700">
                  <AlertCircle size={24} className="mx-auto mb-2 text-red-600" />
                  <p className="font-bold">{errorMsg}</p>
                </div>
              ) : visibleRecommendations.length === 0 ? (
                <div className="rounded-2xl border border-[#16591B]/10 bg-[#F2F2E7]/50 p-6 text-center">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
                    <AlertCircle size={22} />
                  </div>
                  <h4 className="mt-2.5 text-sm font-bold text-[#12351A]">
                    No FarmSphere-Verified Consultants Matched This Selection
                  </h4>
                  <p className="mx-auto mt-1 max-w-lg text-xs leading-relaxed text-[#52715A]">
                    {geoScope !== "all"
                      ? "Try expanding your geographic search above to Nearby Districts, Entire State, or All India, or use the Official Agricultural Support contacts below."
                      : "Only genuine, administrator-verified FarmSphere consultants are listed here. Please use the Official Government & University Agricultural Support contacts below."}
                  </p>
                  {geoScope !== "all" && (
                    <button
                      type="button"
                      onClick={() => {
                        setGeoScope("all");
                        fetchRecommendations("all");
                      }}
                      className="mt-3 rounded-xl bg-[#16591B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#124716]"
                    >
                      Expand Search to All India
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {visibleRecommendations.map((c) => {
                    const scopeInfo =
                      SCOPE_LABELS[c.matchScope || "national"] || SCOPE_LABELS.national;
                    return (
                      <div
                        key={c.user_id}
                        className="flex flex-col justify-between space-y-3 rounded-2xl border border-[#16591B]/15 bg-white p-5 shadow-sm"
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <h4 className="font-bold text-[#12351A]">{c.name}</h4>
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#16591B]/10 px-2 py-0.5 text-[10px] font-bold text-[#16591B]">
                                  <ShieldCheck size={11} /> FarmSphere Verified
                                </span>
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${scopeInfo.className}`}
                                >
                                  {scopeInfo.label}
                                </span>
                              </div>
                              {c.qualification && (
                                <p className="mt-1 flex items-center gap-1 text-xs font-medium text-[#16591B]">
                                  <Award size={12} /> {c.qualification}
                                </p>
                              )}
                              <p className="mt-0.5 text-xs text-[#52715A]">
                                {c.experience_years
                                  ? `${c.experience_years} years experience`
                                  : "Verified Agricultural Consultant"}
                              </p>
                            </div>
                            <span className="flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-700">
                              <Star size={12} className="fill-amber-400 text-amber-400" />
                              {c.rating || "0.0"} ({c.review_count || 0})
                            </span>
                          </div>

                          {Array.isArray(c.recommendationReasons) &&
                            c.recommendationReasons.length > 0 && (
                              <div className="rounded-xl bg-[#F2F2E7] p-2.5 text-[11px] text-[#12351A]">
                                <span className="font-bold text-[#16591B]">
                                  Why recommended:{" "}
                                </span>
                                {c.recommendationReasons.join(" • ")}
                              </div>
                            )}

                          {(c.district || c.state) && (
                            <p className="flex items-center gap-1.5 text-xs font-medium text-[#12351A]">
                              <MapPin size={13} className="text-[#16591B]" />
                              Location: {[c.district, c.state].filter(Boolean).join(", ")}
                            </p>
                          )}

                          {c.specializations && c.specializations.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {c.specializations.map((spec) => (
                                <span
                                  key={spec}
                                  className="rounded-full bg-[#16591B]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#16591B]"
                                >
                                  {spec}
                                </span>
                              ))}
                            </div>
                          )}

                          {c.crop_expertise && c.crop_expertise.length > 0 && (
                            <p className="flex items-center gap-1.5 text-xs text-[#52715A]">
                              <Sprout size={13} className="text-[#16591B]" />
                              Crops: {c.crop_expertise.join(", ")}
                            </p>
                          )}

                          {c.languages && c.languages.length > 0 && (
                            <p className="flex items-center gap-1.5 text-xs text-[#52715A]">
                              <Languages size={13} className="text-[#16591B]" />
                              Languages: {c.languages.join(", ")}
                            </p>
                          )}

                          {c.bio && (
                            <p className="text-xs leading-relaxed text-[#52715A]">{c.bio}</p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setBookingMsg(`Consultation request noted for ${c.name}.`)
                          }
                          className="w-full rounded-xl bg-[#16591B] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#124716]"
                        >
                          Request Consultation
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Section 2: Official External Agricultural Support Contacts (Always distinct from FarmSphere-verified profiles) */}
            {officialSupport && (
              <div className="rounded-2xl border border-[#16591B]/12 bg-white p-6 shadow-sm">
                <div className="mb-4">
                  <h3 className="flex items-center gap-2 text-base font-bold text-[#12351A]">
                    <Building2 size={17} className="text-[#16591B]" />
                    Official Government &amp; University Agricultural Support
                  </h3>
                  <p className="mt-0.5 text-xs text-[#52715A]">
                    {officialSupport.districtNote ||
                      "Verified public agricultural extension institutions, KVKs, and State Agricultural Universities."}
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  {[
                    ...(officialSupport.stateSupport || []),
                    ...(officialSupport.nationalSupport || []),
                  ].map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col justify-between rounded-xl border border-[#16591B]/15 bg-[#F2F2E7]/40 p-4"
                    >
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="rounded-full bg-[#16591B]/10 px-2.5 py-0.5 text-[10px] font-bold text-[#16591B]">
                            {item.type}
                          </span>
                          <span className="text-[11px] font-medium text-[#52715A]">
                            {item.scope}
                          </span>
                        </div>
                        <h4 className="mt-2 text-sm font-bold text-[#12351A]">
                          {item.name}
                        </h4>
                        <p className="mt-1 text-xs text-[#52715A]">{item.description}</p>
                        <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-[#16591B]">
                          <Phone size={12} /> {item.contact}
                        </p>
                      </div>
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[#16591B] hover:underline"
                      >
                        Visit Official Portal <ExternalLink size={12} />
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          /* Apply as Consultant Tab */
          <div className="rounded-2xl border border-[#16591B]/12 bg-white p-6 shadow-sm">
            <h3 className="text-lg font-bold text-[#12351A]">
              Apply as an Agricultural Consultant
            </h3>
            <p className="mt-1 text-xs text-[#52715A]">
              Applications are reviewed by FarmSphere administrators before appearing in the public directory.
            </p>

            {myApplication && (
              <div className="mt-4 rounded-xl border border-[#16591B]/20 bg-[#F2F2E7] p-4 text-xs">
                <p className="font-bold text-[#12351A]">
                  Current Application Status:{" "}
                  <span className="uppercase text-[#16591B]">
                    {myApplication.verification_status}
                  </span>
                </p>
                <p className="mt-1 text-[#52715A]">Applicant: {myApplication.name}</p>
              </div>
            )}

            {applyFeedback && (
              <div
                role="alert"
                className={`mt-4 rounded-xl border p-3.5 text-xs font-medium ${
                  applyFeedback.type === "error"
                    ? "border-red-200 bg-red-50 text-red-700"
                    : "border-emerald-200 bg-emerald-50 text-emerald-800"
                }`}
              >
                {applyFeedback.message}
              </div>
            )}

            <form onSubmit={handleApplySubmit} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-[#12351A]">
                    Full Name <span className="text-[#F93E3E]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={appName}
                    onChange={(e) => setAppName(e.target.value)}
                    placeholder="e.g. Dr. Ananya Kulkarni"
                    className="w-full rounded-xl border border-[#16591B]/20 px-3.5 py-2.5 text-sm outline-none focus:border-[#16591B]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-[#12351A]">
                    Qualification <span className="text-[#F93E3E]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={appQual}
                    onChange={(e) => setAppQual(e.target.value)}
                    placeholder="e.g. M.Sc. Agriculture (Plant Pathology)"
                    className="w-full rounded-xl border border-[#16591B]/20 px-3.5 py-2.5 text-sm outline-none focus:border-[#16591B]"
                  />
                </div>

                <SearchableSelect
                  id="apply-state"
                  label="State"
                  required
                  value={appState}
                  onChange={(val) => {
                    setAppState(val);
                    setAppDistrict("");
                  }}
                  options={INDIAN_STATES}
                  placeholder="Select State"
                />
                <SearchableSelect
                  id="apply-district"
                  label="District"
                  required
                  value={appDistrict}
                  onChange={(val) => setAppDistrict(normalizeDistrictName(val))}
                  options={getDistrictsForState(appState)}
                  disabled={!appState}
                  placeholder={appState ? "Select District" : "Select State first"}
                />

                <SearchableSelect
                  id="apply-spec"
                  label="Primary Specialization"
                  required
                  value={appSpec}
                  onChange={setAppSpec}
                  options={CONSULTANT_SPECIALIZATIONS}
                  placeholder="Select Specialization"
                />
                <SearchableSelect
                  id="apply-crop"
                  label="Crop Expertise (Optional)"
                  value={appCrop}
                  onChange={setAppCrop}
                  options={AGRICULTURAL_CROPS}
                  placeholder="Select Primary Crop"
                />

                <SearchableSelect
                  id="apply-lang"
                  label="Consultation Language"
                  value={appLang}
                  onChange={(val) => setAppLang(val || "en")}
                  options={PREFERRED_LANGUAGES}
                  placeholder="Select Language"
                />
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-[#12351A]">
                    Years of Experience
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="70"
                    value={appExp}
                    onChange={(e) => setAppExp(e.target.value)}
                    placeholder="e.g. 8"
                    className="w-full rounded-xl border border-[#16591B]/20 px-3.5 py-2.5 text-sm outline-none focus:border-[#16591B]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#12351A]">
                  Professional Bio &amp; Advisory Background
                </label>
                <textarea
                  rows={3}
                  value={appBio}
                  onChange={(e) => setAppBio(e.target.value)}
                  placeholder="Describe your agricultural advisory experience..."
                  className="w-full rounded-xl border border-[#16591B]/20 px-3.5 py-2.5 text-sm outline-none focus:border-[#16591B]"
                />
              </div>

              <button
                type="submit"
                disabled={applying}
                className="rounded-xl bg-[#16591B] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#124716] disabled:opacity-50"
              >
                {applying ? "Submitting Application..." : "Submit Application for Verification"}
              </button>
            </form>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
