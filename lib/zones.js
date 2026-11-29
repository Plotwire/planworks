/* ============================================================================
 * zones.js -- zone charts: areas of the plan shaded each in its own colour
 * (fire alarm zones), see-through so the plan and the symbols show, each with
 * its name in a label inside it.
 *
 * Kept in the sheet's notes list (sheet.annotations), like callouts, as
 *   { id, kind: "zone", points: [{ x, y }, ...], name, colour, pattern, opacity, legend }
 * points: its corners in order, in the drawing's units; colour: a key of
 * ZONE_COLOURS; pattern: a key of ZONE_PATTERNS, left out when plain;
 * opacity: the fill's (the outline is solid); legend: true to
 * list it in the drawing's legend. Being in the notes list, undo, saving (and
 * saving offline) and floors carry them; a plan crop or a new plan scale
 * moves their corners (lib/planCrop.js, lib/cad/planScale.js).
 *
 * Drawing marks only: nothing here counts, sizes or prices anything, and the
 * quote never reads the notes list.
 *
 * The editor and the print sheet draw a zone from zoneShapes(), under
 * everything else (wires, ducts, symbols, callouts), and the PDF takes them
 * from the print sheet with the rest of its page picture, see-through as on
 * screen.
 * ========================================================================= */
import { textWidth, wrapCalloutText } from "./callouts.js";

// Clearly different from each other, in the order a new zone takes them.
export const ZONE_COLOURS = [
  { key: "red", label: "Red", hex: "#E53935" },
  { key: "orange", label: "Orange", hex: "#FB8C00" },
  { key: "yellow", label: "Yellow", hex: "#F2C200" },
  { key: "green", label: "Green", hex: "#43A047" },
  { key: "blue", label: "Blue", hex: "#1E88E5" },
  { key: "purple", label: "Purple", hex: "#8E24AA" },
  { key: "pink", label: "Pink", hex: "#EC407A" },
  { key: "grey", label: "Grey", hex: "#757575" },
];

// A zone's fill: plain, or one of three patterns over the same see-through
// colour. With eight colours, 32 zones on a floor look different. In the
// order a new zone takes them, once the colours before are all used.
export const ZONE_PATTERNS = [
  { key: "plain", label: "Plain" },
  { key: "stripes", label: "Stripes" },
  { key: "cross", label: "Cross-hatch" },
  { key: "dots", label: "Dots" },
];

export const ZONE = {
  opacity: 0.3,               // the fill, to start
  minOpacity: 0.1, maxOpacity: 0.6,
  stroke: 1.6,                // the outline, solid
  font: 12, line: 15, pad: 5, // the label
  labelMaxW: 220,
  labelInk: "#111111",
  minArea: 25,                // smaller than this (in square units) isn't an area
  maxName: 80,
};
export const ZONE_FONT = "Arial, Helvetica, sans-serif";
export const ZONE_WEIGHT = 700;

export const isZone = (a) => !!a && typeof a === "object" && a.kind === "zone";
export const zoneColour = (key) => ZONE_COLOURS.find((c) => c.key === key) || ZONE_COLOURS[0];
// A zone's pattern: plain unless it has one (zones drawn before patterns).
export const zonePattern = (z) => (ZONE_PATTERNS.some((p) => p.key === (z && z.pattern)) ? z.pattern : "plain");

const num = (v, d) => (Number.isFinite(v) ? v : d);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const r2 = (v) => Math.round(v * 100) / 100;
export const zoneOpacity = (z) => clamp(num(z && z.opacity, ZONE.opacity), ZONE.minOpacity, ZONE.maxOpacity);
export const zonePoints = (z) => ((z && Array.isArray(z.points)) ? z.points : [])
  .filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y));

/* ---------------------------------------------------------------------------
 * Geometry
 * ------------------------------------------------------------------------- */
export function polygonArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
}

export function insidePolygon(p, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

const segDist = (p, a, b) => {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
  const t = l2 ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / l2, 0, 1) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
};
const edgeDist = (p, pts) => {
  let d = Infinity;
  for (let i = 0; i < pts.length; i++) d = Math.min(d, segDist(p, pts[i], pts[(i + 1) % pts.length]));
  return d;
};

/* Where a zone's label goes: the point inside it furthest from its edges, so
 * the label sits well inside an L-shaped or narrow zone too (its middle could
 * be outside it). A coarse look over the whole zone, then a closer one. */
