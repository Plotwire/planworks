"use client";

import React, { useEffect, useRef, useState } from "react";

// Help, at the foot of the left rail (components/shell/AppRail.jsx): a rail
// button like the others (slide-out name with a mouse, short name on touch)
// that opens a small menu, and the note it opens. Moved here from the
// dashboard (components/OfflinePanel.jsx) so every section's rail has it.
// React only: Timesheets shows this rail and must load no other section's
// code (tests/timesheets-separation.test.mjs). Styles: app/globals.css
// (pw-rail, pw-help-*).
export function HelpMenu() {
  const [open, setOpen] = useState(false);
  const [topic, setTopic] = useState(null); // "ipad" while its note shows
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("pointerdown", away, true); window.removeEventListener("keydown", key); };
  }, [open]);
  useEffect(() => {
    if (!topic) return;
    const key = (e) => { if (e.key === "Escape") setTopic(null); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [topic]);
  const toggle = () => setOpen((o) => !o);
  return (
    <div className="pw-help-wrap" ref={ref}>
      <div className={`navitem${open ? " is-open" : ""}`} aria-label="Help" role="button" tabIndex={0} aria-haspopup="menu" aria-expanded={open}
        onClick={toggle} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } }}>
        <span className="navpill">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.9.7c0 1.7-2.5 2.2-2.5 3.7"/><path d="M12 17.2h.01"/></svg>
          <span className="navname">Help</span>
        </span>
        <span className="navshort" aria-hidden="true">Help</span>
      </div>
      {open && (
        <div className="pw-help-menu" role="menu" aria-label="Help">
          <div className="pw-help-head">Help</div>
          <button type="button" role="menuitem" className="pw-help-item" autoFocus onClick={() => { setOpen(false); setTopic("ipad"); }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><rect x="4.5" y="2.5" width="15" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg>
            Using Plotwire offline on iPad
          </button>
        </div>
      )}
      {topic === "ipad" && (
        <div className="pw-help-back" onClick={() => setTopic(null)}>
          <div className="pw-help-note" role="dialog" aria-modal="true" aria-labelledby="help-ipad-title" onClick={(e) => e.stopPropagation()}>
            <h3 id="help-ipad-title" className="pw-help-title">Using Plotwire offline on iPad</h3>
            <ol>
              <li>In Safari, tap <b>Share</b>, then <b>Add to Home Screen</b>.</li>
              <li>Open Plotwire from the Home Screen icon and sign in there once. It keeps its own copy of your drawings, separate from Safari.</li>
              <li>With signal, stay on the dashboard until it says all your drawings are on this device.</li>
            </ol>
            <p>With no signal you can then open and change any drawing, start new ones, sketch, quote and make PDFs. Saves upload by themselves when there&rsquo;s signal. The work planner shows as last saved, to look at only.</p>
            <p className="pw-help-why">Why the Home Screen? Safari can clear a website&rsquo;s stored data after about a week without use. A Home Screen app keeps it.</p>
            <div className="pw-help-actions">
              <button type="button" className="pw-btn is-primary" autoFocus onClick={() => setTopic(null)}>Got it</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
