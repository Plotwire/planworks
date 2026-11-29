"use client";

import React from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { NeedsSignalBoundary } from "@/components/NeedsSignal";
import AppFrame from "@/components/shell/AppFrame";

const SymbolLibrary = dynamic(() => import("@/components/SymbolLibrary"), {
  ssr: false,
  // Inside the frame (rail and top bar show at once), so just the page area.
  loading: () => (
    <div className="w-full min-h-[50vh] flex items-center justify-center">
      <div className="text-[10px] tracking-[0.3em] text-pw-muted uppercase">Loading&hellip;</div>
    </div>
  ),
});

export default function SymbolsPage() {
  const router = useRouter();
  // In the app's frame, with the rail (components/shell/AppFrame.jsx).
  return (
    <AppFrame current="symbols" crumb="Symbol library">
      <NeedsSignalBoundary><SymbolLibrary onClose={() => router.push("/")} /></NeedsSignalBoundary>
    </AppFrame>
  );
}
