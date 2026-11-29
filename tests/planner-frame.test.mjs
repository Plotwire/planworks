// App consistency, round 2, batch 4: the Work Planner in the app's frame
// (the shared rail and top bar), full width, the board filling the screen's
// height, wider day columns, the app's fonts and colours -- and everything
// it does working as before. Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const planner = () => read("components/WorkPlanner.jsx");

test("the planner page is in the frame with the rail; the lads' view-only link isn't", () => {
  const page = read("app/planner/page.jsx");
  assert.match(page, /<AppFrame current="planner" crumb="Work planner">\n\s*<NeedsSignalBoundary><WorkPlanner framed \/><\/NeedsSignalBoundary>/);
  const view = read("app/planner/view/page.jsx");
  assert.doesNotMatch(view, /AppFrame|AppRail/);
  assert.match(view, /<WorkPlanner sharedView shared=\{token\} \/>/);
  // The rail replaces the planner's own Dashboard button.
  assert.doesNotMatch(planner(), /className="wp-home"/);
});

test("full width, wider days, and the board fills the screen's height in the frame", () => {
  const src = planner();
  assert.doesNotMatch(src, /width: 1300/);
  assert.match(src, /const NAMES_W = 176;/);
  // A whole week fits a 1280px laptop beside the rail: 176 + 5 x 148 + 2 x 100.
  assert.match(src, /const rowMin = NAMES_W \+ cols\.reduce\(\(s, d\) => s \+ \(d >= 5 \? 100 : 148\), 0\);/);
  assert.match(src, /alignItems: "stretch", gap: 14/);
  assert.match(src, /maxHeight: framed \? "max\(360px, calc\(100vh - 340px\)\)" : "62vh"/);
});

test("the app's fonts and colours, not Barlow or a grey of its own", () => {
  const ui = read("components/planner/ui.jsx");
  assert.doesNotMatch(ui.replace(/\/\/.*$/gm, ""), /barlow/i);
  assert.match(ui, /export const FONTS = "var\(--font-inter\)/);
  assert.match(ui, /export const SEMI = "var\(--font-space-grotesk\)/);
  // Light colours are the app's (app/globals.css --pw-...).
  const css = read("app/globals.css");
  const token = (name) => css.match(new RegExp(`--pw-${name}: (#[0-9A-Fa-f]{6});`))[1].toLowerCase();
  const light = ui.slice(ui.indexOf(': { page: "#F4F6F9"'));
  for (const [key, name] of [["page", "paper"], ["line", "line"], ["line2", "line-2"], ["ink", "ink"], ["ink2", "ink-2"], ["muted", "muted"], ["header", "brand"]]) {
    const v = light.match(new RegExp(`\\b${key}: "(#[0-9A-Fa-f]{6})"`))[1].toLowerCase();
    assert.equal(v, token(name), key);
  }
  // The share picture waits for the app's fonts before it's drawn.
  assert.match(planner(), /\/inter\|grotesk\/i\.test\(f\.family\)/);
});

test("dragging near the top or bottom scrolls the frame's page, not the window", () => {
  const drag = read("components/planner/useJobDrag.js");
  assert.match(drag, /const page = box && box\.closest \? box\.closest\("\.pw-page"\) : null;/);
  assert.match(drag, /if \(page\) page\.scrollTop \+= dy; else window\.scrollBy\(0, dy\);/);
});

test("every marker the drag, drop, menus and share picture rely on is still there", () => {
  const src = planner();
  for (const marker of [
    "data-drop-cell", "data-card={j.id}", "data-week-tab={w}", "data-day-tab={i}", "data-drop-tray",
    "data-today-col", "data-html2canvas-ignore", 'className="wp-grid"', "wp-stick", 'className="wp-wt"',
    "ref={cardRef}", "ref={gridRef}", ".wp-shot", "openQuickAdd(c.id, d.iso)", "onContextMenu",
  ]) assert.ok(src.includes(marker), marker);
  // The ghost and the stretch label never catch the pointer (drop finding
  // uses elementFromPoint).
  assert.equal((src.match(/zIndex: 100, pointerEvents: "none"/g) || []).length, 2);
});
