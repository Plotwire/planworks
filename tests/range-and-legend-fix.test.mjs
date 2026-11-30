// Product / range + Description on every quote row, and the legend's layout
// line that no longer covers the last entry. Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as NOW from "../lib/boqTemplate.js";
import * as OUT from "../lib/boqOutputs.js";
import * as FAM from "../lib/quoteFamilies.js";

const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const drawing = (ids) => ({ meta: { projectName: "Plot 4" }, sheets: [{ placed: ids.map((symbolId) => ({ symbolId })) }] });
const times = (id, n) => Array.from({ length: n }, () => id);
const fam = (boq, key) => boq.sections.flatMap((s) => s.items).find((i) => i.family === key);
const edit = (boq, key, patch) => FAM.applyFamilies({ ...boq, sections: boq.sections.map((s) => ({ ...s, items: s.items.map((it) => (it.family === key ? { ...it, ...patch } : it)) })) });

// ---- B) The legend -------------------------------------------------------------
test("the layout line has its own space at the foot of the legend; the entries stop above it", () => {
  const sp = src("components/SheetParts.jsx");
  const note = sp.slice(sp.indexOf("function LayoutNote()"), sp.indexOf("function LegendColumn("));
  assert.doesNotMatch(note, /position: "absolute"/);
  // Where it always sat: 8px from the foot of the column (12px padding, -4).
  assert.match(note, /marginTop: 6, marginBottom: -4, flexShrink: 0,/);
  assert.match(sp, /const LEGEND_BODY = \{ flex: "1 1 0", minHeight: 0, overflow: "hidden", position: "relative" \};/);
  const editor = sp.slice(sp.indexOf("function LegendColumn("), sp.indexOf("/* ----------------------------------------------------------------------------\n * NOTES COLUMN"));
  const print = sp.slice(sp.indexOf("function LegendColumnStatic("), sp.indexOf("function NotesColumnStatic"));
  for (const col of [editor, print]) {
    assert.match(col, /useLegendFit\(legendKey\(legendItems, wires, zones\)\)/);
    assert.match(col, /<div ref=\{bodyRef\} data-legend-body="" style=\{LEGEND_BODY\}>/);
    assert.match(col, /<LegendMore more=\{more\} \/>\n {6}<\/div>\n {6}<LayoutNote \/>/);
  }
  assert.match(editor, /style=\{legendColumnStyle\(true\)\}/);
  assert.match(print, /style=\{legendColumnStyle\(false\)\}/);
});

