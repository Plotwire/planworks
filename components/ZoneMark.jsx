import React from "react";
import { isZone, zoneShapes, zoneColour, zonePoints, zoneSideMiddles, patternTile, ZONE, ZONE_FONT, ZONE_WEIGHT } from "@/lib/zones";

/* A zone's pattern (lib/zones.js patternTile) as an SVG <pattern>: the
 * see-through colour with stripes, cross-hatch or dots over it. Nothing for a
 * plain zone. id: unique in the page (the editor and the print sheet can be
 * in it together). scale: smaller for a legend square or a picker swatch. */
export function ZonePatternDef({ id, hex, opacity, pattern, scale = 1 }) {
  const t = patternTile(pattern, opacity, scale);
  if (!t) return null;
  return (
    <pattern id={id} patternUnits="userSpaceOnUse" width={t.size} height={t.size}
             patternTransform={t.rotate ? `rotate(${t.rotate})` : undefined}>
      <rect width={t.size} height={t.size} fill={hex} fillOpacity={t.tint}/>
      {t.lines.map(([x1, y1, x2, y2], i) => (
        <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={hex} strokeOpacity={t.ink} strokeWidth={t.width}
              strokeDasharray={t.dash ? t.dash.join(" ") : undefined}/>
      ))}
      {t.dots.map(([cx, cy, r], i) => <circle key={i} cx={cx} cy={cy} r={r} fill={hex} fillOpacity={t.ink}/>)}
    </pattern>
  );
}

// A zone's fill for a shape: its colour, or its pattern (by id).
const fillOf = (s, id) => (s.pattern === "plain" ? { fill: s.hex, fillOpacity: s.opacity } : { fill: `url(#${id})` });

/* A small square of a zone's colour and pattern, as on the drawing: the
 * legend's square and the pattern pickers. A plain one is drawn exactly as
 * the legend's square always was. */
export function ZoneSwatch({ id, hex, opacity = ZONE.opacity, pattern = "plain", size = 22, box = 16, stroke = ZONE.stroke, scale = 0.55, px = size }) {
  const at = (size - box) / 2;
  const s = { hex, opacity, pattern };
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={px} height={px} style={{ flexShrink: 0 }}>
      {pattern !== "plain" && <defs><ZonePatternDef id={id} hex={hex} opacity={opacity} pattern={pattern} scale={scale}/></defs>}
      <rect x={at} y={at} width={box} height={box} {...fillOf(s, id)} stroke={hex} strokeWidth={stroke}/>
    </svg>
  );
}

/* The zones (lib/zones.js) on a floor, drawn first so they sit under
 * everything else: every zone's see-through fill (plain or patterned) and
 * solid outline, then every label on top of the fills. The editor's drawing
 * and the print sheet both draw them with this, so they match; the PDF takes
 * the print sheet's. Nothing at all when the floor has no zones; no pattern
 * definitions unless a zone has a pattern. idPrefix: keeps the editor's and
 * the print sheet's pattern ids apart. onFillDown: the editor's press on a
 * zone's fill. */
export function ZoneLayer({ annotations, onFillDown = null, idPrefix = "zone-pat" }) {
  const zones = (annotations || []).filter(isZone);
  if (!zones.length) return null;
  const shapes = zones.map((z) => ({ z, s: zoneShapes(z), id: `${idPrefix}-${z.id}` })).filter(({ s }) => s.points);
  const patterned = shapes.filter(({ s }) => s.pattern !== "plain");
  return (
    <g data-zones="">
      {patterned.length > 0 && (
        <defs>
          {patterned.map(({ s, id }) => <ZonePatternDef key={id} id={id} hex={s.hex} opacity={s.opacity} pattern={s.pattern}/>)}
        </defs>
      )}
      {shapes.map(({ z, s, id }) => (
        <polygon key={z.id} data-zone-id={z.id} points={s.points}
                 {...fillOf(s, id)} stroke={s.hex} strokeWidth={ZONE.stroke} strokeLinejoin="round"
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
    const pattern = draft.pattern || "plain";
    const shown = draft.cursor ? [...draft.points, draft.cursor] : draft.points;
    const attr = shown.map((p) => `${p.x},${p.y}`).join(" ");
    const first = draft.points[0];
    const fill = fillOf({ hex, opacity: ZONE.opacity, pattern }, "zone-pat-draft");
    ghost = (
      <g data-zone-draft="" style={{ pointerEvents: "none" }}>
        {pattern !== "plain" && <defs><ZonePatternDef id="zone-pat-draft" hex={hex} opacity={ZONE.opacity} pattern={pattern}/></defs>}
        {shown.length >= 3
          ? <polygon points={attr} {...fill} stroke={hex} strokeWidth={ZONE.stroke} strokeLinejoin="round"/>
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
