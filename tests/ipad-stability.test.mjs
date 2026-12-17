// iPad stability, round 1 (17 Dec 2026): small pictures on the dashboard, a new
// import kept on the device straight away, and stored pictures that Safari
// can't spoil (or that mend themselves). Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { safariStorage, blobLinks } from "./fixtures/safariDevice.mjs";

const ROOT = new URL("../", import.meta.url).href;
// The app's own device code, with the account (lib/db, lib/planImages) stood
// in for by globalThis.__account, below.
const ACCOUNT = {
  db: ["updateProjectRow", "insertProjectRecord", "getProjectRecord", "buildPreview", "searchFields", "symbolCount", "savedSymbolCounts"],
  planImages: ["uploadPlanImage", "signPlanImages", "dataUrlToBlob"],
};
const standIns = Object.fromEntries(Object.entries(ACCOUNT).map(([m, names]) => [m,
  "data:text/javascript," + encodeURIComponent(names.map((n) => `export const ${n} = (...a) => globalThis.__account.${n}(...a);`).join("\n"))]));
register("data:text/javascript," + encodeURIComponent(`
const ROOT = ${JSON.stringify(ROOT)}, STAND = ${JSON.stringify(standIns)};
export async function resolve(spec, ctx, next) {
  const mod = /^\\.\\.\\/(db|planImages)$/.exec(spec);
  if (mod && (ctx.parentURL || "").includes("/lib/device/")) return { url: STAND[mod[1]], shortCircuit: true };
  if (spec.startsWith("@/")) spec = ROOT + spec.slice(2);
  if ((spec.startsWith(".") || spec.startsWith(ROOT)) && !/\\.(m?js|jsx|json)$/.test(spec)) spec += ".js";
  return next(spec, ctx);
}`));

const UID = "user-1";
const device = safariStorage();
const urls = blobLinks();
globalThis.window = globalThis;
globalThis.indexedDB = device.indexedDB;
globalThis.IDBKeyRange = device.IDBKeyRange;
globalThis.addEventListener = () => {};
globalThis.document = { addEventListener() {}, visibilityState: "visible" };
globalThis.BroadcastChannel = undefined; // keeps the test run from staying open
const warn = console.warn;
console.warn = () => {};
test.after(() => { console.warn = warn; });
URL.createObjectURL = urls.create;
URL.revokeObjectURL = urls.revoke;

// The account: files by path, rows by id.
const files = new Map(), rows = new Map(), uploads = [], downloads = [];
let signal = true, version = 1;
const plan = (text, type = "image/png") => new Blob([text], { type });
globalThis.__account = {
  uploadPlanImage: async (blob) => {
    if (!signal) throw new TypeError("Failed to fetch");
    const path = `${UID}/up-${uploads.length + 1}.${/pdf/.test(blob.type) ? "pdf" : "png"}`;
    files.set(path, new Blob([await blob.arrayBuffer()], { type: blob.type }));
    uploads.push(path);
    return { path };
  },
  signPlanImages: async (paths) => new Map(signal ? paths.filter((p) => files.has(p)).map((p) => [p, `https://files.test/${p}`]) : []),
  dataUrlToBlob: (u) => plan(u),
  buildPreview: () => ({}), searchFields: () => ({}), symbolCount: () => 0, savedSymbolCounts: async () => new Map(),
  insertProjectRecord: async (name, data, { id }) => { rows.set(id, JSON.parse(JSON.stringify(data))); return { id, version: `v${++version}` }; },
  updateProjectRow: async (id, name, data) => { rows.set(id, JSON.parse(JSON.stringify(data))); return { ok: true, version: `v${++version}` }; },
  getProjectRecord: async () => null,
};
globalThis.fetch = async (url) => {
  if (url.startsWith("blob:")) { const b = await urls.read(url); return { ok: true, body: b.stream(), blob: async () => b }; }
  const path = url.replace("https://files.test/", "");
  if (!signal) throw new TypeError("Failed to fetch");
  downloads.push(path);
  const b = files.get(path);
  return b ? { ok: true, headers: new Headers({ "content-length": String(b.size) }), blob: async () => b } : { ok: false };
};

const cache = await import(ROOT + "lib/device/planCache.js");
const { idbPut, idbGet } = await import(ROOT + "lib/device/idb.js");
const drawings = await import(ROOT + "lib/device/drawings.js");
const outbox = await import(ROOT + "lib/device/outbox.js");
const thumbs = await import(ROOT + "lib/device/thumbs.js");

