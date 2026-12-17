"use client";

/* ============================================================================
 * lib/device/drawings.js -- drawings kept on this device
 * ----------------------------------------------------------------------------
 * Every drawing of the account (the offline library, lib/device/library),
 * and any opened or saved here, so opening one shows it at once
 * while the latest version is checked in the background (the editor's
 * openProjectById), and so a save is on the device the moment it is made
 * (lib/device/outbox). Also the dashboard's last list, for an instant
 * dashboard.
 *
 * Kept in the "device form": exactly what the drawing would be saved as, with
 * no short-lived links. A plan with a stored copy keeps only its path (the
 * image itself is in lib/device/planCache); a plan imported in this tab and
 * not uploaded yet keeps its bytes on the device (localImage), and so does its
 * original PDF (localPdf), so a save made without signal survives closing the
 * tab. Both are kept the moment the plan is imported (keepImport), before any
 * save: the editor's backup names them, so a crash doesn't lose the plan.
 * ========================================================================== */

import { idbGet, idbPut, idbDelete, idbAll, idbUpdate } from "./idb";
import { putLocalImage, localImageState, localImageLink, markLocalImageUploaded, rememberUploadedPlan, opens } from "./planCache";

let currentUid = null;

export function setDrawingsUser(uid) { currentUid = uid || null; }
const key = (uid, id) => `${uid}/${id}`;

// blob: link -> local image key (or the promise of one, still being kept), so
// saving the same imported plan again doesn't keep its bytes twice.
const keptBlobs = new Map();
const KEEP_WAIT_MS = 10000;
const newLocalKey = () => {
  try { if (crypto?.randomUUID) return crypto.randomUUID(); } catch { /* fall through */ }
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
};

// A plan or original PDF just imported, shown from `link`: kept on this
// device now, not at the first save. Resolves to its key, or null if the
// device couldn't keep it (the first save then tries, as before).
export function keepImport(link, blob) {
  const k = newLocalKey();
  let t = null;
  const kept = Promise.race([
    putLocalImage(k, blob).then((ok) => (ok ? k : null)),
    new Promise((r) => { t = setTimeout(() => r(null), KEEP_WAIT_MS); }),
  ]).catch(() => null).then((got) => {
    clearTimeout(t);
    if (got) keptBlobs.set(link, got); else keptBlobs.delete(link);
    return got;
  });
  keptBlobs.set(link, kept);
  return kept;
}

// It has uploaded: kept under its stored path, so it's never downloaded here,
// and the copy made at the import says where it went. blob holds its own
// bytes (lib/device/planCache). In the background; never rejects.
export async function importStored(link, path, blob) {
  try {
    await rememberUploadedPlan(path, blob);
    const k = await keptBlobs.get(link);
    if (k) await markLocalImageUploaded(k, path);
  } catch (err) { console.warn("uploaded plan not kept here:", err?.message || err); }
}

// Where an import went, if it has uploaded since (from a save, with the tab it
// was imported in closed); else null.
export async function importedAs(link) {
  const k = await keptBlobs.get(link);
  return (k && (await localImageState(k))?.path) || null;
}

// A backup's plans as they are now: one uploaded since has its stored path,
// and one this device no longer has is left out. Only for telling which plans
// it holds (the editor's backups); no links are made.
export async function settledPlans(p) {
  const out = new Map(); // sheet id -> { path } or { localImage }
  for (const s of p?.sheets || []) {
    const bg = s && s.bgImage;
    if (bg?.path) { out.set(s.id, { path: bg.path }); continue; }
    const kept = bg?.localImage ? await localImageState(bg.localImage) : null;
    if (kept?.path) out.set(s.id, { path: kept.path });
    else if (kept && (await opens(kept.blob))) out.set(s.id, { localImage: bg.localImage });
  }
  return out;
}

// The editor's project, as it would be saved, with nothing that dies with
// the tab. Never rejects: a plan whose bytes can't be kept loses only its
// local link (its stored path, or inline image, is kept as normal).
export async function toDeviceForm(p) {
  if (!p) return p;
  const sheets = await Promise.all((p.sheets || []).map(async (s) => {
    const bg = s && s.bgImage;
    if (!bg) return s;
    const { src, pdfSrc, pdfUploadKey, ...rest } = bg;
    // An original PDF with a stored copy keeps its path. One this tab is
    // still storing (the editor does it in the background) is noted by its
    // link, so the outbox waits for it and saves its path (originalPdf in
    // lib/device/outbox); otherwise the save would never carry it.
    const pdfNote = !rest.pdfPath && typeof pdfSrc === "string" && pdfSrc.startsWith("blob:") ? { pdfUploadKey: pdfSrc } : {};
    if (rest.pdfPath) delete rest.localPdf;
    else if (!rest.localPdf && pdfNote.pdfUploadKey) {
      const held = await keptBlobs.get(pdfSrc); // kept at the import, a moment ago
      if (held) rest.localPdf = held;
    }
    if (rest.path) { const { localImage, uploadKey, ...stored } = rest; return { ...s, bgImage: { ...stored, ...pdfNote } }; }
    if (typeof src === "string" && src.startsWith("data:")) { const { localImage, uploadKey, ...inline } = rest; return { ...s, bgImage: { ...inline, src, ...pdfNote } }; }
    let k = rest.localImage || (typeof src === "string" && src.startsWith("blob:") ? await keptBlobs.get(src) : null);
    if (!k && typeof src === "string" && src.startsWith("blob:")) {
      try {
        const blob = await (await fetch(src)).blob();
        const candidate = newLocalKey();
        if (await putLocalImage(candidate, blob)) { k = candidate; keptBlobs.set(src, k); }
      } catch { /* the tab no longer has it */ }
    }
    if (k) {
      // Already uploaded (by the outbox, before the editor heard): its path.
      const kept = await localImageState(k);
      const { localImage, uploadKey, ...plain } = rest;
      if (kept?.path) return { ...s, bgImage: { ...plain, path: kept.path, ...pdfNote } };
      return { ...s, bgImage: { ...plain, localImage: k, uploadKey: rest.uploadKey || src, ...pdfNote } };
    }
    return { ...s, bgImage: { ...rest, ...pdfNote } };
  }));
  const { _recordId, ...data } = p;
  return { ...data, sheets };
}

