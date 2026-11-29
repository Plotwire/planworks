// ============================================================================
// QUOTE FAMILIES -- one quote line per product.
//
// Many symbols are the same product in different versions: an exit sign with
// an arrow left, right, up or down is one product; single and double sockets
// are one product. On a grouped quote each family is ONE ordinary quote line
// ("Socket outlets x5, £xx"). Opened, it lists only what's drawn:
//   - one row per TYPE drawn ("Double x4", "Single x1", "Double USB x1"). A
//     pricier version is its own symbol, so it's its own row with its own
//     price. Versions that differ only by a label (an exit sign's arrow, a
//     downlight's IP rating, a socket's height) are one row, one price, with
//     the labels in brackets: "Exit signs x4 (2 left, 2 right)";
//   - accessories have a Finish on each row (White unless changed). Split
//     shares a row's count across finishes ("3 White, 1 Brushed chrome"),
//     each with its own price if needed;
//   - "+ Add type" adds a type that isn't drawn (rare), with a typed count.
// The Back boxes line is counted from the accessories drawn, as a list by box
// type ("1G 35mm metal x1", "2G 35mm metal x4"); each row's type and count can
// be changed, and rows added.
// Plotwire never chooses a product: it counts what was drawn and prices what
// the user typed. A back box row only starts at the usual box for what's
// drawn; the user changes it as they like.
//
// The line's quantity, description, unit price and total are worked out here
// (applyFamilies) and saved on the line as ordinary fields, so the PDF,
// preview and CSV draw a family line just like any other line.
//
// Quotes saved before this have no layout marker (boq.layout) and are never
// touched by any of this; lib/boqTemplate.js keeps their old links exactly.
//
// Pure (no React, no imports) so the tests and the symbol check can load it.
// ============================================================================

export const GROUPED = "grouped";
export const isGrouped = (boq) => Boolean(boq && boq.layout === GROUPED);

// ---- Finishes (accessories) and back boxes ---------------------------------------
export const FINISHES = [
  { key: "white", label: "White" },
  { key: "brushed_chrome", label: "Brushed chrome" },
  { key: "polished_chrome", label: "Polished chrome" },
  { key: "black_nickel", label: "Black nickel" },
  { key: "antique_brass", label: "Antique brass" },
  { key: "screwless_white", label: "Screwless white" },
  { key: "other", label: "Other" },
];
export const DEFAULT_FINISH = "white";
export const BOX_GANGS = [1, 2, 3];
export const BOX_DEPTHS = ["16", "25", "35", "47"];
export const BOX_MATERIALS = [
  { key: "metal", label: "Metal" },
  { key: "dry", label: "Dry-lining" },
  { key: "plastic", label: "Plastic" },
  { key: "surface", label: "Surface" },
];
export const DEFAULT_MATERIAL = "metal";
// The back box types the Presets page lists to price (any other can be added).
export const PRESET_BOX_TYPES = ["1|25|metal", "1|35|metal", "1|47|metal", "2|25|metal", "2|35|metal", "2|47|metal", "3|35|metal", "1|35|dry", "2|35|dry"];

export const boxKey = (g, d, m) => `${g}|${d}|${m}`;
export function parseBoxKey(key) {
  const [g, d, m] = String(key || "").split("|");
  if (!BOX_GANGS.includes(Number(g)) || !BOX_DEPTHS.includes(d) || !BOX_MATERIALS.some((x) => x.key === m)) return null;
  return { g: Number(g), d, m };
}
export function boxLabel(key) {
  const b = parseBoxKey(key);
  if (!b) return String(key || "");
  return `${b.g}G ${b.d}mm ${BOX_MATERIALS.find((x) => x.key === b.m).label.toLowerCase()}`;
}

