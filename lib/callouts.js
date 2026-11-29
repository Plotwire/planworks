/* ============================================================================
 * callouts.js -- callouts on the drawing: a box of text with a straight arrow
 * to the spot it is about ("check height with client", "existing supply
 * here", a switch position).
 *
 * Kept in the sheet's notes list (sheet.annotations) as
 *   { id, kind: "callout", x, y, w, h, anchorX, anchorY, text, colour }
 * x, y: the box's top-left corner; w: its width; h: the height it was sized
 * to (the box is never shorter than its text); anchorX, anchorY: the arrow's
 * tip; colour: "black", "teal" or "red". Being in the notes list, undo,
 * saving (and saving offline), floors, a plan crop and a new plan scale all
 * carry them as they carry the notes. The older notes (no kind) are not
 * callouts and draw exactly as they always have.
 *
 * Drawing marks only: nothing here counts, sizes or prices anything, and the
 * quote never reads the notes list.
 *
 * The editor and the print sheet draw a callout from calloutShapes(), and the
 * PDF draws the same shapes as vector (drawCalloutPdf), above the symbols as
 * on screen. The text is set in Arial / Helvetica bold, whose widths are below,
 * so a callout's lines break in the same places on every device and in the PDF.
 * ========================================================================= */

export const CALLOUT_COLOURS = [
  { key: "black", label: "Black", hex: "#0a0a0a" },
  { key: "teal", label: "Teal", hex: "#22808F" },
  { key: "red", label: "Red", hex: "#dc2626" },
];
export const DEFAULT_CALLOUT_COLOUR = "black";

// Sizes, in the drawing's own units (the sheet's px).
export const CALLOUT = {
  font: 11,          // text size (symbol labels are 9)
  line: 14,          // line spacing
  pad: 6,            // space inside the box
  w: 160,            // a new box's width
  minW: 60, maxW: 480,
  minH: 25,          // one line of text
  maxH: 600,
  head: 8,           // arrowhead length
  stroke: 1.3,
  dash: [5, 3],
  radius: 6,
  maxText: 300,
};
export const CALLOUT_FONT = "Arial, Helvetica, sans-serif";
export const CALLOUT_WEIGHT = 700;

export const isCallout = (a) => !!a && typeof a === "object" && a.kind === "callout";
// A plain note: the older kind, with no `kind` (callouts and zones, lib/zones.js, have one).
export const isNote = (a) => !!a && typeof a === "object" && !a.kind;

export const calloutColour = (key) => (CALLOUT_COLOURS.find((c) => c.key === key) || CALLOUT_COLOURS[0]);
// The colour it's drawn in: its own, except on a black-and-white drawing.
export const calloutHex = (key, colourMode) => (colourMode === "mono" ? "#0a0a0a" : calloutColour(key).hex);

/* Helvetica-Bold (= Arial Bold) character widths, per 1000 of the text size. */
const WIDTHS = {
  " ": 278, "!": 333, '"': 474, "#": 556, "$": 556, "%": 889, "&": 722, "'": 238, "(": 333, ")": 333,
  "*": 389, "+": 584, ",": 278, "-": 333, ".": 278, "/": 278, ":": 333, ";": 333, "<": 584, "=": 584,
  ">": 584, "?": 611, "@": 975, "[": 333, "\\": 278, "]": 333, "^": 584, "_": 556, "`": 333, "{": 389,
  "|": 280, "}": 389, "~": 584, "£": 556, "€": 556, "×": 584, "°": 400, "–": 556, "—": 1000,
  "‘": 278, "’": 278, "“": 500, "”": 500, "•": 350, "…": 1000,
  A: 722, B: 722, C: 722, D: 722, E: 667, F: 611, G: 778, H: 722, I: 278, J: 556, K: 722, L: 611, M: 833,
  N: 722, O: 778, P: 667, Q: 778, R: 722, S: 667, T: 611, U: 722, V: 667, W: 944, X: 667, Y: 667, Z: 611,
  a: 556, b: 611, c: 556, d: 611, e: 556, f: 333, g: 611, h: 611, i: 278, j: 278, k: 556, l: 278, m: 889,
  n: 611, o: 611, p: 611, q: 611, r: 389, s: 556, t: 333, u: 611, v: 556, w: 778, x: 556, y: 556, z: 500,
};
for (const d of "0123456789") WIDTHS[d] = 556;
const charWidth = (ch) => WIDTHS[ch] ?? 611; // anything else: a wide letter's width, so it never overflows

export const textWidth = (s, size = CALLOUT.font) => {
  let n = 0;
  for (const ch of String(s ?? "")) n += charWidth(ch);
  return (n * size) / 1000;
};

/* The callout's text as lines no wider than maxW: its own line breaks kept,
 * then broken between words; a word too long for a line is broken inside it. */
