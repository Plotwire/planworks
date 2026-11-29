// ============================================================================
// QUOTE FAMILIES -- one quote line per product, with dropdowns.
//
// Many symbols are the same product in different versions: an exit sign with
// an arrow left, right, up or down is one product; a single or double socket
// is one product. On a grouped quote each family is ONE ordinary quote line
// that also remembers:
//   - which symbols it counts (the drawing decides the version: whatever
//     symbol was placed), with a breakdown such as "2 left, 3 right, 1 up";
//   - its dropdown picks, for what the drawing doesn't say (finish, USB type,
//     IP rating...). A priced pick can carry "+£ each"; a label just prints;
//   - its prices: one price each (the line's Unit rate), and, where a version
//     costs more or less, an optional price for that version (blank = the
//     one price).
// Plotwire never chooses a product: it only prices and labels what the user
// placed and picked.
//
// The line's quantity, breakdown text, unit price and total are worked out
// here (applyFamilies) and saved on the line as ordinary fields, so the PDF,
// preview and CSV draw a family line just like any other line.
//
// Quotes saved before this have no layout marker (boq.layout) and are never
// touched by any of this; lib/boqTemplate.js keeps their old links exactly.
//
// Pure (no React, no imports) so the tests and the symbol check can load it.
// ============================================================================

export const GROUPED = "grouped";
export const isGrouped = (boq) => Boolean(boq && boq.layout === GROUPED);

// ---- Quote-wide settings (each line can override) ---------------------------
export const FINISHES = [
  { key: "white", label: "White plastic" },
  { key: "brushed_steel", label: "Brushed steel" },
  { key: "polished_chrome", label: "Polished chrome" },
  { key: "black_nickel", label: "Black nickel" },
  { key: "antique_brass", label: "Antique brass" },
  { key: "matt_black", label: "Matt black" },
  { key: "screwless_white", label: "Screwless white" },
  { key: "screwless_steel", label: "Screwless steel" },
];
export const BOX_MATERIALS = [
  { key: "metal_flush", label: "Metal flush" },
  { key: "dry_lining", label: "Dry-lining" },
  { key: "plastic_flush", label: "Plastic flush" },
  { key: "surface", label: "Surface" },
];
export const BOX_GANGS = [1, 2, 3];
export const BOX_DEPTHS = ["16", "25", "35", "47"];
export const DEFAULT_SETTINGS = { finish: "white", boxMaterial: "metal_flush" };
export const SETTINGS = [
  { key: "finish", label: "Finish", values: FINISHES },
  { key: "boxMaterial", label: "Back box material", values: BOX_MATERIALS },
];

// A setting's value, falling back to the default for an unknown one.
export function settingValue(settings, key) {
  const def = SETTINGS.find((s) => s.key === key);
  const v = settings && settings[key];
  return def && def.values.some((x) => x.key === v) ? v : DEFAULT_SETTINGS[key];
}
export const cleanSettings = (s) => ({ finish: settingValue(s, "finish"), boxMaterial: settingValue(s, "boxMaterial") });

// ---- The families -------------------------------------------------------------
// variants: the versions that can have their own price (blank = the one price).
// symbols:  { id: { v: variant key or null (always the one price), label } }.
// options:  the dropdowns. priced: each value can carry "+£ each"; otherwise a
//           label that only prints. global: follows a quote-wide setting
//           unless the line picks its own. appliesTo: only those variants.
//           A value's `print` is how it reads on the quote (else its label).
// boxes:    its accessories sit in a back box (the line can pick the material).
const FINISH = { key: "finish", label: "Finish", values: FINISHES, priced: true, global: "finish" };
const yes = (print) => [{ key: "yes", label: "Yes", print }];