// ---- The families -------------------------------------------------------------
// types:   the rows a line can have, in order. short: how it reads in the
//          description ("" = just its labels, for exit signs and downlights);
//          sub: list the labels in brackets ("2 left, 2 right").
// symbols: { id: { t: its type, sub: its label within the type } }.
// finish:  accessories: each row has a Finish and can be split.
// section: where its line goes on the quote (lib/quoteSections.js).
export const FAMILY_LIST = [
  {
    key: "socket", name: "Socket outlets", section: "power", finish: true,
    types: [
      { key: "single", label: "Single" }, { key: "double", label: "Double" },
      { key: "single_unsw", label: "Single unswitched" }, { key: "double_unsw", label: "Double unswitched" },
      { key: "single_usb", label: "Single USB" }, { key: "double_usb", label: "Double USB" },
      { key: "double_rcd", label: "Double RCD" }, { key: "double_ce", label: "Double clean earth" },
      { key: "double_ups", label: "Double UPS" },
    ],
    symbols: {
      sock_sso_ll: { t: "single", sub: "low level" }, sock_sso_hl: { t: "single", sub: "high level" },
      sock_dso_ll: { t: "double", sub: "low level" }, sock_dso_hl: { t: "double", sub: "high level" },
      pw_sso_unsw: { t: "single_unsw" }, pw_dso_unsw: { t: "double_unsw" },
      pw_sso_usb: { t: "single_usb" },
      sock_dso_usb_ll: { t: "double_usb", sub: "low level" }, sock_dso_usb_hl: { t: "double_usb", sub: "high level" },
      pw_dso_rcd: { t: "double_rcd" }, pw_dso_clean: { t: "double_ce" }, pw_dso_ups: { t: "double_ups" },
    },
  },
  {
    key: "wp", name: "Weatherproof sockets", section: "power", finish: false,
    types: [{ key: "single", label: "Single" }, { key: "double", label: "Double" }],
    symbols: { pw_sso_wp: { t: "single" }, pw_dso_wp: { t: "double" } },
  },
  {
    key: "fcu", name: "Fused spurs", section: "power", finish: true,
    types: [
      { key: "switched", label: "Switched" }, { key: "unswitched", label: "Unswitched" },
      { key: "neon", label: "Switched with neon" }, { key: "flex", label: "With flex outlet" },
      { key: "key", label: "Lockable" }, { key: "clock", label: "Clock connector" },
    ],
    symbols: {
      sock_fcu: { t: "switched" }, spur_unsw: { t: "unswitched" }, pw_fcu_neon: { t: "neon" },
      pw_fcu_flex: { t: "flex" }, pw_fcu_key: { t: "key" }, pw_clock: { t: "clock" },
    },
  },
  {
    key: "dp", name: "DP switches & isolators", section: "isolators", finish: true,
    types: [
      { key: "dp20", label: "20A DP switch" }, { key: "dp20n", label: "20A DP with neon" },
      { key: "imm", label: "Immersion switch" }, { key: "iso", label: "Isolator" },
      { key: "fan3", label: "3-pole fan isolator" },
    ],
    symbols: {
      iso_dp: { t: "dp20" }, pw_dp20_neon: { t: "dp20n" }, hv_immersion: { t: "imm" },
      fx_isolator: { t: "iso" }, pw_iso_3p: { t: "fan3" },
    },
  },
  {
    // Joe: the 45A DP and both cooker control units are one line.
    key: "cooker", name: "Cooker switches", section: "power", finish: true,
    types: [{ key: "switch", label: "45A switch" }, { key: "socket", label: "45A switch with socket" }],
    symbols: {
      pw_dp45: { t: "switch", sub: "DP switch" }, iso_cooker: { t: "switch", sub: "control unit" },
      pw_ccu_socket: { t: "socket" },
    },
  },
  {
    // Timer, PIR, wireless and fan boost are on this line too (Joe).
    key: "switch", name: "Light switches", section: "switching", finish: true,
    types: [
      { key: "g1", label: "1 gang" }, { key: "g2", label: "2 gang" }, { key: "g3", label: "3 gang" }, { key: "g4", label: "4 gang" },
      { key: "int", label: "Intermediate" }, { key: "key1", label: "Key switch 1 gang" }, { key: "key2", label: "Key switch 2 gang" },
      { key: "push", label: "Push (retractive)" }, { key: "timer", label: "Timer" }, { key: "pir", label: "Wall PIR" },
      { key: "rf", label: "Wireless" }, { key: "wp", label: "Weatherproof" }, { key: "fan", label: "Fan boost" },
    ],
    symbols: {
      sw_light: { t: "g1", sub: "1-way" }, sw_2way: { t: "g1", sub: "2-way" },
      sw_2g: { t: "g2", sub: "1-way" }, sc_2g_2way: { t: "g2", sub: "2-way" },
      sw_3g: { t: "g3" }, sw_4g: { t: "g4" }, sw_intermediate: { t: "int" },
      sc_key_1g: { t: "key1" }, sc_key_2g: { t: "key2" }, sc_retractive: { t: "push" },
      sc_timer: { t: "timer" }, sc_wall_pir: { t: "pir" }, sc_wireless: { t: "rf" },
      sc_wp_switch: { t: "wp" }, sc_fan_boost: { t: "fan" },
    },
  },
  {
    // Joe: one row, one price; IP-rated, fire-rated and the rest are labels.
    key: "downlight", name: "Downlights", section: "lighting", finish: false,
    types: [{ key: "dl", label: "Downlights", short: "", sub: true }],
    symbols: {
      lt_downlight: { t: "dl", sub: "standard" }, lt_downlight_ip: { t: "dl", sub: "IP-rated" },
      lg_downlight_fr: { t: "dl", sub: "fire-rated" }, lg_gimbal: { t: "dl", sub: "adjustable" },
      lg_wallwasher: { t: "dl", sub: "wall-washer" },
    },
  },
  {
    // Joe: one price for every arrow (the legends come in the box); the
    // double-sided sign is its own symbol, so its own row.
    key: "exit", name: "Emergency exit signs", section: "fire", finish: false,
    types: [{ key: "sign", label: "Exit signs", short: "", sub: true }, { key: "ds", label: "Double-sided" }],
    symbols: {
      em_exit_l: { t: "sign", sub: "left" }, em_exit_r: { t: "sign", sub: "right" },
      em_exit_d: { t: "sign", sub: "down" }, em_exit_u: { t: "sign", sub: "up" },
      em_exit_ds: { t: "ds" },
    },
  },
  {
    key: "emergency", name: "Emergency lights", section: "fire", finish: false,
    types: [
      { key: "std", label: "Emergency light" }, { key: "nm", label: "Non-maintained" }, { key: "m", label: "Maintained" },
      { key: "st", label: "Self-test" }, { key: "a", label: "Addressable" }, { key: "cb", label: "Central battery" },
      { key: "dl", label: "Downlight" }, { key: "ts", label: "Twin spot" }, { key: "bh", label: "Bulkhead" }, { key: "ext", label: "External" },
    ],
    symbols: {
      lt_emergency: { t: "std" }, em_nm: { t: "nm" }, em_m: { t: "m" }, em_selftest: { t: "st" },
      em_addressable: { t: "a" }, em_central: { t: "cb" }, em_downlight: { t: "dl" },
      em_twin_spot: { t: "ts" }, em_bulkhead: { t: "bh" }, em_external: { t: "ext" },
    },
  },
  {
    key: "alarm", name: "Smoke, heat & CO alarms", section: "fire", finish: false,
    types: [{ key: "smoke", label: "Smoke" }, { key: "heat", label: "Heat" }, { key: "co", label: "CO" }, { key: "combined", label: "Smoke/heat/CO" }],
    symbols: { det_smoke: { t: "smoke" }, det_heat: { t: "heat" }, det_co: { t: "co" }, det_combined: { t: "combined" } },
  },
  {
    key: "data", name: "Data & phone outlets", section: "data", finish: true,
    types: [
      { key: "single", label: "Single" }, { key: "double", label: "Double" }, { key: "quad", label: "Quad" },
      { key: "cat6a", label: "Cat6A", short: "Cat6A" }, { key: "fibre", label: "Fibre" }, { key: "icp", label: "Internet connection point" },
      { key: "tel", label: "Phone" },
    ],
    symbols: {
      data_point: { t: "single" }, dc_double: { t: "double" }, dc_quad: { t: "quad" }, dc_cat6a: { t: "cat6a" },
      dc_fibre: { t: "fibre" }, data_internet: { t: "icp" }, dc_tel: { t: "tel" },
    },
  },
  {
    key: "tv", name: "TV & satellite outlets", section: "data", finish: true,
    types: [{ key: "tv", label: "TV" }, { key: "sat", label: "TV/FM/satellite" }],
    symbols: { sock_tv: { t: "tv" }, dc_tv_sat: { t: "sat" } },
  },
  {
    // Counted from the accessories drawn (BOX_DEFAULTS), as rows by box type.
    key: "backbox", name: "Back boxes", section: "firstfix", finish: false, computed: true,
    types: [], symbols: {},
  },
];
export const FAMILIES = Object.fromEntries(FAMILY_LIST.map((f) => [f.key, f]));

