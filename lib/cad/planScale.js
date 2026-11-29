/* ============================================================================
 * lib/cad/planScale.js - the sketch's plan on the A3 sheet, at a true scale.
 *
 * Pure functions only - no React, no DOM. The one place that decides where a
 * sketch goes on the electrical drawing: used by the sketch's drawing-area
 * outline and Scale control, all three ways a plan is sent (Back to drawing /
 * Use this plan, Update existing drawing, Create a new drawing) and the
 * editor's re-map of what is placed on the sheet.
 *
 *  - The plan is drawn at a standard scale (SCALES). Auto takes the largest
 *    (smallest 1:n), from 1:50 up (AUTO_MIN_SCALE), at which everything drawn
 *    fits the drawing area with MARGIN_MM of paper clear all round; or the
 *    scale picked in the sketch
 *    (model.sheetScale, saved only once one is picked: absent = Auto).
 *  - The export frame (plan mm) is the whole drawing area at that scale -
 *    exactly its shape - centred on the plan, so the image fills the area
 *    and prints true to scale. The title block's Scale says which (scaleLabel).
 *  - Sent again at the same scale with the plan still inside the frame it was
 *    last sent with (margin included): that frame is kept and nothing moves.
 *    Otherwise (scale changed, the plan outgrew it, or a plan sent before
 *    scales: a link with a frame and no scale) a new frame, and everything
 *    placed on that sheet moves with the plan (remapSheet), so each item
 *    stays on the same spot of it. Symbols keep their size and rotation.
 * ========================================================================= */

import { computeFrame } from "@/lib/cad/sketchToImage";
import { hyp, fmtMM, joinWalls } from "@/lib/cad/plan";
import { angled, planCentre, openingSide } from "@/lib/cad/openings";
import { isAuto, spacesOf, spaceBoxAt } from "@/lib/cad/rooms";
import { SHEET, PAPER_MM, DRAW, planFootprint } from "@/lib/cad/sheet";
import { printStyle, roomLabelLayout } from "@/lib/cad/printStyle";
import { flightsOf, stairDrawing, labelCorners, stairBoxes } from "@/lib/cad/stairs";

export const SCALES = [20, 50, 100, 200, 500];
// Paper (mm) kept clear between the plan and the drawing area's edge.
export const MARGIN_MM = 10;

export const isScale = (v) => SCALES.includes(v);
// The sketch's Scale choice: one of SCALES, or "auto".
export const scalePrefOf = (model) => (model && isScale(model.sheetScale) ? model.sheetScale : "auto");
// The title block's Scale field.
export const scaleLabel = (scale) => `1:${scale} @ A3`;

// The drawing area on paper (mm). One sheet-units-per-mm figure (the sheet's
// width over A3's) for both axes, so a frame this shape x the scale has
// exactly the drawing area's shape.
export function drawPaperMm() {
  return { w: DRAW.w * PAPER_MM.w / SHEET.width, h: DRAW.h * PAPER_MM.w / SHEET.width };
}

// Long edge (px) of a sent plan image (renderModelToPng). Plans sent before
// scales used 2200 too, and applyPlanToSheet's size check relies on that.
export const PLAN_PX = 2200;
// The image size renderModelToPng gives a frame.
export function planPx(frame, long = PLAN_PX) {
  const ar = frame.w / frame.h;
  return ar >= 1 ? { w: long, h: Math.round(long / ar) } : { w: Math.round(long * ar), h: long };
}

// Monospace text: about 0.6 em a character. Walls keep 250 mm clear round
// their mitred outline, as computeFrame does.
const EM = 0.6, WALL_CLEAR = 250;

/* Everything drawn (mm): the box the plan image must show, measured as
 * lib/cad/sketchToImage's buildPlanSvg draws it - text by its length (notes,
 * room names and areas, dimension figures, escape-window, stair and rooflight
 * labels), dimensions out to their ticks and figures. An empty sketch gets
 * computeFrame's default. polys: the walls' joinWalls polys, when already
 * worked out. scale: measure at 1:scale, with walls and room labels at the
 * size they print at there (lib/cad/printStyle); without it, as before. */
