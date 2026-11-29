// Quote preview + notes for the client (branch quote-preview). Run: npm test
//   - The Quote screen's Preview shows the very pages Download PDF photographs
//     (components/BoqDocPages.jsx), scaled to fit, with the page breaks worked
//     out at full size (lib/boqPages.js), so the preview and the PDF match.
//   - "Notes for the client": saved with the quote (boq.clientNotes), printed
//     on the client quote under "Notes", just above the totals.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { paginate, pageUnits, INNER_W, CONTENT_H, ESTIMATE } from "../lib/boqPages.js";
import {
  quoteDoc, materialsDoc, docToCsv, clientNoteLines, addNoteLine, CLIENT_NOTE_CHIPS, CLIENT_NOTES_TITLE,
} from "../lib/boqOutputs.js";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

// ---- page breaks ------------------------------------------------------------

// The page breaks as they were before this branch (components/BoqDocPages.jsx
// at master 454b02f), copied word for word: a quote with no notes must break
// exactly as it always did.
function paginateBefore(doc, h) {
  const pages = [];
  let page = { preamble: true, chunks: [], totals: false };
  let used = h.pre;
  const flush = () => { pages.push(page); page = { preamble: false, chunks: [], totals: false }; used = 0; };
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
  if (doc.totals) {
    if (used + h.tot > CONTENT_H) flush();
    page.totals = true;
  }
  pages.push(page);
  return pages;
}

// A made-up document and measured heights, from a seed.
function randomCase(seed) {
  let x = seed;
  const rnd = () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
  const sections = Array.from({ length: 1 + Math.floor(rnd() * 5) }, () => ({
    rows: Array.from({ length: Math.floor(rnd() * 40) }, () => ({})),
    subtotal: rnd() < 0.7 ? 100 : null,
  }));
  const h = {
    pre: 200 + rnd() * 250, thead: 26, tot: rnd() < 0.5 ? 180 + rnd() * 120 : 0,
    head: sections.map(() => 30 + rnd() * 30),
    rows: sections.map((s) => s.rows.map(() => 18 + rnd() * 60)),
    sub: sections.map(() => 26 + rnd() * 8),
    notesHead: 0, noteLines: [],
  };
  return { doc: { sections, totals: rnd() < 0.85 ? {} : null, clientNotes: null }, h };
}

test("a quote with no notes breaks pages exactly as before", () => {
  for (let seed = 1; seed <= 400; seed++) {
    const { doc, h } = randomCase(seed);
    const now = paginate(doc, h).map(({ notes, ...rest }) => {
      assert.equal(notes, null);
      return rest;
    });
    assert.deepEqual(now, paginateBefore(doc, h), `case ${seed}`);
  }
});

test("the notes go after the line tables and before the totals", () => {
  const doc = { sections: [{ rows: [{}, {}], subtotal: 10 }], clientNotes: { lines: ["a", "b"] }, totals: {} };
  const h = { ...ESTIMATE, pre: 300, head: [40], rows: [[20, 20]], sub: [30], notesHead: 40, noteLines: [18, 18], tot: 200 };
  const pages = paginate(doc, h);
  assert.equal(pages.length, 1);
  assert.deepEqual(pages[0].notes, { start: 0, end: 2, continued: false });
  assert.equal(pages[0].totals, true);
});

test("notes that don't fit carry on over the page, then the totals", () => {
  const lines = Array.from({ length: 60 }, (_, i) => `note ${i}`);
  const doc = { sections: [], clientNotes: { lines }, totals: {} };
  const h = { ...ESTIMATE, pre: 300, notesHead: 40, noteLines: lines.map(() => 20), tot: 240 };
  const pages = paginate(doc, h);
  const parts = pages.filter((p) => p.notes).map((p) => p.notes);
  assert.ok(parts.length >= 2, "split over two pages or more");
  assert.equal(parts[0].start, 0);
  assert.equal(parts[0].continued, false);
  assert.ok(parts.slice(1).every((n) => n.continued));
  for (let i = 1; i < parts.length; i++) assert.equal(parts[i].start, parts[i - 1].end, "no line lost or doubled");
  assert.equal(parts.at(-1).end, lines.length);
  // Nothing runs off a page.
  for (const p of pages) {
    const used = (p.preamble ? h.pre : 0)
      + (p.notes ? h.notesHead + (p.notes.end - p.notes.start) * 20 : 0)
      + (p.totals ? h.tot : 0);
    assert.ok(used <= CONTENT_H, `page fits (${used})`);
  }
  assert.equal(pages.at(-1).totals, true);
});

test("heights measured in the scaled-down preview count as full size", () => {
  // Full size (the PDF's copy): exactly as measured.
  assert.equal(pageUnits(123.456, INNER_W), 123.456);
  // Shown at 60%: back to full size, to the 1/64 px the browser lays out in.
  for (const full of [27, 28.5, 113.796875, 330.015625]) {
    for (const k of [0.6, 0.53125, 0.75]) {
      assert.equal(pageUnits(full * k, INNER_W * k), full);
    }
  }
  // Not laid out: left alone.
  assert.equal(pageUnits(10, 0), 10);
});

