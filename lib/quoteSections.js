// ============================================================================
// QUOTE SECTIONS -- a grouped quote in clear sections, in this order, each
// with its own subtotal (Joe and a paying user: the quote felt jumbled):
//   First fix; Sockets & small power; Switches & controls; Lighting;
//   Isolators; Fire & emergency; Data, TV & AV; Heating & ventilation;
//   Distribution; EV & renewables; Security & door entry; Other; Labour.
// Every line belongs to exactly one section:
//   - a family line (lib/quoteFamilies.js): its family's section;
//   - a line counted from the drawing: its symbol's section (SYMBOL_SECTIONS:
//     every symbol in the library has one; the symbol check makes sure);
//   - a preset line linked to the drawing: its link's section;
//   - any other line: the section it was in (an old quote's First Fix stays
//     First fix; its Second Fix lines go to Other, Consumer Unit to
//     Distribution, Ducting to Heating & ventilation).
// The client quote and the materials list follow the same sections (they're
// drawn from boq.sections in order); a section with nothing in it is left off
// them, as before. Quotes in the old line-by-line layout are never touched.
//
// Pure (no React) so the tests and the symbol check can load it.
// ============================================================================

import { FAMILIES, familyOfSymbol, GROUPED_LINKS } from "./quoteFamilies.js";

export const SECTIONS = [
  { key: "firstfix", title: "First fix" },
  { key: "power", title: "Sockets & small power" },
  { key: "switching", title: "Switches & controls" },
  { key: "lighting", title: "Lighting" },
  { key: "isolators", title: "Isolators" },
  { key: "fire", title: "Fire & emergency" },
  { key: "data", title: "Data, TV & AV" },
  { key: "hvac", title: "Heating & ventilation" },
  { key: "distribution", title: "Distribution" },
  { key: "ev", title: "EV & renewables" },
  { key: "security", title: "Security & door entry" },
  { key: "other", title: "Other" },
  { key: "labour", title: "Labour", subtitle: "Qty in days (or hours) × rate" },
];
export const SECTION_KEYS = new Set(SECTIONS.map((s) => s.key));

// The old layout's sections, for lines that aren't linked to anything.
export const OLD_SECTION = { firstfix: "firstfix", secondfix: "other", consumerunit: "distribution", ducting: "hvac", labour: "labour" };

// The preset lines linked to the drawing (lib/quoteFamilies.js GROUPED_LINKS).
export const LINK_SECTION = {
  shaver: "power", sw_dimmer: "switching", sw_pull: "switching", pir: "switching", keycard: "switching", grid: "switching",
  rotary: "isolators", ev: "ev", pendant: "lighting", ext_updown: "lighting",
};

// Lines in a section are listed in this order first (the rest after them, as
// they came; lines counted from the drawing last).
export const SECTION_ORDER = {
  power: ["fam:socket", "fam:wp", "fam:fcu", "fam:cooker", "sf:shaver"],
  switching: ["fam:switch", "sf:sw_dimmer", "sf:sw_pull", "sf:grid", "sf:pir", "sf:keycard"],
  lighting: ["fam:downlight", "sf:pendant", "sf:ext_updown"],
  isolators: ["fam:dp", "sf:rotary"],
  fire: ["fam:alarm", "fam:exit", "fam:emergency"],
  data: ["fam:data", "fam:tv"],
  ev: ["sf:ev"],
};