export function contentBox(model, polys = null, scale = null, clear = WALL_CLEAR) {
  const m = model || {};
  const ps = scale ? printStyle(m, scale) : null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  };
  // A line of text anchored middle at (x, y): fs font size, ls letter-spacing
  // (mm); up: turned -90 degrees, reading upwards.
  const text = (x, y, s, fs, ls = 0, up = false) => {
    const half = String(s == null ? "" : s).length * (EM * fs + ls) / 2, a = 0.8 * fs, d = 0.25 * fs;
    if (up) { add(x - a, y - half); add(x + d, y + half); } else { add(x - half, y - a); add(x + half, y + d); }
  };
  (m.walls || []).forEach((w) => { add(w.x1, w.y1); add(w.x2, w.y2); });
  const wallPolys = ps ? joinWalls(m.walls || [], ps.tf).polys : (polys || joinWalls(m.walls || []).polys);
  Object.values(wallPolys).forEach((poly) => poly.forEach(([x, y]) => {
    add(x - clear, y - clear); add(x + clear, y + clear);
  }));
  // Doors to their swing (an angled one's leaf reaches a little further).
  (m.doors || []).forEach((d) => { const r = d.w * (angled(d) ? 1.12 : 1); add(d.x - r, d.y - r); add(d.x + r, d.y + r); });
  const c = planCentre(m.walls || []);
  (m.windows || []).forEach((w) => {
    add(w.x - w.w / 2, w.y - w.w / 2); add(w.x + w.w / 2, w.y + w.w / 2);
    if (!w.escape) return;
    const lab = "ESCAPE WINDOW", fs = 150;
    if (angled(w)) {
      // The label's box in the window's own axes, turned with it.
      const ly = openingSide(w, c) * 620, half = lab.length * EM * fs / 2, r = (w.ang * Math.PI) / 180, cs = Math.cos(r), sn = Math.sin(r);
      [[-half, ly - 0.8 * fs], [half, ly - 0.8 * fs], [-half, ly + 0.25 * fs], [half, ly + 0.25 * fs]]
        .forEach(([lx, yy]) => add(w.x + lx * cs - yy * sn, w.y + lx * sn + yy * cs));
    } else if (w.dir === "h") text(w.x, w.y < 1000 ? w.y + 620 : w.y - 620, lab, fs);
    else text(w.x + (w.x < 1000 ? 700 : -700), w.y, lab, fs);
  });
  // Dimensions: the points, the line with its ticks and the extension lines'
  // overshoot (165), and the figure (185, set 70 off the line).
  (m.dims || []).forEach((d) => {
    const fig = fmtMM(Math.round(hyp(d.x2 - d.x1, d.y2 - d.y1))), off = d.off || 0;
    add(d.x1, d.y1); add(d.x2, d.y2);
    if (d.side === "top" || d.side === "bottom") {
      const dy = d.side === "top" ? Math.min(d.y1, d.y2) - off : Math.max(d.y1, d.y2) + off;
      add(Math.min(d.x1, d.x2) - 140, dy - 165); add(Math.max(d.x1, d.x2) + 140, dy + 165);
      text((d.x1 + d.x2) / 2, dy - 70, fig, 185);
    } else {
      const dx = d.side === "left" ? Math.min(d.x1, d.x2) - off : Math.max(d.x1, d.x2) + off;
      add(dx - 165, Math.min(d.y1, d.y2) - 140); add(dx + 165, Math.max(d.y1, d.y2) + 140);
      text(dx - 70, (d.y1 + d.y2) / 2, fig, 185, 0, true);
    }
  });
  // At a scale: each label as lib/cad/sketchToImage lays it out (roomLabelLayout).
  const sp = ps && (m.rooms || []).length ? spacesOf(m.walls || []) : null;
  (m.rooms || []).forEach((r) => {
    const areaText = isAuto(r) || r.area ? (isAuto(r) ? "000.0 m²" : `${Number(r.area).toFixed(1)} m²`) : null;
    if (ps) {
      const L = roomLabelLayout(r.name, areaText, ps, spaceBoxAt(sp, r.x, r.y));
      add(r.x - L.width / 2, r.y + L.top); add(r.x + L.width / 2, r.y + L.bottom);
      return;
    }
    text(r.x, r.y, (r.name || "").toUpperCase(), 230, 18);
    if (areaText) text(r.x, r.y + 300, areaText, 165);
  });
  (m.notes || []).forEach((t) => text(t.x, t.y, t.text, 165));
  (m.boundary || []).forEach((p) => { add(p[0] - 13, p[1] - 13); add(p[0] + 13, p[1] + 13); });
  if (m.stairs) {
    const s = m.stairs;
    add(s.x, s.y); add(s.x + s.w, s.y + s.h);
    text(s.x + s.w / 2 + 360, s.y + s.h / 2, `UP  ${s.treads} RISERS`, 165, 0, true);
  }
  // Stairs and voids: the box, and the label as drawn at this scale (it can
  // stand past the box when a flight is too short for it).
  flightsOf(m).forEach((f) => {
    add(f.x, f.y); add(f.x + f.w, f.y + f.h);
    labelCorners(stairDrawing(f, ps ? ps.scale : 50).label).forEach(([x, y]) => add(x, y));
  });
  (m.rooflights || []).forEach((r) => { add(r.x, r.y); add(r.x + r.w, r.y + r.h); text(r.x + r.w / 2, r.y + r.h / 2, r.ref, 150); });
  if (x0 > x1) return computeFrame(m, 0);
  const x = Math.floor(x0), y = Math.floor(y0);
  return { x, y, w: Math.ceil(x1) - x, h: Math.ceil(y1) - y };
}

