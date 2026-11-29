// Quote sections: a grouped quote in clear sections, in order, each with a
// subtotal (First fix, Sockets & small power, ... Other, Labour); Split beside
// each row's type, and on back box rows by material. Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as NOW from "../lib/boqTemplate.js";
import * as OUT from "../lib/boqOutputs.js";
import * as FAM from "../lib/quoteFamilies.js";
import * as SEC from "../lib/quoteSections.js";
import * as WAS from "./fixtures/boqTemplate-8197fbf.js";
import * as WAS_OUT from "./fixtures/boqOutputs-8197fbf.js";

const drawing = (ids) => ({ meta: { projectName: "Plot 4" }, sheets: [{ placed: ids.map((symbolId) => ({ symbolId })) }] });
const times = (id, n) => Array.from({ length: n }, () => id);
const where = (boq, re) => boq.sections.find((s) => s.items.some((it) => re.test(it.item)))?.key;
const fam = (boq, key) => boq.sections.flatMap((s) => s.items).find((i) => i.family === key);
const edit = (boq, key, patch) => FAM.applyFamilies({ ...boq, sections: boq.sections.map((s) => ({ ...s, items: s.items.map((it) => (it.family === key ? { ...it, ...patch } : it)) })) });
const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const DRAWN = ["sock_dso_ll", "pw_sso_wp", "sock_fcu", "pw_ccu_socket", "sock_shaver", "pw_floorbox", "sw_light", "sw_dimmer", "sc_presence",
  "lt_downlight", "lt_pendant", "ex_flood", "lg_linear", "iso_dp", "iso_rotary", "pw_ind_16", "ev_iso", "det_smoke", "em_exit_l", "fa_mcp",
  "data_point", "sock_tv", "dc_spk_ceiling", "fx_extractor", "det_thermostat", "ht_towel", "fx_consumer", "db_spd", "ev_charger", "re_pv_array",
  "sec_pir", "sa_entry_panel", "nc_call", "data_ont"];