export const FAMILY_LIST = [
  {
    key: "socket", name: "Socket outlets", section: "secondfix", boxes: true,
    variants: [
      { key: "single", label: "Single" }, { key: "double", label: "Double" },
      { key: "single_unsw", label: "Single unswitched" }, { key: "double_unsw", label: "Double unswitched" },
      { key: "single_usb", label: "Single with USB" }, { key: "double_usb", label: "Double with USB" },
      { key: "double_rcd", label: "Double with RCD" }, { key: "double_ce", label: "Double clean earth" },
      { key: "double_ups", label: "Double UPS" },
    ],
    symbols: {
      sock_sso_ll: { v: "single", label: "single" },
      sock_sso_hl: { v: "single", label: "single, high level" },
      sock_dso_ll: { v: "double", label: "double" },
      sock_dso_hl: { v: "double", label: "double, high level" },
      pw_sso_unsw: { v: "single_unsw", label: "single unswitched" },
      pw_dso_unsw: { v: "double_unsw", label: "double unswitched" },
      pw_sso_usb: { v: "single_usb", label: "single with USB" },
      sock_dso_usb_ll: { v: "double_usb", label: "double with USB" },
      sock_dso_usb_hl: { v: "double_usb", label: "double with USB, high level" },
      pw_dso_rcd: { v: "double_rcd", label: "double with RCD" },
      pw_dso_clean: { v: "double_ce", label: "double clean earth" },
      pw_dso_ups: { v: "double_ups", label: "double UPS" },
    },
    options: [
      FINISH,
      { key: "usb", label: "USB type", priced: true, appliesTo: ["single_usb", "double_usb"],
        values: [{ key: "aa", label: "USB-A + A" }, { key: "ac", label: "USB-A + C" }, { key: "cc", label: "USB-C + C" }] },
    ],
  },
  {
    key: "wp", name: "Weatherproof sockets", section: "secondfix", boxes: false,
    variants: [{ key: "single", label: "Single" }, { key: "double", label: "Double" }],
    symbols: {
      pw_sso_wp: { v: "single", label: "single" },
      pw_dso_wp: { v: "double", label: "double" },
    },
    options: [
      { key: "ip", label: "IP rating", priced: true, values: [{ key: "ip55", label: "IP55" }, { key: "ip66", label: "IP66" }] },
      { key: "rcd", label: "RCD built in", priced: true, values: yes("RCD built in") },
      { key: "lock", label: "Lockable lid", priced: true, values: yes("lockable lid") },
    ],
  },
  {
    key: "fcu", name: "Fused spurs", section: "secondfix", boxes: true,
    variants: [
      { key: "switched", label: "Switched" }, { key: "unswitched", label: "Unswitched" },
      { key: "neon", label: "Switched with neon" }, { key: "flex", label: "With flex outlet" },
      { key: "key", label: "Lockable (key)" }, { key: "clock", label: "Clock connector" },
    ],
    symbols: {
      sock_fcu: { v: "switched", label: "switched" },
      spur_unsw: { v: "unswitched", label: "unswitched" },
      pw_fcu_neon: { v: "neon", label: "switched with neon" },
      pw_fcu_flex: { v: "flex", label: "with flex outlet" },
      pw_fcu_key: { v: "key", label: "lockable" },
      pw_clock: { v: "clock", label: "clock connector" },
    },
    options: [
      FINISH,
      { key: "fuse", label: "Fuse", priced: false, values: [{ key: "3", label: "3A", print: "3A fuse" }, { key: "5", label: "5A", print: "5A fuse" }, { key: "13", label: "13A", print: "13A fuse" }] },
    ],
  },
  {
    key: "dp", name: "DP switches & isolators", section: "secondfix", boxes: true,
    variants: [
      { key: "dp20", label: "20A DP switch" }, { key: "dp20n", label: "20A DP with neon" },
      { key: "imm", label: "Immersion switch" }, { key: "iso", label: "Isolator" },
      { key: "fan3", label: "3-pole fan isolator" },
    ],
    symbols: {
      iso_dp: { v: "dp20", label: "20A DP" },
      pw_dp20_neon: { v: "dp20n", label: "20A DP with neon" },
      hv_immersion: { v: "imm", label: "immersion" },
      fx_isolator: { v: "iso", label: "isolator" },
      pw_iso_3p: { v: "fan3", label: "3-pole fan isolator" },
    },
    options: [
      FINISH,
      { key: "flex", label: "Flex outlet", priced: true, values: yes("with flex outlet") },
      { key: "engrave", label: "Engraving", priced: false, values: [
        { key: "immersion", label: "Immersion", print: "engraved Immersion" },
        { key: "water_heater", label: "Water heater", print: "engraved Water heater" },
        { key: "cooker_hood", label: "Cooker hood", print: "engraved Cooker hood" },
        { key: "fan", label: "Fan", print: "engraved Fan" },
        { key: "boiler", label: "Boiler", print: "engraved Boiler" },
        { key: "towel_rail", label: "Towel rail", print: "engraved Towel rail" },
        { key: "heater", label: "Heater", print: "engraved Heater" },
      ] },
    ],
  },
  {
    key: "cooker", name: "Cooker switches", section: "secondfix", boxes: true,
    variants: [{ key: "switch", label: "Without socket" }, { key: "socket", label: "With 13A socket" }],
    symbols: {
      pw_dp45: { v: "switch", label: "45A DP switch" },
      iso_cooker: { v: "switch", label: "control unit" },
      pw_ccu_socket: { v: "socket", label: "control unit with socket" },
    },
    options: [
      { key: "neon", label: "Neon", priced: true, values: yes("with neon") },
      FINISH,
    ],
  },
  {
    key: "switch", name: "Light switches", section: "secondfix", boxes: true,
    variants: [
      { key: "g1", label: "1 gang" }, { key: "g2", label: "2 gang" }, { key: "g3", label: "3 gang" }, { key: "g4", label: "4 gang" },
      { key: "int", label: "Intermediate" }, { key: "key1", label: "Key switch, 1 gang" }, { key: "key2", label: "Key switch, 2 gang" },
      { key: "push", label: "Push (retractive)" }, { key: "timer", label: "Timer (time-lag)" }, { key: "pir", label: "Wall PIR" },
      { key: "rf", label: "Wireless" }, { key: "wp", label: "Weatherproof" }, { key: "fan", label: "Fan boost" },
    ],
    symbols: {
      sw_light: { v: "g1", label: "1 gang" },
      sw_2way: { v: "g1", label: "1 gang 2-way" },
      sw_2g: { v: "g2", label: "2 gang" },
      sc_2g_2way: { v: "g2", label: "2 gang 2-way" },
      sw_3g: { v: "g3", label: "3 gang" },
      sw_4g: { v: "g4", label: "4 gang" },
      sw_intermediate: { v: "int", label: "intermediate" },
      sc_key_1g: { v: "key1", label: "key switch 1 gang" },
      sc_key_2g: { v: "key2", label: "key switch 2 gang" },
      sc_retractive: { v: "push", label: "push" },
      sc_timer: { v: "timer", label: "timer" },
      sc_wall_pir: { v: "pir", label: "wall PIR" },
      sc_wireless: { v: "rf", label: "wireless" },
      sc_wp_switch: { v: "wp", label: "weatherproof" },
      sc_fan_boost: { v: "fan", label: "fan boost" },
    },
    options: [
      FINISH,
      { key: "rating", label: "Rating", priced: false, values: [{ key: "10", label: "10A" }, { key: "20", label: "20A" }] },
    ],
  },
  {
    // Joe: one price for every downlight; IP, fire-rated, tilt and dimmable are labels.
    key: "downlight", name: "Downlights", section: "secondfix", boxes: false,
    variants: [],
    symbols: {
      lt_downlight: { v: null, label: "standard" },
      lt_downlight_ip: { v: null, label: "IP-rated" },
      lg_downlight_fr: { v: null, label: "fire-rated" },
      lg_gimbal: { v: null, label: "adjustable" },
      lg_wallwasher: { v: null, label: "wall-washer" },
    },
    options: [
      { key: "fire", label: "Fire-rated", priced: false, values: yes("fire-rated") },
      { key: "ip", label: "IP rating", priced: false, values: [{ key: "ip20", label: "IP20" }, { key: "ip44", label: "IP44" }, { key: "ip65", label: "IP65" }] },
      { key: "tilt", label: "Tilt", priced: false, values: [{ key: "fixed", label: "Fixed", print: "fixed" }, { key: "adjustable", label: "Adjustable", print: "adjustable" }] },
      { key: "dim", label: "Dimmable", priced: false, values: yes("dimmable") },
      { key: "colour", label: "Colour", priced: false, values: [
        { key: "warm", label: "Warm white" }, { key: "neutral", label: "Neutral white" },
        { key: "cool", label: "Cool white" }, { key: "switchable", label: "Colour-switchable" },
      ] },
      { key: "bezel", label: "Bezel", priced: false, values: [
        { key: "white", label: "White", print: "white bezel" }, { key: "chrome", label: "Chrome", print: "chrome bezel" },
        { key: "brushed", label: "Brushed steel", print: "brushed steel bezel" }, { key: "black", label: "Black", print: "black bezel" },
      ] },
    ],
  },
  {
    // Joe: one price for all four directions (the legends come in the box);
    // double-sided is the only priced version.
    key: "exit", name: "Emergency exit signs", section: "secondfix", boxes: false,
    variants: [{ key: "ds", label: "Double-sided" }],
    symbols: {
      em_exit_l: { v: null, label: "left" },
      em_exit_r: { v: null, label: "right" },
      em_exit_d: { v: null, label: "down" },
      em_exit_u: { v: null, label: "up" },
      em_exit_ds: { v: "ds", label: "double-sided" },
    },
    options: [
      { key: "mount", label: "Mounting", priced: false, values: [{ key: "wall", label: "Wall", print: "wall mounted" }, { key: "ceiling", label: "Ceiling", print: "ceiling mounted" }, { key: "hanging", label: "Hanging", print: "hanging" }] },
      { key: "mode", label: "Mode", priced: false, values: [{ key: "m", label: "Maintained", print: "maintained" }, { key: "nm", label: "Non-maintained", print: "non-maintained" }] },
      { key: "test", label: "Testing", priced: false, values: [{ key: "manual", label: "Manual", print: "manual test" }, { key: "self", label: "Self-test", print: "self-test" }, { key: "addressable", label: "Addressable", print: "addressable" }] },
      { key: "dur", label: "Duration", priced: false, values: [{ key: "1", label: "1 hour", print: "1 hour" }, { key: "3", label: "3 hours", print: "3 hours" }] },
    ],
  },
  {
    key: "emergency", name: "Emergency lights", section: "secondfix", boxes: false,
    variants: [
      { key: "nm", label: "Non-maintained" }, { key: "m", label: "Maintained" }, { key: "st", label: "Self-test" },
      { key: "a", label: "Addressable" }, { key: "cb", label: "Central battery" }, { key: "dl", label: "Downlight" },
      { key: "ts", label: "Twin spot" }, { key: "bh", label: "Bulkhead" }, { key: "ext", label: "External" },
    ],
    symbols: {
      lt_emergency: { v: null, label: "emergency light" },
      em_nm: { v: "nm", label: "non-maintained" },
      em_m: { v: "m", label: "maintained" },
      em_selftest: { v: "st", label: "self-test" },
      em_addressable: { v: "a", label: "addressable" },
      em_central: { v: "cb", label: "central battery" },
      em_downlight: { v: "dl", label: "downlight" },
      em_twin_spot: { v: "ts", label: "twin spot" },
      em_bulkhead: { v: "bh", label: "bulkhead" },
      em_external: { v: "ext", label: "external" },
    },
    options: [
      { key: "dur", label: "Duration", priced: false, values: [{ key: "1", label: "1 hour", print: "1 hour" }, { key: "3", label: "3 hours", print: "3 hours" }] },
    ],
  },
  {
    key: "alarm", name: "Smoke, heat & CO alarms", section: "secondfix", boxes: false,
    variants: [{ key: "heat", label: "Heat" }, { key: "co", label: "CO" }, { key: "combined", label: "Smoke/heat/CO" }],
    symbols: {
      det_smoke: { v: null, label: "smoke" },
      det_heat: { v: "heat", label: "heat" },
      det_co: { v: "co", label: "CO" },
      det_combined: { v: "combined", label: "smoke/heat/CO" },
    },
    options: [
      { key: "power", label: "Power", priced: true, values: [{ key: "mains", label: "Mains + battery backup", print: "mains with battery backup" }, { key: "sealed", label: "10-year sealed battery", print: "10-year sealed battery" }] },
      { key: "link", label: "Interlink", priced: true, values: [{ key: "wired", label: "Wired", print: "wired interlink" }, { key: "radio", label: "Radio", print: "radio interlink" }] },
    ],
  },
  {
    key: "data", name: "Data & phone outlets", section: "secondfix", boxes: true,
    variants: [
      { key: "double", label: "Double" }, { key: "quad", label: "Quad" }, { key: "cat6a", label: "Cat6A" },
      { key: "fibre", label: "Fibre" }, { key: "icp", label: "Internet connection point" }, { key: "tel", label: "Phone" },
    ],
    symbols: {
      data_point: { v: null, label: "single" },
      dc_double: { v: "double", label: "double" },
      dc_quad: { v: "quad", label: "quad" },
      dc_cat6a: { v: "cat6a", label: "Cat6A" },
      dc_fibre: { v: "fibre", label: "fibre" },
      data_internet: { v: "icp", label: "internet connection point" },
      dc_tel: { v: "tel", label: "phone" },
    },
    options: [
      { key: "cable", label: "Cable", priced: true, values: [{ key: "cat5e", label: "Cat5e" }, { key: "cat6", label: "Cat6" }, { key: "cat6a", label: "Cat6A" }] },
      FINISH,
    ],
  },
  {
    key: "tv", name: "TV & satellite outlets", section: "secondfix", boxes: true,
    variants: [{ key: "sat", label: "TV/FM/satellite" }],
    symbols: {
      sock_tv: { v: null, label: "TV" },
      dc_tv_sat: { v: "sat", label: "TV/FM/satellite" },
    },
    options: [
      FINISH,
      { key: "satx", label: "Satellite", priced: true, appliesTo: ["sat"], values: [{ key: "single", label: "Single", print: "single satellite" }, { key: "twin", label: "Twin (Sky Q)", print: "twin satellite (Sky Q)" }] },
    ],
  },
  {
    // Counted from the accessories drawn (BOX_DEFAULTS), not from a symbol of
    // its own. Priced by size (gang and depth); the material adds "+£ each".
    key: "backbox", name: "Back boxes", section: "firstfix", boxes: false, computed: true,
    variants: BOX_GANGS.flatMap((g) => BOX_DEPTHS.map((d) => ({ key: `${g}|${d}`, label: `${g}G ${d}mm` }))),
    symbols: {},
    options: [{ key: "material", label: "Material", values: BOX_MATERIALS, priced: true, global: "boxMaterial", perRow: true }],
  },
];
export const FAMILIES = Object.fromEntries(FAMILY_LIST.map((f) => [f.key, f]));

