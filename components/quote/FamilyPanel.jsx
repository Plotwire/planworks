"use client";

import React, { useState } from "react";
import { Plus, X } from "lucide-react";
import {
  FAMILIES, BOX_GANGS, BOX_DEPTHS, BOX_MATERIALS, DEFAULT_MATERIAL, PRESET_BOX_TYPES, RANGE_MAX, DESC_MAX,
  badPrice, price, familyRows, backBoxRows, boxShare, partsOf, partRange, toPart, priceValue, pricePatch, boxKey, boxLabel, parseBoxKey,
  cleanText, rangeKey, rangeSuggestions, rememberRange,
} from "@/lib/quoteFamilies";
import { useApp } from "@/components/AppShell";

/* ============================================================================
 * FAMILY PANEL -- a family line opened up (lib/quoteFamilies.js).
 * On the Quote screen (components/SheetParts BillOfQuantities):
 *   - only what's drawn: one row per type ("Double x4"), with its price each;
 *     labels that don't change the price in brackets ("2 left, 2 right");
 *   - every row: a Product / range and a Description, typed or picked (the
 *     account's ranges are offered as you type), and Split to share the row's
 *     count across parts, each with its own range, description and price;
 *   - "+ Add type" for a type that isn't drawn (rare), with a count;
 *   - Back boxes: a list by box type, counted from the accessories drawn;
 *     each row's type and count can be changed, and rows added.
 * On the Presets page (BoqTemplateEditor, presets): every type with its price,
 * and a price for a type in a Product / range if wanted.
 * Plotwire never chooses: it counts what's drawn and prices what's typed.
 * ========================================================================= */

const gbp = (n) => "£" + (Number(n) || 0).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const inp = "bg-pw-surface ring-1 ring-pw-line rounded-md px-1.5 py-1 outline-none focus:ring-2 focus:ring-[#3FB7C9]/50 text-pw-ink";
const sel = "h-7 max-w-full rounded-md bg-pw-surface ring-1 ring-pw-line px-1.5 text-[12px] text-pw-ink outline-none focus:ring-2 focus:ring-[#3FB7C9]/50";
const link = "inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#22808F] dark:text-pw-teal hover:underline";
const th = "py-1 pr-2 text-left text-[9px] uppercase tracking-wider text-pw-muted font-semibold";

function PriceBox({ value, onChange, label, placeholder = "—" }) {
  const bad = badPrice(value);
  return (
    <span className="inline-flex items-center gap-0.5">
      <span className="text-pw-muted text-[11px]">&pound;</span>
      <input inputMode="decimal" value={value ?? ""} onChange={(e) => onChange(e.target.value)} aria-label={label} placeholder={placeholder}
        title={bad ? "Not a number, so it counts as no price" : undefined}
        className={`${inp} w-20 text-[12px] text-right tabular-nums${bad ? " ring-amber-400 bg-amber-50 dark:bg-amber-900/30" : ""}`} />
    </span>
  );
}
function CountBox({ value, onChange, label, placeholder = "" }) {
  return (
    <input inputMode="numeric" value={value ?? ""} onChange={(e) => onChange(e.target.value)} aria-label={label} placeholder={placeholder}
      className={`${inp} w-12 text-[12px] text-right tabular-nums`} />
  );
}
const IconX = ({ onClick, label }) => (
  <button type="button" onClick={onClick} aria-label={label} title={label} className="p-1 text-pw-muted-2 hover:text-red-500"><X size={13} /></button>
);

export default function FamilyPanel({ line, boq = null, onChange, presets = false }) {
  const def = FAMILIES[line.family];
  if (!def) return null;
  const counts = (boq && boq.counts) || {};
  return (
    <div className="rounded-lg bg-pw-paper ring-1 ring-pw-line px-3 py-2.5 my-1 text-[12px] text-pw-ink-2" data-family-panel={line.family}>
      {def.computed
        ? (presets ? <PresetBoxes line={line} onChange={onChange} /> : <QuoteBoxes line={line} counts={counts} onChange={onChange} />)
        : (presets ? <PresetTypes line={line} def={def} onChange={onChange} /> : <QuoteRows line={line} def={def} counts={counts} onChange={onChange} />)}
    </div>
  );
}

