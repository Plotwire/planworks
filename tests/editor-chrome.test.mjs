// App consistency, round 3, batch 6: the drawing editor, Sketch and Quote
// chrome. The slim rail in the editor and Sketch; the shared toolbar, panel
// and status bar colours; the Quote window's buttons and dark mode. The sheet
// and the printed / PDF pages are not touched. Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const editor = () => read("components/ElectricalPlanTool.jsx");
const quote = () => {
  const s = read("components/SheetParts.jsx");
  const a = s.indexOf("export function BillOfQuantities(");
  return s.slice(a, s.indexOf("\nexport function ", a + 10));
};

test("the editor: the slim rail, every link through the save check", () => {
  const src = editor();
  assert.match(src, /<AppRail slim current="drawings" timesheets=\{railAccount\.timesheets\} initials=\{railAccount\.initials\} onLeave=\{leaveTo\} \/>/);
  assert.match(src, /const leaveTo = \(href\) => leaveEditor\(onNavigate \? \(\) => onNavigate\(href\) : href === "\/" \? onHome : null\);/);
  // The rail replaces the Dashboard button.
  assert.match(src, /<TopBar\n\s*meta=\{meta\}[\s\S]{0,400}onHome=\{null\}/);
  for (const page of ["app/drawing/page.jsx", "app/new/page.jsx"]) {
    assert.match(read(page), /onNavigate=\{\(href\) => router\.push\(href\)\}/, page);
  }
  // The rail's links all go through onLeave when there is one.
  const rail = read("components/shell/AppRail.jsx");
  assert.match(rail, /onClick=\{leaving\(onLeave, href\)\}/);
  assert.match(rail, /className="pw-rail-brand" aria-label="Plotwire dashboard" onClick=\{leaving\(onLeave, "\/"\)\}/);
  assert.match(rail, /e\.preventDefault\(\);\n\s*onLeave\(href\);/);
});

test("the sheet keeps its own colours and font: the editor's own frame is unchanged", () => {
  // The rail sits beside the editor's frame, whose classes and font are as
  // before, so nothing the sheet inherits changes.
  assert.match(editor(), /<div className="flex-1 min-w-0 relative">\n\s*<div className="w-full h-screen flex flex-col bg-slate-100 text-slate-900 dark:bg-\[#0E141B\] dark:text-slate-100 overflow-hidden select-none"\n\s*style=\{\{ height: "100dvh", fontFamily: "var\(--font-inter\), ui-sans-serif, system-ui, -apple-system, sans-serif" \}\}>/);
});

test("Sketch: the slim rail on its page; Back to drawing only over a drawing", () => {
  const page = read("app/sketch/page.jsx");
  assert.match(page, /<AppRail slim timesheets=\{rail\.timesheets\} initials=\{rail\.initials\} \/>/);
  assert.doesNotMatch(page, /#18222D/);
  const sketch = read("components/cad/CadSketch.jsx");
  assert.match(sketch, /\{embedded && <TbButton onClick=\{goBack\} icon=\{ChevronLeft\} label="Back to drawing"/);
  assert.doesNotMatch(editor(), /bg-\[#18222D\]/);
});

test("toolbar, panels and status bar on the app's colours; plain panel buttons", () => {
  const src = read("components/SheetParts.jsx");
  assert.match(src, /className="group\/tb relative z-30 flex items-center px-3 h-12 bg-pw-surface border-b border-pw-line whitespace-nowrap"/);
  assert.match(src, /bg-pw-brand border-b border-black\/25 shadow-sm/);
  assert.match(src, /px-4 h-7 bg-pw-surface text-pw-muted text-\[10px\]/);
  assert.match(src, /export const PANEL_BTN = "px-3 py-2 bg-pw-surface ring-1 ring-pw-line hover:ring-\[var\(--teal-600\)\]/);
  assert.doesNotMatch(src.match(/export const PANEL_BTN = "[^"]*"/)[0], /uppercase/);
});

test("the Quote window: the app's buttons, and its colours follow dark mode", () => {
  const q = quote();
  assert.match(q, /<button onClick=\{onClose\} className="pw-btn is-plain is-sm">Close<\/button>/);
  assert.match(q, /<button onClick=\{downloadCSV\} className="pw-btn is-plain is-sm">/);
  assert.equal((q.match(/className="pw-btn is-primary is-sm"/g) || []).length, 5,
    "Preview, Download PDF, the save status action, Switch to grouped quote and its confirm (quote families)");
  // No fixed light greys left but the dimmed backdrops behind the window and
  // behind the Switch to grouped quote preview over it.
  assert.deepEqual(q.match(/slate-\d+(\/\d+)?/g), ["slate-900/40", "slate-900/50"]);
  assert.doesNotMatch(q, /bg-white\b/);
  assert.doesNotMatch(read("components/QuotePreview.jsx"), /slate-|bg-white/);
});

test("the printed and PDF pages are untouched by this batch", () => {
  // The quote's pages set their own colours (inline), the plan's print sheet
  // its own font; neither uses the app's theme names.
  const pages = read("components/BoqDocPages.jsx");
  assert.doesNotMatch(pages, /pw-|var\(--pw/);
  const src = read("components/SheetParts.jsx");
  const print = src.slice(src.indexOf('<div id="print-root">'), src.indexOf('<div id="print-root">') + 6000);
  assert.ok(print.length > 1000);
  assert.doesNotMatch(print, /pw-(?!notes)|var\(--pw/);
});