export function wrapCalloutText(text, maxW, size = CALLOUT.font) {
  const out = [];
  const str = String(text ?? "").replace(/\r\n?/g, "\n").replace(/\t/g, " ");
  if (!str.trim()) return out;
  for (const para of str.split("\n")) {
    const words = para.split(" ").filter((w) => w !== "");
    if (!words.length) { out.push(""); continue; }
    let line = "";
    for (let word of words) {
      const next = line ? `${line} ${word}` : word;
      if (textWidth(next, size) <= maxW) { line = next; continue; }
      if (line) { out.push(line); line = ""; }
      // A word wider than the line: as much as fits, then the rest.
      while (textWidth(word, size) > maxW) {
        let cut = 1;
        const chars = [...word];
        while (cut < chars.length && textWidth(chars.slice(0, cut + 1).join(""), size) <= maxW) cut++;
        out.push(chars.slice(0, cut).join(""));
        word = chars.slice(cut).join("");
      }
      line = word;
    }
    out.push(line);
  }
  // Blank lines at the end show nothing, so they don't make the box taller.
  while (out.length && !out[out.length - 1].trim()) out.pop();
  return out;
}

const num = (v, d) => (Number.isFinite(v) ? v : d);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const r2 = (v) => Math.round(v * 100) / 100;
const boxWidth = (c) => clamp(num(c && c.w, CALLOUT.w), CALLOUT.minW, CALLOUT.maxW);

/* The box as drawn: { x, y, w, h, lines, textH }. Its height is the one it
 * was sized to, or its text's, whichever is taller. */
export function calloutBox(c) {
  const w = boxWidth(c);
  const lines = wrapCalloutText(c && c.text, w - 2 * CALLOUT.pad);
  const textH = Math.max(1, lines.length) * CALLOUT.line + 2 * CALLOUT.pad - 1;
  const h = Math.max(clamp(num(c && c.h, 0), 0, CALLOUT.maxH), textH, CALLOUT.minH);
  return { x: num(c && c.x, 0), y: num(c && c.y, 0), w, h, lines, textH };
}

/* Everything a callout draws, in the drawing's units:
 *   { hex, box: { x, y, w, h, r }, lines: [{ text, x, y (baseline) }],
 *     leader: { x1, y1, x2, y2 } | null, head: [[x, y] x3] | null }
 * The arrow runs straight from the edge of the box to the tip; there's none
 * while the tip is inside the box. */
export function calloutShapes(c, colourMode = "colour") {
  const b = calloutBox(c);
  const hex = calloutHex(c && c.colour, colourMode);
  const top = b.y + (b.h - b.textH) / 2; // the text sits in the middle of a taller box
  // Each line's baseline, so its letters sit in the middle of the line.
  const base = (CALLOUT.line - CALLOUT.font) / 2 + CALLOUT.font * 0.8;
  const lines = b.lines.map((text, i) => ({ text, x: r2(b.x + CALLOUT.pad), y: r2(top + CALLOUT.pad + i * CALLOUT.line + base) }));
  const ax = num(c && c.anchorX, b.x), ay = num(c && c.anchorY, b.y);
  let leader = null, head = null;
  const inside = ax >= b.x - 1 && ax <= b.x + b.w + 1 && ay >= b.y - 1 && ay <= b.y + b.h + 1;
  if (!inside) {
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const dx = ax - cx, dy = ay - cy;
    const t = Math.min(dx ? (b.w / 2) / Math.abs(dx) : Infinity, dy ? (b.h / 2) / Math.abs(dy) : Infinity);
    const sx = cx + dx * t, sy = cy + dy * t;   // where the arrow leaves the box
    const len = Math.hypot(ax - sx, ay - sy);
    if (len > 0.5) {
      const ux = (ax - sx) / len, uy = (ay - sy) / len;
      const hl = Math.min(CALLOUT.head, len);
      const bx = ax - ux * hl, by = ay - uy * hl, hw = hl * 0.45;
      head = [[r2(ax), r2(ay)], [r2(bx - uy * hw), r2(by + ux * hw)], [r2(bx + uy * hw), r2(by - ux * hw)]];
      if (len > hl + 0.5) leader = { x1: r2(sx), y1: r2(sy), x2: r2(bx), y2: r2(by) };
    }
  }
  return { hex, box: { x: r2(b.x), y: r2(b.y), w: r2(b.w), h: r2(b.h), r: CALLOUT.radius }, lines, leader, head };
}

/* ---------------------------------------------------------------------------
 * Placing and editing. bounds: the drawing area ({ w, h }); a callout's box
 * and tip are kept on it.
 * ------------------------------------------------------------------------- */
const keepOn = (p, bounds) => ({ x: clamp(p.x, 0, bounds.w), y: clamp(p.y, 0, bounds.h) });
const boxOn = (x, y, w, h, bounds) => ({ x: clamp(x, 0, Math.max(0, bounds.w - w)), y: clamp(y, 0, Math.max(0, bounds.h - h)) });
const covers = (x, y, w, h, p, m = 10) => p.x >= x - m && p.x <= x + w + m && p.y >= y - m && p.y <= y + h + m;

/* A new callout: its arrow tip at `tip` (the first click), its box centred on
 * `at` (the second), kept on the drawing and clear of the tip. */
