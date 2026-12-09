// Callouts on drawings: a dashed box of text with a straight arrow to a spot
// ("check height with client"), placed with the Callout tool, kept with the
// sheet's notes, drawn the same on screen, in print and in the PDF, and never
// counted in the quote. Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as C from "../lib/callouts.js";
import * as BOQ from "../lib/boqTemplate.js";

const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const BOUNDS = { w: 1000, h: 700 };
const callout = (patch = {}) => ({ id: "c1", kind: "callout", x: 100, y: 100, w: 150, h: 25, anchorX: 400, anchorY: 300, text: "Existing supply here", colour: "black", ...patch });

test("a new callout: arrow tip at the first click, box centred on the second, Black, waiting for its text", () => {
  const c = C.newCallout({ id: "c9", tip: { x: 300, y: 200 }, at: { x: 500, y: 100 }, bounds: BOUNDS });
  assert.equal(c.kind, "callout");
  assert.equal(c.colour, "black");
  assert.equal(c.text, "");
  assert.deepEqual([c.anchorX, c.anchorY], [300, 200]);
  assert.deepEqual([c.x + c.w / 2, c.y + c.h / 2], [500, 100]);
  // Kept on the drawing area.
  const edge = C.newCallout({ id: "c8", tip: { x: 50, y: 50 }, at: { x: 990, y: 5 }, bounds: BOUNDS });
  assert.ok(edge.x >= 0 && edge.x + edge.w <= BOUNDS.w && edge.y >= 0);
  // Clicked on the tip itself: the box moves clear of it, so the arrow shows.
  const onTip = C.newCallout({ id: "c7", tip: { x: 500, y: 400 }, at: { x: 500, y: 400 }, colour: "red", bounds: BOUNDS });
  assert.equal(onTip.colour, "red");
  assert.ok(C.calloutShapes(onTip).head, "an arrow to the tip");
});

test("the arrow runs straight from the edge of the box to the tip, with its head on the tip", () => {
  const s = C.calloutShapes(callout());
  assert.deepEqual(s.head[0], [400, 300]);
  // The arrow leaves the box on its edge (bottom-right side here).
  const { x1, y1 } = s.leader;
  const onEdge = (Math.abs(x1 - 250) < 0.01 && y1 >= 100 && y1 <= 125) || (Math.abs(y1 - 125) < 0.01 && x1 >= 100 && x1 <= 250);
  assert.ok(onEdge, `starts on the box edge (${x1}, ${y1})`);
  // Straight: start, line end and tip in one line.
  const [tx, ty] = s.head[0];
  const cross = (s.leader.x2 - x1) * (ty - y1) - (s.leader.y2 - y1) * (tx - x1);
  const lens = Math.hypot(s.leader.x2 - x1, s.leader.y2 - y1) * Math.hypot(tx - x1, ty - y1);
  assert.ok(Math.abs(cross) / lens < 1e-3, "straight");
  // A tip inside the box: no arrow.
  const inside = C.calloutShapes(callout({ anchorX: 150, anchorY: 110 }));
  assert.equal(inside.leader, null);
  assert.equal(inside.head, null);
});

test("the box: dashed, rounded, white, its text inside it and never cut off", () => {
  const long = callout({ text: "Check height with client before first fix, socket at 450 to centre", w: 120 });
  const b = C.calloutBox(long);
  assert.ok(b.lines.length > 1, "wrapped onto more lines");
  for (const l of b.lines) assert.ok(C.textWidth(l) <= long.w - 2 * C.CALLOUT.pad + 1e-9, `"${l}" fits`);
  assert.ok(b.h >= b.lines.length * C.CALLOUT.line, "the box grows to hold the text");
  // A word longer than the box is broken, not left sticking out.
  const word = C.calloutBox(callout({ text: "Supercalifragilisticexpialidocious", w: 60 }));
  for (const l of word.lines) assert.ok(C.textWidth(l) <= 60 - 2 * C.CALLOUT.pad + 1e-9);
  // Its own line breaks are kept.
  assert.deepEqual(C.wrapCalloutText("Switch\nhere", 200), ["Switch", "here"]);
  assert.deepEqual(C.wrapCalloutText("   ", 200), []);
  const s = C.calloutShapes(callout());
  assert.equal(s.box.r, 6);
  assert.deepEqual(C.CALLOUT.dash, [5, 3]);
  const mark = src("components/CalloutMark.jsx");
  assert.match(mark, /fill="#ffffff" stroke=\{s\.hex\} strokeWidth=\{CALLOUT\.stroke\} strokeDasharray=\{CALLOUT\.dash\.join\(" "\)\}/);
});

