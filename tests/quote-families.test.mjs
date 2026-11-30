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
// A family line changed as the open view would change it.
const edit = (boq, key, patch) => FAM.applyFamilies({ ...boq, sections: boq.sections.map((s) => ({ ...s, items: s.items.map((it) => (it.family === key ? { ...it, ...(typeof patch === "function" ? patch(it) : patch) } : it)) })) });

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
  // Every family has its line, even when nothing is drawn yet; no quote-wide settings.
  for (const f of FAM.FAMILY_LIST) assert.ok(fam(boq, f.key), f.key);
  assert.equal("settings" in boq, false);
});

test("the open view lists only the types drawn, one row each; label-only versions are one row", () => {
  const ids = [...times("sock_dso_ll", 3), "sock_dso_hl", "sock_sso_ll", "sock_dso_usb_ll", ...times("em_exit_l", 2), ...times("em_exit_r", 2), "em_exit_ds",
    ...times("lt_downlight", 6), ...times("lt_downlight_ip", 2)];
  const boq = NOW.buildInitialBoq(drawing(ids), META, () => null, null, {});
  const rows = (k) => FAM.familyRows(fam(boq, k), boq.counts);
  assert.deepEqual(rows("socket").map((r) => [r.label, r.count]), [["Single", 1], ["Double", 4], ["Double USB", 1]]);
  assert.deepEqual(rows("exit").map((r) => [r.label, r.count, r.subs]), [["Exit signs", 4, ["2 left", "2 right"]], ["Double-sided", 1, []]]);
  assert.deepEqual(rows("downlight").map((r) => [r.label, r.count, r.subs]), [["Downlights", 8, ["6 standard", "2 IP-rated"]]]);
  assert.equal(fam(boq, "downlight").spec, "6 standard, 2 IP-rated");
  assert.equal(fam(boq, "socket").spec, "1 single, 4 double, 1 double USB");
  // A type not drawn isn't listed.
  assert.equal(rows("socket").some((r) => r.t === "double_ups"), false);
});

test("exit signs: one price for every arrow; double-sided is its own row and price", () => {
  let boq = NOW.buildInitialBoq(drawing([...times("em_exit_l", 2), "em_exit_r", ...times("em_exit_ds", 2)]), META, () => null, null, {});
  boq = edit(boq, "exit", { prices: { sign: 40 } });
  assert.equal(OUT.lineTotal(fam(boq, "exit")), 3 * 40);          // the double-sided signs have no price yet
  boq = edit(boq, "exit", { prices: { sign: 40, ds: 65 } });
  assert.equal(OUT.lineTotal(fam(boq, "exit")), 3 * 40 + 2 * 65);
  assert.equal(fam(boq, "exit").unit, null);                     // two prices on the line
  assert.equal(fam(boq, "exit").spec, "2 left, 1 right, 2 double-sided");
});

