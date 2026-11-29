// Product families, phase 1: one quote line per product, with dropdowns, on
// every NEW quote; quotes saved before stay exactly as they were until the
// user chooses Switch to grouped quote. Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import * as NOW from "../lib/boqTemplate.js";
import * as OUT from "../lib/boqOutputs.js";
import * as FAM from "../lib/quoteFamilies.js";
// The quote code exactly as it was on master before families (8197fbf).
import * as WAS from "./fixtures/boqTemplate-8197fbf.js";
import * as WAS_OUT from "./fixtures/boqOutputs-8197fbf.js";

const META = {
  sock_dso_ll: { description: "Double socket", height: "450mm" },
  em_exit_l: { description: "Exit sign, arrow left", height: "2100mm" },
  sec_pir: { description: "Intruder PIR", height: "2400mm" },
  data_ont: { description: "Fibre ONT", height: "300mm" },
};
const drawing = (ids) => ({ meta: { projectName: "Plot 4" }, sheets: [{ placed: ids.map((symbolId) => ({ symbolId })) }] });
const times = (id, n) => Array.from({ length: n }, () => id);
const all = (boq) => boq.sections.flatMap((s) => s.items);
const line = (boq, re) => all(boq).find((i) => re.test(i.item));
const fam = (boq, key) => all(boq).find((i) => i.family === key);
const noIds = (v) => JSON.parse(JSON.stringify(v, (k, x) => (k === "id" ? undefined : x)));

// ---- Old quotes: exactly as before --------------------------------------------
// Every symbol the old links or the families touch, plus a few of their own.
const POOL = [
  "sock_sso_ll", "sock_dso_ll", "sock_dso_hl", "sock_dso_usb_ll", "pw_dso_rcd", "pw_sso_wp", "pw_dso_wp", "sock_fcu", "spur_unsw",
  "pw_fcu_key", "sock_tv", "dc_tv_sat", "data_point", "data_internet", "data_ont", "dc_quad", "sock_shaver", "sw_light", "sw_2g",
  "sw_3g", "sw_4g", "sw_2way", "sw_intermediate", "sc_timer", "sw_dimmer", "sw_pull", "sec_pir", "sw_pir_light", "sw_keycard",
  "sw_grid", "iso_dp", "fx_isolator", "pw_dp45", "pw_ccu_socket", "iso_rotary", "ev_charger", "lt_pendant", "lt_downlight",
  "lt_downlight_ip", "lg_gimbal", "lt_external_updown", "det_smoke", "det_heat", "det_co", "em_exit_l", "em_exit_r", "em_exit_ds",
  "em_m", "hv_boiler", "mk_floor_up",
];
function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function randomDrawing(r) { const ids = []; for (const id of POOL) { const n = Math.floor(r() * 4) - 1; for (let i = 0; i < n; i++) ids.push(id); } return drawing(ids); }
// An old quote as it might have been saved: prices, typed quantities, hidden
// lines, a renamed line, a deleted auto-line, a "TBC".
function savedOldQuote(seed) {
  const r = rng(seed);
  let boq = WAS.buildInitialBoq(randomDrawing(r), META, () => null, null, { vatOn: r() > 0.3 });
  boq = { ...boq, sections: boq.sections.map((sec) => ({ ...sec, items: sec.items.map((it) => {
    const o = { ...it };
    if (r() > 0.4) o.rate = Math.round(r() * 5000) / 100;
    if (r() > 0.92) o.rate = "TBC";
    if (r() > 0.85 && NOW.isDrawingLinked(it)) { o.qty = String(Math.floor(r() * 9)); o.qtyManual = true; }
    if (!NOW.isDrawingLinked(it) && r() > 0.7) o.qty = Math.floor(r() * 30);
    if (r() > 0.9) o.hideOnQuote = true;
    if (r() > 0.95) o.item = o.item + " (renamed)";
    return o;
  }) })) };
  const auto = all(boq).find((it) => it.fromDrawing);
  if (auto && r() > 0.5) boq.dismissed = [auto.symbolId];
  boq.quote = { show: { item: true, spec: r() > 0.5, qty: true, rate: r() > 0.3, total: true, subtotals: r() > 0.5 } };
  boq.clientNotes = r() > 0.5 ? "Price excludes making good" : "";
  return boq;
}

