// Zone charts: areas of the plan shaded each in its own colour (fire alarm
// zones), see-through, with a name label inside, drawn with the Zone tool,
// under everything else, kept with the sheet's notes, drawn the same on
// screen, in print and in the PDF, and never counted in the quote. Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as Z from "../lib/zones.js";
import * as C from "../lib/callouts.js";
import * as BOQ from "../lib/boqTemplate.js";

const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const BOUNDS = { w: 1000, h: 700 };
const square = [{ x: 100, y: 100 }, { x: 300, y: 100 }, { x: 300, y: 300 }, { x: 100, y: 300 }];
const zone = (patch = {}) => ({ id: "z1", kind: "zone", points: square, name: "Zone 1 – Ground floor east", colour: "red", opacity: 0.3, legend: false, ...patch });

test("eight clearly different colours; a new zone takes the next one not used on the floor", () => {
  assert.deepEqual(Z.ZONE_COLOURS.map((c) => c.label), ["Red", "Orange", "Yellow", "Green", "Blue", "Purple", "Pink", "Grey"]);
  assert.equal(new Set(Z.ZONE_COLOURS.map((c) => c.hex)).size, 8);
  assert.equal(Z.nextZoneColour([]), "red");
  assert.equal(Z.nextZoneColour([zone(), { id: "n", text: "a note" }]), "orange");
  assert.equal(Z.nextZoneColour([zone({ colour: "orange" })]), "red");
  const all = Z.ZONE_COLOURS.map((c, i) => zone({ id: `z${i}`, colour: c.key }));
  assert.equal(Z.nextZoneColour(all), "red", "all used: round again");
  assert.equal(Z.nextZoneName([zone(), zone({ id: "z2" })]), "Zone 3");
});

test("closing a shape: three corners at least, repeats dropped, a sliver isn't a zone", () => {
  // A double-click repeats the last corner; clicking the first corner again closes it.
  const pts = [...square, { x: 100, y: 300 }, { x: 100, y: 100 }];
  assert.deepEqual(Z.zoneCorners(pts), square);
  assert.equal(Z.zoneCorners(square.slice(0, 2)), null);
  assert.equal(Z.zoneCorners([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 200, y: 0.1 }]), null);
  const z = Z.newZone({ id: "z9", points: square, colour: "blue", name: "Zone 4" });
  assert.equal(z.kind, "zone");
  assert.equal(z.colour, "blue");
  assert.equal(z.name, "Zone 4");
  assert.equal(z.opacity, 0.3, "see-through, 30%, to start");
  assert.equal(z.legend, false);
  assert.equal(Z.newZone({ id: "z8", points: square.slice(0, 2) }), null);
});

test("drawn see-through with a solid outline in its colour; its name in a white label inside it", () => {
  const s = Z.zoneShapes(zone());
  assert.equal(s.hex, "#E53935");
  assert.equal(s.opacity, 0.3);
  assert.equal(s.points, "100,100 300,100 300,300 100,300");
  assert.ok(s.label, "a label");
  const lab = s.label;
  for (const [x, y] of [[lab.x, lab.y], [lab.x + lab.w, lab.y + lab.h]]) assert.ok(Z.insidePolygon({ x, y }, square), "the label is inside the zone");
  for (const l of lab.lines) assert.ok(C.textWidth(l.text, Z.ZONE.font) <= Z.ZONE.labelMaxW - 2 * Z.ZONE.pad + 1e-9);
  assert.equal(Z.zoneShapes(zone({ name: "  " })).label, null, "no name, no label");
  // An L-shaped zone: its middle is outside it, the label still goes inside.
  const L = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 100 }, { x: 100, y: 100 }, { x: 100, y: 400 }, { x: 0, y: 400 }];
  const spot = Z.labelSpot(L);
  assert.ok(Z.insidePolygon(spot, L));
  assert.ok(!Z.insidePolygon({ x: 200, y: 200 }, L));
  // The fill's strength stays sensible.
  assert.equal(Z.zoneShapes(zone({ opacity: 5 })).opacity, Z.ZONE.maxOpacity);
  assert.equal(Z.setZoneOpacity(zone(), 0.01).opacity, Z.ZONE.minOpacity);
});

