"use client";

import React from "react";
import Link from "next/link";
import { HelpMenu } from "./HelpMenu";

// THE left rail, the same in every section (app consistency, batch 2): the
// Plotwire mark, the sections in Joe's order, then Help, Business information
// and your initials. Teal icons; with a mouse, hovering slides out a teal pill
// with the name; on touch, the short name sits under the icon. The section
// you're in is highlighted. Styles: app/globals.css (pw-rail).
//
// Links only. Timesheets shows this rail, and its own code must never load
// another section's (tests/timesheets-separation.test.mjs): this file and
// HelpMenu import nothing but React and next/link, read no data, and prefetch
// is off, so showing the rail loads none of the sections until one is clicked.
//
//   current     the section you're in ("dashboard", "drawings", "symbols",
//               "planner", "timesheets", "presets", "business")
//   timesheets  show the Timesheets item (only for accounts with the add-on)
//   initials    two letters for the round badge at the bottom
//   actions     { key: fn } -- run fn instead of following the link, e.g. the
//               dashboard scrolls to its own list for "All drawings"
//   slim        the narrow rail (the drawing editor and Sketch: icons only,
//               names on hover), so the canvas keeps its room
//   onLeave     (href) -- every link goes through this instead, e.g. the
//               drawing editor saves the drawing (or asks) before leaving
const ITEMS = [
  {
    key: "dashboard", href: "/", name: "Dashboard", short: "Dashboard",
    icon: <><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></>,
  },
  {
    // The dashboard scrolls down to its list of drawings when it opens with #drawings.
    key: "drawings", href: "/#drawings", name: "All drawings", short: "Drawings",
    icon: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>,
  },
  {
    key: "symbols", href: "/symbols", name: "Symbol library", short: "Symbols",
    icon: <><circle cx="7" cy="7" r="3.2"/><rect x="14" y="4" width="6" height="6" rx="1.4"/><path d="M4 15h6v6H4zM14 18h6"/><circle cx="17" cy="18" r="3.2"/></>,
  },
  {
    key: "planner", href: "/planner", name: "Work planner", short: "Planner",
    icon: <><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4M7 13h3M7 17h3M14 13h3"/></>,
  },
  {
    key: "timesheets", href: "/timesheets", name: "Timesheets", short: "Timesheets",
    icon: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  },
  {
    key: "presets", href: "/presets", name: "Presets", short: "Presets", round: true,
    icon: <><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/></>,
  },
];
const BUSINESS = {
  key: "business", href: "/business", name: "Business information", short: "Business",
  icon: <><circle cx="12" cy="12" r="3"/><path d="M19.4 13a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2 2 2 0 0 1-4 0 1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9 2 2 0 0 1 0-4 1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 2.9-1.2 2 2 0 0 1 4 0 1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9 2 2 0 0 1 0 4 1.7 1.7 0 0 0-1.5 1z"/></>,
};

// One rail button: a link, or (with an action) a button that runs it. No
// browser tooltip (no title), so there's only the one behaviour.
function RailItem({ item, current, action, onLeave }) {
  const { key, href, name, short, icon, round } = item;
  const active = key === current;
  const inner = (
    <>
      <span className="navpill">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin={round ? "round" : undefined}>{icon}</svg>
        <span className="navname">{name}</span>
      </span>
      <span className="navshort" aria-hidden="true">{short}</span>
    </>
  );
  if (action) {
    const press = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); action(); } };
    return (
      <div className={`navitem${active ? " active" : ""}`} role="button" tabIndex={0} aria-label={name}
           aria-current={active ? "page" : undefined} onClick={action} onKeyDown={press}>{inner}</div>
    );
  }
  return (
    <Link href={href} prefetch={false} className={`navitem${active ? " active" : ""}`}
          aria-label={name} aria-current={active ? "page" : undefined} onClick={leaving(onLeave, href)}>{inner}</Link>
  );
}

// A plain click on a link goes through onLeave (when there is one); a click
// meant for a new tab or window is left alone.
function leaving(onLeave, href) {
  if (!onLeave) return undefined;
  return (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onLeave(href);
  };
}

export default function AppRail({ current, timesheets = false, initials = "", actions = {}, slim = false, onLeave = null }) {
  const items = ITEMS.filter((it) => it.key !== "timesheets" || timesheets || current === "timesheets");
  return (
    <aside className={"pw-rail" + (slim ? " is-slim" : "")}>
      <Link href="/" prefetch={false} className="pw-rail-brand" aria-label="Plotwire dashboard" onClick={leaving(onLeave, "/")}>
        <svg viewBox="0 0 24 24" fill="none"><path d="M13 2 4 13h6l-1 9 9-11h-6l1-9z" fill="#08313a"/></svg>
      </Link>
      {items.map((it) => <RailItem key={it.key} item={it} current={current} action={actions[it.key]} onLeave={onLeave} />)}
      <div className="pw-rail-spacer" />
      <HelpMenu />
      <RailItem item={BUSINESS} current={current} action={actions.business} onLeave={onLeave} />
      <div className="pw-rail-avatar" aria-hidden="true">{String(initials || "?").slice(0, 2).toUpperCase()}</div>
    </aside>
  );
}
