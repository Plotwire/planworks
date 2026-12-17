"use client";

/* ============================================================================
 * lib/device/thumbs.js -- the small plan pictures on the dashboard's cards
 * ----------------------------------------------------------------------------
 * A card shows its plan about 140 px wide, but the stored picture is up to
 * 8192 px across: opened, 16 MB (an A3 imported on an iPad) to 180 MB (an A0
 * imported on a computer). With every card opening its own, a dashboard of
 * 18 drawings could ask an iPad for more memory than Safari allows a page.
 *
 * So each plan gets a small picture, made once on this device from the stored
 * one and kept (under 1 MB opened). They are made one at a time, only for
 * cards on or near the screen, and the full picture is let go straight after.
 *
 * Kept in IndexedDB's "lists" store under "<uid>/thumb:<plan path>", as plain
 * bytes (see lib/device/planCache for why not a file). A plan's path never
 * changes, so neither does its small picture; a new plan has a new path. They
 * can always be made again: nothing is lost with one. Cleared on sign-out
 * (lib/device/session), never sent anywhere.
 * ========================================================================== */

import { idbGet, idbPut, idbDelete, idbKeys } from "./idb";
import { keptPlan, fetchPlan } from "./planCache";
import { dataUrlToBlob } from "../planImages";

// The longest side. A card's plan is at most about 141 x 132 px on screen, so
// this is sharp on a 3x display.
export const THUMB_MAX = 480;
const LOAD_TIMEOUT_MS = 30000;

let uid = null;
const links = new Map();   // plan id -> blob: link of its small picture
const making = new Map();  // plan id -> Promise<link | null>
const replaced = new Set(); // plans already fetched again this page

export function setThumbsUser(userId) {
  if ((userId || null) === uid) return;
  uid = userId || null;
  for (const url of links.values()) { try { URL.revokeObjectURL(url); } catch { /* gone */ } }
  links.clear();
  making.clear();
  replaced.clear();
}

const PREFIX = "thumb:";
const storeKey = (id) => `${uid}/${PREFIX}${id}`;

// What a plan's small picture is kept under: the plan's stored path, or for
// an old drawing whose plan is still inside it, a fingerprint of that.
export function thumbId(bg) {
  if (!bg) return null;
  if (bg.path) return bg.path;
  const src = typeof bg.src === "string" && bg.src.startsWith("data:") ? bg.src : null;
  if (!src) return null;
  let h = 0x811c9dc5;
  const step = Math.max(1, Math.floor(src.length / 4000));
  for (let i = 0; i < src.length; i += step) h = Math.imul(h ^ src.charCodeAt(i), 16777619);
  return `inline:${src.length.toString(36)}-${(h >>> 0).toString(36)}`;
}

// The link, if this page already has it.
export const readyThumb = (id) => (id && links.get(id)) || null;

function linkOf(id, bytes, type) {
  if (!links.has(id)) links.set(id, URL.createObjectURL(new Blob([bytes], { type })));
  return links.get(id);
}

// A few jobs at a time, the newest asked for first: what's on screen now
// doesn't wait for cards already scrolled past.
function pool(limit) {
  const waiting = [];
  let running = 0;
  const next = () => {
    while (running < limit && waiting.length) {
      const { job, done } = waiting.pop();
      running++;
      Promise.resolve().then(job).then(done, () => done(null)).finally(() => { running--; next(); });
    }
  };
  return (job) => new Promise((done) => { waiting.push({ job, done }); next(); });
}
const oneAtATime = pool(1);   // full pictures opened to be made small
const downloads = pool(2);

// The small picture for a plan ({ path } or an old inline { src }), as a
// blob: link: from this page, this device, or made now. Null if the plan
// isn't on this device and can't be fetched (no signal), or won't open.
export function planThumb(bg) {
  const id = thumbId(bg);
  if (!uid || !id) return Promise.resolve(null);
  if (links.has(id)) return Promise.resolve(links.get(id));
  if (!making.has(id)) {
    const p = make(bg, id, uid).catch(() => null).finally(() => { if (making.get(id) === p) making.delete(id); });
    making.set(id, p);
  }
  return making.get(id);
}

async function make(bg, id, me) {
  const kept = await idbGet("lists", storeKey(id));
  if (uid !== me) return null;
  if (kept?.bytes?.byteLength) return linkOf(id, kept.bytes, kept.type);

  let full = bg.path ? await keptPlan(bg.path) : dataUrlToBlob(bg.src);
  if (!full && bg.path) full = await downloads(() => fetchPlan(bg.path));
  if (!full || uid !== me) return null;
  let small = await oneAtATime(() => shrink(full));
  if (!small && bg.path && !replaced.has(id)) {
    // It reads but isn't a picture that opens: the account's copy instead.
    full = await downloads(() => fetchPlan(bg.path, { replace: true }));
    if (full) { replaced.add(id); small = await oneAtATime(() => shrink(full)); }
  }
  if (!small || uid !== me) return null;
  if (small.keep) idbPut("lists", { key: storeKey(id), bytes: small.bytes, type: small.type, savedAt: Date.now() });
  return linkOf(id, small.bytes, small.type);
}

// One picture made small. Everything the full one took is let go before the
// next is opened. Rejects if it won't open.
async function shrink(blob) {
  // Drawn, not made of pixels: small already.
  if (/svg/i.test(blob.type)) return { bytes: await blob.arrayBuffer(), type: blob.type, keep: false };
  const url = URL.createObjectURL(blob);
  const img = new Image();
  const canvas = document.createElement("canvas");
  let t = null;
  try {
    await new Promise((res, rej) => {
      t = setTimeout(() => rej(new Error("the plan picture took too long to open")), LOAD_TIMEOUT_MS);
      img.onload = () => res();
      img.onerror = () => rej(new Error("the plan picture won't open"));
      img.src = url;
    });
    const w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) throw new Error("the plan picture has no size");
    const k = Math.min(1, THUMB_MAX / Math.max(w, h));
    canvas.width = Math.max(1, Math.round(w * k));
    canvas.height = Math.max(1, Math.round(h * k));
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    // Short of memory, Safari can draw nothing and not say so: never kept.
    const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let drawn = false;
    for (let i = 3; i < px.length && !drawn; i += 4) drawn = px[i] !== 0;
    if (!drawn) throw new Error("the plan picture came out empty");
    // PNG keeps a see-through plan see-through, as the card showed it.
    const type = /jpe?g/i.test(blob.type) ? "image/jpeg" : "image/png";
    const small = await new Promise((r) => canvas.toBlob(r, type, 0.85));
    if (!small) throw new Error("the small picture couldn't be made");
    return { bytes: await small.arrayBuffer(), type, keep: true };
  } finally {
    clearTimeout(t);
    img.onload = img.onerror = null;
    img.removeAttribute("src");
    URL.revokeObjectURL(url);
    canvas.width = canvas.height = 0;
  }
}

// A card couldn't show its small picture: forgotten, so it's made again.
export async function forgetThumb(id) {
  if (!uid || !id) return;
  const url = links.get(id);
  links.delete(id);
  if (url) { try { URL.revokeObjectURL(url); } catch { /* gone */ } }
  await idbDelete("lists", storeKey(id));
}

// Small pictures of plans no drawing uses any more (lib/device/library).
export async function dropUnusedThumbs(used) {
  if (!uid) return;
  const start = `${uid}/${PREFIX}`;
  for (const k of await idbKeys("lists", start)) {
    const id = k.slice(start.length);
    if (id.startsWith("inline:") || used.has(id) || links.has(id)) continue;
    await idbDelete("lists", k);
  }
}