// ---- notes for the client ----------------------------------------------------

const BOQ = {
  meta: { development: "Rowan Way", clientName: "A Client", dateIssued: "2026-11-29" },
  notes: ["Supplier note"],
  vatRate: 20, vatOn: true,
  sections: [{ key: "firstfix", title: "First fix", items: [{ id: "a", item: "Cable", spec: "", qty: 2, rate: 10 }] }],
};

test("an existing quote (no notes) is unchanged: nothing printed, nothing in the CSV", () => {
  const doc = quoteDoc(BOQ, { company: "Co" });
  assert.equal(doc.clientNotes, null);
  assert.equal(quoteDoc({ ...BOQ, clientNotes: " \n \n" }).clientNotes, null, "blank lines only");
  assert.doesNotMatch(docToCsv(doc), /"Notes"/);
});

test("notes print one per line under Notes on the client quote, and in its CSV", () => {
  const doc = quoteDoc({ ...BOQ, clientNotes: "  Wiring only \n\nPrice excludes making good\r\n" }, { company: "Co" });
  assert.deepEqual(doc.clientNotes, { title: "Notes", lines: ["Wiring only", "Price excludes making good"] });
  assert.equal(CLIENT_NOTES_TITLE, "Notes");
  const csv = docToCsv(doc).split("\r\n");
  const at = csv.indexOf('"Notes"');
  assert.ok(at > 0);
  assert.deepEqual(csv.slice(at + 1, at + 3), ['"Wiring only"', '"Price excludes making good"']);
  assert.ok(at < csv.findIndex((l) => l.startsWith('"Total (ex VAT)"')), "before the totals");
  // Never on the materials list (that's for the supplier).
  assert.equal(materialsDoc({ ...BOQ, clientNotes: "Wiring only" }).clientNotes, null);
});

test("a chip adds its line once, on a line of its own", () => {
  assert.equal(addNoteLine("", "Wiring only"), "Wiring only");
  assert.equal(addNoteLine(undefined, "Wiring only"), "Wiring only");
  assert.equal(addNoteLine("First line", "Wiring only"), "First line\nWiring only");
  assert.equal(addNoteLine("First line\n\n", "Wiring only"), "First line\nWiring only");
  assert.equal(addNoteLine("Wiring only\nOther", "Wiring only"), "Wiring only\nOther", "already there");
  assert.deepEqual(clientNoteLines("a\n b \n\nc"), ["a", "b", "c"]);
  assert.deepEqual(CLIENT_NOTE_CHIPS, [
    "Client to supply light fittings", "Wiring only", "Accessories supplied by others",
    "Price excludes making good", "Price valid for 30 days",
  ]);
  for (const c of CLIENT_NOTE_CHIPS) assert.doesNotMatch(c, /design|sizing|compl|certif|watts/i);
});

// ---- the screens, checked in their source (they need a browser) -------------

test("the preview draws the same pages, from the same document, as the PDF", () => {
  const preview = read("components/QuotePreview.jsx");
  assert.match(preview, /<BoqDocPages doc=\{doc\} \/>/);
  const quote = read("components/SheetParts.jsx");
  const start = quote.indexOf("export function BillOfQuantities(");
  const bq = quote.slice(start, quote.indexOf("\nexport function", start + 10));
  // One document for both: the PDF's hidden copy and the preview.
  assert.match(bq, /<BoqDocPages doc=\{doc\} \/>/);
  assert.match(bq, /<QuotePreview doc=\{doc\} output=\{outSet\.output\} onOutput=\{setOutput\}/);
  // The PDF is still photographed from its own full-size copy.
  assert.match(bq, /printRef\.current\.querySelectorAll\("\.boq-page"\)/);
  // Try mode: the preview isn't locked; both downloads still are.
  assert.match(bq, /const downloadPDF = async \(\) => \{\n\s*if \(!downloadsAllowed\(\)\) return;/);
  assert.match(bq, /const downloadCSV = \(\) => \{\n\s*if \(!downloadsAllowed\(\)\) return;/);
  assert.match(bq, /onClick=\{\(\) => setPreviewOpen\(o => !o\)\}/);
  // The notes box is saved with the quote, and its chips are the shared list.
  assert.match(bq, /clientNotes: v/);
  assert.match(bq, /CLIENT_NOTE_CHIPS\.map/);
});

test("the pages measure at full size, and print the notes just above the totals", () => {
  const pages = read("components/BoqDocPages.jsx");
  assert.match(pages, /pageUnits\(n\.getBoundingClientRect\(\)\.height, w\)/);
  assert.match(pages, /from "@\/lib\/boqPages"/);
  const page = pages.slice(pages.indexOf('className="boq-page"'));
  assert.ok(page.indexOf("{pg.notes && (") < page.indexOf("{pg.totals && <Totals"), "notes before the totals");
});