// ---- The Quote screen: only what's drawn ------------------------------------------
// The ranges offered as a Product / range is typed (lib/quoteFamilies.js
// rangeSuggestions), and remembering a new one for the account when its box
// is left. Offered only: Plotwire never fills a range in.
function useRanges(line) {
  const { boqPrefs, saveBoqPrefs } = useApp();
  const mine = (boqPrefs && boqPrefs.ranges) || [];
  const remember = (v) => {
    const next = rememberRange(mine, v);
    if (next !== mine && saveBoqPrefs) saveBoqPrefs({ ranges: next });
  };
  return { suggestions: rangeSuggestions(mine, line), remember };
}
function RangeList({ id, suggestions }) {
  return <datalist id={id}>{suggestions.map((n) => <option key={n} value={n} />)}</datalist>;
}
const listIdOf = (line, where) => `pw-ranges-${where}-${String(line.id || line.family).replace(/[^\w-]/g, "")}`;

// Every row: its type and count; then, for each part (one unless split), its
// Product / range, Description, price each and total. Split shares the row's
// count across parts; the first part takes whatever's left.
function QuoteRows({ line, def, counts, onChange }) {
  const [adding, setAdding] = useState(false);
  const { suggestions, remember } = useRanges(line);
  const listId = listIdOf(line, "q");
  const rows = familyRows(line, counts);
  const shown = new Set(rows.map((r) => r.t));
  const addable = def.types.filter((t) => !shown.has(t.key));
  const setParts = (t, parts) => onChange({ rows: { ...(line.rows || {}), [t]: { parts } } });
  const split = (t) => setParts(t, [...partsOf(line, t).map(toPart), { range: "", desc: "", qty: "1" }]);
  // A part as saved (a finish saved before ranges becomes its range by name).
  const editPart = (t, i, patch) => setParts(t, partsOf(line, t).map((p, k) => (k === i ? { ...toPart(p), ...patch } : p)));
  const dropPart = (t, i) => setParts(t, partsOf(line, t).filter((_, k) => k !== i));
  // What's in a part's boxes: as typed (spaces and all) once typed.
  const rawOf = (t, i) => partsOf(line, t)[i] || {};
  const rangeText = (t, i) => { const p = rawOf(t, i); return typeof p.range === "string" ? p.range : partRange(p); };
  const addType = (t) => {
    if (!t) return;
    onChange({ added: [...(line.added || []), t], typed: { ...(line.typed || {}), [t]: "1" } });
    setAdding(false);
  };
  const removeAdded = (t) => {
    const { [t]: _a, ...typed } = line.typed || {};
    const { [t]: _b, ...rowsLeft } = line.rows || {};
    onChange({ added: (line.added || []).filter((x) => x !== t), typed, rows: rowsLeft });
  };
  return (
    <div>
      {rows.length === 0 ? (
        <p className="py-1 text-pw-muted">None drawn yet.</p>
      ) : (
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className={th}>Type</th>
              <th className={th}>Product / range</th>
              <th className={th}>Description</th>
              <th className={`${th} text-right`}>Price each</th>
              <th className={`${th} text-right w-20`}>Total</th>
              <th className="w-8"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => r.parts.map((p, i) => {
              const what = `${r.label}${r.parts.length > 1 ? ` (part ${i + 1})` : ""}`;
              return (
                <tr key={`${r.t}-${i}`} className={i === 0 ? "border-t border-pw-line-2" : ""} data-family-row={r.t} data-family-part={i}>
                  <td className="py-1 pr-2 align-middle">
                    {i === 0 ? (
                      <span className="inline-flex flex-wrap items-center gap-x-1.5">
                        <span className="font-medium text-pw-ink">{r.label}</span>
                        {r.added
                          ? <span className="inline-flex items-center gap-1 text-pw-muted">&times;<CountBox value={(line.typed || {})[r.t]} onChange={(v) => onChange({ typed: { ...(line.typed || {}), [r.t]: v } })} label={`How many ${r.label}`} /></span>
                          : <span className="tabular-nums text-pw-ink">&times;{r.count}</span>}
                        {r.type.sub && r.subs.length > 0 && <span className="text-pw-muted text-[11px]">({r.subs.join(", ")})</span>}
                        {/* Split sits by the type it splits (by the price, it read like splitting the price). */}
                        <button type="button" onClick={() => split(r.t)} className={`${link} ml-1`} data-split title={`Share the ${r.count} across ranges or descriptions`}>Split</button>
                        {r.parts.length > 1 && (r.over
                          ? <span data-part-left className="text-[11px] font-semibold text-amber-700 dark:text-amber-300" title="The split parts below add up to more than this row's count">split parts add up to more than {r.count}</span>
                          : <span data-part-left className="text-[11px] text-pw-muted tabular-nums" title={`${r.count} in all, less the parts split off below`}>{p.qty} left of {r.count}</span>)}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 pl-3 text-pw-muted">
                        <span aria-hidden="true">&#8627;</span>&times;
                        <CountBox value={rawOf(r.t, i).qty} onChange={(v) => editPart(r.t, i, { qty: v })} label={`How many ${r.label} in part ${i + 1}`} />
                      </span>
                    )}
                  </td>
                  <td className="py-1 pr-2 align-middle">
                    <input list={listId} value={rangeText(r.t, i)} maxLength={RANGE_MAX} onChange={(e) => editPart(r.t, i, { range: e.target.value })}
                      onBlur={(e) => remember(e.target.value)} placeholder="Type or pick" aria-label={`Product / range for ${what}`} data-range
                      className={`${inp} w-full min-w-[7rem] text-[12px]`} />
                  </td>
                  <td className="py-1 pr-2 align-middle">
                    <input value={rawOf(r.t, i).desc || ""} maxLength={DESC_MAX} onChange={(e) => editPart(r.t, i, { desc: e.target.value })}
                      placeholder="Size, type, notes" aria-label={`Description for ${what}`} data-desc
                      className={`${inp} w-full min-w-[7rem] text-[12px]`} />
                  </td>
                  <td className="py-1 pr-2 text-right align-middle">
                    <PriceBox value={priceValue(line, r.t, p)} onChange={(v) => onChange(pricePatch(line, r.t, p, v))}
                      label={`Price each for ${r.label}${p.range ? `, ${p.range}` : ""}`}
                      placeholder={p.range && price((line.prices || {})[r.t]) ? gbp(price(line.prices[r.t])).slice(1) : "—"} />
                  </td>
                  <td className="py-1 pr-2 text-right tabular-nums font-semibold text-pw-ink align-middle">{gbp(p.qty * p.rate)}</td>
                  <td className="py-1 text-right align-middle whitespace-nowrap">
                    {i > 0 && <IconX onClick={() => dropPart(r.t, i)} label={`Remove part ${i + 1} of ${r.label}`} />}
                    {i === 0 && r.added && <IconX onClick={() => removeAdded(r.t)} label={`Remove ${r.label}`} />}
                  </td>
                </tr>
              );
            }))}
          </tbody>
        </table>
      )}
      <RangeList id={listId} suggestions={suggestions} />
      {addable.length > 0 && (
        <div className="mt-1.5">
          {adding ? (
            <select autoFocus defaultValue="" onChange={(e) => addType(e.target.value)} onBlur={() => setAdding(false)} aria-label="Add a type that isn't drawn" className={sel}>
              <option value="" disabled>Choose a type&hellip;</option>
              {addable.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
            </select>
          ) : (
            <button type="button" onClick={() => setAdding(true)} className={link}><Plus size={12} /> Add type</button>
          )}
        </div>
      )}
    </div>
  );
}