test("the template mistakes are fixed on grouped quotes", () => {
  const ids = ["pw_sso_wp", "pw_dso_wp", "sw_2way", "sw_intermediate", "sw_dimmer", "sc_dimmer_2g", "sw_pull", "sw_keycard",
    "sw_pir_light", "sec_pir", "data_point", "data_ont"];
  const boq = NOW.buildInitialBoq(drawing(ids), META, () => null, null, {});
  assert.equal(fam(boq, "wp").qty, 2);                            // external sockets
  assert.equal(fam(boq, "switch").spec, "1 × 1 gang, 1 intermediate"); // 2-way and intermediate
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

test("every row has a Product / range and a Description; Split shares a row across parts, each with its own range, description, count and price", () => {
  let boq = NOW.buildInitialBoq(drawing([...times("sock_dso_ll", 4), "sock_sso_ll"]), META, () => null, null, {});
  boq = edit(boq, "socket", { prices: { double: 12, single: 9 } });
  assert.equal(OUT.lineTotal(fam(boq, "socket")), 4 * 12 + 9);
  assert.equal(fam(boq, "socket").spec, "1 single, 4 double"); // nothing typed: as before
  // The whole double row in one range, with a description and its own price.
  boq = edit(boq, "socket", { rows: { double: { parts: [{ range: "Black nickel – Knightsbridge", desc: "2G switched" }] } }, rangePrices: { double: { "Black nickel – Knightsbridge": 16 } } });
  assert.equal(fam(boq, "socket").spec, "1 single; 4 double – 2G switched – Black nickel – Knightsbridge");
  assert.equal(OUT.lineTotal(fam(boq, "socket")), 4 * 16 + 9);
  // Split: 3 White – Click Mode, 1 Brushed chrome (no price of its own yet: the type's).
  boq = edit(boq, "socket", { rows: { double: { parts: [{ range: "White – Click Mode", desc: "" }, { range: "Brushed chrome", desc: "", qty: "1" }] } } });
  const rows = FAM.familyRows(fam(boq, "socket"), boq.counts);
  assert.deepEqual(rows.find((r) => r.t === "double").parts.map((p) => [p.range, p.qty, p.rate]), [["White – Click Mode", 3, 12], ["Brushed chrome", 1, 12]]);
  assert.equal(fam(boq, "socket").spec, "1 single; 3 double – White – Click Mode; 1 double – Brushed chrome");
  // A range's price, whatever the case it's typed in.
  boq = edit(boq, "socket", (it) => FAM.pricePatch(it, "double", { range: "brushed CHROME" }, "15"));
  assert.equal(OUT.lineTotal(fam(boq, "socket")), 3 * 12 + 15 + 9);
  assert.equal(FAM.priceValue(fam(boq, "socket"), "double", { range: "Brushed Chrome" }), "15");
  // No range: the type's own price box.
  assert.deepEqual(FAM.pricePatch(fam(boq, "socket"), "double", {}, "13").prices, { double: "13", single: 9 });
  // Every family, not only accessories: a downlight row and an exit sign row.
  boq = NOW.buildInitialBoq(drawing(["lt_downlight", "lt_downlight_ip", ...times("em_exit_l", 2), "em_exit_r"]), META, () => null, null, {});
  boq = edit(boq, "downlight", { rows: { dl: { parts: [{ range: "Collingwood H2 Pro", desc: "IP65, fire-rated" }] } } });
  assert.equal(fam(boq, "downlight").spec, "1 standard, 1 IP-rated – IP65, fire-rated – Collingwood H2 Pro");
  boq = edit(boq, "exit", { rows: { sign: { parts: [{ range: "Maintained", desc: "" }, { range: "Non-maintained", qty: "1" }] } } });
  assert.equal(fam(boq, "exit").spec, "2 left, 1 right: 2 – Maintained; 1 – Non-maintained");
});

test("a quote saved with finishes: each finish reads as the range of that name, at the same price, with the same totals", () => {
  let boq = NOW.buildInitialBoq(drawing([...times("sock_dso_ll", 4), "sock_sso_ll"]), META, () => null, null, {});
  // As the Finish dropdown saved them: the double row split White / Brushed chrome / a typed Other.
  boq = edit(boq, "socket", {
    prices: { double: 12, single: 9 },
    finishPrices: { double: { brushed_chrome: 15, "other:satin brass": 20 } },
    rows: { double: { parts: [{ finish: "white" }, { finish: "brushed_chrome", qty: "1" }, { finish: "other", other: "Satin Brass", qty: "1" }] } },
  });
  const parts = FAM.familyRows(fam(boq, "socket"), boq.counts).find((r) => r.t === "double").parts;
  assert.deepEqual(parts.map((p) => [p.range, p.qty, p.rate]), [["White", 2, 12], ["Brushed chrome", 1, 15], ["Satin Brass", 1, 20]]);
  assert.equal(OUT.lineTotal(fam(boq, "socket")), 2 * 12 + 15 + 20 + 9); // the total it always had
  assert.equal(fam(boq, "socket").spec, "1 single; 2 double – White; 1 double – Brushed chrome; 1 double – Satin Brass");
  // Its price boxes: each finish's own price, under its name.
  assert.equal(FAM.priceValue(fam(boq, "socket"), "double", { finish: "brushed_chrome" }), 15);
  assert.equal(FAM.priceValue(fam(boq, "socket"), "double", { range: "satin brass" }), 20);
  // A finish part changed on screen is saved as a range of the same name.
  assert.deepEqual(FAM.toPart({ finish: "black_nickel", qty: "2" }), { range: "Black nickel", desc: "", qty: "2" });
  // The old line's only part in a finish: same as a range.
  const one = edit(boq, "socket", { rows: { double: { parts: [{ finish: "brushed_chrome" }] } } });
  assert.equal(OUT.lineTotal(fam(one, "socket")), 4 * 15 + 9);
});

test("+ Add type: a type that isn't drawn, with a typed count", () => {
  let boq = NOW.buildInitialBoq(drawing(["sock_dso_ll"]), META, () => null, null, {});
  boq = edit(boq, "socket", { added: ["double_ups"], typed: { double_ups: "2" }, prices: { double: 12, double_ups: 30 } });
  const rows = FAM.familyRows(fam(boq, "socket"), boq.counts);
  assert.deepEqual(rows.map((r) => [r.label, r.count, r.added]), [["Double", 1, false], ["Double UPS", 2, true]]);
  assert.equal(OUT.lineTotal(fam(boq, "socket")), 12 + 60);
  // Not a drawing count: Refresh from drawing leaves it.
  assert.equal(NOW.hasTypedDrawingQtys(boq), false);
  const d = drawing(["sock_dso_ll"]);
  assert.equal(fam(NOW.reconcileBoq(boq, d, META, () => null, { overrideTyped: true }), "socket").qty, 3);
});

test("the client quote: one row per family; mixed prices show in the description only when unit prices are shown", () => {
  let boq = NOW.buildInitialBoq(drawing([...times("sock_dso_ll", 3), "sock_sso_ll"]), META, () => null, null, {});
  boq = edit(boq, "socket", { prices: { single: 10, double: 12 } });
  const full = OUT.quoteDoc({ ...boq, quote: { show: OUT.PRESET_SHOW.full } });
  const row = full.sections.flatMap((s) => s.rows).find((r) => r.item === "Socket outlets");
  assert.equal(row.qty, "4");
  assert.equal(row.rate, null);
  assert.equal(row.total, 46);
  assert.equal(row.spec, "1 single @ £10.00, 3 double @ £12.00");
  const lineTotalsOnly = OUT.quoteDoc({ ...boq, quote: { show: OUT.PRESET_SHOW.lineTotals } });
  assert.equal(lineTotalsOnly.sections.flatMap((s) => s.rows).find((r) => r.item === "Socket outlets").spec, "1 single, 3 double");
  // One price: in the Unit price column, as any line.
  const one = edit(boq, "socket", { prices: { single: 12, double: 12 } });
  const r1 = OUT.quoteDoc({ ...one, quote: { show: OUT.PRESET_SHOW.full } }).sections.flatMap((s) => s.rows).find((r) => r.item === "Socket outlets");
  assert.equal(r1.rate, 12); assert.equal(r1.spec, "1 single, 3 double");
  // The materials list: the breakdown, no prices.
  assert.equal(OUT.materialsDoc(boq).sections.flatMap((s) => s.rows).find((r) => r.item === "Socket outlets").spec, "1 single, 3 double");
  assert.equal(OUT.boqTotals(boq).net, 46);
});

test("back boxes: a list by box type, counted from the accessories drawn; type and count changeable, rows can be added", () => {
  const ids = [...times("sock_dso_ll", 4), "sock_sso_ll", ...times("sw_light", 3), "lt_downlight", "pw_sso_wp"];
  let boq = NOW.buildInitialBoq(drawing(ids), META, () => null, null, {});
  const box = () => fam(boq, "backbox");
  assert.equal(box().qty, 8); // not the downlight or the weatherproof socket
  assert.equal(box().spec, "3 × 1G 25mm metal, 1 × 1G 35mm metal, 4 × 2G 35mm metal");
  assert.deepEqual(FAM.backBoxRows(box(), boq.counts).map((r) => [r.label, r.qty]), [["1G 25mm metal", 3], ["1G 35mm metal", 1], ["2G 35mm metal", 4]]);
  // The doubles into dry-lining boxes, one more than drawn; a 3G box added; prices by box type.
  boq = edit(boq, "backbox", { boxEdits: { "2|35": { m: "dry", qty: "5" } }, boxExtra: [{ id: "x1", g: 3, d: "35", m: "metal", qty: "1" }],
    prices: { "1|25|metal": 0.6, "1|35|metal": 0.7, "2|35|dry": 1.1, "3|35|metal": 2 } });
  assert.equal(box().spec, "3 × 1G 25mm metal, 1 × 1G 35mm metal, 5 × 2G 35mm dry-lining, 1 × 3G 35mm metal");
  assert.equal(OUT.lineTotal(box()), 3 * 0.6 + 0.7 + 5 * 1.1 + 2);
  // Refresh from drawing: the typed count goes, the type stays; the added row stays.
  assert.equal(NOW.hasTypedDrawingQtys(boq), true);
  const back = fam(NOW.reconcileBoq(boq, drawing(ids), META, () => null, { overrideTyped: true }), "backbox");
  assert.equal(back.spec, "3 × 1G 25mm metal, 1 × 1G 35mm metal, 4 × 2G 35mm dry-lining, 1 × 3G 35mm metal");
  // Two rows of the same type are one entry on the quote.
  boq = edit(boq, "backbox", { boxEdits: { "1|25": { d: "35" } }, boxExtra: [] });
  assert.match(box().spec, /^4 × 1G 35mm metal, /);
});

test("the closed line's Unit rate edits the price when the line has just one row", () => {
  let boq = NOW.buildInitialBoq(drawing(times("em_exit_l", 3)), META, () => null, null, {});
  assert.deepEqual(FAM.onlyPart(fam(boq, "exit"), boq.counts).t, "sign");
  boq = NOW.buildInitialBoq(drawing(["em_exit_l", "em_exit_ds"]), META, () => null, null, {});
  assert.equal(FAM.onlyPart(fam(boq, "exit"), boq.counts), null);
  boq = NOW.buildInitialBoq(drawing(times("sock_dso_ll", 2)), META, () => null, null, {});
  assert.deepEqual(FAM.onlyPart(fam(boq, "backbox"), boq.counts), { box: "2|35|metal" });
});

test("a family whose line was deleted from the presets: its symbols get lines of their own again", () => {
  const tpl = NOW.templateForSaving(NOW.templateForEditing(null)).map((s) => ({ ...s, items: s.items.filter((it) => it.family !== "exit") }));
  const boq = NOW.buildInitialBoq(drawing(times("em_exit_l", 2)), META, () => null, tpl, {});
  assert.equal(fam(boq, "exit"), undefined);
  assert.equal(line(boq, /^Exit sign, arrow left$/).qty, 2);
});

// ---- Presets ----------------------------------------------------------------------
test("presets saved in the old shape open grouped, with their prices on the right types", () => {
  const old = WAS.templateForSaving(WAS.templateForEditing(null));
  const at = (re) => old.flatMap((s) => s.items).find((i) => re.test(i.item));
  at(/^Single sockets$/).rate = 9; at(/^Double sockets$/).rate = 12; at(/^Double sockets with USB$/).rate = 21;
  at(/^1 gang light switch$/).rate = 6; at(/^Intermediate light switch$/).rate = 14; at(/^Downlights$/).rate = 18;
  at(/^Heat detectors$/).rate = 30; at(/^Smoke detectors$/).rate = 25; at(/^Fused spurs$/).rate = 11;
  at(/^25mm back boxes$/).rate = 0.8; at(/^35mm Fast-Fix back boxes$/).rate = 1.2;
  const ed = NOW.templateForEditing(old);
  const f = (k) => ed.flatMap((s) => s.items).find((i) => i.family === k);
  assert.deepEqual(f("socket").prices, { single: 9, double: 12, double_usb: 21 });
  assert.deepEqual(f("switch").prices, { g1: 6, int: 14 });
  assert.deepEqual(f("fcu").prices, { switched: 11, unswitched: 11 });
  assert.deepEqual(f("downlight").prices, { dl: 18 });
  assert.deepEqual(f("alarm").prices, { smoke: 25, heat: 30 });
  assert.deepEqual(f("backbox").prices, { "1|25|metal": 0.8, "2|25|metal": 0.8, "1|35|dry": 1.2, "2|35|dry": 1.2 });
  assert.equal(ed.find((s) => s.key === "firstfix").items.some((i) => /back box/i.test(i.item) && !i.family), false);
  assert.equal(ed.flatMap((s) => s.items).some((i) => i.item === "Round band"), false);
  // Ordinary lines stay ordinary.
  assert.equal(ed.flatMap((s) => s.items).find((i) => i.item === "Dimmer switch").sf, "sw_dimmer");
});

test("prices for each type, and for a type in a Product / range, save with the presets; a new quote starts with them; old finish prices carry over by name", () => {
  const ed = NOW.templateForEditing(null);
  const s = ed.flatMap((x) => x.items).find((i) => i.family === "socket");
  s.prices = { double: "12.50", single: "", double_usb: "abc" };
  s.rangePrices = { double: { "Brushed chrome – Knightsbridge": "15", "": "4", "White": "" } };
  const saved = NOW.templateForSaving(ed).flatMap((x) => x.items).find((i) => i.family === "socket");
  assert.deepEqual(saved, { family: "socket", item: "Socket outlets", prices: { double: 12.5 }, rangePrices: { double: { "Brushed chrome – Knightsbridge": 15 } } });
  let boq = NOW.buildInitialBoq(drawing(times("sock_dso_ll", 3)), META, () => null, NOW.templateForSaving(ed), {});
  assert.equal(OUT.lineTotal(fam(boq, "socket")), 3 * 12.5);
  boq = edit(boq, "socket", { rows: { double: { parts: [{ range: "White" }, { range: "brushed chrome – knightsbridge", qty: "1" }] } } });
  assert.equal(OUT.lineTotal(fam(boq, "socket")), 2 * 12.5 + 15); // the preset price for that range
  // Presets saved with finish prices: they show, save and price under their colour's name.
  const old = [{ key: "secondfix", title: "Second fix", items: [{ family: "socket", item: "Socket outlets", prices: { double: 12 }, finishPrices: { double: { brushed_chrome: 15, "other:satin brass": 20 } } }] }];
  const edOld = NOW.templateForEditing(old).flatMap((x) => x.items).find((i) => i.family === "socket");
  assert.deepEqual(edOld.rangePrices, { double: { "Brushed chrome": 15, "Satin brass": 20 } });
  assert.equal(edOld.finishPrices, undefined);
  boq = NOW.buildInitialBoq(drawing(times("sock_dso_ll", 2)), META, () => null, old, {});
  boq = edit(boq, "socket", { rows: { double: { parts: [{ range: "Brushed Chrome" }] } } });
  assert.equal(OUT.lineTotal(fam(boq, "socket")), 2 * 15);
  // Downlights and every other family keep range prices too.
  assert.deepEqual(FAM.cleanFamilyFields({ family: "downlight", item: "Downlights", rangePrices: { dl: { "Collingwood H2 Pro": "22" } } }).rangePrices, { dl: { "Collingwood H2 Pro": 22 } });
});

test("a new drawing's copy of the presets is the presets only (no quote-wide settings any more)", () => {
  const copy = NOW.presetsSnapshot(null, { vatOn: true });
  assert.deepEqual(Object.keys(copy).sort(), ["at", "template", "vatOn"]);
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
  assert.equal(fam(grouped, "socket").spec, "2 single, 4 double");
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
  assert.deepEqual(ch.find((c) => c.kind === "backbox"), { kind: "backbox", item: "25mm back boxes", qty: 20, rate: 0.8, types: ["1G 25mm metal", "2G 25mm metal"] });
  assert.deepEqual(fam(grouped, "backbox").prices, { "1|25|metal": 0.8, "2|25|metal": 0.8 });
});

test("every symbol a family, link or back box names is in one family only, on a type it has", () => {
  // (The symbol check also checks these against the real library.)
  const seen = new Map();
  for (const f of FAM.FAMILY_LIST) for (const [id, s] of Object.entries(f.symbols)) {
    assert.equal(seen.has(id), false, `${id} in ${seen.get(id)} and ${f.key}`);
    seen.set(id, f.key);
    assert.ok(f.types.some((t) => t.key === s.t), `${id}: unknown type ${s.t}`);
  }
  for (const ids of Object.values(FAM.GROUPED_LINKS)) for (const id of ids) assert.equal(seen.has(id), false, `${id} is in a family and a line`);
  for (const k of FAM.PRESET_BOX_TYPES) assert.ok(FAM.parseBoxKey(k), k);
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
  assert.match(boq, /const confirmSwitch = \(\) => \{\n\s*if \(!switchView\) return;[\s\S]{0,80}\n\s*setBoq\(switchView\.next\);/);
  // Back to the old layout: exactly the quote kept from before switching.
  assert.match(boq, /setBoq\(boq\.prevLayout\);/);
  // The preview shows the same pages Download PDF makes, the totals and the changes.
  const dialog = q.slice(q.indexOf("function SwitchToGrouped"), q.indexOf("export function MetaEditor"));
  assert.match(dialog, /<QuotePreview doc=\{doc\}/);
  assert.match(dialog, /Keep the old layout/);
  assert.match(dialog, /data-switch-totals/);
});

test("no dropdown options and no whole-quote settings: only types, ranges, descriptions and prices", () => {
  const q = src("components/SheetParts.jsx");
  assert.doesNotMatch(q, /data-quote-settings|data-preset-settings|SETTINGS\.map|boxMaterial|optRates/);
  const lib = src("lib/quoteFamilies.js");
  assert.doesNotMatch(lib, /options:|optRates|appliesTo|boxMaterial/);
  const panel = src("components/quote/FamilyPanel.jsx");
  assert.match(panel, />Split<\/button>/);
  assert.match(panel, /<Plus size=\{12\} \/> Add type<\/button>/);
  // The old finishes: now only offered as ranges' names (and how a saved finish reads).
  assert.deepEqual(FAM.FINISHES.map((f) => f.label), ["White", "Brushed chrome", "Polished chrome", "Black nickel", "Antique brass", "Screwless white", "Other"]);
});

test("the Presets page saves only the presets and VAT, as before", () => {
  const q = src("components/SheetParts.jsx");
  const ed = q.slice(q.indexOf("export function BoqTemplateEditor"), q.indexOf("export function BillOfQuantities"));
  assert.match(ed, /onSave\(templateForSaving\(t\), \{ \.\.\.\(savedPrefs \|\| \{\}\), vatOn: v \}\)/);
  assert.match(ed, /<FamilyPanel line=\{it\} presets onChange=/);
});
