"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  KeyRound,
  Phone,
  RefreshCw,
  ShieldCheck,
  Sprout,
  UserPlus,
} from "lucide-react";
import SearchableSelect from "../../components/SearchableSelect";
import {
  AGRICULTURAL_CROPS,
  INDIAN_STATES,
  PREFERRED_LANGUAGES,
  getDistrictsForState,
} from "../../lib/agri-options";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

type AuthStep = "phone" | "otp" | "register";

export default function LoginPage() {
  const router = useRouter();

  const [step, setStep] = useState<AuthStep>("phone");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");

  // Demo OTP state (populated only when backend returns demo_mode: true in dev)
  const [demoMode, setDemoMode] = useState(false);
  const [demoOtp, setDemoOtp] = useState<string | null>(null);
  const [demoLabel, setDemoLabel] = useState<string>("DEMO OTP — NO SMS SENT");
  const [cooldownSeconds, setCooldownSeconds] = useState<number>(0);

  // First-time farmer registration state
  const [registrationToken, setRegistrationToken] = useState<string | null>(null);
  const [fullName, setFullName] = useState("");
  const [stateName, setStateName] = useState("");
  const [district, setDistrict] = useState("");
  const [village, setVillage] = useState("");
  const [preferredLanguage, setPreferredLanguage] = useState("en");
  const [primaryCrop, setPrimaryCrop] = useState("");

  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const isPhoneValid = /^[6-9]\d{9}$/.test(phone);
  const formattedPhone = `+91${phone}`;

  // Redirect to dashboard if user is already authenticated
  useEffect(() => {
    let active = true;
    async function checkExistingSession() {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session && active) {
        router.replace("/dashboard");
      }
    }
    checkExistingSession();
    return () => {
      active = false;
    };
  }, [router]);

  // Resend cooldown timer
  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  const handleGenerateOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!isPhoneValid) {
      setErrorMsg("Please enter a valid 10-digit Indian mobile number (starting with 6–9).");
      return;
    }

    setLoading(true);
    setErrorMsg("");
    setSuccessMsg("");

    try {
      const res = await fetch(`${API_URL}/api/auth/send-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: formattedPhone }),
      });

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        if (data?.retryAfterSeconds) {
          setCooldownSeconds(data.retryAfterSeconds);
        }
        setErrorMsg(data?.error || "Failed to generate OTP.");
        return;
      }

      sessionStorage.setItem("farmsphere_phone", formattedPhone);
      setOtp("");

      if (data?.demo_mode && data?.demo_otp) {
        setDemoMode(true);
        setDemoOtp(data.demo_otp);
        setDemoLabel(data.demo_label || "DEMO OTP — NO SMS SENT");
      } else {
        setDemoMode(false);
        setDemoOtp(null);
      }

      setCooldownSeconds(data?.resend_cooldown_seconds || 30);
      setSuccessMsg(data?.message || "OTP generated.");
      setStep("otp");
    } catch {
      setErrorMsg("Unable to reach the authentication server. Please ensure the backend is running.");
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (cooldownSeconds > 0 || resending) return;
    setResending(true);
    setErrorMsg("");
    setSuccessMsg("");

    try {
      const res = await fetch(`${API_URL}/api/auth/send-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: formattedPhone }),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok) {
        if (data?.retryAfterSeconds) {
          setCooldownSeconds(data.retryAfterSeconds);
        }
        setErrorMsg(data?.error || "Failed to resend OTP.");
        return;
      }

      setOtp("");
      if (data?.demo_mode && data?.demo_otp) {
        setDemoMode(true);
        setDemoOtp(data.demo_otp);
        setDemoLabel(data.demo_label || "DEMO OTP — NO SMS SENT");
      }
      setCooldownSeconds(data?.resend_cooldown_seconds || 30);
      setSuccessMsg("A new OTP has been generated.");
    } catch {
      setErrorMsg("Unable to reach the authentication server.");
    } finally {
      setResending(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp)) {
      setErrorMsg("Please enter the 6-digit numeric OTP.");
      return;
    }

    setLoading(true);
    setErrorMsg("");
    setSuccessMsg("");

    try {
      const res = await fetch(`${API_URL}/api/auth/verify-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: formattedPhone,
          token: otp,
          consent_given: true,
        }),
      });

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        setErrorMsg(data?.error || "OTP verification failed.");
        return;
      }

      if (data?.needs_registration && data?.registration_token) {
        setRegistrationToken(data.registration_token);
        setDemoOtp(null);
        setSuccessMsg("Phone verified! Complete your farmer profile to continue.");
        setStep("register");
        return;
      }

      if (data?.session) {
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        });

        if (sessionError) {
          setErrorMsg(sessionError.message);
          return;
        }

        router.replace("/dashboard");
      } else {
        setErrorMsg("Verification succeeded, but no session was returned.");
      }
    } catch {
      setErrorMsg("Unable to verify OTP. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !stateName.trim() || !district.trim()) {
      setErrorMsg("Full name, state, and district are required.");
      return;
    }
    if (!registrationToken) {
      setErrorMsg("Registration session missing. Please verify your phone number again.");
      setStep("phone");
      return;
    }

    setLoading(true);
    setErrorMsg("");
    setSuccessMsg("");

    try {
      const res = await fetch(`${API_URL}/api/auth/complete-registration`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          registration_token: registrationToken,
          name: fullName.trim(),
          state: stateName.trim(),
          district: district.trim(),
          village: village.trim(),
          language: preferredLanguage,
          primary_crop: primaryCrop.trim(),
          consent_given: true,
        }),
      });

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        setErrorMsg(data?.error || "Could not complete registration.");
        return;
      }

      if (data?.session) {
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        });

        if (sessionError) {
          setErrorMsg(sessionError.message);
          return;
        }

        router.replace("/dashboard");
      } else {
        setErrorMsg("Registration saved, but no session was returned.");
      }
    } catch {
      setErrorMsg("Unable to save registration. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#F2F2E7] text-[#12351A]">
      <div className="mx-auto flex min-h-screen max-w-7xl items-center justify-center px-6 py-12">
        <div className="grid w-full max-w-5xl overflow-hidden rounded-[2rem] border border-white/70 bg-white/60 shadow-2xl backdrop-blur-xl lg:grid-cols-2">
          {/* Left side */}
          <div className="hidden bg-[#16591B] p-12 text-white lg:flex lg:flex-col lg:justify-between">
            <div>
              <Link href="/" className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-[#16591B]">
                  <Sprout size={24} />
                </div>

                <div>
                  <p className="text-xl font-bold">FarmSphere</p>
                  <p className="text-xs text-white/70">
                    Farmer-first agricultural hub
                  </p>
                </div>
              </Link>
            </div>

            <div>
              <h1 className="text-4xl font-bold leading-tight">
                Your farm.
                <br />
                Smarter decisions.
              </h1>

              <p className="mt-5 max-w-md leading-7 text-white/70">
                Access weather forecasts, mandi prices, crop disease guidance,
                soil health tools, government schemes, and expert support.
              </p>
            </div>

            <p className="text-sm text-white/50">
              Built for Indian farmers.
            </p>
          </div>

          {/* Right side */}
          <div className="p-8 sm:p-12">
            <Link
              href="/"
              className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-[#52715A] transition hover:text-[#16591B]"
            >
              <ArrowLeft size={17} />
              Back to home
            </Link>

            <div className="mb-8 lg:hidden">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#16591B] text-white">
                  <Sprout size={23} />
                </div>

                <div>
                  <p className="text-xl font-bold">FarmSphere</p>
                  <p className="text-xs text-[#52715A]">
                    Farmer-first agricultural hub
                  </p>
                </div>
              </div>
            </div>

            {/* Step 1: Phone Number Entry */}
            {step === "phone" && (
              <>
                <h2 className="text-3xl font-bold tracking-tight">
                  Welcome to FarmSphere
                </h2>

                <p className="mt-3 text-[#52715A]">
                  Sign in with your 10-digit Indian mobile number to continue.
                </p>

                <form onSubmit={handleGenerateOtp} className="mt-8 space-y-5">
                  <div>
                    <label
                      htmlFor="phone-input"
                      className="mb-2 block text-sm font-semibold"
                    >
                      Phone number
                    </label>

                    <div className="flex items-center rounded-2xl border border-[#16591B]/15 bg-white/70 px-4 transition focus-within:border-[#16591B] focus-within:ring-4 focus-within:ring-[#16591B]/10">
                      <Phone size={18} className="text-[#52715A]" />

                      <span className="ml-3 border-r border-[#16591B]/10 pr-3 text-sm font-semibold text-[#16591B]">
                        +91
                      </span>

                      <input
                        id="phone-input"
                        type="tel"
                        autoComplete="tel"
                        inputMode="numeric"
                        maxLength={10}
                        value={phone}
                        onChange={(e) => {
                          setPhone(e.target.value.replace(/\D/g, "").slice(0, 10));
                          if (errorMsg) setErrorMsg("");
                        }}
                        placeholder="Enter 10-digit mobile number"
                        className="w-full bg-transparent px-3 py-4 text-sm outline-none placeholder:text-[#52715A]/60"
                      />
                    </div>

                    {phone.length === 10 && !isPhoneValid && (
                      <p className="mt-2 text-xs font-medium text-red-600">
                        Indian mobile numbers must start with 6, 7, 8, or 9.
                      </p>
                    )}
                  </div>

                  {errorMsg && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-700"
                    >
                      <AlertCircle size={16} className="mt-0.5 shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading || !isPhoneValid}
                    className="w-full rounded-2xl bg-[#16591B] px-5 py-4 font-semibold text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-[#124716] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {loading ? "Generating OTP..." : "Generate OTP"}
                  </button>
                </form>

                <p className="mt-6 text-center text-xs leading-5 text-[#52715A]">
                  By continuing, you agree to FarmSphere&apos;s terms and privacy
                  policy.
                </p>

                <div className="mt-8 rounded-2xl border border-[#4FC3F7]/20 bg-[#4FC3F7]/10 p-4 text-sm text-[#52715A]">
                  <span className="font-semibold text-[#16591B]">
                    Why phone login?
                  </span>{" "}
                  Phone-based access keeps FarmSphere simple and accessible for
                  farmers.
                </div>
              </>
            )}

            {/* Step 2: OTP Verification + Demo OTP Display */}
            {step === "otp" && (
              <>
                <h2 className="text-3xl font-bold tracking-tight">
                  Verify your number
                </h2>

                <p className="mt-3 text-sm leading-6 text-[#52715A]">
                  Enter the 6-digit OTP for{" "}
                  <span className="font-semibold text-[#16591B]">
                    {formattedPhone}
                  </span>
                  .
                </p>

                {/* Distinct Simulated Demo OTP Panel */}
                {demoMode && demoOtp && (
                  <div className="mt-5 rounded-2xl border-2 border-[#16591B]/30 bg-[#16591B]/5 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#16591B] px-3 py-1 text-[11px] font-bold tracking-wide text-white">
                        <ShieldCheck size={13} className="text-[#1DE527]" />
                        {demoLabel}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#52715A]">
                        <Clock size={12} /> Valid 5 mins
                      </span>
                    </div>

                    <p className="mt-3 text-center font-mono text-3xl font-bold tracking-[0.35em] text-[#16591B]">
                      {demoOtp}
                    </p>

                    <p className="mt-2 text-center text-xs leading-relaxed text-[#52715A]">
                      This is a simulated OTP for local demonstration. No SMS was
                      sent.
                    </p>
                  </div>
                )}

                <form onSubmit={handleVerifyOtp} className="mt-6 space-y-4">
                  <div>
                    <label
                      htmlFor="otp-input"
                      className="mb-2 block text-sm font-semibold"
                    >
                      6-Digit OTP
                    </label>
                    <div className="flex items-center rounded-2xl border border-[#16591B]/15 bg-white/70 px-4 transition focus-within:border-[#16591B] focus-within:ring-4 focus-within:ring-[#16591B]/10">
                      <KeyRound size={18} className="text-[#52715A]" />
                      <input
                        id="otp-input"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={otp}
                        onChange={(e) => {
                          setOtp(e.target.value.replace(/\D/g, "").slice(0, 6));
                          if (errorMsg) setErrorMsg("");
                        }}
                        placeholder="Enter 6-digit OTP"
                        className="w-full bg-transparent px-3 py-4 text-center font-mono text-lg tracking-[0.4em] outline-none placeholder:text-sm placeholder:tracking-normal placeholder:text-[#52715A]/60"
                      />
                    </div>
                  </div>

                  {errorMsg && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-700"
                    >
                      <AlertCircle size={16} className="mt-0.5 shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  {successMsg && !errorMsg && (
                    <div className="flex items-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-800">
                      <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
                      <span>{successMsg}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading || otp.length !== 6}
                    className="w-full rounded-2xl bg-[#16591B] px-5 py-4 font-semibold text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-[#124716] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {loading ? "Verifying OTP..." : "Verify OTP"}
                  </button>
                </form>

                <div className="mt-5 flex items-center justify-between gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setStep("phone");
                      setOtp("");
                      setDemoOtp(null);
                      setErrorMsg("");
                      setSuccessMsg("");
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-[#52715A] hover:text-[#16591B]"
                  >
                    <ArrowLeft size={13} /> Change number
                  </button>

                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={resending || cooldownSeconds > 0}
                    className="inline-flex items-center gap-1.5 font-semibold text-[#16591B] hover:underline disabled:cursor-not-allowed disabled:text-[#52715A] disabled:no-underline"
                  >
                    <RefreshCw size={13} className={resending ? "animate-spin" : ""} />
                    {resending
                      ? "Resending..."
                      : cooldownSeconds > 0
                      ? `Resend OTP in ${cooldownSeconds}s`
                      : "Resend OTP"}
                  </button>
                </div>
              </>
            )}

            {/* Step 3: First-Time Farmer Registration */}
            {step === "register" && (
              <>
                <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-[#16591B]/10 px-3 py-1 text-xs font-bold text-[#16591B]">
                  <UserPlus size={14} /> First-Time Registration
                </div>

                <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                  Complete your farm profile
                </h2>

                <p className="mt-2 text-sm text-[#52715A]">
                  Verified number:{" "}
                  <span className="font-semibold text-[#16591B]">
                    {formattedPhone}
                  </span>
                </p>

                <form onSubmit={handleCompleteRegistration} className="mt-6 space-y-4">
                  <div>
                    <label
                      htmlFor="reg-name"
                      className="mb-1.5 block text-xs font-bold text-[#12351A]"
                    >
                      Full Name <span className="text-[#F93E3E]">*</span>
                    </label>
                    <input
                      id="reg-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Ramesh Patil"
                      className="w-full rounded-xl border border-[#16591B]/20 bg-white/80 px-3.5 py-2.5 text-sm outline-none focus:border-[#16591B] focus:ring-2 focus:ring-[#1DE527]/40"
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <SearchableSelect
                      id="reg-state"
                      label="State"
                      required
                      value={stateName}
                      onChange={(val) => {
                        setStateName(val);
                        setDistrict("");
                      }}
                      options={INDIAN_STATES}
                      placeholder="Select State"
                    />
                    <SearchableSelect
                      id="reg-district"
                      label="District"
                      required
                      value={district}
                      onChange={setDistrict}
                      options={getDistrictsForState(stateName)}
                      disabled={!stateName}
                      placeholder={stateName ? "Select District" : "Select State first"}
                      emptyMessage="No districts found for this state"
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="reg-village"
                        className="mb-1.5 block text-xs font-bold text-[#12351A]"
                      >
                        Village (Optional)
                      </label>
                      <input
                        id="reg-village"
                        type="text"
                        value={village}
                        onChange={(e) => setVillage(e.target.value)}
                        placeholder="e.g. Baramati"
                        className="w-full rounded-xl border border-[#16591B]/20 bg-white/80 px-3.5 py-2.5 text-sm outline-none focus:border-[#16591B] focus:ring-2 focus:ring-[#1DE527]/40"
                      />
                    </div>
                    <SearchableSelect
                      id="reg-lang"
                      label="Preferred Language"
                      value={preferredLanguage}
                      onChange={(val) => setPreferredLanguage(val || "en")}
                      options={PREFERRED_LANGUAGES}
                      placeholder="Select Language"
                    />
                  </div>

                  <SearchableSelect
                    id="reg-crop"
                    label="Primary Crop (Optional)"
                    value={primaryCrop}
                    onChange={setPrimaryCrop}
                    options={AGRICULTURAL_CROPS}
                    placeholder="Search primary crop (e.g. Arecanut, Tomato)"
                  />

                  {errorMsg && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-700"
                    >
                      <AlertCircle size={16} className="mt-0.5 shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={
                      loading ||
                      !fullName.trim() ||
                      !stateName.trim() ||
                      !district.trim()
                    }
                    className="w-full rounded-2xl bg-[#16591B] px-5 py-4 font-semibold text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-[#124716] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {loading
                      ? "Saving Profile..."
                      : "Complete Registration & Continue"}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