// Does a box (mm) fit the drawing area at 1:scale with the margin all round?
export function fitsAt(box, scale) {
  const p = drawPaperMm(), m = 2 * MARGIN_MM, eps = 1e-9;
  return box.w / scale <= p.w - m + eps && box.h / scale <= p.h - m + eps;
}

// box: a box, or a function of the scale giving the box measured there
// (labels and walls print at a fixed paper size, so the box grows as the
// scale gets smaller).
const boxAtFn = (box) => (typeof box === "function" ? box : () => box);

// The largest standard scale from AUTO_MIN_SCALE (1:50) up that the box fits
// at; tooBig when not even 1:500.
// Auto starts here: an empty or small sketch is shown, and sent, at 1:50 and
// Auto only steps up (1:100, 1:200...) as the drawing outgrows the sheet.
// 1:20 is there to pick by hand.
export const AUTO_MIN_SCALE = 50;

export function chooseScale(box) {
  const at = boxAtFn(box);
  for (const s of SCALES) if (s >= AUTO_MIN_SCALE && fitsAt(at(s), s)) return { scale: s, tooBig: false };
  return { scale: SCALES[SCALES.length - 1], tooBig: true };
}

// Past 1:500 (Auto only): the next 1:n in hundreds that fits, so Auto never
// cuts the plan off.
export function beyondScale(box) {
  const at = boxAtFn(box), p = drawPaperMm(), m = 2 * MARGIN_MM;
  const b0 = at(SCALES[SCALES.length - 1]);
  let s = Math.max(SCALES[SCALES.length - 1] + 100, Math.ceil(Math.max(b0.w / (p.w - m), b0.h / (p.h - m)) / 100) * 100);
  while (!fitsAt(at(s), s)) s += 100;
  return s;
}

// The drawing area at 1:scale (mm), centred on the box; x / y in whole mm.
export function frameFor(box, scale) {
  const p = drawPaperMm(), w = p.w * scale, h = p.h * scale;
  return { x: Math.round(box.x + box.w / 2 - w / 2), y: Math.round(box.y + box.h / 2 - h / 2), w, h };
}