// The Back boxes line: a list by box type, counted from the accessories drawn.
function BoxTypePick({ g, d, m, onPick, label }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <select value={g} onChange={(e) => onPick({ g: Number(e.target.value) })} aria-label={`${label}: gang`} className={sel}>
        {BOX_GANGS.map((x) => <option key={x} value={x}>{x}G</option>)}
      </select>
      <select value={d} onChange={(e) => onPick({ d: e.target.value })} aria-label={`${label}: depth`} className={sel}>
        {BOX_DEPTHS.map((x) => <option key={x} value={x}>{x}mm</option>)}
      </select>
      <select value={m} onChange={(e) => onPick({ m: e.target.value })} aria-label={`${label}: material`} className={sel}>
        {BOX_MATERIALS.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
      </select>
    </span>
  );
}

// A back box row: its size (gang and depth), its count (the drawing's unless
// typed), and Split beside them, to share the count across materials ("2G
// 35mm x13": 9 metal, 4 dry-lining), each material with its own price.
function QuoteBoxes({ line, counts, onChange }) {
  const rows = backBoxRows(line, counts);
  const edits = line.boxEdits || {};
  const extra = line.boxExtra || [];
  const rawOf = (r) => (r.auto ? edits[r.id] : extra.find((x) => x.id === r.id)) || {};
  const editRow = (r, patch) => (r.auto
    ? onChange({ boxEdits: { ...edits, [r.id]: { ...(edits[r.id] || {}), ...patch } } })
    : onChange({ boxExtra: extra.map((x) => (x.id === r.id ? { ...x, ...patch } : x)) }));
  const splitOf = (r) => (Array.isArray(rawOf(r).parts) ? rawOf(r).parts : []);
  // A new part: one box, the row's size in a material it hasn't got yet;
  // its gang, depth, material and count can all then be changed.
  const split = (r) => {
    const used = new Set(r.parts.filter((p) => p.g === r.g && p.d === r.d).map((p) => p.m));
    const next = BOX_MATERIALS.find((m) => !used.has(m.key)) || BOX_MATERIALS[1];
    editRow(r, { parts: [...splitOf(r), { g: r.g, d: r.d, m: next.key, qty: "1" }] });
  };
  // Part 0 is the row's own type; the rest are its split, each a full box type.
  const editPart = (r, i, patch) => (i === 0 ? editRow(r, patch) : editRow(r, { parts: splitOf(r).map((p, k) => (k === i - 1 ? { ...p, ...patch } : p)) }));
  const dropPart = (r, i) => editRow(r, { parts: splitOf(r).filter((_, k) => k !== i - 1) });
  const addRow = () => onChange({ boxExtra: [...extra, { id: `x${Date.now().toString(36)}`, g: 1, d: "35", m: DEFAULT_MATERIAL, qty: "1" }] });
  return (
    <div>
      {rows.length === 0 ? (
        <p className="py-1 text-pw-muted">No accessories that sit in a back box are drawn yet.</p>
      ) : (
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className={th}>Box</th>
              <th className={th}>Material</th>
              <th className={`${th} text-right`}>Price each</th>
              <th className={`${th} text-right w-20`}>Total</th>
              <th className="w-8"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => r.parts.map((p, i) => (
              <tr key={`${r.id}-${i}`} className={i === 0 ? "border-t border-pw-line-2" : ""} data-box-row={p.key}>
                <td className="py-1 pr-2 align-middle">
                  {i === 0 ? (
                    <span className="inline-flex flex-wrap items-center gap-1">
                      <select value={r.g} onChange={(e) => editRow(r, { g: Number(e.target.value) })} aria-label={`${r.size}: gang`} className={sel}>
                        {BOX_GANGS.map((x) => <option key={x} value={x}>{x}G</option>)}
                      </select>
                      <select value={r.d} onChange={(e) => editRow(r, { d: e.target.value })} aria-label={`${r.size}: depth`} className={sel}>
                        {BOX_DEPTHS.map((x) => <option key={x} value={x}>{x}mm</option>)}
                      </select>
                      <span className="inline-flex items-center gap-1 text-pw-muted">&times;
                        <CountBox value={rawOf(r).qty} onChange={(v) => editRow(r, { qty: v })} placeholder={r.auto ? String(r.drawn) : ""} label={`How many ${r.size}`} />
                      </span>
                      <button type="button" onClick={() => split(r)} className={`${link} ml-1`} data-split title={`Split off some of the ${r.qty} as another box type`}>Split</button>
                    </span>
                  ) : (
                    // A split part: a box type of its own (gang and depth here,
                    // material and count beside).
                    <span className="inline-flex flex-wrap items-center gap-1 pl-3" data-box-part={i}>
                      <span className="text-pw-muted" aria-hidden="true">&#8627;</span>
                      <select value={p.g} onChange={(e) => editPart(r, i, { g: Number(e.target.value), d: p.d, m: p.m })} aria-label={`Split part ${i} of ${r.size}: gang`} className={sel}>
                        {BOX_GANGS.map((x) => <option key={x} value={x}>{x}G</option>)}
                      </select>
                      <select value={p.d} onChange={(e) => editPart(r, i, { d: e.target.value, g: p.g, m: p.m })} aria-label={`Split part ${i} of ${r.size}: depth`} className={sel}>
                        {BOX_DEPTHS.map((x) => <option key={x} value={x}>{x}mm</option>)}
                      </select>
                    </span>
                  )}
                </td>
                <td className="py-1 pr-2 align-middle">
                  <span className="inline-flex flex-wrap items-center gap-1.5">
                    <select value={p.m} onChange={(e) => editPart(r, i, i === 0 ? { m: e.target.value } : { m: e.target.value, g: p.g, d: p.d })} aria-label={i === 0 ? `${r.size}: material` : `Split part ${i} of ${r.size}: material`} className={sel}>
                      {BOX_MATERIALS.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
                    </select>
                    {r.parts.length > 1 && (i === 0 ? (() => {
                      // What's left of the row's count for its own type, said in words.
                      const s = boxShare(r);
                      return s.over
                        ? <span data-box-left className="text-[11px] font-semibold text-amber-700 dark:text-amber-300" title="The split rows below add up to more than this row's count">split rows add up to {s.split}, more than {r.qty}</span>
                        : <span data-box-left className="text-[11px] text-pw-muted tabular-nums" title={`${r.qty} in all, less the ${s.split} split off below`}>{s.left} left of {r.qty}</span>;
                    })() : (
                      <span className="inline-flex items-center gap-1 text-pw-muted">&times;<CountBox value={(splitOf(r)[i - 1] || {}).qty} onChange={(v) => editPart(r, i, { qty: v, g: p.g, d: p.d, m: p.m })} label={`How many ${p.label}`} /></span>
                    ))}
                  </span>
                </td>
                <td className="py-1 pr-2 text-right align-middle">
                  <PriceBox value={(line.prices || {})[p.key] ?? ""} onChange={(v) => onChange({ prices: { ...(line.prices || {}), [p.key]: v } })} label={`Price each for ${p.label}`} />
                </td>
                <td className="py-1 pr-2 text-right tabular-nums font-semibold text-pw-ink align-middle">{gbp(p.qty * p.rate)}</td>
                <td className="py-1 text-right align-middle">
                  {i > 0 && <IconX onClick={() => dropPart(r, i)} label={`Remove ${p.label}`} />}
                  {i === 0 && !r.auto && <IconX onClick={() => onChange({ boxExtra: extra.filter((x) => x.id !== r.id) })} label={`Remove ${r.size}`} />}
                </td>
              </tr>
            )))}
          </tbody>
        </table>
      )}
      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1">
        <button type="button" onClick={addRow} className={link}><Plus size={12} /> Add type</button>
        <span className="text-[11px] text-pw-muted">Counted from the accessories drawn, at their usual box. Change any box type or count to suit.</span>
      </div>
    </div>
  );
}