test("an old quote reopens exactly as it did: same lines, quantities and links", () => {
  for (let seed = 1; seed <= 60; seed++) {
    const saved = savedOldQuote(seed);
    const later = randomDrawing(rng(seed * 7 + 3)); // the drawing changed since
    for (const overrideTyped of [false, true]) {
      assert.deepEqual(noIds(NOW.reconcileBoq(saved, later, META, () => null, { overrideTyped })),
        noIds(WAS.reconcileBoq(saved, later, META, () => null, { overrideTyped })), `seed ${seed}`);
    }
    assert.equal(NOW.hasTypedDrawingQtys(saved), WAS.hasTypedDrawingQtys(saved));
    for (const it of all(saved)) assert.equal(NOW.isDrawingLinked(it), WAS.isDrawingLinked(it));
    assert.equal(FAM.applyFamilies(saved), saved); // not touched at all
    assert.equal(FAM.isGrouped(saved), false);
  }
});

test("an old quote's totals, materials list, client quote and CSV are exactly as before", () => {
  for (let seed = 1; seed <= 60; seed++) {
    const saved = WAS.reconcileBoq(savedOldQuote(seed), randomDrawing(rng(seed)), META, () => null);
    const opts = { projectName: "Plot 4", company: "Sparks Ltd", companyLines: ["Tel 0123"] };
    assert.deepEqual(OUT.boqTotals(saved), WAS_OUT.boqTotals(saved));
    assert.deepEqual(OUT.badNumberLines(saved), WAS_OUT.badNumberLines(saved));
    assert.deepEqual(OUT.quoteDoc(saved, opts), WAS_OUT.quoteDoc(saved, opts), `quote, seed ${seed}`);
    assert.deepEqual(OUT.materialsDoc(saved, { ...opts, notice: "n" }), WAS_OUT.materialsDoc(saved, { ...opts, notice: "n" }));
    assert.equal(OUT.docToCsv(OUT.quoteDoc(saved, opts)), WAS_OUT.docToCsv(WAS_OUT.quoteDoc(saved, opts)));
    for (const sec of saved.sections) assert.equal(OUT.sectionTotal(sec), WAS_OUT.sectionTotal(sec));
  }
});

test("the old links are kept word for word for old quotes", () => {
  assert.deepEqual(NOW.SECONDFIX_SYMBOLS, WAS.SECONDFIX_SYMBOLS);
});

// ---- New quotes: grouped ----------------------------------------------------------
test("a new quote is grouped: one line per family, with a breakdown", () => {
  const ids = [...times("em_exit_l", 2), ...times("em_exit_r", 3), "em_exit_u"];
  const boq = NOW.buildInitialBoq(drawing(ids), META, () => null, null, {});
  assert.equal(boq.layout, "grouped");
  const exit = fam(boq, "exit");
  assert.equal(exit.item, "Emergency exit signs");
  assert.equal(exit.qty, 6);
  assert.equal(exit.spec, "2 left, 3 right, 1 up");
  // No line of its own for each direction any more.
  assert.equal(all(boq).some((it) => it.fromDrawing && /exit/i.test(it.item)), false);
  // Every family has its line, even when nothing is drawn yet.
  for (const f of FAM.FAMILY_LIST) assert.ok(fam(boq, f.key), f.key);
});

test("exit signs: one price for every direction; double-sided is the only priced version", () => {
  const ids = [...times("em_exit_l", 2), "em_exit_r", ...times("em_exit_ds", 2)];
  let boq = NOW.buildInitialBoq(drawing(ids), META, () => null, null, {});
  const set = (patch) => { boq = FAM.applyFamilies({ ...boq, sections: boq.sections.map((s) => ({ ...s, items: s.items.map((it) => (it.family === "exit" ? { ...it, ...patch } : it)) })) }); };
  set({ rate: 40 });
  assert.equal(OUT.lineTotal(fam(boq, "exit")), 5 * 40);
  assert.equal(fam(boq, "exit").unit, 40);
  set({ prices: { ds: 65 } });
  assert.equal(OUT.lineTotal(fam(boq, "exit")), 3 * 40 + 2 * 65);
  assert.equal(fam(boq, "exit").unit, null); // the versions differ
  assert.deepEqual(FAM.FAMILIES.exit.variants.map((v) => v.key), ["ds"]);
  assert.equal(FAM.FAMILIES.exit.options.every((o) => !o.priced), true); // the rest just print
});

