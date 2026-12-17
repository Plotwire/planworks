"use client";

/* ============================================================================
 * lib/device/planCache.js -- plan images kept on this device
 * ----------------------------------------------------------------------------
 * A plan image is shown from a signed link that changes every time it is
 * minted, so the browser could never reuse one it had already downloaded:
 * every dashboard visit and every open fetched every plan again. Here each
 * image is kept on the device by its STORAGE PATH (which never changes for a
 * given file), and shown from a local blob: link. The network is used once
 * per image per device: one call to sign the paths not kept yet, then one
 * download each.
 *
 * Images live in IndexedDB (lib/device/idb), keyed "<uid>/<path>". The
 * offline library (lib/device/library) keeps one of every plan image and
 * original PDF the account's drawings use, and drops the ones no drawing
 * uses any more (dropUnused). Signing out clears them (lib/device/session).
 *
 * A KEPT PICTURE IS WRITTEN ONCE. Safari keeps its bytes in a file of its
 * own, and loses that file when the record is saved again with the picture
 * just read from it (WebKit bugs 235687 and 240216): the record is still
 * there, at the right size, but the picture never opens again. So:
 *   - a record is never written back, not even to note that it was used;
 *   - a picture going into another record goes as its own bytes (ownCopy);
 *   - a copy is tried before it's relied on (opens). One that won't open
 *     counts as not kept: it's fetched from the account again and replaced,
 *     here or by the offline library. Nothing is removed until then.
 * ========================================================================== */

import { idbGet, idbPut, idbAll, idbDelete } from "./idb";
import { signPlanImages } from "../planImages";

const DOWNLOAD_TIMEOUT_MS = 60000;
const LARGE_DOWNLOAD_TIMEOUT_MS = 5 * 60000; // an original PDF on a weak signal
const SIGN_BATCH = 8;                         // signed links last a while, not for ever
const READ_TIMEOUT_MS = 8000;

// path -> blob: link for this page. One link per image, so every screen that
// shows a plan shares it. Revoked on sign-out.
const links = new Map();
let currentUid = null;

const key = (uid, path) => `${uid}/${path}`;

export function setPlanCacheUser(uid) {
  if (uid === currentUid) return;
  currentUid = uid || null;
  forgetPlanLinks();
}

export function forgetPlanLinks() {
  for (const url of links.values()) { try { URL.revokeObjectURL(url); } catch { /* gone */ } }
  links.clear();
  repairs.clear();
}

function linkFor(path, blob) {
  if (links.has(path)) return links.get(path);
  const url = URL.createObjectURL(blob);
  links.set(path, url);
  return url;
}

// ---- Pictures that open -----------------------------------------------------

// Can this file still be read? Only its first bytes are.
export async function opens(blob) {
  if (!blob || !blob.size) return false;
  if (typeof blob.arrayBuffer !== "function") return true; // can't ask: as before
  let t = null;
  try {
    const bytes = await Promise.race([
      blob.slice(0, 16).arrayBuffer(),
      new Promise((r) => { t = setTimeout(() => r(null), READ_TIMEOUT_MS); }),
    ]);
    return Boolean(bytes && bytes.byteLength);
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
}

// The same file holding its own bytes, so it no longer leans on the record it
// was read from. Rejects if it can't be read.
export async function ownCopy(blob) {
  return new Blob([await blob.arrayBuffer()], { type: blob.type });
}

// What this device keeps at a path, if it opens; else null.
async function keptRecord(path) {
  let rec = null;
  for (let i = 0; i < 2; i++) {
    rec = await idbGet("images", key(currentUid, path));
    if (!rec || !rec.blob) return null;
    if (await opens(rec.blob)) return rec;
  }
  console.warn("a plan kept on this device won't open; it will be fetched again");
  return null;
}

// Keep a file. One already kept that opens is left as it is (links to it are
// in use), unless it's being replaced. blob holds its own bytes: downloaded,
// made here, or an ownCopy.
async function storeImage(path, blob, { replace = false, forUid = currentUid } = {}) {
  if (!currentUid || forUid !== currentUid || !blob) return false;
  if (!replace && (await keptRecord(path))) return true;
  const rec = { key: key(forUid, path), path, blob, size: blob.size || 0, usedAt: Date.now() };
  if (await idbPut("images", rec)) return true;
  // Safari can refuse to write over a record whose file it has lost. Only
  // such a record is cleared first: never one that opens.
  const old = await idbGet("images", rec.key);
  if (!old || (await opens(old.blob))) return false;
  await idbDelete("images", rec.key);
  return idbPut("images", rec);
}

// The blob: link for each path already on this device (no network).
export async function cachedPlanLinks(paths) {
  const out = new Map();
  if (!currentUid) return out;
  const want = [...new Set((paths || []).filter(Boolean))];
  await Promise.all(want.map(async (path) => {
    if (links.has(path)) { out.set(path, links.get(path)); return; }
    const rec = await keptRecord(path);
    if (rec) out.set(path, linkFor(path, rec.blob));
  }));
  return out;
}

// ---- Downloading --------------------------------------------------------------

async function download(url, timeoutMs = DOWNLOAD_TIMEOUT_MS) {
  const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const t = ctl ? setTimeout(() => ctl.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, ctl ? { signal: ctl.signal } : undefined);
    if (!res.ok) return null;
    const blob = await res.blob();
    // Cut short, or a page instead of the file: not kept.
    const full = res.headers?.get?.("content-encoding") ? 0 : Number(res.headers?.get?.("content-length") || 0);
    if (!blob.size || blob.size < full || /text\/html|application\/json/i.test(blob.type)) return null;
    return blob;
  } catch {
    return null;
  } finally {
    if (t) clearTimeout(t);
  }
}
const timeoutFor = (path) => (/\.pdf$/i.test(path) ? LARGE_DOWNLOAD_TIMEOUT_MS : DOWNLOAD_TIMEOUT_MS);

