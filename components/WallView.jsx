"use client";
/* ============================================================================
 * components/WallView.jsx - the Wall view sheet's screen parts (lib/wallView).
 *
 *  - WallBackdrop: the wall drawn to scale in the drawing area, in the
 *    editor and on the print page (the PDF draws the same lines as vector,
 *    drawWallPdf).
 *  - AddWallDialog: + Add -> Wall view: name, length, height, scale, grid.
 *  - WallSettings: the same settings in the Inspector, when nothing is
 *    selected on a wall view.
 * Wording: "Wall view", "wall layout", "indicative positions" - never design.
 * ========================================================================= */

import React, { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { DRAW } from "@/lib/cad/sheet";
import { WALL_SCALES, WALL_LIMITS, WALL_DEFAULT, cleanWall, wallFits, autoWallScale, wallScaleOf, wallDrawing } from "@/lib/wallView";

const fmt = (n) => Math.round(n).toLocaleString("en-GB");
const LABEL = "text-[9px] tracking-[0.2em] uppercase text-slate-500 dark:text-slate-400";
const INPUT = "w-full px-3 py-2 text-xs bg-white dark:bg-[#0E141B] rounded-lg ring-1 ring-slate-200 dark:ring-[#2A3947] focus:ring-[#3FB7C9]/40 focus:outline-none transition-all text-slate-900 dark:text-slate-100 placeholder:text-slate-400";
const chip = (on, off = false) => `px-1 py-1.5 text-[10px] tracking-wider rounded-md transition-all ${
  off ? "bg-slate-50 text-slate-300 ring-1 ring-slate-100 cursor-not-allowed dark:bg-[#1A2530] dark:text-slate-600 dark:ring-[#22303D]"
  : on ? "bg-[#D8F0F4] text-[#22808F] ring-1 ring-[#3FB7C9]/30 dark:bg-[#3FB7C9]/15 dark:text-[#5FD0E0] dark:ring-[#3FB7C9]/40"
  : "bg-slate-50 text-slate-600 dark:text-slate-300 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-[#22303D] dark:ring-[#2A3947] dark:hover:bg-[#283643]"
}`;

/* ---- The wall, drawn ------------------------------------------------------ */
// In DRAW space, under everything placed on the sheet. data-wall-view: the
// PDF hides this and draws the same lines as vector (drawWallPdf).
export function WallBackdrop({ wall, name }) {
  const prims = wallDrawing(wall, name);
  return (
    <svg data-wall-view="" width={DRAW.w} height={DRAW.h} aria-hidden="true"
         style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none", overflow: "visible" }}
         fontFamily="Helvetica, Arial, ui-sans-serif, system-ui, sans-serif">
      {prims.map((p, i) => p.t === "line" ? (
        <line key={i} x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} stroke={p.c} strokeWidth={p.w} strokeDasharray={p.dash ? p.dash.join(" ") : undefined} />
      ) : p.t === "rect" ? (
        <rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} fill={p.fill} />
      ) : (
        <text key={i} x={p.x} y={p.y} fontSize={p.s} fill={p.c} fontWeight={p.bold ? 700 : 400}
              textAnchor={p.anchor === "middle" ? "middle" : p.anchor === "end" ? "end" : "start"}>{p.text}</text>
      ))}
    </svg>
  );
}

/* ---- The PDF: the same lines and words as vector (pdf-lib) ----------------
 * at: { DRAW (sheet position of the drawing area), sx, sy (PDF points per
 * sheet unit), PAGE_H, font, fontBold, charset }; lib: { rgb }. */
export function drawWallPdf(page, wall, name, { DRAW: D, sx, sy, PAGE_H, font, fontBold, charset = null }, { rgb }) {
  const X = (x) => (D.x + x) * sx, Y = (y) => PAGE_H - (D.y + y) * sy;
  const colour = (hex) => {
    const h = String(hex).replace("#", "");
    return rgb(parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255);
  };
  const safe = (s) => (charset ? [...String(s)].map((ch) => (charset.has(ch.codePointAt(0)) ? ch : "?")).join("") : String(s));
  for (const p of wallDrawing(wall, name)) {
    if (p.t === "line") {
      page.drawLine({ start: { x: X(p.x1), y: Y(p.y1) }, end: { x: X(p.x2), y: Y(p.y2) }, thickness: p.w * sx, color: colour(p.c),
        ...(p.dash ? { dashArray: p.dash.map((n) => n * sx) } : {}) });
    } else if (p.t === "rect") {
      page.drawRectangle({ x: X(p.x), y: Y(p.y + p.h), width: p.w * sx, height: p.h * sy, color: colour(p.fill) });
    } else {
      const f = p.bold ? fontBold : font, size = p.s * sx, text = safe(p.text);
      const w = f.widthOfTextAtSize(text, size);
      const x = p.anchor === "middle" ? X(p.x) - w / 2 : p.anchor === "end" ? X(p.x) - w : X(p.x);
      page.drawText(text, { x, y: Y(p.y), size, font: f, color: colour(p.c) });
    }
  }
}