test("a new quote is in the sections, in Joe's order, with Labour last", () => {
  const boq = NOW.buildInitialBoq(drawing(DRAWN), {}, () => null, null, {});
  assert.deepEqual(boq.sections.map((s) => s.title), ["First fix", "Sockets & small power", "Switches & controls", "Lighting", "Isolators",
    "Fire & emergency", "Data, TV & AV", "Heating & ventilation", "Distribution", "EV & renewables", "Security & door entry", "Other", "Labour"]);
  const at = (re) => where(boq, re);
  // First fix: cable, clips, back boxes, sundries.
  for (const re of [/^2\.5mm² twin & earth$/, /^1\.5mm² cable clips$/, /^Back boxes$/, /^Cable ties$/]) assert.equal(at(re), "firstfix", String(re));
  for (const re of [/^Socket outlets$/, /^Weatherproof sockets$/, /^Fused spurs$/, /^Cooker switches$/, /^Shaver points$/, /^pw_floorbox$/]) assert.equal(at(re), "power", String(re));
  for (const re of [/^Light switches$/, /^Dimmer switch$/, /^Pull cord switch$/, /^Grid switches$/, /^PIR lighting sensor$/, /^sc_presence$/]) assert.equal(at(re), "switching", String(re));
  for (const re of [/^Downlights$/, /^Pendants$/, /^External up & down lights$/, /^ex_flood$/, /^lg_linear$/]) assert.equal(at(re), "lighting", String(re));
  for (const re of [/^DP switches & isolators$/, /^32A rotary isolator$/, /^pw_ind_16$/, /^ev_iso$/]) assert.equal(at(re), "isolators", String(re));
  for (const re of [/^Smoke, heat & CO alarms$/, /^Emergency exit signs$/, /^Emergency lights$/, /^fa_mcp$/]) assert.equal(at(re), "fire", String(re));
  for (const re of [/^Data & phone outlets$/, /^TV & satellite outlets$/, /^dc_spk_ceiling$/, /^data_ont$/]) assert.equal(at(re), "data", String(re));
  for (const re of [/^fx_extractor$/, /^det_thermostat$/, /^ht_towel$/, /^4" solid ducting$/]) assert.equal(at(re), "hvac", String(re));
  for (const re of [/^Consumer unit$/, /^16A MCB \/ RCBO$/, /^fx_consumer$/, /^db_spd$/]) assert.equal(at(re), "distribution", String(re));
  for (const re of [/^EV charge point$/, /^re_pv_array$/]) assert.equal(at(re), "ev", String(re));
  for (const re of [/^sec_pir$/, /^sa_entry_panel$/]) assert.equal(at(re), "security", String(re));
  assert.equal(at(/^nc_call$/), "other");
  assert.equal(at(/^First fix labour$/), "labour");
  // Within a section, the product lines first.
  assert.deepEqual(boq.sections.find((s) => s.key === "power").items.slice(0, 5).map((i) => i.item),
    ["Socket outlets", "Weatherproof sockets", "Fused spurs", "Cooker switches", "Shaver points"]);
});

test("every line belongs to exactly one section; every symbol in the library has one", () => {
  for (const f of FAM.FAMILY_LIST) assert.ok(SEC.SECTION_KEYS.has(f.section), f.key);
  for (const k of Object.keys(FAM.GROUPED_LINKS)) assert.ok(SEC.SECTION_KEYS.has(SEC.LINK_SECTION[k]), k);
  const all = Object.values(SEC.SYMBOL_SECTIONS).flat();
  assert.equal(new Set(all).size, all.length);
  for (const k of Object.keys(SEC.SYMBOL_SECTIONS)) assert.ok(SEC.SECTION_KEYS.has(k), k);
  // A family's symbols are in the family's section.
  for (const f of FAM.FAMILY_LIST) for (const id of Object.keys(f.symbols)) assert.equal(SEC.symbolSection(id), f.section, id);
});

test("the client quote and the materials list follow the sections; empty ones are left off", () => {
  let boq = NOW.buildInitialBoq(drawing([...times("sock_dso_ll", 2), "em_exit_l", "fx_extractor"]), {}, () => null, null, {});
  boq = edit(boq, "socket", { prices: { double: 12 } });
  boq = edit(boq, "exit", { prices: { sign: 40 } });
  // Sections with something drawn or priced, in order (a line drawn but not
  // priced yet still shows, as always: the back boxes, the extractor fan).
  const quote = OUT.quoteDoc({ ...boq, quote: { show: OUT.PRESET_SHOW.full } });
  assert.deepEqual(quote.sections.map((s) => s.title), ["First fix", "Sockets & small power", "Fire & emergency", "Heating & ventilation"]);
  assert.deepEqual(quote.sections.map((s) => s.subtotal), [0, 24, 40, 0]);
  assert.deepEqual(quote.totals.lines, [["First fix", 0], ["Sockets & small power", 24], ["Fire & emergency", 40], ["Heating & ventilation", 0]]);
  // "Section totals only": no line tables, the summary by section.
  const summary = OUT.quoteDoc({ ...boq, quote: { show: OUT.PRESET_SHOW.sectionTotals } });
  assert.deepEqual(summary.sections, []);
  assert.deepEqual(summary.totals.lines.map((l) => l[0]), ["First fix", "Sockets & small power", "Fire & emergency", "Heating & ventilation"]);
  // Subtotals off: none on the sections.
  const noSubs = OUT.quoteDoc({ ...boq, quote: { show: { ...OUT.PRESET_SHOW.full, subtotals: false } } });
  assert.equal(noSubs.sections.every((s) => s.subtotal == null), true);
  // Materials list: the same order, Labour left off.
  const mat = OUT.materialsDoc(boq);
  assert.deepEqual(mat.sections.map((s) => s.title), ["First fix", "Sockets & small power", "Fire & emergency", "Heating & ventilation"]);
  const all = OUT.materialsDoc({ ...boq, materials: { skipEmpty: false } });
  assert.equal(all.sections.some((s) => s.title === "Labour"), false);
});

test("a grouped quote made before sections is put into them when it opens: the same lines and totals", () => {
  // A grouped quote as the previous version saved it (First Fix / Second Fix /
  // Consumer Unit / Ducting / Labour), with a line the user added to Second Fix.
  const d = drawing([...times("sock_dso_ll", 3), "sw_light", "nc_call", "em_exit_l"]);
  const before = NOW.buildInitialBoq(d, {}, () => null, null, {});
  const flat = before.sections.flatMap((s) => s.items);
  const oldShape = {
    ...before,
    sections: [
      { key: "firstfix", title: "First Fix", subtitle: "", items: before.sections.find((s) => s.key === "firstfix").items },
      { key: "secondfix", title: "Second Fix", subtitle: "Quantities from layout drawing", items: [
        ...flat.filter((it) => it.family && it.family !== "backbox"), ...flat.filter((it) => it.fromDrawing),
        { id: "u1", item: "Hand dryer", spec: "", qty: 1, rate: 120, sf: null }] },
      { key: "consumerunit", title: "Consumer Unit", subtitle: "", items: before.sections.find((s) => s.key === "distribution").items },
      { key: "labour", title: "Labour", subtitle: "", items: before.sections.find((s) => s.key === "labour").items.map((it, i) => (i === 0 ? { ...it, qty: 2, rate: 250 } : it)) },
    ],
  };
  const opened = NOW.reconcileBoq(oldShape, d, {}, () => null);
  assert.equal(SEC.isSectioned(opened.sections), true);
  assert.equal(OUT.boqTotals(opened).net, OUT.boqTotals(FAM.applyFamilies(oldShape)).net);
  assert.equal(where(opened, /^Hand dryer$/), "other");
  assert.equal(where(opened, /^nc_call$/), "other");
  assert.equal(where(opened, /^Consumer unit$/), "distribution");
  assert.equal(where(opened, /^Socket outlets$/), "power");
  // Already in sections: opening again changes nothing.
  assert.deepEqual(NOW.reconcileBoq(opened, d, {}, () => null), opened);
});

test("old-layout quotes are untouched; switching one to grouped puts it in the sections", () => {
  const d = drawing([...times("sock_dso_ll", 2), "em_exit_l", "nc_call"]);
  const old = WAS.reconcileBoq(WAS.buildInitialBoq(d, {}, () => null, null, {}), d, {}, () => null);
  assert.deepEqual(NOW.reconcileBoq(old, d, {}, () => null), WAS.reconcileBoq(old, d, {}, () => null));
  assert.deepEqual(OUT.quoteDoc(old), WAS_OUT.quoteDoc(old));
  const grouped = NOW.groupBoq(old, d, {}, () => null, {});
  assert.equal(SEC.isSectioned(grouped.sections), true);
  assert.equal(where(grouped, /^Emergency exit signs$/), "fire");
  assert.equal(OUT.boqTotals(grouped).net, WAS_OUT.boqTotals(old).net);
});

test("the Presets page shows the same sections; old presets' lines go to the right ones", () => {
  const old = WAS.templateForSaving(WAS.templateForEditing(null));
  old.find((s) => s.key === "secondfix").items.push({ item: "Hand dryer", spec: "Dyson", rate: 150 });
  old.find((s) => s.key === "consumerunit").items.push({ item: "Type 2 SPD", spec: "" });
  const ed = NOW.templateForEditing(old);
  assert.deepEqual(ed.map((s) => s.key), SEC.SECTIONS.map((s) => s.key));
  const at = (re) => ed.find((s) => s.items.some((i) => re.test(i.item)))?.key;
  assert.equal(at(/^Hand dryer$/), "other");
  assert.equal(at(/^Type 2 SPD$/), "distribution");
  assert.equal(at(/^4" solid ducting$/), "hvac");
  assert.equal(at(/^Socket outlets$/), "power");
  // Saved in the sections, they come back the same (titles the user changed kept).
  const saved = NOW.templateForSaving(ed.map((s) => (s.key === "other" ? { ...s, title: "Extras" } : s)));
  const again = NOW.templateForEditing(saved);
  assert.equal(again.find((s) => s.key === "other").title, "Extras");
  assert.deepEqual(again.map((s) => s.items.map((i) => i.item)), ed.map((s) => s.items.map((i) => i.item)));
  // A new quote from them: the same sections.
  const boq = NOW.buildInitialBoq(drawing(["sock_dso_ll"]), {}, () => null, saved, {});
  assert.equal(boq.sections.find((s) => s.key === "other").title, "Extras");
  assert.equal(where(boq, /^Hand dryer$/), "other");
});

test("back boxes: Split a row by material, each with its own price", () => {
  let boq = NOW.buildInitialBoq(drawing(times("sock_dso_ll", 13)), {}, () => null, null, {});
  boq = edit(boq, "backbox", { boxEdits: { "2|35": { parts: [{ m: "dry", qty: "4" }] } }, prices: { "2|35|metal": 1, "2|35|dry": 1.2 } });
  const rows = FAM.backBoxRows(fam(boq, "backbox"), boq.counts);
  assert.deepEqual(rows[0].parts.map((p) => [p.label, p.qty, p.rate]), [["2G 35mm metal", 9, 1], ["2G 35mm dry-lining", 4, 1.2]]);
  assert.equal(fam(boq, "backbox").spec, "9 × 2G 35mm metal, 4 × 2G 35mm dry-lining");
  assert.equal(OUT.lineTotal(fam(boq, "backbox")), 9 + 4 * 1.2);
  // The split stays when Refresh from drawing puts the count back.
  boq = edit(boq, "backbox", { boxEdits: { "2|35": { qty: "15", parts: [{ m: "dry", qty: "4" }] } } });
  assert.equal(fam(boq, "backbox").qty, 15);
  const back = fam(NOW.reconcileBoq(boq, drawing(times("sock_dso_ll", 13)), {}, () => null, { overrideTyped: true }), "backbox");
  assert.equal(back.spec, "9 × 2G 35mm metal, 4 × 2G 35mm dry-lining");
});

test("the screens: Split beside each row's type; sections fold; empty ones hidden", () => {
  const panel = src("components/quote/FamilyPanel.jsx");
  // Split is in the type cell, not by the price: right after the count.
  const rows = panel.slice(panel.indexOf("function QuoteRows"), panel.indexOf("function BoxTypePick"));
  const typeCell = rows.slice(rows.indexOf("{i === 0 ? ("), rows.indexOf("{def.finish && (\n                  <td"));
  assert.match(typeCell, /data-split/);
  const boxes = panel.slice(panel.indexOf("function QuoteBoxes"), panel.indexOf("// ---- The Presets page"));
  assert.match(boxes, /data-split/);
  const q = src("components/SheetParts.jsx");
  assert.match(q, /if \(grouped && !sectionShown\(sec\)\) return null;/);
  assert.match(q, /data-section-toggle/);
  assert.match(q, /data-add-to-section/);
  const ed = q.slice(q.indexOf("export function BoqTemplateEditor"), q.indexOf("export function BillOfQuantities"));
  assert.match(ed, /togglePresetSection/);
});
