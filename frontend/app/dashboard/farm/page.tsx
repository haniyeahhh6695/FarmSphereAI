"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Home,
  Leaf,
  LogOut,
  MapPin,
  Menu,
  MessageCircle,
  Settings,
  ShoppingBasket,
  Sprout,
  Users,
  X,
} from "lucide-react";
import { supabase } from "../../../lib/supabase";

// Predefined lists for accessible dropdowns
const INDIAN_STATES = [
  "Andhra Pradesh",
  "Bihar",
  "Gujarat",
  "Haryana",
  "Karnataka",
  "Madhya Pradesh",
  "Maharashtra",
  "Punjab",
  "Rajasthan",
  "Tamil Nadu",
  "Telangana",
  "Uttar Pradesh",
  "West Bengal",
  "Other State",
];

const SOIL_TYPES = [
  "Black Soil (Regur)",
  "Alluvial Soil",
  "Red & Yellow Soil",
  "Laterite Soil",
  "Clayey Soil",
  "Sandy Loam Soil",
  "Mountain / Forest Soil",
  "Unknown / Not Tested",
];

const COMMON_CROPS = [
  "Tomato",
  "Onion",
  "Rice (Paddy)",
  "Wheat",
  "Cotton",
  "Sugarcane",
  "Potato",
  "Soybean",
  "Maize (Corn)",
  "Groundnut (Peanut)",
  "Chilli",
  "Turmeric",
];