test("the template mistakes are fixed on grouped quotes", () => {
  const ids = ["pw_sso_wp", "pw_dso_wp", "sw_2way", "sw_intermediate", "sw_dimmer", "sc_dimmer_2g", "sw_pull", "sw_keycard",
    "sw_pir_light", "sec_pir", "data_point", "data_ont"];
  const boq = NOW.buildInitialBoq(drawing(ids), META, () => null, null, {});
  assert.equal(fam(boq, "wp").qty, 2);                            // external sockets
  assert.equal(fam(boq, "switch").spec.startsWith("1 × 1 gang 2-way, 1 intermediate"), true);
  assert.equal(line(boq, /^Dimmer switch$/).qty, 2);
  assert.equal(line(boq, /^Pull cord switch$/).qty, 1);
  assert.equal(line(boq, /^Keycard switch$/).qty, 1);
  assert.equal(line(boq, /^PIR lighting sensor$/).qty, 1);          // the lighting PIR...
  assert.equal(line(boq, /^Intruder PIR$/).qty, 1);                 // ...the intruder PIR is its own line
  assert.equal(fam(boq, "data").qty, 1);                            // no ONT in the data points
  assert.equal(line(boq, /^Fibre ONT$/).qty, 1);
  assert.equal(all(boq).some((it) => it.item === "Round band"), false); // no repeat of the clip lines
  assert.equal(all(WAS.buildInitialBoq(drawing([]), META, () => null, null, {})).some((it) => it.item === "Round band"), true);
});

test("downlights: one price for all; IP, fire-rated, tilt and dimmable only print", () => {
  let boq = NOW.buildInitialBoq(drawing([...times("lt_downlight", 6), ...times("lt_downlight_ip", 2), "lg_downlight_fr", "lg_gimbal"]), META, () => null, null, {});
  boq = FAM.applyFamilies({ ...boq, sections: boq.sections.map((s) => ({ ...s, items: s.items.map((it) => (it.family === "downlight"
    ? { ...it, rate: 18, opts: { fire: "yes", ip: "ip65", tilt: "fixed", dim: "yes", colour: "warm" } } : it)) })) });
  const dl = fam(boq, "downlight");
  assert.equal(dl.qty, 10);
  assert.equal(dl.unit, 18);
  assert.equal(OUT.lineTotal(dl), 180);
  assert.equal(dl.spec, "6 standard, 2 IP-rated, 1 fire-rated, 1 adjustable · fire-rated · IP65 · fixed · dimmable · Warm white");
  assert.equal(FAM.FAMILIES.downlight.variants.length, 0);
  assert.equal(FAM.FAMILIES.downlight.options.some((o) => o.priced), false);
});

test("sockets: a price per version, priced picks add '+£ each', labels print, Finish follows the quote unless the line picks its own", () => {
  let boq = NOW.buildInitialBoq(drawing([...times("sock_dso_ll", 8), ...times("sock_sso_ll", 4), ...times("sock_dso_usb_ll", 2), "pw_dso_clean"]), META, () => null, null, {});
  const edit = (fn) => { boq = FAM.applyFamilies(fn(boq)); };
  const onSockets = (patch) => edit((b) => ({ ...b, sections: b.sections.map((s) => ({ ...s, items: s.items.map((it) => (it.family === "socket" ? { ...it, ...patch } : it)) })) }));
  onSockets({ rate: 9, prices: { double: 12, double_usb: 20, double_ce: 15 } });
  let s = fam(boq, "socket");
  assert.equal(OUT.lineTotal(s), 8 * 12 + 4 * 9 + 2 * 20 + 15);
  assert.equal(s.spec, "4 single, 8 double, 2 double with USB, 1 double clean earth · White plastic");
  // USB type: +£ on the USB sockets only.
  onSockets({ opts: { usb: "ac" }, optRates: { usb: { ac: 3 } } });
  s = fam(boq, "socket");
  assert.equal(OUT.lineTotal(s), 8 * 12 + 4 * 9 + 2 * 23 + 15);
  assert.match(s.spec, /White plastic · USB-A \+ C$/);
  // The quote's Finish: brushed steel, +£4 each on this line.
  edit((b) => ({ ...b, settings: { ...b.settings, finish: "brushed_steel" } }));
  onSockets({ optRates: { usb: { ac: 3 }, finish: { brushed_steel: 4 } } });
  s = fam(boq, "socket");
  assert.equal(OUT.lineTotal(s), 8 * 16 + 4 * 13 + 2 * 27 + 19);
  assert.match(s.spec, /Brushed steel/);
  // The line's own pick beats the quote's.
  onSockets({ opts: { usb: "ac", finish: "white" } });
  assert.match(fam(boq, "socket").spec, /White plastic/);
  assert.match(fam(boq, "switch").spec || "Brushed steel", /Brushed steel/);
});

