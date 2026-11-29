"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import BoqDocPages from "@/components/BoqDocPages";
import { PAGE_W } from "@/lib/boqPages";

/* ============================================================================
 * QUOTE PREVIEW -- the Quote screen's on-screen preview (components/SheetParts
 * BillOfQuantities, the Preview button). It draws the very pages Download PDF
 * photographs (components/BoqDocPages.jsx), from the same document, only
 * scaled down to fit: what's on screen is what gets sent. Anything changed on
 * the Quote screen (prices, VAT, what the client sees, notes) shows here
 * straight away.
 *
 * The switch picks the same output as the Download switch, so the preview is
 * always of the document Download PDF will make. Try mode: the preview works;
 * the downloads stay locked (unchanged).
 * ========================================================================= */

const GAP = 16; // screen pixels around the pages

const OUTPUTS = [["materials", "Materials list"], ["quote", "Client quote"]];

export default function QuotePreview({ doc, output, onOutput, onClose, className = "" }) {
  const boxRef = useRef(null);
  const pagesRef = useRef(null);
  const [boxW, setBoxW] = useState(0);
  const [pagesH, setPagesH] = useState(0);
  const [count, setCount] = useState(0);

  // The panel's width sets the scale; the pages' full-size height (a transform
  // doesn't change it) sets how tall the scaled stack is. Both are watched, so
  // a resized window or a page added by an edit is picked up.
  useLayoutEffect(() => {
    const box = boxRef.current, pages = pagesRef.current;
    if (!box || !pages) return undefined;
    const update = () => {
      setBoxW(box.clientWidth);
      setPagesH(pages.offsetHeight);
      setCount(pages.querySelectorAll(".boq-page").length);
    };
    update();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(update);
    ro.observe(box);
    ro.observe(pages);
    return () => ro.disconnect();
  }, []);

  // Fit the page width to the panel, never bigger than full size.
  const scale = boxW > GAP * 2 ? Math.min(1, (boxW - GAP * 2) / PAGE_W) : 0.5;

  return (
    <section aria-label="Preview" className={`qp flex flex-col min-h-0 bg-pw-paper ${className}`}>
      <style>{`
        .qp-pages .boq-page { box-shadow: 0 1px 3px rgba(15,23,42,.14), 0 10px 28px rgba(15,23,42,.10); }
        .qp-pages .boq-page + .boq-page { margin-top: 22px; }
      `}</style>
      <div className="flex items-center gap-2.5 px-4 h-12 bg-pw-surface border-b border-pw-line shrink-0">
        <span className="text-[9px] uppercase tracking-wider text-[#22808F] font-semibold">Preview</span>
        <div className="flex rounded-md ring-1 ring-pw-line overflow-hidden" role="radiogroup" aria-label="Document to preview">
          {OUTPUTS.map(([k, label]) => (
            <button key={k} type="button" role="radio" aria-checked={output === k} onClick={() => onOutput(k)}
              className={`px-2.5 py-1.5 text-[11px] font-semibold ${output === k ? "bg-[var(--action)] text-[color:var(--action-ink)]" : "bg-pw-surface text-pw-ink-2 hover:bg-pw-paper"}`}>
              {label}
            </button>
          ))}
        </div>
        <span className="ml-auto text-[11px] text-pw-muted tabular-nums whitespace-nowrap" data-qp-pages={count}>
          {count} {count === 1 ? "page" : "pages"}
        </span>
        <button type="button" onClick={onClose} aria-label="Close preview" title="Close preview"
          className="w-8 h-8 shrink-0 rounded-md grid place-items-center bg-[var(--action)] text-[color:var(--action-ink)] hover:bg-[var(--action-hover)]">
          <X size={15} />
        </button>
      </div>

      <div ref={boxRef} className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden" style={{ scrollbarGutter: "stable" }}>
        <div style={{ position: "relative", width: PAGE_W * scale, height: pagesH * scale, margin: `${GAP}px auto` }}>
          <div ref={pagesRef} className="qp-pages"
            style={{ position: "absolute", top: 0, left: 0, width: PAGE_W, transform: `scale(${scale})`, transformOrigin: "top left" }}>
            <BoqDocPages doc={doc} />
          </div>
        </div>
      </div>

      <p className="px-4 py-2 text-[11px] leading-snug text-pw-ink-2 bg-pw-surface border-t border-pw-line shrink-0">
        Exactly what Download PDF makes. Changes on the quote show here straight away.
      </p>
    </section>
  );
}