const SYMBOL_FAMILY = {};
for (const f of FAMILY_LIST) for (const id of Object.keys(f.symbols)) SYMBOL_FAMILY[id] = f.key;
export const familyOfSymbol = (id) => SYMBOL_FAMILY[id] || null;
export const familySymbols = (key) => Object.keys((FAMILIES[key] || {}).symbols || {});
export const typeOf = (def, key) => (def && def.types.find((t) => t.key === key)) || null;
// How a type reads in a description: its own short form, else its label with
// a small first letter ("double USB", "wall PIR"; "TV" and "45A switch" stay).
const shortOf = (type) => {
  if (type.short != null) return type.short;
  const l = type.label;
  return l.length > 1 && l[1] !== l[1].toUpperCase() ? l[0].toLowerCase() + l.slice(1) : l;
};

// ---- Back boxes: the usual box for each accessory that sits in one ------------
// [gang, depth in mm]. Only where the Back boxes line starts: each row's type
// and count can be changed on the quote.
export const BOX_DEFAULTS = {
  // Sockets
  sock_sso_ll: [1, "35"], sock_sso_hl: [1, "35"], pw_sso_unsw: [1, "35"], pw_sso_usb: [1, "35"],
  sock_dso_ll: [2, "35"], sock_dso_hl: [2, "35"], pw_dso_unsw: [2, "35"], pw_dso_clean: [2, "35"], pw_dso_ups: [2, "35"],
  sock_dso_usb_ll: [2, "35"], sock_dso_usb_hl: [2, "35"], pw_dso_rcd: [2, "35"],
  sock_2a: [1, "25"],
  // Spurs, DP switches, cooker switches, outlets
  sock_fcu: [1, "35"], spur_unsw: [1, "35"], pw_fcu_neon: [1, "35"], pw_fcu_flex: [1, "35"], pw_fcu_key: [1, "35"], pw_clock: [1, "35"],
  iso_dp: [1, "35"], pw_dp20_neon: [1, "35"], hv_immersion: [1, "35"], fx_isolator: [1, "35"], pw_iso_3p: [1, "35"],
  pw_dp45: [1, "35"], iso_cooker: [1, "35"], pw_ccu_socket: [2, "35"],
  pw_flex_outlet: [1, "35"], sock_cooker: [1, "35"],
  // Switches
  sw_light: [1, "25"], sw_2g: [1, "25"], sw_3g: [1, "25"], sw_4g: [2, "25"], sw_2way: [1, "25"], sw_intermediate: [1, "25"],
  sc_2g_2way: [1, "25"], sc_key_1g: [1, "25"], sc_key_2g: [1, "25"], sc_retractive: [1, "25"], sc_fan_boost: [1, "25"],
  sc_timer: [1, "35"], sc_wall_pir: [1, "35"],
  sw_dimmer: [1, "35"], sc_dimmer_2g: [1, "35"], sw_grid: [1, "35"], sc_grid_plate: [3, "35"],
  sw_keycard: [1, "35"], sc_blind: [1, "35"],
  // Data and TV
  data_point: [1, "35"], dc_double: [1, "35"], dc_quad: [2, "35"], dc_cat6a: [1, "35"], dc_fibre: [1, "35"], data_internet: [1, "35"], dc_tel: [1, "25"],
  sock_tv: [1, "35"], dc_tv_sat: [1, "35"],
  // Thermostats
  det_thermostat: [1, "35"], hv_prog_stat: [1, "35"], hv_ufh_stat: [1, "35"],
  // Care, door entry and access
  nc_call: [1, "35"], nc_call_lead: [1, "35"], nc_pear_socket: [1, "35"], nc_emergency: [1, "35"], nc_attack: [1, "35"], nc_dta_reset: [1, "35"],
  sa_handset: [1, "35"], sa_monitor: [1, "35"], sa_reader: [1, "35"], sa_keypad_access: [1, "35"], sec_keypad: [1, "35"],
  sa_rex: [1, "35"], sa_door_release: [1, "35"],
};

