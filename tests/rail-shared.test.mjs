// One left rail for the whole app (app consistency, batch 2): the dashboard
// and Timesheets both show components/shell/AppRail.jsx, with its styles in
// app/globals.css, so there's no copy to drift. Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const rail = () => read("components/shell/AppRail.jsx");

test("the dashboard and Timesheets show the one shared rail", () => {
  const home = read("components/HomeScreen.jsx");
  assert.match(home, /import AppRail from "@\/components\/shell\/AppRail";/);
  assert.match(home, /<AppRail current="dashboard" timesheets=\{timesheets\.status === "on"\}/);
  const ts = read("components/timesheets/TimesheetsHome.jsx");
  assert.match(ts, /import AppRail from "@\/components\/shell\/AppRail";/);
  assert.match(ts, /<AppRail current="timesheets" timesheets initials=\{initials\} \/>/);
  // No copies left: neither screen has rail markup or rail styles of its own.
  for (const src of [home, ts]) {
    assert.doesNotMatch(src, /className="navpill"|<aside className="(ts-)?rail"|\.navitem\{|\.navpill\{|ts-rail|\.rail\{/);
  }
  assert.equal(existsSync(new URL("../components/AppRailLinks.jsx", import.meta.url)), false, "the old copy's links file is gone");
});

test("the same buttons, in Joe's order, with Help, Business information and initials at the foot", () => {
  const src = rail();
  const items = [...src.matchAll(/name: "([^"]+)", short: "([^"]+)"/g)].map((m) => `${m[1]}/${m[2]}`);
  assert.deepEqual(items, [
    "Dashboard/Dashboard", "All drawings/Drawings", "Symbol library/Symbols", "Work planner/Planner",
    "Timesheets/Timesheets", "Presets/Presets", "Business information/Business",
  ]);
  const foot = src.slice(src.indexOf('<div className="pw-rail-spacer" />'));
  assert.ok(foot.indexOf("<HelpMenu />") < foot.indexOf("item={BUSINESS}"));
  assert.ok(foot.indexOf("item={BUSINESS}") < foot.indexOf("pw-rail-avatar"));
  // Timesheets only for accounts with the add-on (and always on its own page).
  assert.match(src, /it\.key !== "timesheets" \|\| timesheets \|\| current === "timesheets"/);
  // Markup: navitem > navpill (icon + navname), then navshort. No browser
  // tooltips: one behaviour, as before.
  assert.match(src, /<span className="navname">\{name\}<\/span>\s*<\/span>\s*<span className="navshort" aria-hidden="true">\{short\}<\/span>/);
  assert.doesNotMatch(src, /\btitle=/);
  assert.doesNotMatch(read("components/shell/HelpMenu.jsx"), /className=\{`navitem[^`]*`\} title=/);
});

test("mouse: a slide-out name; touch: the short name; the page you're on highlighted", () => {
  const css = read("app/globals.css");
  assert.match(css, /\.pw-rail \.navitem \{[^}]*color: var\(--pw-teal\)/);
  assert.match(css, /\.pw-rail \.navpill \{ position: absolute;[^}]*max-width: 52px;[^}]*transition: max-width \.15s ease/);
  assert.match(css, /@media \(hover: hover\) and \(pointer: fine\) \{\n  \.pw-rail \.navitem:hover \.navpill, \.pw-rail \.navitem:focus-visible \.navpill \{ max-width: 260px; background: var\(--action\)/);
  assert.match(css, /@media \(hover: none\), \(pointer: coarse\) \{[^@]*\.pw-rail \.navname \{ display: none; \}[^@]*\.pw-rail \.navshort \{ display: block;/);
  assert.match(css, /\.pw-rail \.navitem\.active \.navpill \{/);
});

test("All drawings from another section opens the dashboard's list; on the dashboard it scrolls there", () => {
  assert.match(rail(), /href: "\/#drawings", name: "All drawings"/);
  const home = read("components/HomeScreen.jsx");
  assert.match(home, /window\.location\.hash !== "#drawings"\) return undefined;[\s\S]{0,200}setTimeout\(showAllDrawings, 150\)/);
  assert.match(home, /actions=\{\{ drawings: showAllDrawings \}\}/);
});

test("the rail keeps its spacing inside screens that zero every margin and padding", () => {
  // The dashboard and Timesheets reset margins and padding for everything
  // inside them (.pw-home *, .pw-ts *: one class). The rail's spacing rules
  // use two classes, so they win there, as the old copies' rules did.
  const css = read("app/globals.css");
  assert.match(css, /\.pw-rail\.pw-rail \{ padding: 18px 0; \}/);
  assert.match(css, /\.pw-rail \.pw-rail-brand \{ margin-bottom: 18px; \}/);
  assert.match(css, /\.pw-rail \.pw-rail-avatar \{ margin-top: 6px; \}/);
  assert.match(css, /\.pw-help-wrap \.pw-help-menu \{ position: absolute;[^}]*padding: 6px;/);
  assert.match(css, /\.pw-help-back \.pw-help-note \{[^}]*padding: 22px;/);
});
