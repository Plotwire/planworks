/* ============================================================================
 * lib/wallView.js - a Wall view sheet: one wall of a room, drawn to scale.
 *
 * Pure functions only - no React, no DOM. A wall view is a sheet in a drawing
 * (next to the floors) with kind "wall" and
 *   wall: { length, height, scale, grid }
 *     length, height: the wall in whole mm;
 *     scale: "auto" or one of WALL_SCALES (1:n), as picked;
 *     grid: a faint grid on the wall (500 mm; 1,000 mm at 1:100 and smaller).
 * It is a wall layout: indicative positions only, never a design.
 *
 * The wall is drawn from these numbers (no picture is stored): wallLayout
 * says where it sits in the drawing area (DRAW space, sheet units from the
 * area's top-left corner), centred with room round it for the heading and,
 * later, its position marks; wallDrawing gives the lines and words to draw,
 * used alike by the editor, the print page and the PDF.
 *
 * Everything placed on a wall view stays on the same spot of the wall (so
 * far from its left end and the floor) when the wall's size or scale is
 * changed: remapWallSheet moves it, as lib/cad/planScale's remapSheet moves
 * what is placed on a floor when its plan moves.
 * ========================================================================= */

import { SHEET, PAPER_MM, DRAW } from "@/lib/cad/sheet";
import { remapSheet } from "@/lib/cad/planScale";

export const WALL_SCALES = [10, 20, 25, 50, 100, 200];
// The longest and tallest walls still fit A3 at 1:200, with the room round them.
export const WALL_LIMITS = { length: [500, 40000], height: [500, 10000] };
export const WALL_DEFAULT = { length: 4000, height: 2400 };

// Sheet units per mm of paper, as lib/cad/planScale's drawPaperMm uses for
// both sides, so 1:n is true along the wall and up it.
const PX = SHEET.width / PAPER_MM.w;
// Paper (mm) kept clear round the wall: the heading above it, the floor's
// hatching below, and room for position marks beside and under it.
export const WALL_ROOM = { top: 24, bottom: 30, left: 8, right: 22 };

const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, Math.round(v)));
const num = (v) => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN);
export const isWallScale = (v) => WALL_SCALES.includes(v);

// A wall's settings, tidied: whole mm within the limits, a known scale or
// "auto", grid on unless switched off.
export function cleanWall(w = {}) {
  const L = num(w.length), H = num(w.height);
  return {
    length: Number.isFinite(L) ? clamp(L, WALL_LIMITS.length) : WALL_DEFAULT.length,
    height: Number.isFinite(H) ? clamp(H, WALL_LIMITS.height) : WALL_DEFAULT.height,
    scale: isWallScale(w.scale) ? w.scale : "auto",
    grid: w.grid !== false,
  };
}

// Is this sheet a wall view?
export const isWallSheet = (s) => !!s && s.kind === "wall" && !!s.wall && typeof s.wall === "object";

// The drawing area on paper (mm).
const paperOf = () => ({ w: DRAW.w / PX, h: DRAW.h / PX });

// Does the wall, with the room round it, fit the drawing area at 1:scale?
export function wallFits(wall, scale) {
  const w = cleanWall(wall), p = paperOf(), eps = 1e-9;
  return w.length / scale + WALL_ROOM.left + WALL_ROOM.right <= p.w + eps &&
    w.height / scale + WALL_ROOM.top + WALL_ROOM.bottom <= p.h + eps;
}

// Auto: the largest scale (smallest n) the wall fits at; the smallest there
// is when none does (a wall can't be longer than 1:200 shows, WALL_LIMITS).
export function autoWallScale(wall) {
  return WALL_SCALES.find((s) => wallFits(wall, s)) || WALL_SCALES[WALL_SCALES.length - 1];
}

// The scale the wall is drawn at: the one picked, while the wall fits at it;
// else Auto's.
export function wallScaleOf(wall) {
  const w = cleanWall(wall);
  return w.scale !== "auto" && wallFits(w, w.scale) ? w.scale : autoWallScale(w);
}

