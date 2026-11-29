"use client";

import React from "react";
import dynamic from "next/dynamic";
import { NeedsSignalBoundary } from "@/components/NeedsSignal";
import AppFrame from "@/components/shell/AppFrame";

const WorkPlanner = dynamic(() => import("@/components/WorkPlanner"), {
  ssr: false,
  // Inside the frame (rail and top bar show at once), so just the page area.
  loading: () => (
    <div className="w-full min-h-[50vh] flex items-center justify-center">
      <div className="text-[10px] tracking-[0.3em] text-pw-muted uppercase">{"Loading planner…"}</div>
    </div>
  ),
});

// In the app's frame, with the rail (components/shell/AppFrame.jsx). The
// view-only link for the lads (app/planner/view) is a page of its own,
// without the rail.
export default function PlannerPage() {
  return (
    <AppFrame current="planner" crumb="Work planner">
      <NeedsSignalBoundary><WorkPlanner framed /></NeedsSignalBoundary>
    </AppFrame>
  );
}
