// ============================================================================
// BOQ PAGES -- how a document from lib/boqOutputs.js (materials list or client
// quote) is flowed onto A4 pages. components/BoqDocPages.jsx measures every
// block and draws the pages; this file only decides what goes on which page.
// Pure (no React), so tests can run it in Node.
//
// The same pages are photographed for Download PDF and shown, scaled down, in
// the Quote screen's preview (components/QuotePreview.jsx), so the two always
// break in the same places.
// ============================================================================

export const PAGE_W = 794, PAGE_H = 1123, PAD_X = 46, PAD_TOP = 40, PAD_BOTTOM = 54;
export const INNER_W = PAGE_W - PAD_X * 2;
// Usable height above the footer, with a little slack for rounding.
export const CONTENT_H = PAGE_H - PAD_TOP - PAD_BOTTOM - 12;

// Before the first measurement: rough heights, replaced straight away.
export const ESTIMATE = { pre: 330, head: [], thead: 26, rows: [], sub: [], tot: 240, notesHead: 40, noteLines: [] };

// A height measured on screen, in page pixels. Shown at full size (the PDF's
// copy) it's used exactly as measured. Shown scaled (the preview), a box
// measures scaled too, so it's put back to full size -- to the 1/64 px the
// browser lays out in -- so the preview breaks pages exactly as the PDF does.
//   measuredWidth: the measured width of a box that is INNER_W wide at full size.
export function pageUnits(height, measuredWidth) {
  const k = measuredWidth / INNER_W;
  if (!Number.isFinite(k) || k <= 0 || Math.abs(k - 1) < 0.001) return height;
  return Math.round((height / k) * 64) / 64;
}

// Flow the document into pages using measured heights (h). A section that
// spills onto the next page repeats its title (marked "cont.") and column
// header. The client's notes come after the sections and just before the
// totals; a long set carries on over the page, line by line.
// Each page: { preamble, chunks: [{ si, continued, start, end, subtotal }],
//              notes: { start, end, continued } | null, totals }.
export function paginate(doc, h) {
  const pages = [];
  let page = { preamble: true, chunks: [], notes: null, totals: false };
  let used = h.pre;
  const flush = () => { pages.push(page); page = { preamble: false, chunks: [], notes: null, totals: false }; used = 0; };

  doc.sections.forEach((sec, si) => {
    const head = h.head[si] ?? 50;
    const rows = sec.rows.map((_, ri) => h.rows[si]?.[ri] ?? 28);
    const sub = sec.subtotal != null ? (h.sub[si] ?? 30) : 0;
    if (used + head + h.thead + (rows[0] ?? sub) > CONTENT_H && used > 0) flush();
    let chunk = { si, continued: false, start: 0, end: 0, subtotal: false };
    used += head + h.thead;
    for (let ri = 0; ri < rows.length; ri++) {
      if (used + rows[ri] > CONTENT_H && ri > chunk.start) {
        chunk.end = ri; page.chunks.push(chunk); flush();
        chunk = { si, continued: true, start: ri, end: ri, subtotal: false };
        used = head + h.thead;
      }
      used += rows[ri];
    }
    chunk.end = rows.length;
    if (sub) {
      if (used + sub > CONTENT_H) {
        page.chunks.push(chunk); flush();
        chunk = { si, continued: true, start: rows.length, end: rows.length, subtotal: false };
        used = head + h.thead;
      }
      chunk.subtotal = true;
      used += sub;
    }
    page.chunks.push(chunk);
  });

  const noteLines = doc.clientNotes?.lines || [];
  if (noteLines.length) {
    const head = h.notesHead ?? ESTIMATE.notesHead;
    const lines = noteLines.map((_, i) => h.noteLines?.[i] ?? 18);
    if (used + head + lines[0] > CONTENT_H && used > 0) flush();
    let chunk = { start: 0, end: 0, continued: false };
    used += head;
    for (let i = 0; i < lines.length; i++) {
      if (used + lines[i] > CONTENT_H && i > chunk.start) {
        chunk.end = i; page.notes = chunk; flush();
        chunk = { start: i, end: i, continued: true };
        used = head;
      }
      used += lines[i];
    }
    chunk.end = lines.length;
    page.notes = chunk;
  }

  if (doc.totals) {
    if (used + h.tot > CONTENT_H) flush();
    page.totals = true;
  }
  pages.push(page);
  return pages;
}