// A new visit to the app: nothing remembered but what the device holds.
const reload = () => { for (const set of [cache.setPlanCacheUser, drawings.setDrawingsUser, thumbs.setThumbsUser]) { set(null); set(UID); } };
const text = async (link) => (await urls.read(link)).text();
const until = async (ok, what) => { for (let i = 0; i < 400; i++) { if (await ok()) return; await new Promise((r) => setTimeout(r, 10)); } assert.fail(what); };
reload();

const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

// ---- Stored pictures ---------------------------------------------------------
test("the imitation has Safari's bug: a picture saved back over itself never opens again", async () => {
  await idbPut("images", { key: "x/bug", path: "bug", blob: plan("bug") });
  const rec = await idbGet("images", "x/bug");
  assert.equal(await cache.opens(rec.blob), true);
  await idbPut("images", { ...rec, usedAt: 1 });
  const again = await idbGet("images", "x/bug");
  assert.equal(again.blob.size, 3);
  assert.equal(await cache.opens(again.blob), false);
});

test("showing a stored plan, visit after visit, never writes it again, and it still opens", async () => {
  await cache.rememberUploadedPlan("p/kept.png", plan("kept"));
  const before = device.writes.length;
  for (let visit = 0; visit < 3; visit++) {
    reload();
    const link = (await cache.cachedPlanLinks(["p/kept.png"])).get("p/kept.png");
    assert.equal(await text(link), "kept");
    await cache.rememberUploadedPlan("p/kept.png", plan("kept")); // asked to keep it again: left alone
  }
  assert.equal(device.writes.length, before);
});

test("a spoiled picture isn't shown or counted as kept; with signal it's fetched again, once, and replaced", async () => {
  files.set("p/bad.png", plan("good again"));
  await cache.rememberUploadedPlan("p/bad.png", plan("spoiled"));
  device.spoil("images", `${UID}/p/bad.png`);
  reload();
  assert.equal((await cache.cachedPlanLinks(["p/bad.png"])).size, 0);
  assert.equal((await cache.keptFiles()).has("p/bad.png"), false);

  // No signal: left where it is.
  signal = false;
  assert.equal((await cache.planLinks(["p/bad.png"])).size, 0);
  assert.ok(await idbGet("images", `${UID}/p/bad.png`));
  signal = true;

  // A card, the editor and the offline library all asking at once: one download.
  const got = await Promise.all([cache.planLinks(["p/bad.png"]), cache.fetchPlan("p/bad.png"), cache.keepFiles(["p/bad.png"])]);
  assert.equal(await text(got[0].get("p/bad.png")), "good again");
  assert.equal(downloads.filter((p) => p === "p/bad.png").length, 1);
  reload();
  assert.equal((await cache.keptFiles()).get("p/bad.png"), 10);
  assert.equal(await text((await cache.cachedPlanLinks(["p/bad.png"])).get("p/bad.png")), "good again");
});

test("a plan that stops opening while it's on screen gets a new link, and the screens showing it are told", async () => {
  files.set("p/live.png", plan("from the account"));
  await cache.rememberUploadedPlan("p/live.png", plan("on screen"));
  reload();
  const old = (await cache.cachedPlanLinks(["p/live.png"])).get("p/live.png");
  device.spoil("images", `${UID}/p/live.png`);
  const heard = [];
  const off = cache.subscribePlanLinks((...a) => heard.push(a));
  const link = await cache.repairPlan("p/live.png");
  off();
  assert.equal(await text(link), "from the account");
  assert.deepEqual(heard, [["p/live.png", link, old]]);
  assert.equal(await cache.repairPlan("p/live.png"), link); // once is enough
  // A PDF that won't draw for another reason isn't downloaded again.
  await cache.rememberUploadedPlan("p/fine.pdf", plan("fine", "application/pdf"));
  await cache.cachedPlanLinks(["p/fine.pdf"]);
  assert.equal(await cache.repairPlan("p/fine.pdf", { deadOnly: true }), null);
  assert.equal(downloads.includes("p/fine.pdf"), false);
});