export const validFrame = (f) => !!f && [f.x, f.y, f.w, f.h].every(Number.isFinite) && f.w > 0 && f.h > 0;
const sameFrame = (a, b) => a.x === b.x && a.y === b.y && Math.abs(a.w - b.w) < 1e-6 && Math.abs(a.h - b.h) < 1e-6;
// A frame frameFor made at this scale (its size), with the box inside it and
// the margin clear.
function holds(f, box, scale) {
  const p = drawPaperMm(), m = MARGIN_MM * scale - 1e-6;
  return Math.abs(f.w - p.w * scale) < 0.5 && Math.abs(f.h - p.h * scale) < 0.5 &&
    box.x >= f.x + m && box.y >= f.y + m && box.x + box.w <= f.x + f.w - m && box.y + box.h <= f.y + f.h - m;
}

// Is part of the box outside the frame (cut off the drawing)? Half a mm
// allowed for the frame's whole-mm x / y.
export const cutOff = (box, f) => box.x < f.x - 0.5 || box.y < f.y - 0.5 ||
  box.x + box.w > f.x + f.w + 0.5 || box.y + box.h > f.y + f.h + 0.5;

/* Where the sketch goes on the sheet when it is sent.
 *  scalePref: model.sheetScale (scalePrefOf), "auto" or one of SCALES.
 *  link: { frame, scale } the plan was last sent to this drawing with, or
 *        null (never sent, or a new drawing). A frame with no scale is a
 *        plan sent before scales.
 * -> { box, scale, autoScale, manual, tooBig, fits, cut, frame, keepOld, remap }
 *  fits: the plan fits at the scale with the margin Auto keeps - false only
 *        for a picked scale; cut: part of the plan is outside the frame, so
 *        it would be cut off (a picked scale only); tooBig: not even 1:500
 *        fits (Auto then goes past it).
 *  keepOld: the frame is the link's own (nothing moves); remap: else, with a
 *        link, { oldFrame, newFrame } to move what is placed on the sheet. */
export function planSheetFrame(model, { scalePref = "auto", link = null, polys = null } = {}) {
  if (model && validOrigin(model.sheetOrigin)) return anchoredSheetFrame(model, model.sheetOrigin, { scalePref, link, polys });
  // Measured at each scale tried: walls and labels print at a fixed size.
  const boxAt = (s) => contentBox(model, polys, s), auto = chooseScale(boxAt);
  const autoScale = auto.tooBig ? beyondScale(boxAt) : auto.scale;
  const manual = isScale(scalePref) ? scalePref : null, scale = manual || autoScale;
  const box = boxAt(scale);
  const base = { box, scale, autoScale, manual: !!manual, tooBig: auto.tooBig };
  const old = link && validFrame(link.frame) ? link.frame : null;
  if (old && link.scale === scale && holds(old, box, scale)) return { ...base, fits: true, cut: false, frame: old, keepOld: true, remap: null };
  const frame = frameFor(box, scale), fits = fitsAt(box, scale), cut = !fits && cutOff(box, frame);
  if (old && sameFrame(old, frame)) return { ...base, fits, cut, frame: old, keepOld: true, remap: null };
  return { ...base, fits, cut, frame, keepOld: false, remap: old ? { oldFrame: old, newFrame: frame } : null };
}

/* ---- The outline stays where it is (model.sheetOrigin) -------------------
 * A sketch's A3 outline has a fixed top-left corner, saved with it, so where
 * something is drawn in the outline is where it goes on the sheet. Auto keeps
 * the smallest scale (from 1:50) at which everything drawn is inside the
 * outline at that corner: past its right or bottom edge it steps up and the
 * outline grows out from the corner, the drawing staying put. Drawing past the
 * top or left edge moves just that edge out to it (growing from the corner
 * can't reach there). Nothing ever re-centres. Sketches saved before this get
 * their corner when they open (sheetOriginFor), so they open as they were. */
export const validOrigin = (o) => !!o && Number.isFinite(o.x) && Number.isFinite(o.y);

// The outline at 1:scale with its corner at origin, pushed out only to take in
// a drawing that goes past its top / left edge.
function anchoredAt(box, scale, origin) {
  const p = drawPaperMm();
  return { x: Math.min(origin.x, Math.floor(box.x)), y: Math.min(origin.y, Math.floor(box.y)), w: p.w * scale, h: p.h * scale };
}