test("the client quote: one row per family; mixed prices show in the description only when unit prices are shown", () => {
  let boq = NOW.buildInitialBoq(drawing([...times("sock_dso_ll", 3), "sock_sso_ll"]), META, () => null, null, {});
  boq = FAM.applyFamilies({ ...boq, sections: boq.sections.map((s) => ({ ...s, items: s.items.map((it) => (it.family === "socket" ? { ...it, rate: 10, prices: { double: 12 } } : it)) })) });
  const full = OUT.quoteDoc({ ...boq, quote: { show: OUT.PRESET_SHOW.full } });
  const row = full.sections.flatMap((s) => s.rows).find((r) => r.item === "Socket outlets");
  assert.equal(row.qty, "4");
  assert.equal(row.rate, null);
  assert.equal(row.total, 46);
  assert.equal(row.spec, "1 single @ £10.00, 3 double @ £12.00 · White plastic");
  const lineTotalsOnly = OUT.quoteDoc({ ...boq, quote: { show: OUT.PRESET_SHOW.lineTotals } });
  const row2 = lineTotalsOnly.sections.flatMap((s) => s.rows).find((r) => r.item === "Socket outlets");
  assert.equal(row2.spec, "1 single, 3 double · White plastic"); // no unit prices leak
  // The materials list: the breakdown, no prices.
  const mat = OUT.materialsDoc(boq);
  assert.equal(mat.sections.flatMap((s) => s.rows).find((r) => r.item === "Socket outlets").spec, "1 single, 3 double · White plastic");
  assert.equal(OUT.boqTotals(boq).net, 46);
});

test("back boxes: counted from the accessories drawn; material from the quote or the line; sizes can be changed", () => {
  const ids = [...times("sock_dso_ll", 4), ...times("sock_sso_ll", 2), ...times("sw_light", 3), "sw_4g", "lt_downlight", "pw_sso_wp"];
  let boq = NOW.buildInitialBoq(drawing(ids), META, () => null, null, { boxMaterial: "dry_lining" });
  assert.equal(fam(boq, "backbox").qty, 10); // not the downlight or the weatherproof socket
  assert.equal(fam(boq, "backbox").spec, "3 × 1G 25mm, 2 × 1G 35mm, 1 × 2G 25mm, 4 × 2G 35mm · dry-lining");
  // The sockets line picks metal flush for its boxes.
  const edit = (key, patch) => { boq = FAM.applyFamilies({ ...boq, sections: boq.sections.map((s) => ({ ...s, items: s.items.map((it) => (it.family === key ? { ...it, ...patch } : it)) })) }); };
  edit("socket", { opts: { box: "metal_flush" } });
  assert.equal(fam(boq, "backbox").spec, "3 × 1G 25mm dry-lining, 2 × 1G 35mm metal flush, 1 × 2G 25mm dry-lining, 4 × 2G 35mm metal flush");
  // Prices: by size, plus the material's "+£ each".
  edit("backbox", { rate: 1, prices: { "2|35": 1.5 }, optRates: { material: { metal_flush: 0.25 } } });
  assert.equal(OUT.lineTotal(fam(boq, "backbox")), 3 * 1 + 2 * 1.25 + 1 * 1 + 4 * 1.75);
  // The 4-gang switch into a 2G 35mm box instead; the single sockets into 47mm; no box for the 1-gang switches.
  edit("backbox", { boxes: { sw_4g: { d: "35" }, sock_sso_ll: { d: "47" }, sw_light: { g: 0 } } });
  assert.equal(fam(boq, "backbox").qty, 7);
  assert.match(fam(boq, "backbox").spec, /1 × 2G 35mm dry-lining/);
  assert.match(fam(boq, "backbox").spec, /2 × 1G 47mm metal flush/);
});