test("Black, Teal or Red only, Black to start; a black-and-white drawing draws them black", () => {
  assert.deepEqual(C.CALLOUT_COLOURS.map((c) => c.label), ["Black", "Teal", "Red"]);
  assert.equal(C.DEFAULT_CALLOUT_COLOUR, "black");
  assert.equal(C.calloutShapes(callout({ colour: "red" })).hex, "#dc2626");
  assert.equal(C.calloutShapes(callout({ colour: "teal" })).hex, "#22808F");
  assert.equal(C.calloutShapes(callout({ colour: "purple" })).hex, "#0a0a0a");
  assert.equal(C.calloutShapes(callout({ colour: "red" }), "mono").hex, "#0a0a0a");
  assert.equal(C.setCalloutColour(callout(), "pink").colour, "black");
});

test("editing: move the box (the tip stays), move the tip, resize, all kept on the drawing", () => {
  const c = callout();
  const moved = C.moveCalloutBox(c, 300, 50, BOUNDS);
  assert.deepEqual([moved.x, moved.y, moved.anchorX, moved.anchorY], [300, 50, 400, 300]);
  const off = C.moveCalloutBox(c, -50, 9999, BOUNDS);
  assert.equal(off.x, 0);
  assert.ok(off.y + C.calloutBox(off).h <= BOUNDS.h);
  const tip = C.moveCalloutTip(c, { x: 1200, y: -5 }, BOUNDS);
  assert.deepEqual([tip.anchorX, tip.anchorY], [1000, 0]);
  const big = C.resizeCallout(c, { x: 400, y: 200 }, BOUNDS);
  assert.deepEqual([big.x, big.y, big.w, big.h], [100, 100, 300, 100]);
  const tiny = C.resizeCallout(c, { x: 101, y: 101 }, BOUNDS);
  assert.deepEqual([tiny.w, tiny.h], [C.CALLOUT.minW, C.CALLOUT.minH]);
  // Its text is never cut off, however short it was sized.
  const words = C.resizeCallout(callout({ text: "One two three four five six seven eight nine ten" }), { x: 170, y: 110 }, BOUNDS);
  assert.ok(C.calloutBox(words).h > words.h);
  assert.equal(C.setCalloutText(c, "x".repeat(400)).text.length, C.CALLOUT.maxText);
});

test("callouts are not counted in the quote", () => {
  const sheet = (annotations) => ({ placed: [{ id: "p1", symbolId: "sock_dso_ll", x: 10, y: 10 }, { id: "p2", symbolId: "sw_light", x: 50, y: 10 }], wires: [], annotations });
  const project = (annotations) => ({ meta: { projectName: "Plot 2" }, sheets: [sheet(annotations)] });
  // (Line ids are made up fresh each time, so they're left out of the comparison.)
  const noIds = (o) => JSON.parse(JSON.stringify(o, (k, v) => (k === "id" ? undefined : v)));
  const without = BOQ.buildInitialBoq(project([]), {}, () => null, null, {});
  const withCallouts = BOQ.buildInitialBoq(project([callout(), callout({ id: "c2", text: "Switch here" })]), {}, () => null, null, {});
  assert.deepEqual(noIds(withCallouts), noIds(without));
  const again = BOQ.reconcileBoq(without, project([callout()]), () => null, null, {});
  assert.deepEqual(noIds(BOQ.reconcileBoq(without, project([]), () => null, null, {})), noIds(again));
  // Nothing in the quote reads the notes list.
  for (const f of ["lib/boqTemplate.js", "lib/boqOutputs.js", "lib/quoteFamilies.js", "lib/quoteSections.js"]) {
    assert.doesNotMatch(src(f), /annotations|callout/i, f);
  }
});

test("the PDF draws the same shapes as vector, on the sheet's spot, with text the font can write", () => {
  const calls = [];
  const page = {
    drawSvgPath: (d, o) => calls.push({ kind: "path", d, o }),
    drawText: (t, o) => calls.push({ kind: "text", t, o }),
  };
  const rgb = (r, g, b) => ({ r, g, b });
  const DRAW = { x: 200, y: 50, w: 1000, h: 700 };
  const sx = 0.75, sy = 0.74, PAGE_H = 841.89;
  const charset = new Set([..."Check by ladder"].map((ch) => ch.codePointAt(0)));
  C.drawCalloutPdf(page, callout({ text: "Check → ladder", colour: "red" }), { DRAW, sx, sy, PAGE_H, colourMode: "colour", font: "F", charset }, { rgb });
  const [line, head, box, text] = calls;
  const s = C.calloutShapes(callout({ text: "Check → ladder" }));
  assert.equal(line.kind, "path");
  assert.ok(line.d.startsWith(`M ${Math.round((DRAW.x + s.leader.x1) * sx * 100) / 100} `));
  assert.equal(line.o.y, PAGE_H);
  assert.ok(head.o.color && !head.o.borderColor, "a filled arrowhead");
  assert.deepEqual(box.o.borderDashArray, [5 * sx, 3 * sx]);
  assert.deepEqual(box.o.color, { r: 1, g: 1, b: 1 });
  assert.equal(box.o.borderColor.r.toFixed(3), (0xdc / 255).toFixed(3));
  assert.equal(text.kind, "text");
  assert.equal(text.t, "Check ? ladder", "a character the font can't write prints as ?, not a failed export");
  assert.equal(text.o.size, C.CALLOUT.font * sx);
  assert.equal(text.o.x, Math.round((DRAW.x + s.lines[0].x) * sx * 100) / 100);
  assert.equal(text.o.y, Math.round((PAGE_H - Math.round((DRAW.y + s.lines[0].y) * sy * 100) / 100) * 100) / 100);
});