// ---- The Presets page: every type, to set its price ------------------------------
// A range's name in its price row: changed when its box is left (so typing
// never merges two rows); left as it was when blank or already on this type.
function RangeName({ name, taken, onRename, label, listId, remember }) {
  const [text, setText] = useState(name);
  const [was, setWas] = useState(name);
  if (was !== name) { setWas(name); setText(name); }
  const commit = () => {
    const n = cleanText(text, RANGE_MAX);
    if (n && n !== name && !taken.some((x) => x !== name && rangeKey(x) === n.toLowerCase())) { onRename(n); remember(n); } else setText(name);
  };
  return (
    <input list={listId} value={text} maxLength={RANGE_MAX} autoFocus={!name} onChange={(e) => setText(e.target.value)} onBlur={commit}
      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} placeholder="Type or pick" aria-label={label} data-range
      className={`${inp} w-full min-w-[8rem] text-[12px]`} />
  );
}

// Every type with its price; and, if wanted, a price for a type in a Product
// / range, used when that range is typed or picked on a quote (any other
// range takes the type's price).
function PresetTypes({ line, def, onChange }) {
  const { suggestions, remember } = useRanges(line);
  const listId = listIdOf(line, "p");
  const rp = line.rangePrices || {};
  const setRangePrices = (t, byRange) => onChange({ rangePrices: { ...rp, [t]: byRange } });
  // A new range price: a blank name to type (one at a time).
  const addRange = (t) => { const have = rp[t] || {}; if (!("" in have)) setRangePrices(t, { ...have, "": "" }); };
  const renameRange = (t, from, to) => setRangePrices(t, Object.fromEntries(Object.entries(rp[t] || {}).map(([k, v]) => (k === from ? [to, v] : [k, v]))));
  const dropRange = (t, k) => setRangePrices(t, Object.fromEntries(Object.entries(rp[t] || {}).filter(([x]) => x !== k)));
  return (
    <div>
      <table className="w-full border-collapse">
        <thead>
          <tr><th className={th}>Type</th><th className={`${th} text-right`}>Price each</th><th className="w-32"></th></tr>
        </thead>
        <tbody>
          {def.types.map((t) => (
            <React.Fragment key={t.key}>
              <tr className="border-t border-pw-line-2" data-family-row={t.key}>
                <td className="py-1 pr-2 font-medium text-pw-ink">{t.label}</td>
                <td className="py-1 pr-2 text-right">
                  <PriceBox value={(line.prices || {})[t.key] ?? ""} onChange={(v) => onChange({ prices: { ...(line.prices || {}), [t.key]: v } })} label={`Price each for ${t.label}`} />
                </td>
                <td className="py-1 text-right">
                  {!("" in (rp[t.key] || {})) && (
                    <button type="button" onClick={() => addRange(t.key)} className={link} data-add-range><Plus size={12} /> Range price</button>
                  )}
                </td>
              </tr>
              {Object.entries(rp[t.key] || {}).map(([k, v]) => (
                <tr key={`${t.key}-${k}`} data-range-row={t.key}>
                  <td className="py-1 pr-2 pl-3">
                    <span className="inline-flex w-full items-center gap-1">
                      <span className="text-pw-muted" aria-hidden="true">&#8627;</span>
                      <RangeName name={k} taken={Object.keys(rp[t.key] || {})} onRename={(n) => renameRange(t.key, k, n)} remember={remember}
                        label={`Product / range for ${t.label}`} listId={listId} />
                    </span>
                  </td>
                  <td className="py-1 pr-2 text-right">
                    <PriceBox value={v} onChange={(x) => setRangePrices(t.key, { ...(rp[t.key] || {}), [k]: x })} label={`Price each for ${t.label}${k ? ` in ${k}` : ""}`} />
                  </td>
                  <td className="py-1 text-right">
                    <IconX onClick={() => dropRange(t.key, k)} label="Remove this range price" />
                  </td>
                </tr>
              ))}
            </React.Fragment>
          ))}
        </tbody>
      </table>
      <RangeList id={listId} suggestions={suggestions} />
      <p className="mt-1.5 text-[11px] text-pw-muted">A range price is used when that Product / range is typed or picked on a quote; any other range takes the type&rsquo;s price.</p>
    </div>
  );
}

