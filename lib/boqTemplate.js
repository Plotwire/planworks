// ============================================================================
// BOQ TEMPLATE — "Electrical Bill of Quantities".
// Sectioned, editable pricing schedule. Second Fix quantities are auto-filled
// from the layout drawing; everything is editable and saved with the project.
//
// Two layouts (lib/quoteFamilies.js):
//   - grouped (boq.layout "grouped"): every quote built from today. One line
//     per product family; the old link mistakes fixed; in clear sections
//     (lib/quoteSections.js: First fix, Sockets & small power, ... Labour).
//   - the old line-by-line layout: every quote saved before. It keeps its
//     old links (SECONDFIX_SYMBOLS, unchanged) and opens exactly as it was,
//     until the user chooses Switch to grouped quote (groupBoq).
// ============================================================================

import {
  GROUPED, isGrouped, FAMILIES, FAMILY_LIST, OLD_LINE_FAMILY, GROUPED_LINKS, familyOfSymbol, familySymbols,
  isOldBackBoxLine, isBuiltInRoundBand, newFamilyEntry, cleanFamilyFields, familyLineFrom, applyFamilies,
  partPrice, partsOf, oldBackBoxTypes, boxLabel, price as familyPrice,
} from "./quoteFamilies.js";
import { intoSections, symbolSection } from "./quoteSections.js";
import { isLabelledShape, shapeName, shapeQuoteKey, isShapeQuoteKey } from "./labelledShapes.js";

export const BOQ_VAT_RATE = 20;

