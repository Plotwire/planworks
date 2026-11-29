// App consistency, batch 1: one set of colours and fonts (app/globals.css,
// --pw-...), the same names in Tailwind, shared pw- pieces, and screens whose
// style names can't clash. Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const globals = read("app/globals.css");
const THEME = globals.slice(globals.indexOf("PLOTWIRE THEME"));
const block = (css, selector) => {
  const at = css.indexOf(`${selector} {`);
  assert.ok(at >= 0, `${selector} block`);
  return css.slice(at, css.indexOf("}", at));
};
const vars = (text) => Object.fromEntries([...text.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));

test("one colour list, with the dashboard's values, light and dark", () => {
  const light = vars(block(THEME, ":root"));
  const dark = vars(block(THEME, "html.dark"));
  // The dashboard's values, which every section used to copy (and since the
  // tidy, batch 8, every section takes from here: tests/app-tidy.test.mjs).
  const LIGHT = { ink: "#0E141B", "ink-2": "#3A4654", muted: "#697785", "muted-2": "#9AA6B2", navy: "#1A2530", "navy-2": "#22303D",
    "navy-line": "#314250", brand: "#2C3E50", teal: "#3FB7C9", paper: "#F4F6F9", surface: "#FFFFFF", line: "#E6EBF1", "line-2": "#EEF2F6",
    blueprint: "rgba(63,183,201,.14)" };
  const DARK = { ink: "#E7EDF3", "ink-2": "#B6C2CE", muted: "#8595A3", "muted-2": "#6B7A88", navy: "#0A1016", "navy-2": "#16202B",
    "navy-line": "#283642", paper: "#0E141B", surface: "#16202B", line: "#263441", "line-2": "#202C38", blueprint: "rgba(63,183,201,.10)" };
  for (const [k, v] of Object.entries(LIGHT)) assert.equal(light[`--pw-${k}`], v, `light ${k}`);
  for (const [k, v] of Object.entries(DARK)) assert.equal(dark[`--pw-${k}`], v, `dark ${k}`);
  for (const k of ["--pw-font", "--pw-font-head", "--pw-font-mono"]) assert.ok(light[k], k);
});

test("nothing is set on the whole page but the grey background", () => {
  const page = block(globals, "html, body");
  assert.match(page, /background: #F4F6F9;/);
  assert.doesNotMatch(page, /font|color:/);
  // The shared pieces are all pw- classes: no bare element rules that could
  // reach the drawing sheet or the printed pages.
  const shared = globals.slice(globals.indexOf("*/", globals.indexOf("SHARED PIECES")) + 2);
  const selectors = [...shared.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{/g)]
    .map((m) => m[1].trim()).filter((s) => s && !s.startsWith("@"));
  assert.ok(selectors.length > 20);
  for (const s of selectors.flatMap((x) => x.split(",").map((y) => y.trim()))) {
    assert.match(s, /^(html\.dark )?\.pw-/, s);
  }
});

test("Tailwind screens get the same colours and fonts by name", () => {
  const require = createRequire(import.meta.url);
  const cfg = require("../tailwind.config.js");
  const pw = cfg.theme.extend.colors.pw;
  for (const k of ["ink", "ink-2", "muted", "navy", "brand", "teal", "paper", "surface", "line"]) assert.equal(pw[k], `var(--pw-${k})`);
  assert.equal(pw.action, "var(--action)");
  assert.deepEqual(cfg.theme.extend.fontFamily.pw[0], "var(--font-inter)");
  // The default font isn't replaced (the editor and the sheet keep theirs).
  assert.equal(cfg.theme.extend.fontFamily.sans, undefined);
});

test("the sign-in and Subscribe screens' style names are fenced in", () => {
  for (const [file, root] of [["components/LoginScreen.jsx", ".login-root"], ["components/Paywall.jsx", ".pw-pay"]]) {
    const src = read(file);
    const at = src.indexOf("const CSS = `");
    const css = src.slice(at + 13, src.indexOf("`;", at));
    const selectors = [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{/g)]
      .map((m) => m[1].trim()).filter((s) => s && !s.startsWith("@"))
      .flatMap((s) => s.split(",").map((x) => x.trim()));
    assert.ok(selectors.length > 30, file);
    // (Dark-mode rules start with html.dark, then the same root.)
    for (const s of selectors.map((x) => x.replace(/^html\.dark /, ""))) assert.ok(s === root || s.startsWith(`${root} `) || s.startsWith(`${root}:`) || s.startsWith(`${root}.`), `${file}: ${s}`);
  }
});