// ---- Old lines that become a family -------------------------------------------
// A line linked to the drawing in the old layout (its `sf` key), the family it
// joins, and which types its price goes to. The first price found wins.
export const OLD_LINE_FAMILY = {
  fused_spur: { family: "fcu", types: ["switched", "unswitched"] },
  single_socket: { family: "socket", types: ["single"] },
  double_socket: { family: "socket", types: ["double"] },
  double_socket_usb: { family: "socket", types: ["double_usb"] },
  external_socket: { family: "wp", types: ["single", "double"] },
  tv_point: { family: "tv", types: ["tv"] },
  data_point: { family: "data", types: ["single", "icp"] },
  sw_1g: { family: "switch", types: ["g1"] },
  sw_2g: { family: "switch", types: ["g2"] },
  sw_3g: { family: "switch", types: ["g3"] },
  sw_4g: { family: "switch", types: ["g4"] },
  sw_2way: { family: "switch", types: ["g1"] }, // 2-way shares the 1-gang row
  sw_int: { family: "switch", types: ["int"] },
  dp_20a: { family: "dp", types: ["dp20"] },
  fan_iso: { family: "dp", types: ["iso"] },
  downlight: { family: "downlight", types: ["dl"] },
  smoke: { family: "alarm", types: ["smoke"] },
  heat: { family: "alarm", types: ["heat"] },
};