// Signed links, or none: a request that hangs on a weak signal holds nothing up.
function signed(paths) {
  let t = null;
  return Promise.race([
    signPlanImages(paths),
    new Promise((r) => { t = setTimeout(() => r(new Map()), DOWNLOAD_TIMEOUT_MS); }),
  ]).finally(() => clearTimeout(t));
}

// Download one file and keep it. Asked for twice at once (a card and the
// offline library), it's downloaded once. Resolves to the file, or null.
const fetching = new Map();
function fetchFile(path, url, { replace = false } = {}) {
  const me = currentUid, k = key(me, path);
  if (!fetching.has(k)) {
    fetching.set(k, (async () => {
      const blob = await download(url, timeoutFor(path));
      if (!blob || currentUid !== me) return null;
      await storeImage(path, blob, { replace, forUid: me });
      return blob;
    })().finally(() => fetching.delete(k)));
  }
  return fetching.get(k);
}

// The file itself, from this device if it's kept and opens; else null.
export async function keptPlan(path) {
  return currentUid && path ? (await keptRecord(path))?.blob || null : null;
}
// The file itself, from the account, and kept. Null with no signal.
export async function fetchPlan(path, opts) {
  if (!currentUid || !path) return null;
  const url = (await signed([path])).get(path);
  return url ? fetchFile(path, url, opts) : null;
}

// Links for every path: from the device where kept, otherwise signed and
// downloaded once (in the background of whoever asks), then kept. A path that
// can't be fetched (no signal) is simply missing from the result; ask again
// later. onEach(path, link) is told about each image as it arrives, so a
// screen can show them one by one.
export async function planLinks(paths, { onEach } = {}) {
  const out = await cachedPlanLinks(paths);
  for (const [p, l] of out) onEach?.(p, l);
  const missing = [...new Set((paths || []).filter((p) => p && !out.has(p)))];
  if (!missing.length || !currentUid) return out;
  const urls = await signed(missing);
  // Two at a time: on a weak signal, the first plans arrive sooner.
  let next = 0;
  const worker = async () => {
    while (next < missing.length) {
      const path = missing[next++];
      const url = urls.get(path);
      if (!url) continue;
      const blob = await fetchFile(path, url);
      if (!blob) continue;
      const link = linkFor(path, blob);
      out.set(path, link);
      onEach?.(path, link);
    }
  };
  await Promise.all([worker(), worker()]);
  return out;
}

// ---- A plan that won't show -----------------------------------------------------

// Told when a plan's link has been replaced: (path, new link, old link).
const listeners = new Set();
export function subscribePlanLinks(fn) { listeners.add(fn); return () => listeners.delete(fn); }

async function linkOpens(url) {
  try {
    const res = await fetch(url);
    const reader = res.body?.getReader?.();
    if (!reader) return res.ok;
    const { value } = await reader.read();
    reader.cancel().catch(() => {});
    return Boolean(value && value.length);
  } catch { return false; }
}

// A plan on screen wouldn't load. Its link is made again from this device's
// copy if only the link went; otherwise the file is fetched from the account
// and replaces the copy. Once per file per page once it has worked; with no
// signal it can be asked for again. deadOnly: do nothing if the link can be
// read (a PDF that wouldn't draw for some other reason).
// Resolves to the new link, or null.
const repairs = new Map();
export function repairPlan(path, { deadOnly = false } = {}) {
  if (!currentUid || !path) return Promise.resolve(null);
  if (repairs.has(path)) return repairs.get(path);
  const me = currentUid;
  const mending = (async () => {
    const old = links.get(path) || null;
    const reads = old ? await linkOpens(old) : false;
    if (deadOnly && (!old || reads)) return null;
    let blob = old && !reads ? await keptPlan(path) : null;
    if (!blob) blob = await fetchPlan(path, { replace: true });
    if (!blob || currentUid !== me) return null;
    links.delete(path);
    const link = linkFor(path, blob);
    for (const fn of listeners) { try { fn(path, link, old); } catch (e) { console.warn("plan link listener:", e); } }
    if (old) { try { URL.revokeObjectURL(old); } catch { /* gone */ } }
    return link;
  })().catch(() => null);
  repairs.set(path, mending);
  mending.then((link) => { if (!link && repairs.get(path) === mending) repairs.delete(path); });
  return mending;
}