test("a count typed in a breakdown is kept on reopening, and Refresh from drawing puts the drawing's back", () => {
  const d = drawing(times("em_exit_l", 2));
  let boq = NOW.buildInitialBoq(d, META, () => null, null, {});
  boq = FAM.applyFamilies({ ...boq, sections: boq.sections.map((s) => ({ ...s, items: s.items.map((it) => (it.family === "exit" ? { ...it, typed: { em_exit_l: "5" } } : it)) })) });
  assert.equal(fam(boq, "exit").qty, 5);
  assert.equal(NOW.hasTypedDrawingQtys(boq), true);
  assert.equal(fam(NOW.reconcileBoq(boq, d, META, () => null), "exit").qty, 5);
  assert.equal(fam(NOW.reconcileBoq(boq, d, META, () => null, { overrideTyped: true }), "exit").qty, 2);
});

test("a family whose line was deleted from the presets: its symbols get lines of their own again", () => {
  const tpl = NOW.templateForSaving(NOW.templateForEditing(null)).map((s) => ({ ...s, items: s.items.filter((it) => it.family !== "exit") }));
  const boq = NOW.buildInitialBoq(drawing(times("em_exit_l", 2)), META, () => null, tpl, {});
  assert.equal(fam(boq, "exit"), undefined);
  assert.equal(line(boq, /^Exit sign, arrow left$/).qty, 2);
});

// ---- Presets ----------------------------------------------------------------------
test("presets saved in the old shape open grouped, with their prices on the right versions", () => {
  const old = WAS.templateForSaving(WAS.templateForEditing(null));
  const at = (re) => old.flatMap((s) => s.items).find((i) => re.test(i.item));
  at(/^Single sockets$/).rate = 9; at(/^Double sockets$/).rate = 12; at(/^Double sockets with USB$/).rate = 21;
  at(/^1 gang light switch$/).rate = 6; at(/^Intermediate light switch$/).rate = 14; at(/^Downlights$/).rate = 18;
  at(/^Heat detectors$/).rate = 30; at(/^Smoke detectors$/).rate = 25; at(/^25mm back boxes$/).rate = 0.8;
  at(/^Double sockets$/).spec = "MK Logic Plus"; at(/^Single sockets$/).spec = "MK Logic Plus";
  const ed = NOW.templateForEditing(old);
  const f = (k) => ed.flatMap((s) => s.items).find((i) => i.family === k);
  assert.deepEqual(f("socket").prices, { single: 9, double: 12, double_usb: 21 });
  assert.equal(f("socket").note, "MK Logic Plus");
  assert.deepEqual(f("switch").prices, { g1: 6, int: 14 });
  assert.equal(f("downlight").rate, 18);
  assert.equal(f("alarm").rate, 25); assert.deepEqual(f("alarm").prices, { heat: 30 });
  assert.equal(f("backbox").rate, 0.8);
  assert.equal(ed.find((s) => s.key === "firstfix").items.some((i) => /back box/i.test(i.item) && !i.family), false);
  assert.equal(ed.flatMap((s) => s.items).some((i) => i.item === "Round band"), false);
  // Ordinary lines stay ordinary.
  assert.equal(ed.flatMap((s) => s.items).find((i) => i.item === "Dimmer switch").sf, "sw_dimmer");
});

test("family prices and picks save with the presets, and a new quote starts with them", () => {
  const ed = NOW.templateForEditing(null);
  const e = ed.flatMap((s) => s.items).find((i) => i.family === "exit");
  e.rate = "42.50"; e.prices = { ds: "70" }; e.opts = { mode: "m" }; e.note = "Self-contained LED";
  const saved = NOW.templateForSaving(ed);
  const s = saved.flatMap((x) => x.items).find((i) => i.family === "exit");
  assert.deepEqual(s, { family: "exit", item: "Emergency exit signs", note: "Self-contained LED", rate: 42.5, prices: { ds: 70 }, opts: { mode: "m" } });
  const boq = NOW.buildInitialBoq(drawing(["em_exit_l", "em_exit_ds"]), META, () => null, saved, { finish: "black_nickel", boxMaterial: "surface" });
  assert.equal(OUT.lineTotal(fam(boq, "exit")), 42.5 + 70);
  assert.equal(fam(boq, "exit").spec, "1 left, 1 double-sided · maintained · Self-contained LED");
  assert.deepEqual(boq.settings, { finish: "black_nickel", boxMaterial: "surface" });
});