// The title block's Scale for a wall view (as lib/cad/planScale scaleLabel).
export const wallScaleLabel = (wall) => `1:${wallScaleOf(wall)} @ A3`;

/* Where the wall is in the drawing area (DRAW space):
 *  k: sheet units per mm of wall; x0 / x1: its left and right ends;
 *  yC / yF: the ceiling and floor lines. Centred with WALL_ROOM round it. */
export function wallLayout(wall) {
  const w = cleanWall(wall), scale = wallScaleOf(w), k = PX / scale;
  const bw = w.length * k + (WALL_ROOM.left + WALL_ROOM.right) * PX;
  const bh = w.height * k + (WALL_ROOM.top + WALL_ROOM.bottom) * PX;
  const x0 = (DRAW.w - bw) / 2 + WALL_ROOM.left * PX;
  const yC = (DRAW.h - bh) / 2 + WALL_ROOM.top * PX;
  return { ...w, scale, k, x0, x1: x0 + w.length * k, yC, yF: yC + w.height * k };
}

// A point on the wall (mm along from its left end, mm up from the floor) in
// DRAW space, and back.
export const wallToDraw = (L, along, up) => ({ x: L.x0 + along * L.k, y: L.yF - up * L.k });
export const drawToWall = (L, x, y) => ({ along: (x - L.x0) / L.k, up: (L.yF - y) / L.k });

// A frame (as a sketch plan's, lib/cad/planScale planMap) that puts the wall
// where wallLayout does, for an image the drawing area's own size: plan x is
// mm along the wall, plan y mm DOWN from the floor (minus the height).
function frameOf(L) {
  return { x: -L.x0 / L.k, y: -L.yF / L.k, w: DRAW.w / L.k, h: DRAW.h / L.k };
}

/* Move what is placed on a wall view from where it sat on the old wall to the
 * same spot of the new one (each item as far from the left end and the
 * floor); symbols keep their size. -> { sheet, outside } as remapSheet:
 * outside, how many items are now past the drawing area's edge (hidden there,
 * still on their spot, back when the wall or scale lets them show). */
export function remapWallSheet(sheet, oldWall, newWall) {
  const a = wallLayout(oldWall), b = wallLayout(newWall);
  if (a.k === b.k && a.x0 === b.x0 && a.yF === b.yF) return { sheet, outside: 0 };
  return remapSheet(sheet, { oldFrame: frameOf(a), oldW: DRAW.w, oldH: DRAW.h, newFrame: frameOf(b), newW: DRAW.w, newH: DRAW.h });
}

// When a change left items past the drawing area's edge.
export function wallOutsideNote(n) {
  const one = n === 1;
  return `${one ? "1 item is" : `${n} items are`} now off the edge of the sheet. ${one ? "It keeps its" : "They keep their"} place on the wall and ${one ? "comes" : "come"} back if you make the wall smaller or pick a smaller scale.`;
}

// The next free wall name: Wall A, Wall B... A letter is taken by any sheet
// named after it, with or without more after it ("Wall A — Plant room").
export function nextWallName(sheets = []) {
  const names = sheets.map((s) => String((s && s.name) || "").trim().toLowerCase());
  for (let i = 0; i < 26; i++) {
    const name = `Wall ${String.fromCharCode(65 + i)}`, key = name.toLowerCase();
    if (!names.some((n) => n === key || (n.startsWith(key) && !/[a-z0-9]/.test(n[key.length])))) return name;
  }
  return `Wall ${sheets.length + 1}`;
}

// A new wall view sheet's fields (the caller adds the id and the rest).
export const wallSheetFields = (wall) => ({ kind: "wall", wall: cleanWall(wall) });

const fmt = (n) => Math.round(n).toLocaleString("en-GB");

