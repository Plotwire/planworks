// What this device keeps in localStorage after someone signs out.
//
// Signing out removes the Supabase session itself. This clears what the app
// keeps alongside it that can identify a person or a client, so a shared
// device doesn't hand it to the next user:
//   planworks:draft:v1                 crash-recovery copy of the open drawing
//   planworks:draft:new:v1             ... and of an unsaved new drawing
//   planworks:draft:plan:v1            ... and of a drawing with a plan not saved
//                                      (all can hold client names and addresses)
//   plotwire:onboardingSkipped:<uid>   "skipped business details" flags
//   plotwire:gate:<name>:<uid>         last terms / profile / access answers
//                                      (lib/device/gates.js)
// planworks:theme (light/dark) is a device preference and is kept.
// The drawings, plan images and unsent saves kept for a weak signal are in
// IndexedDB and cleared by lib/device/session.js (clearDevice), also on sign-out.

export const BACKUP_KEYS = ["planworks:draft:v1", "planworks:draft:new:v1", "planworks:draft:plan:v1"];
const SIGN_OUT_KEYS = BACKUP_KEYS;
const SIGN_OUT_PREFIXES = ["plotwire:onboardingSkipped:", "plotwire:gate:"];

export function clearSignedOutDeviceData() {
  if (typeof window === "undefined") return;
  try {
    const ls = window.localStorage;
    const doomed = [];
    for (let i = 0; i < ls.length; i++) {
      const k = ls.key(i);
      if (k && (SIGN_OUT_KEYS.includes(k) || SIGN_OUT_PREFIXES.some((p) => k.startsWith(p)))) doomed.push(k);
    }
    // Collected first, removed after: removing while iterating shifts indexes.
    doomed.forEach((k) => ls.removeItem(k));
  } catch { /* storage unavailable -- nothing to clear */ }
}