// Back from the device form: plans and original PDFs kept only on this device
// get a blob: link again. Ones with a stored copy are linked by the caller
// (planCache).
export async function fromDeviceForm(data) {
  if (!data || !Array.isArray(data.sheets)) return data;
  const sheets = await Promise.all(data.sheets.map(async (sheet) => {
    const s = await withKeptPdf(sheet);
    const bg = s && s.bgImage;
    if (!bg || !bg.localImage || bg.path) return s;
    const kept = await localImageState(bg.localImage);
    if (kept?.path) {
      // Uploaded since: an ordinary stored plan now (linked by the caller).
      const { localImage, uploadKey, ...rest } = bg;
      return { ...s, bgImage: { ...rest, path: kept.path } };
    }
    const link = await localImageLink(bg.localImage);
    return link ? { ...s, bgImage: { ...bg, src: link } } : s;
  }));
  return { ...data, sheets };
}

async function withKeptPdf(s) {
  const bg = s && s.bgImage;
  if (!bg || !bg.localPdf) return s;
  const { localPdf, ...rest } = bg;
  if (rest.pdfPath) return { ...s, bgImage: rest };
  const kept = await localImageState(localPdf);
  if (kept?.path) return { ...s, bgImage: { ...rest, pdfPath: kept.path, pdfPage: rest.pdfPage || 1 } };
  const link = await localImageLink(localPdf);
  if (!link) return { ...s, bgImage: rest }; // the plan picture is shown, as before
  keptBlobs.set(link, localPdf);
  return { ...s, bgImage: { ...bg, pdfSrc: link, pdfPage: bg.pdfPage || 1 } };
}

// ---- Device copies --------------------------------------------------------

// version: the row's updated_at this copy is based on (null for a drawing
// that has never reached the server).
export async function rememberDrawing(uid, id, { name, data, version }) {
  if (!uid || !id || !data) return;
  await idbPut("drawings", { key: key(uid, id), id, name: name || "", data, version: version ?? null, savedAt: Date.now() });
}

// The offline library's write of the server's copy: only if this device
// hasn't written the drawing since `since` (a save, or an upload finishing,
// writes newer work, which must never be rolled back).
export async function keepServerCopy(uid, id, { name, data, version }, since) {
  if (!uid || !id || !data) return false;
  const r = await idbUpdate("drawings", key(uid, id), (prev) => {
    if (prev && (prev.savedAt || 0) >= since) return undefined;
    return { key: key(uid, id), id, name: name || "", data, version: version ?? null, savedAt: Date.now() };
  });
  return Boolean(r.ok && r.value);
}

export async function deviceDrawing(uid, id) {
  if (!uid || !id) return null;
  return (await idbGet("drawings", key(uid, id))) || null;
}

export const forgetDrawing = (uid, id) => (uid && id ? idbDelete("drawings", key(uid, id)) : Promise.resolve());

// Every drawing kept for the account (the offline library, lib/device/library).
export async function deviceDrawings(uid) {
  return uid ? idbAll("drawings", uid + "/") : [];
}

// ---- The dashboard list ---------------------------------------------------

export const rememberList = (uid, rows) => (uid ? idbPut("lists", { key: key(uid, "projects"), rows, savedAt: Date.now() }) : Promise.resolve(false));
export async function cachedList(uid) {
  if (!uid) return null;
  const r = await idbGet("lists", key(uid, "projects"));
  return r && Array.isArray(r.rows) ? r : null;
}

// A save that reached the database, written into the kept list too, so the
// dashboard shows it (a new drawing, a "(copy)", a new name) even before it
// next has signal. The next list from the database replaces this anyway.
export async function noteInList(uid, row) {
  const kept = await cachedList(uid);
  if (!kept || !row || !row.id) return;
  const rows = [row, ...kept.rows.filter((r) => r.id !== row.id)]
    .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
  await idbPut("lists", { ...kept, rows });
}

export { currentUid as _drawingsUid };