/* ---- What to draw ---------------------------------------------------------
 * Lines, boxes and words in DRAW space, for the editor and print (SVG) and
 * the PDF (pdf-lib), so all three are the same:
 *  { t: "line", x1, y1, x2, y2, w, c, dash? }   dash: [on, off] sheet units
 *  { t: "rect", x, y, w, h, fill }
 *  { t: "text", x, y, s, text, c, bold?, anchor: "start" | "middle" | "end" }
 *    (x, y: the baseline's start, middle or end)
 * name: the sheet's name, for the heading. */
export const WALL_INK = "#0a0a0a", WALL_NAVY = "#1F2D3A", WALL_SOFT = "#55636F", WALL_GRID = "#E3E8ED";

export function wallDrawing(wall, name = "") {
  const L = wallLayout(wall), out = [];
  const line = (x1, y1, x2, y2, w, c, dash) => out.push({ t: "line", x1, y1, x2, y2, w, c, ...(dash ? { dash } : {}) });
  const text = (x, y, s, t, c, o = {}) => out.push({ t: "text", x, y, s, text: t, c, anchor: o.anchor || "start", ...(o.bold ? { bold: true } : {}) });

  // Grid: every 500 mm (1,000 mm at 1:100 and smaller), inside the wall.
  if (L.grid) {
    const g = L.scale >= 100 ? 1000 : 500;
    for (let a = g; a < L.length - 1e-6; a += g) line(L.x0 + a * L.k, L.yC, L.x0 + a * L.k, L.yF, 0.8, WALL_GRID);
    for (let u = g; u < L.height - 1e-6; u += g) line(L.x0, L.yF - u * L.k, L.x1, L.yF - u * L.k, 0.8, WALL_GRID);
  }

  // The floor: hatching under a heavy line, a little past both ends.
  const over = 4 * PX, band = 3.5 * PX, step = 8;
  const fx0 = L.x0 - over, fx1 = L.x1 + over, fy0 = L.yF, fy1 = L.yF + band;
  // 45° strokes (bottom-left to top-right), clipped to the band.
  for (let c = fx0 - band; c < fx1; c += step) {
    // the stroke x - (fy1 - y) = c, for y from fy1 (x = c) up to fy0 (x = c + band)
    let xa = c, ya = fy1, xb = c + band, yb = fy0;
    if (xa < fx0) { ya -= fx0 - xa; xa = fx0; }
    if (xb > fx1) { yb += xb - fx1; xb = fx1; }
    if (xb - xa > 0.5) line(xa, ya, xb, yb, 0.9, "#8A94A0");
  }
  line(fx0, L.yF, fx1, L.yF, 2.6, WALL_INK);

  // The ceiling, dashed, and the wall's two ends.
  line(L.x0, L.yC, L.x1, L.yC, 1.2, WALL_INK, [10, 5]);
  line(L.x0, L.yC, L.x0, L.yF, 2.2, WALL_INK);
  line(L.x1, L.yC, L.x1, L.yF, 2.2, WALL_INK);

  // Words: which end is which, the ceiling and the floor.
  text(L.x0 - 7, L.yC + 15, 11, "L", WALL_NAVY, { anchor: "end", bold: true });
  text(L.x1 + 7, L.yC + 15, 11, "R", WALL_NAVY, { bold: true });
  text(L.x0 + 5, L.yC - 6, 9, "CEILING", WALL_SOFT);
  text(L.x0 + 5, fy1 + 13, 9, "FLOOR", WALL_SOFT);

  // The heading: the sheet's name, then what it is.
  const head = String(name || "").trim().toUpperCase() || "WALL VIEW";
  const cx = (L.x0 + L.x1) / 2;
  const hs = Math.max(11, Math.min(20, (DRAW.w - 40) / Math.max(1, head.length * 0.66)));
  text(cx, L.yC - 52, hs, head, WALL_NAVY, { anchor: "middle", bold: true });
  text(cx, L.yC - 30, 12, `Wall view · ${fmt(L.length)} × ${fmt(L.height)} mm · 1:${L.scale}`, WALL_SOFT, { anchor: "middle" });
  return out;
}
