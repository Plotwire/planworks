/* ============================================================================
 * lib/cad/dims.js -- Plotwire CAD floor-plan: picking, moving and hiding
 * dimensions (9 Dec 2026).
 *
 * Pure functions only -- no React, no DOM, no imports (the tests load it
 * as it is). A dimension is saved as
 *   { id, x1, y1, x2, y2, side: "top" | "bottom" | "left" | "right", off }
 * the two measured points, the side its line is drawn on and how far (mm)
 * the line stands off the nearer point. Drawn by CadSketch DimNode and
 * lib/cad/sketchToImage emitDim with the sizes below.
 *
 * Picking is generous so a dimension is easy to hit with a mouse or a
 * finger: a band round the dimension line (out past its ticks) and the
 * figure's box both count, and the leader (extension) lines too where no
 * wall is under the pointer (the caller decides that; part "ext").
 *
 * Hiding: model.hideDims === true hides every dimension in the sketch and in
 * the plan sent to the drawing, without deleting any. They still count
 * towards where the plan sits on the A3 sheet (lib/cad/planScale contentBox),
 * so hiding or showing them never moves the plan on a drawing.
 * ========================================================================= */

// The sizes the dimension is drawn with (mm), as CadSketch DimNode and
// sketchToImage emitDim draw it.
export const DIM_GAP = 120, DIM_OVER = 160, DIM_TICK = 130, DIM_FS = 185, DIM_TEXT_OFF = 70;
const EM = 0.6; // monospace: about 0.6 em a character

const isHoriz = (d) => d.side === "top" || d.side === "bottom";
const offOf = (d) => (Number.isFinite(d.off) ? d.off : 0);
const figure = (d) => Math.round(Math.hypot(d.x2 - d.x1, d.y2 - d.y1)).toLocaleString("en-GB");

// Where a dimension is drawn: its line (a -> b), its leader lines (from the
// measured points, DIM_GAP off them, to DIM_OVER past the line) and the
// centre and half-size of its figure's box.
export function dimLayout(d) {
  const off = offOf(d), chars = figure(d).length;
  const halfLen = (chars * EM * DIM_FS) / 2, halfUp = 0.55 * DIM_FS;
  if (isHoriz(d)) {
    const top = d.side === "top", at = top ? Math.min(d.y1, d.y2) - off : Math.max(d.y1, d.y2) + off, s = top ? -1 : 1;
    return {
      horiz: true, at,
      a: { x: d.x1, y: at }, b: { x: d.x2, y: at },
      ext: [[{ x: d.x1, y: d.y1 + s * DIM_GAP }, { x: d.x1, y: at + s * DIM_OVER }], [{ x: d.x2, y: d.y2 + s * DIM_GAP }, { x: d.x2, y: at + s * DIM_OVER }]],
      text: { x: (d.x1 + d.x2) / 2, y: at - DIM_TEXT_OFF - 0.25 * DIM_FS, hw: halfLen, hh: halfUp },
    };
  }
  const left = d.side === "left", at = left ? Math.min(d.x1, d.x2) - off : Math.max(d.x1, d.x2) + off, s = left ? -1 : 1;
  return {
    horiz: false, at,
    a: { x: at, y: d.y1 }, b: { x: at, y: d.y2 },
    ext: [[{ x: d.x1 + s * DIM_GAP, y: d.y1 }, { x: at + s * DIM_OVER, y: d.y1 }], [{ x: d.x2 + s * DIM_GAP, y: d.y2 }, { x: at + s * DIM_OVER, y: d.y2 }]],
    // The figure reads upwards, set DIM_TEXT_OFF left of the line.
    text: { x: at - DIM_TEXT_OFF - 0.25 * DIM_FS, y: (d.y1 + d.y2) / 2, hw: halfUp, hh: halfLen },
  };
}