function anchoredSheetFrame(model, origin, { scalePref, link, polys }) {
  // The outline is what's shown and sent, so the drawing itself must be inside
  // it - no extra clearance round the walls.
  const boxAt = (s) => contentBox(model, polys, s, 0);
  const inAt = (s) => { const b = boxAt(s); return !cutOff(b, anchoredAt(b, s, origin)); };
  let autoScale = SCALES.find((s) => s >= AUTO_MIN_SCALE && inAt(s)) || null, tooBig = false;
  if (!autoScale) {
    tooBig = true;
    autoScale = SCALES[SCALES.length - 1] + 100;
    while (!inAt(autoScale) && autoScale < 100000) autoScale += 100;
  }
  const manual = isScale(scalePref) ? scalePref : null, scale = manual || autoScale;
  const box = boxAt(scale), frame = anchoredAt(box, scale, origin), cut = cutOff(box, frame);
  const base = { box, scale, autoScale, manual: !!manual, tooBig, fits: !cut, cut, anchored: true };
  const old = link && validFrame(link.frame) ? link.frame : null;
  if (old && sameFrame(old, frame)) return { ...base, frame: old, keepOld: true, remap: null };
  return { ...base, frame, keepOld: false, remap: old ? { oldFrame: old, newFrame: frame } : null };
}

/* The corner for a sketch saved without one, so it opens where it was: the
 * frame it was last sent with (when sent at a scale), else the frame it would
 * have had (centred, as before). An empty sketch gets the 1:50 sheet's. */
export function sheetOriginFor(model, link = null) {
  if (link && link.scale && validFrame(link.frame)) return { x: link.frame.x, y: link.frame.y };
  const m = { ...(model || {}) };
  delete m.sheetOrigin;
  const f = planSheetFrame(m, { scalePref: scalePrefOf(m) }).frame;
  return { x: f.x, y: f.y };
}

/* The frame plans were sent at before scales, for the sheets (drawings) that
 * still show one: a link with a frame and no scale is that frame; once sent
 * at a scale the link keeps it as legacyFrame. A Save As copy of such a
 * drawing still has that plan, so its next send moves its symbols from it. */
export function legacyFrameOf(link) {
  if (!link) return null;
  if (validFrame(link.legacyFrame)) return link.legacyFrame;
  return !link.scale && validFrame(link.frame) ? link.frame : null;
}

/* How a plan image of `frame` (mm), w x h px, lies in the drawing area: the
 * frame drawn into the image to fit, centred (SVG's default "meet", see
 * lib/cad/sketchToImage), and the image into the area the same way
 * (planFootprint). k: sheet units per plan mm; (ox, oy): where the frame's
 * centre (cx, cy) is, in DRAW space. Plans sent before scales are letterboxed
 * in the area; this places them exactly too. */
export function planMap(frame, w, h) {
  const fp = planFootprint(DRAW, w, h);
  return {
    k: (fp.w / w) * Math.min(w / frame.w, h / frame.h),
    cx: frame.x + frame.w / 2, cy: frame.y + frame.h / 2,
    ox: fp.x + fp.w / 2, oy: fp.y + fp.h / 2,
  };
}
export const toPlan = (m, x, y) => ({ x: m.cx + (x - m.ox) / m.k, y: m.cy + (y - m.oy) / m.k });
export const toSheet = (m, x, y) => ({ x: m.ox + (x - m.cx) * m.k, y: m.oy + (y - m.cy) * m.k });

/* Move what is placed on a sheet from a plan image of oldFrame (oldW x oldH
 * px) to one of newFrame (newW x newH), each item to the same spot of the
 * plan: symbols and furniture (x, y), notes (text x, y and leader point
 * anchorX, anchorY) and the editor's walls (points). Wires follow their
 * symbols (fromId / toId). Symbols keep their size; rotations, labels and ids
 * are untouched. Furniture (the floor-plan layer: beds, baths, doors - drawn
 * to the plan's size, like the editor's walls) is resized with the plan.
 * Nothing is pushed in: an item that lands outside the drawing area (the
 * plan cut off at a picked scale, or drawn larger) is hidden there (the area
 * clips; the PDF leaves out a symbol wholly outside it), still on its
 * spot of the plan, and comes back when the plan is sent at a scale that
 * shows it.
 * -> { sheet, outside }: the new sheet, and how many items are now outside. */