test("the editor, the print sheet and the PDF all draw callouts; the older notes draw as before", () => {
  const sp = src("components/SheetParts.jsx");
  // The notes skip callouts, in the editor and the print sheet (two places each).
  assert.equal((sp.match(/annotations\.filter\(isNote\)\.map\(a => \{/g) || []).length, 4);
  assert.doesNotMatch(sp, /\{annotations\.map\(a => \{/);
  // Callouts: drawn by the same component in the editor and the print sheet.
  assert.equal((sp.match(/annotations\.filter\(isCallout\)\.map\(c =>/g) || []).length, 2);
  assert.match(sp, /\{annotations\.filter\(isCallout\)\.map\(c => <CalloutMark key=\{c\.id\} c=\{c\} colourMode=\{colourMode\}\/>\)\}\n {6}<\/svg>/);
  // PDF: hidden from the page picture and drawn after the symbols, inside the
  // drawing area, only on a sheet that has callouts.
  const pdf = sp.slice(sp.indexOf("const downloadPDF = async"), sp.indexOf("const downloadBackup"));
  assert.match(pdf, /const callouts = \(\(sheets\[i\] && sheets\[i\]\.annotations\) \|\| \[\]\)\.filter\(isCallout\);\n\s+if \(callouts\.length\) \{\n\s+for \(const cEl of el\.querySelectorAll\("\[data-callout\]"\)\)/);
  assert.ok(pdf.indexOf("drawCalloutPdf(page") > pdf.indexOf("drawSymbol(page, job"), "callouts after the symbols");
  assert.match(pdf, /if \(callouts\.length\) \{\n\s+const charset = new Set\(fontBold\.getCharacterSet\(\)\);\n\s+page\.pushOperators\(pushGraphicsState\(\), rectangle\(/);
  // The editor's handles and the box being placed are never in the print sheet.
  const statik = sp.slice(sp.indexOf("function DrawingAreaStatic"), sp.indexOf("/* The print sheet."));
  assert.doesNotMatch(statik, /CalloutEditorMarks|placeholder/);
});

test("the Callout tool: on the toolbar, a tap for the spot and a tap for the box, then back to Select", () => {
  const sp = src("components/SheetParts.jsx");
  assert.match(sp, /callout: \{ icon: MessageSquareDashed, label: "Callout", hint: "C"/);
  const ed = src("components/ElectricalPlanTool.jsx");
  assert.match(ed, /tools=\{readOnly \? \["select", "wire", "duct"\] : \["select", "wire", "duct", "callout", "zone", "several"\]\}/);
  // Taps work as Stamp's do: on the plan or on a symbol, a drag still pans,
  // a pinch still zooms.
  assert.match(ed, /const tapping = \(tool === "stamp" \|\| tool === "callout" \|\| tool === "zone" \|\| drawingLine\)/);
  assert.match(ed, /if \(tool === "stamp"\) stampAt\(tap\.at\);\n\s+else if \(tool === "callout"\) calloutTap\(tap\.at\);/);
  assert.match(ed, /const onItemMouseDown = \(e, item\) => \{\n\s+if \(tool === "pan" \|\| spacePressed\) return;\n\s+if \(tool === "callout" \|\| tool === "zone"\) return;/);
  // The second tap places it, selects it, and the tool goes back to Select.
  const tap = ed.slice(ed.indexOf("const calloutTap = (at) =>"), ed.indexOf("const onCalloutText"));
  assert.match(tap, /snapshot\(\);[\s\S]*setSelectedAnnoId\(c\.id\);\n\s+setTool\("select"\);/);
  // Undo, saving and floors: callouts live in the sheet's notes list.
  assert.match(ed, /annotations: \[\.\.\.\(s\.annotations \|\| \[\]\), c\]/);
  // (A wall view adds its own "wall" settings: tests/wall-view.test.mjs.)
  assert.match(ed, /const DRAW_FIELDS = \["bgImage", "placed", "furniture", "walls", "wires", "annotations", "notes"(, "wall")?\];/);
  assert.match(ed, /setHistory\(h => \[\.\.\.h\.slice\(-49\), \{ placed, wires, annotations, furniture, walls(, \.\.\.\(activeWall \? \{ wall: activeWall \} : \{\}\))? \}\]\);/);
});