// Distance from (px, py) to the segment a -> b.
function segDist(px, py, a, b) {
  const vx = b.x - a.x, vy = b.y - a.y, L2 = vx * vx + vy * vy;
  const t = L2 ? Math.max(0, Math.min(1, ((px - a.x) * vx + (py - a.y) * vy) / L2)) : 0;
  return Math.hypot(px - (a.x + t * vx), py - (a.y + t * vy));
}

// How near (px, py) is to dimension d, within tol (mm): { part, dist } or
// null. part: "line" (the dimension line, out past its ticks), "text" (the
// figure's box, grown by tol) or "ext" (a leader line).
export function dimHit(d, px, py, tol) {
  const L = dimLayout(d);
  const grow = (p, q) => {
    // The line runs on past each end by a tick.
    const ux = q.x - p.x, uy = q.y - p.y, n = Math.hypot(ux, uy) || 1;
    return [{ x: p.x - (ux / n) * DIM_TICK, y: p.y - (uy / n) * DIM_TICK }, { x: q.x + (ux / n) * DIM_TICK, y: q.y + (uy / n) * DIM_TICK }];
  };
  const [ga, gb] = grow(L.a, L.b);
  const line = segDist(px, py, ga, gb);
  const t = L.text, dx = Math.max(0, Math.abs(px - t.x) - t.hw), dy = Math.max(0, Math.abs(py - t.y) - t.hh), text = Math.hypot(dx, dy);
  const ext = Math.min(...L.ext.map(([p, q]) => segDist(px, py, p, q)));
  if (line <= tol || text <= tol) return line <= text ? { part: "line", dist: line } : { part: "text", dist: text };
  if (ext <= tol) return { part: "ext", dist: ext };
  return null;
}

// The dimension nearest (px, py) within tol: { id, part, dist } or null. The
// line and figure win over a leader line, then the nearest.
export function dimAt(dims, px, py, tol) {
  let best = null;
  for (const d of dims || []) {
    const h = dimHit(d, px, py, tol);
    if (!h) continue;
    const rank = h.part === "ext" ? 1 : 0, bRank = best ? (best.part === "ext" ? 1 : 0) : 2;
    if (!best || rank < bRank || (rank === bRank && h.dist < best.dist)) best = { id: d.id, part: h.part, dist: h.dist };
  }
  return best;
}

// Dimension d with its line moved to `at` (a y for a top / bottom one, an x
// for a left / right one): past the far side of the measured points it goes
// over to that side; never closer than 0 to them. step: round the distance to
// it (Snap to grid), 0 for whole mm.
export function moveDimLine(d, at, step = 0) {
  const horiz = isHoriz(d);
  const lo = horiz ? Math.min(d.y1, d.y2) : Math.min(d.x1, d.x2), hi = horiz ? Math.max(d.y1, d.y2) : Math.max(d.x1, d.x2);
  const before = at <= (lo + hi) / 2;
  let off = before ? lo - at : at - hi;
  off = Math.max(0, step > 0 ? Math.round(off / step) * step : Math.round(off));
  const side = horiz ? (before ? "top" : "bottom") : before ? "left" : "right";
  return side === d.side && off === offOf(d) ? d : { ...d, side, off };
}

// The same distance off the measured points, on the other side.
export function flipDim(d) {
  const other = { top: "bottom", bottom: "top", left: "right", right: "left" }[d.side] || (isHoriz(d) ? "bottom" : "right");
  return { ...d, side: other };
}

// A new distance (mm, whole, never below 0).
export function setDimOff(d, off) {
  const v = Math.max(0, Math.round(Number(off) || 0));
  return v === offOf(d) ? d : { ...d, off: v };
}

// Show dimensions: saved with the sketch. Absent (every older sketch) = shown.
export const dimsShown = (m) => !(m && m.hideDims === true);
export function setDimsShown(m, on) {
  if (dimsShown(m) === !!on) return m;
  if (on) { const { hideDims, ...rest } = m; return rest; } // eslint-disable-line no-unused-vars
  return { ...m, hideDims: true };
}

// A dimension's length as shown (whole mm, "3,600").
export const dimFigure = figure;
