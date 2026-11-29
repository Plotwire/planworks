"use client";

import React from "react";
import AppRail from "./AppRail";
import { useApp } from "@/components/AppShell";
import { useTimesheetsAddon } from "@/lib/timesheets/useTimesheetsAddon";

// The frame a signed-in section sits in (app consistency, batch 3): the left
// rail (components/shell/AppRail.jsx), then the top bar -- Plotwire, the
// section's name, light/dark, your account and sign out, as on the dashboard
// and Timesheets -- and the page below it, which scrolls. Styles:
// app/globals.css (pw-frame, pw-topbar, pw-page).
//
// The page itself starts with the standard header (pw-hero) and fills the
// width; forms sit in a narrower column (pw-page-narrow).
//
//   current  the section, for the rail ("symbols", "presets", "business", ...)
//   crumb    its name in the top bar

// First name, from the account (as the dashboard shows it).
export function accountName(user) {
  const meta = user?.user_metadata || {};
  const fromMeta = meta.full_name || meta.name;
  if (fromMeta) return String(fromMeta).trim().split(/\s+/)[0];
  const local = (user?.email || "").split("@")[0].replace(/[._-]+/g, " ").trim();
  return local ? local.charAt(0).toUpperCase() + local.slice(1) : "";
}

// What the rail shows for this account: the Timesheets item (with the
// add-on) and the initials. Also used by the drawing editor and Sketch, whose
// slim rail sits beside their own top bar.
export function useRailAccount() {
  const { user } = useApp();
  const timesheets = useTimesheetsAddon(user?.id);
  const name = accountName(user);
  return { timesheets: timesheets.status === "on", initials: (name || user?.email || "?").slice(0, 2) };
}

export default function AppFrame({ current, crumb, children }) {
  const { user, theme, toggleTheme, signOut } = useApp();
  const rail = useRailAccount();
  const name = accountName(user);
  return (
    <div className="pw-frame" data-section={current}>
      <AppRail current={current} timesheets={rail.timesheets} initials={rail.initials} />
      <div className="pw-frame-main">
        <header className="pw-topbar">
          <span className="pw-wordmark">Plot<b>wire</b></span>
          {crumb && <span className="pw-crumb">{crumb}</span>}
          <div className="pw-topbar-right">
            <button type="button" className="pw-icon-btn" onClick={toggleTheme} title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"} aria-label="Toggle theme">
              {theme === "dark" ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><circle cx="12" cy="12" r="4.2"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6 19 19M19 5l-1.4 1.4M6.4 17.6 5 19"/></svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>
              )}
            </button>
            <div className="pw-account" title={user?.email || ""}>
              <div className="pw-account-text">
                <div className="nm">{name || "Account"}</div>
                <div className="sub">{user?.email || ""}</div>
              </div>
              <div className="pic">{(user?.email || "?").slice(0, 2).toUpperCase()}</div>
            </div>
            <button type="button" className="pw-icon-btn" onClick={signOut} title="Sign out" aria-label="Sign out">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/></svg>
            </button>
          </div>
        </header>
        <div className="pw-page">{children}</div>
      </div>
    </div>
  );
}

// The standard page header: small teal label, title, a line of text, and
// anything on the right (a save status, buttons).
export function PageHero({ eyebrow, title, text, children }) {
  return (
    <section className="pw-hero">
      <div className="pw-hero-glow" />
      <div className="pw-hero-inner">
        <div>
          {eyebrow && <div className="pw-eyebrow">{eyebrow}</div>}
          <h1>{title}</h1>
          {text && <p>{text}</p>}
        </div>
        {children && <div className="pw-hero-actions">{children}</div>}
      </div>
    </section>
  );
}
