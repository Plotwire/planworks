"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { PAGE_W, PAGE_H, PAD_X, PAD_TOP, PAD_BOTTOM, INNER_W, ESTIMATE, paginate, pageUnits } from "@/lib/boqPages";

/* ============================================================================
 * BOQ DOCUMENT PAGES -- renders a document from lib/boqOutputs.js (materials
 * list or client quote) as A4 pages (.boq-page) for the PDF export to capture.
 * The Quote screen's preview (components/QuotePreview.jsx) shows these same
 * pages, scaled down, so what's on screen is what the PDF is made from.
 *
 * Page breaks use MEASURED heights: every block is first laid out once, hidden,
 * at the page's content width, so a long spec that wraps onto several lines
 * pushes rows onto the next page instead of running off the bottom.
 * ========================================================================= */

// Page size, margins and page breaks: lib/boqPages.js (pure, tested).
const TEAL = "#22808F";
// Company logo in the header: a fixed height, width to suit (wide logos capped).
const LOGO_H = 56, LOGO_MAX_W = 170;

const gbp = (n) => "£" + (Number(n) || 0).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const th = { textAlign: "left", padding: "6px", fontSize: 8, letterSpacing: "0.06em", textTransform: "uppercase", color: "#64748b", borderBottom: "1px solid #cbd5e1" };
const td = { padding: "5px 6px", fontSize: 10, color: "#334155", borderBottom: "1px solid #eef2f6", verticalAlign: "top", overflowWrap: "anywhere" };

function cellText(col, row) {
  const v = row[col.key];
  if (col.money) return v == null ? "" : gbp(v);
  if (col.key === "n") return v == null ? "" : v;
  return v === "" || v == null ? (col.key === "qty" && row.kind !== "sundries" ? "—" : "") : v;
}

function Preamble({ doc }) {
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 24, marginBottom: 26 }}>
        {/* Company: logo (only when there is one -- no empty box) beside the
            name and details. The logo box has a fixed height so the measured
            layout doesn't change when the image decodes. */}
        <div style={{ display: "flex", alignItems: "flex-start", gap: 14, minWidth: 0 }}>
          {doc.logo && (
            <img src={doc.logo} alt="" style={{ height: LOGO_H, width: "auto", maxWidth: LOGO_MAX_W, objectFit: "contain", objectPosition: "left top", flexShrink: 0, display: "block" }} />
          )}
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: "#0f172a", lineHeight: 1.2 }}>{doc.company || ""}</div>
            {(doc.companyLines || []).map((line, i) => (
              <div key={i} style={{ fontSize: 9.5, color: "#64748b", marginTop: i === 0 ? 4 : 1, whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{line}</div>
            ))}
          </div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: 9, letterSpacing: "0.22em", textTransform: "uppercase", color: TEAL, fontWeight: 700 }}>{doc.heading}</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: "#0f172a", marginTop: 2, lineHeight: 1.1 }}>{doc.title}</div>
          {doc.subtitle && <div style={{ fontSize: 10, color: "#64748b", marginTop: 2 }}>{doc.subtitle}</div>}
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", columnGap: 34, marginBottom: 20 }}>
        {doc.metaRows.map(([label, val]) => (
          <div key={label} style={{ display: "flex", borderBottom: "1px solid #eef2f6", padding: "6px 0" }}>
            <div style={{ width: 110, flexShrink: 0, fontSize: 8.5, letterSpacing: "0.05em", textTransform: "uppercase", color: "#94a3b8" }}>{label}</div>
            <div style={{ fontSize: 11, color: "#0f172a", fontWeight: 600, whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{val || "—"}</div>
          </div>
        ))}
      </div>
      {doc.notes && (
        <div style={{ border: "1px solid #e2e8f0", borderRadius: 8, padding: "12px 16px", marginBottom: 8, background: "#f8fafc" }}>
          <div style={{ fontSize: 8.5, textTransform: "uppercase", letterSpacing: "0.1em", color: TEAL, fontWeight: 700, marginBottom: 7 }}>{doc.notes.title}</div>
          {doc.notes.lines.map((n, i) => (
            <div key={i} style={{ fontSize: 10, color: "#475569", marginBottom: 4, display: "flex", gap: 6 }}><span style={{ color: "#94a3b8" }}>•</span><span>{n}</span></div>
          ))}
        </div>
      )}
    </div>
  );
}

// paddingTop (not marginTop) so the gap is part of the measured height.
function SectionHead({ sec, continued }) {
  return (
    <div style={{ paddingTop: 14, paddingBottom: 4 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: "#0f172a" }}>
          {sec.title}{continued ? <span style={{ fontSize: 10, fontWeight: 600, color: "#94a3b8" }}>  (cont.)</span> : null}
        </div>
        {sec.subtotal != null && <div style={{ fontSize: 13, fontWeight: 700, color: TEAL }}>{gbp(sec.subtotal)}</div>}
      </div>
      {!continued && sec.subtitle && <div style={{ fontSize: 9.5, color: "#94a3b8", marginTop: 4 }}>{sec.subtitle}</div>}
    </div>
  );
}