/* ---- A typed size in mm ---------------------------------------------------
 * Whole mm; kept as typed while typing, committed on Enter or leaving the
 * box (Escape puts the old figure back). */
function MmInput({ id, value, onCommit, disabled = false, label }) {
  const [text, setText] = useState(String(value));
  // Escape: leave the box without committing what was typed.
  const skip = useRef(false);
  useEffect(() => { setText(String(value)); }, [value]);
  const commit = () => {
    if (skip.current) { skip.current = false; setText(String(value)); return; }
    const n = Number(text);
    if (text.trim() === "" || !Number.isFinite(n)) { setText(String(value)); return; }
    // A size refused (out of range) puts the old figure back.
    if (Math.round(n) !== value && onCommit(Math.round(n)) === false) setText(String(value));
  };
  return (
    <div className="flex items-center gap-2">
      <input id={id} type="text" inputMode="numeric" aria-label={label} value={text} disabled={disabled}
        onChange={(e) => setText(e.target.value.replace(/[^0-9]/g, ""))}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { skip.current = true; e.currentTarget.blur(); } }}
        className={`${INPUT} text-right tabular-nums`} />
      <span className="text-[10px] text-slate-400 w-6">mm</span>
    </div>
  );
}

const inRange = (v, [lo, hi]) => Number.isFinite(v) && v >= lo && v <= hi;
const rangeNote = ([lo, hi]) => `Between ${fmt(lo)} and ${fmt(hi)} mm.`;

// Auto, then each scale: one the wall is too big for at A3 can't be picked.
function ScaleChoice({ wall, value, onPick, disabled = false }) {
  const auto = autoWallScale(wall);
  return (
    <div role="radiogroup" aria-label="Scale" className="grid grid-cols-4 gap-1.5">
      <button type="button" role="radio" aria-checked={value === "auto"} disabled={disabled}
        onClick={() => onPick("auto")} className={chip(value === "auto")}>Auto · 1:{auto}</button>
      {WALL_SCALES.map((s) => {
        const fits = wallFits(wall, s);
        return (
          <button key={s} type="button" role="radio" aria-checked={value === s} disabled={disabled || !fits}
            title={fits ? `1:${s} on A3` : `Too big for A3 at 1:${s}`}
            onClick={() => fits && onPick(s)} className={chip(value === s, !fits)}>1:{s}</button>
        );
      })}
    </div>
  );
}