// The links for the lines that stay ordinary lines, on grouped quotes. The
// mistakes in the old links are fixed here: Dimmer, Pull cord and Keycard now
// count their symbols; the PIR lighting sensor line counts the lighting PIR
// (not the intruder PIR); the ONT is no longer counted as a data point (it's
// usually the broadband provider's), so it gets a line of its own.
export const GROUPED_LINKS = {
  shaver: ["sock_shaver"],
  sw_dimmer: ["sw_dimmer", "sc_dimmer_2g"],
  sw_pull: ["sw_pull", "sc_pull_45a"],
  pir: ["sw_pir_light"],
  keycard: ["sw_keycard"],
  grid: ["sw_grid"],
  rotary: ["iso_rotary"],
  ev: ["ev_charger"],
  pendant: ["lt_pendant", "lt_batten"],
  ext_updown: ["lt_external_updown"],
};

// A back box line in the old First Fix (the built-in "25mm back boxes" and
// "35mm Fast-Fix back boxes", or one the user named that way).
export const isOldBackBoxLine = (it) => Boolean(it && !it.sf && !it.fromDrawing && !it.family && /back\s*-?\s*box/i.test(it.item || ""));
// Which box types an old back box line's price goes to: its depth from its
// name (25mm unless it says another), its material from its name or spec
// (dry-lining / Fast-Fix / plasterboard, plastic, surface; else metal), 1G and 2G.
export function oldBackBoxTypes(it) {
  const text = `${it.item || ""} ${it.spec || ""}`;
  const dm = /(16|25|35|47)\s*mm/i.exec(text);
  const d = dm ? dm[1] : "25";
  const m = /dry|fast-?fix|plasterboard/i.test(text) ? "dry" : /plastic/i.test(text) ? "plastic" : /surface/i.test(text) ? "surface" : "metal";
  return [boxKey(1, d, m), boxKey(2, d, m)];
}
// The built-in "Round band" line, untouched: it repeated the four round-band
// clip lines, so it's left out of grouped quotes.
export const isBuiltInRoundBand = (it) => Boolean(it && !it.sf && it.item === "Round band" && it.spec === "Round band cable clips, assorted sizes");