// Every symbol in the library, by section (from its library category, with
// isolators -- DP, fan, rotary and enclosed, the main isolator, EV and solar
// isolators, industrial sockets -- in Isolators; external lights in Lighting;
// emergency lighting with fire; care (nurse call, disabled toilet alarm) and
// the outside tap in Other). The floor marks are never quoted.
export const SYMBOL_SECTIONS = {
  power: ["sock_sso_ll", "sock_dso_ll", "sock_dso_usb_ll", "sock_sso_hl", "sock_dso_hl", "sock_dso_usb_hl",
    "sock_2a", "sock_cooker", "sock_shaver", "sock_fcu", "spur_unsw", "fx_motor", "iso_cooker", "pw_sso_unsw",
    "pw_dso_unsw", "pw_sso_wp", "pw_dso_wp", "pw_dso_rcd", "pw_sso_usb", "pw_dso_clean", "pw_dso_ups", "pw_floorbox",
    "pw_floor_socket", "pw_dado", "pw_power_pole", "pw_fcu_neon", "pw_fcu_flex", "pw_fcu_key", "pw_dp45",
    "pw_flex_outlet", "pw_hand_dryer", "pw_ccu_socket", "pw_clock"],
  switching: ["sw_light", "sw_2g", "sw_3g", "sw_4g", "sw_grid", "sw_2way", "sw_intermediate", "sw_dimmer", "sw_pull",
    "sw_pir_light", "sw_keycard", "sc_key_1g", "sc_key_2g", "sc_retractive", "sc_wp_switch", "sc_dimmer_2g",
    "sc_timer", "sc_timeclock", "sc_photocell", "sc_presence", "sc_microwave", "sc_wall_pir", "sc_wireless",
    "sc_2g_2way", "sc_grid_plate", "sc_pull_45a", "sc_blind", "sc_fan_boost", "sc_scene", "sc_lcm", "sc_contactor",
    "sc_relay", "sc_bms", "sc_estop"],
  lighting: ["lt_pendant", "lt_downlight", "lt_downlight_ip", "lt_2d", "lt_batten", "lt_wall", "lt_strip",
    "lt_external", "lt_external_updown", "fx_domed", "lg_panel_600", "lg_panel_1200", "lg_linear",
    "lg_linear_recessed", "lg_linear_susp", "lg_twin_batten", "lg_ip65_batten", "lg_highbay", "lg_spot", "lg_track",
    "lg_gimbal", "lg_downlight_fr", "lg_wallwasher", "lg_wall_up", "lg_pendant_feature", "lg_chandelier",
    "lg_undercab", "lg_plinth", "lg_mirror", "lg_cove", "lg_step", "lg_bulkhead", "lg_oyster", "lg_driver",
    "lg_picture", "ex_bulkhead", "ex_bulkhead_pir", "ex_bulkhead_pc", "ex_lantern", "ex_lantern_post", "ex_bollard",
    "ex_column", "ex_column_twin", "ex_flood", "ex_flood_pir", "ex_inground", "ex_step", "ex_spike", "ex_festoon",
    "ex_wall_down", "ex_pond", "ex_led_strip", "ex_sign"],
  isolators: ["fx_isolator", "iso_dp", "iso_rotary", "pw_ind_16", "pw_ind_32_3p", "pw_ind_110", "pw_dp20_neon",
    "pw_iso_3p", "db_main_iso", "ev_iso", "re_dc_iso", "re_ac_iso", "hv_immersion"],
  fire: ["lt_emergency", "det_smoke", "det_heat", "det_co", "det_combined", "em_nm", "em_m", "em_selftest",
    "em_addressable", "em_central", "em_downlight", "em_twin_spot", "em_bulkhead", "em_linear", "em_panel",
    "em_exit_l", "em_exit_r", "em_exit_d", "em_exit_u", "em_exit_ds", "em_cbs", "em_test_key", "em_external",
    "fa_mcp", "fa_mcp_wp", "fa_smoke", "fa_heat_rr", "fa_heat_fixed", "fa_multi", "fa_beam_tx", "fa_beam_rx",
    "fa_duct", "fa_asd", "fa_sounder", "fa_bell", "fa_vad", "fa_sounder_vad", "fa_panel", "fa_repeater",
    "fa_interface", "fa_sci", "fa_door_holder", "fa_flow_switch", "fa_gas_valve", "fa_psu", "fa_evc",
    "fa_vibrating_pad", "fa_remote_led"],
  data: ["sock_tv", "data_point", "data_internet", "data_ont", "dc_double", "dc_quad", "dc_cat6a", "dc_fibre",
    "dc_tel", "dc_wap", "dc_nte", "dc_tv_sat", "dc_hdmi", "dc_spk_ceiling", "dc_spk_wall", "dc_vol", "dc_cabinet",
    "dc_patch", "dc_aerial", "dc_dish", "dc_hearing_loop"],
  hvac: ["det_thermostat", "fx_extractor", "fx_extractor_wall", "ht_towel", "ht_radiator", "ht_uf",
    "ht_wiring_centre", "hv_prog_stat", "hv_programmer", "hv_zone_valve", "hv_boiler", "hv_cylinder", "hv_storage",
    "hv_panel_heater", "hv_fan_heater", "hv_infrared", "hv_frost", "hv_humidistat", "hv_co2", "hv_inline_fan",
    "hv_mvhr", "hv_hood", "hv_ac_cassette", "hv_ac_wall", "hv_ac_outdoor", "hv_air_curtain", "hv_water_heater",
    "hv_shower", "hv_ufh_stat"],
  distribution: ["fx_consumer", "fx_meter", "mk_csp", "db_spn", "db_tpn", "db_msb", "db_cu_sub", "db_switch_fuse",
    "db_mccb", "db_cutout", "db_meter_ct", "db_submeter", "db_met", "db_earth_rod", "db_bond", "db_spd",
    "db_changeover", "db_generator", "db_busbar", "db_jb", "db_lp_test", "db_ups"],
  ev: ["ev_charger", "ev_7kw", "ev_22kw", "ev_twin", "ev_rapid", "re_pv_array", "re_inverter", "re_battery",
    "re_gen_meter", "re_ashp", "re_gshp", "re_solar_thermal", "re_wind", "re_diverter", "re_export_ct"],
  security: ["sec_pir", "sec_keypad", "sec_hub", "sec_bell", "sec_door", "sec_cctv", "fx_doorbell", "sa_entry_panel",
    "sa_entry_video", "sa_handset", "sa_monitor", "sa_reader", "sa_keypad_access", "sa_maglock", "sa_strike",
    "sa_rex", "sa_door_release", "sa_dual_tech", "sa_panic", "sa_glassbreak", "sa_cctv_dome", "sa_cctv_bullet",
    "sa_cctv_ptz", "sa_nvr", "sa_ext_beam", "sa_gate", "sa_barrier", "sa_video_bell"],
  other: ["lb_box", "lb_circle", "fx_ext_tap", "nc_call", "nc_call_lead", "nc_pear_socket", "nc_bed_head", "nc_pull", "nc_overdoor",
    "nc_overdoor_sounder", "nc_reset", "nc_attack", "nc_emergency", "nc_display", "nc_controller", "nc_pager",
    "nc_dta_pull", "nc_dta_reset", "nc_dta_indicator", "nc_dta_control", "nc_door_monitor", "nc_pressure_mat",
    "nc_care_pir", "nc_dome"],
};
const SYMBOL_SECTION = {};
for (const [sec, ids] of Object.entries(SYMBOL_SECTIONS)) for (const id of ids) SYMBOL_SECTION[id] = sec;