test("a cut-short or wrong download is never kept", async () => {
  const real = globalThis.fetch;
  files.set("p/short.png", plan("x"));
  for (const bad of [
    { headers: new Headers({ "content-length": "500" }), blob: async () => plan("half") },
    { headers: new Headers(), blob: async () => plan("") },
    { headers: new Headers(), blob: async () => plan("<html>", "text/html") },
  ]) {
    globalThis.fetch = async () => ({ ok: true, ...bad });
    assert.equal(await cache.fetchPlan("p/short.png"), null);
  }
  globalThis.fetch = real;
  assert.equal(await idbGet("images", `${UID}/p/short.png`), undefined);
});

test("clearing out unused plans leaves used ones, ones on screen and ones not uploaded yet", async () => {
  for (const p of ["p/used.png", "p/shown.png", "p/gone.png"]) await cache.rememberUploadedPlan(p, plan(p));
  await cache.putLocalImage("not-sent", plan("not sent"));
  reload();
  await cache.cachedPlanLinks(["p/shown.png"]);
  await cache.dropUnused(new Set(["p/used.png"]), -1000);
  const left = (p) => device.of("images").has(`${UID}/${p}`);
  assert.deepEqual(["p/used.png", "p/shown.png", "local:not-sent", "p/gone.png"].map(left), [true, true, true, false]);
});

// ---- A new import --------------------------------------------------------------
const sheetOf = (bg) => ({ meta: { projectName: "Test" }, sheets: [{ id: "s1", bgImage: bg, placed: [] }] });
// The editor's backup, as it goes into localStorage: no links, no pictures.
const asBackup = (p) => JSON.parse(JSON.stringify({ ...p, sheets: p.sheets.map((s) => { const { src, pdfSrc, ...bgImage } = s.bgImage; return { ...s, bgImage }; }) }));

test("an import is on the device before any save, and a backup naming it brings back the plan and its PDF", async () => {
  const picture = plan("the picture"), pdf = plan("the pdf", "application/pdf");
  const shown = URL.createObjectURL(picture), pdfShown = URL.createObjectURL(pdf);
  const localImage = await drawings.keepImport(shown, picture);
  const localPdf = await drawings.keepImport(pdfShown, pdf);
  assert.ok(localImage && localPdf && localImage !== localPdf);
  const backup = asBackup(sheetOf({ src: shown, pdfSrc: pdfShown, pdfPage: 1, w: 10, h: 10, localImage, localPdf }));
  assert.equal(JSON.stringify(backup).includes("blob:"), false);

  reload(); // the crash
  assert.deepEqual([...(await drawings.settledPlans(backup))], [["s1", { localImage }]]);
  const back = (await drawings.fromDeviceForm(backup)).sheets[0].bgImage;
  assert.equal(await text(back.src), "the picture");
  assert.equal(await text(back.pdfSrc), "the pdf");
  assert.equal(back.pdfPage, 1);
});

test("a save made straight after an import waits for it to be kept, and doesn't keep it twice", async () => {
  const picture = plan("quick"), shown = URL.createObjectURL(picture);
  const pdf = plan("quick pdf", "application/pdf"), pdfShown = URL.createObjectURL(pdf);
  const keeping = [drawings.keepImport(shown, picture), drawings.keepImport(pdfShown, pdf)];
  const before = device.writes.length;
  const form = await drawings.toDeviceForm(sheetOf({ src: shown, pdfSrc: pdfShown, w: 1, h: 1 }));
  const [localImage, localPdf] = await Promise.all(keeping);
  assert.equal(form.sheets[0].bgImage.localImage, localImage);
  assert.equal(form.sheets[0].bgImage.localPdf, localPdf);
  assert.ok(device.writes.length <= before + 2);
});

test("a plan on screen goes on opening once it has uploaded, and the backup then finds it by its stored path", async () => {
  const localImage = await drawings.keepImport("blob:old-tab", plan("stays up"));
  reload();
  const link = await cache.localImageLink(localImage);
  await cache.markLocalImageUploaded(localImage, "p/stays.png");
  assert.equal(await text(link), "stays up");
  assert.deepEqual([...(await drawings.settledPlans(sheetOf({ localImage, w: 1, h: 1 })))], [["s1", { path: "p/stays.png" }]]);
});