export function remapSheet(sheet, { oldFrame, oldW, oldH, newFrame, newW, newH }) {
  const a = planMap(oldFrame, oldW, oldH), b = planMap(newFrame, newW, newH);
  // Furniture's size change: none at all unless the plan's own size changed.
  const fk = b.k / a.k, furn = Math.abs(fk - 1) > 1e-9;
  let outside = 0, out = false;
  const mv = (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    const p = toPlan(a, x, y), q = toSheet(b, p.x, p.y);
    if (q.x < 0 || q.y < 0 || q.x > DRAW.w || q.y > DRAW.h) out = true;
    return q;
  };
  const item = (o, keys) => {
    if (!o || typeof o !== "object") return o;
    out = false;
    let n = o;
    for (const [kx, ky] of keys) { const q = mv(o[kx], o[ky]); if (q) n = { ...n, [kx]: q.x, [ky]: q.y }; }
    if (out) outside++;
    return n;
  };
  const XY = [["x", "y"]];
  const res = { ...sheet };
  if (Array.isArray(sheet.placed)) res.placed = sheet.placed.map((o) => item(o, XY));
  // Furniture's scale as drawn (SheetParts: item.scale, else 4).
  if (Array.isArray(sheet.furniture)) res.furniture = sheet.furniture.map((o) => {
    const n = item(o, XY);
    return furn && n && typeof n === "object" ? { ...n, scale: (Number.isFinite(n.scale) ? n.scale : 4) * fk } : n;
  });
  // A zone (lib/zones.js): each corner moves; it counts as outside if any corner is.
  const zone = (o) => {
    out = false;
    const points = o.points.map((p) => { const q = p && mv(p.x, p.y); return q ? { ...p, x: q.x, y: q.y } : p; });
    if (out) outside++;
    return { ...o, points };
  };
  if (Array.isArray(sheet.annotations)) res.annotations = sheet.annotations.map((o) => (o && Array.isArray(o.points) ? zone(o) : item(o, [["x", "y"], ["anchorX", "anchorY"]])));
  if (Array.isArray(sheet.walls)) res.walls = sheet.walls.map((w) => {
    if (!w || !Array.isArray(w.points)) return w;
    out = false;
    const points = w.points.map((p) => { const q = p && mv(p.x, p.y); return q ? { ...p, x: q.x, y: q.y } : p; });
    if (out) outside++;
    return { ...w, points };
  });
  // Lines' free points (lib/lineTypes.js pts) move with the plan; points on
  // symbols follow their symbols. Not counted as outside: a line has no size.
  if (Array.isArray(sheet.wires) && sheet.wires.some((w) => w && Array.isArray(w.pts))) {
    res.wires = sheet.wires.map((w) => (w && Array.isArray(w.pts)
      ? { ...w, pts: w.pts.map((n) => { if (!n || n.id) return n; const q = mv(n.x, n.y); return q ? { ...n, x: q.x, y: q.y } : n; }) }
      : w));
  }
  return { sheet: res, outside };
}

/* The plan's stairs (lib/cad/stairs stairBoxes, plan mm) for a sheet's
 * bgImage.stairs, so the drawing editor can say when a symbol sits on them.
 * Only with a frame (the editor needs it to find them) and only when there
 * are some, so other plans are saved exactly as before. */
export function stairsField(frame, stairs) {
  return validFrame(frame) && Array.isArray(stairs) && stairs.length ? { stairs } : {};
}
export const planStairs = (model) => stairBoxes(model);
/* Is a symbol at (x, y) (DRAW space) on the plan's stairs? Only for a plan
 * that carries them (stairsField). */