test("a legend that fits is drawn exactly as before; a longer one steps down in size, then two columns", () => {
  const sp = src("components/SheetParts.jsx");
  const fits = sp.slice(sp.indexOf("const LEGEND_FITS = ["), sp.indexOf("];", sp.indexOf("const LEGEND_FITS = [")));
  // [0]: the sizes every legend has always had.
  assert.match(fits, /\{ pad: "3px 0", gap: 5, icon: 22, iconCol: 26, colGap: 6, cols: 1, name: 9, sub: 8, lh: null, ukGap: 10 \}/);
  assert.equal((fits.match(/\{ pad:/g) || []).length, 4);
  assert.match(fits, /cols: 2/);
  // Rows at [0]: the old row exactly (grid 26px, gap 6, padding 3px, the same line).
  assert.match(sp, /const legendRow = \(f\) => \(\{ display: "grid", gridTemplateColumns: `\$\{f\.iconCol\}px 1fr`, alignItems: "center", gap: f\.colGap, padding: f\.pad, borderBottom: "0\.5px solid #e5e5e5" \}\);/);
  // Text at [0]: 9px names at 1.2, 8px heights at the page's own line height.
  assert.match(sp, /const legendName = \(f\) => \(\{ fontSize: f\.name, fontWeight: 600, color: "#171717", lineHeight: f\.lh \|\| 1\.2 \}\);/);
  assert.match(sp, /const legendSub = \(f\) => \(\{ fontSize: f\.sub, color: "#525252", marginTop: 1, \.\.\.\(f\.lh \? \{ lineHeight: f\.lh \} : \{\}\) \}\);/);
  // The print sheet's legend still has no gap between entries; the editor's 5px.
  assert.match(sp, /<div style=\{legendList\(f, f\.cols > 1 \? f\.gap : 0\)\}>/);
  assert.match(sp, /<div style=\{legendList\(f, f\.gap\)\}>/);
  // Measured before anything's painted, and again only when the entries change.
  const hook = sp.slice(sp.indexOf("function useLegendFit("), sp.indexOf("function LegendMore("));
  assert.match(hook, /useLayoutEffect\(\(\) => \{/);
  assert.match(hook, /if \(!el \|\| \(fit\.key === k && fit\.done\)\) return;/);
});

test("too long even in two columns: the entries that don't fit give way to a line saying how many", () => {
  const sp = src("components/SheetParts.jsx");
  const more = sp.slice(sp.indexOf("function LegendMore("), sp.indexOf("const legendKey ="));
  assert.match(more, /\{more\.n\} more \{more\.n === 1 \? "entry" : "entries"\} not shown: too many for one legend\./);
  assert.match(more, /background: "#ffffff"/);
  // Every entry (symbol, line, zone) can be counted.
  assert.equal((sp.match(/data-legend-row=""/g) || []).length, 4);
});

// ---- A) Product / range and Description ---------------------------------------------
test("what prints for a part: its Description, then its Product / range", () => {
  assert.equal(FAM.partDetail({ range: "White – Click Mode", desc: "45A DP with neon, 1-gang plate" }), "45A DP with neon, 1-gang plate – White – Click Mode");
  assert.equal(FAM.partDetail({ range: "  White   –  BG Nexus " }), "White – BG Nexus");
  assert.equal(FAM.partDetail({ desc: "IP65" }), "IP65");
  assert.equal(FAM.partDetail({}), "");
  assert.equal(FAM.partDetail({ range: "x".repeat(200) }).length, FAM.RANGE_MAX);
  // A finish saved before ranges: its name.
  assert.equal(FAM.partRange({ finish: "screwless_white" }), "Screwless white");
  assert.equal(FAM.partRange({ finish: "other", other: "" }), "Other");
  assert.equal(FAM.partRange({ range: "", finish: "black_nickel" }), ""); // once typed, the range is what's typed
});

test("the cooker switch line prints its description and range on the client quote and the materials list", () => {
  let boq = NOW.buildInitialBoq(drawing(["pw_dp45"]), {}, () => null, null, {});
  boq = edit(boq, "cooker", { prices: { switch: 28 }, rows: { switch: { parts: [{ range: "White – Click Mode", desc: "45A DP with neon, 1-gang plate" }] } } });
  const want = "1 × 45A switch – 45A DP with neon, 1-gang plate – White – Click Mode";
  assert.equal(fam(boq, "cooker").spec, want);
  const q = OUT.quoteDoc({ ...boq, quote: { show: OUT.PRESET_SHOW.full } }).sections.flatMap((s) => s.rows).find((r) => r.item === "Cooker switches");
  assert.equal(q.spec, want);
  assert.equal(q.rate, 28);
  assert.equal(OUT.materialsDoc(boq).sections.flatMap((s) => s.rows).find((r) => r.item === "Cooker switches").spec, want);
});

test("mixed prices on a line with ranges: each part's price in the description, split by semicolons", () => {
  let boq = NOW.buildInitialBoq(drawing(times("sock_dso_ll", 3)), {}, () => null, null, {});
  boq = edit(boq, "socket", {
    prices: { double: 12 }, rangePrices: { double: { "Brushed chrome – Knightsbridge": 18 } },
    rows: { double: { parts: [{ range: "White – Click Mode" }, { range: "Brushed chrome – Knightsbridge", desc: "2G, switched", qty: "1" }] } },
  });
  const row = OUT.quoteDoc({ ...boq, quote: { show: OUT.PRESET_SHOW.full } }).sections.flatMap((s) => s.rows).find((r) => r.item === "Socket outlets");
  assert.equal(row.spec, "2 double – White – Click Mode @ £12.00; 1 double – 2G, switched – Brushed chrome – Knightsbridge @ £18.00");
  assert.equal(row.total, 2 * 12 + 18);
  assert.equal(fam(boq, "socket").spec, "2 double – White – Click Mode; 1 double – 2G, switched – Brushed chrome – Knightsbridge");
});

test("a split that adds up to more than the row's count is flagged", () => {
  let boq = NOW.buildInitialBoq(drawing(times("sock_dso_ll", 2)), {}, () => null, null, {});
  boq = edit(boq, "socket", { rows: { double: { parts: [{}, { range: "Black nickel", qty: "3" }] } } });
  const r = FAM.familyRows(fam(boq, "socket"), boq.counts)[0];
  assert.equal(r.over, true);
  assert.deepEqual(r.parts.map((p) => p.qty), [0, 3]);
});

test("ranges offered as you type: the account's own, this line's priced ones, then the colours; never filled in", () => {
  const line = { family: "socket", rangePrices: { double: { "Brushed chrome – Knightsbridge": 18, "white – click mode": 10 } }, finishPrices: { single: { black_nickel: 14 } } };
  assert.deepEqual(FAM.rangeSuggestions(["White – Click Mode", "white – click mode ", ""], line), [
    "White – Click Mode", "Black nickel", "Brushed chrome – Knightsbridge",
    "White", "Brushed chrome", "Polished chrome", "Antique brass", "Screwless white",
  ]);
  // Remembered newest first, once each (whatever the case), at most RANGES_KEPT.
  const a = FAM.rememberRange([], " White – BG Nexus ");
  assert.deepEqual(a, ["White – BG Nexus"]);
  assert.equal(FAM.rememberRange(a, "white – bg nexus"), a);
  assert.equal(FAM.rememberRange(a, "  "), a);
  const many = Array.from({ length: FAM.RANGES_KEPT }, (_, i) => `R${i}`);
  assert.deepEqual(FAM.rememberRange(many, "New").slice(0, 2), ["New", "R0"]);
  assert.equal(FAM.rememberRange(many, "New").length, FAM.RANGES_KEPT);
  // A new part starts blank: nothing is picked for the user.
  assert.deepEqual(FAM.partsOf({ rows: {} }, "double"), [{}]);
});

test("the screens: Product / range and Description on every row of every family, Split on every row; remembered per account", () => {
  const panel = src("components/quote/FamilyPanel.jsx");
  const rows = panel.slice(panel.indexOf("function QuoteRows"), panel.indexOf("function BoxTypePick"));
  assert.doesNotMatch(rows, /def\.finish|FINISHES|<select value=\{FINISHES/);
  assert.match(rows, /<th className=\{th\}>Product \/ range<\/th>/);
  assert.match(rows, /<th className=\{th\}>Description<\/th>/);
  assert.match(rows, /<input list=\{listId\} value=\{rangeText\(r\.t, i\)\} maxLength=\{RANGE_MAX\}/);
  assert.match(rows, /<input value=\{rawOf\(r\.t, i\)\.desc \|\| ""\} maxLength=\{DESC_MAX\}/);
  assert.match(rows, /<button type="button" onClick=\{\(\) => split\(r\.t\)\}/);
  assert.match(rows, /\{ range: "", desc: "", qty: "1" \}/);
  // No product names in the boxes' hints.
  assert.match(rows, /placeholder="Type or pick"/);
  assert.match(rows, /placeholder="Size, type, notes"/);
  // Remembered for the account when a range box is left.
  assert.match(panel, /if \(next !== mine && saveBoqPrefs\) saveBoqPrefs\(\{ ranges: next \}\);/);
  assert.match(rows, /onBlur=\{\(e\) => remember\(e\.target\.value\)\}/);
  // Presets: a price for a type in a range.
  const presets = panel.slice(panel.indexOf("function PresetTypes"), panel.indexOf("function PresetBoxes"));
  assert.match(presets, /onChange\(\{ rangePrices: \{ \.\.\.rp, \[t\]: byRange \} \}\)/);
  assert.match(presets, /<Plus size=\{12\} \/> Range price<\/button>/);
  assert.doesNotMatch(presets, /finishPrices|Finish price/);
  // Back boxes keep their own box type picker.
  const boxes = panel.slice(panel.indexOf("function QuoteBoxes"), panel.indexOf("// ---- The Presets page"));
  assert.doesNotMatch(boxes, /data-range|data-desc/);
});

test("the closed line is unchanged, its price box showing the price a range falls back to", () => {
  const sp = src("components/SheetParts.jsx");
  assert.match(sp, /placeholder=\{!one\.box && one\.part\.rate \? one\.part\.rate\.toFixed\(2\) : "0\.00"\}/);
});

test("a range price that isn't a number is flagged, like any other", () => {
  let boq = NOW.buildInitialBoq(drawing(["sock_dso_ll"]), {}, () => null, null, {});
  boq = edit(boq, "socket", { rangePrices: { double: { "White – Click Mode": "abc" } } });
  assert.deepEqual(OUT.badNumberLines(boq).map((l) => l.item), ["Socket outlets"]);
});