export function newCallout({ id, tip, at, colour = DEFAULT_CALLOUT_COLOUR, bounds }) {
  const w = CALLOUT.w, h = CALLOUT.minH;
  const t = keepOn(tip, bounds);
  let { x, y } = boxOn(at.x - w / 2, at.y - h / 2, w, h, bounds);
  if (covers(x, y, w, h, t)) {
    // Clicked on (or right by) the tip: the box goes up and to the side.
    const tries = [[t.x + 24, t.y - 24 - h], [t.x - 24 - w, t.y - 24 - h], [t.x + 24, t.y + 24], [t.x - 24 - w, t.y + 24]];
    for (const [tx, ty] of tries) {
      const q = boxOn(tx, ty, w, h, bounds);
      if (!covers(q.x, q.y, w, h, t)) { x = q.x; y = q.y; break; }
    }
  }
  return {
    id, kind: "callout",
    x: r2(x), y: r2(y), w, h,
    anchorX: r2(t.x), anchorY: r2(t.y),
    text: "",
    colour: calloutColour(colour).key,
  };
}

// The box moved to x, y (its top-left); the tip stays where it points.
export function moveCalloutBox(c, x, y, bounds) {
  const b = calloutBox(c);
  const q = boxOn(x, y, b.w, b.h, bounds);
  return { ...c, x: r2(q.x), y: r2(q.y) };
}

export function moveCalloutTip(c, p, bounds) {
  const t = keepOn(p, bounds);
  return { ...c, anchorX: r2(t.x), anchorY: r2(t.y) };
}

// The box's bottom-right corner dragged to p; its top-left stays put.
export function resizeCallout(c, p, bounds) {
  const x = num(c.x, 0), y = num(c.y, 0);
  const w = clamp(p.x - x, CALLOUT.minW, Math.max(CALLOUT.minW, Math.min(CALLOUT.maxW, bounds.w - x)));
  const h = clamp(p.y - y, CALLOUT.minH, Math.max(CALLOUT.minH, Math.min(CALLOUT.maxH, bounds.h - y)));
  return { ...c, w: r2(w), h: r2(h) };
}

export const setCalloutText = (c, text) => ({ ...c, text: String(text ?? "").slice(0, CALLOUT.maxText) });
export const setCalloutColour = (c, key) => ({ ...c, colour: calloutColour(key).key });

/* ---------------------------------------------------------------------------
 * The PDF: the same shapes as vector on a pdf-lib page. The page is in points,
 * bottom-left origin; the sheet maps on with sx, sy (as the symbols do) and
 * the drawing area sits at DRAW.x, DRAW.y on the sheet. charset: the code
 * points the font can write (font.getCharacterSet()); anything else prints
 * as "?" rather than stopping the export.
 * ------------------------------------------------------------------------- */
const hexRgb = (hex, rgb) => {
  const n = parseInt(String(hex).replace("#", ""), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};
export const pdfSafeText = (s, charset) => (charset ? [...String(s)].map((ch) => (charset.has(ch.codePointAt(0)) ? ch : "?")).join("") : String(s));

export function drawCalloutPdf(page, c, { DRAW, sx, sy, PAGE_H, colourMode, font, charset = null }, { rgb }) {
  const s = calloutShapes(c, colourMode);
  // Page points, y down from the top: drawSvgPath at (0, PAGE_H) turns them up.
  const X = (x) => r2((DRAW.x + x) * sx), Y = (y) => r2((DRAW.y + y) * sy);
  const at = { x: 0, y: PAGE_H };
  const colour = hexRgb(s.hex, rgb);
  const width = CALLOUT.stroke * sx;
  if (s.leader) {
    page.drawSvgPath(`M ${X(s.leader.x1)} ${Y(s.leader.y1)} L ${X(s.leader.x2)} ${Y(s.leader.y2)}`, { ...at, borderColor: colour, borderWidth: width });
  }
  if (s.head) {
    page.drawSvgPath(`M ${s.head.map(([x, y]) => `${X(x)} ${Y(y)}`).join(" L ")} Z`, { ...at, color: colour });
  }
  const bx = X(s.box.x), by = Y(s.box.y), bw = r2(s.box.w * sx), bh = r2(s.box.h * sy);
  const r = Math.min(s.box.r * sx, bw / 2, bh / 2);
  const box = `M ${bx + r} ${by} h ${bw - 2 * r} a ${r} ${r} 0 0 1 ${r} ${r} v ${bh - 2 * r} a ${r} ${r} 0 0 1 ${-r} ${r}`
    + ` h ${-(bw - 2 * r)} a ${r} ${r} 0 0 1 ${-r} ${-r} v ${-(bh - 2 * r)} a ${r} ${r} 0 0 1 ${r} ${-r} Z`;
  page.drawSvgPath(box, { ...at, color: rgb(1, 1, 1), borderColor: colour, borderWidth: width, borderDashArray: CALLOUT.dash.map((n) => n * sx) });
  for (const l of s.lines) {
    const text = pdfSafeText(l.text, charset);
    if (!text.trim()) continue;
    page.drawText(text, { x: X(l.x), y: r2(PAGE_H - Y(l.y)), size: CALLOUT.font * sx, font, color: colour });
  }
}
