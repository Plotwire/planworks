// Sketch a plan: dimensions can be picked, moved, deleted and hidden (9 Dec
// 2026). Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import * as D from "../lib/cad/dims.js";

// lib/cad imports with "@/" (the app's path alias): resolve it to the project.
const ROOT = new URL("../", import.meta.url).href;
register("data:text/javascript," + encodeURIComponent(`
const ROOT = ${JSON.stringify(ROOT)};
export async function resolve(spec, ctx, next) {
  if (spec.startsWith("@/")) {
    let u = ROOT + spec.slice(2);
    if (!/\\.(m?js|jsx|json)$/.test(u)) u += ".js";
    return next(u, ctx);
  }
  return next(spec, ctx);
}`));
const { SAMPLE_PLAN } = await import(ROOT + "lib/cad/plan.js");
const IMG = await import(ROOT + "lib/cad/sketchToImage.js");
const OLD_IMG = await import(ROOT + "tests/fixtures/sketchToImage-51e09ae.js"); // master before this change
const { planSheetFrame, scalePrefOf } = await import(ROOT + "lib/cad/planScale.js");

const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const SK = src("components/cad/CadSketch.jsx");
const between = (s, a, b) => { const i = s.indexOf(a); assert.ok(i >= 0, a); const j = s.indexOf(b, i + a.length); return s.slice(i, j < 0 ? undefined : j); };

const top = { id: "a", x1: 0, y1: 1000, x2: 4000, y2: 1000, side: "top", off: 700 };
const left = { id: "b", x1: 0, y1: 0, x2: 0, y2: 3000, side: "left", off: 700 };

// ---- Picking ---------------------------------------------------------------
test("a dimension is picked on its line, its figure and its leader lines, not just the thin line", () => {
  const L = D.dimLayout(top);
  assert.equal(L.at, 300); // 700 above the points
  assert.deepEqual([L.a, L.b], [{ x: 0, y: 300 }, { x: 4000, y: 300 }]);
  // Within the tolerance of the line (and out past its ticks).
  assert.equal(D.dimHit(top, 2000, 300 + 40, 50).part, "line");
  assert.equal(D.dimHit(top, -100, 300, 50).part, "line");
  // Anywhere on the figure "4,000" (centred over the middle, above the line).
  assert.equal(D.dimHit(top, 2000 + 250, 300 - 160, 10).part, "text");
  assert.equal(D.dimHit(top, 2000 + 330, 300 - 160, 10), null); // past its end
  // A leader line, from the point up past the line.
  assert.equal(D.dimHit(top, 0, 700, 30).part, "ext");
  // Too far from all of it.
  assert.equal(D.dimHit(top, 2000, 700, 50), null);
  // Upright ones the same, the figure reading up on the left of the line.
  assert.equal(D.dimLayout(left).at, -700);
  assert.equal(D.dimHit(left, -700 - 30, 500, 50).part, "line");
  assert.equal(D.dimHit(left, -700 - 160, 1500 + 250, 10).part, "text");
  // The line and figure win over a leader line; then the nearest.
  const other = { ...top, id: "c", y1: 0, y2: 0, side: "top", off: 0 }; // its line runs along y = 0
  assert.equal(D.dimAt([top, other], 0, 300, 60).id, "a");
  assert.equal(D.dimAt([top, other], 2000, 10, 60).id, "c");
  assert.equal(D.dimAt([top, other], 2000, 2000, 60), null);
});

