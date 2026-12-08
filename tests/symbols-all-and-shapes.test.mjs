// Every symbol from inside a drawing (My symbols | All symbols), and the
// custom box and circle the user names. Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as NOW from "../lib/boqTemplate.js";
import * as SH from "../lib/labelledShapes.js";
import { pdfFontText } from "../lib/symbolPdf.js";
import { symbolSection, SYMBOL_SECTIONS } from "../lib/quoteSections.js";
// The quote code exactly as it was on master before custom shapes (41cd351).
import * as WAS from "./fixtures/boqTemplate-41cd351.js";
// The old line-by-line layout, as saved before families (8197fbf).
import * as OLD from "./fixtures/boqTemplate-8197fbf.js";

const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const SP = src("components/SheetParts.jsx");
const EPT = src("components/ElectricalPlanTool.jsx");
const between = (s, a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));
const PALETTE = between(SP, "export function Palette(", "\n/* ====");

const META = {
  sock_dso_ll: { description: "Double socket", height: "450mm" },
  lb_box: { description: "Custom box", height: "" },
  lb_circle: { description: "Custom circle", height: "" },
};
const drawingOf = (placed) => ({ meta: { projectName: "Plant room" }, sheets: [{ placed }] });
const sym = (symbolId, extra = {}) => ({ symbolId, ...extra });
const box = (shapeName, shapeText) => sym("lb_box", { ...(shapeName != null ? { shapeName } : null), ...(shapeText ? { shapeText } : null) });
const circle = (shapeName, shapeText) => sym("lb_circle", { ...(shapeName != null ? { shapeName } : null), ...(shapeText ? { shapeText } : null) });
const all = (boq) => boq.sections.flatMap((s) => s.items);
const shapeLines = (boq) => all(boq).filter((i) => i.shape).map((i) => ({ item: i.item, qty: i.qty, rate: i.rate, spec: i.spec, shape: i.shape }))
  .sort((a, b) => a.item.localeCompare(b.item));
const noIds = (v) => JSON.parse(JSON.stringify(v, (k, x) => (k === "id" ? undefined : x)));
const sectionOf = (boq, it) => boq.sections.find((s) => s.items.includes(it))?.key;

// ---- A) My symbols | All symbols ------------------------------------------------
test("the Symbols panel switches between My symbols and All symbols, remembered on this device", () => {
  assert.match(PALETTE, /aria-pressed=\{view === "mine"\} onClick=\{\(\) => setView\("mine"\)\}[^>]*>My symbols<\/button>/);
  assert.match(PALETTE, /aria-pressed=\{view === "all"\} onClick=\{\(\) => setView\("all"\)\}[^>]*>All symbols<\/button>/);
  assert.match(PALETTE, /useEffect\(\(\) => \{ setViewState\(readPaletteView\(\)\); \}, \[\]\);/);
  assert.match(PALETTE, /const setView = \(v\) => \{ setViewState\(v\); savePaletteView\(v\); \};/);
  const store = between(SP, "const PALETTE_VIEW_KEY", "export function Palette(");
  assert.match(store, /const PALETTE_VIEW_KEY = "plotwire\.palette\.view";/);
  // Storage can be blocked (private mode): never breaks the panel.
  assert.match(store, /try \{ return window\.localStorage\.getItem\(PALETTE_VIEW_KEY\) === "all" \? "all" : "mine"; \} catch \{ return "mine"; \}/);
  assert.match(store, /try \{ window\.localStorage\.setItem\(PALETTE_VIEW_KEY, v\); \} catch/);
  // Big enough for a finger on a tablet.
  assert.match(store, /flex-1 h-10 rounded-lg/);
});