export const BOQ_TEMPLATE = [
  {
    key: "firstfix",
    title: "First Fix",
    items: [
      { item: "1.0mm\u00B2 twin & earth", spec: "BS 6004, grey" },
      { item: "1mm\u00B2 3 core", spec: "BS 6004, grey" },
      { item: "2.5mm\u00B2 twin & earth", spec: "BS 6004, grey" },
      { item: "4.0mm\u00B2 twin & earth", spec: "BS 6004, grey" },
      { item: "6.0mm\u00B2 twin & earth", spec: "BS 6004, grey" },
      { item: "Coax", spec: "Single" },
      { item: "25mm\u00B2 meter tails", spec: "6181Y, single core, brown/blue" },
      { item: "25mm\u00B2 SWA + internal gland pack", spec: "3-core" },
      { item: "1.5mm\u00B2 cable clips", spec: "Round band, white" },
      { item: "2.5mm\u00B2 cable clips", spec: "Round band, white" },
      { item: "4\u20136mm\u00B2 cable clips", spec: "Round band, white" },
      { item: "10mm\u00B2 cable clips", spec: "Round band, white" },
      { item: "25mm back boxes", spec: "Galvanised steel, 1G & 2G as required" },
      { item: "35mm Fast-Fix back boxes", spec: "Dry-lining / plasterboard, 1G & 2G as required" },
      { item: "Cable ties", spec: "Assorted lengths, black/white" },
      { item: "20mm grommets", spec: "Open / closed rubber grommets" },
      { item: "1\u00BD\" screws with plugs", spec: "Red plugs" },
      { item: "Flexicon conduit", spec: "20mm flexible nylon conduit" },
    ],
  },
  {
    key: "secondfix",
    title: "Second Fix",
    subtitle: "Quantities from layout drawing",
    items: [
      { item: "Fused spurs", spec: "White \u2013 Click Mode", sf: "fused_spur" },
      { item: "Single sockets", spec: "White \u2013 Click Mode", sf: "single_socket" },
      { item: "Double sockets", spec: "White \u2013 Click Mode", sf: "double_socket" },
      { item: "Double sockets with USB", spec: "White \u2013 Click Mode", sf: "double_socket_usb" },
      { item: "External sockets", spec: "Grey \u2013 Click Mode", sf: "external_socket" },
      { item: "TV points", spec: "White \u2013 Click Mode", sf: "tv_point" },
      { item: "Data points", spec: "White \u2013 Click Mode", sf: "data_point" },
      { item: "Shaver points", spec: "White \u2013 Click Mode", sf: "shaver" },
      { item: "1 gang light switch", spec: "White \u2013 Click Mode", sf: "sw_1g" },
      { item: "2 gang light switch", spec: "White \u2013 Click Mode", sf: "sw_2g" },
      { item: "3 gang light switch", spec: "White \u2013 Click Mode", sf: "sw_3g" },
      { item: "4 gang light switch", spec: "White \u2013 Click Mode", sf: "sw_4g" },
      { item: "2-way light switch", spec: "White \u2013 Click Mode", sf: "sw_2way" },
      { item: "Intermediate light switch", spec: "White \u2013 Click Mode", sf: "sw_int" },
      { item: "Dimmer switch", spec: "LED trailing-edge \u2013 White", sf: "sw_dimmer" },
      { item: "Pull cord switch", spec: "Ceiling pull \u2013 White", sf: "sw_pull" },
      { item: "PIR lighting sensor", spec: "Ceiling presence detector", sf: "pir" },
      { item: "Keycard switch", spec: "White \u2013 Click Mode", sf: "keycard" },
      { item: "Grid switches", spec: "Brushed chrome \u2013 Click", sf: "grid" },
      { item: "20A double-pole switches", spec: "White \u2013 Click Mode", sf: "dp_20a" },
      { item: "Fan isolators", spec: "Fused fan isolator \u2013 White", sf: "fan_iso" },
      { item: "32A rotary isolator", spec: "4-pole rotary isolator IP65", sf: "rotary" },
      { item: "EV charge point", spec: "7.4kW single-phase", sf: "ev" },
      { item: "Pendants", spec: "6\" white pendant / batten holder", sf: "pendant" },
      { item: "Downlights", spec: "JCC X50 \u2013 white bezel", sf: "downlight" },
      { item: "External up & down lights", spec: "Dawn/Dusk \u2013 GU10 warm white", sf: "ext_updown" },
      { item: "Smoke detectors", spec: "AICO \u2013 10 year / 230v", sf: "smoke" },
      { item: "Heat detectors", spec: "AICO \u2013 10 year / 230v", sf: "heat" },
    ],
  },
  {
    key: "consumerunit",
    title: "Consumer Unit",
    items: [
      { item: "Consumer unit", spec: "Elucian 16-way + SPD \u2013 RCBO" },
      { item: "6A MCB / RCBO", spec: "RCBO" },
      { item: "10A MCB / RCBO", spec: "RCBO" },
      { item: "16A MCB / RCBO", spec: "RCBO" },
      { item: "20A MCB / RCBO", spec: "RCBO" },
      { item: "32A MCB / RCBO", spec: "RCBO" },
      { item: "40A MCB / RCBO", spec: "RCBO" },
      { item: "100A SP & N fused switch", spec: "Fusebox" },
    ],
  },
  {
    key: "ducting",
    title: "Ducting",
    items: [
      { item: "4\" solid ducting", spec: "100mm rigid round duct" },
      { item: "5\" solid ducting", spec: "125mm rigid round duct" },
      { item: "4\" couplers", spec: "100mm round duct connector" },
      { item: "4\" 90\u00B0 bends", spec: "100mm round 90\u00B0 bend" },
      { item: "4\" 45\u00B0 bends", spec: "100mm round 45\u00B0 bend" },
      { item: "5\" couplers", spec: "125mm round duct connector" },
      { item: "5\" 90\u00B0 bends", spec: "125mm round 90\u00B0 bend" },
      { item: "5\" 45\u00B0 bends", spec: "125mm round 45\u00B0 bend" },
      { item: "4\" fixed grille", spec: "100mm external wall grille" },
      { item: "5\" grille", spec: "125mm external wall grille" },
    ],
  },
  {
    key: "labour",
    title: "Labour",
    subtitle: "Qty in days (or hours) × rate",
    items: [
      { item: "First fix labour", spec: "Days" },
      { item: "Second fix labour", spec: "Days" },
      { item: "Testing & certification", spec: "Days" },
    ],
  },
];

// Labour is never material: it is left off the materials list, and it is
// added to saved presets that predate it (presets can't delete a section).
export const LABOUR_KEY = "labour";
const LABOUR_SECTION = BOQ_TEMPLATE.find(s => s.key === LABOUR_KEY);
function withLabour(tpl) {
  return tpl.some(s => s.key === LABOUR_KEY) ? tpl : [...tpl, LABOUR_SECTION];
}