function ColGroup({ columns }) {
  return <colgroup>{columns.map(c => <col key={c.key} style={c.width ? { width: c.width } : undefined} />)}</colgroup>;
}

function HeadRow({ columns, m }) {
  return (
    <tr data-m={m}>
      {columns.map(c => <th key={c.key} style={{ ...th, textAlign: c.align || "left" }}>{c.label}</th>)}
    </tr>
  );
}

function BodyRow({ columns, row, m }) {
  const sundry = row.kind === "sundries";
  return (
    <tr data-m={m}>
      {columns.map(c => (
        <td key={c.key} style={{
          ...td, textAlign: c.align || "left",
          ...(c.key === "n" ? { color: "#94a3b8" } : {}),
          ...(c.key === "item" ? { fontWeight: 600, color: "#1e293b", fontStyle: sundry ? "italic" : "normal" } : {}),
          ...(c.key === "spec" ? { color: "#64748b" } : {}),
          ...(c.money && c.key === "total" ? { fontWeight: 600, color: "#0f172a" } : {}),
        }}>{cellText(c, row)}</td>
      ))}
    </tr>
  );
}

function SubtotalRow({ doc, sec, m }) {
  return (
    <tr data-m={m}>
      <td colSpan={doc.columns.length - 1} style={{ padding: "6px", fontSize: 9, textTransform: "uppercase", letterSpacing: "0.05em", textAlign: "right", color: "#475569", fontWeight: 700 }}>{sec.title} total</td>
      <td style={{ padding: "6px", fontSize: 11, textAlign: "right", fontWeight: 700, color: "#0f172a" }}>{gbp(sec.subtotal)}</td>
    </tr>
  );
}

