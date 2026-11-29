"use client";

import React, { Suspense } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { NeedsSignalBoundary } from "@/components/NeedsSignal";
import AppRail from "@/components/shell/AppRail";
import { useRailAccount } from "@/components/shell/AppFrame";

// The app's own loading screen colours (it was a dark navy of its own).
function Loading() {
  return (
    <div className="w-full h-full flex items-center justify-center bg-[#F4F6F9] dark:bg-[#0B1117]">
      <div className="text-[10px] tracking-[0.3em] text-slate-400 uppercase">Loading sketch…</div>
    </div>
  );
}

const CadSketch = dynamic(() => import("@/components/cad/CadSketch"), {
  ssr: false,
  loading: () => <Loading />,
});

// Sketch a plan, with the slim rail on the left (app consistency, batch 6):
// the same rail as the drawing editor, so any section is one click away. The
// sketch itself fills the rest, exactly as before.
function SketchInner() {
  const sp = useSearchParams();
  const rail = useRailAccount();
  return (
    <div className="fixed inset-0 flex">
      <AppRail slim timesheets={rail.timesheets} initials={rail.initials} />
      <div className="relative flex-1 min-w-0">
        <NeedsSignalBoundary>
          <CadSketch
            openSketchId={sp.get("load") || null}
            linkProject={sp.get("project") || null}
            linkSheet={sp.get("sheet") || null}
            linkName={sp.get("name") || null}
          />
        </NeedsSignalBoundary>
      </div>
    </div>
  );
}

export default function SketchPage() {
  return (
    <Suspense fallback={<div className="fixed inset-0"><Loading /></div>}>
      <SketchInner />
    </Suspense>
  );
}
