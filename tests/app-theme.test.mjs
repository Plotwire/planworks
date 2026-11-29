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

test("one colour list, with the dashboard's own values, light and dark", () => {
  const light = vars(block(THEME, ":root"));
  const dark = vars(block(THEME, "html.dark"));
  // The dashboard's copy (components/HomeScreen.jsx .pw-home): same values.
  const home = read("components/HomeScreen.jsx");
  const homeLight = vars(home.slice(home.indexOf(".pw-home{position:fixed"), home.indexOf(".pw-home *{")));
  const homeDark = vars(home.slice(home.indexOf("html.dark .pw-home{"), home.indexOf("html.dark .pw-home .topbar")));
  for (const k of ["--ink", "--ink-2", "--muted", "--muted-2", "--navy", "--navy-2", "--navy-line", "--brand", "--teal", "--paper", "--surface", "--line", "--line-2", "--blueprint"]) {
    assert.equal(light[`--pw-${k.slice(2)}`], homeLight[k], `light ${k}`);
    if (homeDark[k]) assert.equal(dark[`--pw-${k.slice(2)}`], homeDark[k], `dark ${k}`);
  }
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