function Totals({ t }) {
  return (
    <div style={{ paddingTop: 16 }}>
      <div style={{ border: "1px solid #e2e8f0", borderRadius: 8, padding: "16px 18px", background: "#f8fafc" }}>
        <div style={{ fontSize: 8.5, textTransform: "uppercase", letterSpacing: "0.1em", color: "#64748b", fontWeight: 700, marginBottom: 8 }}>{t.heading}</div>
        {t.lines.map(([label, v], i) => (
          <div key={i} style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #eef2f6", padding: "5px 0", fontSize: 11 }}>
            <span style={{ color: "#475569" }}>{label}</span><span style={{ fontWeight: 600 }}>{gbp(v)}</span>
          </div>
        ))}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginTop: 12, paddingTop: 8, borderTop: "2px solid #1e293b" }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#0f172a" }}>{t.grand.label}</div>
            {t.grand.note && <div style={{ fontSize: 8, textTransform: "uppercase", letterSpacing: "0.08em", color: "#94a3b8" }}>{t.grand.note}</div>}
          </div>
          <div style={{ fontSize: 24, fontWeight: 700, color: "#0f172a" }}>{gbp(t.grand.value)}</div>
        </div>
        {t.after.map(([label, v, strong], i) => (
          <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "3px 0", fontSize: 11, fontWeight: strong ? 700 : 400, marginTop: i === 0 ? 4 : 0 }}>
            <span style={{ color: strong ? "#0f172a" : "#475569" }}>{label}</span><span>{gbp(v)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// Notes for the client (client quote only): just above the totals. Gaps are
// padding, not margins, so every one is part of a measured height; the box's
// own height (heading, padding, border) is measured on its own, with no lines.
function ClientNotes({ title, lines, start = 0, continued = false, measure = false }) {
  return (
    <div style={{ paddingTop: 16 }}>
      <div style={{ border: "1px solid #e2e8f0", borderRadius: 8, padding: "12px 16px 8px", background: "#f8fafc" }}>
        <div style={{ fontSize: 8.5, textTransform: "uppercase", letterSpacing: "0.1em", color: TEAL, fontWeight: 700, paddingBottom: 7 }}>
          {title}{continued ? <span style={{ color: "#94a3b8" }}>  (cont.)</span> : null}
        </div>
        {lines.map((n, i) => (
          <div key={start + i} data-m={measure ? `note-${start + i}` : undefined}
            style={{ display: "flex", gap: 6, paddingBottom: 4, fontSize: 10.5, lineHeight: 1.45, color: "#334155" }}>
            <span style={{ color: "#94a3b8" }}>•</span>
            <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{n}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function BoqDocPages({ doc }) {
  const measureRef = useRef(null);
  const [h, setH] = useState(ESTIMATE);

  // Re-measure after every render; only store when something changed. In the
  // Quote screen's preview these pages are shown scaled down, and a scaled box
  // measures scaled: pageUnits puts every height back to full size, so the
  // preview breaks pages exactly where the PDF does (lib/boqPages.js).
  useLayoutEffect(() => {
    const el = measureRef.current;
    if (!el) return;
    const w = el.getBoundingClientRect().width;
    if (!w) return; // not laid out right now: keep the last measurement
    const ht = (sel) => { const n = el.querySelector(sel); return n ? pageUnits(n.getBoundingClientRect().height, w) : 0; };
    const next = {
      pre: ht('[data-m="pre"]'),
      thead: ht('[data-m="thead"]') || 26,
      tot: ht('[data-m="tot"]'),
      head: doc.sections.map((_, si) => ht(`[data-m="head-${si}"]`)),
      rows: doc.sections.map((sec, si) => sec.rows.map((_, ri) => ht(`[data-m="row-${si}-${ri}"]`))),
      sub: doc.sections.map((_, si) => ht(`[data-m="sub-${si}"]`)),
      notesHead: doc.clientNotes ? ht('[data-m="notes-head"]') : 0,
      noteLines: (doc.clientNotes?.lines || []).map((_, i) => ht(`[data-m="note-${i}"]`)),
    };
    setH(prev => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
  });

  const pages = paginate(doc, h);
  const table = (children) => (
    <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
      <ColGroup columns={doc.columns} />
      {children}
    </table>
  );

  return (
    <>
      {/* Hidden measuring layout: same widths and styles as a page. */}
      <div ref={measureRef} aria-hidden style={{ position: "absolute", top: 0, left: 0, width: INNER_W, visibility: "hidden", fontFamily: "var(--font-inter), system-ui, sans-serif" }}>
        <div data-m="pre"><Preamble doc={doc} /></div>
        {doc.sections.map((sec, si) => (
          <div key={si}>
            <div data-m={`head-${si}`}><SectionHead sec={sec} continued={false} /></div>
            {table(
              <tbody>
                <HeadRow columns={doc.columns} m={si === 0 ? "thead" : undefined} />
                {sec.rows.map((row, ri) => <BodyRow key={ri} columns={doc.columns} row={row} m={`row-${si}-${ri}`} />)}
                {sec.subtotal != null && <SubtotalRow doc={doc} sec={sec} m={`sub-${si}`} />}
              </tbody>
            )}
          </div>
        ))}
        {doc.clientNotes && (
          <>
            <div data-m="notes-head"><ClientNotes title={doc.clientNotes.title} lines={[]} /></div>
            <ClientNotes title={doc.clientNotes.title} lines={doc.clientNotes.lines} measure />
          </>
        )}
        {doc.totals && <div data-m="tot"><Totals t={doc.totals} /></div>}
      </div>

      {pages.map((pg, pi) => (
        <div key={pi} className="boq-page" style={{ width: PAGE_W, height: PAGE_H, background: "#fff", padding: `${PAD_TOP}px ${PAD_X}px ${PAD_BOTTOM}px`, boxSizing: "border-box", color: "#1e293b", fontFamily: "var(--font-inter), system-ui, sans-serif", position: "relative", overflow: "hidden" }}>
          {pg.preamble && <Preamble doc={doc} />}
          {pg.chunks.map((ch, ci) => {
            const sec = doc.sections[ch.si];
            return (
              <div key={ci}>
                <SectionHead sec={sec} continued={ch.continued} />
                {table(
                  <>
                    <thead><HeadRow columns={doc.columns} /></thead>
                    <tbody>
                      {sec.rows.slice(ch.start, ch.end).map((row, ri) => <BodyRow key={ri} columns={doc.columns} row={row} />)}
                      {ch.subtotal && <SubtotalRow doc={doc} sec={sec} />}
                    </tbody>
                  </>
                )}
              </div>
            );
          })}
          {pg.notes && (
            <ClientNotes title={doc.clientNotes.title} lines={doc.clientNotes.lines.slice(pg.notes.start, pg.notes.end)}
              start={pg.notes.start} continued={pg.notes.continued} />
          )}
          {pg.totals && <Totals t={doc.totals} />}

          {/* Footer on every page, inside the bottom padding. */}
          <div style={{ position: "absolute", bottom: 16, left: PAD_X, right: PAD_X, fontSize: 8.5, borderTop: "1px solid #eef2f6", paddingTop: 7 }}>
            {doc.footer.notice && <div style={{ color: "#1A2530", marginBottom: 3 }}>{doc.footer.notice}</div>}
            <div style={{ color: "#94a3b8", display: "flex", justifyContent: "space-between" }}>
              <span>{doc.footer.left || ""}</span>
              <span>Page {pi + 1} of {pages.length}</span>
            </div>
          </div>
        </div>
      ))}
    </>
  );
}