export default function FarmProfilePage() {
  const router = useRouter();
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);

  // Form State
  const [name, setName] = useState("");
  const [stateName, setStateName] = useState("");
  const [district, setDistrict] = useState("");
  const [landSizeAcres, setLandSizeAcres] = useState("");
  const [soilType, setSoilType] = useState("");
  const [selectedCrops, setSelectedCrops] = useState<string[]>([]);
  const [customCrop, setCustomCrop] = useState("");
  const [farmPhotoUrl, setFarmPhotoUrl] = useState("");

  // Feedback State
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  // 1. Session Guard & Load Existing Profile
  useEffect(() => {
    let active = true;

    async function loadData() {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session && active) {
        router.replace("/login");
        return;
      }

      if (session?.user && active) {
        setUserId(session.user.id);

        // Query existing profile
        const { data: profile, error } = await supabase
          .from("farmer_profiles")
          .select("*")
          .eq("user_id", session.user.id)
          .maybeSingle();

        if (error) {
          console.error("Error loading profile:", error.message);
        } else if (profile && active) {
          setName(profile.name || "");
          setStateName(profile.state || "");
          setDistrict(profile.district || "");
          setLandSizeAcres(
            profile.land_size_acres !== null && profile.land_size_acres !== undefined
              ? String(profile.land_size_acres)
              : ""
          );
          setSoilType(profile.soil_type || "");
          setSelectedCrops(profile.primary_crops || []);
          setFarmPhotoUrl(profile.farm_photo_url || "");
        }
      }

      if (active) {
        setLoadingAuth(false);
      }
    }

    loadData();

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

  // Crop toggle helper
  const toggleCrop = (crop: string) => {
    if (selectedCrops.includes(crop)) {
      setSelectedCrops(selectedCrops.filter((c) => c !== crop));
    } else {
      setSelectedCrops([...selectedCrops, crop]);
    }
  };

  const addCustomCrop = () => {
    const trimmed = customCrop.trim();
    if (trimmed && !selectedCrops.includes(trimmed)) {
      setSelectedCrops([...selectedCrops, trimmed]);
      setCustomCrop("");
    }
  };

  // Calculate Profile Completion %
  const calculateCompletion = () => {
    let filled = 0;
    const totalFields = 6;

    if (name.trim()) filled++;
    if (stateName.trim()) filled++;
    if (district.trim()) filled++;
    if (landSizeAcres.trim() && parseFloat(landSizeAcres) > 0) filled++;
    if (soilType.trim()) filled++;
    if (selectedCrops.length > 0) filled++;

    return Math.round((filled / totalFields) * 100);
  };

  const completionPct = calculateCompletion();

  // 2. Save / Upsert Profile
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!userId) {
      setErrorMsg("Session expired. Please log in again.");
      return;
    }

    if (!name.trim()) {
      setErrorMsg("Please enter your name.");
      return;
    }

    if (!stateName.trim() || !district.trim()) {
      setErrorMsg("Please enter both State and District.");
      return;
    }

    setSaving(true);
    setErrorMsg("");
    setSuccessMsg("");

    const parsedLand = parseFloat(landSizeAcres);
    const landValue = !isNaN(parsedLand) && parsedLand > 0 ? parsedLand : null;

    const { error } = await supabase.from("farmer_profiles").upsert(
      {
        user_id: userId,
        name: name.trim(),
        country: "India",
        state: stateName.trim(),
        district: district.trim(),
        land_size_acres: landValue,
        soil_type: soilType.trim() || null,
        primary_crops: selectedCrops,
        farm_photo_url: farmPhotoUrl.trim() || null,
        onboarding_done: completionPct >= 50,
      },
      { onConflict: "user_id" }
    );

    setSaving(false);

    if (error) {
      setErrorMsg(error.message || "Failed to save profile. Please try again.");
    } else {
      setSuccessMsg("Your farm profile has been saved successfully!");
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.replace("/login");
  };

  if (loadingAuth) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F2F2E7] text-[#16591B]">
        <div className="flex flex-col items-center gap-3">
          <Sprout className="animate-bounce" size={40} />
          <p className="text-sm font-semibold">Loading farm details...</p>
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

      {/* Mobile hamburger */}
      <button
        onClick={() => setSidebarOpen(!sidebarOpen)}
        className="fixed left-4 top-4 z-50 rounded-xl bg-[#16591B] p-3 text-white shadow-lg transition hover:bg-[#124716] focus:outline-none focus:ring-2 focus:ring-[#1DE527] focus:ring-offset-2 lg:hidden"
        aria-label={sidebarOpen ? "Close sidebar" : "Open sidebar"}
      >
        {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
      </button>

      {/* Sidebar */}
      <aside
        className={`fixed left-0 top-0 z-40 flex h-screen w-64 flex-col bg-[#16591B] p-5 text-white shadow-2xl transition-transform duration-300 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        } lg:translate-x-0`}
      >
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-[#16591B]">
            <Sprout size={22} />
          </div>
          <div>
            <p className="text-lg font-bold leading-tight">FarmSphere</p>
            <p className="text-[11px] text-white/55">AI for smarter farming</p>
          </div>
        </div>

        {/* Primary nav */}
        <nav className="mt-8 space-y-1" aria-label="Sidebar Navigation">
          <Link
            href="/dashboard"
            className="flex w-full items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-medium text-white/65 transition hover:bg-white/10 hover:text-white"
          >
            <Home size={17} />
            Dashboard
          </Link>
          <Link
            href="/dashboard/ai"
            className="flex w-full items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-medium text-white/65 transition hover:bg-white/10 hover:text-white"
          >
            <MessageCircle size={17} />
            AI Assistant
          </Link>
          <Link
            href="/dashboard/farm"
            className="flex w-full items-center gap-3 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-medium text-white"
          >
            <Sprout size={17} />
            My Farm
          </Link>
          <Link
            href="/dashboard/market"
            className="flex w-full items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-medium text-white/65 transition hover:bg-white/10 hover:text-white"
          >
            <ShoppingBasket size={17} />
            Market Prices
          </Link>
          <Link
            href="/dashboard/consultants"
            className="flex w-full items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-medium text-white/65 transition hover:bg-white/10 hover:text-white"
          >
            <Users size={17} />
            Consultants
          </Link>
        </nav>

        {/* Bottom nav */}
        <div className="mt-auto space-y-1 border-t border-white/10 pt-4">
          <Link
            href="/dashboard/settings"
            className="flex w-full items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-medium text-white/60 transition hover:bg-white/10 hover:text-white"
          >
            <Settings size={17} />
            Settings
          </Link>
          <button
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-medium text-white/60 transition hover:bg-white/10 hover:text-white"
          >
            <LogOut size={17} />
            Logout
          </button>
        </div>
      </aside>

      {/* Main content area */}
      <section className="min-h-screen lg:ml-64">
        {/* Header */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[#16591B]/10 bg-white/50 px-6 py-4 backdrop-blur-xl lg:px-10">
          <div className="flex items-center gap-3 pl-14 lg:pl-0">
            <Link
              href="/dashboard"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/80 text-[#16591B] shadow-sm transition hover:bg-white focus:outline-none focus:ring-2 focus:ring-[#1DE527]"
              aria-label="Back to dashboard"
            >
              <ArrowLeft size={18} />
            </Link>
            <div>
              <p className="text-xs text-[#52715A]">Farmer Portal</p>
              <h1 className="text-lg font-bold leading-tight">My Farm Profile</h1>
            </div>
          </div>
        </header>

        {/* Form Container */}
        <div className="p-5 lg:p-10 max-w-4xl">
          {/* Header Card */}
          <div className="rounded-[2rem] bg-[#16591B] p-6 text-white shadow-xl lg:p-8">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-white/90">
                  <Leaf size={12} />
                  Farm Management
                </span>
                <h2 className="mt-2 text-2xl font-bold lg:text-3xl">
                  My Farm Details
                </h2>
                <p className="mt-1 text-sm text-white/70 max-w-lg">
                  Keep your farm information updated so FarmSphere AI can deliver
                  accurate crop health advice, weather warnings, and market insights.
                </p>
              </div>

              {/* Completion Gauge */}
              <div className="rounded-2xl bg-white/10 p-4 text-center backdrop-blur-md shrink-0">
                <p className="text-[11px] font-medium text-white/70 uppercase tracking-wider">
                  Profile Completion
                </p>
                <p className="mt-1 text-3xl font-bold text-[#1DE527]">
                  {completionPct}%
                </p>
                <div className="mt-2 h-2 w-32 overflow-hidden rounded-full bg-white/20">
                  <div
                    className="h-full bg-[#1DE527] transition-all duration-500"
                    style={{ width: `${completionPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Feedback alerts */}
          {successMsg && (
            <div className="mt-6 flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/90 p-4 text-emerald-800 shadow-sm">
              <CheckCircle2 size={20} className="shrink-0 text-emerald-600" />
              <p className="text-sm font-medium">{successMsg}</p>
            </div>
          )}

          {errorMsg && (
            <div className="mt-6 rounded-2xl border border-red-200 bg-red-50/90 p-4 text-red-700 shadow-sm">
              <p className="text-sm font-medium">{errorMsg}</p>
            </div>
          )}

          {/* Profile Form */}
          <form onSubmit={handleSaveProfile} className="mt-6 space-y-6">
            {/* Section 1: Farmer & Location */}
            <div className="rounded-[1.5rem] border border-white/70 bg-white/65 p-6 shadow-lg backdrop-blur-xl">
              <h3 className="text-base font-bold text-[#12351A] flex items-center gap-2">
                <MapPin size={18} className="text-[#16591B]" />
                Personal &amp; Location Info
              </h3>

              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                {/* Farmer Name */}
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-semibold text-[#12351A]">
                    Farmer Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full rounded-xl border border-[#16591B]/15 bg-white px-4 py-3 text-sm text-[#12351A] outline-none transition focus:border-[#16591B] focus:ring-2 focus:ring-[#16591B]/10"
                  />
                </div>

                {/* State */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#12351A]">
                    State <span className="text-red-500">*</span>
                  </label>
                  <select
                    required
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    className="w-full rounded-xl border border-[#16591B]/15 bg-white px-4 py-3 text-sm text-[#12351A] outline-none transition focus:border-[#16591B] focus:ring-2 focus:ring-[#16591B]/10"
                  >
                    <option value="">Select State</option>
                    {INDIAN_STATES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                {/* District */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#12351A]">
                    District <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    placeholder="e.g. Pune, Nashik, Ludhiana"
                    className="w-full rounded-xl border border-[#16591B]/15 bg-white px-4 py-3 text-sm text-[#12351A] outline-none transition focus:border-[#16591B] focus:ring-2 focus:ring-[#16591B]/10"
                  />
                </div>
              </div>
            </div>

            {/* Section 2: Farm & Soil Details */}
            <div className="rounded-[1.5rem] border border-white/70 bg-white/65 p-6 shadow-lg backdrop-blur-xl">
              <h3 className="text-base font-bold text-[#12351A] flex items-center gap-2">
                <Sprout size={18} className="text-[#16591B]" />
                Farm Size &amp; Soil Type
              </h3>

              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                {/* Land Size in Acres */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#12351A]">
                    Total Land Size (in Acres)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="10000"
                    value={landSizeAcres}
                    onChange={(e) => setLandSizeAcres(e.target.value)}
                    placeholder="e.g. 3.5"
                    className="w-full rounded-xl border border-[#16591B]/15 bg-white px-4 py-3 text-sm text-[#12351A] outline-none transition focus:border-[#16591B] focus:ring-2 focus:ring-[#16591B]/10"
                  />
                </div>

                {/* Soil Type */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#12351A]">
                    Soil Type
                  </label>
                  <select
                    value={soilType}
                    onChange={(e) => setSoilType(e.target.value)}
                    className="w-full rounded-xl border border-[#16591B]/15 bg-white px-4 py-3 text-sm text-[#12351A] outline-none transition focus:border-[#16591B] focus:ring-2 focus:ring-[#16591B]/10"
                  >
                    <option value="">Select Soil Type</option>
                    {SOIL_TYPES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Section 3: Crops Selection */}
            <div className="rounded-[1.5rem] border border-white/70 bg-white/65 p-6 shadow-lg backdrop-blur-xl">
              <h3 className="text-base font-bold text-[#12351A] flex items-center gap-2">
                <Leaf size={18} className="text-[#16591B]" />
                Primary Crops Grown
              </h3>
              <p className="mt-1 text-xs text-[#52715A]">
                Select all crops currently cultivated on your farm.
              </p>

              {/* Crop Chips */}
              <div className="mt-4 flex flex-wrap gap-2">
                {COMMON_CROPS.map((crop) => {
                  const isSelected = selectedCrops.includes(crop);
                  return (
                    <button
                      key={crop}
                      type="button"
                      onClick={() => toggleCrop(crop)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium transition-all ${
                        isSelected
                          ? "bg-[#16591B] text-white shadow-sm"
                          : "bg-white text-[#12351A] border border-[#16591B]/15 hover:border-[#16591B]/40"
                      }`}
                    >
                      {isSelected && <Check size={13} />}
                      {crop}
                    </button>
                  );
                })}
              </div>

              {/* Custom Crop Input */}
              <div className="mt-4 flex gap-2">
                <input
                  type="text"
                  value={customCrop}
                  onChange={(e) => setCustomCrop(e.target.value)}
                  placeholder="Add other crop (e.g. Ginger)"
                  className="rounded-xl border border-[#16591B]/15 bg-white px-4 py-2 text-xs text-[#12351A] outline-none transition focus:border-[#16591B]"
                />
                <button
                  type="button"
                  onClick={addCustomCrop}
                  className="rounded-xl bg-[#16591B]/10 px-4 py-2 text-xs font-semibold text-[#16591B] transition hover:bg-[#16591B]/20"
                >
                  Add Crop
                </button>
              </div>
            </div>

            {/* Section 4: Farm Photo URL (Optional) */}
            <div className="rounded-[1.5rem] border border-white/70 bg-white/65 p-6 shadow-lg backdrop-blur-xl">
              <h3 className="text-base font-bold text-[#12351A]">
                Farm Photo (Optional)
              </h3>
              <p className="mt-1 text-xs text-[#52715A]">
                Add an image URL of your farm or crop fields.
              </p>

              <input
                type="url"
                value={farmPhotoUrl}
                onChange={(e) => setFarmPhotoUrl(e.target.value)}
                placeholder="https://example.com/my-farm-photo.jpg"
                className="mt-4 w-full rounded-xl border border-[#16591B]/15 bg-white px-4 py-3 text-sm text-[#12351A] outline-none transition focus:border-[#16591B] focus:ring-2 focus:ring-[#16591B]/10"
              />
            </div>

            {/* Actions */}
            <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={saving}
                className="w-full sm:w-auto rounded-xl bg-[#16591B] px-8 py-3.5 text-sm font-semibold text-white shadow-lg transition hover:bg-[#124716] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? "Saving Profile..." : "Save Profile"}
              </button>

              <Link
                href="/dashboard"
                className="w-full sm:w-auto text-center rounded-xl border border-[#16591B]/20 bg-white/50 px-6 py-3.5 text-sm font-semibold text-[#16591B] transition hover:bg-[#16591B] hover:text-white"
              >
                Back to Dashboard
              </Link>
            </div>
          </form>
        </div>
      </section>
    </main>
  );
}