export function onStairs(bg, x, y) {
  if (!bg || !Array.isArray(bg.stairs) || !bg.stairs.length || !validFrame(bg.planFrame) || !(bg.w > 0 && bg.h > 0)) return false;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const p = toPlan(planMap(bg.planFrame, bg.w, bg.h), x, y);
  return bg.stairs.some((b) => b && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
}

/* Put a sent plan on a sheet: the new image ({ path, w, h }, plus src when
 * given), the sketch it came from, and the frame / scale it was drawn at
 * (bgImage.planFrame / planScale, so the next send knows exactly where this
 * image put the plan). When the sheet's plan already came from this sketch
 * and the frame or image changed, everything placed on it moves with the
 * plan (remapSheet) from the frame its image was drawn at: its own planFrame,
 * else (sent before scales) the sketch's pre-scales frame (legacyFrame,
 * legacyFrameOf: kept by the link after it moves on, so a Save As copy of an
 * older drawing still lines up), else oldFrame, the frame the sketch's link
 * kept - each only when the image is exactly the size that frame renders
 * to, so a link frame from another drawing (a sketch re-linked by Create a
 * new drawing) or from a send whose drawing never saved can't move anything
 * wrongly. The sheet's plan came from this sketch when it carries its
 * sketchId - or, for a sheet an older version saved without one, when it is
 * the sheet the sketch's link names (linked) and its plan is not an import.
 * -> { sheet, remapped, outside } */
export function applyPlanToSheet(sheet, { path, w, h, src = null, sketchId = null, frame = null, scale = null, oldFrame = null, legacyFrame = null, linked = false, stairs = null }) {
  const bg = sheet.bgImage, nf = validFrame(frame) ? frame : null;
  const drawnAt = (f) => { const p = planPx(f); return p.w === bg.w && p.h === bg.h; };
  const cand = !bg || !(bg.w > 0 && bg.h > 0) ? null
    : validFrame(bg.planFrame) ? bg.planFrame
    : [legacyFrame, oldFrame].find((f) => validFrame(f) && drawnAt(f)) || null;
  const own = !!cand && !!sketchId && (sheet.sketchId === sketchId ||
    (linked && !sheet.sketchId && !bg.pdfPath && !bg.pdfSrc && drawnAt(cand)));
  const from = own ? cand : null;
  let next = sheet, outside = 0, remapped = false;
  if (from && nf && !(sameFrame(from, nf) && bg.w === w && bg.h === h)) {
    const r = remapSheet(sheet, { oldFrame: from, oldW: bg.w, oldH: bg.h, newFrame: nf, newW: w, newH: h });
    next = r.sheet; outside = r.outside; remapped = true;
  }
  const bgImage = { path, w, h, ...(src ? { src } : {}), ...(nf ? { planFrame: nf } : {}), ...(nf && scale ? { planScale: scale } : {}), ...stairsField(nf, stairs) };
  return { sheet: { ...next, bgImage, sketchId }, remapped, outside };
}

// After a re-map that left placed items outside the drawing area. manual: the
// scale was picked in the sketch (else Auto chose it, so sending again on
// Auto brings nothing back: only a smaller scale, picked, does).
export function outsideNote(n, scale, manual = false) {
  const one = n === 1, next = SCALES.find((s) => s > scale);
  const keep = `${one ? "It keeps its" : "They keep their"} place on the plan`;
  const back = manual ? `${keep} and ${one ? "comes" : "come"} back if you send the plan again at a smaller scale, or on Auto.`
    : next ? `${keep}. To bring ${one ? "it" : "them"} back, pick a smaller scale (such as 1:${next}) in the sketch's Scale section and send the plan again.`
    : `${keep} and ${one ? "comes" : "come"} back when the plan is sent at a scale that shows that part of it.`;
  return `The plan is now drawn at 1:${scale}${manual ? "" : " (Auto)"}. ${one ? "1 placed item is" : `${n} placed items are`} now outside the drawing area, so ${one ? "it is" : "they are"} hidden. ` +
    `${back} Hidden symbols still count in the legend and the quote.`;
}
