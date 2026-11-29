import React from "react";
import { isZone, zoneShapes, zoneColour, zonePoints, zoneSideMiddles, ZONE, ZONE_FONT, ZONE_WEIGHT } from "@/lib/zones";

/* The zones (lib/zones.js) on a floor, drawn first so they sit under
 * everything else: every zone's see-through fill and solid outline, then
 * every label on top of the fills. The editor's drawing and the print sheet
 * both draw them with this, so they match; the PDF takes the print sheet's.
 * Nothing at all when the floor has no zones. onFillDown: the editor's press
 * on a zone's fill. */
export function ZoneLayer({ annotations, onFillDown = null }) {
  const zones = (annotations || []).filter(isZone);
  if (!zones.length) return null;
  const shapes = zones.map((z) => ({ z, s: zoneShapes(z) })).filter(({ s }) => s.points);
  return (
    <g data-zones="">
      {shapes.map(({ z, s }) => (
        <polygon key={z.id} data-zone-id={z.id} points={s.points}
                 fill={s.hex} fillOpacity={s.opacity} stroke={s.hex} strokeWidth={ZONE.stroke} strokeLinejoin="round"
                 style={onFillDown ? { pointerEvents: "all" } : undefined}
                 onPointerDown={onFillDown ? (e) => onFillDown(e, z) : undefined}/>
      ))}
      {shapes.map(({ z, s }) => s.label && (
        <g key={`${z.id}-label`} data-zone-label={z.id} style={{ pointerEvents: "none" }}>
          <rect x={s.label.x} y={s.label.y} width={s.label.w} height={s.label.h} rx={3} ry={3}
                fill="#ffffff" fillOpacity={0.9} stroke={s.hex} strokeWidth={1}/>
          {s.label.lines.map((l, i) => (
            <text key={i} x={l.x} y={l.y} textAnchor="middle" fontSize={ZONE.font} fontWeight={ZONE_WEIGHT}
                  fontFamily={ZONE_FONT} fill={ZONE.labelInk}>{l.text}</text>
          ))}
        </g>
      ))}
    </g>
  );
}

/* The editor's extras for zones, above everything so they can always be
 * grabbed, and never printed:
 *  - a selected zone: its outline picked out, a round handle on each corner
 *    (the chosen corner larger, ringed) and a small "+" on each side's middle
 *    to pull out a new corner, a steady size at any zoom;
 *  - one being drawn: its corners so far, a stretch to the pointer, filled
 *    as it will be, the first corner ringed (click it to close the shape). */
export function ZoneEditorMarks({ selected, activeCorner = null, draft = null, zoom, onHandleDown = null }) {
  const hs = Math.min(Math.max(1 / (zoom || 1), 0.6), 6);
  let sel = null;
  if (selected) {
    const pts = zonePoints(selected);
    const hex = zoneColour(selected.colour).hex;
    const grab = (mode, i, x, y, child, cursor) => (
      <g key={`${mode}${i}`} data-zone-handle={mode} data-zone-corner={i}
         style={{ pointerEvents: onHandleDown ? "all" : "none", cursor, touchAction: "none" }}
         onPointerDown={onHandleDown ? (e) => onHandleDown(e, selected, mode, i) : undefined}>
        <circle cx={x} cy={y} r={18 * hs} fill="transparent" stroke="none"/>
        {child}
      </g>
    );
    sel = (
      <g data-zone-selected="">
        <polygon points={pts.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke="#3FB7C9" strokeWidth={2.5}
                 strokeDasharray="6 4" vectorEffect="non-scaling-stroke" style={{ pointerEvents: "none" }}/>
        {zoneSideMiddles(selected).map((m) => grab("side", m.i, m.x, m.y, (
          <>
            <circle cx={m.x} cy={m.y} r={5.5 * hs} fill="#ffffff" stroke={hex} strokeWidth={1.5} vectorEffect="non-scaling-stroke"/>
            <path d={`M ${m.x - 3 * hs} ${m.y} H ${m.x + 3 * hs} M ${m.x} ${m.y - 3 * hs} V ${m.y + 3 * hs}`} stroke="#1A2530" strokeWidth={1.4} vectorEffect="non-scaling-stroke"/>
          </>
        ), "copy"))}
        {pts.map((p, i) => {
          const on = activeCorner === i;
          return grab("corner", i, p.x, p.y, (
            <>
              {on && <circle cx={p.x} cy={p.y} r={11 * hs} fill="none" stroke="#d97706" strokeWidth={2} vectorEffect="non-scaling-stroke"/>}
              <circle cx={p.x} cy={p.y} r={(on ? 7.5 : 6.5) * hs} fill="#fbbf24" stroke="#d97706" strokeWidth={1.5} vectorEffect="non-scaling-stroke"/>
            </>
          ), "grab");
        })}
      </g>
    );
  }
  let ghost = null;
  if (draft && draft.points && draft.points.length) {
    const hex = zoneColour(draft.colour).hex;
    const shown = draft.cursor ? [...draft.points, draft.cursor] : draft.points;
    const attr = shown.map((p) => `${p.x},${p.y}`).join(" ");
    const first = draft.points[0];
    ghost = (
      <g data-zone-draft="" style={{ pointerEvents: "none" }}>
        {shown.length >= 3
          ? <polygon points={attr} fill={hex} fillOpacity={ZONE.opacity} stroke={hex} strokeWidth={ZONE.stroke} strokeLinejoin="round"/>
          : <polyline points={attr} fill="none" stroke={hex} strokeWidth={ZONE.stroke}/>}
        {draft.points.length >= 3 && (
          <circle cx={first.x} cy={first.y} r={11 * hs} fill="none" stroke="#d97706" strokeWidth={2} vectorEffect="non-scaling-stroke"/>
        )}
        {draft.points.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={(i === 0 ? 4.5 : 3.5) * hs} fill="#ffffff" stroke={hex} strokeWidth={1.5} vectorEffect="non-scaling-stroke"/>
        ))}
      </g>
    );
  }
  return <>{sel}{ghost}</>;
}
