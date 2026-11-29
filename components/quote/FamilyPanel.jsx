"use client";

import React, { useState } from "react";
import {
  FAMILIES, BOX_MATERIALS, BOX_GANGS, BOX_DEPTHS, SETTINGS, settingValue, valueOf, badPrice,
  familyLineRows, backBoxAccessories,
} from "@/lib/quoteFamilies";
import { findSymbol, SYMBOL_META } from "@/lib/symbols.jsx";

/* ============================================================================
 * FAMILY PANEL -- a family line opened up (lib/quoteFamilies.js): on the
 * Quote screen (components/SheetParts BillOfQuantities) and on the Presets
 * page (BoqTemplateEditor, presets).
 *   - What's counted: each version drawn, with its count (a count can be typed
 *     for this quote; clear it to use the drawing's again) and its price.
 *   - Prices: one price each, and a price for any version that costs more or
 *     less (blank = the one price).
 *   - The dropdowns: a priced one can add "+£ each" for each choice; the rest
 *     only print. Finish (and the back box material) follow the whole quote
 *     unless the line picks its own.
 *   - Back boxes: each accessory's box size, changeable.
 * The drawing is never changed here, and nothing is chosen for the user: the
 * dropdowns start blank (or on the quote's setting) and only print or price
 * what's picked.
 * ========================================================================= */

const gbp = (n) => "£" + (Number(n) || 0).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nameOf = (id) => {
  const s = findSymbol(id);
  return { name: (s && s.name) || SYMBOL_META[id]?.description || id, code: (s && s.code) || "" };
};
const inp = "bg-pw-surface ring-1 ring-pw-line rounded-md px-1.5 py-1 outline-none focus:ring-2 focus:ring-[#3FB7C9]/50 text-pw-ink";
const sel = "h-7 max-w-full rounded-md bg-pw-surface ring-1 ring-pw-line px-1.5 text-[12px] text-pw-ink outline-none focus:ring-2 focus:ring-[#3FB7C9]/50";
const head = "text-[9px] uppercase tracking-wider text-[#22808F] dark:text-pw-teal font-semibold";

function PriceBox({ value, onChange, label, placeholder = "—", width = "w-16" }) {
  const bad = badPrice(value);
  return (
    <span className="inline-flex items-center gap-0.5">
      <span className="text-pw-muted text-[11px]">&pound;</span>
      <input inputMode="decimal" value={value ?? ""} onChange={(e) => onChange(e.target.value)} aria-label={label} placeholder={placeholder}
        title={bad ? "Not a number, so it counts as no price" : undefined}
        className={`${inp} ${width} text-[12px] text-right tabular-nums${bad ? " ring-amber-400 bg-amber-50 dark:bg-amber-900/30" : ""}`} />
    </span>
  );
}

function CountBox({ value, drawn, onChange, label }) {
  const typed = String(value ?? "").trim() !== "";
  return (
    <input inputMode="numeric" value={value ?? ""} onChange={(e) => onChange(e.target.value)} placeholder={String(drawn)} aria-label={label}
      title={typed ? `Typed for this quote (the drawing has ${drawn}). Clear it to use the drawing's count.` : `Counted from the drawing: ${drawn}. Type to change it for this quote.`}
      className={`${inp} w-14 text-[12px] text-right tabular-nums${typed ? " italic" : ""}`} />
  );
}