test("saved, then the tab crashed: the plan and its PDF go up from the device, and the copy kept here still opens", async () => {
  const localImage = await drawings.keepImport("blob:t1", plan("sent later"));
  const localPdf = await drawings.keepImport("blob:t2", plan("pdf sent later", "application/pdf"));
  reload();
  await outbox.startOutbox(UID);
  const data = sheetOf({ localImage, localPdf, uploadKey: "blob:t1", pdfUploadKey: "blob:t2", pdfPage: 1, w: 5, h: 5 });
  await outbox.queueSave({ id: "d1", name: "Test", data, kind: "insert" });
  await until(async () => rows.has("d1") && !(await outbox.pendingSaves(UID)).length, "the save went up");
  outbox.stopOutbox();

  // The account's row: stored paths only, nothing that means something here alone.
  const { path, pdfPath, ...rest } = rows.get("d1").sheets[0].bgImage;
  assert.deepEqual(rest, { pdfPage: 1, w: 5, h: 5 });
  assert.equal(await files.get(path).text(), "sent later");
  assert.equal(await files.get(pdfPath).text(), "pdf sent later");
  // This is what used to leave a "?" on the dashboard.
  reload();
  const links = await cache.cachedPlanLinks([path, pdfPath]);
  assert.equal(await text(links.get(path)), "sent later");
  assert.equal(await text(links.get(pdfPath)), "pdf sent later");
  assert.equal(downloads.includes(path) || downloads.includes(pdfPath), false);
});

test("an inline plan, and drawings saved before this, are saved exactly as they were", async () => {
  const inline = { src: "data:image/png;base64,AAAA", w: 1, h: 1 };
  assert.deepEqual((await drawings.toDeviceForm(sheetOf({ ...inline, localImage: "k", uploadKey: "blob:x" }))).sheets[0].bgImage, inline);
  const stored = { path: "p/a.png", pdfPath: "p/a.pdf", pdfPage: 1, w: 1, h: 1 };
  assert.deepEqual((await drawings.toDeviceForm(sheetOf({ ...stored, src: "blob:1", pdfSrc: "blob:2" }))).sheets[0].bgImage, stored);
  assert.deepEqual((await drawings.fromDeviceForm(sheetOf(stored))).sheets[0].bgImage, stored);
});

// ---- Small pictures --------------------------------------------------------------
// The browser's picture and canvas, enough to count what is opened.
let openNow = 0, mostOpen = 0, opened = [], empty = false;
globalThis.Image = class {
  set src(url) {
    urls.read(url).then((b) => b.text()).then((t) => {
      if (t.startsWith("not a picture")) { this.onerror?.(); return; }
      opened.push(t); openNow++; mostOpen = Math.max(mostOpen, openNow);
      this.naturalWidth = 4400; this.naturalHeight = 3111; this.held = true;
      setTimeout(() => this.onload?.(), 5);
    }, () => this.onerror?.());
  }
  removeAttribute() { if (this.held) { this.held = false; openNow--; } }
};
const sizes = [];
globalThis.document.createElement = () => {
  const c = { width: 0, height: 0 };
  c.getContext = () => ({ drawImage: () => sizes.push([c.width, c.height]), getImageData: () => ({ data: new Uint8Array(8).fill(empty ? 0 : 255) }) });
  c.toBlob = (done, type) => done(new Blob(["small"], { type }));
  return c;
};

test("a card's picture is small, made once, one at a time, and kept for next time", async () => {
  const paths = ["t/1.png", "t/2.png", "t/3.png"];
  for (const p of paths) await cache.rememberUploadedPlan(p, plan(p));
  reload();
  const got = await Promise.all([...paths, "t/1.png"].map((path) => thumbs.planThumb({ path, w: 4400, h: 3111 })));
  assert.equal(await text(got[0]), "small");
  assert.equal(got[3], got[0]);
  assert.equal(opened.length, 3);
  assert.equal(mostOpen, 1);
  assert.equal(openNow, 0); // every full picture let go
  for (const [w, h] of sizes) assert.ok(Math.max(w, h) <= thumbs.THUMB_MAX && w * h * 4 < 1048576);
  await until(() => paths.every((p) => device.of("lists").has(`${UID}/thumb:${p}`)), "kept");
  reload();
  opened = [];
  assert.equal(await text(await thumbs.planThumb({ path: "t/2.png" })), "small");
  assert.equal(opened.length, 0);
});

