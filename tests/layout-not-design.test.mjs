// "Layout, not design": no wording in the app that gives the impression
// Plotwire designs, sizes, certifies or checks compliance, especially around
// fire alarm work and zone charts; the Terms say so for fire alarm work, and
// everyone accepts the new version once. Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as NOW from "../lib/boqTemplate.js";
import * as LEGAL from "../lib/legal.js";

const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
// The strings in a file, without its comments.
const strings = (f) => src(f).replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

test("the smoke detector's legend wording states no grade or category, and no fire device cites a standard", () => {
  const sym = src("lib/symbols.jsx");
  assert.match(sym, /det_smoke: {7}\{ description: "Smoke Detector", {25}height: "Ceiling" \},/);
  const drafts = ["controls", "lighting", "power", "systems"].map((f) => strings(`lib/symbolDrafts/${f}.jsx`)).join("\n");
  for (const text of [strings("lib/symbols.jsx"), drafts]) {
    assert.doesNotMatch(text, /Grade D\d|Cat(egory)? ?LD\d|\bLD\d\b/);
    assert.doesNotMatch(text, /description: "[^"]*EN 54/);
  }
});

test("older drawings' fallback notes are layout-only: no fire alarm system, no standards, no installation rules", () => {
  const ed = src("components/ElectricalPlanTool.jsx");
  const notes = ed.slice(ed.indexOf("const DEFAULT_NOTES_TEXT ="), ed.indexOf("function notesToText"));
  assert.match(notes, /Layout drawing only, showing the positions of client-required items\. Positions, products and design to be confirmed by the installing contractor\./);
  assert.doesNotMatch(notes, /BS ?\d|Approved Document|Grade|Category|certified|in accordance|minimum 300mm/i);
  // New drawings: an electrical layout, not an "MEP plan".
  assert.match(ed, /sheetName: "Ground Floor Electrical Layout",/);
});

test("no MEP or fire alarm design wording on screen; the Zone tool says zones are drawing marks only", () => {
  const sp = strings("components/SheetParts.jsx");
  const ed = strings("components/ElectricalPlanTool.jsx");
  assert.doesNotMatch(sp + ed, /\bMEP\b/);
  assert.match(sp, /eyebrow=\{floor \? "LAYOUT" : "ELECTRICAL LEGEND"\}/);
  assert.match(sp, /tip: "Zone: shade and label an area of the plan \(click round its corners, double-click to close it\)\. Zones are drawing marks only; how the zones are laid out is yours to decide\." \}/);
  assert.doesNotMatch(sp + ed, /fire alarm zone chart/i);
  for (const text of [sp, ed, strings("lib/boqTemplate.js"), strings("lib/boqOutputs.js")]) {
    assert.doesNotMatch(text, /\bcomplian(t|ce)\b|\bcomply\b|\bcomplies\b|in accordance with BS|\bcertified\b/i);
  }
});

test("every drawing's legend ends with the layout-only line, on screen, in print and in the PDF; heights read as typical", () => {
  const sp = src("components/SheetParts.jsx");
  assert.match(sp, /export const LAYOUT_NOTE = "Layout drawing: indicative positions only, not a design\.";/);
  const editor = sp.slice(sp.indexOf("function LegendColumn("), sp.indexOf("/* ----------------------------------------------------------------------------\n * NOTES COLUMN"));
  const print = sp.slice(sp.indexOf("function LegendColumnStatic("), sp.indexOf("function NotesColumnStatic"));
  for (const col of [editor, print]) {
    assert.match(col, /<LayoutNote \/>\n {4}<\/div>\n {2}\);\n\}/, "the last thing in the column");
    assert.match(col, /\{legendHeight\(meta\.height\)\}/);
  }
  // legendHeight: a measurement reads as typical; words stay as they are.
  const body = sp.match(/export const legendHeight = \(h\) => ([^;]+);/)[1];
  const legendHeight = new Function("h", `return ${body};`);
  assert.equal(legendHeight("450mm AFL"), "450mm AFL typ.");
  assert.equal(legendHeight("1200mm AFL"), "1200mm AFL typ.");
  assert.equal(legendHeight("Ceiling"), "Ceiling");
  assert.equal(legendHeight("Per location"), "Per location");
  assert.equal(legendHeight("450mm AFL typ."), "450mm AFL typ.");
});

test("a new quote's supplier notes make no compliance claim; a saved quote keeps its own notes", () => {
  assert.equal(NOW.BOQ_SUPPLIER_NOTES[1], "Goods to be to current British Standards; supplier to confirm suitability.");
  assert.ok(!NOW.BOQ_SUPPLIER_NOTES.some((n) => /comply|BS 7671|18th Edition/i.test(n)));
  assert.equal(NOW.BOQ_SUPPLIER_NOTES.length, 5);
  const boq = NOW.buildInitialBoq({ meta: {}, sheets: [{ placed: [] }] }, {}, () => null, null, {});
  assert.deepEqual(boq.notes, NOW.BOQ_SUPPLIER_NOTES);
});

test("the Terms say fire alarm work and zone charts are layout aids only, and everyone accepts the new version once", () => {
  const terms = src("content/legal/terms.md");
  assert.match(terms, /^Version 2026-11-29\. Last updated 29 November 2026\.$/m);
  assert.match(terms, /5\.7 \*\*Fire alarm symbols, zones and zone charts are layout aids only\.\*\*/);
  assert.match(terms, /The design, zoning and compliance of any fire detection and alarm system \(for example with BS 5839\) are the responsibility of you or a competent designer\. Plotwire does not check, approve or certify them\./);
  // In section 5, after 5.6, before section 6.
  assert.ok(terms.indexOf("5.7 ") > terms.indexOf("5.6 ") && terms.indexOf("5.7 ") < terms.indexOf("## 6."));
  assert.equal(LEGAL.LEGAL_VERSION, "2026-11-29");
  // The same tick boxes as now, the not-a-design-tool one still required.
  assert.match(LEGAL.NOT_DESIGN_TOOL_TEXT, /not an electrical design tool/);
});