function GridSwitch({ on, onChange, disabled = false }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label="Faint grid on the wall" disabled={disabled} onClick={() => onChange(!on)}
      className="flex items-center justify-between w-full text-[11.5px] text-slate-700 dark:text-slate-200">
      <span>Faint grid on the wall</span>
      <span className={`relative inline-block w-9 h-5 rounded-full transition-colors ${on ? "bg-[#2C97A8]" : "bg-slate-300 dark:bg-[#2A3947]"}`}>
        <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${on ? "left-[18px]" : "left-0.5"}`} />
      </span>
    </button>
  );
}

/* ---- + Add -> Wall view --------------------------------------------------- */
export function AddWallDialog({ defaultName = "Wall A", onAdd, onClose }) {
  const [name, setName] = useState(defaultName);
  const [length, setLength] = useState(String(WALL_DEFAULT.length));
  const [height, setHeight] = useState(String(WALL_DEFAULT.height));
  const [scale, setScale] = useState("auto");
  const [grid, setGrid] = useState(true);
  const L = Number(length), H = Number(height);
  const okL = inRange(L, WALL_LIMITS.length), okH = inRange(H, WALL_LIMITS.height);
  const wall = cleanWall({ length: okL ? L : WALL_DEFAULT.length, height: okH ? H : WALL_DEFAULT.height, scale, grid });
  // A picked scale the new size no longer fits goes back to Auto.
  useEffect(() => { if (scale !== "auto" && !wallFits(wall, scale)) setScale("auto"); }, [wall.length, wall.height]); // eslint-disable-line react-hooks/exhaustive-deps
  const ok = okL && okH && name.trim().length > 0;
  const add = () => { if (ok) onAdd(name.trim().slice(0, 60), cleanWall({ length: L, height: H, scale, grid })); };
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[70] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Add a wall view" data-add-wall="" onClick={(e) => e.stopPropagation()}
        className="bg-pw-surface rounded-2xl ring-1 ring-pw-line w-full max-w-[420px] max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-pw-ink">
        <div className="flex items-center justify-between px-5 h-14 bg-[#2C3E50] shrink-0">
          <div className="text-white font-semibold text-[15px]" style={{ fontFamily: "var(--font-space-grotesk), sans-serif" }}>Add a wall view</div>
          <button onClick={onClose} aria-label="Close" className="text-pw-muted-2 hover:text-white"><X size={18}/></button>
        </div>
        <form className="flex-1 overflow-y-auto px-5 py-4 space-y-4" onSubmit={(e) => { e.preventDefault(); add(); }}>
          <p className="text-[12.5px] leading-relaxed text-pw-ink-2">
            One wall of a room, drawn to scale on its own sheet, for a wall layout: where equipment and symbols go on it. Indicative positions only.
          </p>
          <div>
            <label htmlFor="wall-name" className={`${LABEL} mb-1.5 block`}>Name</label>
            <input id="wall-name" type="text" value={name} maxLength={60} onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Wall A - Plant room" className={INPUT} autoFocus />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="wall-length" className={`${LABEL} mb-1.5 block`}>Wall length</label>
              <div className="flex items-center gap-2">
                <input id="wall-length" type="text" inputMode="numeric" value={length} onChange={(e) => setLength(e.target.value.replace(/[^0-9]/g, ""))}
                  className={`${INPUT} text-right tabular-nums`} />
                <span className="text-[10px] text-slate-400">mm</span>
              </div>
              {!okL && <div className="text-[10px] text-red-600 dark:text-red-300 mt-1">{rangeNote(WALL_LIMITS.length)}</div>}
            </div>
            <div>
              <label htmlFor="wall-height" className={`${LABEL} mb-1.5 block`}>Wall height</label>
              <div className="flex items-center gap-2">
                <input id="wall-height" type="text" inputMode="numeric" value={height} onChange={(e) => setHeight(e.target.value.replace(/[^0-9]/g, ""))}
                  className={`${INPUT} text-right tabular-nums`} />
                <span className="text-[10px] text-slate-400">mm</span>
              </div>
              {!okH && <div className="text-[10px] text-red-600 dark:text-red-300 mt-1">{rangeNote(WALL_LIMITS.height)}</div>}
            </div>
          </div>
          <div>
            <div className={`${LABEL} mb-1.5`}>Scale</div>
            <ScaleChoice wall={wall} value={scale} onPick={setScale} />
            <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
              Auto picks the largest scale the wall fits on A3 at. The title block shows this sheet&rsquo;s scale.
            </div>
          </div>
          <GridSwitch on={grid} onChange={setGrid} />
          <div className="flex items-center justify-end gap-2 pt-1">
            <button type="button" onClick={onClose} className="pw-btn is-plain is-sm">Cancel</button>
            <button type="submit" disabled={!ok} data-add-wall-confirm="" className="pw-btn is-primary is-sm disabled:opacity-50">Add wall view</button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ---- The Inspector, nothing selected on a wall view ---------------------- */
// onChange(newWall): one change (one undo step) per commit.
export function WallSettings({ wall, onChange = null }) {
  const w = cleanWall(wall), disabled = !onChange;
  const set = (patch) => { if (onChange) onChange(cleanWall({ ...w, ...patch })); };
  const sizeOk = (key, v) => inRange(v, WALL_LIMITS[key]);
  const [bad, setBad] = useState(null);
  const commitSize = (key) => (v) => {
    if (!sizeOk(key, v)) { setBad(key); return false; }
    setBad(null);
    const next = { ...w, [key]: v };
    // A picked scale the new size doesn't fit goes back to Auto.
    set(w.scale !== "auto" && !wallFits(next, w.scale) ? { [key]: v, scale: "auto" } : { [key]: v });
  };
  return (
    <div data-wall-settings="" className="mb-5 space-y-3">
      <div className="text-slate-500 dark:text-slate-400 uppercase tracking-[0.2em] text-[9px]">Wall view</div>
      <div className="text-slate-600 dark:text-slate-300">
        {fmt(w.length)} &times; {fmt(w.height)} mm at 1:{wallScaleOf(w)}. Everything on the wall keeps its place (from the left end and the floor) when you change these.
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="wall-set-length" className={`${LABEL} mb-1.5 block`}>Length</label>
          <MmInput id="wall-set-length" label="Wall length" value={w.length} onCommit={commitSize("length")} disabled={disabled} />
        </div>
        <div>
          <label htmlFor="wall-set-height" className={`${LABEL} mb-1.5 block`}>Height</label>
          <MmInput id="wall-set-height" label="Wall height" value={w.height} onCommit={commitSize("height")} disabled={disabled} />
        </div>
      </div>
      {bad && <div className="text-[10px] text-red-600 dark:text-red-300">{rangeNote(WALL_LIMITS[bad])}</div>}
      <div>
        <div className={`${LABEL} mb-1.5`}>Scale</div>
        <ScaleChoice wall={w} value={w.scale} onPick={(s) => set({ scale: s })} disabled={disabled} />
      </div>
      <GridSwitch on={w.grid} onChange={(g) => set({ grid: g })} disabled={disabled} />
    </div>
  );
}
