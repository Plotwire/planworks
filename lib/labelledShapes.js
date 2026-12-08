/* ============================================================================
 * labelledShapes.js -- the Custom box and Custom circle (8 Dec 2026).
 *
 * Two plain symbols the user names themselves: a square or a circle with up
 * to 4 characters inside ("WB") and a Name ("Wiska box") for the legend and
 * the quote. Drawn in lib/symbolDrafts/shapes.jsx; this file holds the plain
 * rules (no React), so the quote code and the tests can load it on its own.
 *
 * Kept on each placed symbol as
 *   { symbolId: "lb_box" | "lb_circle", shapeName, shapeText, ...the usual }
 * Both are optional; without them the shape is drawn plain and counts as
 * "Custom box" / "Custom circle".
 *
 * Legend: one entry per shape and name (shapeLegendKey); two names never
 * merge. Quote and materials list: one line per name (shapeQuoteKey), with no
 * price, product or range until the user types one. Never sized, specified or
 * suggested: the name is only what the user typed.
 *
 * First called the Labelled box and circle; renamed Custom on 8 Dec 2026
 * before release. The ids (lb_box, lb_circle) and this file's names keep the
 * first name, so shapes already placed (on the test link) still open.
 * ========================================================================= */

export const LABELLED_BOX = "lb_box";
export const LABELLED_CIRCLE = "lb_circle";
export const LABELLED_SHAPES = [LABELLED_BOX, LABELLED_CIRCLE];
export const isLabelledShape = (id) => id === LABELLED_BOX || id === LABELLED_CIRCLE;

export const SHAPE_NAME_MAX = 40;
export const SHAPE_TEXT_MAX = 4;

// What each one is called when the user hasn't named it.
export const SHAPE_DEFAULT_NAME = { [LABELLED_BOX]: "Custom box", [LABELLED_CIRCLE]: "Custom circle" };

// One line, no runs of spaces, at most `max` characters (whole characters,
// so an accent or emoji is never cut in half).
const oneLine = (s, max) => [...String(s ?? "").replace(/[\r\n\t]+/g, " ").replace(/ {2,}/g, " ")].slice(0, max).join("");

// As typed (kept while typing; trimmed when used).
export const cleanShapeName = (s) => oneLine(s, SHAPE_NAME_MAX);
export const cleanShapeText = (s) => oneLine(s, SHAPE_TEXT_MAX);

// The name a placed shape shows in the legend and on the quote.
export function shapeName(item) {
  const id = item && item.symbolId;
  const typed = cleanShapeName(item && item.shapeName).trim();
  return typed || SHAPE_DEFAULT_NAME[id] || "";
}

// The text drawn inside a placed shape ("" draws the plain shape).
export const shapeText = (item) => cleanShapeText(item && item.shapeText).trim();

// Names that differ only in capitals or spaces are the same name.
const nameKey = (s) => String(s || "").trim().replace(/\s+/g, " ").toLowerCase();

// The quote counts shapes by name: a box and a circle both named "Wiska box"
// are one line. Unnamed ones count as "Custom box" / "Custom circle".
export const shapeQuoteKey = (item) => `shape:${nameKey(shapeName(item))}`;
export const isShapeQuoteKey = (k) => typeof k === "string" && k.startsWith("shape:");

// The legend shows each shape with its name: a box and a circle named the
// same are two entries (they look different); two names are never merged.
export const shapeLegendKey = (item) => `${item.symbolId}:${nameKey(shapeName(item))}`;

// The font size for the text inside the 48-unit symbol box: as big as fits.
export function shapeTextSize(text, circle = false) {
  const n = [...String(text || "")].length;
  const sizes = circle ? [0, 15, 12, 9, 7.5] : [0, 16, 13, 10, 8.5];
  return sizes[Math.min(n, 4)] || 0;
}