export function labelSpot(ptsIn) {
  const pts = ptsIn.filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y));
  if (!pts.length) return { x: 0, y: 0 };
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const mid = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
  if (pts.length < 3) return mid;
  let best = null;
  const look = (x0, y0, x1, y1, n) => {
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      const p = { x: x0 + ((x1 - x0) * i) / n, y: y0 + ((y1 - y0) * j) / n };
      if (!insidePolygon(p, pts)) continue;
      const d = edgeDist(p, pts);
      if (!best || d > best.d + 1e-9) best = { ...p, d };
    }
  };
  const n = 24;
  look(minX, minY, maxX, maxY, n);
  if (!best) return mid;
  const sx = (maxX - minX) / n, sy = (maxY - minY) / n;
  look(best.x - sx, best.y - sy, best.x + sx, best.y + sy, 10);
  return { x: r2(best.x), y: r2(best.y) };
}

/* Everything a zone draws, in the drawing's units:
 *   { hex, opacity, points: "x,y x,y ...", label: { x, y, w, h, lines:
 *     [{ text, x, y (baseline) }] } | null }
 * The label is the zone's name, wrapped, in a white box at labelSpot. */
export function zoneShapes(z) {
  const pts = zonePoints(z);
  const hex = zoneColour(z && z.colour).hex;
  const points = pts.map((p) => `${r2(p.x)},${r2(p.y)}`).join(" ");
  const name = String((z && z.name) || "").trim();
  let label = null;
  if (name && pts.length >= 3) {
    const lines = wrapCalloutText(name, ZONE.labelMaxW - 2 * ZONE.pad, ZONE.font);
    const w = Math.max(...lines.map((l) => textWidth(l, ZONE.font))) + 2 * ZONE.pad;
    const h = lines.length * ZONE.line + 2 * ZONE.pad - 1;
    const c = labelSpot(pts);
    const x = r2(c.x - w / 2), y = r2(c.y - h / 2);
    const base = (ZONE.line - ZONE.font) / 2 + ZONE.font * 0.8;
    label = { x, y, w: r2(w), h: r2(h), lines: lines.map((text, i) => ({ text, x: r2(c.x), y: r2(y + ZONE.pad + i * ZONE.line + base) })) };
  }
  return { hex, opacity: zoneOpacity(z), pattern: zonePattern(z), points, label };
}

/* A pattern's shapes in one tile, in the drawing's units (scale 1), for an SVG
 * <pattern> of `size` x `size` (userSpaceOnUse), turned 45° for stripes and
 * cross-hatch. Each tile is the zone's see-through colour, with fine, faint
 * stripes (short dashes) or small dots in the same colour only a little
 * stronger (PATTERN_INK above the fill), so symbols, wires and labels read
 * clearly through them. The dashes repeat exactly within a tile, so the lines
 * run on unbroken from tile to tile.
 * -> { size, rotate, tint, ink, lines: [[x1, y1, x2, y2]], dots: [[cx, cy, r]],
 *      width, dash: [on, off] | null } | null for plain. */
export const PATTERN_INK = 0.15;
export function patternTile(pattern, opacity, scale = 1) {
  if (!pattern || pattern === "plain") return null;
  const ink = r2(Math.min(1, opacity + PATTERN_INK));
  if (pattern === "dots") {
    const size = r2(7 * scale), half = r2(3.5 * scale);
    return { size, rotate: 0, tint: opacity, ink, lines: [], dots: [[half, half, r2(0.9 * scale)]], width: 0, dash: null };
  }
  const size = r2(10 * scale), half = r2(5 * scale);
  const lines = [[half, 0, half, size]];
  if (pattern === "cross") lines.push([0, half, size, half]);
  return { size, rotate: 45, tint: opacity, ink, lines, dots: [], width: r2(0.9 * scale), dash: [r2(3 * scale), r2(2 * scale)] };
}

/* ---------------------------------------------------------------------------
 * Making and changing zones. bounds: the drawing area ({ w, h }); corners
 * are kept on it.
 * ------------------------------------------------------------------------- */
const keepOn = (p, bounds) => ({ x: r2(clamp(p.x, 0, bounds.w)), y: r2(clamp(p.y, 0, bounds.h)) });

// The corners clicked, as a zone's: repeats dropped (a double-click, or the
// last click back on the first corner), and null if they don't make an area.
export function zoneCorners(points) {
  const out = [];
  for (const p of points || []) {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    const last = out[out.length - 1];
    if (last && Math.hypot(last.x - p.x, last.y - p.y) < 0.5) continue;
    out.push({ x: r2(p.x), y: r2(p.y) });
  }
  while (out.length > 1 && Math.hypot(out[0].x - out[out.length - 1].x, out[0].y - out[out.length - 1].y) < 0.5) out.pop();
  if (out.length < 3 || Math.abs(polygonArea(out)) < ZONE.minArea) return null;
  return out;
}

