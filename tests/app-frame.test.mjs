// App consistency, batch 3: the Symbol library, Presets and Business
// information pages sit in the app's frame (components/shell/AppFrame.jsx):
// the shared rail, the top bar, the standard page header. Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("the frame: the rail, then the top bar (light/dark, account, sign out), then the page", () => {
  const frame = read("components/shell/AppFrame.jsx");
  assert.match(frame, /<AppRail current=\{current\} timesheets=\{rail\.timesheets\} initials=\{rail\.initials\} \/>/);
  assert.match(frame, /timesheets: timesheets\.status === "on"/);
  assert.match(frame, /<header className="pw-topbar">/);
  assert.match(frame, /onClick=\{toggleTheme\}/);
  assert.match(frame, /onClick=\{signOut\}/);
  assert.match(frame, /<div className="pw-page">\{children\}<\/div>/);
  const css = read("app/globals.css");
  for (const cls of [".pw-frame {", ".pw-topbar {", ".pw-page {", ".pw-page-narrow {", "html.dark .pw-topbar {"]) assert.ok(css.includes(cls), cls);
});

test("Symbol library, Presets and Business information are in the frame, each highlighted in the rail", () => {
  assert.match(read("app/symbols/page.jsx"), /<AppFrame current="symbols" crumb="Symbol library">/);
  assert.match(read("components/PresetsPage.jsx"), /<AppFrame current="presets" crumb="Presets & pricing">\n\s*<BoqTemplateEditor/);
  assert.match(read("app/business/page.jsx"), /<AppFrame current="business" crumb="Business information">/);
});

test("each page starts with the standard header; no close button of its own on the page", () => {
  const lib = read("components/SymbolLibrary.jsx");
  // Page: the header, then the card filling the width.
  assert.match(lib, /if \(modal\) return body;[\s\S]*<section className="pw-hero">[\s\S]*<h1>Your symbols<\/h1>/);
  assert.match(lib, /\.pw-lib\.is-page\{position:static;[^}]*\}\n\.pw-lib\.is-page \.lib-sheet\{max-width:none\}/);
  // Over a drawing it's still a box with its own title and close button.
  assert.match(lib, /\{modal && <header className="lib-head">/);

  const biz = read("components/BusinessInfo.jsx");
  assert.match(biz, /const page = !onboarding;/);
  assert.match(biz, /\{!page && <header className="biz-head">/);
  assert.match(biz, /if \(!page\) return form;[\s\S]*<section className="pw-hero">[\s\S]*<h1>Your company details<\/h1>/);
  assert.match(biz, /\.pw-biz\.is-page \.biz-sheet\{max-width:760px; margin:0\}/);
  // The first-run welcome form keeps its own title and Skip for now.
  assert.match(biz, /const heading {2}= onboarding \? "Welcome to Plotwire"/);
  assert.match(biz, /const leaveLabel = onboarding \? "Skip for now" : "Close";/);
});

test("Presets uses the app's colours (so it has dark mode) and still saves on the way out", () => {
  const src = read("components/SheetParts.jsx");
  const start = src.indexOf("export function BoqTemplateEditor(");
  const editor = src.slice(start, src.indexOf("\nexport function BillOfQuantities", start));
  const view = editor.slice(editor.indexOf("  return (\n    <div className=\"font-pw text-pw-ink\">"));
  assert.ok(view.length > 1000, "the page content");
  assert.match(view, /<section className="pw-hero">/);
  assert.match(view, /<h1>Your starting items, specs &amp; prices<\/h1>/);
  // No fixed light colours left in the page: they're all the app's, which
  // change with dark mode. (No blue note box either: the app's teal.)
  assert.doesNotMatch(view, /bg-white|slate-|sky-|bg-\[#F4F6F9\]|bg-\[#1A2530\]/);
  assert.match(view, /bg-pw-surface rounded-2xl ring-1 ring-pw-line/);
  // Leaving by the rail unmounts the page: whatever's typed is saved then.
  assert.match(editor, /return \(\) => \{\n\s*window\.removeEventListener\("beforeunload", leaving\);\n\s*window\.removeEventListener\("pagehide", leaving\);\n\s*if \(dirty\.current\) saveRef\.current\(\);/);
});
