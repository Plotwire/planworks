"use client";
// The Work Planner's look: fonts, palette, status pills and the job card.
import React from "react";

// The app's fonts (app consistency, round 2), as everywhere else: Inter for
// text and buttons, Space Grotesk for names and headings. (The planner used
// the Barlow family before.)
export const FONTS = "var(--font-inter), system-ui, sans-serif";
export const COND = "var(--font-inter), system-ui, sans-serif";
export const SEMI = "var(--font-space-grotesk), var(--font-inter), sans-serif";

export function palette(dark) {
  return dark
    ? { page: "#0E141B", surface: "#16202B", surfaceAlt: "#111A22", line: "#263441", line2: "#202C38", ink: "#E7EDF3", ink2: "#B6C2CE", muted: "#8595A3", header: "#12202B", headerText: "#EAF6F7", headerSub: "#8fb9bf", accent: "#3FB7C9", accent2: "#2C97A8", accentInk: "#052a30", activeTabBg: "#2C97A8", activeTabInk: "#04252b", today: "#12303a", cell: "#16202B", cellNarrow: "#131d26", rowSep: "#243341", colHead: "#12202B", drop: "rgba(63,183,201,.16)", amber: "#F2B233", amberBg: "#2b2412", amberLine: "#8a6a1e", menuHover: "#1f2d3a" }
    // Light: the app's own colours (app/globals.css --pw-...), not a grey of
    // its own. Teal buttons carry navy text, as everywhere.
    : { page: "#F4F6F9", surface: "#ffffff", surfaceAlt: "#F7F9FB", line: "#E6EBF1", line2: "#EEF2F6", ink: "#0E141B", ink2: "#3A4654", muted: "#697785", header: "#2C3E50", headerText: "#ffffff", headerSub: "#aab8c6", accent: "#3FB7C9", accent2: "#2C97A8", accentInk: "#08313a", activeTabBg: "#2C97A8", activeTabInk: "#1A2530", today: "#E2F4F7", cell: "#ffffff", cellNarrow: "#F7F9FB", rowSep: "#E6EBF1", colHead: "#2C3E50", drop: "rgba(63,183,201,.12)", amber: "#F2B233", amberBg: "#FFF8EC", amberLine: "#E6A23C", menuHover: "#EAF6F7" };
}

export const STATUS_TEXT = { booked: "Booked", done: "Done", cancelled: "Cancelled" };

// Status as the app's tags (app/globals.css pw-tag): Booked grey, Done
// green, Cancelled red. The same in the key under the board. They follow
// dark mode by themselves.
const STATUS_TONE = { booked: "", done: " is-green", cancelled: " is-red" };
export function Pill({ k }) {
  return <span className={"pw-tag" + (STATUS_TONE[k] || "")}>{STATUS_TEXT[k] || k}</span>;
}

export const lbl = (P) => ({ fontFamily: COND, fontWeight: 600, fontSize: 12, letterSpacing: ".05em", textTransform: "uppercase", color: P.muted });