// The colour and pattern a new zone takes: the first pair not used on this
// floor yet, the eight plain colours first, then the same eight striped,
// cross-hatched and dotted (32 in all; after that, round again).
export function nextZoneStyle(annotations) {
  const zones = (annotations || []).filter(isZone);
  const used = new Set(zones.map((z) => `${zoneColour(z.colour).key}|${zonePattern(z)}`));
  for (const p of ZONE_PATTERNS) for (const c of ZONE_COLOURS) {
    if (!used.has(`${c.key}|${p.key}`)) return { colour: c.key, pattern: p.key };
  }
  const n = zones.length % (ZONE_COLOURS.length * ZONE_PATTERNS.length);
  return { colour: ZONE_COLOURS[n % ZONE_COLOURS.length].key, pattern: ZONE_PATTERNS[Math.floor(n / ZONE_COLOURS.length)].key };
}
export const nextZoneColour = (annotations) => nextZoneStyle(annotations).colour;
// "Zone 3": the name a new zone starts with, ready to be typed over.
export const nextZoneName = (annotations) => `Zone ${(annotations || []).filter(isZone).length + 1}`;

export function newZone({ id, points, colour, pattern = "plain", name }) {
  const pts = zoneCorners(points);
  if (!pts) return null;
  const z = { id, kind: "zone", points: pts, name: String(name || "").slice(0, ZONE.maxName), colour: zoneColour(colour).key, opacity: ZONE.opacity, legend: false };
  // Saved only when it isn't plain, as zones were before patterns.
  const p = zonePattern({ pattern });
  return p === "plain" ? z : { ...z, pattern: p };
}

// The whole zone moved by dx, dy, kept on the drawing.
export function moveZone(z, dx, dy, bounds) {
  const pts = zonePoints(z);
  if (!pts.length) return z;
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const mx = maxX - minX <= bounds.w ? clamp(dx, -minX, bounds.w - maxX) : 0;
  const my = maxY - minY <= bounds.h ? clamp(dy, -minY, bounds.h - maxY) : 0;
  return { ...z, points: pts.map((p) => ({ x: r2(p.x + mx), y: r2(p.y + my) })) };
}

export function moveZoneCorner(z, i, p, bounds) {
  const pts = zonePoints(z);
  if (i < 0 || i >= pts.length) return z;
  return { ...z, points: pts.map((q, k) => (k === i ? keepOn(p, bounds) : q)) };
}

// The middle of each side: where a new corner can be pulled out.
export function zoneSideMiddles(z) {
  const pts = zonePoints(z);
  return pts.map((p, i) => { const q = pts[(i + 1) % pts.length]; return { i, x: r2((p.x + q.x) / 2), y: r2((p.y + q.y) / 2) }; });
}
// A new corner on side i (between corner i and the next), at p.
export function addZoneCorner(z, i, p, bounds) {
  const pts = zonePoints(z);
  if (i < 0 || i >= pts.length) return z;
  return { ...z, points: [...pts.slice(0, i + 1), keepOn(p, bounds), ...pts.slice(i + 1)] };
}
// Corner i taken out; a zone keeps three at least.
export function removeZoneCorner(z, i) {
  const pts = zonePoints(z);
  if (pts.length <= 3 || i < 0 || i >= pts.length) return z;
  return { ...z, points: pts.filter((_, k) => k !== i) };
}

export const setZoneName = (z, name) => ({ ...z, name: String(name ?? "").slice(0, ZONE.maxName) });
export const setZoneColour = (z, key) => ({ ...z, colour: zoneColour(key).key });
export const setZonePattern = (z, key) => {
  const p = zonePattern({ pattern: key });
  if (p !== "plain") return { ...z, pattern: p };
  const { pattern, ...rest } = z;
  return rest;
};
export const setZoneOpacity = (z, v) => ({ ...z, opacity: r2(clamp(num(Number(v), ZONE.opacity), ZONE.minOpacity, ZONE.maxOpacity)) });
export const setZoneLegend = (z, on) => ({ ...z, legend: !!on });

// The zones listed in the legend, in the order they were drawn.
export const legendZones = (annotations) => (annotations || []).filter((a) => isZone(a) && a.legend && String(a.name || "").trim());