test("editing: rename, colour, move the zone, drag a corner, add or take out a corner, legend", () => {
  const z = zone();
  assert.equal(Z.setZoneName(z, "Zone 2").name, "Zone 2");
  assert.equal(Z.setZoneColour(z, "green").colour, "green");
  assert.equal(Z.setZoneColour(z, "teal").colour, "red", "only the set colours");
  assert.equal(Z.setZoneLegend(z, true).legend, true);
  const moved = Z.moveZone(z, 50, -20, BOUNDS);
  assert.deepEqual(moved.points[0], { x: 150, y: 80 });
  const kept = Z.moveZone(z, -500, 5000, BOUNDS);
  assert.deepEqual(kept.points[0], { x: 0, y: 500 }, "kept on the drawing");
  assert.deepEqual(Z.moveZoneCorner(z, 2, { x: 1200, y: 350 }, BOUNDS).points[2], { x: 1000, y: 350 });
  const mids = Z.zoneSideMiddles(z);
  assert.deepEqual(mids[0], { i: 0, x: 200, y: 100 });
  const five = Z.addZoneCorner(z, 0, { x: 200, y: 60 }, BOUNDS);
  assert.equal(five.points.length, 5);
  assert.deepEqual(five.points[1], { x: 200, y: 60 });
  assert.equal(Z.removeZoneCorner(five, 1).points.length, 4);
  assert.equal(Z.removeZoneCorner(Z.removeZoneCorner(z, 0), 0).points.length, 3, "three corners at least");
  // The legend lists only the zones ticked, with a name.
  const anns = [zone({ legend: true }), zone({ id: "z2", legend: false }), zone({ id: "z3", legend: true, name: "" }), { id: "n", text: "note" }];
  assert.deepEqual(Z.legendZones(anns).map((a) => a.id), ["z1"]);
});

test("zones are not notes or callouts, and are not counted in the quote", () => {
  assert.equal(C.isNote(zone()), false);
  assert.equal(C.isCallout(zone()), false);
  assert.equal(C.isNote({ id: "a1", x: 1, y: 2, anchorX: 3, anchorY: 4, text: "Note" }), true);
  const noIds = (o) => JSON.parse(JSON.stringify(o, (k, v) => (k === "id" ? undefined : v)));
  const project = (annotations) => ({ meta: { projectName: "Plot 3" }, sheets: [{ placed: [{ id: "p1", symbolId: "det_smoke", x: 10, y: 10 }], wires: [], annotations }] });
  const without = BOQ.buildInitialBoq(project([]), {}, () => null, null, {});
  const withZones = BOQ.buildInitialBoq(project([zone(), zone({ id: "z2", legend: true })]), {}, () => null, null, {});
  assert.deepEqual(noIds(withZones), noIds(without));
  for (const f of ["lib/boqTemplate.js", "lib/boqOutputs.js", "lib/quoteFamilies.js", "lib/quoteSections.js"]) {
    assert.doesNotMatch(src(f), /annotations|isZone|lib\/zones|kind === "zone"/, f);
  }
});