test("a stored plan that isn't a picture any more is fetched again; one that comes out empty is never kept", async () => {
  await cache.rememberUploadedPlan("t/odd.png", plan("not a picture"));
  files.set("t/odd.png", plan("a real one"));
  reload();
  assert.equal(await text(await thumbs.planThumb({ path: "t/odd.png" })), "small");
  assert.ok(downloads.includes("t/odd.png"));

  await cache.rememberUploadedPlan("t/blank.png", plan("t/blank.png"));
  empty = true; signal = false;
  assert.equal(await thumbs.planThumb({ path: "t/blank.png" }), null);
  assert.equal(device.of("lists").has(`${UID}/thumb:t/blank.png`), false);
  empty = false; signal = true;
  assert.equal(await text(await thumbs.planThumb({ path: "t/blank.png" })), "small");
});

test("small pictures of plans no drawing uses are cleared; the rest stay", async () => {
  await until(() => device.of("lists").has(`${UID}/thumb:t/blank.png`), "kept");
  reload();
  await thumbs.dropUnusedThumbs(new Set(["t/1.png"]));
  const left = [...device.of("lists").keys()].filter((k) => k.includes("/thumb:"));
  assert.deepEqual(left, [`${UID}/thumb:t/1.png`]);
});

// ---- The screens ---------------------------------------------------------------
test("the dashboard never puts a full plan picture, or a broken one, on a card", () => {
  const home = src("components/HomeScreen.jsx");
  assert.doesNotMatch(home, /planLinks|cachedPlanLinks/);
  assert.match(home, /\{img && img\.src && <image href=\{img\.src\}[^>]*opacity="0\.55"[^>]*onError=\{thumb\.onError\}\/>\}/);
  assert.match(home, /src: thumb\.link/);
  assert.match(home, /new IntersectionObserver/);
});

test("nothing puts a stored picture's record back", () => {
  for (const f of ["planCache", "drawings", "outbox", "library", "session", "thumbs"])
    assert.doesNotMatch(src(`lib/device/${f}.js`), /idbPut\("images", \{ \.\.\./);
});

test("the editor backs an import up at once, says when it isn't saved, and offers it back", () => {
  const ed = src("components/ElectricalPlanTool.jsx");
  assert.match(ed, /const localImage = await keepImport\(displayUrl, blob\);\n\s*if \(localImage\) noteKept\(\{ localImage \}\);/);
  assert.match(ed, /backupNowRef\.current\(\);\n\s*\};\n\s*const keeping/);
  assert.equal(ed.split("planUnsaved: planUnsaved()").length, 3); // both places a backup is written
  assert.match(ed, /if \(initial && \(!offer \|\| offer\.fromUnsaved\)\) offerImportedPlan/);
  // A backup on offer is never put into a newer version of the drawing.
  assert.match(ed, /r\.kind === "restore" && r\.projectId === id \? \(onOpenAsNew \? \{ \.\.\.r, kind: "new"/);
  // This device no longer has the plan: the rest opens and saves without it.
  assert.match(ed, /out = withoutLostPlans\(await fromDeviceForm\(p\)\)/);
  // Saved: the backup stops saying the plan isn't.
  assert.match(ed, /if \(hadPlan && !planUnsaved\(\)\) backupNowRef\.current\(\);/);
});

test("opening another drawing first doesn't lose the backup of one with a plan never saved", () => {
  // The editor's own four functions, run against a pretend localStorage.
  const ed = src("components/ElectricalPlanTool.jsx");
  const part = ed.slice(ed.indexOf("const DRAFT_KEY ="), ed.indexOf("// The backup of an unsaved new drawing, if this device has one."));
  const kept = new Map();
  const window = { localStorage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) } };
  const { readSavedDraft, writeSavedDraft } = new Function("window", part + "; return { readSavedDraft, writeSavedDraft };")(window);
  const of = (projectId, planUnsaved, note) => ({ projectId, planUnsaved, project: { note } });
  writeSavedDraft(of("A", true, "A with its new plan"));
  writeSavedDraft(of("B", false, "B"));
  writeSavedDraft(of("B", false, "B again"));
  writeSavedDraft(of("C", false, "C"));
  assert.equal(readSavedDraft("A").project.note, "A with its new plan");
  assert.equal(readSavedDraft("C").project.note, "C");
  assert.equal(readSavedDraft("B"), null);       // nothing unsaved in it: as before
  writeSavedDraft(of("A", false, "A saved"));     // dealt with: not offered twice
  writeSavedDraft(of("B", false, "B"));
  assert.equal(readSavedDraft("A"), null);
});
