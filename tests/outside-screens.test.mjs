// App consistency, round 4, batch 7: the screens outside the app's frame --
// sign-in, Subscribe / billing, the legal pages and the workers' app -- on
// the shared fonts, colours and buttons, with dark mode, and no rail.
// Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const cssOf = (f) => { const s = read(f); const a = s.indexOf("const CSS = `"); return s.slice(a, s.indexOf("`;", a)); };

test("none of them shows the rail", () => {
  for (const f of ["components/LoginScreen.jsx", "components/Paywall.jsx", "components/LegalDocument.jsx",
    "components/timesheets/OperativeApp.jsx", "components/timesheets/WorkerWeek.jsx", "components/timesheets/JoinInvite.jsx"]) {
    assert.doesNotMatch(read(f), /AppRail|AppFrame/, f);
  }
});

test("sign-in: the app's shared colours (the same in light mode), and dark mode", () => {
  const css = cssOf("components/LoginScreen.jsx");
  assert.match(css, /\.login-root\{[^}]*color:var\(--pw-ink\); background:var\(--pw-paper\)\}/);
  assert.match(css, /\.login-root \.field input\{[^}]*border:1px solid var\(--pw-line\); background:var\(--pw-surface\);[^}]*color:var\(--pw-ink\);/);
  for (const sel of [".note", ".err", ".unsent-note", ".check-badge"]) {
    assert.match(css, new RegExp(`html\\.dark \\.login-root \\${sel}\\{`), sel);
  }
  // The navy brand panel is the same in both.
  assert.match(css, /\.login-root \.login-rail\{[^}]*background:linear-gradient\(150deg,#1A2530 0%,#233241 60%,#2C4150 100%\)/);
});

test("the legal pages follow dark mode", () => {
  const css = cssOf("components/LegalDocument.jsx");
  assert.match(css, /html\.dark \.legal-root\{background:var\(--pw-paper\); color:var\(--pw-ink\)\}/);
  assert.match(css, /html\.dark \.legal-body a\{color:var\(--pw-teal\)\}/);
  // Light mode as it was.
  assert.match(css, /\.legal-root\{min-height:100vh; background:#F4F6F9; color:#1A2530;/);
});

test("the workers' app has a light/dark button by Sign out", () => {
  const app = read("components/timesheets/OperativeApp.jsx");
  assert.match(app, /export default function OperativeApp\(\{ user, theme = "light", onToggleTheme = null \}\)/);
  assert.match(app, /onClick=\{onToggleTheme\}[\s\S]{0,300}\{theme === "dark" \? <Sun strokeWidth=\{2\} \/> : <Moon strokeWidth=\{2\} \/>\}/);
  assert.match(read("components/AppShell.jsx"), /<OperativeApp user=\{session\.user\} theme=\{theme\} onToggleTheme=\{toggleTheme\} \/>/);
});

test("Subscribe keeps its always-dark page and the app's teal button", () => {
  const css = cssOf("components/Paywall.jsx");
  assert.match(css, /\.pw-pay \.pick\{[^}]*background:var\(--action\); color:var\(--action-ink\)\}/);
});