test("in the sketch, Select picks a dimension: a band wide enough for a finger, after openings and labels, before stairs and walls", () => {
  assert.match(SK, /const DIM_PICK_PX = TOUCH \? 18 : 10;/);
  const pick = between(SK, "const pickAt = (m, raw, selId = null) => {", "\n  };");
  assert.match(pick, /if \(!op && ri < 0 && dimsShown\(m\) && \(m\.dims \|\| \[\]\)\.length\) \{\n\s+const dh = dimAt\(m\.dims, raw\.x, raw\.y, DIM_PICK_PX \/ viewRef\.current\.s\);/);
  // A leader line only where no stairs or wall is under the pointer.
  assert.match(pick, /dh\.part !== "ext" \|\| \(!st && !\(layers\.walls && hitTest\(m\.walls, raw\.x, raw\.y\)\)\)/);
  assert.match(pick, /return \{ end: null, op, ri, si: !di && st \? st\.id : null, di \};/);
  // A click selects it; a press and drag moves it; the pointer shows it can be.
  assert.match(SK, /si \? \{ kind: "stair", id: si \} : di \? \{ kind: "dim", id: di \} : hitTest\(model\.walls, raw\.x, raw\.y\)/);
  assert.match(SK, /hov = !!pk && \(!!pk\.end \|\| pk\.ri >= 0 \|\| !!pk\.si \|\| !!pk\.di\)/);
  // Shown selected.
  assert.match(SK, /<DimNode key=\{d\.id\} d=\{d\} selected=\{!!sel && sel\.kind === "dim" && sel\.id === d\.id\} \/>/);
});

// ---- Deleting ----------------------------------------------------------------
test("a selected dimension is deleted with Delete / Backspace or the inspector's button, as one undo step", () => {
  const del = between(SK, "const deleteSel = () => {", "\n  };");
  assert.match(del, /change\(\(m\) => \{/); // change(): one undo step
  assert.match(del, /if \(sel\.kind === "dim"\) return \{ \.\.\.m, dims: m\.dims\.filter\(\(x\) => x\.id !== sel\.id\) \};/);
  assert.match(SK, /else if \(e\.key === "Delete" \|\| e\.key === "Backspace"\) \{ deleteSel\(\); \}/);
  const insp = between(SK, ") : selDim ? (", ") : selRoom ? (");
  assert.match(insp, /<PanelAction danger onClick=\{deleteSel\} className="w-full mt-5"><Trash2 size=\{14\} \/> Delete dimension<\/PanelAction>/);
  // On touch the status bar says where Delete is.
  assert.match(SK, /sel\.kind === "dim" \? "Drag it away from the wall"/);
});

// ---- Moving ------------------------------------------------------------------
test("dragging moves the line nearer or further off; past the points it goes over to the other side", () => {
  assert.deepEqual(D.moveDimLine(top, -500), { ...top, off: 1500 });           // further up
  assert.deepEqual(D.moveDimLine(top, 900), { ...top, off: 100 });             // nearer
  assert.deepEqual(D.moveDimLine(top, 1000), { ...top, off: 0 });               // on the points
  assert.deepEqual(D.moveDimLine(top, 1800), { ...top, side: "bottom", off: 800 }); // over to the other side
  assert.deepEqual(D.moveDimLine(left, 600), { ...left, side: "right", off: 600 });
  assert.deepEqual(D.moveDimLine(top, -523, 100), { ...top, off: 1500 });     // Snap to grid
  assert.deepEqual(D.moveDimLine(top, -523), { ...top, off: 1523 });
  assert.equal(D.moveDimLine(top, 300), top);                                    // no move: the same object
  // Sloped points: the distance is from the nearer one, never below 0.
  const slope = { id: "s", x1: 0, y1: 0, x2: 3000, y2: 400, side: "top", off: 500 };
  assert.deepEqual(D.moveDimLine(slope, 100), { ...slope, off: 0 });
  assert.deepEqual(D.flipDim(top), { ...top, side: "bottom" });
  assert.deepEqual(D.flipDim({ ...left, side: "right" }), left);
  assert.deepEqual(D.setDimOff(top, "1200.4"), { ...top, off: 1200 });
  assert.deepEqual(D.setDimOff(top, -50), { ...top, off: 0 });
  // An old dimension with no distance saved counts as 0.
  assert.equal(D.dimLayout({ ...top, off: undefined }).at, 1000);
});

test("in the sketch, a dimension drags square to what it measures (grabbed anywhere), with Snap to grid, one undo step", () => {
  const arm = between(SK, "const armDrag = (e, raw) => {", "\n  };");
  assert.match(arm, /\} else if \(di\) \{[\s\S]*?if \(src\) d = \{ kind: "dim", id: di, src, at0: dimLayout\(src\)\.at \};/);
  const move = between(SK, "const dragMove = (e) => {", "\n  // Back to the pre-drag model");
  assert.match(move, /const delta = dimLayout\(d\.src\)\.horiz \? raw\.y - d\.w0\.y : raw\.x - d\.w0\.x;\n\s+const moved = moveDimLine\(d\.src, d\.at0 \+ delta, flags\.gridSnap \? settings\.grid : 0\);/);
  assert.match(move, /d\.kind === "stair" \|\| d\.kind === "dim" \? \{ kind: d\.kind, id: d\.id \}/);
  // The drag is one undo step like any other (endDrag pushes the pre-drag model).
  assert.match(SK, /if \(modelRef\.current !== d\.base\) \{ pushPast\(d\.base\); setHistVer\(\(v\) => v \+ 1\); \}/);
  // The inspector: its length, the distance off the points, Flip side, Hide all.
  const insp = between(SK, ") : selDim ? (", ") : selRoom ? (");
  assert.match(insp, /<MmField label="Off the points" value=\{selDim\.off \|\| 0\} min=\{0\} max=\{20000\} onCommit=\{\(v\) => updDim\(\(d\) => setDimOff\(d, v\)\)\} \/>/);
  assert.match(insp, /onClick=\{\(\) => updDim\(flipDim\)\}/);
  assert.match(insp, /onClick=\{toggleDims\} className="w-full mt-2">Hide all dimensions/);
});

// ---- Show dimensions -----------------------------------------------------------
test("Show dimensions: saved with the sketch, older sketches show theirs, nothing is deleted", () => {
  const old = { walls: [], dims: [top, left] };
  assert.equal(D.dimsShown(old), true);
  const hidden = D.setDimsShown(old, false);
  assert.deepEqual(hidden, { ...old, hideDims: true });
  assert.equal(hidden.dims, old.dims);
  assert.equal(D.dimsShown(hidden), false);
  // Back on: exactly the sketch as it was (no flag left behind).
  assert.deepEqual(D.setDimsShown(hidden, true), old);
  assert.equal(D.setDimsShown(old, true), old);
});

test("the View menu and the Layers row are the same Show dimensions; placing one while hidden shows them again", () => {
  assert.match(SK, /<TbMenuItem icon=\{DimIcon\} label="Show dimensions" checked=\{dimsShown\(model\)\} onClick=\{toggleDims\}/);
  assert.match(SK, /const on = id === "dims" \? dimsShown\(model\) : layers\[id\];/);
  assert.match(SK, /if \(id === "dims"\) \{ toggleDims\(\); return; \}/);
  assert.doesNotMatch(SK, /layers\.dims/);
  const tog = between(SK, "const toggleDims = () => {", "\n  };");
  assert.match(tog, /change\(\(m\) => setDimsShown\(m, !dimsShown\(m\)\)\);/);
  assert.match(SK, /change\(\(m\) => setDimsShown\(\{ \.\.\.m, dims: m\.dims\.concat\(\[nd\]\) \}, true\)\);/);
  assert.match(SK, /if \(dimsShown\(model\)\) g\.push\(<g key="dims">/);
});

test("hidden dimensions are left off the plan sent to the drawing, and the plan doesn't move", () => {
  const m = { ...SAMPLE_PLAN, sheetOrigin: undefined };
  const frame = IMG.computeFrame(m);
  const shown = IMG.buildPlanSvg(m, frame, 2000, 1400, { scale: 100 });
  const hidden = IMG.buildPlanSvg(D.setDimsShown(m, false), frame, 2000, 1400, { scale: 100 });
  assert.ok(shown.includes(">4,050<") && shown.includes(">8,100<"));
  assert.ok(!hidden.includes(">4,050<") && !hidden.includes(">8,100<"));
  assert.ok(hidden.length < shown.length);
  // Everything else is the same.
  const strip = (s) => s.replace(/<line [^>]*stroke="#(2C3E50|C4564B)"[^>]*\/>|<text [^>]*fill="#(2C3E50|C4564B)"[^>]*>[^<]*<\/text>/g, "");
  assert.equal(strip(hidden), strip(shown));
  // Where the plan sits on the sheet and its scale don't change.
  for (const sk of [m, { ...m, sheetOrigin: { x: -2000, y: -2500 } }]) {
    const a = planSheetFrame(sk, { scalePref: scalePrefOf(sk) }), b = planSheetFrame(D.setDimsShown(sk, false), { scalePref: scalePrefOf(sk) });
    assert.deepEqual([b.frame, b.scale], [a.frame, a.scale]);
  }
  assert.deepEqual(IMG.computeFrame(D.setDimsShown(m, false)), frame);
});

test("a sketch that never hid its dimensions sends exactly the plan it did before", () => {
  const m = SAMPLE_PLAN;
  const frame = IMG.computeFrame(m);
  for (const scale of [50, 100, 200]) {
    assert.equal(IMG.buildPlanSvg(m, frame, 2400, 1700, { scale }), OLD_IMG.buildPlanSvg(m, frame, 2400, 1700, { scale }));
  }
  const moved = { ...m, dims: m.dims.map((d, i) => (i % 2 ? D.flipDim(d) : D.moveDimLine(d, D.dimLayout(d).at - 300))) };
  assert.equal(IMG.buildPlanSvg(moved, frame, 2400, 1700, { scale: 100 }), OLD_IMG.buildPlanSvg(moved, frame, 2400, 1700, { scale: 100 }));
});

test("the picking sizes match how a dimension is drawn on screen and on the plan", () => {
  const img = src("lib/cad/sketchToImage.js");
  assert.match(img, /const gap = 120, over = 160, tick = 130, fs = 185;/);
  assert.match(SK, /const gap = 120, over = 160, tick = 130, fs = 185, els = \[\];/);
  assert.deepEqual([D.DIM_GAP, D.DIM_OVER, D.DIM_TICK, D.DIM_FS, D.DIM_TEXT_OFF], [120, 160, 130, 185, 70]);
  assert.match(img, /text x="\$\{n\(\(d\.x1 \+ d\.x2\) \/ 2\)\}" y="\$\{n\(dy - 70\)\}"/);
});

test("no design or compliance wording", () => {
  const words = [src("lib/cad/dims.js"), between(SK, ") : selDim ? (", ") : selRoom ? (")].join("\n");
  assert.doesNotMatch(words, /\b(design|compliant|compliance|regulation|sizing)\b/i);
});
