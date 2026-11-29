// App consistency, round 2, batch 5: the Work Planner's new look -- job
// cards like the timesheet entries (teal bar, the person's colour as a dot,
// the app's tags), navy day headers with the date in teal, the app's tabs
// and buttons, the tray as an app card, and a wider share picture.
// Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const ui = () => read("components/planner/ui.jsx");
const planner = () => read("components/WorkPlanner.jsx");

test("a job card: teal bar (red when Important), the person's colour as a dot", () => {
  const src = ui();
  assert.match(src, /const bar = imp \? RED : P\.accent2;/);
  assert.match(src, /borderColor: \[[^\]]*, bar\]\.join\(" "\)/);
  assert.match(src, /borderRadius: 10, padding: "9px 10px 10px 11px"/);
  // The dot by the time, in the person's colour.
  assert.match(src, /width: 9, height: 9, borderRadius: "50%", background: c\.color/);
  // The site as a heading, bigger than before.
  assert.match(src, /fontFamily: SEMI, fontWeight: 600, fontSize: 15,/);
});

test("statuses and flags are the app's tags (never teal)", () => {
  const src = ui();
  assert.match(src, /const STATUS_TONE = \{ booked: "", done: " is-green", cancelled: " is-red" \};/);
  assert.match(src, /<span className=\{"pw-tag" \+ \(STATUS_TONE\[k\] \|\| ""\)\}>/);
  assert.match(src, /<span className="pw-tag is-amber"[^>]*>\{"⚠ Double-booked"\}<\/span>/);
  assert.match(src, /<span className="pw-tag is-red">\{"Important"\}<\/span>/);
  assert.match(src, /<span className="pw-tag">\{"Day " \+ seg\.i \+ " of " \+ seg\.n\}<\/span>/);
  // The key under the board uses the same tags.
  const key = planner();
  assert.match(key, /\{\["booked", "done", "cancelled"\]\.map\(\(k\) => <Pill key=\{k\} k=\{k\} \/>\)\}/);
  assert.match(key, /<span className="pw-tag is-red">\{"Important"\}<\/span>/);
  assert.doesNotMatch(src, /is-teal/);
});

test("navy day headers: the day in white, the date in teal, today picked out", () => {
  const src = planner();
  assert.match(src, /fontFamily: "var\(--font-jetbrains-mono\), monospace", fontSize: 11\.5, color: P\.accent, marginTop: 3, letterSpacing: "\.02em" \}\}>\{d\.date\}/);
  assert.match(src, /background: d\.isToday \? "rgba\(63,183,201,\.24\)"/);
  assert.match(src, /boxShadow: d\.isToday \? "inset 0 -3px 0 " \+ P\.accent : "none"/);
  // People's names with a round colour dot.
  assert.match(src, /width: 10, height: 10, borderRadius: "50%", background: c\.color, flex: "none" \}\} \/>\n\s*<span style=\{\{ fontFamily: SEMI, fontWeight: 600, fontSize: 15, lineHeight: 1\.2/);
});

test("the app's tabs and buttons; the tray and the board as app cards", () => {
  const src = planner();
  assert.match(src, /const tabStyle = \(on, hot\) => \(\{[^}]*background: on \? "var\(--action\)"/);
  assert.match(src, /data-week-tab=\{w\} onClick=\{\(\) => setWeek\(w\)\} aria-pressed=\{active\} style=\{tabStyle\(active, hot\)\}/);
  assert.match(src, /data-day-tab=\{i\} onClick=\{\(\) => setDay\(i\)\} aria-pressed=\{on\} style=\{tabStyle\(on, hot\)\}/);
  assert.match(src, /onClick=\{openShare\} className="pw-btn is-primary wp-share"/);
  assert.match(src, /onClick=\{exportImage\} className="pw-btn is-primary wp-share"/);
  assert.match(src, /\.wp-seg button\[aria-pressed="true"\]\{background:var\(--action\);color:var\(--action-ink\)\}/);
  assert.match(src, /<aside className="wp-tray" data-drop-tray[^>]*width: 272,[^>]*borderRadius: 16,/);
  assert.match(src, /<span style=\{\{ fontFamily: SEMI, fontWeight: 600, fontSize: 16 \}\}>Unscheduled<\/span>/);
});

test("the share picture is wider, for the wider days", () => {
  const src = planner();
  assert.match(src, /windowWidth: 1500,/);
  assert.match(src, /\.wp-shot\{position:absolute !important;left:0 !important;top:0 !important;width:1400px !important;/);
  // Still widened to fit when the board is wider still.
  assert.match(src, /if \(grid && grid\.scrollWidth > grid\.clientWidth\) el\.style\.setProperty\("width"/);
});