// Today's date in the user's own time zone (toISOString would give the UTC
// date, which is yesterday just after midnight in summer).
function localTodayIso(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// BOQs made before Labour existed: append an empty Labour section (from the
// user's presets, else the built-in one) at the end, once. Everything else --
// sections, rates, ticks -- is left exactly as it was. The labourAdded flag
// stops it coming back if the user ever empties or renames it.
export function addMissingLabour(boq, template) {
  if (boq.labourAdded || boq.sections.some(s => s.key === LABOUR_KEY)) return boq;
  const src = withLabour((template && template.length) ? template : BOQ_TEMPLATE).find(s => s.key === LABOUR_KEY);
  const section = {
    key: LABOUR_KEY, title: src.title, subtitle: src.subtitle || "",
    items: (src.items || []).map(it => ({ id: rid(), item: it.item, spec: it.spec || "", qty: "", rate: presetRate(it.rate), sf: null })),
  };
  return { ...boq, labourAdded: true, sections: [...boq.sections, section] };
}

// A new quote's notes to the supplier, with no compliance claim (Plotwire is
// a layout tool, not a design or compliance check). A quote keeps the notes
// it was made with: quotes saved before keep theirs, word for word.
export const BOQ_SUPPLIER_NOTES = [
  "All prices ex-VAT, in GBP, to include delivery to site unless stated.",
  "Goods to be to current British Standards; supplier to confirm suitability.",
  "Where \u201CTBC\u201D is shown, please quote your equivalent product and confirm lead time.",
  "Quote to remain valid for a minimum of 30 days.",
  "Quantities of the items on the electrical layout drawing are taken from it; everything else to be completed and confirmed per plot prior to order.",
];

// Which symbol IDs feed each Second Fix line's quantity -- the OLD links, kept
// exactly as they were for quotes in the old line-by-line layout (some lines
// link to nothing, the PIR line counts the intruder PIR, the data line counts
// the ONT). Grouped quotes use the families and GROUPED_LINKS instead, which
// fix those (lib/quoteFamilies.js). Never change this list: it would change
// quotes already saved.
export const SECONDFIX_SYMBOLS = {
  fused_spur: ["sock_fcu", "spur_unsw"],
  single_socket: ["sock_sso_ll", "sock_sso_hl"],
  double_socket: ["sock_dso_ll", "sock_dso_hl"],
  double_socket_usb: ["sock_dso_usb_ll", "sock_dso_usb_hl"],
  external_socket: [],
  tv_point: ["sock_tv"],
  data_point: ["data_point", "data_internet", "data_ont"],
  shaver: ["sock_shaver"],
  sw_1g: ["sw_light"],
  sw_2g: ["sw_2g"],
  sw_3g: ["sw_3g"],
  sw_4g: ["sw_4g"],
  sw_2way: [],
  sw_int: [],
  sw_dimmer: [],
  sw_pull: [],
  pir: ["sec_pir"],
  keycard: [],
  grid: ["sw_grid"],
  dp_20a: ["iso_dp"],
  fan_iso: ["fx_isolator"],
  rotary: ["iso_rotary"],
  ev: ["ev_charger"],
  pendant: ["lt_pendant", "lt_batten"],
  downlight: ["lt_downlight", "lt_downlight_ip"],
  ext_updown: ["lt_external_updown"],
  smoke: ["det_smoke"],
  heat: ["det_heat"],
};

let _bid = 0;
const rid = () => "b" + (++_bid).toString(36) + Math.random().toString(36).slice(2, 6);

// A preset line's price (presets can hold a unit rate per line, your selling
// price): a number above 0, read the way the quote reads its cells (commas,
// spaces and a "£" allowed), else 0. Kept here, not imported from
// boqOutputs, so the symbol check can load this file on its own.
export function presetRate(v) {
  if (typeof v === "number") return Number.isFinite(v) && v > 0 ? v : 0;
  const n = Number(String(v ?? "").trim().replace(/[£,\s]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function placedOf(project) {
  return project.sheets ? project.sheets.flatMap(s => s.placed || []) : (project.placed || []);
}

// ---------------------------------------------------------------------------
// Presets & pricing (the Presets page, app/presets, from the dashboard's
// left rail): each NEW drawing
// keeps a copy of the account's presets as they were when it was started
// (project.quotePresets), and its quote is first built from that copy. So a
// preset changed later never reaches an existing drawing, and a quote once
// started keeps its own lines and prices (changeable there for that job
// only). Drawings made before copies existed have none: their quote, the
// first time it's opened, takes the presets of that moment, as it always did.
// ---------------------------------------------------------------------------

/** The copy a new drawing keeps: the saved preset lines (null = the built-in
 *  ones) and whether VAT is charged. */
export function presetsSnapshot(template, prefs, now = new Date()) {
  return {
    template: Array.isArray(template) && template.length ? JSON.parse(JSON.stringify(template)) : null,
    vatOn: prefs?.vatOn !== false,
    at: now.toISOString(),
  };
}

/** The presets a drawing's quote is first built from: its own copy when it
 *  has one, else the account's current ones. The account's other quote
 *  preferences (the last export choice) still apply either way. */
export function quoteStartPresets(project, template, prefs) {
  const own = project && project.quotePresets;
  if (own && typeof own === "object") {
    return {
      template: Array.isArray(own.template) && own.template.length ? own.template : null,
      prefs: { ...(prefs || {}), vatOn: own.vatOn !== false },
    };
  }
  return { template, prefs };
}

// Drawing marks that are never counted on the quote or the materials list:
// the floor links (lib/symbolDrafts/marks.jsx). Named here, not imported, so
// the symbol check can load this file on its own. A line for one can still be
// added to a quote by hand.
export const NOT_QUOTED = new Set(["mk_floor_up", "mk_floor_down"]);

// Counts by symbol, except the labelled box and circle (lib/labelledShapes.js),
// which count by the name the user gave them: one key, and one line, per name.
const countKey = (p) => (isLabelledShape(p.symbolId) ? shapeQuoteKey(p) : p.symbolId);
function countSymbols(placed) {
  const counts = {};
  (placed || []).forEach(p => { if (!NOT_QUOTED.has(p.symbolId)) { const k = countKey(p); counts[k] = (counts[k] || 0) + 1; } });
  return counts;
}

// For each name a labelled shape is counted under: the name as first typed,
// and the shape (for its section).
function shapeNames(placed) {
  const out = {};
  for (const p of placed || []) {
    if (!isLabelledShape(p.symbolId)) continue;
    const k = shapeQuoteKey(p);
    if (!out[k]) out[k] = { name: shapeName(p), symbolId: p.symbolId };
  }
  return out;
}

// The key a drawing line is matched on: its symbol, or a labelled shape's name.
export const lineKey = (it) => (it && it.shape) || (it && it.symbolId) || null;

function linkQtys(counts, links) {
  const out = {};
  for (const [key, ids] of Object.entries(links)) {
    const n = ids.reduce((s, id) => s + (counts[id] || 0), 0);
    if (n > 0) out[key] = n;
  }
  return out;
}
const secondFixQtys = (counts) => linkQtys(counts, SECONDFIX_SYMBOLS);

// A line of its own for a symbol no line counts. A labelled shape's line is
// its name and count, with no spec or price (never a product it wasn't given).
function drawingLine(id, qty, SYMBOL_META, findSymbol, shapes = {}) {
  if (isShapeQuoteKey(id)) {
    const sh = shapes[id] || { name: id.slice(6), symbolId: "lb_box" };
    return { symbolId: sh.symbolId, shape: id, item: sh.name, spec: "", qty, rate: 0, sf: null, fromDrawing: true };
  }
  const m = SYMBOL_META[id] || {};
  const sym = findSymbol ? findSymbol(id) : null;
  return {
    symbolId: id,
    item: m.description || (sym && sym.name) || id,
    spec: m.height && m.height !== "—" ? m.height : "",
    qty, rate: 0, sf: null, fromDrawing: true,
  };
}

// Which symbols a grouped quote counts on one of its lines: the ordinary
// lines' links, and every family that has a line. Anything else drawn gets a
// line of its own, as always.
function groupedMapped(sections) {
  const present = new Set(sections.flatMap(s => s.items).filter(it => it.family && FAMILIES[it.family]).map(it => it.family));
  return new Set([...Object.values(GROUPED_LINKS).flat(), ...[...present].flatMap(familySymbols)]);
}

// Presets in the old shape (one line per version, the Presets page before
// families) into the grouped shape: the lines that make up a family become
// that family (their prices go to its types; the first price found wins), the
// old back box lines become the Back boxes line (their prices go to the box
// types they name), the repeated "Round band" line goes, and any family
// missing is added. Presets already grouped are kept as they are.

// A price onto a family line or entry's types, where none is set yet.
function priceTypes(e, types, r) {
  if (!r) return;
  const prices = { ...(e.prices || {}) };
  for (const t of types) if (!familyPrice(prices[t])) prices[t] = r;
  e.prices = prices;
}
export function groupTemplate(tpl) {
  if (!Array.isArray(tpl)) return tpl;
  if (tpl.some(sec => (sec.items || []).some(it => it && it.family))) {
    return tpl.map(sec => ({ ...sec, items: (sec.items || []).filter(it => !it.family || FAMILIES[it.family]) }));
  }
  const made = {};
  const out = tpl.map(sec => {
    const items = [];
    const join = (fam, types, it) => {
      let e = made[fam];
      if (!e) { e = made[fam] = newFamilyEntry(fam); items.push(e); }
      priceTypes(e, types, presetRate(it.rate));
    };
    for (const it of sec.items || []) {
      const link = it.sf && OLD_LINE_FAMILY[it.sf];
      if (link) { join(link.family, link.types, it); continue; }
      if (sec.key === "firstfix" && isOldBackBoxLine(it)) { join("backbox", oldBackBoxTypes(it), it); continue; }
      if (isBuiltInRoundBand(it) && !presetRate(it.rate)) continue;
      items.push(it);
    }
    return { ...sec, items };
  });
  for (const def of FAMILY_LIST) {
    if (made[def.key]) continue;
    const sec = out.find(s => s.key === def.section) || out.find(s => s.key === "secondfix") || out[out.length - 1];
    if (sec) sec.items = [...sec.items, newFamilyEntry(def.key)];
  }
  return out;
}

// Presets as the grouped quote and the Presets page show them: grouped, in
// the sections (lib/quoteSections.js), with Labour.
export function presetSections(template) {
  return intoSections(groupTemplate(withLabour((template && template.length) ? template : BOQ_TEMPLATE)));
}

// Build a fresh, fully-editable BOQ from the template + the current drawing,
// in the grouped layout. `template` lets the user's saved preset sections
// override the built-in ones. `prefs` are the account's BOQ preferences
// ({ vatOn, quote }).
export function buildInitialBoq(project, SYMBOL_META, findSymbol, template, prefs) {
  const tpl = presetSections(template);
  const meta = project.meta || {};
  const counts = countSymbols(placedOf(project));
  const shapes = shapeNames(placedOf(project));
  const lq = linkQtys(counts, GROUPED_LINKS);

  const sections = tpl.map(sec => {
    const items = (sec.items || []).map(it => it.family ? familyLineFrom(it, rid()) : ({
      id: rid(),
      item: it.item,
      spec: it.spec || "",
      qty: it.sf && lq[it.sf] != null ? lq[it.sf] : "",
      rate: presetRate(it.rate), // the preset's price, if it has one
      sf: it.sf || null,
    }));
    return { key: sec.key, title: sec.title, subtitle: sec.subtitle || "", items };
  });
  const mapped = groupedMapped(sections);
  // A symbol no line counts gets a line of its own, in its section.
  Object.entries(counts)
    .filter(([id]) => !mapped.has(id))
    .map(([id, qty]) => ({ id: rid(), ...drawingLine(id, qty, SYMBOL_META, findSymbol, shapes) }))
    .sort((a, b) => a.item.localeCompare(b.item))
    .forEach(it => { (sections.find(s => s.key === symbolSection(it.symbolId)) || sections[sections.length - 1]).items.push(it); });

  return applyFamilies({
    layout: GROUPED,
    counts,
    meta: {
      development: meta.projectName || "",
      siteAddress: "",
      preparedBy: meta.company || "",
      supplier: "",
      drawingNo: meta.drawingNumber || "",
      dateIssued: localTodayIso(),
      requiredOnSite: "",
    },
    notes: BOQ_SUPPLIER_NOTES.slice(),
    sections,
    vatRate: BOQ_VAT_RATE,
    vatOn: prefs?.vatOn !== false,
    // The user's last quote export choice (preset / ticks), for a new quote.
    ...(prefs?.quote && typeof prefs.quote === "object" ? { quote: { ...prefs.quote } } : {}),
  });
}

// A clean, editable copy of the template for the preset editor: ordinary
// lines (item/spec/price/sf) and family lines (name, a price for each type,
// and for a type in a Product / range; a finish price saved before ranges
// shows under its colour's name). A line with no price shows blank.
// Old-shape presets are shown grouped.
export function templateForEditing(saved) {
  const src = presetSections(saved);
  return src.map(sec => ({
    key: sec.key,
    title: sec.title,
    subtitle: sec.subtitle || "",
    items: (sec.items || []).map(it => {
      if (it.family) {
        const c = cleanFamilyFields(it);
        return { id: rid(), family: c.family, item: c.item, prices: c.prices || {}, rangePrices: c.rangePrices || {} };
      }
      return { id: rid(), item: it.item || "", spec: it.spec || "", rate: presetRate(it.rate) || "", sf: it.sf || null };
    }),
  }));
}

// Strip editor-only fields before saving the preset. A price is kept only
// when it's a number above 0.
export function templateForSaving(tpl) {
  return tpl.map(sec => ({
    key: sec.key,
    title: sec.title,
    subtitle: sec.subtitle || "",
    items: (sec.items || []).map(it => {
      if (it.family) return cleanFamilyFields(it);
      const o = { item: it.item || "", spec: it.spec || "" };
      const rate = presetRate(it.rate);
      if (rate) o.rate = rate;
      if (it.sf) o.sf = it.sf;
      return o;
    }),
  }));
}

export const newTemplateItem = () => ({ id: rid(), item: "", spec: "", rate: "", sf: null });

// True when a line's quantity comes from the drawing: a template line linked to
// at least one symbol, a line auto-added for an unlisted symbol, or a family
// line. Template lines whose link has no symbols (e.g. External sockets in the
// old layout) are ordinary lines. `grouped`: the quote is in the grouped
// layout (its links are GROUPED_LINKS; the old layout keeps SECONDFIX_SYMBOLS).
export function isDrawingLinked(it, grouped = false) {
  if (it.fromDrawing) return true;
  if (it.family) return true;
  return Boolean(it.sf && ((grouped ? GROUPED_LINKS : SECONDFIX_SYMBOLS)[it.sf] || []).length);
}

// Reconcile a BOQ against the CURRENT drawing (all sheets). Runs on every open,
// and from "Refresh from drawing" with { overrideTyped: true }.
//  - Drawing-linked lines take the drawing count (blank when there are none),
//    unless the user typed a quantity (qtyManual) -- kept, except on Refresh.
//  - Lines not linked to the drawing are never touched.
//  - Auto-added lines for unlisted symbols are rebuilt from the drawing but keep
//    the user's name/spec/rate edits; ones the user deleted (boq.dismissed)
//    stay deleted. A line whose symbol has left the drawing goes with it.
//  - Grouped quotes: family lines re-count their symbols (a count typed in a
//    line's breakdown is kept, except on Refresh).
// A quote in the old layout is reconciled exactly as it always was.
export function reconcileBoq(boq, project, SYMBOL_META, findSymbol, opts = {}) {
  return isGrouped(boq)
    ? reconcileGrouped(boq, project, SYMBOL_META, findSymbol, opts)
    : reconcileOld(boq, project, SYMBOL_META, findSymbol, opts);
}

// The old layout's reconcile, unchanged.
function reconcileOld(boq, project, SYMBOL_META, findSymbol, { overrideTyped = false } = {}) {
  const counts = countSymbols(placedOf(project));
  const shapes = shapeNames(placedOf(project));
  const sfq = secondFixQtys(counts);
  const mapped = new Set(Object.values(SECONDFIX_SYMBOLS).flat());
  const dismissed = new Set(boq.dismissed || []);

  const qtyFor = (it, drawn) => {
    if (it.qtyManual && !overrideTyped) return it;
    const { qtyManual, ...rest } = it;
    return { ...rest, qty: drawn != null ? drawn : "" };
  };

  const freshAdditional = Object.entries(counts)
    .filter(([id]) => !mapped.has(id) && !dismissed.has(id))
    .map(([id, qty]) => {
      if (isShapeQuoteKey(id)) return drawingLine(id, qty, SYMBOL_META, findSymbol, shapes);
      const m = SYMBOL_META[id] || {};
      const sym = findSymbol ? findSymbol(id) : null;
      return {
        symbolId: id,
        item: m.description || (sym && sym.name) || id,
        spec: m.height && m.height !== "—" ? m.height : "",
        qty, rate: 0, sf: null, fromDrawing: true,
      };
    })
    .sort((a, b) => a.item.localeCompare(b.item));

  const sections = boq.sections.map(sec => {
    if (sec.key !== "secondfix") return sec;
    const kept = sec.items
      .filter(it => !it.fromDrawing)
      .map(it => isDrawingLinked(it) ? qtyFor(it, sfq[it.sf]) : it);
    const oldDrawing = sec.items.filter(it => it.fromDrawing);
    const rebuilt = freshAdditional.map(fresh => {
      // Match on the symbol; fall back to the name only for old lines saved
      // without one (a renamed line always has its symbolId).
      const prev = oldDrawing.find(o => o.symbolId ? lineKey(o) === lineKey(fresh) : o.item === fresh.item);
      if (!prev) return { ...fresh, id: rid() };
      return qtyFor({ ...prev, symbolId: fresh.symbolId, ...(fresh.shape ? { shape: fresh.shape } : null), fromDrawing: true, sf: null }, fresh.qty);
    });
    return { ...sec, items: [...kept, ...rebuilt] };
  });
  return { ...boq, sections };
}

// A grouped quote made before sections is put into them here, the first time
// it opens (its lines, prices and totals as they were).
function reconcileGrouped(boq, project, SYMBOL_META, findSymbol, { overrideTyped = false } = {}) {
  const counts = countSymbols(placedOf(project));
  const shapes = shapeNames(placedOf(project));
  const lq = linkQtys(counts, GROUPED_LINKS);
  const mapped = groupedMapped(boq.sections);
  const dismissed = new Set(boq.dismissed || []);
  const inSections = intoSections(boq.sections);

  const qtyFor = (it, drawn) => {
    if (it.qtyManual && !overrideTyped) return it;
    const { qtyManual, ...rest } = it;
    return { ...rest, qty: drawn != null ? drawn : "" };
  };
  const freshAdditional = Object.entries(counts)
    .filter(([id]) => !mapped.has(id) && !dismissed.has(id))
    .map(([id, qty]) => drawingLine(id, qty, SYMBOL_META, findSymbol, shapes))
    .sort((a, b) => a.item.localeCompare(b.item));

  const oldDrawing = inSections.flatMap(sec => sec.items.filter(it => it.fromDrawing));
  const rebuilt = freshAdditional.map(fresh => {
    const prev = oldDrawing.find(o => o.symbolId ? lineKey(o) === lineKey(fresh) : o.item === fresh.item);
    if (!prev) return { ...fresh, id: rid() };
    return qtyFor({ ...prev, symbolId: fresh.symbolId, ...(fresh.shape ? { shape: fresh.shape } : null), fromDrawing: true, sf: null }, fresh.qty);
  });
  const sections = inSections.map(sec => {
    const kept = sec.items
      .filter(it => !it.fromDrawing)
      .map(it => (it.family && overrideTyped ? clearTypedBoxes(it) : it))
      .map(it => (!it.family && isDrawingLinked(it, true) ? qtyFor(it, lq[it.sf]) : it));
    // Each symbol's own line, in its section.
    return { ...sec, items: [...kept, ...rebuilt.filter(it => symbolSection(it.symbolId) === sec.key)] };
  });
  return applyFamilies({ ...boq, counts, sections });
}

// A count typed on one of the Back boxes line's own rows (its box type
// stays; the rows added by hand aren't drawing counts, so they stay too).
const typedBox = (e) => e && String(e.qty ?? "").trim() !== "";
function clearTypedBoxes(it) {
  if (it.family !== "backbox" || !Object.values(it.boxEdits || {}).some(typedBox)) return it;
  return { ...it, boxEdits: Object.fromEntries(Object.entries(it.boxEdits).map(([k, e]) => { const { qty, ...rest } = e || {}; return [k, rest]; })) };
}

// True when "Refresh from drawing" would overwrite a typed quantity.
export function hasTypedDrawingQtys(boq) {
  const grouped = isGrouped(boq);
  return boq.sections.some(sec => sec.items.some(it => (it.family
    ? it.family === "backbox" && Object.values(it.boxEdits || {}).some(typedBox)
    : it.qtyManual && isDrawingLinked(it, grouped))));
}

export const newBoqItem = () => ({ id: rid(), item: "", spec: "", qty: "", rate: 0, sf: null });

// ---------------------------------------------------------------------------
// Switch to grouped quote: an old-layout quote, grouped. Nothing is saved
// until the user has seen the preview and said yes (components/SheetParts).
//  - The lines that make up a family become that family's line: their prices
//    go to its types (the first price found wins), and it's hidden from the
//    client only if they all were.
//  - The old back box lines become the Back boxes line: their prices go to
//    the box types they name (25mm metal, 35mm dry-lining...).
//  - Lines that now count their symbols (Dimmer, Pull cord, Keycard...) take
//    the price of the symbol's old line of its own when they have none.
//  - Everything else is kept as it was: names, specs, prices, typed
//    quantities, notes, client details and ticks.
// The old quote is kept in prevLayout, so it can be switched back.
// ---------------------------------------------------------------------------
const cellNum = (v) => { const n = Number(String(v ?? "").trim().replace(/[£,\s]/g, "")); return Number.isFinite(n) ? n : 0; };
const hasEntry = (it) => String(it.qty ?? "").trim() !== "" || cellNum(it.rate) !== 0;

export function groupBoq(old, project, SYMBOL_META, findSymbol, prefs) {
  if (isGrouped(old)) return old;
  const made = {}, hidden = {}, linkRates = {};
  const sections = old.sections.map(sec => {
    const items = [];
    const join = (fam, types, it) => {
      let ln = made[fam];
      if (!ln) { ln = made[fam] = familyLineFrom(newFamilyEntry(fam), rid()); hidden[fam] = true; items.push(ln); }
      priceTypes(ln, types, familyPrice(it.rate));
      if (!it.hideOnQuote) hidden[fam] = false;
    };
    for (const it of sec.items) {
      const link = it.sf && OLD_LINE_FAMILY[it.sf];
      if (link) { join(link.family, link.types, it); continue; }
      const fam = it.fromDrawing && it.symbolId ? familyOfSymbol(it.symbolId) : null;
      if (fam) { join(fam, [FAMILIES[fam].symbols[it.symbolId].t], it); continue; }
      if (sec.key === "firstfix" && isOldBackBoxLine(it)) { join("backbox", oldBackBoxTypes(it), it); continue; }
      if (it.fromDrawing && it.symbolId) {
        const key = Object.keys(GROUPED_LINKS).find(k => GROUPED_LINKS[k].includes(it.symbolId));
        if (key) { if (familyPrice(it.rate) && !linkRates[key]) linkRates[key] = familyPrice(it.rate); continue; }
      }
      if (isBuiltInRoundBand(it) && !hasEntry(it)) continue;
      items.push(it);
    }
    return { ...sec, items };
  });
  for (const [fam, ln] of Object.entries(made)) if (hidden[fam]) ln.hideOnQuote = true;
  for (const def of FAMILY_LIST) {
    if (made[def.key]) continue;
    const sec = sections.find(s => s.key === def.section) || sections.find(s => s.key === "secondfix") || sections[sections.length - 1];
    if (sec) sec.items = [...sec.items, familyLineFrom(newFamilyEntry(def.key), rid())];
  }
  for (const sec of sections) {
    sec.items = sec.items.map(it => (!it.family && it.sf && linkRates[it.sf] && !familyPrice(it.rate) ? { ...it, rate: linkRates[it.sf] } : it));
  }
  const { prevLayout, ...was } = old;
  return reconcileBoq({ ...was, layout: GROUPED, sections, prevLayout: was }, project, SYMBOL_META, findSymbol);
}

// What Switch to grouped quote changes, for its preview: every symbol drawn
// whose price each is different (or that is now counted, or no longer), the
// typed quantities that give way to the drawing count, and the old back box
// lines that are replaced. Totals are compared on screen.
//   [{ kind: "price", symbolId, qty, before, after, from, to, toFamily }
//      (before/after: the price each, null when not counted; from/to: the
//      line it was counted on, and is now)
//    { kind: "typed", item, typed }
//    { kind: "backbox", item, qty, rate, types }   (types: the box types its price goes to)]
export function groupingChanges(old, grouped) {
  const out = [];
  const oldAt = (id) => {
    for (const sec of old.sections) for (const it of sec.items) {
      if (it.fromDrawing ? lineKey(it) === id : (sec.key === "secondfix" && it.sf && (SECONDFIX_SYMBOLS[it.sf] || []).includes(id))) return { price: cellNum(it.rate), line: it.item };
    }
    return null;
  };
  const newAt = (id) => {
    for (const sec of grouped.sections) for (const it of sec.items) {
      if (it.family) {
        const def = FAMILIES[it.family];
        if (def && def.symbols[id]) { const t = def.symbols[id].t; return { price: partPrice(it, t, partsOf(it, t)[0]), line: it.item, family: true }; }
      } else if (it.fromDrawing ? lineKey(it) === id : (it.sf && (GROUPED_LINKS[it.sf] || []).includes(id))) return { price: cellNum(it.rate), line: it.item, family: false };
    }
    return null;
  };
  for (const [id, n] of Object.entries(grouped.counts || {})) {
    if (!n) continue;
    const b = oldAt(id), a = newAt(id);
    const before = b ? b.price : null, after = a ? a.price : null;
    if ((before || 0) !== (after || 0) || (before == null) !== (after == null)) {
      out.push({ kind: "price", symbolId: id, qty: n, before, after, from: b ? b.line : null, to: a ? a.line : null, toFamily: Boolean(a && a.family) });
    }
  }
  for (const sec of old.sections) for (const it of sec.items) {
    const joins = (it.sf && OLD_LINE_FAMILY[it.sf]) || (it.fromDrawing && it.symbolId && familyOfSymbol(it.symbolId));
    if (it.qtyManual && joins) out.push({ kind: "typed", item: it.item, typed: it.qty });
    if (sec.key === "firstfix" && isOldBackBoxLine(it) && hasEntry(it)) out.push({ kind: "backbox", item: it.item, qty: it.qty, rate: it.rate, types: familyPrice(it.rate) ? oldBackBoxTypes(it).map(boxLabel) : [] });
  }
  return out;
}

export { isGrouped };
