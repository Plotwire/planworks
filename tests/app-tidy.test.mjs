// App consistency, round 4, batch 8: the tidy. No Barlow fonts, no screen
// keeping its own copy of the app's colours, and the old unused app file
// gone. Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("the Barlow fonts are gone (the planner uses the app's fonts)", () => {
  const layout = read("app/layout.jsx");
  assert.match(layout, /import \{ Inter, Space_Grotesk, JetBrains_Mono \} from "next\/font\/google";/);
  assert.doesNotMatch(layout.replace(/\/\/.*$/gm, ""), /barlow/i);
  assert.doesNotMatch(read("components/planner/ui.jsx").replace(/\/\/.*$/gm, ""), /barlow/i);
});

test("every section takes its colours from the shared list, not a copy", () => {
  // Each screen's root rule names its colours from app/globals.css --pw-...
  // (they change for dark mode by themselves), with no hex of its own for
  // the shared ones, and no dark-mode copy of them.
  const SCREENS = [
    ["components/HomeScreen.jsx", ".pw-home{"],
    ["components/timesheets/TimesheetsHome.jsx", ".pw-ts{"],
    ["components/timesheets/WorkerWeek.jsx", ".pw-tsw{"],
    ["components/SymbolLibrary.jsx", ".pw-lib{"],
    ["components/BusinessInfo.jsx", ".pw-biz{"],
  ];
  for (const [file, root] of SCREENS) {
    const src = read(file);
    const rule = src.slice(src.indexOf(root), src.indexOf("}", src.indexOf(root)));
    for (const name of ["ink", "ink-2", "muted", "paper", "surface", "line"]) {
      assert.match(rule, new RegExp(`--${name}:var\\(--pw-${name}\\);`), `${file} --${name}`);
    }
    const dark = src.match(new RegExp(`html\\.dark \\${root.slice(0, -1)}\\{[^}]*\\}`));
    if (dark) assert.doesNotMatch(dark[0], /--(ink|paper|surface|line|muted)\b/, `${file}: no dark copy`);
  }
});

test("the old unused app file is gone, and off the tidy-up list", () => {
  assert.equal(existsSync(new URL("../components/PlanWorksApp.jsx", import.meta.url)), false);
  assert.doesNotMatch(read("docs/post-launch-tidy-up.md"), /PlanWorksApp/);
});