test("under everything else, on screen and in print; nothing at all on a floor with no zones", () => {
  const sp = src("components/SheetParts.jsx");
  // The editor: zones first in the drawing, before the wires.
  const editor = sp.slice(sp.indexOf("function DrawingArea({"), sp.indexOf("// Naive text wrapping helpers"));
  assert.ok(editor.indexOf("<ZoneLayer annotations={annotations} onFillDown=") < editor.indexOf("{wires.map(w => {"), "under the wires");
  assert.ok(editor.indexOf("<ZoneLayer") < editor.indexOf("{placed.map(item"), "under the symbols");
  assert.ok(editor.indexOf("<ZoneLayer") < editor.indexOf("annotations.filter(isCallout)"), "under the callouts");
  // The print sheet (and so the PDF's page picture): the same.
  const statik = sp.slice(sp.indexOf("function DrawingAreaStatic"), sp.indexOf("/* The print sheet."));
  assert.match(statik, /overflow: "visible" \}\}>\n\s+<ZoneLayer annotations=\{annotations\} idPrefix="zone-pat-print"\/>\n\s+\{\(\(\) => \{\n\s+const byId/);
  // No zones: no extra markup, so older drawings draw and print exactly as before.
  const mark = src("components/ZoneMark.jsx");
  assert.match(mark, /const zones = \(annotations \|\| \[\]\)\.filter\(isZone\);\n\s+if \(!zones\.length\) return null;/);
  // See-through fill, solid outline in the same colour; labels over all the fills.
  // A plain zone: its colour, see-through; a patterned one: its pattern.
  assert.ok(mark.includes('const fillOf = (s, id) => (s.pattern === "plain" ? { fill: s.hex, fillOpacity: s.opacity } : { fill: `url(#${id})` });'));
  assert.match(mark, /\{\.\.\.fillOf\(s, id\)\} stroke=\{s\.hex\} strokeWidth=\{ZONE\.stroke\}/);
  assert.ok(mark.indexOf("data-zone-label") > mark.indexOf("data-zone-id"));
  // The legend lists a ticked zone after the lines; nothing when none are.
  assert.match(sp, /<LegendLines wires=\{wires\} colourMode=\{colourMode\} wireStrength=\{wireStrength\} f=\{f\} \/>\n\s+<LegendZones zones=\{zones\} idPrefix="zone-leg-(ed|print)" f=\{f\} \/>/);
  assert.match(sp, /\{legendItems\.length === 0 && !zones\.length \? null : \(/);
  assert.equal((sp.match(/zones=\{legendZones\(annotations\)\}/g) || []).length, 2, "the editor's legend and the print sheet's");
});

test("a plan crop or a new plan scale moves a zone's corners with the plan", () => {
  for (const f of ["lib/planCrop.js", "lib/cad/planScale.js"]) {
    const s = src(f);
    assert.match(s, /const points = o\.points\.map\(\(p\) => \{ const q = p && mv\(p\.x, p\.y\); return q \? \{ \.\.\.p, x: q\.x, y: q\.y \} : p; \}\);/, f);
    assert.match(s, /sheet\.annotations\.map\(\(o\) => \(o && Array\.isArray\(o\.points\) \? zone\(o\) : item\(o, \[\["x", "y"\], \["anchorX", "anchorY"\]\]\)\)\)/, f);
  }
  assert.match(src("lib/planCrop.js"), /\[c\.zones, "zone"\]/, "a crop that would cut a zone says so");
});

test("the Zone tool: on the toolbar (Z), a tap per corner, close, then back to Select", () => {
  const sp = src("components/SheetParts.jsx");
  assert.match(sp, /zone: {3}\{ icon: Pentagon, {6}label: "Zone", {3}hint: "Z"/);
  const ed = src("components/ElectricalPlanTool.jsx");
  assert.match(ed, /\["select", "wire", "duct", "callout", "zone", "several"\]/);
  // Taps work as Duct's and Callout's: a drag still pans, a pinch still zooms.
  assert.match(ed, /const tapping = \(tool === "stamp" \|\| tool === "callout" \|\| tool === "zone" \|\| drawingLine\)/);
  assert.match(ed, /else if \(tool === "zone"\) zoneTap\(tap\.at, e\.shiftKey\);/);
  // Sides snap horizontal, vertical or 45° as a duct's do (Shift forces it).
  assert.match(ed, /const s = from \? squareSnap\(from, raw, force, snap\) : null;/);
  // Enter closes, Esc drops it, Backspace takes the last corner off; Z picks the tool.
  assert.match(ed, /if \(zoneDraftRef\.current && e\.key === "Escape"\) \{ e\.preventDefault\(\); cancelZoneDraft\(\); setTool\("select"\); return; \}/);
  assert.match(ed, /if \(zoneDraftRef\.current && e\.key === "Enter"\) \{ e\.preventDefault\(\); closeZoneDraft\(\); return; \}/);
  assert.match(ed, /else if \(\(e\.key === "z" \|\| e\.key === "Z"\) && !e\.ctrlKey && !e\.metaKey && !readOnly\) \{ stopPicking\(\); setTool\("zone"\); \}/);
  // Closing it: one undo step, the next unused colour, selected, back to Select.
  const close = ed.slice(ed.indexOf("const closeZoneDraft = () =>"), ed.indexOf("const zoneTap = (at, shift) =>"));
  // Its colour and pattern: the next pair not used on this floor; its number: across every floor.
  assert.match(close, /\.\.\.nextZoneStyle\(annotations\), name: nextZoneName\(project\.sheets\.flatMap\(s => s\.annotations \|\| \[\]\)\)/);
  assert.match(close, /snapshot\(\);[\s\S]*setSelectedAnnoId\(z\.id\);[\s\S]*setTool\("select"\);/);
  assert.match(ed, /annotations: \[\.\.\.\(s\.annotations \|\| \[\]\), z\]/);
  // A zone not yet selected: a tap picks it, a drag pans (so it's never moved by mistake).
  assert.match(ed, /if \(selectedAnnoId !== z\.id \|\| \(e\.button != null && e\.button !== 0\)\) return;/);
});