// ---- Numbers ---------------------------------------------------------------------
// A price: a number above 0, read the way the quote reads its cells (commas,
// spaces and a "£" allowed), else 0 (blank, a word, or 0 all mean "no price").
export function price(v) {
  if (typeof v === "number") return Number.isFinite(v) && v > 0 ? v : 0;
  const n = Number(String(v ?? "").trim().replace(/[£,\s]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : 0;
}
// A typed price that isn't a number (shown in amber, counts as none).
export function badPrice(v) {
  const s = String(v ?? "").trim().replace(/[£,\s]/g, "");
  return s !== "" && !Number.isFinite(Number(s));
}
const round2 = (n) => Math.round(n * 100) / 100;
const money = (n) => "£" + round2(n).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// A typed count: a whole number of 0 or more, or null when blank / not a number.
export function typedCount(v) {
  if (v == null || String(v).trim() === "") return null;
  const n = Number(String(v).trim().replace(/[,\s]/g, ""));
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

// ---- Finishes ----------------------------------------------------------------------
// A part of a row: { finish, other (the typed name, for Other), qty (not the
// first part: the first takes whatever's left of the row's count) }.
export function finishKey(part) {
  const f = FINISHES.some((x) => x.key === (part && part.finish)) ? part.finish : DEFAULT_FINISH;
  if (f !== "other") return f;
  const name = String((part && part.other) || "").trim().toLowerCase();
  return name ? `other:${name}` : "other";
}
export function finishName(part) {
  const f = FINISHES.find((x) => x.key === (part && part.finish)) || FINISHES[0];
  if (f.key === "other") return String(part.other || "").trim() || "Other";
  return f.label;
}
// A row's parts: as split by the user, else one, in White.
export function partsOf(line, t) {
  const p = line && line.rows && line.rows[t] && Array.isArray(line.rows[t].parts) ? line.rows[t].parts : null;
  return p && p.length ? p : [{ finish: DEFAULT_FINISH }];
}
// The price each of one part: its finish's own price on the line, else the
// type's price (the White one).
export function partPrice(line, t, part) {
  const fk = finishKey(part);
  const own = fk !== DEFAULT_FINISH ? price(line.finishPrices && line.finishPrices[t] && line.finishPrices[t][fk]) : 0;
  return own || price(line.prices && line.prices[t]);
}

// A part's price as typed (for its price box): White is the type's own price,
// another finish its price in that finish.
export function priceValue(line, t, part) {
  const fk = finishKey(part);
  if (fk === DEFAULT_FINISH) return (line.prices || {})[t] ?? "";
  return ((line.finishPrices || {})[t] || {})[fk] ?? "";
}
// The change to a line when a part's price is typed.
export function pricePatch(line, t, part, v) {
  const fk = finishKey(part);
  if (fk === DEFAULT_FINISH) return { prices: { ...(line.prices || {}), [t]: v } };
  const fp = line.finishPrices || {};
  return { finishPrices: { ...fp, [t]: { ...(fp[t] || {}), [fk]: v } } };
}

// ---- Working out a line -------------------------------------------------------------
// The rows of a family line: each type drawn (and any added by hand), with its
// count, its labels, and its parts (finishes) with their counts and prices.
export function familyRows(line, counts) {
  const def = FAMILIES[line.family];
  if (!def || def.computed) return [];
  const drawn = {}, subs = {};
  for (const [id, s] of Object.entries(def.symbols)) {
    const n = (counts && counts[id]) || 0;
    if (!n) continue;
    drawn[s.t] = (drawn[s.t] || 0) + n;
    if (s.sub) (subs[s.t] = subs[s.t] || []).push([s.sub, n]);
  }
  const added = new Set((line.added || []).filter((t) => typeOf(def, t)));
  const rows = [];
  for (const type of def.types) {
    const t = type.key;
    if (!drawn[t] && !added.has(t)) continue;
    const typed = drawn[t] ? null : typedCount(line.typed && line.typed[t]);
    const count = drawn[t] || typed || 0;
    const given = def.finish ? partsOf(line, t) : [{ finish: DEFAULT_FINISH }];
    const others = given.slice(1).map((p) => typedCount(p.qty) || 0);
    const first = Math.max(0, count - others.reduce((s, n) => s + n, 0));
    const parts = given.map((p, i) => ({
      ...p, index: i, qty: i === 0 ? first : others[i - 1],
      finishKey: finishKey(p), finishName: finishName(p), rate: partPrice(line, t, p),
    }));
    rows.push({
      t, type, label: type.label, drawn: drawn[t] || 0, added: !drawn[t], count,
      subs: (subs[t] || []).map(([label, n]) => `${n} ${label}`), parts,
    });
  }
  return rows;
}

// The Back boxes line: one row for each usual box among the accessories drawn
// (its type and count changeable: line.boxEdits by row), and the rows added
// by hand (line.boxExtra). A row can be split, each part a box type of its own
// with its own count and price ("2G 35mm x3": 1 x 2G 35mm metal, 1 x 2G 47mm
// metal, 1 x 1G 25mm dry-lining): its parts, the first being the row's own
// type and taking whatever's left. A part saved before parts had their own
// gang and depth (only a material) takes the row's, so it prices as it did.
const validM = (m) => (BOX_MATERIALS.some((x) => x.key === m) ? m : DEFAULT_MATERIAL);
function boxParts(g, d, m0, count, extra) {
  const others = (Array.isArray(extra) ? extra : []).map((p) => ({
    g: BOX_GANGS.includes(Number(p && p.g)) ? Number(p.g) : g,
    d: BOX_DEPTHS.includes(String(p && p.d)) ? String(p.d) : d,
    m: validM(p && p.m),
    qty: typedCount(p && p.qty) || 0,
  }));
  const first = Math.max(0, count - others.reduce((t, p) => t + p.qty, 0));
  return [{ g, d, m: m0, qty: first }, ...others].map((p, i) => {
    const key = boxKey(p.g, p.d, p.m);
    return { index: i, g: p.g, d: p.d, m: p.m, qty: p.qty, key, label: boxLabel(key), size: `${p.g}G ${p.d}mm` };
  });
}
// How a split row's count is shared: { split: the count given to its other
// parts, left: what's left for its own type, over: true when the other parts
// add up to more than the row's count }.
export function boxShare(row) {
  const split = (row.parts || []).slice(1).reduce((t, p) => t + p.qty, 0);
  return { split, left: Math.max(0, row.qty - split), over: split > row.qty };
}
export function backBoxRows(line, counts) {
  const auto = new Map();
  for (const [id, n] of Object.entries(counts || {})) {
    const b = BOX_DEFAULTS[id];
    if (!b || !n) continue;
    const key = `${b[0]}|${b[1]}`;
    auto.set(key, (auto.get(key) || 0) + n);
  }
  const edits = (line && line.boxEdits) || {};
  // A count typed for a usual box no longer drawn stays, so it isn't lost.
  for (const k of Object.keys(edits)) if (!auto.has(k) && typedCount(edits[k] && edits[k].qty) != null && /^\d\|\d+$/.test(k)) auto.set(k, 0);
  const rows = [...auto.entries()]
    .sort(([a], [b]) => (Number(a.split("|")[0]) * 100 + Number(a.split("|")[1])) - (Number(b.split("|")[0]) * 100 + Number(b.split("|")[1])))
    .map(([k, n]) => {
      const [g0, d0] = k.split("|");
      const e = edits[k] || {};
      const g = BOX_GANGS.includes(Number(e.g)) ? Number(e.g) : Number(g0);
      const d = BOX_DEPTHS.includes(String(e.d)) ? String(e.d) : d0;
      const m = BOX_MATERIALS.some((x) => x.key === e.m) ? e.m : DEFAULT_MATERIAL;
      const typed = typedCount(e.qty);
      const count = typed != null ? typed : n;
      return { id: k, auto: true, drawn: n, typed: typed != null, g, d, m, key: boxKey(g, d, m), qty: count, parts: boxParts(g, d, m, count, e.parts) };
    });
  for (const x of (line && line.boxExtra) || []) {
    const g = BOX_GANGS.includes(Number(x.g)) ? Number(x.g) : 1;
    const d = BOX_DEPTHS.includes(String(x.d)) ? String(x.d) : "35";
    const m = BOX_MATERIALS.some((y) => y.key === x.m) ? x.m : DEFAULT_MATERIAL;
    const count = typedCount(x.qty) || 0;
    rows.push({ id: x.id, auto: false, drawn: 0, typed: true, g, d, m, key: boxKey(g, d, m), qty: count, parts: boxParts(g, d, m, count, x.parts) });
  }
  const rateOf = (key) => price(line && line.prices && line.prices[key]);
  return rows.map((r) => ({ ...r, size: `${r.g}G ${r.d}mm`, label: boxLabel(r.key), rate: rateOf(r.key), parts: r.parts.map((p) => ({ ...p, rate: rateOf(p.key) })) }));
}

const counted = (qty, label) => (/^\d/.test(label) ? `${qty} × ${label}` : `${qty} ${label}`);
const finishList = (parts) => parts.filter((p) => p.qty > 0).map((p) => `${p.qty} ${p.finishName.toLowerCase()}`).join(", ");

// Work out a family line's quantity, description, unit price and total from
// the drawing's counts and its own prices and finishes.
export function deriveFamilyLine(line, counts) {
  const def = FAMILIES[line.family];
  if (!def) return line;
  let breakdown = [], words = [], priced = [];
  if (def.computed) {
    const merged = new Map();
    for (const r of backBoxRows(line, counts)) for (const p of r.parts) {
      if (!p.qty) continue;
      const m = merged.get(p.key) || { label: p.label, qty: 0, rate: p.rate };
      m.qty += p.qty;
      merged.set(p.key, m);
    }
    breakdown = [...merged.values()];
    words = breakdown.map((b) => counted(b.qty, b.label));
    priced = breakdown.map((b) => `${counted(b.qty, b.label)} @ ${money(b.rate)}`);
  } else {
    for (const r of familyRows(line, counts)) {
      const live = r.parts.filter((p) => p.qty > 0);
      if (!live.length) continue;
      const short = shortOf(r.type);
      const subs = r.type.sub && r.subs.length ? r.subs.join(", ") : "";
      // "2 left, 2 right"; "4 double"; "4 double (3 white, 1 brushed chrome)";
      // "2 double in black nickel".
      let text = short ? counted(r.count, short) : subs;
      if (short && subs) text += ` (${subs})`;
      if (live.length > 1) text += ` (${finishList(live)})`;
      else if (live[0].finishKey !== DEFAULT_FINISH) text += ` in ${live[0].finishName.toLowerCase()}`;
      words.push(text);
      for (const p of live) {
        const name = short || shortOf({ label: r.type.label });
        const pl = p.finishKey !== DEFAULT_FINISH ? `${name} in ${p.finishName.toLowerCase()}` : name;
        breakdown.push({ label: pl, qty: p.qty, rate: p.rate });
        priced.push(short || live.length > 1 ? `${counted(p.qty, pl)} @ ${money(p.rate)}` : `${subs || counted(p.qty, pl)} @ ${money(p.rate)}`);
      }
    }
  }
  const qty = breakdown.reduce((s, b) => s + b.qty, 0);
  const rates = [...new Set(breakdown.map((b) => b.rate))];
  const unit = rates.length <= 1 ? (rates[0] || 0) : null;
  return {
    ...line,
    sf: null,
    rate: 0,
    qty: qty || "",
    spec: words.join(", "),
    // With different prices on one line, the client quote can show each price
    // in the description (only when unit prices are shown at all).
    specPriced: unit == null ? priced.join(", ") : null,
    unit,
    breakdown,
  };
}

// A line with just one priced row (one type in one finish, or one box type):
// its closed Unit rate box then edits that row's price. { t, part } for a
// type, { box: key } for a back box type, else null.
export function onlyPart(line, counts) {
  const def = FAMILIES[line.family];
  if (!def) return null;
  if (def.computed) {
    const keys = [...new Set(backBoxRows(line, counts).flatMap((r) => r.parts).filter((p) => p.qty > 0).map((p) => p.key))];
    return keys.length === 1 ? { box: keys[0] } : null;
  }
  const live = familyRows(line, counts).flatMap((r) => r.parts.filter((x) => x.qty > 0).map((x) => ({ t: r.t, part: x })));
  return live.length === 1 ? live[0] : null;
}

// Re-work every family line on a grouped quote (after any change). A quote in
// the old layout comes back exactly as it went in.
export function applyFamilies(boq) {
  if (!isGrouped(boq)) return boq;
  const counts = boq.counts || {};
  return {
    ...boq,
    sections: boq.sections.map((sec) => ({
      ...sec,
      items: sec.items.map((it) => (it.family && FAMILIES[it.family] ? deriveFamilyLine(it, counts) : it)),
    })),
  };
}

// ---- Presets and new lines ---------------------------------------------------------
export function newFamilyEntry(key) {
  const def = FAMILIES[key];
  return { family: key, item: def ? def.name : key, prices: {}, finishPrices: {} };
}

// Only what a family's prices need to keep: a price above 0 for a type (for a
// back box, a box type), and for a type in a finish. Used for saving presets
// and copying them onto a new quote.
export function cleanFamilyFields(it) {
  const def = FAMILIES[it.family];
  const out = { family: it.family, item: String(it.item || (def && def.name) || "") };
  const okType = (k) => (def && def.computed ? Boolean(parseBoxKey(k)) : Boolean(typeOf(def, k)));
  const prices = {};
  for (const [k, v] of Object.entries(it.prices || {})) { const p = price(v); if (p && okType(k)) prices[k] = p; }
  if (Object.keys(prices).length) out.prices = prices;
  if (def && def.finish) {
    const fp = {};
    for (const [t, byFinish] of Object.entries(it.finishPrices || {})) {
      if (!okType(t)) continue;
      const r = {};
      for (const [fk, v] of Object.entries(byFinish || {})) { const p = price(v); if (p && fk !== DEFAULT_FINISH && (fk.startsWith("other:") || FINISHES.some((f) => f.key === fk))) r[fk] = p; }
      if (Object.keys(r).length) fp[t] = r;
    }
    if (Object.keys(fp).length) out.finishPrices = fp;
  }
  return out;
}

// A family line on a new quote, from its preset entry.
export function familyLineFrom(entry, id) {
  const c = cleanFamilyFields(entry);
  return {
    id, family: c.family, item: c.item, prices: c.prices || {}, finishPrices: c.finishPrices || {},
    rows: {}, added: [], typed: {}, boxEdits: {}, boxExtra: [], sf: null, rate: 0, qty: "", spec: "",
  };
}