function PresetBoxes({ line, onChange }) {
  const [pick, setPick] = useState({ g: 1, d: "35", m: "dry" });
  const prices = line.prices || {};
  const keys = [...new Set([...PRESET_BOX_TYPES, ...Object.keys(prices).filter((k) => parseBoxKey(k))])];
  const add = () => { const k = boxKey(pick.g, pick.d, pick.m); if (!(k in prices)) onChange({ prices: { ...prices, [k]: "" } }); };
  return (
    <div>
      <table className="w-full border-collapse">
        <thead><tr><th className={th}>Box</th><th className={`${th} text-right`}>Price each</th><th className="w-8"></th></tr></thead>
        <tbody>
          {keys.map((k) => (
            <tr key={k} className="border-t border-pw-line-2" data-box-row={k}>
              <td className="py-1 pr-2 font-medium text-pw-ink">{boxLabel(k)}</td>
              <td className="py-1 pr-2 text-right">
                <PriceBox value={prices[k] ?? ""} onChange={(v) => onChange({ prices: { ...prices, [k]: v } })} label={`Price each for ${boxLabel(k)}`} />
              </td>
              <td className="py-1 text-right">
                {!PRESET_BOX_TYPES.includes(k) && <IconX onClick={() => onChange({ prices: Object.fromEntries(Object.entries(prices).filter(([x]) => x !== k)) })} label={`Remove ${boxLabel(k)}`} />}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <BoxTypePick g={pick.g} d={pick.d} m={pick.m} label="New box type" onPick={(p) => setPick((x) => ({ ...x, ...p }))} />
        <button type="button" onClick={add} className={link}><Plus size={12} /> Add type</button>
      </div>
    </div>
  );
}
