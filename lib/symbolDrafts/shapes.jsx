/* ============================================================================
 * Custom symbols (8 Dec 2026): the Custom box and the Custom circle.
 *
 * A plain square or circle the user names (lib/labelledShapes.js): up to 4
 * characters inside it ("WB") and a Name for the legend and the quote
 * ("Wiska box"). The catalogue drawing is the plain shape; a placed one is
 * drawn by shapeGlyph() with its own text, everywhere a placed symbol is
 * drawn (editor, print, PDF, legend), through SheetParts symbolGlyph().
 *
 * Offered in the editor's palette to every account under "Custom symbols"
 * (components/SheetParts.jsx Palette), not through the Symbol Library ticks.
 * ========================================================================= */

"use client";

import React from "react";
import { Box, Ring, Txt } from "../symbolKit";
import { LABELLED_BOX, LABELLED_CIRCLE, shapeTextSize } from "../labelledShapes";

const SH = "shapes", GI = "General items";

const Outline = ({ circle }) => (circle ? <Ring r={17}/> : <Box x={7} y={7} w={34} h={34} r={1.5}/>);

// A placed shape with its text, centred (the y is the text's baseline).
export function shapeGlyph(id, text) {
  const circle = id === LABELLED_CIRCLE;
  const t = String(text || "");
  if (!t) return <Outline circle={circle}/>;
  const s = shapeTextSize(t, circle);
  return (
    <g>
      <Outline circle={circle}/>
      <Txt y={24 + s * 0.36} s={s}>{t}</Txt>
    </g>
  );
}

// searchWords: other words a search finds them by (their first name,
// "Labelled box / circle", is kept as one).
const ALSO = "labelled label shape";

export const SHAPE_SYMBOLS = [
  { id: LABELLED_BOX, name: "Custom box", code: "CUSTOM-BOX", category: SH, materials: GI, height: "",
    description: "Custom box", searchWords: `${ALSO} square`, svg: <Outline/> },
  { id: LABELLED_CIRCLE, name: "Custom circle", code: "CUSTOM-CIRCLE", category: SH, materials: GI, height: "",
    description: "Custom circle", searchWords: `${ALSO} round`, svg: <Outline circle/> },
];