test("a new drawing's copy of the presets keeps the Finish and Back box material of that day", () => {
  const copy = NOW.presetsSnapshot(null, { vatOn: true, finish: "polished_chrome", boxMaterial: "dry_lining" });
  assert.equal(copy.finish, "polished_chrome");
  assert.equal(copy.boxMaterial, "dry_lining");
  const start = NOW.quoteStartPresets({ quotePresets: copy }, null, { finish: "white", boxMaterial: "metal_flush" });
  assert.equal(start.prefs.finish, "polished_chrome");
  assert.equal(start.prefs.boxMaterial, "dry_lining");
  // A copy from before the settings existed takes the account's.
  const older = { template: null, vatOn: true, at: "2026-11-01T00:00:00.000Z" };
  assert.equal(NOW.quoteStartPresets({ quotePresets: older }, null, { finish: "matt_black" }).prefs.finish, "matt_black");
});

// ---- Switch to grouped quote -------------------------------------------------------------
test("switching an old quote: prices carried over, totals the same where they map cleanly, the old one kept", () => {
  const d = drawing([...times("sock_dso_ll", 4), ...times("sock_sso_ll", 2), ...times("sw_light", 3), "lt_downlight", "det_smoke", "hv_boiler"]);
  let old = WAS.buildInitialBoq(d, META, () => null, null, {});
  old = { ...old, sections: old.sections.map((s) => ({ ...s, items: s.items.map((it) => {
    const price = { "Double sockets": 12, "Single sockets": 9, "1 gang light switch": 6, "Downlights": 18, "Smoke detectors": 25, "First fix labour": 250 }[it.item];
    return price ? { ...it, rate: price, ...(it.item === "First fix labour" ? { qty: 2 } : {}) } : it;
  }) })) };
  old = WAS.reconcileBoq(old, d, META, () => null);
  const grouped = NOW.groupBoq(old, d, META, () => null, {});
  assert.equal(grouped.layout, "grouped");
  assert.equal(OUT.boqTotals(grouped).net, WAS_OUT.boqTotals(old).net);
  assert.deepEqual(fam(grouped, "socket").prices, { double: 12, single: 9 });
  assert.equal(fam(grouped, "socket").spec, "2 single, 4 double · White plastic");
  assert.equal(line(grouped, /^First fix labour$/).qty, 2);
  assert.deepEqual(grouped.prevLayout, old);                 // switch back = exactly the old quote
  assert.deepEqual(NOW.groupingChanges(old, grouped), []);
  assert.equal(NOW.groupBoq(grouped, d, META, () => null, {}), grouped); // already grouped
});

test("switching: anything that changes is listed for the preview", () => {
  const d = drawing([...times("em_exit_l", 2), "em_exit_r", "sec_pir", "sock_dso_ll"]);
  let old = WAS.buildInitialBoq(d, META, () => null, null, {});
  old = { ...old, sections: old.sections.map((s) => ({ ...s, items: s.items.map((it) => {
    if (it.symbolId === "em_exit_l") return { ...it, rate: 30 };
    if (it.symbolId === "em_exit_r") return { ...it, rate: 32 };
    if (it.item === "PIR lighting sensor") return { ...it, rate: 45 };
    if (it.item === "Double sockets") return { ...it, rate: 12, qty: "6", qtyManual: true };
    if (it.item === "25mm back boxes") return { ...it, qty: 20, rate: 0.8 };
    return it;
  }) })) };
  const grouped = NOW.groupBoq(old, d, META, () => null, {});
  const ch = NOW.groupingChanges(old, grouped);
  // Two exit sign lines with different prices become one price: the first
  // line on the old quote (arrow right, £32) wins, and the left arrows change.
  assert.deepEqual(ch.find((c) => c.symbolId === "em_exit_l"), { kind: "price", symbolId: "em_exit_l", qty: 2, before: 30, after: 32, from: "Exit sign, arrow left", to: "Emergency exit signs", toFamily: true });
  assert.equal(ch.some((c) => c.symbolId === "em_exit_r"), false);
  assert.deepEqual(ch.find((c) => c.symbolId === "sec_pir"), { kind: "price", symbolId: "sec_pir", qty: 1, before: 45, after: 0, from: "PIR lighting sensor", to: "Intruder PIR", toFamily: false });
  assert.deepEqual(ch.find((c) => c.kind === "typed"), { kind: "typed", item: "Double sockets", typed: "6" });
  assert.deepEqual(ch.find((c) => c.kind === "backbox"), { kind: "backbox", item: "25mm back boxes", qty: 20, rate: 0.8 });
  assert.equal(fam(grouped, "backbox").rate, 0.8);
});

