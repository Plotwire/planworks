// Back box split, each part a box type of its own (gang, depth, material,
// count and price), the parent row's "left" count said in words; and zone
// patterns: the eight colours plain, then striped, cross-hatched and dotted
// (32 different zones on a floor), see-through, in the legend and the PDF.
// Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as NOW from "../lib/boqTemplate.js";
import * as OUT from "../lib/boqOutputs.js";
import * as FAM from "../lib/quoteFamilies.js";
import * as Z from "../lib/zones.js";

const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const drawing = (ids) => ({ meta: { projectName: "Plot 5" }, sheets: [{ placed: ids.map((symbolId) => ({ symbolId })) }] });
const times = (id, n) => Array.from({ length: n }, () => id);
const fam = (boq, key) => boq.sections.flatMap((s) => s.items).find((i) => i.family === key);
const edit = (boq, key, patch) => FAM.applyFamilies({ ...boq, sections: boq.sections.map((s) => ({ ...s, items: s.items.map((it) => (it.family === key ? { ...it, ...patch } : it)) })) });

test("a back box split into box types of its own: gang, depth, material, count and price each", () => {
  let boq = NOW.buildInitialBoq(drawing(times("sock_dso_ll", 3)), {}, () => null, null, {});
  boq = edit(boq, "backbox", {
    boxEdits: { "2|35": { parts: [{ g: 2, d: "47", m: "metal", qty: "1" }, { g: 1, d: "25", m: "dry", qty: "1" }] } },
    prices: { "2|35|metal": 1, "2|47|metal": 1.5, "1|25|dry": 0.9 },
  });
  const line = fam(boq, "backbox");
  const [row] = FAM.backBoxRows(line, boq.counts);
  assert.deepEqual(row.parts.map((p) => [p.label, p.qty, p.rate]), [["2G 35mm metal", 1, 1], ["2G 47mm metal", 1, 1.5], ["1G 25mm dry-lining", 1, 0.9]]);
  assert.equal(line.spec, "1 × 2G 35mm metal, 1 × 2G 47mm metal, 1 × 1G 25mm dry-lining");
  assert.equal(line.qty, 3);
  assert.equal(OUT.lineTotal(line), 1 + 1.5 + 0.9);
  assert.deepEqual(FAM.boxShare(row), { split: 2, left: 1, over: false });
  // Split off more than the row's count: it says so (the parts still count).
  const over = FAM.backBoxRows({ ...line, boxEdits: { "2|35": { parts: [{ g: 2, d: "47", m: "metal", qty: "5" }] } } }, boq.counts)[0];
  assert.deepEqual(FAM.boxShare(over), { split: 5, left: 0, over: true });
});

test("a split made before parts had a gang and depth (just a material) prices exactly as it did", () => {
  let boq = NOW.buildInitialBoq(drawing(times("sock_dso_ll", 13)), {}, () => null, null, {});
  boq = edit(boq, "backbox", { boxEdits: { "2|35": { parts: [{ m: "dry", qty: "4" }] } }, prices: { "2|35|metal": 1, "2|35|dry": 1.2 } });
  const line = fam(boq, "backbox");
  assert.equal(line.spec, "9 × 2G 35mm metal, 4 × 2G 35mm dry-lining");
  assert.equal(OUT.lineTotal(line), 9 + 4 * 1.2);
  // It follows its row's size, as it always did.
  const moved = FAM.backBoxRows({ ...line, boxEdits: { "2|35": { d: "47", parts: [{ m: "dry", qty: "4" }] } } }, boq.counts)[0];
  assert.deepEqual(moved.parts.map((p) => p.key), ["2|47|metal", "2|47|dry"]);
});

test("the back box screen: a split part has its own gang, depth, material and count; the row says what's left in words", () => {
  const panel = src("components/quote/FamilyPanel.jsx");
  const boxes = panel.slice(panel.indexOf("function QuoteBoxes"), panel.indexOf("// ---- The Presets page"));
  assert.match(boxes, /data-box-part=\{i\}/);
  assert.match(boxes, /aria-label=\{`Split part \$\{i\} of \$\{r\.size\}: gang`\}/);
  assert.match(boxes, /aria-label=\{`Split part \$\{i\} of \$\{r\.size\}: depth`\}/);
  assert.match(boxes, /\{s\.left\} left of \{r\.qty\}/);
  assert.match(boxes, /split rows add up to \{s\.split\}, more than \{r\.qty\}/);
  assert.doesNotMatch(boxes, /&times;\{p\.qty\}/, "no bare count next to the material");
  // A new part starts as one box of the row's size, in a material it hasn't got.
  assert.match(boxes, /parts: \[\.\.\.splitOf\(r\), \{ g: r\.g, d: r\.d, m: next\.key, qty: "1" \}\]/);
});

