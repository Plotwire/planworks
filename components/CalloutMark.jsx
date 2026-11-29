import React from "react";
import { calloutShapes, newCallout, CALLOUT, CALLOUT_FONT, CALLOUT_WEIGHT } from "@/lib/callouts";

/* One callout (lib/callouts.js) as SVG: the arrow, then the dashed box and its
 * text on top. The editor's drawing and the print sheet both draw it with
 * this, so they match; the PDF draws the same shapes (drawCalloutPdf).
 * boxProps: the editor's press handler on the box. placeholder: shown in an
 * empty box while it's being typed (editor only, never printed). */
export function CalloutMark({ c, colourMode, boxProps = null, placeholder = null, opacity = undefined }) {
  const s = calloutShapes(c, colourMode);
  return (
    <g data-callout={c.id} opacity={opacity}>
      {s.leader && (
        <line x1={s.leader.x1} y1={s.leader.y1} x2={s.leader.x2} y2={s.leader.y2}
              stroke={s.hex} strokeWidth={CALLOUT.stroke}/>
      )}
      {s.head && <polygon points={s.head.map(([x, y]) => `${x},${y}`).join(" ")} fill={s.hex}/>}
      <rect x={s.box.x} y={s.box.y} width={s.box.w} height={s.box.h} rx={s.box.r} ry={s.box.r}
            fill="#ffffff" stroke={s.hex} strokeWidth={CALLOUT.stroke} strokeDasharray={CALLOUT.dash.join(" ")}
            {...(boxProps || {})}/>
      {s.lines.map((l, i) => (
        <text key={i} x={l.x} y={l.y} fontSize={CALLOUT.font} fontWeight={CALLOUT_WEIGHT} fontFamily={CALLOUT_FONT}
              fill={s.hex} style={{ pointerEvents: "none" }}>{l.text}</text>
      ))}
      {!s.lines.length && placeholder && (
        <text data-callout-placeholder="" x={s.box.x + CALLOUT.pad} y={s.box.y + s.box.h / 2 + 3.5} fontSize={CALLOUT.font}
              fontFamily={CALLOUT_FONT} fill="#94a3b8" style={{ pointerEvents: "none" }}>{placeholder}</text>
      )}
    </g>
  );
}

/* The editor's extras for callouts, never printed:
 *  - a selected one's outline and its two handles (the arrow tip, and the
 *    box's bottom-right corner to resize it), a steady size at any zoom;
 *  - while one is being placed, the spot chosen and (with a mouse) the box
 *    following the pointer, as it will land. */
export function CalloutEditorMarks({ selected, draft, zoom, colourMode, bounds, onHandleDown }) {
  const hs = Math.min(Math.max(1 / (zoom || 1), 0.6), 6);
  const handle = (key, x, y, mode, cursor, square = false) => (
    <g key={key} data-callout-handle={mode} style={{ pointerEvents: "all", cursor, touchAction: "none" }}
       onPointerDown={(e) => onHandleDown && onHandleDown(e, selected, mode)}>
      <circle cx={x} cy={y} r={20 * hs} fill="transparent" stroke="none"/>
      {square
        ? <rect x={x - 5.5 * hs} y={y - 5.5 * hs} width={11 * hs} height={11 * hs} rx={2 * hs} fill="#fbbf24" stroke="#d97706" strokeWidth={1.5} vectorEffect="non-scaling-stroke"/>
        : <circle cx={x} cy={y} r={6.5 * hs} fill="#fbbf24" stroke="#d97706" strokeWidth={1.5} vectorEffect="non-scaling-stroke"/>}
    </g>
  );
  let sel = null;
  if (selected) {
    const s = calloutShapes(selected, colourMode);
    const m = 3 * hs;
    sel = (
      <g data-callout-selected="">
        <rect x={s.box.x - m} y={s.box.y - m} width={s.box.w + 2 * m} height={s.box.h + 2 * m} rx={s.box.r + m}
              fill="none" stroke="#3FB7C9" strokeWidth={2.5} vectorEffect="non-scaling-stroke" opacity={0.75} style={{ pointerEvents: "none" }}/>
        {onHandleDown && handle("size", s.box.x + s.box.w, s.box.y + s.box.h, "size", "nwse-resize", true)}
        {onHandleDown && handle("tip", selected.anchorX, selected.anchorY, "tip", "grab")}
      </g>
    );
  }
  let ghost = null;
  if (draft && draft.tip) {
    const r = 4 * hs;
    ghost = (
      <g data-callout-draft="" style={{ pointerEvents: "none" }}>
        {draft.cursor && (
          <CalloutMark c={newCallout({ id: "draft", tip: draft.tip, at: draft.cursor, colour: draft.colour, bounds })}
                       colourMode={colourMode} opacity={0.55}/>
        )}
        <circle cx={draft.tip.x} cy={draft.tip.y} r={r * 2.2} fill="none" stroke="#d97706" strokeWidth={1.5} vectorEffect="non-scaling-stroke"/>
        <circle cx={draft.tip.x} cy={draft.tip.y} r={r} fill="#fbbf24" stroke="#d97706" strokeWidth={1.5} vectorEffect="non-scaling-stroke"/>
      </g>
    );
  }
  return <>{sel}{ghost}</>;
}