const SYMBOL_FAMILY = {};
for (const f of FAMILY_LIST) for (const id of Object.keys(f.symbols)) SYMBOL_FAMILY[id] = f.key;
export const familyOfSymbol = (id) => SYMBOL_FAMILY[id] || null;
export const familySymbols = (key) => Object.keys((FAMILIES[key] || {}).symbols || {});

// ---- Back boxes: the usual box for each accessory that sits in one ------------
// [gang, depth in mm]. Only a starting point: on the quote's Back boxes line
// each accessory's gang and depth can be changed, or set to no box.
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
// A line linked to the drawing in the old layout (its `sf` key) and which
// family it joins; its price goes to that version (v), or to the one price
// (v: null). The first price found wins.
export const OLD_LINE_FAMILY = {
  fused_spur: { family: "fcu", v: null },
  single_socket: { family: "socket", v: "single" },
  double_socket: { family: "socket", v: "double" },
  double_socket_usb: { family: "socket", v: "double_usb" },
  external_socket: { family: "wp", v: null },
  tv_point: { family: "tv", v: null },
  data_point: { family: "data", v: null },
  sw_1g: { family: "switch", v: "g1" },
  sw_2g: { family: "switch", v: "g2" },
  sw_3g: { family: "switch", v: "g3" },
  sw_4g: { family: "switch", v: "g4" },
  sw_2way: { family: "switch", v: "g1" }, // 2-way shares the 1-gang price
  sw_int: { family: "switch", v: "int" },
  dp_20a: { family: "dp", v: "dp20" },
  fan_iso: { family: "dp", v: "iso" },
  downlight: { family: "downlight", v: null },
  smoke: { family: "alarm", v: null },
  heat: { family: "alarm", v: "heat" },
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
function typedCount(v) {
  if (v == null || String(v).trim() === "") return null;
  const n = Number(String(v).trim().replace(/[,\s]/g, ""));
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

// ---- Prices and picks on a line ---------------------------------------------------
export function valueOf(opt, key) { return opt.values.find((x) => x.key === key) || null; }

// The value a dropdown has on a line: its own pick, else (for a quote-wide
// one) the quote's setting.
export function optionValue(line, opt, settings) {
  const own = line.opts && line.opts[opt.key];
  if (own && valueOf(opt, own)) return own;
  if (opt.global) return settingValue(settings, opt.global);
  return "";
}

// One of a version's units: its own price (else the line's one price), plus
// "+£ each" for every priced pick that applies to it.
export function unitPrice(line, def, v, settings, extraKey = null) {
  const base = (v && price(line.prices && line.prices[v])) || price(line.rate);
  let extra = 0;
  for (const opt of def.options) {
    if (!opt.priced || opt.perRow) continue;
    if (opt.appliesTo && !opt.appliesTo.includes(v)) continue;
    const val = optionValue(line, opt, settings);
    if (val) extra += price(line.optRates && line.optRates[opt.key] && line.optRates[opt.key][val]);
  }
  if (extraKey) extra += price(line.optRates && line.optRates[extraKey.opt] && line.optRates[extraKey.opt][extraKey.value]);
  return round2(base + extra);
}

// ---- Working out a line -------------------------------------------------------------
// rows: [{ key, label, qty, drawn, typed, rate, v }]. A typed count replaces the
// drawing's for that row (kept on reopening; Refresh from drawing clears it).
function familyRows(line, def, ctx) {
  const counts = ctx.counts || {};
  const typed = line.typed || {};
  const rows = [];
  for (const [id, s] of Object.entries(def.symbols)) {
    const drawn = counts[id] || 0;
    const t = typedCount(typed[id]);
    rows.push({ key: id, label: s.label, v: s.v, drawn, typed: t != null, qty: t != null ? t : drawn, rate: unitPrice(line, def, s.v, ctx.settings) });
  }
  return rows;
}

export function boxSize(line, id) {
  const dflt = BOX_DEFAULTS[id];
  if (!dflt) return null;
  const own = (line && line.boxes && line.boxes[id]) || {};
  const g = own.g != null && (own.g === 0 || BOX_GANGS.includes(Number(own.g))) ? Number(own.g) : dflt[0];
  const d = BOX_DEPTHS.includes(String(own.d)) ? String(own.d) : dflt[1];
  return { g, d };
}

// The Back boxes line: one row per size and material, counted from every
// accessory drawn that sits in a box.
function backBoxRows(line, def, ctx) {
  const counts = ctx.counts || {};
  const typed = line.typed || {};
  const groups = new Map();
  for (const [id, n] of Object.entries(counts)) {
    const size = boxSize(line, id);
    if (!size || !size.g || !n) continue;
    const m = ctx.materialFor[id] || settingValue(ctx.settings, "boxMaterial");
    const key = `${size.g}|${size.d}|${m}`;
    const g = groups.get(key) || { key, g: size.g, d: size.d, m, drawn: 0 };
    g.drawn += n;
    groups.set(key, g);
  }
  // A typed count for a size no longer drawn stays, so it isn't lost.
  for (const key of Object.keys(typed)) {
    if (groups.has(key) || typedCount(typed[key]) == null) continue;
    const [g, d, m] = key.split("|");
    if (!BOX_GANGS.includes(Number(g)) || !BOX_DEPTHS.includes(d) || !BOX_MATERIALS.some((x) => x.key === m)) continue;
    groups.set(key, { key, g: Number(g), d, m, drawn: 0 });
  }
  const order = (x) => x.g * 1000 + Number(x.d) * 10 + BOX_MATERIALS.findIndex((b) => b.key === x.m);
  return [...groups.values()].sort((a, b) => order(a) - order(b)).map((x) => {
    const t = typedCount(typed[x.key]);
    const mat = BOX_MATERIALS.find((b) => b.key === x.m);
    return {
      key: x.key, g: x.g, d: x.d, m: x.m, size: `${x.g}G ${x.d}mm`, material: mat ? mat.label : x.m,
      drawn: x.drawn, typed: t != null, qty: t != null ? t : x.drawn,
      rate: unitPrice(line, def, `${x.g}|${x.d}`, ctx.settings, { opt: "material", value: x.m }),
    };
  });
}

// The words a line's picks add to its description.
function pickedWords(line, def, settings, rows) {
  const out = [];
  for (const opt of def.options) {
    if (opt.perRow) continue;
    if (opt.appliesTo && !rows.some((r) => r.qty > 0 && opt.appliesTo.includes(r.v))) continue;
    const val = valueOf(opt, optionValue(line, opt, settings));
    if (val) out.push(val.print || val.label);
  }
  return out;
}

const join = (parts) => parts.filter((p) => String(p || "").trim()).join(" · ");

// Work out a family line's quantity, breakdown, unit price, description and
// total from its counts, picks and prices. Only these derived fields change.
export function deriveFamilyLine(line, ctx) {
  const def = FAMILIES[line.family];
  if (!def) return line;
  const settings = ctx.settings;
  let rows, counted, words;
  if (def.computed) {
    rows = backBoxRows(line, def, ctx);
    const shown = rows.filter((r) => r.qty > 0);
    const oneMaterial = shown.length > 0 && shown.every((r) => r.m === shown[0].m);
    rows = rows.map((r) => ({ ...r, label: oneMaterial ? r.size : `${r.size} ${r.material.toLowerCase()}` }));
    counted = (r) => `${r.qty} × ${r.label}`;
    words = oneMaterial ? [shown[0].material.toLowerCase()] : [];
  } else {
    rows = familyRows(line, def, ctx);
    // "2 left, 3 right"; a label starting with a number reads "3 × 1 gang".
    counted = (r) => (/^\d/.test(r.label) ?`${r.qty} × ${r.label}` : `${r.qty} ${r.label}`);
    words = pickedWords(line, def, settings, rows);
  }
  const shown = rows.filter((r) => r.qty > 0);
  const qty = shown.reduce((s, r) => s + r.qty, 0);
  const rates = [...new Set(shown.map((r) => r.rate))];
  const unit = rates.length === 0 ? price(line.rate) : rates.length === 1 ? rates[0] : null;
  const note = String(line.note || "").trim();
  // Nothing counted: only the note (no picks printed for nothing).
  const spec = shown.length ? join([shown.map(counted).join(", "), ...words, note]) : note;
  // With different prices on one line, the client quote can show each price
  // in the description (only when unit prices are shown at all).
  const specPriced = unit == null
    ? join([shown.map((r) => `${counted(r)} @ ${money(r.rate)}`).join(", "), ...words, note])
    : null;
  return {
    ...line,
    sf: null,
    qty: qty || "",
    spec,
    specPriced,
    unit,
    breakdown: shown.map((r) => ({ label: r.label, qty: r.qty, rate: r.rate })),
  };
}

// Which material each accessory's back box is: its family line's own pick,
// else the quote's setting.
function materialsFor(lines, settings) {
  const out = {};
  for (const ln of lines) {
    const def = FAMILIES[ln.family];
    if (!def || !def.boxes) continue;
    const m = ln.opts && ln.opts.box;
    if (m && BOX_MATERIALS.some((b) => b.key === m)) for (const id of Object.keys(def.symbols)) out[id] = m;
  }
  return out;
}

// Re-work every family line on a grouped quote (after any change). A quote in
// the old layout comes back exactly as it went in.
export function applyFamilies(boq) {
  if (!isGrouped(boq)) return boq;
  const settings = cleanSettings(boq.settings);
  const lines = boq.sections.flatMap((s) => s.items).filter((it) => it.family && FAMILIES[it.family]);
  const ctx = { counts: boq.counts || {}, settings, materialFor: materialsFor(lines, settings) };
  return {
    ...boq,
    settings,
    sections: boq.sections.map((sec) => ({
      ...sec,
      items: sec.items.map((it) => (it.family && FAMILIES[it.family] ? deriveFamilyLine(it, ctx) : it)),
    })),
  };
}

// For the screen: a family line's rows with their drawing counts, prices and
// back box details (every symbol of the family, drawn or not).
export function familyLineRows(boq, line) {
  const def = FAMILIES[line.family];
  if (!def) return [];
  const settings = cleanSettings(boq && boq.settings);
  const lines = (boq ? boq.sections.flatMap((s) => s.items) : []).filter((it) => it.family && FAMILIES[it.family]);
  const ctx = { counts: (boq && boq.counts) || {}, settings, materialFor: materialsFor(lines, settings) };
  return def.computed ? backBoxRows(line, def, ctx) : familyRows(line, def, ctx);
}

// For the Back boxes line on screen: each accessory drawn that sits in a box,
// with its size (changeable) and material.
export function backBoxAccessories(boq) {
  const counts = (boq && boq.counts) || {};
  const settings = cleanSettings(boq && boq.settings);
  const lines = (boq ? boq.sections.flatMap((s) => s.items) : []).filter((it) => it.family && FAMILIES[it.family]);
  const materialFor = materialsFor(lines, settings);
  const box = lines.find((it) => it.family === "backbox") || null;
  return Object.entries(counts)
    .filter(([id, n]) => n > 0 && BOX_DEFAULTS[id])
    .map(([id, n]) => ({ id, qty: n, ...boxSize(box, id), usual: { g: BOX_DEFAULTS[id][0], d: BOX_DEFAULTS[id][1] }, m: materialFor[id] || settingValue(settings, "boxMaterial") }));
}

// ---- Presets and new lines ---------------------------------------------------------
export function newFamilyEntry(key) {
  const def = FAMILIES[key];
  return { family: key, item: def ? def.name : key, note: "", rate: "", prices: {}, opts: {}, optRates: {} };
}

// Only what a family entry or line needs to keep: prices above 0, picks that
// exist, and its note. Used for saving presets and copying them onto a quote.
export function cleanFamilyFields(it, { keepBlankRate = false } = {}) {
  const def = FAMILIES[it.family];
  const out = { family: it.family, item: String(it.item || (def && def.name) || "") };
  const note = String(it.note || "").trim();
  if (note) out.note = note;
  const rate = price(it.rate);
  if (rate) out.rate = rate; else if (keepBlankRate) out.rate = "";
  const prices = {};
  for (const v of (def ? def.variants : [])) { const p = price(it.prices && it.prices[v.key]); if (p) prices[v.key] = p; }
  if (Object.keys(prices).length) out.prices = prices;
  const opts = {}, optRates = {};
  for (const opt of (def ? def.options : [])) {
    const own = it.opts && it.opts[opt.key];
    if (own && valueOf(opt, own)) opts[opt.key] = own;
    if (opt.priced) {
      const r = {};
      for (const val of opt.values) { const p = price(it.optRates && it.optRates[opt.key] && it.optRates[opt.key][val.key]); if (p) r[val.key] = p; }
      if (Object.keys(r).length) optRates[opt.key] = r;
    }
  }
  if (def && def.boxes) { const b = it.opts && it.opts.box; if (b && BOX_MATERIALS.some((x) => x.key === b)) opts.box = b; }
  if (Object.keys(opts).length) out.opts = opts;
  if (Object.keys(optRates).length) out.optRates = optRates;
  return out;
}

// A family line on a new quote, from its preset entry.
export function familyLineFrom(entry, id) {
  const c = cleanFamilyFields(entry);
  return {
    id, family: c.family, item: c.item, note: c.note || "",
    rate: c.rate || 0, prices: c.prices || {}, opts: c.opts || {}, optRates: c.optRates || {},
    typed: {}, sf: null, qty: "", spec: "",
  };
}
