// Wall view, batch 1 (9 Dec 2026): a sheet with one wall drawn to scale,
// printing with its own scale. Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";

// lib/ imports with "@/" (the app's path alias): resolve it to the project.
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
const W = await import(ROOT + "lib/wallView.js");
const { SHEET, PAPER_MM, DRAW } = await import(ROOT + "lib/cad/sheet.js");

const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const EPT = src("components/ElectricalPlanTool.jsx");
const SP = src("components/SheetParts.jsx");
const WV = src("components/WallView.jsx");
const LIB = src("lib/wallView.js");
const MH = src("components/TitleBlockMasthead.jsx");
const PX = SHEET.width / PAPER_MM.w; // sheet units per paper mm
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} ≈ ${b}`);

// ---- The wall's settings ----------------------------------------------------
test("a wall's settings are tidied: whole mm within limits, a known scale or Auto, grid on unless off", () => {
  assert.deepEqual(W.cleanWall({ length: 4200.4, height: "2700", scale: 20 }), { length: 4200, height: 2700, scale: 20, grid: true });
  assert.deepEqual(W.cleanWall({}), { length: W.WALL_DEFAULT.length, height: W.WALL_DEFAULT.height, scale: "auto", grid: true });
  assert.deepEqual(W.cleanWall({ length: 10, height: 99999, scale: 30, grid: false }), { length: 500, height: 10000, scale: "auto", grid: false });
  assert.equal(W.cleanWall({ length: "abc" }).length, W.WALL_DEFAULT.length);
  assert.ok(W.isWallSheet({ kind: "wall", wall: { length: 4000, height: 2400 } }));
  assert.ok(!W.isWallSheet({ kind: "wall" }) && !W.isWallSheet({ name: "Ground floor" }) && !W.isWallSheet(null));
});

test("Auto picks the largest scale the wall fits A3 at, and every allowed wall fits one", () => {
  assert.equal(W.autoWallScale({ length: 4200, height: 2700 }), 20);
  assert.equal(W.autoWallScale({ length: 6000, height: 2700 }), 25);
  assert.equal(W.autoWallScale({ length: 8000, height: 2700 }), 50);
  assert.equal(W.autoWallScale({ length: 1500, height: 1200 }), 10);
  assert.equal(W.autoWallScale({ length: 20000, height: 3000 }), 100);
  for (const length of W.WALL_LIMITS.length) for (const height of W.WALL_LIMITS.height) {
    assert.ok(W.WALL_SCALES.some((s) => W.wallFits({ length, height }, s)), `${length} x ${height}`);
  }
});

test("a picked scale is used while the wall fits at it; otherwise Auto's", () => {
  assert.equal(W.wallScaleOf({ length: 4200, height: 2700, scale: 50 }), 50);
  assert.equal(W.wallScaleOf({ length: 4200, height: 2700, scale: 10 }), 20); // too big at 1:10
  assert.equal(W.wallScaleLabel({ length: 4200, height: 2700 }), "1:20 @ A3");
  assert.equal(W.wallScaleLabel({ length: 4200, height: 2700, scale: 25 }), "1:25 @ A3");
});

// ---- Drawn to scale ---------------------------------------------------------
test("the wall is drawn true to scale, centred in the drawing area, with room round it", () => {
  for (const wall of [{ length: 4200, height: 2700 }, { length: 6000, height: 2400 }, { length: 1500, height: 1200 }, { length: 40000, height: 10000 }]) {
    const L = W.wallLayout(wall);
    near(L.k, PX / L.scale);
    // 1,000 mm of wall is 1,000 / scale mm of paper.
    near((W.wallToDraw(L, 1000, 0).x - L.x0) / PX, 1000 / L.scale);
    near(L.x1 - L.x0, wall.length * L.k);
    near(L.yF - L.yC, wall.height * L.k);
    assert.ok(L.x0 - W.WALL_ROOM.left * PX >= -1e-6 && L.x1 + W.WALL_ROOM.right * PX <= DRAW.w + 1e-6, "inside, across");
    assert.ok(L.yC - W.WALL_ROOM.top * PX >= -1e-6 && L.yF + W.WALL_ROOM.bottom * PX <= DRAW.h + 1e-6, "inside, up and down");
    const p = W.wallToDraw(L, 1234, 567), q = W.drawToWall(L, p.x, p.y);
    near(q.along, 1234, 1e-9); near(q.up, 567, 1e-9);
  }
  // 4.2 m x 2.7 m at 1:20 is 210 x 135 mm on the paper.
  const L = W.wallLayout({ length: 4200, height: 2700 });
  near((L.x1 - L.x0) / PX, 210); near((L.yF - L.yC) / PX, 135);
});

test("what's drawn: the ends, a dashed ceiling, the floor and its hatching, the grid, L and R, and a heading", () => {
  const P = W.wallDrawing({ length: 4200, height: 2700 }, "Wall A — Plant room");
  const L = W.wallLayout({ length: 4200, height: 2700 });
  const texts = P.filter((p) => p.t === "text").map((p) => p.text);
  assert.ok(texts.includes("WALL A — PLANT ROOM"));
  assert.ok(texts.includes("Wall view · 4,200 × 2,700 mm · 1:20"));
  for (const t of ["L", "R", "CEILING", "FLOOR"]) assert.ok(texts.includes(t), t);
  const lines = P.filter((p) => p.t === "line");
  assert.ok(lines.some((l) => l.dash && l.y1 === L.yC && l.y2 === L.yC), "dashed ceiling");
  assert.ok(lines.some((l) => l.x1 === L.x0 && l.x2 === L.x0 && l.y1 === L.yC && l.y2 === L.yF), "left end");
  assert.ok(lines.some((l) => l.x1 === L.x1 && l.x2 === L.x1), "right end");
  assert.ok(lines.some((l) => l.y1 === L.yF && l.y2 === L.yF && l.w > 2), "heavy floor line");
  const grid = lines.filter((l) => l.c === W.WALL_GRID);
  assert.equal(grid.length, 8 + 5); // every 500 mm: 500 ... 4,000 along, 500 ... 2,500 up
  assert.equal(W.wallDrawing({ length: 4200, height: 2700, grid: false }).filter((l) => l.c === W.WALL_GRID).length, 0);
  // At 1:100 and smaller the grid is every 1,000 mm.
  assert.equal(W.wallDrawing({ length: 20000, height: 3000 }).filter((l) => l.c === W.WALL_GRID).length, 19 + 2);
  // The hatching stays in its band under the floor.
  const hatch = lines.filter((l) => l.c === "#8A94A0");
  assert.ok(hatch.length > 20);
  for (const h of hatch) for (const y of [h.y1, h.y2]) assert.ok(y >= L.yF - 1e-6 && y <= L.yF + 3.5 * PX + 1e-6);
  // Everything is inside the drawing area.
  for (const p of P) {
    const xs = p.t === "line" ? [p.x1, p.x2] : [p.x], ys = p.t === "line" ? [p.y1, p.y2] : [p.y];
    for (const x of xs) assert.ok(x >= 0 && x <= DRAW.w, `x ${x}`);
    for (const y of ys) assert.ok(y >= 0 && y <= DRAW.h, `y ${y}`);
  }
  // No name: a plain heading.
  assert.ok(W.wallDrawing({ length: 4200, height: 2700 }, "").some((p) => p.text === "WALL VIEW"));
});

// ---- Changing the wall moves nothing off its spot ---------------------------
test("a new size or scale keeps everything on the same spot of the wall; symbols keep their size", () => {
  const oldWall = { length: 4200, height: 2700 }, newWall = { length: 6000, height: 2400, scale: 50 };
  const A = W.wallLayout(oldWall), B = W.wallLayout(newWall);
  const at = (L, a, u) => W.wallToDraw(L, a, u);
  const s0 = at(A, 1000, 1200), n0 = at(A, 2000, 300), z0 = at(A, 3000, 1500), f0 = at(A, 500, 2000);
  const sheet = {
    placed: [{ id: "p1", symbolId: "so_twin", x: s0.x, y: s0.y, scale: 1.2, rotation: 90 }],
    annotations: [{ id: "n1", x: n0.x, y: n0.y, anchorX: s0.x, anchorY: s0.y, text: "note" },
                  { id: "z1", kind: "zone", points: [z0, at(A, 3500, 1500), at(A, 3500, 2000)] }],
    wires: [{ id: "w1", pts: [{ id: "p1" }, f0] }],
    furniture: [], walls: [],
  };
  const { sheet: s, outside } = W.remapWallSheet(sheet, oldWall, newWall);
  assert.equal(outside, 0);
  const back = (p) => W.drawToWall(B, p.x, p.y);
  const p = back(s.placed[0]);
  near(p.along, 1000, 1e-6); near(p.up, 1200, 1e-6);
  assert.equal(s.placed[0].scale, 1.2); assert.equal(s.placed[0].rotation, 90);
  const n = back(s.annotations[0]); near(n.along, 2000, 1e-6); near(n.up, 300, 1e-6);
  const a = W.drawToWall(B, s.annotations[0].anchorX, s.annotations[0].anchorY); near(a.along, 1000, 1e-6); near(a.up, 1200, 1e-6);
  const z = back(s.annotations[1].points[0]); near(z.along, 3000, 1e-6); near(z.up, 1500, 1e-6);
  assert.deepEqual(s.wires[0].pts[0], { id: "p1" });
  const f = back(s.wires[0].pts[1]); near(f.along, 500, 1e-6); near(f.up, 2000, 1e-6);
  // Nothing changed: the same sheet back.
  assert.equal(W.remapWallSheet(sheet, oldWall, { ...oldWall }).sheet, sheet);
});

test("an item pushed past the drawing area's edge is counted, kept on its spot, and said so", () => {
  const small = { length: 4000, height: 2400, scale: 50 }, big = { length: 4000, height: 2400, scale: 20 };
  const r = W.remapWallSheet({ placed: [{ id: "p", x: DRAW.w - 10, y: DRAW.h / 2 }] }, small, big);
  assert.equal(r.outside, 1);
  assert.ok(r.sheet.placed[0].x > DRAW.w);
  // Back to 1:50: back where it was.
  const back = W.remapWallSheet(r.sheet, big, small);
  near(back.sheet.placed[0].x, DRAW.w - 10, 1e-6);
  assert.equal(back.outside, 0);
  assert.match(W.wallOutsideNote(1), /^1 item is now off the edge of the sheet. It keeps its place on the wall/);
  assert.match(W.wallOutsideNote(3), /^3 items are now off the edge/);
});

test("new wall views are named Wall A, Wall B ... skipping names in use", () => {
  assert.equal(W.nextWallName([{ name: "Ground floor" }]), "Wall A");
  assert.equal(W.nextWallName([{ name: "Ground floor" }, { name: "wall a" }, { name: "Wall B" }]), "Wall C");
  assert.equal(W.nextWallName([{ name: "Wall A — Plant room" }, { name: "Wall B: boiler" }]), "Wall C");
  assert.equal(W.nextWallName([{ name: "Wallace" }, { name: "Wall Alpha" }]), "Wall A");
  assert.deepEqual(W.wallSheetFields({ length: 4200, height: 2700 }), { kind: "wall", wall: { length: 4200, height: 2700, scale: "auto", grid: true } });
});

// ---- In the app -------------------------------------------------------------
test("a wall view's fields survive loading, and floors gain none", () => {
  const norm = EPT.slice(EPT.indexOf("function normaliseProject"), EPT.indexOf("// Legacy flat project"));
  assert.match(norm, /\.\.\.\(isWallSheet\(s\) \? wallSheetFields\(s\.wall\) : \{\}\)/);
  assert.match(EPT, /const DRAW_FIELDS = \[[^\]]*"wall"\]/);
  // Undo steps carry the wall only on a wall view.
  assert.match(EPT, /\.\.\.\(activeWall \? \{ wall: activeWall \} : \{\}\)/);
  assert.match(EPT, /const wallStep = activeWall \? \{ wall: activeWall \} : \{\};/);
});

test("+ Add offers Floor or Wall view; the dialog asks for the name, length, height, scale and grid", () => {
  assert.match(SP, /onAddWall = null/);
  assert.match(SP, /<div className="text-\[12\.5px\] font-semibold">Floor<\/div>/);
  assert.match(SP, /<div className="text-\[12\.5px\] font-semibold">Wall view<\/div>/);
  assert.match(EPT, /onAddWall=\{\(\) => setAddWallOpen\(true\)\}/);
  assert.match(EPT, /<AddWallDialog defaultName=\{nextWallName\(sheets\)\} onAdd=\{addWallSheet\}/);
  for (const id of ["wall-name", "wall-length", "wall-height"]) assert.ok(WV.includes(`id="${id}"`), id);
  assert.match(WV, /role="radiogroup" aria-label="Scale"/);
  assert.match(WV, /Faint grid on the wall/);
  assert.match(WV, /Add wall view<\/button>/);
});

test("the wall is drawn on screen, on the print page and as vector in the PDF", () => {
  assert.match(SP, /\{wall && <WallBackdrop wall=\{wall\} name=\{wallName\} \/>\}/);
  assert.equal(SP.split("<WallBackdrop").length - 1, 2); // editor and print
  assert.match(SP, /drawWallPdf\(page, wallSheet\.wall, wallSheet\.name/);
  assert.match(SP, /const planDrawn = vectorOK \|\| rasterOK \|\| wallDrawn;/);
  assert.match(SP, /el\.querySelectorAll\("\[data-wall-view\]"\)/);
  assert.match(WV, /data-wall-view=""/);
});

test("a wall view prints with its own scale; floors keep the drawing's", () => {
  assert.match(SP, /\.\.\.\(isWallSheet\(s\) \? \{ scale: wallScaleLabel\(s\.wall\) \} : \{\}\)/);
  assert.match(EPT, /\.\.\.\(activeWall \? \{ scale: wallScaleLabel\(activeWall\), scaleFixed: true \} : \{\}\)/);
  assert.match(MH, /editable && meta\.scaleFixed/);
  // The scale bar shows the wall's scale.
  assert.match(SP, /<ScaleBar bg=\{bgImage\} scale=\{wall \? wallScaleOf\(wall\) : null\} \/>/);
});

test("a wall view's settings are in the Inspector, and changing them is one undo step that moves nothing off the wall", () => {
  assert.match(SP, /\{wall && <WallSettings wall=\{wall\} onChange=\{onWallChange\} \/>\}/);
  assert.match(EPT, /onWallChange=\{readOnly \? null : changeWall\}/);
  const fn = EPT.slice(EPT.indexOf("const changeWall = (next) =>"), EPT.indexOf("};", EPT.indexOf("const changeWall = (next) =>")));
  assert.match(fn, /snapshot\(\);/);
  assert.match(fn, /remapWallSheet\(activeSheet, old, w\)/);
});

test("no plan goes on a wall view: Import, a dropped file and the Floor plan button", () => {
  assert.match(EPT, /onImport=\{\(\) => \(activeWall \? window\.alert\(WALL_NO_PLAN\) : fileInputRef\.current\.click\(\)\)\}/);
  assert.match(EPT, /if \(isWallSheet\(activeSheet\)\) \{ window\.alert\(WALL_NO_PLAN\); return; \}/);
  assert.match(EPT, /lead=\{activeWall \? null : \{ label: "Floor plan"/);
});

test("wording: wall view and wall layout, indicative positions - never design, compliance or clearances", () => {
  const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
  for (const [name, s] of [["components/WallView.jsx", WV], ["lib/wallView.js", LIB]]) {
    assert.doesNotMatch(strip(s), /design|complian|meets regs|regulation|clearance|safe zone/i, name);
  }
  const note = EPT.match(/const WALL_NO_PLAN = "([^"]+)"/)[1];
  assert.doesNotMatch(note, /design|complian/i);
  assert.match(WV, /Indicative positions only\./);
});
