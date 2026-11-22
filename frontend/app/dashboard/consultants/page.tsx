"use client";

import { useState, useEffect } from "react";
import { Users, Star, CheckCircle2, AlertCircle, RefreshCw } from "lucide-react";
import DashboardLayout from "../../../components/DashboardLayout";

type Consultant = {
  user_id: string;
  name: string;
  specializations: string[];
  languages: string[];
  experience_years: number;
  rating: number;
  review_count: number;
  bio?: string;
  verification_status: string;
};

export default function ConsultantsPage() {
  const [loading, setLoading] = useState(true);
  const [consultants, setConsultants] = useState<Consultant[]>([]);
  const [bookingMsg, setBookingMsg] = useState<string | null>(null);

  useEffect(() => {
    async function fetchConsultants() {
      try {
        const res = await fetch("http://localhost:5000/api/consultant/list");
        const data = await res.json();

        if (data.consultants && Array.isArray(data.consultants)) {
          setConsultants(data.consultants);
        }
      } catch {
        // Handle network fallback
      } finally {
        setLoading(false);
      }
    }
    fetchConsultants();
  }, []);

  const handleBookAppointment = (c: Consultant) => {
    setBookingMsg(`Appointment booking with ${c.name || 'Consultant'} initiated.`);
  };

  return (
    <DashboardLayout pageTitle="Agricultural Consultants">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Banner */}
        <div className="flex items-center justify-between rounded-[2rem] bg-[#16591B] p-6 text-white shadow-xl">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1DE527]">
              <Users size={14} /> Expert Network
            </div>
            <h2 className="mt-1 text-2xl font-bold">Verified Agricultural Experts</h2>
            <p className="mt-1 text-xs text-white/70">
              Connect with certified agronomists, soil specialists, and crop protection consultants.
            </p>
          </div>
          <div className="hidden h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-[#1DE527] sm:flex">
            <Users size={24} />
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

        {/* Consultants List */}
        <div className="rounded-[1.5rem] border border-white/70 bg-white/65 p-6 shadow-lg backdrop-blur-xl">
          <h3 className="mb-4 text-base font-bold text-[#12351A]">Available Agronomists</h3>

          {loading ? (
            <div className="flex items-center justify-center gap-2 p-8 text-sm text-[#16591B]">
              <RefreshCw size={18} className="animate-spin" /> Querying verified consultant database...
            </div>
          ) : consultants.length === 0 ? (
            <div className="space-y-3 p-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
                <AlertCircle size={24} />
              </div>
              <h4 className="text-sm font-bold text-[#12351A]">No Verified Consultants Listed Yet</h4>
              <p className="mx-auto max-w-md text-xs text-[#52715A]">
                There are currently no verified agricultural consultants in the database for your district. Consultant applications are reviewed and verified manually by admin staff.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {consultants.map((c) => (
                <div key={c.user_id} className="space-y-3 rounded-2xl border border-white/80 bg-white/80 p-5 shadow-sm">
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="font-bold text-[#12351A]">{c.name || "Agronomist"}</h4>
                      <p className="text-xs text-[#52715A]">
                        {c.experience_years ? `${c.experience_years} years experience` : "Certified Agronomist"}
                      </p>
                    </div>
                    <span className="flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-700">
                      <Star size={12} className="fill-amber-400 text-amber-400" />
                      {c.rating || "5.0"} ({c.review_count || 0})
                    </span>
                  </div>

                  {c.specializations && c.specializations.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {c.specializations.map((spec) => (
                        <span key={spec} className="rounded-full bg-[#16591B]/10 px-2 py-0.5 text-[10px] font-semibold text-[#16591B]">
                          {spec}
                        </span>
                      ))}
                    </div>
                  )}

                  <button
                    onClick={() => handleBookAppointment(c)}
                    className="w-full rounded-xl bg-[#16591B] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#124716]"
                  >
                    Book Consultation
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