export default function FamilyPanel({ line, boq = null, settings = null, onChange, presets = false }) {
  const def = FAMILIES[line.family];
  const [allVersions, setAllVersions] = useState(false);
  if (!def) return null;
  const quoteSettings = settings || (boq && boq.settings) || {};
  const patchIn = (field, key, v) => onChange({ [field]: { ...(line[field] || {}), [key]: v } });
  const setOptRate = (opt, val, v) => onChange({ optRates: { ...(line.optRates || {}), [opt]: { ...((line.optRates || {})[opt] || {}), [val]: v } } });
  const rows = !presets && boq ? familyLineRows(boq, line) : [];
  const shownRows = def.computed || allVersions ? rows : rows.filter((r) => r.drawn > 0 || r.typed);
  const hiddenRows = rows.length - shownRows.length;
  const settingLabel = (key) => {
    const s = SETTINGS.find((x) => x.key === key);
    const v = s && s.values.find((x) => x.key === settingValue(quoteSettings, key));
    return v ? v.label : "";
  };

  return (
    <div className="rounded-lg bg-pw-paper ring-1 ring-pw-line px-3 py-3 my-1 text-[12px] text-pw-ink-2 flex flex-col gap-3" data-family-panel={line.family}>
      {/* What's counted (the Quote screen only) */}
      {!presets && (
        <div>
          <div className={head}>{def.computed ? "Back boxes counted from the drawing" : "Counted from the drawing"}</div>
          {shownRows.length === 0 ? (
            <p className="mt-1 text-pw-muted">
              {def.computed ? "No accessories that sit in a back box are drawn yet." : "None drawn yet."}
            </p>
          ) : (
            <table className="mt-1 w-full border-collapse">
              <thead>
                <tr className="text-left text-pw-muted text-[9px] uppercase tracking-wider">
                  <th className="py-1 pr-2 font-semibold">{def.computed ? "Size" : "Version"}</th>
                  <th className="py-1 pr-2 font-semibold text-right w-16">Drawn</th>
                  <th className="py-1 pr-2 font-semibold text-right w-16">Qty</th>
                  <th className="py-1 pr-2 font-semibold text-right w-20">Each</th>
                  <th className="py-1 font-semibold text-right w-20">Total</th>
                </tr>
              </thead>
              <tbody>
                {shownRows.map((r) => {
                  const who = def.computed ? null : nameOf(r.key);
                  return (
                    <tr key={r.key} className={`border-t border-pw-line-2${r.qty === 0 ? " text-pw-muted" : ""}`}>
                      <td className="py-1 pr-2">
                        {def.computed ? <span>{r.size} <span className="text-pw-muted">{r.material.toLowerCase()}</span></span>
                          : <span><span className="font-medium text-pw-ink">{r.label}</span> <span className="text-pw-muted text-[10.5px]">{who.code}</span></span>}
                      </td>
                      <td className="py-1 pr-2 text-right tabular-nums">{r.drawn}</td>
                      <td className="py-1 pr-2 text-right">
                        <CountBox value={(line.typed || {})[r.key]} drawn={r.drawn} label={`Quantity of ${def.computed ? r.size : r.label}`}
                          onChange={(v) => patchIn("typed", r.key, v)} />
                      </td>
                      <td className="py-1 pr-2 text-right tabular-nums">{gbp(r.rate)}</td>
                      <td className="py-1 text-right tabular-nums font-semibold text-pw-ink">{gbp(r.qty * r.rate)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {!def.computed && (hiddenRows > 0 || allVersions) && (
            <button type="button" onClick={() => setAllVersions((o) => !o)} className="mt-1 text-[11px] font-semibold text-[#22808F] dark:text-pw-teal hover:underline">
              {allVersions ? "Show only what's drawn" : `Add a count for a version not drawn (${hiddenRows} more)`}
            </button>
          )}
        </div>
      )}

      {/* Prices */}
      <div>
        <div className={head}>Prices</div>
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <label className="inline-flex items-center gap-1.5">
            <span className="font-medium text-pw-ink">Price each</span>
            <PriceBox value={line.rate} onChange={(v) => onChange({ rate: v })} label={`Price each for ${line.item}`} width="w-20" />
          </label>
          {def.variants.length === 0 ? (
            <span className="text-pw-muted">One price for every version. The dropdowns below only print.</span>
          ) : (
            <span className="text-pw-muted">A version left blank takes this price.</span>
          )}
        </div>
        {def.variants.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1.5">
            {def.variants.map((v) => (
              <label key={v.key} className="inline-flex items-center gap-1.5">
                <span>{v.label}</span>
                <PriceBox value={(line.prices || {})[v.key]} onChange={(x) => patchIn("prices", v.key, x)} label={`Price for ${v.label}`} placeholder="same" />
              </label>
            ))}
          </div>
        )}
      </div>

      {/* Dropdowns */}
      {def.options.length > 0 && (
        <div>
          <div className={head}>Options</div>
          <div className="mt-1 flex flex-col gap-2">
            {def.options.map((opt) => {
              const own = (line.opts || {})[opt.key] || "";
              const rates = (line.optRates || {})[opt.key] || {};
              return (
                <div key={opt.key} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="w-28 shrink-0 font-medium text-pw-ink">{opt.label}</span>
                  {!opt.perRow && (
                    <select value={own && valueOf(opt, own) ? own : ""} onChange={(e) => patchIn("opts", opt.key, e.target.value)} aria-label={opt.label} className={sel}>
                      <option value="">{opt.global ? `Whole quote (${settingLabel(opt.global)})` : "— not stated"}</option>
                      {opt.values.map((v) => <option key={v.key} value={v.key}>{v.label}</option>)}
                    </select>
                  )}
                  {opt.priced ? (
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="text-pw-muted">+&pound; each{opt.appliesTo ? ` (${opt.appliesTo.map((k) => def.variants.find((v) => v.key === k)?.label.toLowerCase()).join(", ")} only)` : ""}:</span>
                      {opt.values.map((v) => (
                        <label key={v.key} className="inline-flex items-center gap-1">
                          <span className="text-[11px]">{v.label}</span>
                          <PriceBox value={rates[v.key]} onChange={(x) => setOptRate(opt.key, v.key, x)} label={`Extra each for ${opt.label} ${v.label}`} width="w-14" />
                        </label>
                      ))}
                    </span>
                  ) : (
                    <span className="text-pw-muted text-[11px]">Label only: printed on the quote, no change to the price.</span>
                  )}
                </div>
              );
            })}
            {def.boxes && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="w-28 shrink-0 font-medium text-pw-ink">Back boxes</span>
                <select value={(line.opts || {}).box || ""} onChange={(e) => patchIn("opts", "box", e.target.value)} aria-label="Back box material for this line" className={sel}>
                  <option value="">{`Whole quote (${settingLabel("boxMaterial")})`}</option>
                  {BOX_MATERIALS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
                </select>
                <span className="text-pw-muted text-[11px]">The material of this line&rsquo;s boxes on the Back boxes line.</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Back boxes: each accessory's box (the Quote screen only) */}
      {def.computed && !presets && <BoxSizes boq={boq} line={line} onChange={onChange} />}

      {/* Note */}
      <label className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="w-28 shrink-0 font-medium text-pw-ink">Note</span>
        <input value={line.note || ""} onChange={(e) => onChange({ note: e.target.value })} placeholder="Range, brand or anything else (printed after the breakdown)"
          aria-label={`Note for ${line.item}`} className={`${inp} flex-1 min-w-[200px] text-[12px]`} />
      </label>
    </div>
  );
}

// Each accessory drawn that sits in a box: its gang and depth start at the
// usual ones and can be changed (or set to no box) for this quote.
function BoxSizes({ boq, line, onChange }) {
  const list = backBoxAccessories(boq);
  if (!list.length) return null;
  const setBox = (id, patch, usual) => {
    const now = { ...((line.boxes || {})[id] || {}), ...patch };
    const same = (now.g == null || Number(now.g) === usual.g) && (now.d == null || String(now.d) === usual.d);
    const boxes = { ...(line.boxes || {}) };
    if (same) delete boxes[id]; else boxes[id] = now;
    onChange({ boxes });
  };
  return (
    <div>
      <div className={head}>Box for each accessory</div>
      <p className="mt-0.5 text-[11px] text-pw-muted">Starts at the usual box for each one. Change any to suit this job.</p>
      <table className="mt-1 w-full border-collapse">
        <tbody>
          {list.map((a) => {
            const who = nameOf(a.id);
            const changed = a.g !== a.usual.g || a.d !== a.usual.d;
            const mat = BOX_MATERIALS.find((m) => m.key === a.m);
            return (
              <tr key={a.id} className="border-t border-pw-line-2">
                <td className="py-1 pr-2"><span className="font-medium text-pw-ink">{who.name}</span> <span className="text-pw-muted text-[10.5px]">{who.code}</span> <span className="text-pw-muted">&times;{a.qty}</span></td>
                <td className="py-1 pr-2 whitespace-nowrap">
                  <select value={a.g} onChange={(e) => setBox(a.id, { g: Number(e.target.value) }, a.usual)} aria-label={`Back box gang for ${who.name}`} className={sel}>
                    <option value={0}>No box</option>
                    {BOX_GANGS.map((g) => <option key={g} value={g}>{g}G</option>)}
                  </select>{" "}
                  <select value={a.d} onChange={(e) => setBox(a.id, { d: e.target.value }, a.usual)} disabled={!a.g} aria-label={`Back box depth for ${who.name}`} className={sel}>
                    {BOX_DEPTHS.map((d) => <option key={d} value={d}>{d}mm</option>)}
                  </select>
                </td>
                <td className="py-1 pr-2 text-pw-muted text-[11px]">{a.g ? (mat ? mat.label : a.m) : ""}</td>
                <td className="py-1 text-right text-[11px]">
                  {changed
                    ? <button type="button" onClick={() => onChange({ boxes: Object.fromEntries(Object.entries(line.boxes || {}).filter(([k]) => k !== a.id)) })} className="font-semibold text-[#22808F] dark:text-pw-teal hover:underline">Usual ({a.usual.g}G {a.usual.d}mm)</button>
                    : <span className="text-pw-muted">usual</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