// ---- The offline library (lib/device/library) ----------------------------

// What this device keeps for the account: path -> size (bytes). Only files
// that open count, so one gone bad is fetched again and never called kept.
// Only the first few bytes of each are read.
export async function keptFiles() {
  const out = new Map();
  if (!currentUid) return out;
  for (const r of await idbAll("images", currentUid + "/")) {
    if (r.uploadedAs || !r.path || r.path.startsWith("local:")) continue;
    if (await opens(r.blob)) out.set(r.path, r.size || 0);
  }
  return out;
}

// Bytes of plan files kept, the local-only ones (not uploaded yet) included.
export async function keptBytes() {
  if (!currentUid) return 0;
  let n = 0;
  for (const r of await idbAll("images", currentUid + "/")) n += r.size || 0;
  return n;
}

// Download each path not kept yet, one at a time, and keep it. Stops early
// when shouldStop() says so (no signal, signed out, storage nearly full).
// Resolves to the number kept.
export async function keepFiles(paths, { shouldStop } = {}) {
  if (!currentUid) return 0;
  const have = await keptFiles();
  const missing = [...new Set((paths || []).filter((p) => p && !have.has(p)))];
  let kept = 0;
  for (let i = 0; i < missing.length; i += SIGN_BATCH) {
    if (shouldStop && (await shouldStop())) break;
    const batch = missing.slice(i, i + SIGN_BATCH);
    const urls = await signed(batch);
    for (const path of batch) {
      if (shouldStop && (await shouldStop())) return kept;
      const url = urls.get(path);
      if (url && (await fetchFile(path, url))) kept++;
    }
  }
  return kept;
}

// Drop kept files no drawing uses any more (deleted drawings, replaced
// plans). Never a local-only plan, never one shown since this page opened,
// and never one kept in the last graceMs: a plan just imported is kept
// before the drawing using it is saved.
export async function dropUnused(used, graceMs = 24 * 3600 * 1000) {
  if (!currentUid) return 0;
  const before = Date.now() - graceMs;
  let n = 0;
  for (const r of await idbAll("images", currentUid + "/")) {
    if (r.pinned || !r.path || used.has(r.path) || links.has(r.path) || (r.usedAt || 0) > before) continue;
    await idbDelete("images", r.key);
    n++;
  }
  return n;
}

// A plan this device has just uploaded: keep it, so it is never downloaded.
// blob holds its own bytes (see the top).
export async function rememberUploadedPlan(path, blob) {
  if (!path || !blob) return;
  await storeImage(path, blob);
}

// Images kept for local-only plans (not uploaded yet), by a key of their own.
// Once one is uploaded its bytes move to the cache above (by path) and its
// own record keeps only that path, so a save still naming it -- from an
// editor that hasn't heard yet -- finds the stored plan instead of nothing.
const localKeyOf = (localKey) => key(currentUid, "local:" + localKey);

export async function putLocalImage(localKey, blob) {
  if (!currentUid || !localKey || !blob) return false;
  return idbPut("images", { key: localKeyOf(localKey), path: "local:" + localKey, blob, size: blob.size || 0, usedAt: Date.now(), pinned: true });
}

// { blob } (not uploaded yet), { path } (uploaded), or null (not on this device).
export async function localImageState(localKey) {
  if (!currentUid || !localKey) return null;
  const rec = await idbGet("images", localKeyOf(localKey));
  if (rec?.uploadedAs) return { path: rec.uploadedAs };
  return rec?.blob ? { blob: rec.blob } : null;
}

export async function markLocalImageUploaded(localKey, path) {
  if (!currentUid || !localKey || !path) return false;
  return idbPut("images", { key: localKeyOf(localKey), path: "local:" + localKey, uploadedAs: path, size: 0, usedAt: Date.now(), pinned: true });
}

// Its link holds its own bytes: the record is replaced once the plan is
// uploaded, and the plan may still be on screen then.
export async function localImageLink(localKey) {
  const id = "local:" + localKey;
  if (links.has(id)) return links.get(id);
  const blob = (await localImageState(localKey))?.blob;
  if (!blob) return null;
  try { return linkFor(id, await ownCopy(blob)); } catch { return null; }
}