test("zones: the eight colours plain, then striped, cross-hatched and dotted: 32 different on a floor", () => {
  assert.deepEqual(Z.ZONE_PATTERNS.map((p) => p.label), ["Plain", "Stripes", "Cross-hatch", "Dots"]);
  let anns = [];
  const seen = new Set();
  for (let i = 0; i < 32; i++) {
    const st = Z.nextZoneStyle(anns);
    seen.add(`${st.colour}|${st.pattern}`);
    if (i === 0) assert.deepEqual(st, { colour: "red", pattern: "plain" });
    if (i === 7) assert.deepEqual(st, { colour: "grey", pattern: "plain" });
    if (i === 8) assert.deepEqual(st, { colour: "red", pattern: "stripes" });
    if (i === 16) assert.deepEqual(st, { colour: "red", pattern: "cross" });
    if (i === 24) assert.deepEqual(st, { colour: "red", pattern: "dots" });
    anns = [...anns, { id: `z${i}`, kind: "zone", points: [], ...st }];
  }
  assert.equal(seen.size, 32);
  // A gap (one deleted) is filled first.
  assert.deepEqual(Z.nextZoneStyle(anns.filter((a) => a.id !== "z10")), { colour: "yellow", pattern: "stripes" });
  // A zone drawn before patterns is plain; plain isn't saved, so older zones read the same.
  assert.equal(Z.zonePattern({ kind: "zone", colour: "red" }), "plain");
  const pts = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];
  assert.equal("pattern" in Z.newZone({ id: "a", points: pts, colour: "red" }), false);
  assert.equal(Z.newZone({ id: "b", points: pts, colour: "red", pattern: "dots" }).pattern, "dots");
  assert.equal("pattern" in Z.setZonePattern({ id: "c", pattern: "dots" }, "plain"), false);
  assert.equal(Z.setZonePattern({ id: "c" }, "zigzag").pattern, undefined);
});

test("patterns are faint: the colour's tint under fine, dashed stripes or small dots only a little stronger", () => {
  assert.equal(Z.patternTile("plain", 0.3), null);
  const st = Z.patternTile("stripes", 0.3);
  assert.equal(st.tint, 0.3);
  assert.ok(st.ink > st.tint && st.ink - st.tint <= 0.15 + 1e-9, "only slightly stronger than the 30% fill");
  assert.ok(st.width <= 1, "thin lines");
  assert.deepEqual(st.dash, [3, 2], "short dashes");
  assert.equal(st.size % (st.dash[0] + st.dash[1]), 0, "the dashes repeat exactly within a tile");
  assert.equal(st.rotate, 45);
  assert.equal(st.lines.length, 1);
  const cross = Z.patternTile("cross", 0.3);
  assert.equal(cross.lines.length, 2);
  assert.ok(cross.width <= 1 && cross.ink <= 0.45 + 1e-9);
  const d = Z.patternTile("dots", 0.3);
  assert.equal(d.dots.length, 1);
  assert.ok(d.dots[0][2] <= 1, "small dots");
  assert.ok(d.ink <= 0.45 + 1e-9);
  assert.equal(d.rotate, 0);
  assert.ok(Z.patternTile("stripes", 0.6).ink <= 1);
  // The legend square and pickers: the same look, smaller.
  const small = Z.patternTile("stripes", 0.3, 0.55);
  assert.equal(small.ink, st.ink);
  assert.ok(small.width < st.width);
  assert.match(src("components/ZoneMark.jsx"), /strokeDasharray=\{t\.dash \? t\.dash\.join\(" "\) : undefined\}/);
});

test("the pattern is on the zone, its legend square, the pickers and the shape being drawn; plain zones draw as before", () => {
  const mark = src("components/ZoneMark.jsx");
  // Pattern definitions only when a zone has one, so plain zones' markup is unchanged.
  assert.match(mark, /\{patterned\.length > 0 && \(\n\s+<defs>/);
  assert.match(mark, /\{pattern !== "plain" && <defs><ZonePatternDef id=\{id\}/);
  const sp = src("components/SheetParts.jsx");
  assert.match(sp, /<ZoneSwatch id=\{`\$\{idPrefix\}-\$\{z\.id\}`\} hex=\{hex\} opacity=\{zoneOpacity\(z\)\} pattern=\{zonePattern\(z\)\} px=\{f\.icon\}\/>/);
  // The editor and the print sheet keep their pattern ids apart (both can be on the page).
  assert.match(sp, /idPrefix="zone-pat-ed"/);
  assert.match(sp, /idPrefix="zone-pat-print"/);
  assert.match(sp, /idPrefix="zone-leg-ed"/);
  assert.match(sp, /idPrefix="zone-leg-print"/);
  assert.match(sp, /aria-label="Zone pattern"/);
  const ed = src("components/ElectricalPlanTool.jsx");
  assert.match(ed, /role="radiogroup" aria-label="Zone pattern"/);
  assert.match(ed, /const onZonePattern = \(key\) => zoneEdit\("pattern", z => setZonePattern\(z, key\), false\);/);
  assert.match(ed, /draft: tool === "zone" && zoneDraft \? \{ points: zoneDraft\.points, cursor: zoneDraft\.cursor, \.\.\.nextZoneStyle\(annotations\) \} : null,/);
});
