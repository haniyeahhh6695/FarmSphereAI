"use client";
import Link from "next/link";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase";
import { ArrowLeft, Phone, Sprout } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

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

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (phone.length !== 10) {
      setMessage("Please enter a valid 10-digit mobile number.");
      return;
    }

    setLoading(true);
    setMessage("");

    const formattedPhone = `+91${phone}`;

    try {
      const res = await fetch("http://localhost:5000/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: formattedPhone }),
      });

      const data = await res.json();

      if (!res.ok) {
        setMessage(data.error || "Failed to send OTP.");
        setLoading(false);
        return;
      }

      sessionStorage.setItem("farmsphere_phone", formattedPhone);
      router.push("/verify");
    } catch {
      // Fallback to direct client call if backend server is unreachable
      const { error } = await supabase.auth.signInWithOtp({
        phone: formattedPhone,
      });

      if (error) {
        setMessage(error.message);
        setLoading(false);
        return;
      }

      sessionStorage.setItem("farmsphere_phone", formattedPhone);
      router.push("/verify");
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
                    AI for smarter farming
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
                Access your personalized farming assistant, weather insights,
                market information, expert support, and more.
              </p>
            </div>

            <p className="text-sm text-white/50">
              Built for farmers, powered by AI.
            </p>
          </div>

          {/* Right side */}
          <div className="p-8 sm:p-12">
            <Link
              href="/"
              className="mb-10 inline-flex items-center gap-2 text-sm font-medium text-[#52715A] transition hover:text-[#16591B]"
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
                    AI for smarter farming
                  </p>
                </div>
              </div>
            </div>

            <h2 className="text-3xl font-bold tracking-tight">
              Welcome to FarmSphere
            </h2>

            <p className="mt-3 text-[#52715A]">
              Sign in to continue to your farm dashboard.
            </p>

            <form onSubmit={handleSendOtp} className="mt-8 space-y-5">
              <div>
                <label className="mb-2 block text-sm font-semibold">
                  Phone number
                </label>

                <div className="flex items-center rounded-2xl border border-[#16591B]/15 bg-white/70 px-4 transition focus-within:border-[#16591B] focus-within:ring-4 focus-within:ring-[#16591B]/10">
                  <Phone size={18} className="text-[#52715A]" />

                  <span className="ml-3 border-r border-[#16591B]/10 pr-3 text-sm font-semibold text-[#16591B]">
                    +91
                  </span>

                  <input
                    type="tel"
                    autoComplete="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                    placeholder="Enter mobile number"
                    className="w-full bg-transparent px-3 py-4 text-sm outline-none placeholder:text-[#52715A]/60"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-2xl bg-[#16591B] px-5 py-4 font-semibold text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-[#124716] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? "Sending OTP..." : "Send OTP"}
              </button>

              {message && (
                <p className="mt-4 text-center text-sm text-[#52715A]">
                  {message}
                </p>
              )}
            </form>

            <p className="mt-6 text-center text-xs leading-5 text-[#52715A]">
              By continuing, you agree to FarmSphere&apos;s terms and privacy
              policy.
            </p>

            <div className="mt-10 rounded-2xl border border-[#4FC3F7]/20 bg-[#4FC3F7]/10 p-4 text-sm text-[#52715A]">
              <span className="font-semibold text-[#16591B]">
                Why phone login?
              </span>{" "}
              Phone-based access keeps FarmSphere simple and accessible for
              farmers.
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}