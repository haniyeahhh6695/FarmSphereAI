"use client";

import Link from "next/link";
import { ArrowLeft, Leaf } from "lucide-react";
import { useState, useEffect } from "react";
import { supabase } from "../../lib/supabase";
import { useRouter } from "next/navigation";

export default function VerifyPage() {
  const router = useRouter();
  const [otp, setOtp] = useState("");
  const [phone, setPhone] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;

    async function init() {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session && active) {
        router.replace("/dashboard");
        return;
      }

      if (typeof window !== "undefined") {
        const storedPhone = sessionStorage.getItem("farmsphere_phone");
        if (active) {
          setPhone(storedPhone);
        }
      }
    }

    init();

    return () => {
      active = false;
    };
  }, [router]);

  const handleVerify = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    if (otp.length !== 6) {
      setMessage("Please enter the 6-digit OTP.");
      return;
    }

    if (!phone) {
      setMessage("Phone number not found. Please return to login.");
      return;
    }

    setLoading(true);
    setMessage("");

    try {
      const res = await fetch("http://localhost:5000/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone,
          token: otp,
          consent_given: true,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setMessage(data.error || "OTP verification failed.");
        setLoading(false);
        return;
      }

      if (data.session) {
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        });

        if (sessionError) {
          setMessage(sessionError.message);
          setLoading(false);
          return;
        }

        router.replace("/dashboard");
      } else {
        setMessage("Verification succeeded but no session was returned.");
      }
    } catch {
      // Fallback to direct client call if backend server is unreachable
      const { error } = await supabase.auth.verifyOtp({
        phone,
        token: otp,
        type: "sms",
      });

      if (error) {
        setMessage(error.message);
        setLoading(false);
        return;
      }

      router.replace("/dashboard");
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (!phone) {
      setMessage("Phone number not found. Please return to login.");
      return;
    }

    setResending(true);
    setMessage("");

    try {
      const res = await fetch("http://localhost:5000/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });

      const data = await res.json();

      if (!res.ok) {
        setMessage(data.error || "Failed to resend OTP.");
      } else {
        setMessage("OTP resent successfully!");
      }
    } catch {
      const { error } = await supabase.auth.signInWithOtp({ phone });
      if (error) {
        setMessage(error.message);
      } else {
        setMessage("OTP resent successfully!");
      }
    } finally {
      setResending(false);
    }
  };


  return (
    <main className="min-h-screen bg-[#F2F2E7] text-[#12351A]">
      <div className="mx-auto flex min-h-screen max-w-7xl items-center justify-center px-6 py-12">
        <div className="w-full max-w-md rounded-[2rem] border border-white/70 bg-white/60 p-8 shadow-2xl backdrop-blur-xl sm:p-12">

          <Link
            href="/login"
            className="mb-10 inline-flex items-center gap-2 text-sm font-medium text-[#52715A] transition hover:text-[#16591B]"
          >
            <ArrowLeft size={17} />
            Back to login
          </Link>

          <div className="mb-8 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#16591B] text-white">
            <Leaf size={24} />
          </div>

          <h1 className="text-3xl font-bold tracking-tight">
            Verify your number
          </h1>

          <p className="mt-3 leading-6 text-[#52715A]">
            {phone ? (
              <>
                Enter the 6-digit OTP sent to{" "}
                <span className="font-semibold text-[#16591B]">{phone}</span>.
              </>
            ) : (
              "Enter the 6-digit OTP sent to your mobile number."
            )}
          </p>

          <form onSubmit={handleVerify} className="mt-8">
            <div>
              <label className="mb-2 block text-sm font-semibold">
                OTP
              </label>

              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otp}
                onChange={(e) =>
                  setOtp(e.target.value.replace(/\D/g, ""))
                }
                placeholder="Enter 6-digit OTP"
                className="w-full rounded-2xl border border-[#16591B]/15 bg-white/70 px-4 py-4 text-center text-lg tracking-[0.5em] outline-none transition focus:border-[#16591B] focus:ring-4 focus:ring-[#16591B]/10"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-6 w-full rounded-2xl bg-[#16591B] px-5 py-4 font-semibold text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-[#124716] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Verifying..." : "Verify OTP"}
            </button>
          </form>

          {message && (
            <p className="mt-4 text-center text-sm text-[#52715A]">
              {message}
            </p>
          )}

          <button
            type="button"
            onClick={handleResendOtp}
            disabled={resending}
            className="mt-4 w-full text-sm font-medium text-[#52715A] transition hover:text-[#16591B] disabled:opacity-50"
          >
            {resending ? "Resending..." : "Resend OTP"}
          </button>
        </div>
      </div>
    </main>
  );
}