test("All symbols: every approved symbol by category, folding, with chips that jump to each", () => {
  // Approved only: librarySymbols() leaves drafts out.
  assert.match(PALETTE, /const syms = librarySymbols\(\);\n\s+return LIBRARY_CATEGORIES/);
  assert.match(PALETTE, /\{library\.map\(\(c\) => \(\n\s+<button key=\{c\.key\} type="button" onClick=\{\(\) => jumpTo\(c\.key\)\}/);
  assert.match(PALETTE, /<button type="button" aria-expanded=\{open\} onClick=\{\(\) => toggleCat\(c\.key\)\}/);
  assert.match(PALETTE, /\{open && \(\n\s+<div className="grid grid-cols-2 gap-2\.5 mt-1\.5 mb-3">\n\s+\{c\.items\.map\(\(\{ sym, meta \}\) => <Tile key=\{sym\.id\} sym=\{sym\} meta=\{meta\} \/>\)\}/);
  // A chip opens its category and brings it to the top of the list.
  assert.match(PALETTE, /setOpenCats\(\(o\) => \(o\.has\(key\) \? o : new Set\(\[\.\.\.o, key\]\)\)\);/);
  assert.match(PALETTE, /if \(box && el\) box\.scrollTop = Math\.max\(0, el\.offsetTop - 8\);/);
  // Tiles in All are the same tiles: drag, tap, double-tap stamp.
  assert.equal((PALETTE.match(/onPointerDown=\{\(e\) => onPalettePointerDown\(e, sym\.id\)\}/g) || []).length, 2);
});

test("search works in both views; in My symbols the rest of the library shows underneath, ready to place", () => {
  assert.match(PALETTE, /const searchResults = q \? \(view === "all" \? everything : all\)\.filter\(matches\) : null;/);
  assert.match(PALETTE, /if \(!q \|\| view === "all"\) return \[\];\n\s+const here = new Set\(all\.map\(\(i\) => i\.sym\.id\)\);\n\s+return everything\.filter\(\(i\) => !here\.has\(i\.sym\.id\) && matches\(i\)\);/);
  assert.match(PALETTE, />In the full library<\/div>\n\s+<div className="grid grid-cols-2 gap-2\.5">\n\s+\{elsewhere\.map\(\(\{ sym, meta \}\) => <Tile key=\{sym\.id\} sym=\{sym\} meta=\{meta\} \/>\)\}/);
  // Placing from All never ticks it; Recent is from anywhere in the library.
  assert.match(PALETTE, /const offered = new Map\(everything\.map\(\(i\) => \[i\.sym\.id, i\]\)\);/);
  assert.doesNotMatch(PALETTE, /saveSymbolPicks/);
});

test("My symbols is the panel as it was, plus the custom shapes offered to everyone", () => {
  assert.match(PALETTE, /const out = pickerGroups\(picksFromSettings\(symbolLibrary\)\)/);
  assert.match(PALETTE, /offer\("Custom symbols", LABELLED_SHAPES, "shapes"\);\n\s+offer\("Floor links", FLOOR_LINKS, "marks"\);/);
  // Ticked already: joins its group, never shown twice.
  assert.match(PALETTE, /ids\.filter\(\(id\) => !have\.has\(id\)\)/);
  assert.match(PALETTE, /if \(same\) same\.items\.push\(\.\.\.items\); else out\.push\(\{ label, items \}\);/);
});

test("they are called Custom box, Custom circle, Custom symbols; a search for labelled still finds them", () => {
  const shapes = src("lib/symbolDrafts/shapes.jsx");
  assert.match(shapes, /name: "Custom box", code: "CUSTOM-BOX"[\s\S]*?description: "Custom box", searchWords: `\$\{ALSO\} square`/);
  assert.match(shapes, /name: "Custom circle", code: "CUSTOM-CIRCLE"[\s\S]*?description: "Custom circle", searchWords: `\$\{ALSO\} round`/);
  assert.match(shapes, /const ALSO = "labelled label shape";/);
  assert.match(src("lib/symbols.jsx"), /\{ key: "shapes", +label: "Custom symbols", +colour: "heating" +\}/);
  // The panel's search and the Symbol Library's search both look at them.
  assert.match(PALETTE, /String\(sym\.searchWords \|\| ""\)\.toLowerCase\(\)\.includes\(q\)/);
  assert.match(src("components/SymbolLibrary.jsx"), /\[s\.name, s\.code, SYMBOL_META\[s\.id\]\?\.description, s\.materials, s\.searchWords\]/);
  // "Labelled" is never shown: only kept as a search word and in the ids.
  for (const f of ["lib/symbolDrafts/shapes.jsx", "lib/symbols.jsx", "lib/labelledShapes.js", "components/SheetParts.jsx"]) {
    const shown = src(f).split("\n").filter((l) => /"[^"]*\blabelled\b[^"]*"/i.test(l) && !/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(l) && !/searchWords|const ALSO|aria-labelledby|data-tools-labelled/.test(l));
    assert.deepEqual(shown, [], f);
  }
});

// ---- B) Custom box and circle -------------------------------------------------
test("a shape's name and text: one line, trimmed, at most 40 and 4 characters", () => {
  assert.equal(SH.cleanShapeName("Wiska\nbox   150"), "Wiska box 150");
  assert.equal([...SH.cleanShapeName("x".repeat(60))].length, 40);
  assert.equal(SH.cleanShapeText("WBXYZ"), "WBXY");
  assert.equal(SH.cleanShapeText("😀😀😀😀😀"), "😀😀😀😀"); // whole characters, never half of one
  assert.equal(SH.shapeName(box()), "Custom box");
  assert.equal(SH.shapeName(circle("   ")), "Custom circle");
  assert.equal(SH.shapeName(box("  Wiska box ")), "Wiska box");
  assert.equal(SH.shapeText(box("x", " WB ")), "WB");
  assert.equal(SH.shapeText(box()), "");
  // The same name with other capitals or spaces is the same name.
  assert.equal(SH.shapeQuoteKey(box("Wiska  Box")), SH.shapeQuoteKey(circle("wiska box")));
  assert.notEqual(SH.shapeLegendKey(box("Wiska box")), SH.shapeLegendKey(circle("Wiska box")));
  assert.notEqual(SH.shapeLegendKey(box("Wiska box")), SH.shapeLegendKey(box("JB")));
  // The text is as big as fits, smaller the more characters.
  assert.deepEqual([1, 2, 3, 4].map((n) => SH.shapeTextSize("W".repeat(n))), [16, 13, 10, 8.5]);
  assert.deepEqual([1, 2, 3, 4].map((n) => SH.shapeTextSize("W".repeat(n), true)), [15, 12, 9, 7.5]);
});

test("the quote counts custom shapes by name, one line each, with no price, product or spec", () => {
  const d = drawingOf([
    box("Wiska box", "WB"), box("wiska  box"), circle("Wiska Box", "WB"), box("Wiska box"),
    box(), box(""), circle(),
    box("JB 100"), sym("sock_dso_ll"),
  ]);
  const boq = NOW.buildInitialBoq(d, META, () => null, null, {});
  assert.deepEqual(shapeLines(boq), [
    { item: "Custom box", qty: 2, rate: 0, spec: "", shape: "shape:custom box" },
    { item: "Custom circle", qty: 1, rate: 0, spec: "", shape: "shape:custom circle" },
    { item: "JB 100", qty: 1, rate: 0, spec: "", shape: "shape:jb 100" },
    { item: "Wiska box", qty: 4, rate: 0, spec: "", shape: "shape:wiska box" },
  ]);
  for (const it of all(boq).filter((i) => i.shape)) assert.equal(sectionOf(boq, it), "other");
  // Nothing else on the quote changes because shapes are on the drawing.
  const without = NOW.buildInitialBoq(drawingOf([sym("sock_dso_ll")]), META, () => null, null, {});
  assert.deepEqual(noIds(all(boq).filter((i) => !i.shape)), noIds(all(without)));
});

test("re-opening keeps the user's price and wording, follows the count, and a deleted line stays deleted", () => {
  const d1 = drawingOf([box("Wiska box"), box("Wiska box"), box()]);
  let boq = NOW.buildInitialBoq(d1, META, () => null, null, {});
  const set = (b, name, patch) => ({ ...b, sections: b.sections.map((s) => ({ ...s, items: s.items.map((i) => (i.item === name ? { ...i, ...patch } : i)) })) });
  boq = set(boq, "Wiska box", { rate: 12.5, item: "Wiska adaptable box 150" });
  const d2 = drawingOf([box("Wiska box"), box("Wiska box"), circle("wiska box"), box()]);
  const again = NOW.reconcileBoq(boq, d2, META, () => null);
  assert.deepEqual(shapeLines(again), [
    { item: "Custom box", qty: 1, rate: 0, spec: "", shape: "shape:custom box" },
    { item: "Wiska adaptable box 150", qty: 3, rate: 12.5, spec: "", shape: "shape:wiska box" },
  ]);
  // Deleted on the quote (SheetParts removeItem keeps its key): not back on re-open.
  const gone = { ...again, dismissed: [NOW.lineKey(all(again).find((i) => i.shape === "shape:custom box"))], sections: again.sections.map((s) => ({ ...s, items: s.items.filter((i) => i.shape !== "shape:custom box") })) };
  assert.deepEqual(gone.dismissed, ["shape:custom box"]);
  assert.deepEqual(shapeLines(NOW.reconcileBoq(gone, d2, META, () => null)).map((l) => l.item), ["Wiska adaptable box 150"]);
  // All gone from the drawing: the line goes too.
  assert.deepEqual(shapeLines(NOW.reconcileBoq(boq, drawingOf([sym("sock_dso_ll")]), META, () => null)), []);
});

test("an older quote in the line-by-line layout counts them by name too", () => {
  const old = OLD.buildInitialBoq(drawingOf([sym("sock_dso_ll")]), META, () => null, null, {});
  const now = NOW.reconcileBoq(old, drawingOf([sym("sock_dso_ll"), box("Wiska box"), box("Wiska box")]), META, () => null);
  const sf = now.sections.find((s) => s.key === "secondfix");
  const ln = sf.items.find((i) => i.shape);
  assert.equal(ln.item, "Wiska box");
  assert.equal(ln.qty, 2);
  assert.equal(ln.rate, 0);
});

// Drawings without custom shapes: the quote is exactly as master made it.
const POOL = [
  "sock_sso_ll", "sock_dso_ll", "sock_dso_hl", "pw_dso_rcd", "pw_dso_wp", "sock_fcu", "spur_unsw", "sock_tv", "data_point",
  "data_ont", "sw_light", "sw_2g", "sw_2way", "sw_dimmer", "sw_pull", "sec_pir", "iso_dp", "iso_rotary", "ev_charger",
  "lt_pendant", "lt_downlight", "det_smoke", "em_exit_l", "em_m", "hv_boiler", "mk_floor_up", "fx_consumer", "nc_call",
];
function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function randomDrawing(r) { const ids = []; for (const id of POOL) { const n = Math.floor(r() * 4) - 1; for (let i = 0; i < n; i++) ids.push(id); } return drawingOf(ids.map((id) => sym(id))); }
test("a drawing without custom shapes gets exactly the quote it got before", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const r = rng(seed);
    const d = randomDrawing(r), later = randomDrawing(r);
    const prefs = { vatOn: r() > 0.3 };
    const now = NOW.buildInitialBoq(d, META, () => null, null, prefs);
    const was = WAS.buildInitialBoq(d, META, () => null, null, prefs);
    assert.deepEqual(noIds(now), noIds(was), `seed ${seed}`);
    for (const overrideTyped of [false, true]) {
      assert.deepEqual(noIds(NOW.reconcileBoq(was, later, META, () => null, { overrideTyped })),
        noIds(WAS.reconcileBoq(was, later, META, () => null, { overrideTyped })), `seed ${seed}`);
    }
    const old = OLD.buildInitialBoq(d, META, () => null, null, {});
    assert.deepEqual(noIds(NOW.reconcileBoq(old, later, META, () => null)), noIds(WAS.reconcileBoq(old, later, META, () => null)), `old seed ${seed}`);
  }
});

test("both custom shapes are in the quote's Other section", () => {
  assert.ok(SYMBOL_SECTIONS.other.includes("lb_box") && SYMBOL_SECTIONS.other.includes("lb_circle"));
  assert.equal(symbolSection("lb_box"), "other");
  assert.equal(symbolSection("lb_circle"), "other");
});

test("the legend: one entry per shape and name, drawn with its text, in the editor and in print", () => {
  const fn = between(SP, "export function legendItemsFor(", "\n}\n");
  assert.match(fn, /const id = shapeLegendKey\(\{ \.\.\.p, symbolId: symbol\.id \}\);/);
  assert.match(fn, /meta: \{ description: shapeName\(\{ \.\.\.p, symbolId: symbol\.id \}\), height: null \}, item: p/);
  // Other symbols: exactly the entry they always had.
  assert.match(fn, /out\.push\(\{ id, symbolId: id, symbol, meta: SYMBOL_META\[id\] \|\| \{ description: symbol\.name \|\| id, height: null \} \}\);/);
  assert.match(EPT, /const legendItems = useMemo\(\(\) => legendItemsFor\(placed\), \[placed\]\);/);
  assert.match(SP, /const legendFor = legendItemsFor;/);
  assert.equal((SP.match(/const cols = resolveColours\(symbolId \|\| id, colourMode\);/g) || []).length, 2);
  assert.equal((SP.match(/\{symbolGlyph\(symbol, false, item\)\}/g) || []).length, 2);
});

test("a placed shape draws its own text on the drawing, in print, in the PDF and as a mirror copy", () => {
  const glyph = between(SP, "export function symbolGlyph(", "\n}\n");
  assert.match(glyph, /const text = item && isLabelledShape\(sym\.id\) \? shapeText\(item\) : "";/);
  assert.match(glyph, /const svg = text \? shapeGlyph\(sym\.id, text\) : sym\.svg;/);
  assert.match(glyph, /const key = text \? `\$\{sym\.id\}\|\$\{text\}` : sym\.id;/);
  // Editor and print (the PDF redraws the print sheet's glyphs as vector).
  assert.equal((SP.match(/\{symbolGlyph\(sym, item\.flip, item\)\}/g) || []).length, 2);
  assert.match(SP, /\{symbolGlyph\(gs, g\.flip, g\)\}/);
  assert.match(SP, /<svg data-sym-glyph="" data-sym-flip=\{item\.flip \? "" : undefined\}[^>]*>\n\s+\{symbolGlyph\(sym, item\.flip, item\)\}/);
  const shapes = src("lib/symbolDrafts/shapes.jsx");
  assert.match(shapes, /<Txt y=\{24 \+ s \* 0\.36\} s=\{s\}>\{t\}<\/Txt>/);
});

test("the PDF writes typed text it can't spell as ?, never dropping the symbol", () => {
  const face = { getCharacterSet: () => [..."ABCWJ?0123 "].map((c) => c.codePointAt(0)) };
  assert.equal(pdfFontText(face, "WB"), "WB");
  assert.equal(pdfFontText(face, "W→😀"), "W??");
  const noSet = { getCharacterSet: () => { throw new Error("no"); } };
  assert.equal(pdfFontText(noSet, "W→"), "W→");
  const pdf = src("lib/symbolPdf.js");
  assert.match(pdf, /const str = pdfFontText\(face, \(p\.text \|\| ""\)\.trim\(\)\);/);
});

test("the inspector: Name and Text in the shape, one undo step per field while typing", () => {
  const insp = between(SP, "function SymbolInspector(", "\n}\n");
  assert.match(insp, /<input id="shape-name" data-shape-name="" type="text" value=\{cleanShapeName\(item\.shapeName\)\} maxLength=\{SHAPE_NAME_MAX\}/);
  assert.match(insp, /onChange=\{\(e\) => updateShape && updateShape\("shapeName", e\.target\.value\)\}/);
  assert.match(insp, /<input id="shape-text" data-shape-text=""/);
  assert.match(insp, /onChange=\{\(e\) => updateShape && updateShape\("shapeText", e\.target\.value\)\}/);
  // The Label / Reference box is still there, for every symbol.
  assert.match(insp, />Label \/ Reference<\/div>/);
  const upd = between(EPT, "const updateShape = (field, val) => {", "\n  };");
  assert.match(upd, /if \(!it \|\| !isLabelledShape\(it\.symbolId\) \|\| readOnly\) return;/);
  assert.match(upd, /if \(shapeEditSnapRef\.current !== `\$\{id\}:\$\{field\}`\) \{ snapshot\(\); shapeEditSnapRef\.current = `\$\{id\}:\$\{field\}`; \}/);
  assert.match(EPT, /updateShape=\{readOnly \? null : updateShape\}/);
});

test("stamping a custom shape repeats the last one's name and text", () => {
  const stamp = between(EPT, "const stampAt = ({ x, y }) => {", "\n  };");
  assert.match(stamp, /const sameShape = last && last\.symbolId === stampId && isLabelledShape\(stampId\);/);
  assert.match(stamp, /\.\.\.\(sameShape && last\.shapeName \? \{ shapeName: last\.shapeName \} : null\),/);
  assert.match(stamp, /\.\.\.\(sameShape && last\.shapeText \? \{ shapeText: last\.shapeText \} : null\),/);
});

test("no layout-not-design wording slips in", () => {
  const files = [src("lib/labelledShapes.js"), src("lib/symbolDrafts/shapes.jsx"), PALETTE, between(SP, "function SymbolInspector(", "\n}\n")];
  for (const f of files) {
    // Code comments may explain the rule; what the user reads must not break it.
    const shown = f.split("\n").filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join("\n");
    assert.doesNotMatch(shown, /\b(design(ed)?|compliant|complian(ce|t)|regs|BS ?7671|sizing)\b/i);
  }
});
