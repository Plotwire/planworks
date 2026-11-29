"use client";

import React from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/AppShell";
import { NeedsSignalBoundary } from "@/components/NeedsSignal";
import AppFrame from "@/components/shell/AppFrame";

const BusinessInfo = dynamic(() => import("@/components/BusinessInfo"), {
  ssr: false,
  // Inside the frame (rail and top bar show at once), so just the page area.
  loading: () => (
    <div className="w-full min-h-[50vh] flex items-center justify-center">
      <div className="text-[10px] tracking-[0.3em] text-pw-muted uppercase">Loading&hellip;</div>
    </div>
  ),
});

export default function BusinessPage() {
  const router = useRouter();
  const { refreshCompany } = useApp();
  // In the app's frame, with the rail (components/shell/AppFrame.jsx). The
  // first-run welcome form (components/AppShell.jsx) stays on its own.
  return (
    <AppFrame current="business" crumb="Business information">
      <NeedsSignalBoundary><BusinessInfo onSaved={refreshCompany} onClose={() => router.push("/")} /></NeedsSignalBoundary>
    </AppFrame>
  );
}
