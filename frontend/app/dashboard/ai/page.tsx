"use client";

import { useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Sprout } from "lucide-react";
import DashboardLayout from "../../../components/DashboardLayout";

function RedirectToHub() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const q = searchParams.get("q");
    const target = q
      ? `/dashboard/hub?q=${encodeURIComponent(q)}`
      : "/dashboard/hub";
    router.replace(target);
  }, [router, searchParams]);

  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-[#16591B]">
      <Sprout size={36} className="animate-pulse" />
      <p className="text-sm font-semibold">
        Opening the Farmer Information Hub...
      </p>
    </div>
  );
}

export default function LegacyAiRedirectPage() {
  return (
    <DashboardLayout pageTitle="Information Hub">
      <Suspense fallback={null}>
        <RedirectToHub />
      </Suspense>
    </DashboardLayout>
  );
}