// The section a symbol's line goes in: its family's, its linked line's, else
// its own (Other for a symbol this list doesn't know yet).
export function symbolSection(id) {
  const fam = familyOfSymbol(id);
  if (fam && FAMILIES[fam]) return FAMILIES[fam].section;
  const link = Object.keys(GROUPED_LINKS).find((k) => GROUPED_LINKS[k].includes(id));
  if (link && LINK_SECTION[link]) return LINK_SECTION[link];
  return SYMBOL_SECTION[id] || "other";
}

// The section a line goes in (`from`: the key of the section it's in now).
export function lineSection(it, from) {
  if (it.family && FAMILIES[it.family]) return FAMILIES[it.family].section;
  if (it.fromDrawing && it.symbolId) return symbolSection(it.symbolId);
  if (it.sf && LINK_SECTION[it.sf]) return LINK_SECTION[it.sf];
  if (SECTION_KEYS.has(from)) return from;
  return OLD_SECTION[from] || "other";
}

// Already in the sections (every one, in order)?
export const isSectioned = (sections) => Array.isArray(sections) && sections.length === SECTIONS.length
  && sections.every((s, i) => s && s.key === SECTIONS[i].key);

// Lines (preset lines or a grouped quote's lines) into the sections, in order,
// every section present (empty ones too, so a line can be added to any).
// Titles the user changed are kept once in sections; lines keep their order
// within a section apart from the known ones put first.
export function intoSections(sections) {
  const keep = isSectioned(sections);
  const buckets = new Map(SECTIONS.map((s) => [s.key, []]));
  let n = 0;
  for (const sec of sections || []) {
    for (const it of sec.items || []) {
      const key = lineSection(it, sec.key);
      const order = SECTION_ORDER[key] || [];
      const id = it.family ? `fam:${it.family}` : it.sf ? `sf:${it.sf}` : null;
      const at = id ? order.indexOf(id) : -1;
      buckets.get(key).push({ it, rank: at >= 0 ? at : 1000 + (it.fromDrawing ? 100000 : 0) + n });
      n++;
    }
  }
  return SECTIONS.map((s) => {
    const was = keep ? sections.find((x) => x.key === s.key) : null;
    return {
      key: s.key,
      title: (was && was.title) || s.title,
      subtitle: (was && was.subtitle) || s.subtitle || "",
      items: buckets.get(s.key).sort((a, b) => a.rank - b.rank).map((x) => x.it),
    };
  });
}