test("every symbol a family, link or back box names is in the library, and each is in one family only", async () => {
  // (The symbol check also checks this, against the real library.)
  const seen = new Map();
  for (const f of FAM.FAMILY_LIST) for (const id of Object.keys(f.symbols)) {
    assert.equal(seen.has(id), false, `${id} in ${seen.get(id)} and ${f.key}`);
    seen.set(id, f.key);
    const v = f.symbols[id].v;
    assert.ok(v === null || f.variants.some((x) => x.key === v), `${id}: unknown version ${v}`);
  }
  for (const ids of Object.values(FAM.GROUPED_LINKS)) for (const id of ids) assert.equal(seen.has(id), false, `${id} is in a family and a line`);
});

// ---- The screens (checked in the source; they need a browser) ---------------------
import { readFileSync } from "node:fs";
const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("the Quote screen: Switch to grouped quote only on an old quote, with a preview before anything changes", () => {
  const q = src("components/SheetParts.jsx");
  const boq = q.slice(q.indexOf("export function BillOfQuantities"), q.indexOf("export function MetaEditor"));
  // Every change re-works the family lines; an old quote goes through untouched.
  assert.match(boq, /const setBoq = \(next\) => setBoqState\(\(b\) => applyFamilies\(typeof next === "function" \? next\(b\) : next\)\);/);
  // The button: old layout, not read-only.
  assert.match(boq, /\{!grouped && !readOnly && \([\s\S]{0,400}data-old-layout[\s\S]{0,700}onClick=\{openSwitch\}[^>]*>Switch to grouped quote<\/button>/);
  // Opening it only works the grouped version out; Switch is what saves it.
  const open = boq.slice(boq.indexOf("const openSwitch = () => {"), boq.indexOf("const confirmSwitch"));
  assert.doesNotMatch(open, /setBoq\(/);
  assert.match(open, /groupBoq\(boq, project, SYMBOL_META, findSymbol, boqPrefs\)/);
  assert.match(boq, /const confirmSwitch = \(\) => \{\n\s*if \(!switchView\) return;\n\s*setBoq\(switchView\.next\);/);
  // Back to the old layout: exactly the quote kept from before switching.
  assert.match(boq, /setBoq\(boq\.prevLayout\);/);
  // The preview shows the same pages Download PDF makes, the totals and the changes.
  const dialog = q.slice(q.indexOf("function SwitchToGrouped"), q.indexOf("export function MetaEditor"));
  assert.match(dialog, /<QuotePreview doc=\{doc\}/);
  assert.match(dialog, /Keep the old layout/);
  assert.match(dialog, /data-switch-totals/);
});

test("the Quote screen: Finish and Back box material for the whole quote, on grouped quotes only", () => {
  const q = src("components/SheetParts.jsx");
  assert.match(q, /\{grouped && \(\n\s*<div data-quote-settings/);
  assert.match(q, /\{SETTINGS\.map\(\(s\) => \(/);
});

test("the Presets page saves the Finish and Back box material defaults with the presets", () => {
  const q = src("components/SheetParts.jsx");
  const ed = q.slice(q.indexOf("export function BoqTemplateEditor"), q.indexOf("export function BillOfQuantities"));
  assert.match(ed, /onSave\(templateForSaving\(t\), \{ \.\.\.\(savedPrefs \|\| \{\}\), vatOn: v, \.\.\.d \}\)/);
  assert.match(ed, /<FamilyPanel line=\{it\} presets settings=\{defaults\}/);
});