// One job, styled like a timesheet entry (app consistency, round 2): a white
// card with a teal bar down the left (red when it's Important), the person's
// colour as a small dot by the time, the site in a bigger heading, and the
// app's tags for its status, Important, Double-booked and "Day 2 of 3".
//
// state: "lifted" (held on iPad), "source" (being dragged: a faded outline is
// left behind), "ghost" (the copy that follows the pointer). clash: the person
// is double-booked that day. seg: { i, n } for one day of a multi-day job.
// stretch: pointer-down handler for the handle on the right edge that
// stretches the job across days (shown on the day the job ends).
export function JobCard({ j, cdef, P, dark, state = null, clash = false, seg = null, handlers = null, interactive = false, stretch = null }) {
  const c = cdef[j.c] || { color: P.muted };
  const cancelled = j.st === "cancelled";
  const imp = !!j.imp && !cancelled;
  const RED = dark ? "#e05563" : "#c0392b";
  const RED_BG = dark ? "#2a171a" : "#fdf0f0";
  const sub = [j.addr, j.cust].filter((x) => x && x !== "—").join(" · ") + (j.notes ? " — " + j.notes : "");
  const warn = clash && !cancelled;
  const border = imp ? RED : warn ? P.amberLine : P.line;
  const bg = imp ? RED_BG : warn ? P.amberBg : P.surface;
  const bar = imp ? RED : P.accent2;
  const ghost = state === "ghost";
  const source = state === "source";
  const liftedState = state === "lifted";
  return (
    <div
      {...(handlers || {})}
      tabIndex={interactive ? 0 : undefined}
      role={interactive ? "button" : undefined}
      aria-label={interactive ? `${j.site || "Job"}, ${j.t || "no time"}. Press Enter to edit, or the menu key for more.` : undefined}
      className={interactive ? "wp-card" : undefined}
      style={{
        cursor: interactive ? (ghost ? "grabbing" : "pointer") : "default",
        background: bg,
        // Longhands only: React warns when a shorthand and a side change together.
        borderStyle: source ? "dashed dashed dashed solid" : "solid",
        borderWidth: source ? "1.5px 1.5px 1.5px 4px" : "1px 1px 1px 4px",
        borderColor: [source ? P.accent2 : border, source ? P.accent2 : border, source ? P.accent2 : border, bar].join(" "),
        borderRadius: 10, padding: "9px 10px 10px 11px", marginBottom: ghost ? 0 : 8,
        opacity: source ? 0.35 : cancelled ? 0.6 : 1,
        transform: ghost ? "rotate(-2deg)" : liftedState ? "scale(1.04)" : "none",
        boxShadow: ghost ? "0 18px 34px -12px rgba(10,30,40,.5)" : liftedState ? "0 10px 24px -8px rgba(10,30,40,.4), 0 0 0 2px " + P.accent : dark ? "none" : "0 1px 2px rgba(16,28,40,.06)",
        transition: "transform .12s ease, box-shadow .12s ease",
        userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none",
        position: "relative",
        paddingRight: stretch ? 18 : 10,
      }}>
      {seg && seg.i > 1 && <span aria-hidden="true" title="Continues from the day before" style={{ position: "absolute", left: -2, top: "50%", transform: "translate(-50%,-50%)", width: 14, height: 14, borderRadius: 999, background: P.accent2, color: "#fff", font: "700 11px/13px " + FONTS, textAlign: "center", zIndex: 1 }}>{"‹"}</span>}
      {seg && seg.i < seg.n && <span aria-hidden="true" title="Continues the next day" style={{ position: "absolute", right: -8, top: "50%", transform: "translateY(-50%)", width: 14, height: 14, borderRadius: 999, background: P.accent2, color: "#fff", font: "700 11px/13px " + FONTS, textAlign: "center", zIndex: 1 }}>{"›"}</span>}
      {stretch && (
        <span className="wp-grip" data-html2canvas-ignore data-multi={seg && seg.n > 1 ? "" : undefined} title="Drag to stretch across days" aria-label="Stretch across days" onPointerDown={stretch}
          style={{ position: "absolute", top: 0, right: 0, bottom: 0, width: 12, borderRadius: "0 9px 9px 0", cursor: "ew-resize", touchAction: "none", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <span style={{ width: 4, height: 16, borderLeft: "1.5px solid currentColor", borderRight: "1.5px solid currentColor" }} />
        </span>
      )}
      {/* Wraps in a narrow column (the weekend): the tags drop below the time. */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "4px 6px" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, minWidth: 0 }}>
          <span aria-hidden="true" title={c.name || undefined} style={{ width: 9, height: 9, borderRadius: "50%", background: c.color, flex: "none", boxShadow: "0 0 0 1.5px " + (dark ? "rgba(255,255,255,.18)" : "rgba(14,20,27,.08)") }} />
          <span style={{ font: "700 13px/1.2 " + FONTS, color: imp ? RED : dark ? P.accent : "#22808F", fontVariantNumeric: "tabular-nums" }}>{j.t || "—"}</span>
        </span>
        <span style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap", justifyContent: "flex-end" }}>
          {warn && <span className="pw-tag is-amber" title="This person has another job at the same time that day">{"⚠ Double-booked"}</span>}
          {imp && <span className="pw-tag is-red">{"Important"}</span>}
          <Pill k={j.st} />
        </span>
      </div>
      <div style={{ fontFamily: SEMI, fontWeight: 600, fontSize: 15, letterSpacing: "-.005em", color: cancelled ? P.muted : (imp ? RED : P.ink), lineHeight: 1.25, marginTop: 5, textDecoration: cancelled ? "line-through" : "none", overflowWrap: "anywhere" }}>{j.site || "Untitled job"}</div>
      {(j.type || (seg && seg.n > 1)) && (
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginTop: 3 }}>
          {j.type && <span style={{ fontSize: 12, fontWeight: 500, color: P.muted }}>{j.type}</span>}
          {seg && seg.n > 1 && <span className="pw-tag">{"Day " + seg.i + " of " + seg.n}</span>}
        </div>
      )}
      {sub && <div style={{ fontSize: 12.5, color: P.ink2, marginTop: 4, lineHeight: 1.35, overflowWrap: "anywhere" }}>{sub}</div>}
    </div>
  );
}
