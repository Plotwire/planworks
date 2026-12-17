"use client";

import React, { useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo } from "react";
import {
  Upload, Trash2, Save, FolderOpen, Download, Undo2, Redo2,
  MousePointer2, Cable, RotateCw, ZoomIn, ZoomOut, Maximize2,
  Palette, Ruler, Hand, Sparkles, Type, Printer, Settings,
  ChevronRight, X, FileText, Eye, EyeOff, Layers, FlipHorizontal2, Check, AirVent, MessageSquareDashed, Pentagon,
} from "lucide-react";
import { isZone, zonePoints, zoneCorners, newZone, nextZoneStyle, nextZoneName, moveZone, moveZoneCorner, addZoneCorner, removeZoneCorner, zoneSideMiddles, setZoneName, setZoneColour, setZonePattern, setZoneOpacity, setZoneLegend, zoneColour, zoneOpacity, zonePattern, ZONE_COLOURS, ZONE_PATTERNS, ZONE } from "@/lib/zones";
import { ZoneSwatch } from "@/components/ZoneMark";
import { isCallout, newCallout, moveCalloutBox, moveCalloutTip, resizeCallout, setCalloutText, setCalloutColour, CALLOUT_COLOURS, DEFAULT_CALLOUT_COLOUR, CALLOUT } from "@/lib/callouts";
import { snapLine, lineOk, mirrorCopies, inBox } from "@/lib/planMirror";
import { listProjects, getProjectData, getProjectRecord, deleteProjectRow, unreferencedPlanPaths } from "@/lib/db";
import { defaultDrawingName } from "@/lib/drawingName";
import { uploadPlanImage, signPlanImages, deletePlanImages, blobToDataUrl } from "@/lib/planImages";
import { looksLikePdf, loadPdfPage, renderPdfPage, cropBoxOf, cropPicture } from "@/lib/pdfPlan";
import CropDialog from "@/components/CropDialog";
import { cropMmOf, planMapping, remapToPlan, hasWork, hasTrueScale, validRect, workMarks, cutBy, cutMessage, symbolScaleFor } from "@/lib/planCrop";
import {
  SYMBOLS, SYMBOL_META, CATEGORY_COLOURS, VIEWBOX,
  findSymbol, findCategory, resolveColours,
} from "@/lib/symbols.jsx";
import { findFurniture, furnitureScale, FURNITURE_VIEWBOX, FURNITURE_COLOUR } from "@/lib/furniture.jsx";
import {
  TopBar, Palette as PalettePanel, Workspace, Inspector,
  FloatingToolbar, ZoomControls, WallTypeChooser, StatusBar, StatusCount, CollapsedPanel, MetaEditor, PrintPreview, BillOfQuantities,
  ProjectManager, SheetTabs, TitleBlockEditor, NotesEditor,
  ProjectTitleBlockContext, legendItemsFor,
} from "@/components/SheetParts";
import { isLabelledShape, cleanShapeName, cleanShapeText } from "@/lib/labelledShapes";
import { useApp } from "@/components/AppShell";
import { withLine, withEnd, lineFromNodes, linesAfterDelete, lineNodes, lineType, symbolGap, squareSnap, DUCT_FLOWS } from "@/lib/lineTypes";
import { FLOOR_LINK_UP, FLOOR_LINK_DOWN, floorLinkPartner } from "@/lib/symbolDrafts/marks";
import { openSketch } from "@/lib/device/sketches";
import { SHEET, DRAW } from "@/lib/cad/sheet";
import { applyPlanToSheet, scaleLabel, outsideNote, PLAN_PX } from "@/lib/cad/planScale";
import { DEFAULT_TITLEBLOCK } from "@/lib/titleBlock";
import { normaliseWireStrength, wireStrengthField } from "@/lib/wireStrength";
import { presetsSnapshot } from "@/lib/boqTemplate";
import { useTryUsage, useTryPrompt, TryPill, TryPrompt, LOCKED, drawingSymbolCount, refusedPrompt } from "@/components/TryMode";
import { ShortcutsCard, StatusHint, TOUCH } from "@/components/Shortcuts";
import dynamic from "next/dynamic";
const CadSketchPanel = dynamic(() => import("@/components/cad/CadSketch"), { ssr: false });
import { NeedsSignalBoundary } from "@/components/NeedsSignal";
import { useEditor } from "@/store/editorStore";
import { toDeviceForm, fromDeviceForm, deviceDrawing, rememberDrawing, forgetDrawing, keepImport, importStored, importedAs, settledPlans } from "@/lib/device/drawings";
import { planLinks, cachedPlanLinks, subscribePlanLinks } from "@/lib/device/planCache";
import { queueSave, subscribeOutbox, outboxStatus, outboxReason, holdSync, releaseSync, discardSave, forgetSaves, pendingSaves, newDrawingId, syncNow } from "@/lib/device/outbox";
import { warmUpOffline } from "@/lib/device/warmUp";
import { registerPlanUpload } from "@/lib/device/uploads";
import { SyncStatus, syncView, fetchPlanFile } from "@/components/SheetParts";
import { hasSignal, subscribeSignal, noteServer, looksLikeNoSignal } from "@/lib/device/connection";
import AppRail from "@/components/shell/AppRail";
import { useRailAccount } from "@/components/shell/AppFrame";

/* ============================================================================
 * PLOTWIRE — Drawing production tool
 *
 * Sheet-based architecture: the workspace IS an A3 landscape drawing sheet.
 * The sheet contains:
 *   - Title block (project name, plot, sheet, scale, date, revision)
 *   - Legend column (auto-generated from symbols actually placed)
 *   - Notes panel (free-text MEP notes)
 *   - Drawing area (imported floor plan + symbols + annotations)
 *
 * Print/export uses the browser's native print-to-PDF for full fidelity.
 * ========================================================================= */

// Sheet dimensions — A3 landscape at 96 DPI (web standard) — and the drawing
// area (DRAW): lib/cad/sheet, shared with components/SheetParts.jsx and the
// sketch's true-scale plan export (lib/cad/planScale).

const ZOOM_MIN = 0.1;
const ZOOM_MAX = 5;
const ZOOM_WHEEL_SPEED = 0.0015;

// A new drawing's scale: not to scale. An imported plan is fitted to the
// sheet, so no 1:n holds for it unless the user knows one and types it; the
// Floor Plan tool sets its own, which is true (lib/cad/planScale).
const NEW_DRAWING_SCALE = "NTS";
// The scale every new drawing used to start with, so it is saved in nearly
// every older drawing whether or not anyone chose it.
const OLD_DEFAULT_SCALE = "1:50 @ A3";

// A drawing's scale as it shows when opened. One the user typed, or the Floor
// Plan tool calculated, or a PDF plan's true scale (lib/planCrop), is kept. One nobody chose -- none, blank, or the old
// default with no Floor Plan sheet drawn at 1:50 -- shows NTS. (A "1:50 @ A3"
// someone typed can't be told from the old default, so it shows NTS too.)
function shownScale(p) {
  const s = p?.meta?.scale;
  if (typeof s !== "string" || !s.trim()) return NEW_DRAWING_SCALE;
  if (s.trim() !== OLD_DEFAULT_SCALE) return s;
  const placedAt = (bg) => bg?.planScale || (hasTrueScale(bg) ? bg.sheetScale : null);
  const calculated = (p.sheets || []).some((sh) => placedAt(sh?.bgImage) && scaleLabel(placedAt(sh.bgImage)) === OLD_DEFAULT_SCALE);
  return calculated ? s : NEW_DRAWING_SCALE;
}

const DEFAULT_META = {
  projectName: "",
  plot: "",
  sheetName: "Ground Floor Electrical Layout",
  scale: NEW_DRAWING_SCALE,
  drawingNumber: "",
  date: new Date().toISOString().slice(0, 10),
  revision: "A",
  revNote: "First Issue",
  company: "",
  clientName: "",
  clientEmail: "",
};

// Layout-only wording: no design, compliance or installation instructions
// (Plotwire is a layout tool, not an electrical design tool).
const DEFAULT_NOTES_TEXT =
`IMPORTANT NOTE
Layout drawing only, showing the positions of client-required items. Positions, products and design to be confirmed by the installing contractor.`;

// Notes are a single free-text block per drawing. Convert any older saved
// format (array of {heading, body} sections) into plain text. New drawings
// start with EMPTY notes; DEFAULT_NOTES_TEXT is only the fallback for older
// saved drawings that never had a notes field, so they keep what they showed.
function notesToText(n) {
  if (typeof n === "string") return n;
  if (Array.isArray(n)) return n.map(s => [s.heading, s.body].filter(Boolean).join("\n")).join("\n\n");
  return DEFAULT_NOTES_TEXT;
}

const sid = () => "s_" + Math.random().toString(36).slice(2, 9);

// A sheet holds one drawing (one floor). bgImage = imported plan. Each sheet
// has its OWN editable free-text notes.
function freshSheet(name = "Ground floor") {
  return { id: sid(), name, drawingNumber: "", bgImage: null, placed: [], furniture: [], walls: [], wires: [], annotations: [], notes: "", symbolScale: 1 };
}

// A project holds meta + drawings (sheets); notes live on each sheet.
// A new drawing is named after when it was started (lib/drawingName), so it
// can be told apart on the dashboard until the user names it.
function freshProject() {
  const sheet = freshSheet("Ground floor");
  return {
    meta: { ...DEFAULT_META, projectName: defaultDrawingName(), date: new Date().toISOString().slice(0, 10) },
    notes: "", // new drawings start with blank Installation Notes
    boq: null,
    titleBlock: null, // null = use the account default; set = job-specific
    colourMode: "red",     // new drawings start on Classic Red; the toolbar palette
                           // button still cycles red -> mono -> navy -> colour
    // (no wireStrength: new drawings start on Standard; see lib/wireStrength)
    sheets: [sheet],
    activeSheetId: sheet.id,
  };
}

// The drawing's own copy of the Presets & pricing it was started with
// (lib/boqTemplate.js presetsSnapshot), kept only when present, so drawings
// made before copies existed are unchanged.
const presetsField = (q) => (q && typeof q === "object" ? { quotePresets: q } : {});

// Bring any saved project (including old single-drawing ones) up to the
// multi-sheet shape without losing data.
function normaliseProject(p) {
  if (!p) return freshProject();
  const meta = { ...DEFAULT_META, ...(p.meta || {}), scale: shownScale(p) };
  const projNotesText = notesToText(p.notes);
  const seedNotes = (sn) => (sn != null && sn !== "" ? notesToText(sn) : projNotesText);
  if (Array.isArray(p.sheets) && p.sheets.length) {
    const sheets = p.sheets.map(s => ({
      id: s.id || sid(),
      name: s.name || "Drawing",
      drawingNumber: s.drawingNumber || "",
      bgImage: s.bgImage || null,
      placed: s.placed || [],
      furniture: s.furniture || [],
      walls: s.walls || [],
      wires: s.wires || [],
      annotations: s.annotations || [],
      notes: seedNotes(s.notes),
      symbolScale: typeof s.symbolScale === "number" ? s.symbolScale : 1,
      // The sketch this sheet's plan was drawn in (Edit floor plan). Kept only
      // when present, so sheets without one are unchanged.
      ...(s.sketchId ? { sketchId: s.sketchId } : {}),
    }));
    // Wire lines: kept only when not Standard, so older drawings are unchanged.
    return { meta, notes: projNotesText, boq: p.boq || null, ...presetsField(p.quotePresets), titleBlock: p.titleBlock || null, colourMode: p.colourMode || "colour", ...wireStrengthField(p.wireStrength), sheets, activeSheetId: sheets.find(s => s.id === p.activeSheetId) ? p.activeSheetId : sheets[0].id };
  }
  // Legacy flat project → wrap its drawing into a single sheet.
  const sheet = {
    id: sid(),
    name: meta.sheetName || "Ground floor",
    drawingNumber: meta.drawingNumber || "",
    bgImage: p.bgImage || null,
    placed: p.placed || [],
    furniture: p.furniture || [],
    walls: p.walls || [],
    wires: p.wires || [],
    annotations: p.annotations || [],
    notes: seedNotes(null),
    symbolScale: typeof p.symbolScale === "number" ? p.symbolScale : 1,
  };
  return { meta, notes: projNotesText, boq: p.boq || null, ...presetsField(p.quotePresets), titleBlock: p.titleBlock || null, colourMode: p.colourMode || "colour", ...wireStrengthField(p.wireStrength), sheets: [sheet], activeSheetId: sheet.id };
}

// ---- Plan-image storage helpers --------------------------------------------
// The render source for a plan is always `bgImage.src`. Post-migration that src
// is a TRANSIENT signed/object URL; the durable reference is `bgImage.path`.
// These helpers keep base64 out of anything we persist (DB rows + local draft).

// All Storage paths referenced by a project (one per sheet that has an image).
function collectImagePaths(p) {
  return (p?.sheets || []).flatMap(s => [s?.bgImage?.path, s?.bgImage?.pdfPath]).filter(Boolean);
}

// JSON-safe copy for persistence: drop the transient `src` whenever the image
// lives in Storage (has a path). Legacy/offline base64 (no path) is kept so the
// plan is never lost — it migrates to Storage on the next successful save.
function stripTransientImages(p) {
  if (!p) return p;
  return {
    ...p,
    sheets: (p.sheets || []).map(s => {
      const bg = s.bgImage;
      if (bg && bg.path) { const { src, pdfSrc, ...rest } = bg; return { ...s, bgImage: rest }; }
      return s;
    }),
  };
}

// Attach links (path -> url) as `src` / `pdfSrc` to the plans that don't have
// one yet. Plan images come from the copies kept on this device
// (lib/device/planCache), downloaded once per device; see linkPlansLater in
// the editor.
function linkPlans(p, links) {
  if (!p || !links || !links.size) return p;
  let changed = false;
  const sheets = (p.sheets || []).map(s => {
    const bg = s.bgImage;
    if (!bg) return s;
    let nbg = bg;
    if (bg.path && !bg.src && links.get(bg.path)) nbg = { ...nbg, src: links.get(bg.path) };
    if (bg.pdfPath && !bg.pdfSrc && links.get(bg.pdfPath)) nbg = { ...nbg, pdfSrc: links.get(bg.pdfPath) };
    if (nbg === bg) return s;
    changed = true;
    return { ...s, bgImage: nbg };
  });
  return changed ? { ...p, sheets } : p;
}

// A saved drawing's save state on this device (lib/device/outbox), or null
// when nothing of it is waiting. Never "synced" by default: green needs the
// server's word (syncView in components/SheetParts.jsx, `confirmed` below).
const syncLabel = (id) => (id ? outboxStatus(id) || null : null);

// A backup's plan this device no longer has (it was never uploaded either)
// isn't named any more: the rest of the work opens and saves without it.
function withoutLostPlans(p) {
  if (!(p?.sheets || []).some(s => s?.bgImage?.localImage && !s.bgImage.path && !s.bgImage.src)) return p;
  return { ...p, sheets: p.sheets.map(s => {
    if (!s?.bgImage?.localImage || s.bgImage.path || s.bgImage.src) return s;
    const { localImage, uploadKey, ...bgImage } = s.bgImage;
    return { ...s, bgImage };
  }) };
}

// Plans already on this device get their links now, ones not uploaded yet
// included; the rest follow in the background (the editor's linkPlansLater).
async function hydrateImages(p) {
  let out = p;
  try { out = withoutLostPlans(await fromDeviceForm(p)); } catch { /* as it was */ }
  try { return linkPlans(out, await cachedPlanLinks(collectImagePaths(out))); } catch { return out; }
}

// What the user has drawn, for "has anything changed since it was shown?":
// the project without the short-lived image links, the active tab or its row.
function editSignature(p) {
  try {
    return JSON.stringify({
      ...p, _recordId: null, activeSheetId: null,
      sheets: (p?.sheets || []).map(s => {
        const bg = s.bgImage;
        if (!bg) return s;
        const { src, pdfSrc, localPdf, ...rest } = bg;
        return { ...s, bgImage: { ...rest, inline: !rest.path && typeof src === "string" ? src.slice(0, 120) : null } };
      }),
    });
  } catch { return String(Math.random()); }
}

const isBlobUrl = (url) => typeof url === "string" && url.startsWith("blob:");

// Uploads of original PDFs held only in this tab, by blob: link ->
// Promise<stored path>. Shared, so a retry never uploads the same large file
// twice, and a finished upload's path is reused.
const tabPdfUploads = new Map();
// PDFs that can never be stored: the server refused the file itself (too
// large, wrong type) or the tab no longer has it. Not retried this session.
// Offline and sign-in failures are NOT recorded, so a later save retries.
const tabPdfStoreFailed = new Set();

function isPermanentStoreError(err) {
  if (err?.tabCopyGone) return true;
  const status = String(err?.statusCode || err?.status || "");
  return err?.name === "StorageApiError" && (status === "413" || status === "415");
}

// Store an original PDF that exists only as a blob: link in this tab.
// Resolves to its stored path, or null if it couldn't be stored (yet).
async function storeTabOnlyPdf(pdfSrc) {
  if (!isBlobUrl(pdfSrc) || tabPdfStoreFailed.has(pdfSrc)) return null;
  let upload = tabPdfUploads.get(pdfSrc);
  if (!upload) {
    upload = (async () => {
      const already = await importedAs(pdfSrc); // sent from this device's copy
      if (already) return already;
      let pdf;
      try {
        pdf = await (await fetch(pdfSrc)).blob();
      } catch {
        throw Object.assign(new Error("the original PDF is no longer available in this tab"), { tabCopyGone: true });
      }
      const { path } = await uploadPlanImage(pdf);
      importStored(pdfSrc, path, pdf); // kept on this device too, never downloaded back
      return path;
    })();
    tabPdfUploads.set(pdfSrc, upload);
  }
  try {
    return await upload;
  } catch (err) {
    if (tabPdfUploads.get(pdfSrc) === upload) tabPdfUploads.delete(pdfSrc); // a later save may retry...
    if (isPermanentStoreError(err)) tabPdfStoreFailed.add(pdfSrc);          // ...unless it never can work
    console.warn("original PDF store failed (plan kept as image):", err?.message);
    return null;
  }
}

// After a save, copy any newly-minted paths back onto in-memory sheets while
// keeping their working display `src`, so subsequent saves/drafts stay tiny.
function mergeSavedPaths(current, safe) {
  if (!safe) return current;
  const byId = new Map((safe?.sheets || []).map(s => [s.id, s.bgImage]));
  return {
    ...current,
    sheets: (current?.sheets || []).map(s => {
      const safeBg = byId.get(s.id);
      if (safeBg && safeBg.path && s.bgImage && !s.bgImage.path) {
        return { ...s, bgImage: { ...s.bgImage, path: safeBg.path } };
      }
      return s;
    }),
  };
}

// For the local crash-recovery draft: ALWAYS drop the heavy image bytes
// (base64 / blob / signed url), keeping only lightweight metadata (path + size).
// The draft only needs to preserve WORK — placed items, notes, walls, lines —
// so it must stay a few KB and never blow the browser's localStorage quota.
// (A freshly-imported plan has no `path` yet, so stripTransientImages above
// wouldn't strip it — which silently broke the whole safety net.)
// A plan not uploaded yet stays named here by the copy this device keeps of it
// (localImage, localPdf: lib/device/drawings keepImport), so it comes back with
// the rest of the work.
function stripImagesForDraft(p) {
  if (!p) return p;
  return {
    ...p,
    sheets: (p.sheets || []).map(s => {
      if (!s.bgImage) return s;
      const { src, pdfSrc, ...rest } = s.bgImage;
      return { ...s, bgImage: rest };
    }),
  };
}

// The crash-recovery drafts, one per kind, so opening a saved drawing never
// overwrites the backup of an unsaved new one:
//   DRAFT_KEY      the saved drawing last open: { projectId, version, savedAt, project }
//                  (version: the row's updated_at the work is based on)
//                  Both also note planUnsaved: a plan was imported and not
//                  saved yet, so the backup is offered back for that alone.
//   NEW_DRAFT_KEY  the unsaved new drawing: { projectId: null, sessionKey, savedAt, project }
//                  (sessionKey: which new drawing, so its first save can clear it)
//   PLAN_DRAFT_KEY a saved drawing's backup with a plan not saved yet, moved
//                  here when a different saved drawing is opened next: it's
//                  still offered back when its own drawing opens.
// The project carries _recordId, the row it was loaded from or first saved as
// (none for an unsaved drawing). components/EditorErrorBoundary.jsx knows the
// first two keys, and lib/deviceData.js all three.
const DRAFT_KEY = "planworks:draft:v1";
const NEW_DRAFT_KEY = "planworks:draft:new:v1";
const PLAN_DRAFT_KEY = "planworks:draft:plan:v1";
// A backup handed from "Open as a new drawing" to the /new page (this tab only).
const HANDOFF_KEY = "planworks:openAsNew";

function readDraft(key) {
  try {
    const d = JSON.parse(window.localStorage.getItem(key) || "null");
    return d && d.project && typeof d.project === "object" ? d : null;
  } catch { return null; }
}
function writeDraft(key, draft) {
  try { window.localStorage.setItem(key, JSON.stringify(draft)); } catch { /* storage full / unavailable */ }
}
function removeDraft(key) {
  try { window.localStorage.removeItem(key); } catch { /* unavailable */ }
}
// A saved drawing's backup: read for the drawing opening, and written without
// losing another drawing's plan that was never saved (PLAN_DRAFT_KEY).
function readSavedDraft(id) {
  const last = readDraft(DRAFT_KEY);
  if (last && last.projectId === id) return last;
  const kept = readDraft(PLAN_DRAFT_KEY);
  return kept && kept.projectId === id ? kept : null;
}
function writeSavedDraft(draft) {
  const last = readDraft(DRAFT_KEY);
  if (last && last.projectId && last.projectId !== draft.projectId && last.planUnsaved === true) writeDraft(PLAN_DRAFT_KEY, last);
  else if (readDraft(PLAN_DRAFT_KEY)?.projectId === draft.projectId) removeDraft(PLAN_DRAFT_KEY);
  writeDraft(DRAFT_KEY, draft);
}
// The backup of an unsaved new drawing, if this device has one. The editor
// before this one kept it in DRAFT_KEY with no id; such a draft is moved
// across now, before the drawing being opened writes its own over it.
function readUnsavedDraft() {
  const d = readDraft(NEW_DRAFT_KEY);
  if (d) return d;
  const legacy = readDraft(DRAFT_KEY);
  if (legacy && !legacy.projectId && !legacy.project._recordId) {
    writeDraft(NEW_DRAFT_KEY, legacy);
    removeDraft(DRAFT_KEY);
    return legacy;
  }
  return null;
}
const newSessionKey = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
// Does a backup hold a plan that was imported, never saved, and isn't on the
// drawing that has just opened (null: a new, blank one)?
async function hasUnsavedPlan(draft, loaded) {
  if (!draft || draft.planUnsaved !== true) return false;
  const here = new Map((loaded?.sheets || []).map(s => [s.id, s.bgImage || null]));
  for (const [sheetId, plan] of await settledPlans(draft.project)) {
    const bg = here.get(sheetId);
    if (!bg || !(plan.path ? bg.path === plan.path : bg.localImage === plan.localImage)) return true;
  }
  return false;
}
// A backup's work as an unsaved drawing: no row of its own.
function asUnsaved(p) {
  if (!p) return p;
  const { _recordId, ...rest } = p;
  return rest;
}

// Tool definitions
const TOOLS = {
  select: { icon: MousePointer2, label: "Select", hint: "V" },
  pan:    { icon: Hand,          label: "Pan",    hint: "H" },
  wire:   { icon: Cable,         label: "Wire",   hint: "W" },
  note:   { icon: Type,          label: "Note",   hint: "N" },
};

// A callout's colour (lib/callouts.js): Black, Teal or Red, each with its
// swatch. plain / chosen: the bar's button looks. compact: swatches only (the
// bar over the drawing, kept short), the name still read out and shown on hover.
function CalloutColours({ value, onChange, plain, chosen, compact = false }) {
  return (
    <div role="radiogroup" aria-label="Callout colour" className="flex gap-1.5">
      {CALLOUT_COLOURS.map((c) => (
        <button key={c.key} type="button" role="radio" aria-checked={value === c.key} data-callout-colour={c.key}
                aria-label={c.label} title={c.label}
                onClick={() => onChange(c.key)} className={`${value === c.key ? chosen : plain}${compact ? " w-11 justify-center !px-0" : ""}`}>
          <span aria-hidden="true" className={`${compact ? "w-5 h-5" : "w-3.5 h-3.5"} rounded-full ring-1 ring-black/25`} style={{ background: c.hex }}/>
          {!compact && c.label}
        </button>
      ))}
    </div>
  );
}

// The shortcuts card (components/Shortcuts.jsx, "?" or the Shortcuts button):
// every key the keyboard handler in ElectricalPlanTool takes, and the touch
// gestures the drawing handles. Keep them in step with the handlers.
// How far a press on the drawing may wobble and still be a tap (stamp mode,
// the Wire and Duct tools), in screen pixels: a little more on touch.
const TAP_SLOP = 10, TAP_SLOP_TOUCH = 16;

const SHORTCUTS = [
  { title: "Draw", items: [
    ["Stamp: a symbol in the palette, then click the drawing for each one", ["double-click"]],
    ["Wire tool: click points or symbols, double-click to finish", ["w"]],
    ["Duct tool: click the start, then the end", ["d"]],
    ["Keep a duct horizontal, vertical or at 45° (drawing it, or dragging an end)", ["shift"]],
    ["Finish the wire or duct being drawn", ["enter"]],
    ["Take the last point off it", ["backspace"]],
    ["Note tool", ["n"]],
    ["Callout tool: click the spot, then where the box goes, and type", ["c"]],
    ["Zone tool: click round the corners of an area, double-click to close it", ["z"]],
    ["Close the zone being drawn", ["enter"]],
    ["Stop: back to Select, clear the selection", ["esc"]],
  ] },
  { title: "Edit", items: [
    ["Select tool", ["v"]],
    ["Rotate the selected symbol 15°", ["r"]],
    ["Rotate in 15° steps (drag the handle)", ["shift+drag"]],
    ["Delete the selected item", ["del", "backspace"]],
    ["Select all symbols on this floor (for Mirror copy)", ["mod+a"]],
    ["Add a symbol to the selection, or take it out", ["shift+click"]],
    ["Place the mirror copies", ["enter"]],
    ["Undo", ["mod+z"]],
    ["Redo", ["mod+shift+z", "mod+y"]],
    ["Save", ["mod+s"]],
    ["Download a PDF or print", ["mod+p"]],
  ] },
  { title: "View", items: [
    ["Zoom in", ["plus", "="]],
    ["Zoom out", ["minus"]],
    ["Fit the sheet to the window", ["0"]],
    ["Close the print preview, quote, details or projects", ["esc"]],
    ["Keyboard shortcuts (this card)", ["?"]],
  ] },
  { title: "Navigate", items: [
    ["Pan tool", ["h"]],
    ["Pan while held", ["space+drag"]],
    ["Pan with any tool", ["mdrag"]],
    ["Pan by dragging an empty part of the sheet", ["drag"]],
    ["Zoom in or out at the pointer", ["wheel"]],
  ] },
];
const TOUCH_GESTURES = [
  { title: "Draw", items: [
    ["Add a symbol", "Drag it from the palette onto the drawing"],
    ["Add the same symbol again and again", "Double-tap it in the palette, then tap the drawing for each one"],
    ["Scroll the palette", "Swipe up or down on it"],
    ["Draw a wire", "Wire, then tap each point (or symbol) along the run, double-tap to finish"],
    ["Draw a duct", "Duct, then tap the start and the end"],
  ] },
  { title: "Edit", items: [
    ["Select", "Tap a symbol, note, wire or furniture piece"],
    ["Move", "Drag a symbol, note or furniture piece"],
    ["Rotate a symbol", "Drag its round handle"],
    ["Rotate or resize furniture", "Drag its handles"],
    ["Point a note's arrow", "Drag the dot at its tip"],
    ["Move a duct's end", "Tap the duct, then drag the dot at either end"],
    ["Delete a symbol, note or wire", "Tap Delete in the inspector"],
    ["Undo or redo", "Tap the arrows in the top bar"],
    ["Rename a drawing", "Double-tap its tab"],
  ] },
  { title: "View", items: [
    ["Zoom", "Pinch with two fingers"],
    ["Zoom in, out or to fit", "The buttons at the top right"],
  ] },
  { title: "Navigate", items: [
    ["Pan", "Drag with two fingers, or drag an empty part of the sheet"],
  ] },
];

// ============================================================================
// The Floor plan button's icon (a plan with two walls).
function FloorPlanIcon({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="1.5"/><path d="M3 9h6V3M21 15h-6v6"/>
    </svg>
  );
}

// onNavigate: (href) -- go to another section of the app (the slim rail on
// the left, components/shell/AppRail.jsx). Every rail link goes through
// leaveEditor first, as the Dashboard button always did.
export default function ElectricalPlanTool({ initialTarget = null, onHome = null, onNavigate = null, theme = "light", onToggleTheme = null, onProjectId = null, onOpenFloorPlan = null, onOpenAsNew = null }) {
  const railAccount = useRailAccount();
  // Project state
  const project = useEditor(s => s.project);
  const setProject = useEditor(s => s.setProject);
  const { meta, sheets, activeSheetId } = project;
  const activeSheet = sheets.find(s => s.id === activeSheetId) || sheets[0];
  const { bgImage, placed, wires, annotations, notes } = activeSheet;
  const furniture = activeSheet.furniture || [];
  const walls = activeSheet.walls || [];
  // A ref so async image uploads target the right sheet even if the user has
  // since switched floors.
  const activeSheetIdRef = useRef(project.activeSheetId);
  activeSheetIdRef.current = project.activeSheetId;

  // Title block: per-project, falling back to the account default for new jobs.
  const { titleBlock: accountTitleBlock, saveTitleBlock, access = {}, user, noteSymbolUsed = () => {},
          boqTemplate: accountPresets, boqPrefs: accountPresetPrefs, presetsReady = false } = useApp();
  // Started as a new drawing in this editor (New drawing, Import a PDF, or
  // New in the Projects window), not opened from the saved ones.
  const [startedNew, setStartedNew] = useState(false);
  // The signed-in account: this device's copies are kept under it (lib/device).
  const uidRef = useRef(user?.id || null);
  uidRef.current = user?.id || null;
  const effectiveTitleBlock = project.titleBlock || accountTitleBlock || DEFAULT_TITLEBLOCK;

  // Drawing-level fields live on the active sheet; everything else on the project.
  const DRAW_FIELDS = ["bgImage", "placed", "furniture", "walls", "wires", "annotations", "notes"];
  // Patch the project. Any drawing fields in the patch are routed into the
  // currently active sheet, so all existing handlers keep working unchanged.
  const updateProject = useCallback((patch) => {
    setProject(p => {
      const sheetPatch = {}; const projPatch = {};
      for (const k in patch) {
        if (DRAW_FIELDS.includes(k)) sheetPatch[k] = patch[k];
        else projPatch[k] = patch[k];
      }
      let next = { ...p, ...projPatch };
      if (Object.keys(sheetPatch).length) {
        next.sheets = p.sheets.map(s => s.id === p.activeSheetId ? { ...s, ...sheetPatch } : s);
      }
      return next;
    });
  }, []);
  const updateMeta = useCallback((patch) => {
    setProject(p => ({ ...p, meta: { ...p.meta, ...patch } }));
  }, []);
  // Patch a specific sheet by id (used by async image uploads that must land on
  // the sheet they started on, not whichever is active when they finish).
  const patchSheetById = useCallback((id, patch) => {
    setProject(p => ({ ...p, sheets: p.sheets.map(s => s.id === id ? { ...s, ...patch } : s) }));
  }, []);

  // Plan uploads still in flight, by sheet id: { displayUrl, done }, where
  // `done` resolves to the bgImage the upload settled on (null if it failed).
  // Every save waits on these first, so a drawing saved straight after an
  // import still carries its plan's stored path instead of a blob: link that
  // dies with the tab.
  const planUploadsRef = useRef(new Map());
  // Plans imported in this editor, and how many of those the last save (or
  // the drawing as it opened) holds: more imported than saved means the
  // backup has a plan to offer back (planUnsaved).
  const importsRef = useRef(0);
  const savedImportsRef = useRef(0);
  const importsSaved = (n) => { savedImportsRef.current = Math.max(savedImportsRef.current, n); };

  // Store a sheet's original PDF (held only as a blob: link in this tab) in
  // the background, and attach its path to the sheet once stored. Pressing
  // Save never waits for this: the raster plan is what a save must not lose.
  // The original is what keeps the plan sharp when zoomed and the export
  // vector, so a save made before it's stored waits for it in the outbox
  // (originalPdf in lib/device/outbox) and carries its path.
  const storeOriginalPdf = useCallback((sheetId, pdfSrc) => {
    const stored = storeTabOnlyPdf(pdfSrc);
    registerPlanUpload(pdfSrc, stored);
    stored.then((pdfPath) => {
      if (!pdfPath) return;
      setProject(p => ({
        ...p,
        sheets: p.sheets.map(s =>
          s.id === sheetId && s.bgImage && s.bgImage.pdfSrc === pdfSrc && !s.bgImage.pdfPath
            ? { ...s, bgImage: { ...s.bgImage, pdfPath, pdfPage: s.bgImage.pdfPage || 1, localPdf: undefined } }
            : s),
      }));
    });
  }, []);

  // Each save retries, in the background, any original PDF whose upload failed
  // earlier. Not for a sheet whose raster is still uploading: the import starts
  // the PDF itself once the raster is stored.
  const retryOriginalPdfs = (p) => {
    (p?.sheets || []).forEach(s => {
      const bg = s.bgImage;
      if (bg && !bg.pdfPath && isBlobUrl(bg.pdfSrc) && !planUploadsRef.current.has(s.id)) {
        storeOriginalPdf(s.id, bg.pdfSrc);
      }
    });
  };
  // The quote's changes save themselves (onQuoteChangeRef, with the drawing's
  // backups below).
  const onQuoteChangeRef = useRef(null);
  const updateBoq = useCallback((boq) => {
    const before = useEditor.getState().project?.boq;
    setProject(p => ({ ...p, boq }));
    onQuoteChangeRef.current?.(before, boq);
  }, []);
  // Patch arbitrary fields (name, drawingNumber, …) on the active sheet.
  const setActiveSheet = useCallback((patch) => {
    setProject(p => ({ ...p, sheets: p.sheets.map(s => s.id === p.activeSheetId ? { ...s, ...patch } : s) }));
  }, []);

  // UI state
  const selection = useEditor(s => s.selection);
  const selectedId = selection?.kind === "symbol" ? selection.id : null;
  const selectedFurnId = selection?.kind === "furniture" ? selection.id : null;
  const selectedWallId = selection?.kind === "wall" ? selection.id : null;
  const selectedAnnoId = selection?.kind === "annotation" ? selection.id : null;
  const selectedWireId = selection?.kind === "wire" ? selection.id : null;
  const setSelectedId = useEditor(s => s.setSelectedId);
  const setSelectedFurnId = useEditor(s => s.setSelectedFurnId);
  const setSelectedWallId = useEditor(s => s.setSelectedWallId);
  const setSelectedAnnoId = useEditor(s => s.setSelectedAnnoId);
  const setSelectedWireId = useEditor(s => s.setSelectedWireId);
  const tool = useEditor(s => s.tool);
  const setTool = useEditor(s => s.setTool);
  const [wireStart, setWireStart] = useState(null);
  // Stamp mode (tool "stamp"): a double-tap on a palette tile keeps that
  // symbol on the finger, and every tap on the drawing places another
  // (stampAt). It stops when a tile is tapped again, Done is pressed, another
  // tool is picked, or Esc. Each stamp turns the way the last one was turned,
  // so sockets along one wall only need turning once.
  const [stampId, setStampId] = useState(null);
  // A press on the drawing that's a tap, not a drag, so far (stamp mode and the
  // Wire / Duct tools): { id, x, y, at, touch }. It only becomes a pan once it
  // has clearly moved (TAP_SLOP), so a fast or wobbly click always counts.
  const tapRef = useRef(null);
  const lastTileTapRef = useRef(null); // the last tap on a palette tile, to spot a double-tap
  const lastStampRef = useRef(null);   // the id of the symbol stamped last
  useEffect(() => { if (tool !== "stamp" && stampId) setStampId(null); }, [tool, stampId]);
  // The Wire and Duct tools (lib/lineTypes.js): a run drawn a point at a time.
  // Each click (or tap) adds a point: on a symbol when it's close to one (the
  // run then follows the symbol), else a free point. The same point twice (a
  // double-click), Enter or Done finishes it; Esc throws it away. lineEnds:
  // the arrowheads for the next runs, chosen in the bar above the drawing.
  const [lineEnds, setLineEnds] = useState("none");
  // Callouts (lib/callouts.js). The Callout tool takes two taps: the spot to
  // point at (calloutTip), then where the box goes. The new box is selected
  // with the callout bar's text box ready to type in, and the tool goes back
  // to Select. calloutColourChoice: the colour for the next ones.
  const [calloutTip, setCalloutTip] = useState(null);
  const [calloutCursor, setCalloutCursor] = useState(null); // where the box would go (a mouse, before the second click)
  const [calloutColourChoice, setCalloutColourChoice] = useState(DEFAULT_CALLOUT_COLOUR);
  const calloutDragRef = useRef(null);     // { id, mode: "box" | "tip" | "size", off, pointerId, moved }
  const freshCalloutRef = useRef(null);    // the one just placed: its first text needs no undo step of its own
  const calloutTextSnapRef = useRef(null); // the callout whose text edit already has its undo step
  const calloutInputRef = useRef(null);
  useEffect(() => { if (tool !== "callout") { setCalloutTip(null); setCalloutCursor(null); } }, [tool]);
  useEffect(() => { setCalloutTip(null); setCalloutCursor(null); }, [project.activeSheetId]);
  // Zones (lib/zones.js). The Zone tool takes a tap for each corner; the
  // first corner again, the last one again (a double-click), Enter or Done
  // closes the shape, Esc drops it. The new zone is selected, its name ready
  // to type over, and the tool goes back to Select. zoneDraft: { points,
  // cursor } while one is drawn. activeCorner: the corner of the selected zone
  // last tapped (Remove corner, Delete).
  const zoneDraftRef = useRef(null);       // { points }
  const [zoneDraft, setZoneDraft] = useState(null);
  const [zoneGuide, setZoneGuide] = useState(null); // a side kept horizontal, vertical or 45°: { a, b, dir }
  const [activeCorner, setActiveCorner] = useState(null);
  const zoneDragRef = useRef(null);        // { id, mode: "move" | "corner" | "side", i, start, cx, cy, orig, pointerId, moved }
  const zoneTapRef = useRef(null);         // a press on a zone not yet selected: a tap picks it, a drag pans
  const freshZoneRef = useRef(null);       // the zone just drawn: its first name needs no undo step of its own
  const zoneEditSnapRef = useRef(null);    // "id:name" / "id:opacity": that change already has its undo step
  const zoneNameInputRef = useRef(null);
  const shapeEditSnapRef = useRef(null);   // "id:shapeName" / "id:shapeText": that field already has its undo step
  const cancelZoneDraft = () => { zoneDraftRef.current = null; setZoneDraft(null); setZoneGuide(null); };
  useEffect(() => { if (tool !== "zone") cancelZoneDraft(); }, [tool]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { cancelZoneDraft(); setActiveCorner(null); }, [project.activeSheetId]); // eslint-disable-line react-hooks/exhaustive-deps
  const lineDraftRef = useRef(null);                 // { nodes: [{ id } | { x, y }], type }
  const [lineDraft, setLineDraft] = useState(null);  // the same, plus cursor, to draw it
  const drawingLine = tool === "wire" || tool === "duct";
  // A duct's airflow for the next ducts ("end": the way it's drawn, "start":
  // reversed), chosen in the bar; its arrows repeat all along it. Ducts snap
  // horizontal, vertical or 45° (ductEndAt), Shift forcing it: shiftDown
  // keeps the preview right when Shift is pressed with the mouse still.
  const [ductFlowChoice, setDuctFlowChoice] = useState("end");
  const [shiftDown, setShiftDown] = useState(false);
  // A selected duct's end being dragged: { id, end: "start" | "end", moved }.
  // endGuide: the guide while that end is straightened ({ a, b, dir }).
  const endDragRef = useRef(null);
  const [endGuide, setEndGuide] = useState(null);
  useEffect(() => {
    const on = (e) => { if (e.key === "Shift") setShiftDown(e.type === "keydown"); };
    const off = () => setShiftDown(false);
    window.addEventListener("keydown", on);
    window.addEventListener("keyup", on);
    window.addEventListener("blur", off);
    return () => { window.removeEventListener("keydown", on); window.removeEventListener("keyup", on); window.removeEventListener("blur", off); };
  }, []);
  // A floor link just placed: the offer to put its partner on the next floor
  // ({ symbolId, x, y, target: { id, name } | null, from, up }).
  const [linkOffer, setLinkOffer] = useState(null);
  // Select several & Mirror copy (lib/planMirror): the symbols picked on this
  // floor; picking on (a tap toggles a symbol, a drag draws a box); the box
  // being drawn; and the mirror line while it's set ({ a, bRaw, cursor, free }:
  // the second point as clicked, straightened unless free).
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState([]);
  const [pickBox, setPickBox] = useState(null);
  const [mirror, setMirror] = useState(null);
  const zoom = useEditor(s => s.zoom);
  const setZoom = useEditor(s => s.setZoom);
  const pan = useEditor(s => s.pan);
  const setPan = useEditor(s => s.setPan);
  const [draggingPlacedId, setDraggingPlacedId] = useState(null);
  const [draggingFurnId, setDraggingFurnId] = useState(null);
  const [draggingAnno, setDraggingAnno] = useState(null); // { id, mode: 'body' | 'anchor' }
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [rotatingId, setRotatingId] = useState(null);
  const [rotatingFurnId, setRotatingFurnId] = useState(null);
  const [resizingFurnId, setResizingFurnId] = useState(null);
  // Wall tool state. wallDraft = the in-progress polyline; wallCursor = the
  // snapped pointer position for the rubber-band preview.
  const WALL_THICKNESS = { external: 16, internal: 10 };
  const [wallType, setWallType] = useState("external");
  const [wallDraft, setWallDraft] = useState(null);   // { points:[{x,y}], type }
  const [wallCursor, setWallCursor] = useState(null); // { x, y }
  const [activeCategory, setActiveCategory] = useState("sockets");
  const [history, setHistory] = useState([]);
  const [future, setFuture] = useState([]);
  const [pdfLoading, setPdfLoading] = useState(false);
  // The crop step (components/CropDialog): { mode, source, initial,
  // allowScale, note, run(choice) -> null | message, cancelled() }. run makes
  // the change; a message keeps the dialog open and says why nothing changed.
  const [cropReq, setCropReq] = useState(null);
  const [cropBusy, setCropBusy] = useState(false);
  const [cropError, setCropError] = useState(null);
  const symbolScale = activeSheet.symbolScale ?? 1;
  const setSymbolScale = (v) => setActiveSheet({ symbolScale: v });
  const colourMode = project.colourMode || "colour";
  // Wire lines (View menu): saved on the drawing like the colours; Standard is
  // stored as no field at all (lib/wireStrength).
  const wireStrength = normaliseWireStrength(project.wireStrength);
  const setWireStrength = (v) => setProject(({ wireStrength: _old, ...p }) => ({ ...p, ...wireStrengthField(v) }));
  const [isPanning, setIsPanning] = useState(false);
  const [spacePressed, setSpacePressed] = useState(false);
  const [draggingFile, setDraggingFile] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [normaliseFlash, setNormaliseFlash] = useState(false);
  const [showMeta, setShowMeta] = useState(false);     // metadata edit modal
  const [printPreview, setPrintPreview] = useState(false);
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const [inspectorHidden, setInspectorHidden] = useState(false);
  const [snapEnabled, setSnapEnabled] = useState(false); // grid lines + snap to grid (off by default; toggle via Grid button)
  const [showBoq, setShowBoq] = useState(false);        // bill of quantities modal
  const [showTitleBlock, setShowTitleBlock] = useState(false); // title block template editor
  const [showNotes, setShowNotes] = useState(false);    // notes editor modal
  const [showProjects, setShowProjects] = useState(false); // project manager modal
  const [projectList, setProjectList] = useState([]);   // saved projects index
  const [currentProjectId, setCurrentProjectId] = useState(null);
  // This drawing's save status on this device (lib/device/outbox): "local",
  // "syncing", "synced", "waiting", "stuck" or "refused"; null when nothing
  // of it is waiting.
  const [syncState, setSyncState] = useState(null);
  // Has the server confirmed the version on screen, this session? true once
  // it was opened from the server, its version checked, or a save of it went
  // up; "gone" if the server no longer has it. Opened from this device's
  // copy, it's false until checked. (syncView, components/SheetParts.jsx.)
  const [confirmed, setConfirmedValue] = useState(false);
  const confirmedRef = useRef(false);
  const setConfirmed = (v) => { confirmedRef.current = v; setConfirmedValue(v); };
  // Signal, as lib/device/connection sees it: the status changes the moment
  // it goes or comes back.
  const [signal, setSignal] = useState(() => hasSignal());
  // What the drawing looked like when it was put on screen, to tell whether
  // it has been changed here since (checkLatest).
  const openedSigRef = useRef(null);
  // A short message about this drawing (a newer version arrived, ...).
  const [openNote, setOpenNote] = useState("");
  // Opening a saved drawing: "opening" until it arrives, then "ready";
  // "failed" (couldn't be fetched) or "missing" (no such drawing) if it
  // doesn't. Nothing can be edited or saved until "ready" (openProjectById).
  const [openState, setOpenStateValue] = useState(
    initialTarget?.mode === "open" && initialTarget.projectId ? "opening" : "ready");
  const openStateRef = useRef(openState);
  const setOpenState = (s) => { openStateRef.current = s; setOpenStateValue(s); };
  // False once this editor has closed. The drawing lives in a store that
  // outlives the editor (store/editorStore.ts), so nothing that finishes after
  // that may put anything in it.
  const aliveRef = useRef(true);
  useEffect(() => { aliveRef.current = true; return () => { aliveRef.current = false; }; }, []);
  // The version (updated_at) of each row this editor has loaded or saved, by
  // id: a save only writes over the version it was based on (writeRecord).
  const versionsRef = useRef(new Map());
  // The waiting saves this editor's work follows on from (lib/device/outbox):
  // the tag of its own last save of the drawing on screen, or of the save it
  // opened from (lastTagRef), and every tag it has written or opened from
  // (myTagsRef). A save only joins a waiting save it had seen, and only a
  // save of its own moves this editor on (the outbox listener): the same
  // drawing open in another tab can't write over this tab's work, or this
  // tab over that one's.
  const lastTagRef = useRef(null);
  const myTagsRef = useRef(new Set());
  const noteTag = (tag, current = true) => {
    if (!tag) return;
    myTagsRef.current.add(tag);
    if (current) lastTagRef.current = tag;
  };
  // Which unsaved new drawing this is, for its crash-recovery draft
  // (NEW_DRAFT_KEY); null once it has a row.
  const newKeyRef = useRef(null);
  // Try mode (components/TryMode.jsx): the account-wide symbol count, and the
  // "Subscribe to keep going" / locked-feature prompt. Callbacks that outlive a
  // render read the latest count through the ref.
  const tryUsage = useTryUsage({ enabled: access.isTry, limit: access.symbolLimit, currentProjectId, project, uid: user?.id });
  const tryUsageRef = useRef(tryUsage);
  tryUsageRef.current = tryUsage;
  const tryPrompt = useTryPrompt();
  // Lapsed subscription: read-only. Drawings open in the print preview (view,
  // download, print) and nothing is saved.
  const readOnly = Boolean(access.readOnly);
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;
  // Went read-only while this drawing was open (the 7-day past_due grace
  // ended, or the subscription was cancelled): changes since the last save
  // can't be saved any more, so leaving asks first (leaveToDashboard).
  const editableWhileOpen = useRef(!readOnly);
  const lapsedWhileOpen = useRef(false);
  useEffect(() => {
    if (!readOnly) { editableWhileOpen.current = true; lapsedWhileOpen.current = false; }
    else if (editableWhileOpen.current) lapsedWhileOpen.current = true;
  }, [readOnly]);
  // Read-only because a payment is owed, not because the subscription ended.
  const readOnlyNotice = access.paymentOverdue
    ? "Your last payment didn’t go through, so this drawing is view-only until it’s paid. You can still download and print it, and its quote."
    : "Your subscription has ended, so this drawing is view-only. You can still download and print it, and its quote.";
  const [floorPlanOpen, setFloorPlanOpen] = useState(false);
  const [floorPlanArgs, setFloorPlanArgs] = useState(null);
  const [planGone, setPlanGone] = useState(false); // linked sketch was deleted
  const [shortcutsOpen, setShortcutsOpen] = useState(false); // the shortcuts card ("?")

  // Grid size in drawing units; symbols snap to multiples of this. Smaller =
  // more squares / finer placement (better for spacing out lighting).
  const GRID = 12;
  const snap = useCallback(
    (v) => (snapEnabled ? Math.round(v / GRID) * GRID : v),
    [snapEnabled]
  );

  // Refs
  const viewportRef = useRef(null);   // the dark workspace that holds the sheet
  const fileInputRef = useRef(null);
  const drawingAreaRef = useRef(null); // the SVG drawing area inside the sheet
  const panStart = useRef({ x: 0, y: 0, panX: 0, panY: 0 });

  // Multi-touch pinch-to-zoom tracking
  const pointersRef = useRef(new Map());   // pointerId -> {x,y}
  const pinchRef = useRef(null);           // active pinch baseline
  const pinchActiveRef = useRef(false);
  const zoomRef = useRef(zoom); zoomRef.current = zoom;
  const panRef = useRef(pan); panRef.current = pan;
  const sheetTransformRef = useRef(null);  // the pan/zoom <div>, driven imperatively during pinch
  const livePinchRef = useRef(null);       // latest pinch {zoom,panX,panY}; committed to state on release

  // ---------- Drawing area geometry ----------
  // The drawing area (DRAW, lib/cad/sheet) occupies the centre of the sheet,
  // bounded by margins, legend column, notes column, and title block.

  // ---------- Undo / Redo ----------
  const snapshot = useCallback(() => {
    setHistory(h => [...h.slice(-49), { placed, wires, annotations, furniture, walls }]);
    setFuture([]);
  }, [placed, wires, annotations, furniture, walls]);

  const undo = () => {
    setHistory(h => {
      if (!h.length) return h;
      const prev = h[h.length - 1];
      setFuture(f => [{ placed, wires, annotations, furniture, walls }, ...f].slice(0, 50));
      updateProject(prev);
      return h.slice(0, -1);
    });
  };
  const redo = () => {
    setFuture(f => {
      if (!f.length) return f;
      const next = f[0];
      setHistory(h => [...h, { placed, wires, annotations, furniture, walls }].slice(-50));
      updateProject(next);
      return f.slice(1);
    });
  };

  // ---------- Sheets (floors) ----------
  const switchSheet = useCallback((id) => {
    setProject(p => ({ ...p, activeSheetId: id }));
    setSelectedId(null); setSelectedAnnoId(null); setWireStart(null); setLinkOffer(null);
    setHistory([]); setFuture([]);
    setTimeout(fitToScreen, 60);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const addSheet = useCallback(() => {
    setProject(p => {
      const n = p.sheets.length + 1;
      const name = n === 2 ? "First floor" : `Drawing ${n}`;
      const s = freshSheet(name);
      return { ...p, sheets: [...p.sheets, s], activeSheetId: s.id };
    });
    setSelectedId(null); setSelectedAnnoId(null); setWireStart(null);
    setHistory([]); setFuture([]);
    setTimeout(fitToScreen, 60);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Renaming a drawing tab persists straight away, so a tab renamed on a tablet
  // survives the drawing being closed without the user thinking to hit Save.
  // Same on-the-spot save as applyFloorPlan below: patch state, then write the
  // whole project to its existing row. A drawing that has never been saved has
  // no row yet, so it just keeps the name in state until the first Save.
  const renameSheet = useCallback(async (id, name) => {
    let updated = null;
    setProject(p => {
      const current = p.sheets.find(s => s.id === id);
      if (!current || current.name === name) return p; // no change -- no write
      updated = { ...p, sheets: p.sheets.map(s => s.id === id ? { ...s, name } : s) };
      return updated;
    });
    if (currentProjectIdRef.current && updated) {
      await enqueueSave(updated, async ({ p, id, stillLoaded }) => {
        try {
          // Only over the drawing's own row, at the version it was based on;
          // otherwise nothing is written now and the next Save keeps the work
          // as a new drawing (saveProject).
          const r = await writeRecord(p, id, drawingName(p));
          if (!r.ok) return false;
          const safe = r.safe;
          if (stillLoaded()) setProject(prev => mergeSavedPaths(prev, safe));
          // Same confirmation the Save button gives, so the rename visibly sticks.
          setSavedFlash(true);
          setTimeout(() => setSavedFlash(false), 1500);
          return true;
        } catch (err) {
          // Keep the new name on screen -- it is still in state and goes up with
          // the next Save; only the immediate write failed.
          console.error("Rename save failed:", err);
          return false;
        }
      });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- enqueueSave only touches refs

  const deleteSheet = useCallback((id) => {
    setProject(p => {
      if (p.sheets.length <= 1) return p; // always keep one
      const sheets = p.sheets.filter(s => s.id !== id);
      const activeSheetId = p.activeSheetId === id ? sheets[0].id : p.activeSheetId;
      return { ...p, sheets, activeSheetId };
    });
    setSelectedId(null); setSelectedAnnoId(null); setWireStart(null);
    setHistory([]); setFuture([]);
  }, []);

  // ---------- File import (PDF or image) ----------
  // Show an imported plan immediately via a local object URL, then upload the
  // bytes to Supabase Storage in the background and attach the durable `path`.
  // Falls back to inline base64 only if the upload can't happen (offline / not
  // configured) so the plan is never lost.
  // The plan being replaced keeps its stored file: the saved row still points
  // at it until the next save, and a Save As copy may point at it for good.
  // opts.extra: more plan fields (the crop and scale, lib/planCrop).
  // opts.keepPdf: { pdfSrc, pdfPath, pdfPage } -- a new picture of the same
  // original PDF (Adjust crop & scale), which is not stored again.
  // opts.sheetPatch: the sheet's items moved with the plan, applied in the
  // same change as the plan so they are never out of line with it.
  const setPlanImageFromBlob = (blob, w, h, existingObjectUrl = null, sourcePdf = null, { extra = {}, keepPdf = null, sheetPatch = null } = {}) => {
    const targetId = activeSheetIdRef.current;
    const displayUrl = existingObjectUrl || URL.createObjectURL(blob);
    // For PDFs, mint a LOCAL link to the original right away so the crisp windowed
    // renderer switches on the instant the plan is imported — no save/reopen needed.
    // This link is transient (blob: URL) and is stripped before any save; the
    // permanent copy is uploaded below and re-linked by hydrateImages on next load.
    const pdfNow = sourcePdf ? { pdfSrc: URL.createObjectURL(sourcePdf), pdfPage: 1 } : (keepPdf || {});
    patchSheetById(targetId, { ...(sheetPatch || {}), bgImage: { src: displayUrl, w, h, ...pdfNow, ...extra }, sketchId: null });
    setTimeout(fitToScreen, 60);
    // On this device straight away, the picture and then its original PDF, and
    // named in the backup at once: a crash before the first save, or before
    // the upload finishes, no longer loses the plan (lib/device/drawings).
    importsRef.current += 1;
    const gen = loadGenRef.current;
    const noteKept = (patch) => {
      if (!aliveRef.current || loadGenRef.current !== gen) return;
      setProject(p => ({
        ...p,
        sheets: p.sheets.map(s => {
          const bg = s.bgImage;
          if (s.id !== targetId || !bg) return s;
          const next = { ...bg };
          if (patch.localImage && bg.src === displayUrl && !bg.path) next.localImage = patch.localImage;
          if (patch.localPdf && bg.pdfSrc === pdfNow.pdfSrc && !bg.pdfPath) next.localPdf = patch.localPdf;
          return { ...s, bgImage: next };
        }),
      }));
      backupNowRef.current();
    };
    const keeping = (async () => {
      const localImage = await keepImport(displayUrl, blob);
      if (localImage) noteKept({ localImage });
      if (!sourcePdf) return;
      const localPdf = await keepImport(pdfNow.pdfSrc, sourcePdf);
      if (localPdf) noteKept({ localPdf });
    })().catch((err) => console.warn("imported plan not kept on this device yet:", err?.message || err));
    // Registered BEFORE the upload starts, so a save that follows immediately
    // always finds it: the outbox waits for this upload rather than sending the
    // plan twice (registerPlanUpload below, lib/device/uploads).
    const upload = { displayUrl, done: null };
    planUploadsRef.current.set(targetId, upload);
    // A slow upload must never put an older plan back. Its result lands only
    // while it is the sheet's newest import AND the sheet still shows it (it
    // may since have been replaced by a Floor Plan, say). A superseded upload
    // changes nothing, but `done` still resolves with its bgImage for a save
    // whose snapshot shows this plan.
    const isNewest = () => planUploadsRef.current.get(targetId) === upload;
    // The original PDF's path may have landed meanwhile (storeOriginalPdf): kept.
    const applyToSheet = (bg) => setProject(p => ({
      ...p,
      sheets: p.sheets.map(s => {
        if (s.id !== targetId || s.bgImage?.src !== displayUrl) return s;
        const cur = s.bgImage;
        const carry = cur.pdfPath && !bg.pdfPath && cur.pdfSrc === bg.pdfSrc ? { pdfPath: cur.pdfPath, pdfPage: cur.pdfPage || 1 } : {};
        // So are this device's own copies, until what they stand for is stored.
        if (cur.localImage && !bg.path) carry.localImage = cur.localImage;
        if (cur.localPdf && !bg.pdfPath && !carry.pdfPath) carry.localPdf = cur.localPdf;
        return { ...s, bgImage: { ...bg, ...carry } };
      }),
    }));
    // `done` settles once the raster plan is stored -- the part a save must
    // wait for. The original PDF (larger, optional) follows in the background.
    upload.done = (async () => {
      try {
        const { path } = await uploadPlanImage(blob);
        // Kept on this device under its stored path: never downloaded again here.
        importStored(displayUrl, path, blob);
        const storedBg = { src: displayUrl, w, h, path, ...pdfNow, ...extra };
        if (isNewest()) {
          applyToSheet(storedBg);
          if (sourcePdf && pdfNow.pdfSrc) storeOriginalPdf(targetId, pdfNow.pdfSrc);
        }
        return storedBg;
      } catch (err) {
        console.warn("plan image upload failed; using inline fallback:", err?.message);
        await keeping; // the backup goes on naming this device's copy
        try {
          const dataUrl = await blobToDataUrl(blob);
          const inlineBg = { src: dataUrl, w, h, ...pdfNow, ...extra };
          if (isNewest()) applyToSheet(inlineBg);
          return inlineBg;
        } catch {
          return null; // keep the object URL for this session at least
        }
      } finally {
        // A newer import on the same sheet replaces this entry; only clear our own.
        if (planUploadsRef.current.get(targetId) === upload) planUploadsRef.current.delete(targetId);
      }
    })();
    // A save made before this finishes keeps the plan on the device, and its
    // upload (lib/device/outbox) waits for this one rather than sending it again.
    registerPlanUpload(displayUrl, upload.done.then(bg => bg?.path || null));
  };

  // The sheet on screen, as the store has it now.
  const currentSheet = () => {
    const p = useEditor.getState().project;
    return (p?.sheets || []).find(s => s.id === p.activeSheetId) || null;
  };
  // What the crop step shows: a PDF page or a picture, in its own units.
  const pdfCropSource = (loaded) => ({
    kind: "pdf", w: loaded.w, h: loaded.h, pageMm: loaded.pageMm,
    render: (ctx, k) => loaded.page.render({ canvasContext: ctx, viewport: loaded.page.getViewport({ scale: k }) }).promise,
  });
  const imageCropSource = (img) => ({
    kind: "image", w: img.naturalWidth, h: img.naturalHeight,
    render: (ctx, k) => { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high"; ctx.drawImage(img, 0, 0, img.naturalWidth * k, img.naturalHeight * k); },
  });
  // A PDF plan's crop and scale, as stored on its bgImage (lib/planCrop).
  const pdfPlanFields = (loaded, { crop, drawingScale, sheetScale }) => ({
    ...(validRect(crop) ? { crop } : {}),
    cropBox: cropBoxOf(loaded.page, validRect(crop) ? crop : { x: 0, y: 0, w: loaded.w, h: loaded.h }),
    pageMm: loaded.pageMm,
    cropMm: cropMmOf(crop, loaded.w, loaded.h, loaded.pageMm),
    ...(drawingScale ? { drawingScale } : {}),
    ...(drawingScale && sheetScale ? { sheetScale } : {}),
  });
  // The title block follows a true scale. When a plan goes back to being
  // fitted, a scale a true scale put there goes back to NTS; one the user
  // typed stays as it is.
  const titleScaleFor = (oldBg, newBg) => setProject(p => {
    const cur = typeof p.meta?.scale === "string" ? p.meta.scale : "";
    const putThere = hasTrueScale(oldBg) ? scaleLabel(oldBg.sheetScale) : null;
    const next = hasTrueScale(newBg) ? scaleLabel(newBg.sheetScale) : (cur === putThere ? NEW_DRAWING_SCALE : cur);
    return next === cur ? p : { ...p, meta: { ...p.meta, scale: next } };
  });

  // One crop step at a time: an import or Crop & scale started while another
  // is loading or open is ignored (cropLockRef), and each step frees what it
  // opened when it ends (release).
  const cropLockRef = useRef(false);
  const cropSeqRef = useRef(0);
  const openCrop = (req) => setCropReq({ ...req, id: ++cropSeqRef.current });
  const endCrop = (req, { cancelled = false } = {}) => {
    if (cancelled) req?.cancelled?.();
    req?.release?.();
    cropLockRef.current = false;
    setCropReq(null);
    setCropError(null);
  };

  const handleFile = async (file) => {
    if (!file || cropLockRef.current) return;
    cropLockRef.current = true;
    // By its bytes too: a PDF taken for a picture is drawn at 1 pixel per
    // point by Safari, and stored like that (lib/pdfPlan.js).
    const isPdf = await looksLikePdf(file);
    if (isPdf) {
      // Stored as a PDF even when it came without the type or the name.
      const pdfFile = file.type === "application/pdf" ? file
        : new File([file], (file.name || "plan").replace(/\.pdf$/i, "") + ".pdf", { type: "application/pdf" });
      setPdfLoading(true);
      let loaded;
      try {
        loaded = await loadPdfPage(await pdfFile.arrayBuffer());
      } catch (err) {
        cropLockRef.current = false;
        alert("Could not read PDF: " + err.message);
        return;
      } finally {
        setPdfLoading(false);
      }
      // The crop step, then the plan: just the area kept, at full detail.
      openCrop({
        mode: "import", source: pdfCropSource(loaded), allowScale: true, initial: {},
        release: () => { try { loaded.pdf.destroy(); } catch { /* gone */ } },
        run: async (choice) => {
          const { blob, w, h } = await renderPdfPage(loaded.page, choice.crop);
          const extra = pdfPlanFields(loaded, choice);
          const oldBg = currentSheet()?.bgImage || null;
          setPlanImageFromBlob(blob, w, h, null, pdfFile, { extra });
          titleScaleFor(oldBg, extra);
          setTimeout(fitToScreen, 100);
          return null;
        },
      });
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => openCrop({
      mode: "import", source: imageCropSource(img), allowScale: false, initial: {},
      run: async ({ crop }) => {
        const oldBg = currentSheet()?.bgImage || null;
        if (!validRect(crop)) {
          setPlanImageFromBlob(file, img.naturalWidth, img.naturalHeight, objectUrl);
        } else {
          const { blob, w, h } = await cropPicture(img, crop, file.type);
          URL.revokeObjectURL(objectUrl);
          setPlanImageFromBlob(blob, w, h, null, null, { extra: { crop } });
        }
        titleScaleFor(oldBg, null);
        setTimeout(fitToScreen, 100);
        return null;
      },
      cancelled: () => URL.revokeObjectURL(objectUrl),
    });
    img.onerror = () => { cropLockRef.current = false; URL.revokeObjectURL(objectUrl); alert("Could not read image."); };
    img.src = objectUrl;
  };

  // What a plan's picture and placement are: a change to any of these is a
  // different plan. (Its links and stored paths fill in in the background.)
  const planShape = (bg) => JSON.stringify(bg ? [bg.w, bg.h, bg.crop || null, bg.drawingScale || null, bg.sheetScale || null, bg.pdfPage || 1] : null);

  // Adjust crop & scale on the plan already on the sheet. A PDF plan is
  // cropped again from its original PDF (any area of the page, any scale); a
  // picture within what it shows now. Everything placed on the sheet moves
  // with the plan (lib/planCrop remapToPlan), in the same change; if any of it
  // would leave the drawing area, nothing changes and the dialog says why.
  const adjustCropScale = async () => {
    if (cropLockRef.current) return;
    const sheet = currentSheet();
    const bg = sheet && sheet.bgImage;
    if (!bg) { alert("Import a plan first. Then you can crop it and set its scale."); return; }
    if (sheet.sketchId || bg.planFrame) { alert("This plan comes from the Floor Plan tool, which sets its own true scale. Change its scale in the Floor Plan tool, then send it again."); return; }
    const hasPdf = Boolean(bg.pdfSrc || bg.pdfPath);
    // A Floor Plan sent before plans carried their sketch looks like a 2200 px
    // picture; cropping it would stop the next send lining up with it.
    if (!hasPdf && Math.max(bg.w, bg.h) === PLAN_PX) { alert("This plan looks like one from the Floor Plan tool, so it can't be cropped here. Change it in the Floor Plan tool. If it's a picture you imported, import it again to crop it."); return; }
    if (planUploadsRef.current.has(sheet.id)) { alert("The plan is still being stored. Try again in a moment."); return; }
    cropLockRef.current = true;
    let loaded = null, img = null, imgUrl = null, imgType = "image/png";
    setPdfLoading(true);
    try {
      if (hasPdf) {
        loaded = await loadPdfPage(await (await fetchPlanFile(bg.pdfSrc, bg.pdfPath)).arrayBuffer());
      } else {
        const blob = await (await fetchPlanFile(bg.src, bg.path)).blob();
        imgType = blob.type || imgType;
        imgUrl = URL.createObjectURL(blob);
        img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("could not read the plan")); i.src = imgUrl; });
      }
    } catch (err) {
      cropLockRef.current = false;
      if (imgUrl) URL.revokeObjectURL(imgUrl);
      alert(hasPdf
        ? "The plan's original PDF isn't on this device yet, so its crop and scale can't be changed without signal. Try again when you have signal."
        : "The plan isn't on this device yet, so it can't be cropped without signal. Try again when you have signal.");
      return;
    } finally {
      setPdfLoading(false);
    }
    const srcW = loaded ? loaded.w : img.naturalWidth, srcH = loaded ? loaded.h : img.naturalHeight;
    const wholeSrc = { x: 0, y: 0, w: srcW, h: srcH };
    const shape0 = planShape(bg);
    // Where the plan is now: the area of the page it shows, placed by planBox.
    const from = planMapping(bg, loaded && validRect(bg.crop) ? bg.crop : wholeSrc);
    const sameRect = (a, b) => (!validRect(a) && !validRect(b)) || (validRect(a) && validRect(b) && ["x", "y", "w", "h"].every(k => Math.abs(a[k] - b[k]) < 0.01));
    // How many times bigger the plan would be drawn on the sheet (for the
    // dialog's symbol size choice; the change itself uses the real one).
    const sizeFactor = (choice) => {
      const region = validRect(choice.crop) ? choice.crop : wholeSrc;
      const next = loaded
        ? { w: region.w, h: region.h, cropMm: cropMmOf(choice.crop, loaded.w, loaded.h, loaded.pageMm), drawingScale: choice.drawingScale, sheetScale: choice.drawingScale ? choice.sheetScale : null }
        : { w: region.w, h: region.h };
      return planMapping(next, region).k / from.k;
    };
    openCrop({
      mode: "adjust",
      source: loaded ? pdfCropSource(loaded) : imageCropSource(img),
      allowScale: Boolean(loaded),
      initial: loaded ? { crop: bg.crop || null, drawingScale: bg.drawingScale || null, sheetScale: bg.sheetScale || null } : {},
      note: hasWork(sheet)
        ? "Symbols, notes, walls and furniture move with the plan, so they stay where they are on the building."
        : (!loaded ? "This plan is a picture, so it can be cropped smaller but not given a scale." : null),
      // What's on the plan, so the dialog can show it and say what a crop
      // would cut off; and the symbols' size, for its resize choice.
      work: workMarks(sheet, from),
      symbols: { count: (sheet.placed || []).length, scale: sheet.symbolScale ?? 1 },
      sizeFactor,
      release: () => { if (loaded) { try { loaded.pdf.destroy(); } catch { /* gone */ } } if (imgUrl) URL.revokeObjectURL(imgUrl); },
      run: async (choice) => {
        const changed = () => { const cur = currentSheet(); return !cur || cur.id !== sheet.id || planShape(cur.bgImage) !== shape0; };
        if (changed()) return "The plan changed while this was open. Close this and try again.";
        if (!loaded && !validRect(choice.crop)) return null; // the whole picture: nothing to change
        if (loaded && sameRect(choice.crop, bg.crop) && (choice.drawingScale || null) === (bg.drawingScale || null) && (choice.sheetScale || null) === (bg.sheetScale || null)) return null; // nothing changed
        // Work on a part of the building the crop leaves out: refused, never
        // hidden or moved off the plan.
        const keep = validRect(choice.crop) ? choice.crop : wholeSrc;
        const cut0 = cutBy(workMarks(currentSheet(), from), keep);
        if (cut0.total) return `${cutMessage(cut0)} Nothing has changed.`;
        let pic, extra, region;
        if (loaded) {
          pic = await renderPdfPage(loaded.page, choice.crop);
          extra = pdfPlanFields(loaded, choice);
          region = validRect(choice.crop) ? choice.crop : wholeSrc;
        } else {
          pic = await cropPicture(img, choice.crop, imgType);
          // Kept against the picture as it first came, for the record.
          const c0 = validRect(bg.crop) ? bg.crop : wholeSrc;
          extra = { crop: { x: c0.x + choice.crop.x * (c0.w / srcW), y: c0.y + choice.crop.y * (c0.h / srcH), w: choice.crop.w * (c0.w / srcW), h: choice.crop.h * (c0.h / srcH) } };
          region = choice.crop;
        }
        // The sheet as it is now, after the render (work can't change behind
        // the dialog, but its plan's links and paths can fill in).
        if (changed()) return "The plan changed while this was open. Close this and try again.";
        const now = currentSheet();
        const cut = cutBy(workMarks(now, from), region);
        if (cut.total) return `${cutMessage(cut)} Nothing has changed.`;
        const to = planMapping({ w: pic.w, h: pic.h, ...extra }, region);
        const moved = remapToPlan(now, from, to);
        if (moved.outside) {
          return `${moved.outside === 1 ? "1 item" : moved.outside + " items"} on this drawing would end up outside the drawing area, so nothing has changed. Make the crop bigger${loaded ? " or pick a smaller scale (a bigger number)" : ""}, then try again.`;
        }
        const cur = now.bgImage;
        const keepPdf = loaded ? Object.fromEntries(["pdfSrc", "pdfPath", "pdfPage", "localPdf"].filter(k => cur[k] != null).map(k => [k, cur[k]])) : null;
        // Symbols: resized with the plan when chosen (so each covers the same
        // part of the building), else kept at their printed size.
        const fk = to.k / from.k;
        const resize = choice.resizeSymbols && (now.placed || []).length > 0 && Math.abs(fk - 1) > 1e-6;
        const patch = { ...(hasWork(now) ? moved.sheet : {}), ...(resize ? { symbolScale: symbolScaleFor(now.symbolScale ?? 1, fk) } : {}) };
        setPlanImageFromBlob(pic.blob, pic.w, pic.h, null, null, { extra, keepPdf, sheetPatch: Object.keys(patch).length ? patch : null });
        titleScaleFor(cur, extra);
        // Undo keeps where items were, not the plan they were on, so an undo
        // past this would put them back off the new plan: start it afresh.
        setHistory([]); setFuture([]);
        return null;
      },
    });
  };

  // ---------- Zoom & pan (over the whole sheet) ----------
  const fitToScreen = useCallback(() => {
    const vp = viewportRef.current?.getBoundingClientRect();
    if (!vp) return;
    const padding = 40;
    const scaleX = (vp.width - padding * 2) / SHEET.width;
    const scaleY = (vp.height - padding * 2) / SHEET.height;
    const scale = Math.min(scaleX, scaleY);
    setZoom(scale);
    setPan({
      x: (vp.width - SHEET.width * scale) / 2,
      y: (vp.height - SHEET.height * scale) / 2,
    });
  }, []);

  // Initial fit
  useEffect(() => {
    const t = setTimeout(fitToScreen, 50);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const zoomAt = useCallback((clientX, clientY, factor) => {
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = clientX - rect.left;
    const cy = clientY - rect.top;
    setZoom(prevZoom => {
      const newZoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, prevZoom * factor));
      if (newZoom === prevZoom) return prevZoom;
      const realFactor = newZoom / prevZoom;
      setPan(prevPan => ({
        x: cx - (cx - prevPan.x) * realFactor,
        y: cy - (cy - prevPan.y) * realFactor,
      }));
      return newZoom;
    });
  }, []);

  // Mouse-wheel zoom across the workspace
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (e) => {
      e.preventDefault();
      const factor = Math.exp(-e.deltaY * ZOOM_WHEEL_SPEED);
      zoomAt(e.clientX, e.clientY, factor);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  // Two-finger pinch-to-zoom (touch). Capture-phase listeners so pointers are
  // tracked even when a finger lands on a symbol (whose handler stops bubbling).
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const pts = pointersRef.current;

    const onDown = (e) => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        const rect = el.getBoundingClientRect();
        const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        const midX = (a.x + b.x) / 2 - rect.left;
        const midY = (a.y + b.y) / 2 - rect.top;
        const z = zoomRef.current, p = panRef.current;
        pinchRef.current = {
          startDist: dist, startZoom: z,
          worldX: (midX - p.x) / z, worldY: (midY - p.y) / z,
          rectLeft: rect.left, rectTop: rect.top,
        };
        pinchActiveRef.current = true;
        tapRef.current = null; // a pinch, not a tap
        // Cancel any pan/drag the first finger may have begun.
        setIsPanning(false); setDraggingPlacedId(null); setDraggingFurnId(null); setDraggingAnno(null); setRotatingId(null); setRotatingFurnId(null); setResizingFurnId(null);
        try { el.setPointerCapture(e.pointerId); } catch {}
      }
    };

    const onMove = (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinchRef.current && pts.size >= 2) {
        const [a, b] = [...pts.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        const { startDist, startZoom, worldX, worldY, rectLeft, rectTop } = pinchRef.current;
        const newZoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, startZoom * (dist / startDist)));
        const midX = (a.x + b.x) / 2 - rectLeft;
        const midY = (a.y + b.y) / 2 - rectTop;
        const panX = midX - worldX * newZoom;
        const panY = midY - worldY * newZoom;
        // Drive the transform straight on the DOM node so the whole sheet
        // (every symbol/wall) isn't re-rendered on each of the ~120 move events
        // an iPad fires — that re-render is what made the pinch feel slow.
        livePinchRef.current = { zoom: newZoom, panX, panY };
        const node = sheetTransformRef.current;
        if (node) node.style.transform = `translate(${panX}px, ${panY}px) scale(${newZoom})`;
        e.preventDefault();
      }
    };

    const onUp = (e) => {
      pts.delete(e.pointerId);
      if (pts.size < 2) {
        // Pinch finished — commit the final zoom/pan to React state once.
        if (livePinchRef.current) {
          const { zoom: z, panX, panY } = livePinchRef.current;
          livePinchRef.current = null;
          setZoom(z);
          setPan({ x: panX, y: panY });
        }
        pinchRef.current = null;
        pinchActiveRef.current = false;
      }
    };

    el.addEventListener("pointerdown", onDown, { capture: true });
    el.addEventListener("pointermove", onMove, { capture: true });
    el.addEventListener("pointerup", onUp, { capture: true });
    el.addEventListener("pointercancel", onUp, { capture: true });
    return () => {
      el.removeEventListener("pointerdown", onDown, { capture: true });
      el.removeEventListener("pointermove", onMove, { capture: true });
      el.removeEventListener("pointerup", onUp, { capture: true });
      el.removeEventListener("pointercancel", onUp, { capture: true });
    };
  }, []);

  // ---------- Coordinate transforms ----------
  // Convert client (screen) coordinates to drawing-area coordinates.
  // The drawing area lives inside the sheet, which is itself transformed
  // by (pan, zoom) inside the viewport. So:
  //   sheetSpace = (client - viewportTopLeft - pan) / zoom
  //   drawingAreaSpace = sheetSpace - (DRAW.x, DRAW.y)
  const clientToDrawing = (clientX, clientY) => {
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    const sheetX = (clientX - rect.left - pan.x) / zoom;
    const sheetY = (clientY - rect.top - pan.y) / zoom;
    return { x: sheetX - DRAW.x, y: sheetY - DRAW.y };
  };

  // ---------- Drag from palette ----------
  // ---- Palette → canvas placement -------------------------------------------
  // Pointer-based (not HTML5 drag-and-drop) so it's instant on touch. The tiles
  // use touch-action:none so iOS doesn't claim the gesture for scrolling and
  // cancel the drag; in return we scroll the palette ourselves on a vertical
  // swipe. Horizontal swipe (toward the canvas) picks the symbol up.
  const paletteDragState = useRef(null);
  const [paletteGhost, setPaletteGhost] = useState(null);

  const onPalettePointerDown = (e, symbolId) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (paletteDragState.current) return;
    // Reaching for a symbol means you're done drawing link lines — drop back to the
    // select/place tool so you don't have to manually click off the wire tool first.
    if (tool === "wire") { setTool("select"); setWireStart(null); }
    const pointerId = e.pointerId;
    const startX = e.clientX, startY = e.clientY;
    const startPlaced = placed;
    // The drawing this drag began on. Dropped onto another one (it arrived
    // mid-drag), startPlaced would replace that drawing's symbols.
    const startGen = loadGenRef.current;
    const isTouch = e.pointerType !== "mouse";
    const scroller = (e.currentTarget && e.currentTarget.closest)
      ? e.currentTarget.closest("[data-palette-scroll]") : null;
    const startScrollTop = scroller ? scroller.scrollTop : 0;
    const state = { mode: "idle" };  // idle | drag | scroll
    paletteDragState.current = state;

    function cleanup() {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      paletteDragState.current = null;
      setPaletteGhost(null);
    }
    const move = (ev) => {
      if (ev.pointerId !== pointerId) return;
      const dx = ev.clientX - startX, dy = ev.clientY - startY;
      if (state.mode === "idle") {
        if (!isTouch) {
          if (Math.hypot(dx, dy) < 6) return;
          state.mode = "drag";
        } else if (dx > 10) {
          state.mode = "drag";            // moving toward the canvas (to the right) → pick up
        } else if (Math.abs(dy) > 12) {
          state.mode = "scroll";          // a clear vertical swipe → scroll the list
        } else {
          return;                         // ambiguous so far — wait for more movement
        }
      }
      if (ev.cancelable) ev.preventDefault();
      if (state.mode === "scroll") {
        if (scroller) scroller.scrollTop = startScrollTop - dy;
        return;
      }
      setPaletteGhost({ symbolId, x: ev.clientX, y: ev.clientY });
    };
    const finish = (ev, place) => {
      if (ev.pointerId !== pointerId) return;
      const mode = state.mode;
      cleanup();
      if (place && mode === "idle") { tapTile(symbolId); return; } // a tap, not a drag: stamp mode
      if (!place || mode !== "drag" || !findSymbol(symbolId)) return;
      if (loadGenRef.current !== startGen || openStateRef.current !== "ready") return;
      const { x, y } = clientToDrawing(ev.clientX, ev.clientY);
      if (x < 0 || y < 0 || x > DRAW.w || y > DRAW.h) return; // released off the sheet → ignore
      if (!tryUsageRef.current.canAdd(1)) { tryPrompt.show(LOCKED.limit); return; } // Try mode: at the limit
      snapshot();
      const newItem = {
        id: "p_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
        symbolId, x: snap(x), y: snap(y), rotation: 0, scale: 1, label: linkLabel(symbolId),
      };
      updateProject({ placed: [...startPlaced, newItem] });
      setSelectedId(newItem.id);
      setSelectedAnnoId(null);
      noteSymbolUsed(symbolId); // to the front of the palette's Recent row
      offerFloorLink(newItem);
    };
    const up = (ev) => finish(ev, true);
    const cancel = (ev) => finish(ev, false);
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
  };

  // ---------- Stamp mode ----------
  // A tap on a tile while stamping stops it; two taps on the same tile within
  // a moment start stamping that symbol (the double-click on a laptop).
  const tapTile = (symbolId) => {
    if (readOnly || !findSymbol(symbolId)) return;
    const now = Date.now(), last = lastTileTapRef.current;
    lastTileTapRef.current = { symbolId, at: now };
    if (tool === "stamp") { setTool("select"); return; }
    if (last && last.symbolId === symbolId && now - last.at < 450) {
      lastTileTapRef.current = null;
      if (picking || mirror) stopPicking();
      setWireStart(null);
      lastStampRef.current = null;
      setStampId(symbolId);
      setTool("stamp");
    }
  };
  const stampAt = ({ x, y }) => {
    if (!stampId || !findSymbol(stampId) || readOnly || openStateRef.current !== "ready") return;
    if (x < 0 || y < 0 || x > DRAW.w || y > DRAW.h) return; // off the drawing area
    if (!tryUsageRef.current.canAdd(1)) { tryPrompt.show(LOCKED.limit); return; } // Try mode: at the limit
    snapshot();
    const last = placed.find(p => p.id === lastStampRef.current);
    // A custom box or circle takes the name and text of the one stamped
    // before it, so naming the first names the run.
    const sameShape = last && last.symbolId === stampId && isLabelledShape(stampId);
    const newItem = {
      id: "p_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      symbolId: stampId, x: snap(x), y: snap(y), rotation: last ? last.rotation || 0 : 0, scale: 1, label: linkLabel(stampId),
      ...(sameShape && last.shapeName ? { shapeName: last.shapeName } : null),
      ...(sameShape && last.shapeText ? { shapeText: last.shapeText } : null),
    };
    // Added to the drawing as it is now, not as this render saw it, so two
    // clicks quicker than a redraw both land.
    setProject(p => ({ ...p, sheets: p.sheets.map(s => s.id === p.activeSheetId ? { ...s, placed: [...(s.placed || []), newItem] } : s) }));
    lastStampRef.current = newItem.id;
    setSelectedId(newItem.id);
    setSelectedAnnoId(null);
    noteSymbolUsed(stampId);
    offerFloorLink(newItem);
  };

  // ---------- Floor links ----------
  // An up link (lib/symbolDrafts/marks.jsx) points to the floor above (the next
  // tab), a down link to the one below. A new one is labelled with that floor
  // ("To First floor"), and placing it offers to put its partner there at the
  // same spot, labelled back ("To Ground floor"). Its label is the inspector's
  // Label / Reference, so it can be changed like any other.
  const linkFloor = (symbolId) => {
    const i = sheets.findIndex(s => s.id === activeSheet.id);
    return (symbolId === FLOOR_LINK_UP ? sheets[i + 1] : symbolId === FLOOR_LINK_DOWN ? sheets[i - 1] : null) || null;
  };
  const linkLabel = (symbolId) => { const t = linkFloor(symbolId); return t ? `To ${t.name}` : ""; };
  const offerFloorLink = (item) => {
    const partner = floorLinkPartner(item.symbolId);
    if (!partner || readOnly) return;
    const t = linkFloor(item.symbolId);
    setLinkOffer({ symbolId: partner, x: item.x, y: item.y, target: t ? { id: t.id, name: t.name } : null, from: activeSheet.name, up: item.symbolId === FLOOR_LINK_UP });
  };
  const placeLinkPartner = () => {
    const o = linkOffer;
    setLinkOffer(null);
    if (!o || !o.target || readOnly) return;
    if (!tryUsageRef.current.canAdd(1)) { tryPrompt.show(LOCKED.limit); return; } // Try mode: at the limit
    const partner = {
      id: "p_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      symbolId: o.symbolId, x: o.x, y: o.y, rotation: 0, scale: 1, label: `To ${o.from}`,
    };
    setProject(p => ({ ...p, sheets: p.sheets.map(s => s.id === o.target.id ? { ...s, placed: [...(s.placed || []), partner] } : s) }));
  };
  const stampLabel = stampId ? (SYMBOL_META[stampId]?.description || findSymbol(stampId)?.name || "symbol") : "";

  // ---------- Wire and Duct runs ----------
  // Where a point at (x, y) goes: on the nearest symbol when it's close to
  // one (within about half the symbol's box), else a free point (on the grid
  // when it's on).
  const lineNodeAt = ({ x, y }) => {
    let best = null, bestD = Infinity;
    for (const p of placed) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d <= symbolGap(48 * symbolScale * (p.scale ?? 1)) * 1.5 && d < bestD) { best = p; bestD = d; }
    }
    return best ? { id: best.id } : { x: snap(x), y: snap(y) };
  };
  // A node's point in sheet units: its symbol's centre, or the free point.
  const nodePoint = (n) => {
    if (!n) return null;
    if (!n.id) return { x: n.x, y: n.y };
    const s = placed.find(p => p.id === n.id);
    return s ? { x: s.x, y: s.y } : null;
  };
  // Duct: level and square. Where a duct's end goes for the pointer at `at`,
  // its other end being at `from`: on a symbol when it's close to one (as any
  // line point), unless Shift; otherwise a free point, straightened
  // horizontal, vertical or 45° when it's within a few degrees of one
  // (lib/lineTypes.js squareSnap), or always with Shift. Returns { node,
  // guide }, guide being { a, b, dir } when it's straightened.
  const ductEndAt = (at, from, force) => {
    if (!force) { const n = lineNodeAt(at); if (n.id) return { node: n, guide: null }; }
    const s = from ? squareSnap(from, at, force, snap) : null;
    if (s) return { node: { x: s.x, y: s.y }, guide: { a: from, b: { x: s.x, y: s.y }, dir: s.dir } };
    return { node: { x: snap(at.x), y: snap(at.y) }, guide: null };
  };
  // The point a click (or tap) at `at` adds to the run being drawn: a duct's
  // end goes through ductEndAt; anything else is as it always was.
  const lineTapNode = (at, shift) => {
    const d = lineDraftRef.current;
    if (!d || d.type !== "duct" || !d.nodes.length) return lineNodeAt(at);
    return ductEndAt(at, nodePoint(d.nodes[d.nodes.length - 1]), shift).node;
  };
  const addLinePoint = (node) => {
    if (readOnly || openStateRef.current !== "ready") return;
    const draft = lineDraftRef.current;
    const nodes = draft ? draft.nodes : [];
    const last = nodes[nodes.length - 1];
    // The same point again (a double-click or double-tap there): finished.
    const same = last && (node.id ? last.id === node.id : !last.id && Math.hypot(last.x - node.x, last.y - node.y) * zoom < (TOUCH ? TAP_SLOP_TOUCH : TAP_SLOP));
    if (same) { finishLine(); return; }
    const next = { nodes: [...nodes, node], type: draft ? draft.type : (tool === "duct" ? "duct" : "wire") };
    lineDraftRef.current = next;
    // A duct is two clicks: the start, then the end. The end finishes it (no
    // bends, no double-click), and Duct switches off (finishLine).
    if (next.type === "duct" && next.nodes.length >= 2) { finishLine(); return; }
    setLineDraft(d => ({ ...next, cursor: d ? d.cursor : null }));
    setSelectedWireId(null);
  };
  // The run so far becomes a line (two points at least), kept as before when
  // it's straight from one symbol to another (lib/lineTypes.js lineFromNodes).
  // Duct draws one line per press of the Duct button (or D): once a duct line
  // is finished (its second click, or Done), Duct switches off and Select is
  // back. Only while Duct is still the tool: when this runs because another
  // tool was chosen mid-line, that choice stands. Wire keeps drawing line
  // after line, with bends, until Done or Esc, as before.
  const finishLine = () => {
    const draft = lineDraftRef.current;
    lineDraftRef.current = null;
    setLineDraft(null);
    if (!draft || draft.nodes.length < 2 || readOnly) return;
    snapshot();
    const w = lineFromNodes("w_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6), draft.nodes, draft.type, draft.type === "duct" ? ductFlowChoice : lineEnds);
    setProject(p => ({ ...p, sheets: p.sheets.map(s => s.id === p.activeSheetId ? { ...s, wires: [...(s.wires || []), w] } : s) }));
    if (draft.type === "duct" && tool === "duct") setTool("select");
  };
  const cancelLine = () => { lineDraftRef.current = null; setLineDraft(null); };
  // Leaving the tool (or switching Wire / Duct) finishes the run being drawn.
  useEffect(() => {
    if (lineDraftRef.current && lineDraftRef.current.type !== tool) finishLine();
  }, [tool]); // eslint-disable-line react-hooks/exhaustive-deps
  // The run as it's drawn, in sheet units, for the drawing area. A duct's
  // stretch to the pointer goes where the click would put its end (snapped
  // to a symbol, or straightened, with its guide), with its airflow arrows.
  const lineDraftView = (() => {
    if (!lineDraft) return null;
    const gapOf = (n) => { const s = n.id && placed.find(p => p.id === n.id); return s ? symbolGap(48 * symbolScale * (s.scale ?? 1)) : 0; };
    const pts = lineDraft.nodes.map(n => { const p = nodePoint(n); return p && { ...p, gap: gapOf(n) }; }).filter(Boolean);
    let cursor = lineDraft.cursor, guide = null;
    if (lineDraft.type === "duct" && cursor && pts.length) {
      const end = ductEndAt(cursor, pts[pts.length - 1], shiftDown);
      const p = nodePoint(end.node);
      cursor = p ? { ...p, gap: gapOf(end.node) } : cursor;
      guide = end.guide;
    }
    return { type: lineDraft.type, cursor, pts, guide, flow: ductFlowChoice };
  })();

  // Drop onto the drawing area
  const onDrawingDrop = (e) => {
    e.preventDefault();
    setDraggingFile(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFile(e.dataTransfer.files[0]);
      return;
    }
    const symbolId = e.dataTransfer.getData("text/plain");
    if (!symbolId || !findSymbol(symbolId)) return;
    const { x, y } = clientToDrawing(e.clientX, e.clientY);
    if (x < 0 || y < 0 || x > DRAW.w || y > DRAW.h) return;
    if (!tryUsageRef.current.canAdd(1)) { tryPrompt.show(LOCKED.limit); return; } // Try mode: at the limit
    snapshot();
    const newItem = {
      id: "p_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      symbolId, x: snap(x), y: snap(y), rotation: 0, scale: 1, label: linkLabel(symbolId),
    };
    updateProject({ placed: [...placed, newItem] });
    setSelectedId(newItem.id);
    setSelectedAnnoId(null);
    noteSymbolUsed(symbolId);
    offerFloorLink(newItem);
  };

  const onDrawingDragOver = (e) => {
    e.preventDefault();
    if (e.dataTransfer.types.includes("Files") && !bgImage) {
      setDraggingFile(true);
    }
  };
  const onDrawingDragLeave = (e) => {
    if (e.currentTarget === e.target) setDraggingFile(false);
  };

  // ---------- Symbol interactions ----------
  const onItemMouseDown = (e, item) => {
    if (tool === "pan" || spacePressed) return;
    if (tool === "callout" || tool === "zone") return; // a tap for the callout or zone, on this symbol (onViewportMouseUp)
    e.stopPropagation();
    if (drawingLine) { // a point on this symbol (a duct's end with Shift: kept square instead)
      addLinePoint(e.shiftKey && lineDraftRef.current?.type === "duct" ? lineTapNode(clientToDrawing(e.clientX, e.clientY), true) : { id: item.id });
      return;
    }
    if (e.shiftKey && tool === "select") {
      const keep = selectedId && selectedId !== item.id ? [selectedId] : [];
      startPicking();
      setSelectedId(null);
      setPicked(ids => { const next = [...new Set([...ids, ...keep])]; return next.includes(item.id) ? next.filter(x => x !== item.id) : [...next, item.id]; });
      return;
    }
    setSelectedId(item.id);
    setSelectedAnnoId(null);
    setSelectedWireId(null);
    const { x, y } = clientToDrawing(e.clientX, e.clientY);
    setDragOffset({ x: x - item.x, y: y - item.y });
    setDraggingPlacedId(item.id);
    try { viewportRef.current?.setPointerCapture?.(e.pointerId); } catch {}
  };

  // ---------- Furniture (floor-plan layer) interactions ----------
  // Kept deliberately separate from the electrical handlers above. Furniture
  // is never wireable and never touches the placed/wires/annotation arrays.
  const onFurnitureMouseDown = (e, item) => {
    if (tool === "pan" || spacePressed || tool === "wire" || tool === "callout" || tool === "zone") return;
    e.stopPropagation();
    setSelectedFurnId(item.id);
    setSelectedId(null);
    setSelectedAnnoId(null);
    setSelectedWireId(null);
    const { x, y } = clientToDrawing(e.clientX, e.clientY);
    setDragOffset({ x: x - item.x, y: y - item.y });
    setDraggingFurnId(item.id);
    try { viewportRef.current?.setPointerCapture?.(e.pointerId); } catch {}
  };
  const startFurnRotating = (id) => setRotatingFurnId(id);
  const startFurnResizing = (id) => setResizingFurnId(id);

  // ---------- Wall tool (floor-plan layer) ----------
  // Snap a pointer position: clamp to the sheet, lock to horizontal/vertical
  // relative to the previous point (unless Shift), then snap to the grid.
  const snapWallPoint = (clientX, clientY, shiftKey) => {
    let { x, y } = clientToDrawing(clientX, clientY);
    x = Math.max(0, Math.min(DRAW.w, x));
    y = Math.max(0, Math.min(DRAW.h, y));
    const pts = wallDraft?.points || [];
    if (pts.length > 0 && !shiftKey) {
      const prev = pts[pts.length - 1];
      if (Math.abs(x - prev.x) >= Math.abs(y - prev.y)) y = prev.y; else x = prev.x;
    }
    return { x: snap(x), y: snap(y) };
  };
  const addWallPoint = (clientX, clientY, shiftKey) => {
    const pt = snapWallPoint(clientX, clientY, shiftKey);
    // One line at a time: first click drops the start, second click finishes
    // that segment and commits it. No double-click needed.
    if (!wallDraft || !wallDraft.points || wallDraft.points.length === 0) {
      setWallDraft({ points: [pt], type: wallType });
      setWallCursor(pt);
      return;
    }
    const a = wallDraft.points[0];
    if (a.x === pt.x && a.y === pt.y) return; // ignore a zero-length click
    snapshot();
    const newWall = {
      id: "wl_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      points: [a, pt],
      type: wallDraft.type || wallType,
    };
    updateProject({ walls: [...walls, newWall] });
    setWallDraft(null);
    setWallCursor(null);
  };
  const cancelWall = () => { setWallDraft(null); setWallCursor(null); };
  const onWallMouseDown = (e, wall) => {
    if (tool !== "select" || spacePressed) return;
    e.stopPropagation();
    setSelectedWallId(wall.id);
    setSelectedId(null); setSelectedFurnId(null); setSelectedAnnoId(null); setSelectedWireId(null);
  };

  // Drop a furniture piece from the Floor Plan palette onto the sheet.
  // Mirrors onPalettePointerDown exactly, but targets the furniture array.
  const onFurniturePointerDown = (e, furnitureId) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (paletteDragState.current) return;
    const pointerId = e.pointerId;
    const startX = e.clientX, startY = e.clientY;
    const startFurniture = furniture;
    const isTouch = e.pointerType !== "mouse";
    const scroller = (e.currentTarget && e.currentTarget.closest)
      ? e.currentTarget.closest("[data-palette-scroll]") : null;
    const startScrollTop = scroller ? scroller.scrollTop : 0;
    const state = { mode: "idle" };
    paletteDragState.current = state;

    function cleanup() {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      paletteDragState.current = null;
      setPaletteGhost(null);
    }
    const move = (ev) => {
      if (ev.pointerId !== pointerId) return;
      const dx = ev.clientX - startX, dy = ev.clientY - startY;
      if (state.mode === "idle") {
        if (!isTouch) {
          if (Math.hypot(dx, dy) < 6) return;
          state.mode = "drag";
        } else if (dx > 10) {
          state.mode = "drag";
        } else if (Math.abs(dy) > 12) {
          state.mode = "scroll";
        } else {
          return;
        }
      }
      if (ev.cancelable) ev.preventDefault();
      if (state.mode === "scroll") {
        if (scroller) scroller.scrollTop = startScrollTop - dy;
        return;
      }
      setPaletteGhost({ furnitureId, x: ev.clientX, y: ev.clientY });
    };
    const finish = (ev, place) => {
      if (ev.pointerId !== pointerId) return;
      const mode = state.mode;
      cleanup();
      if (!place || mode !== "drag" || !findFurniture(furnitureId)) return;
      const { x, y } = clientToDrawing(ev.clientX, ev.clientY);
      if (x < 0 || y < 0 || x > DRAW.w || y > DRAW.h) return;
      snapshot();
      const newItem = {
        id: "f_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
        furnitureId, x: snap(x), y: snap(y), rotation: 0, scale: furnitureScale(furnitureId),
      };
      updateProject({ furniture: [...startFurniture, newItem] });
      setSelectedFurnId(newItem.id);
    };
    const up = (ev) => finish(ev, true);
    const cancel = (ev) => finish(ev, false);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
  };

  // ---------- Annotation interactions ----------
  const onAnnotationBodyMouseDown = (e, anno) => {
    if (tool === "pan" || spacePressed || tool === "callout" || tool === "zone") return;
    e.stopPropagation();
    setSelectedAnnoId(anno.id);
    setSelectedId(null);
    setSelectedWireId(null);
    const { x, y } = clientToDrawing(e.clientX, e.clientY);
    setDragOffset({ x: x - anno.x, y: y - anno.y });
    setDraggingAnno({ id: anno.id, mode: "body" });
    try { viewportRef.current?.setPointerCapture?.(e.pointerId); } catch {}
  };
  const onAnnotationAnchorMouseDown = (e, anno) => {
    if (tool === "pan" || spacePressed || tool === "callout" || tool === "zone") return;
    e.stopPropagation();
    setSelectedAnnoId(anno.id);
    setSelectedId(null);
    setSelectedWireId(null);
    setDraggingAnno({ id: anno.id, mode: "anchor" });
    try { viewportRef.current?.setPointerCapture?.(e.pointerId); } catch {}
  };

  // ---------- Callouts (lib/callouts.js) ----------
  // A press, with the Select tool, on a callout's box (mode "box": the box
  // moves, its arrow tip stays on its spot), its tip handle ("tip") or its
  // corner handle ("size"). The drag is onViewportMouseMove's.
  const onCalloutDown = (e, c, mode) => {
    if (tool !== "select" || spacePressed || pinchActiveRef.current || readOnly) return;
    if (e.button != null && e.button !== 0) return;
    e.stopPropagation();
    setSelectedId(null); setSelectedFurnId(null); setSelectedWallId(null); setSelectedWireId(null); setWireStart(null);
    setSelectedAnnoId(c.id);
    const p = clientToDrawing(e.clientX, e.clientY);
    calloutDragRef.current = { id: c.id, mode, off: { x: p.x - c.x, y: p.y - c.y }, pointerId: e.pointerId, moved: false };
    try { viewportRef.current?.setPointerCapture?.(e.pointerId); } catch {}
  };
  // One callout on this floor changed by fn (as it is now, so quick typing
  // never loses a letter).
  const changeCallout = (id, fn) => {
    setProject(p => ({ ...p, sheets: p.sheets.map(s => (s.id === p.activeSheetId
      ? { ...s, annotations: (s.annotations || []).map(a => (a.id === id && isCallout(a) ? fn(a) : a)) }
      : s)) }));
  };
  // A tap with the Callout tool: the first is the spot the arrow points at,
  // the second places the box there, ready for its text, and the tool goes
  // back to Select.
  const calloutTap = (at) => {
    if (readOnly || openStateRef.current !== "ready") return;
    if (at.x < 0 || at.y < 0 || at.x > DRAW.w || at.y > DRAW.h) return; // off the drawing area
    if (!calloutTip) { setCalloutTip(at); setCalloutCursor(null); return; }
    const c = newCallout({
      id: "c_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      tip: calloutTip, at, colour: calloutColourChoice, bounds: DRAW,
    });
    snapshot();
    setProject(p => ({ ...p, sheets: p.sheets.map(s => (s.id === p.activeSheetId ? { ...s, annotations: [...(s.annotations || []), c] } : s)) }));
    // Placing it and typing its first text are one undo step.
    freshCalloutRef.current = { id: c.id, clean: true };
    calloutTextSnapRef.current = c.id;
    setCalloutTip(null); setCalloutCursor(null);
    setSelectedId(null); setSelectedFurnId(null); setSelectedWallId(null); setSelectedWireId(null);
    setSelectedAnnoId(c.id);
    setTool("select");
  };
  // The selected callout's text and colour (the callout bar, the inspector).
  // A text edit is one undo step for each time the callout is picked.
  const onCalloutText = (text) => {
    const id = selectedAnnoId;
    if (!id || readOnly) return;
    if (calloutTextSnapRef.current !== id) { snapshot(); calloutTextSnapRef.current = id; }
    changeCallout(id, c => setCalloutText(c, text));
  };
  const onCalloutColour = (key) => {
    setCalloutColourChoice(key); // the next callouts in this colour too
    const id = selectedAnnoId;
    const c = id && annotations.find(a => a.id === id);
    if (!c || !isCallout(c) || readOnly || c.colour === key) return;
    snapshot();
    if (freshCalloutRef.current && freshCalloutRef.current.id === id) freshCalloutRef.current.clean = false;
    changeCallout(id, x => setCalloutColour(x, key));
  };
  // A callout left with no text goes when it's no longer selected. One just
  // placed takes its undo step with it, unless it's been changed since.
  const lastCalloutSelRef = useRef(null);
  useEffect(() => {
    const prev = lastCalloutSelRef.current;
    lastCalloutSelRef.current = selectedAnnoId;
    const fresh = freshCalloutRef.current;
    if (selectedAnnoId !== (fresh && fresh.id)) calloutTextSnapRef.current = null;
    if (!prev || prev === selectedAnnoId) return;
    if (fresh && fresh.id === prev) freshCalloutRef.current = null;
    const p = useEditor.getState().project;
    const holder = (p.sheets || []).find(s => (s.annotations || []).some(a => a.id === prev));
    const c = holder && holder.annotations.find(a => a.id === prev);
    if (!c || !isCallout(c) || String(c.text || "").trim()) return;
    if (holder.id === p.activeSheetId) {
      if (fresh && fresh.id === prev && fresh.clean) setHistory(h => h.slice(0, -1));
      else snapshot();
    }
    setProject(q => ({ ...q, sheets: q.sheets.map(s => (s.id === holder.id ? { ...s, annotations: (s.annotations || []).filter(a => a.id !== prev) } : s)) }));
  }, [selectedAnnoId]); // eslint-disable-line react-hooks/exhaustive-deps
  // Picking the Callout tool drops the selection, so a tap on a selected
  // symbol's handle can't turn it instead of pointing at it.
  useEffect(() => {
    if (tool === "callout") { setSelectedId(null); setSelectedFurnId(null); setSelectedWallId(null); setSelectedAnnoId(null); setSelectedWireId(null); }
  }, [tool]); // eslint-disable-line react-hooks/exhaustive-deps
  // The callout bar's text box takes the typing as soon as a callout is placed.
  useLayoutEffect(() => {
    const fresh = freshCalloutRef.current;
    if (fresh && fresh.id === selectedAnnoId && calloutInputRef.current) {
      try { calloutInputRef.current.focus({ preventScroll: true }); } catch {}
    }
  }, [selectedAnnoId]);

  // ---------- Zones (lib/zones.js) ----------
  // Where a zone's corner goes for the pointer at `at`, the corner before it
  // being at `from`: kept horizontal, vertical or 45° from it when it's within
  // a few degrees of one, or always with Shift (as a duct's end,
  // lib/lineTypes.js squareSnap); otherwise on the grid. -> { p, guide }.
  const zonePointAt = (at, from, force) => {
    const raw = { x: Math.max(0, Math.min(DRAW.w, at.x)), y: Math.max(0, Math.min(DRAW.h, at.y)) };
    const s = from ? squareSnap(from, raw, force, snap) : null;
    if (s) return { p: { x: s.x, y: s.y }, guide: { a: from, b: { x: s.x, y: s.y }, dir: s.dir } };
    return { p: { x: snap(raw.x), y: snap(raw.y) }, guide: null };
  };
  // One zone on this floor changed by fn (as it is now).
  const changeZone = (id, fn) => {
    setProject(p => ({ ...p, sheets: p.sheets.map(s => (s.id === p.activeSheetId
      ? { ...s, annotations: (s.annotations || []).map(a => (a.id === id && isZone(a) ? fn(a) : a)) }
      : s)) }));
  };
  // The shape drawn so far, closed into a zone: selected, its name ready to
  // type over, and back to Select. false when it isn't an area yet.
  const closeZoneDraft = () => {
    const d = zoneDraftRef.current;
    const corners = zoneCorners(d ? d.points : []);
    if (!corners || readOnly) return false;
    const z = newZone({
      id: "z_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      // Colour and pattern differ on this floor (the eight plain colours, then
      // striped, cross-hatched, dotted); zones are numbered across the building.
      points: corners, ...nextZoneStyle(annotations), name: nextZoneName(project.sheets.flatMap(s => s.annotations || [])),
    });
    cancelZoneDraft();
    snapshot();
    setProject(p => ({ ...p, sheets: p.sheets.map(s => (s.id === p.activeSheetId ? { ...s, annotations: [...(s.annotations || []), z] } : s)) }));
    freshZoneRef.current = z.id;
    zoneEditSnapRef.current = `${z.id}:name`; // drawing it and naming it are one undo step
    setSelectedId(null); setSelectedFurnId(null); setSelectedWallId(null); setSelectedWireId(null);
    setSelectedAnnoId(z.id);
    setActiveCorner(null);
    setTool("select");
    return true;
  };
  // A tap with the Zone tool: the next corner. The first corner again (with
  // three or more), or the last one again (a double-click), closes the shape.
  const zoneTap = (at, shift) => {
    if (readOnly || openStateRef.current !== "ready") return;
    if (at.x < 0 || at.y < 0 || at.x > DRAW.w || at.y > DRAW.h) return; // off the drawing area
    const pts = zoneDraftRef.current ? zoneDraftRef.current.points : [];
    const slop = (TOUCH ? TAP_SLOP_TOUCH : TAP_SLOP) / (zoom || 1);
    const first = pts[0], last = pts[pts.length - 1];
    if (pts.length >= 3 && Math.hypot(at.x - first.x, at.y - first.y) <= slop * 1.5) { closeZoneDraft(); return; }
    if (last && Math.hypot(at.x - last.x, at.y - last.y) <= slop) { closeZoneDraft(); return; }
    const { p } = zonePointAt(at, last, shift);
    const next = { points: [...pts, p] };
    zoneDraftRef.current = next;
    setZoneDraft(d => ({ ...next, cursor: d ? d.cursor : null }));
    setZoneGuide(null);
  };
  // A press, with the Select tool, inside the selected zone: the whole zone
  // moves with the drag. (A press inside one not selected is a tap to pick
  // it, or a pan: onViewportMouseDown.)
  const onZoneFillDown = (e, z) => {
    if (tool !== "select" || spacePressed || pinchActiveRef.current || readOnly) return;
    if (selectedAnnoId !== z.id || (e.button != null && e.button !== 0)) return;
    e.stopPropagation();
    zoneDragRef.current = { id: z.id, mode: "move", start: clientToDrawing(e.clientX, e.clientY), cx: e.clientX, cy: e.clientY, orig: z, pointerId: e.pointerId, moved: false };
    setActiveCorner(null);
    try { viewportRef.current?.setPointerCapture?.(e.pointerId); } catch {}
  };
  // A press on a selected zone's corner ("corner") or the + on a side
  // ("side"). A drag moves the corner (pulling a new one out of a side); a tap
  // chooses the corner, or adds one in the middle of the side.
  const onZoneHandleDown = (e, z, mode, i) => {
    if (tool !== "select" || spacePressed || pinchActiveRef.current || readOnly) return;
    if (e.button != null && e.button !== 0) return;
    e.stopPropagation();
    zoneDragRef.current = { id: z.id, mode, i, start: clientToDrawing(e.clientX, e.clientY), cx: e.clientX, cy: e.clientY, orig: z, pointerId: e.pointerId, moved: false };
    try { viewportRef.current?.setPointerCapture?.(e.pointerId); } catch {}
  };
  // The selected zone's name, colour, shading and legend (the zone bar, the
  // inspector). Typing a name, or sliding the shading, is one undo step for
  // each time the zone is picked; a colour or legend change is one each.
  const zoneEdit = (kind, fn, once) => {
    const id = selectedAnnoId;
    const z = id && annotations.find(a => a.id === id);
    if (!z || !isZone(z) || readOnly) return;
    if (!once || zoneEditSnapRef.current !== `${id}:${kind}`) { snapshot(); if (once) zoneEditSnapRef.current = `${id}:${kind}`; }
    changeZone(id, fn);
  };
  const onZoneName = (name) => zoneEdit("name", z => setZoneName(z, name), true);
  const onZoneColour = (key) => zoneEdit("colour", z => setZoneColour(z, key), false);
  const onZoneOpacity = (v) => zoneEdit("opacity", z => setZoneOpacity(z, v), true);
  const onZoneLegend = (on) => zoneEdit("legend", z => setZoneLegend(z, on), false);
  const onZonePattern = (key) => zoneEdit("pattern", z => setZonePattern(z, key), false);
  const removeActiveCorner = () => {
    const z = selectedAnnoId && annotations.find(a => a.id === selectedAnnoId);
    if (!z || !isZone(z) || readOnly || activeCorner == null || zonePoints(z).length <= 3) return;
    snapshot();
    changeZone(z.id, x => removeZoneCorner(x, activeCorner));
    setActiveCorner(null);
  };
  // Another zone (or nothing) picked: no corner chosen, and the zone just
  // drawn is no longer new.
  useEffect(() => {
    setActiveCorner(null);
    if (freshZoneRef.current && freshZoneRef.current !== selectedAnnoId) freshZoneRef.current = null;
    if (zoneEditSnapRef.current && !zoneEditSnapRef.current.startsWith(`${selectedAnnoId}:`)) zoneEditSnapRef.current = null;
  }, [selectedAnnoId]);
  // The zone bar's name box takes the typing as soon as a zone is drawn,
  // with "Zone 2" picked out so typing replaces it.
  useLayoutEffect(() => {
    if (freshZoneRef.current && freshZoneRef.current === selectedAnnoId && zoneNameInputRef.current) {
      try { zoneNameInputRef.current.focus({ preventScroll: true }); zoneNameInputRef.current.select(); } catch {}
    }
  }, [selectedAnnoId]);

  // ---------- Viewport mouse handling ----------
  const onViewportMouseDown = (e) => {
    if (pinchActiveRef.current) return;   // a pinch is underway
    const explicitPan = e.button === 1 || spacePressed || tool === "pan";
    // Don't intercept clicks on real interactive elements inside the sheet
    const isInteractive =
      e.target.tagName === "INPUT" ||
      e.target.tagName === "TEXTAREA" ||
      e.target.tagName === "BUTTON" ||
      e.target.isContentEditable ||
      e.target.closest?.("button") ||
      e.target.closest?.(".notes-editable");
    if (isInteractive) return;

    // Wall tool: a left-click in the drawing area lays the next wall point.
    // Sits before the pan logic so wall clicks never pan (Space/middle still pan).
    const explicitPanWall = e.button === 1 || spacePressed || tool === "pan";
    if (tool === "wall" && !explicitPanWall && e.button === 0 && e.target.closest?.("[data-drawing-bg]")) {
      e.preventDefault();
      addWallPoint(e.clientX, e.clientY, e.shiftKey);
      return;
    }

    // Pan when clicking blank workspace, sheet background, drawing background
    // (anywhere that isn't a symbol/annotation/text field)
    const onPannableBg =
      e.target === viewportRef.current ||
      e.target.closest?.("[data-sheet-bg]") ||
      e.target.closest?.("[data-drawing-bg]") && tool !== "note" && tool !== "wall";

    const wantPan = explicitPan || (e.button === 0 && onPannableBg);

    if (wantPan) {
      e.preventDefault();
      panStart.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
      try { viewportRef.current?.setPointerCapture?.(e.pointerId); } catch {}
      // Stamp mode and the Wire / Duct tools: a press on the drawing is a tap
      // (onViewportMouseUp places a symbol, or a point of the run) unless it
      // clearly moves (onViewportMouseMove), and only then does it pan. The
      // drawing doesn't move under a quick or wobbly click.
      const tapping = (tool === "stamp" || tool === "callout" || tool === "zone" || drawingLine) && !explicitPan && e.button === 0 && !!e.target.closest?.("[data-drawing-bg]");
      // A press on a zone not yet selected (Select tool): a tap there picks
      // it (onViewportMouseUp), a drag pans as anywhere else.
      const zoneHit = tool === "select" && !explicitPan && e.button === 0 && !readOnly ? e.target.closest?.("[data-zone-id]") : null;
      zoneTapRef.current = zoneHit ? { id: zoneHit.getAttribute("data-zone-id"), x: e.clientX, y: e.clientY, pointerId: e.pointerId, touch: e.pointerType !== "mouse" } : null;
      tapRef.current = tapping ? { id: e.pointerId, x: e.clientX, y: e.clientY, at: clientToDrawing(e.clientX, e.clientY), touch: e.pointerType !== "mouse" } : null;
      if (!tapping) setIsPanning(true);
      if (e.button === 0 && onPannableBg) {
        setSelectedId(null);
        setSelectedAnnoId(null);
        setSelectedWireId(null);
        setWireStart(null);
      }
      return;
    }

    // Click in drawing area in note mode → create a new annotation
    if (tool === "note" && e.target.closest?.("[data-drawing-bg]")) {
      const { x, y } = clientToDrawing(e.clientX, e.clientY);
      if (x < 0 || y < 0 || x > DRAW.w || y > DRAW.h) return;
      snapshot();
      const newAnno = {
        id: "a_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
        x, y,
        anchorX: x + 80, anchorY: y + 40,
        text: "Note",
      };
      updateProject({ annotations: [...annotations, newAnno] });
      setSelectedAnnoId(newAnno.id);
      setSelectedId(null);
      setTool("select");
    }
  };

  const onViewportMouseMove = (e) => {
    if (pinchActiveRef.current) return;   // pinch-zoom owns the gesture
    const tap = tapRef.current;
    if (tap && e.pointerId === tap.id) {
      // A clear, deliberate drag: no longer a tap, it pans (catching up from
      // where it went down). Hand wobble under TAP_SLOP stays a tap.
      if (Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > (tap.touch ? TAP_SLOP_TOUCH : TAP_SLOP)) {
        tapRef.current = null;
        setIsPanning(true);
        setPan({ x: panStart.current.panX + (e.clientX - panStart.current.x), y: panStart.current.panY + (e.clientY - panStart.current.y) });
      }
      return;
    }
    // The run being drawn: a stretch from its last point to the pointer.
    if (lineDraftRef.current && drawingLine && e.pointerType === "mouse") {
      const p = clientToDrawing(e.clientX, e.clientY);
      setLineDraft(d => (d ? { ...d, cursor: p } : d));
      if (e.shiftKey !== shiftDown) setShiftDown(e.shiftKey);
    }
    // The second tap of the Callout tool, with a mouse: the box follows the
    // pointer until it's clicked into place.
    if (tool === "callout" && calloutTip && e.pointerType === "mouse") setCalloutCursor(clientToDrawing(e.clientX, e.clientY));
    // A callout's box, arrow tip or corner being dragged (onCalloutDown).
    const cDrag = calloutDragRef.current;
    if (cDrag && e.pointerId === cDrag.pointerId) {
      const c = annotations.find(a => a.id === cDrag.id);
      if (!c) return;
      const p = clientToDrawing(e.clientX, e.clientY);
      const next = cDrag.mode === "tip" ? moveCalloutTip(c, p, DRAW)
        : cDrag.mode === "size" ? resizeCallout(c, p, DRAW)
        : moveCalloutBox(c, p.x - cDrag.off.x, p.y - cDrag.off.y, DRAW);
      if (next.x === c.x && next.y === c.y && next.w === c.w && next.h === c.h && next.anchorX === c.anchorX && next.anchorY === c.anchorY) return;
      if (!cDrag.moved) { // one undo step for the whole drag
        snapshot(); cDrag.moved = true;
        if (freshCalloutRef.current && freshCalloutRef.current.id === c.id) freshCalloutRef.current.clean = false;
      }
      updateProject({ annotations: annotations.map(a => (a.id === c.id ? next : a)) });
      return;
    }
    // A zone being drawn, with a mouse: its next side follows the pointer.
    if (tool === "zone" && zoneDraftRef.current && e.pointerType === "mouse") {
      const pts = zoneDraftRef.current.points;
      const { p, guide } = zonePointAt(clientToDrawing(e.clientX, e.clientY), pts[pts.length - 1], e.shiftKey);
      setZoneDraft(d => (d ? { ...d, cursor: p } : d));
      setZoneGuide(guide);
    }
    // The selected zone, one of its corners, or a new corner pulled out of a
    // side, being dragged (onZoneFillDown, onZoneHandleDown). Hand wobble is
    // still a tap. One undo step for the whole drag.
    const zDrag = zoneDragRef.current;
    if (zDrag && e.pointerId === zDrag.pointerId) {
      if (!zDrag.moved && Math.hypot(e.clientX - zDrag.cx, e.clientY - zDrag.cy) <= (e.pointerType === "mouse" ? TAP_SLOP : TAP_SLOP_TOUCH)) return;
      let z = annotations.find(a => a.id === zDrag.id);
      if (!z || !isZone(z)) return;
      const p = clientToDrawing(e.clientX, e.clientY);
      if (!zDrag.moved) {
        snapshot(); zDrag.moved = true;
        if (zDrag.mode === "side") { z = addZoneCorner(z, zDrag.i, p, DRAW); zDrag.mode = "corner"; zDrag.i += 1; }
      }
      let next;
      if (zDrag.mode === "move") next = moveZone(zDrag.orig, p.x - zDrag.start.x, p.y - zDrag.start.y, DRAW);
      else {
        const pts = zonePoints(z);
        const { p: q, guide } = zonePointAt(p, pts[(zDrag.i - 1 + pts.length) % pts.length], e.shiftKey);
        next = moveZoneCorner(z, zDrag.i, q, DRAW);
        setZoneGuide(guide);
        setActiveCorner(zDrag.i);
      }
      const id = z.id;
      updateProject({ annotations: annotations.map(a => (a.id === id ? next : a)) });
      return;
    }
    // A selected duct's end being dragged (onLineEndDown): it goes where a
    // click would put a duct's end, measured from its neighbour (the other
    // end, on a straight duct), so it snaps the same way. Never onto that
    // neighbour, and kept on the drawing area.
    const drag = endDragRef.current;
    if (drag && e.pointerId === drag.pointerId) {
      const w = wires.find(x => x.id === drag.id);
      if (!w) return;
      const nodes = lineNodes(w);
      const i = drag.end === "start" ? 0 : nodes.length - 1;
      const nb = nodes[drag.end === "start" ? 1 : nodes.length - 2];
      const from = nodePoint(nb);
      const raw = clientToDrawing(e.clientX, e.clientY);
      const at = { x: Math.max(0, Math.min(DRAW.w, raw.x)), y: Math.max(0, Math.min(DRAW.h, raw.y)) };
      const { node, guide } = ductEndAt(at, from, e.shiftKey);
      setEndGuide(guide);
      const cur = nodes[i];
      const p = nodePoint(node);
      const same = node.id ? cur && cur.id === node.id : cur && !cur.id && cur.x === node.x && cur.y === node.y;
      if (same || (node.id && nb && nb.id === node.id) || !p || !from || Math.hypot(p.x - from.x, p.y - from.y) < 1) return;
      if (!drag.moved) { snapshot(); drag.moved = true; } // one undo step for the whole drag
      updateProject({ wires: wires.map(x => (x.id === w.id ? withEnd(x, drag.end, node) : x)) });
      return;
    }
    if (pickBox) {
      const p = clientToDrawing(e.clientX, e.clientY);
      setPickBox(b => (b ? { ...b, x1: p.x, y1: p.y } : b));
      return;
    }
    if (mirror && mirror.a && !mirror.bRaw) {
      const p = clientToDrawing(e.clientX, e.clientY);
      setMirror(m => (m && !m.bRaw ? { ...m, cursor: p } : m));
    }
    if (isPanning) {
      setPan({
        x: panStart.current.panX + (e.clientX - panStart.current.x),
        y: panStart.current.panY + (e.clientY - panStart.current.y),
      });
      return;
    }
    if (tool === "wall") {
      setWallCursor(snapWallPoint(e.clientX, e.clientY, e.shiftKey));
      return;
    }
    if (rotatingId) {
      const item = placed.find(p => p.id === rotatingId);
      if (!item) return;
      const { x, y } = clientToDrawing(e.clientX, e.clientY);
      const dx = x - item.x;
      const dy = y - item.y;
      const angle = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
      const rounded = e.shiftKey ? Math.round(angle / 15) * 15 : Math.round(angle);
      updateProject({
        placed: placed.map(it =>
          it.id === rotatingId ? { ...it, rotation: ((rounded % 360) + 360) % 360 } : it
        ),
      });
      return;
    }
    if (draggingPlacedId) {
      const { x, y } = clientToDrawing(e.clientX, e.clientY);
      updateProject({
        placed: placed.map(it =>
          it.id === draggingPlacedId
            ? { ...it, x: snap(x - dragOffset.x), y: snap(y - dragOffset.y) }
            : it
        ),
      });
      return;
    }
    if (rotatingFurnId) {
      const item = furniture.find(p => p.id === rotatingFurnId);
      if (!item) return;
      const { x, y } = clientToDrawing(e.clientX, e.clientY);
      const angle = (Math.atan2(y - item.y, x - item.x) * 180) / Math.PI + 90;
      const rounded = e.shiftKey ? Math.round(angle / 15) * 15 : Math.round(angle);
      updateProject({
        furniture: furniture.map(it =>
          it.id === rotatingFurnId ? { ...it, rotation: ((rounded % 360) + 360) % 360 } : it
        ),
      });
      return;
    }
    if (resizingFurnId) {
      const item = furniture.find(p => p.id === resizingFurnId);
      if (!item) return;
      const { x, y } = clientToDrawing(e.clientX, e.clientY);
      // Distance from the piece centre to the pointer. The corner sits at
      // half*√2 from centre, so newSize = pointerDistance * √2. Rotation-
      // invariant, so it works at any angle.
      const d = Math.hypot(x - item.x, y - item.y);
      const base = 48 * symbolScale;
      let nextScale = (d * Math.SQRT2) / base;
      nextScale = Math.max(0.8, Math.min(30, nextScale));
      updateProject({
        furniture: furniture.map(it =>
          it.id === resizingFurnId ? { ...it, scale: nextScale } : it
        ),
      });
      return;
    }
    if (draggingFurnId) {
      const { x, y } = clientToDrawing(e.clientX, e.clientY);
      updateProject({
        furniture: furniture.map(it =>
          it.id === draggingFurnId
            ? { ...it, x: snap(x - dragOffset.x), y: snap(y - dragOffset.y) }
            : it
        ),
      });
      return;
    }
    if (draggingAnno) {
      const { x, y } = clientToDrawing(e.clientX, e.clientY);
      if (draggingAnno.mode === "body") {
        const target = annotations.find(a => a.id === draggingAnno.id);
        if (!target) return;
        const dx = (x - dragOffset.x) - target.x;
        const dy = (y - dragOffset.y) - target.y;
        updateProject({
          annotations: annotations.map(a =>
            a.id === draggingAnno.id
              ? { ...a, x: a.x + dx, y: a.y + dy, anchorX: a.anchorX + dx, anchorY: a.anchorY + dy }
              : a
          ),
        });
      } else if (draggingAnno.mode === "anchor") {
        updateProject({
          annotations: annotations.map(a =>
            a.id === draggingAnno.id ? { ...a, anchorX: x, anchorY: y } : a
          ),
        });
      }
    }
  };

  const onViewportMouseUp = (e) => {
    const tap = tapRef.current;
    tapRef.current = null;
    if (tap && e && e.type !== "pointercancel" && e.pointerId === tap.id && !pinchActiveRef.current
        && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) <= (tap.touch ? TAP_SLOP_TOUCH : TAP_SLOP)) {
      if (tool === "stamp") stampAt(tap.at);
      else if (tool === "callout") calloutTap(tap.at);
      else if (tool === "zone") zoneTap(tap.at, e.shiftKey);
      else if (drawingLine) addLinePoint(lineTapNode(tap.at, e.shiftKey));
    }
    if (endDragRef.current) { endDragRef.current = null; setEndGuide(null); }
    if (calloutDragRef.current && (!e || e.pointerId == null || e.pointerId === calloutDragRef.current.pointerId)) calloutDragRef.current = null;
    // A zone handle let go: after a drag, done; after a tap, a corner is
    // chosen (or unchosen), or a + adds a corner in the middle of its side.
    const zDrag = zoneDragRef.current;
    if (zDrag && (!e || e.pointerId == null || e.pointerId === zDrag.pointerId)) {
      zoneDragRef.current = null; setZoneGuide(null);
      if (!zDrag.moved && e && e.type !== "pointercancel" && !pinchActiveRef.current) {
        if (zDrag.mode === "corner") setActiveCorner(c => (c === zDrag.i ? null : zDrag.i));
        else if (zDrag.mode === "side") {
          const z = annotations.find(a => a.id === zDrag.id);
          const m = z && zoneSideMiddles(z).find(s => s.i === zDrag.i);
          if (m) { snapshot(); changeZone(z.id, x => addZoneCorner(x, zDrag.i, m, DRAW)); setActiveCorner(zDrag.i + 1); }
        }
      }
    }
    // A tap on a zone not yet selected (Select tool): it's picked.
    const zt = zoneTapRef.current;
    zoneTapRef.current = null;
    if (zt && e && e.type !== "pointercancel" && e.pointerId === zt.pointerId && !pinchActiveRef.current
        && Math.hypot(e.clientX - zt.x, e.clientY - zt.y) <= (zt.touch ? TAP_SLOP_TOUCH : TAP_SLOP)) {
      setSelectedId(null); setSelectedFurnId(null); setSelectedWallId(null); setSelectedWireId(null); setWireStart(null);
      setSelectedAnnoId(zt.id);
    }
    if (pickBox) {
      const hits = inBox(placed, pickBox).map(p => p.id);
      setPicked(ids => [...new Set([...ids, ...hits])]);
      setPickBox(null);
    }
    setDraggingPlacedId(null);
    setDraggingFurnId(null);
    setDraggingAnno(null);
    setRotatingId(null);
    setRotatingFurnId(null);
    setResizingFurnId(null);
    setIsPanning(false);
    try { if (e?.pointerId != null) viewportRef.current?.releasePointerCapture?.(e.pointerId); } catch {}
  };
  const onViewportDoubleClick = (e) => {
    // Walls finish on the second click now, so nothing to do here.
  };

  // ---------- Select several & Mirror copy ----------
  const pickedSet = useMemo(() => new Set(picked), [picked]);
  const pickedItems = placed.filter(p => pickedSet.has(p.id));
  const mirrorB = mirror && mirror.a ? snapLine(mirror.a, mirror.bRaw || mirror.cursor, mirror.free) : null;
  const mirrorSet = Boolean(mirror && mirror.bRaw && lineOk(mirror.a, mirrorB));
  let ghostN = 0;
  const mirrorPlan = mirror && lineOk(mirror.a, mirrorB) && pickedItems.length
    ? mirrorCopies(pickedItems, wires, mirror.a, mirrorB, DRAW, () => "ghost_" + (ghostN++), () => "")
    : null;
  const offDrawing = (c) => c.x < 0 || c.y < 0 || c.x > DRAW.w || c.y > DRAW.h;
  const startPicking = () => {
    setPicking(true); setMirror(null); setTool("select"); setWireStart(null);
    setSelectedFurnId(null); setSelectedAnnoId(null); setSelectedWireId(null); setSelectedWallId(null);
  };
  const stopPicking = () => { setPicking(false); setPicked([]); setPickBox(null); setMirror(null); };
  const togglePicked = (id) => setPicked(ids => (ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]));
  const pickAllOnFloor = () => { startPicking(); setSelectedId(null); setPicked(placed.map(p => p.id)); };
  const startMirror = () => { if (pickedItems.length) setMirror({ a: null, bRaw: null, cursor: null, free: false }); };
  const placeMirrorPoint = (clientX, clientY) => {
    const p = clientToDrawing(clientX, clientY);
    setMirror(m => {
      if (!m || m.bRaw) return m;
      if (!m.a) return { ...m, a: p, cursor: p };
      return lineOk(m.a, snapLine(m.a, p, m.free)) ? { ...m, bRaw: p } : m;
    });
  };
  // The copies, in one change (one undo), picked afterwards. Wires joining two
  // of the picked symbols come too. Never placed off the drawing area.
  const placeMirrorCopies = () => {
    if (!mirrorSet || !pickedItems.length) return;
    let n = 0;
    const stamp = Date.now();
    const id = (k) => `${k}_${stamp}_${n++}_${Math.random().toString(36).slice(2, 6)}`;
    const r = mirrorCopies(pickedItems, wires, mirror.a, mirrorB, DRAW, () => id("p"), () => id("w"));
    if (r.outside) return;
    snapshot();
    updateProject({ placed: [...placed, ...r.copies], wires: [...wires, ...r.wires] });
    // Mirror copy is done: the bar goes (the copies stay, not picked).
    stopPicking();
  };
  const deletePicked = () => {
    if (!pickedItems.length) return;
    snapshot();
    const gone = new Set(pickedItems.map(p => p.id));
    updateProject({ placed: placed.filter(p => !gone.has(p.id)), wires: linesAfterDelete(wires, gone, new Map(placed.map(p => [p.id, p]))) });
    setPicked([]);
  };
  // The bar above the drawing keeps the tallest height it has had while open,
  // so the drawing below doesn't jump up and down from one step to the next.
  const mirrorBarRef = useRef(null);
  const mirrorBarMax = useRef(0);
  useLayoutEffect(() => {
    const el = mirrorBarRef.current;
    if (!el) { mirrorBarMax.current = 0; return; }
    const h = el.offsetHeight;
    if (h > mirrorBarMax.current) { mirrorBarMax.current = h; el.style.minHeight = `${h}px`; }
  });
  // Another floor: nothing picked there yet.
  useEffect(() => { setPicked([]); setPickBox(null); setMirror(null); }, [project.activeSheetId]);
  // While the mirror line is being set, a press in the drawing area is one of
  // its points (whatever is under it). While picking, a press on a symbol
  // picks or unpicks it, and anywhere else in the drawing area starts a box.
  const onViewportPointerDownCapture = (e) => {
    if (!mirror && !picking) return;
    if (e.button !== 0 || spacePressed || tool === "pan" || pinchActiveRef.current) return;
    if (!e.target.closest?.("[data-drawing-bg]")) return;
    if (mirror) {
      if (mirror.bRaw) return;
      e.stopPropagation(); e.preventDefault();
      placeMirrorPoint(e.clientX, e.clientY);
      return;
    }
    e.stopPropagation(); e.preventDefault();
    const hit = e.target.closest?.("[data-sym-id]");
    if (hit) { togglePicked(hit.getAttribute("data-sym-id")); return; }
    const p = clientToDrawing(e.clientX, e.clientY);
    setPickBox({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
    try { viewportRef.current?.setPointerCapture?.(e.pointerId); } catch {}
  };

  // ---------- Symbol actions ----------
  const rotateSelected = () => {
    if (!selectedId) return;
    snapshot();
    updateProject({
      placed: placed.map(it =>
        it.id === selectedId ? { ...it, rotation: (it.rotation + 15) % 360 } : it
      ),
    });
  };
  const setRotation = (deg) => {
    if (!selectedId) return;
    updateProject({
      placed: placed.map(it =>
        it.id === selectedId ? { ...it, rotation: ((deg % 360) + 360) % 360 } : it
      ),
    });
  };
  const setItemScale = (s) => {
    if (!selectedId) return;
    const clamped = Math.max(0.4, Math.min(3, s));
    updateProject({
      placed: placed.map(it =>
        it.id === selectedId ? { ...it, scale: clamped } : it
      ),
    });
  };
  const normaliseSizes = () => {
    if (placed.length) {
      snapshot();
      updateProject({ placed: placed.map(it => ({ ...it, scale: 1 })) });
    }
    setNormaliseFlash(true);
    setTimeout(() => setNormaliseFlash(false), 1300);
  };
  const onWireSelect = (id) => {
    setSelectedWireId(id);
    setSelectedId(null);
    setSelectedAnnoId(null);
  };
  // A press on a selected duct's end handle (components/SheetParts
  // DrawingArea): that end follows the pointer (onViewportMouseMove) until
  // it's let go. Ducts only; a wire's ends don't move this way.
  const onLineEndDown = (e, id, end) => {
    if (readOnly || tool !== "select" || spacePressed || pinchActiveRef.current) return;
    const w = wires.find(x => x.id === id);
    if (!w || lineType(w) !== "duct") return;
    e.stopPropagation();
    e.preventDefault();
    endDragRef.current = { id, end, pointerId: e.pointerId, moved: false };
    try { viewportRef.current?.setPointerCapture?.(e.pointerId); } catch {}
  };
  const deleteSelected = () => {
    if (selectedId) {
      snapshot();
      updateProject({
        placed: placed.filter(it => it.id !== selectedId),
        wires: linesAfterDelete(wires, new Set([selectedId]), new Map(placed.map(p => [p.id, p]))),
      });
      setSelectedId(null);
    } else if (selectedFurnId) {
      snapshot();
      updateProject({ furniture: furniture.filter(it => it.id !== selectedFurnId) });
      setSelectedFurnId(null);
    } else if (selectedWallId) {
      snapshot();
      updateProject({ walls: walls.filter(w => w.id !== selectedWallId) });
      setSelectedWallId(null);
    } else if (selectedAnnoId) {
      // A callout just placed and not changed since: it goes with its undo step.
      const fresh = freshCalloutRef.current;
      if (fresh && fresh.id === selectedAnnoId && fresh.clean) { setHistory(h => h.slice(0, -1)); freshCalloutRef.current = null; }
      else snapshot();
      updateProject({ annotations: annotations.filter(a => a.id !== selectedAnnoId) });
      setSelectedAnnoId(null);
    } else if (selectedWireId) {
      snapshot();
      updateProject({ wires: wires.filter(w => w.id !== selectedWireId) });
      setSelectedWireId(null);
    }
  };
  const updateLabel = (val) => {
    updateProject({
      placed: placed.map(it =>
        it.id === selectedId ? { ...it, label: val } : it
      ),
    });
  };
  // A custom box or circle's Name or Text in the shape (lib/labelledShapes.js).
  // One undo step per field while typing in it.
  const updateShape = (field, val) => {
    const id = selectedId;
    const it = id && placed.find(p => p.id === id);
    if (!it || !isLabelledShape(it.symbolId) || readOnly) return;
    if (field !== "shapeName" && field !== "shapeText") return;
    const clean = field === "shapeName" ? cleanShapeName(val) : cleanShapeText(val);
    if (shapeEditSnapRef.current !== `${id}:${field}`) { snapshot(); shapeEditSnapRef.current = `${id}:${field}`; }
    updateProject({ placed: placed.map(p => (p.id === id ? { ...p, [field]: clean } : p)) });
  };
  const updateAnnoText = (val) => {
    updateProject({
      annotations: annotations.map(a =>
        a.id === selectedAnnoId ? { ...a, text: val } : a
      ),
    });
  };

  // ---------- Keyboard ----------
  // (listed for the shortcuts card in SHORTCUTS, above)
  useEffect(() => {
    const onKey = (e) => {
      // The floor-plan sketch open over the editor owns the keyboard: no
      // editor shortcut (Delete, R, W, Ctrl+Z...) may act on the hidden sheet.
      if (floorPlanOpen) return;
      // Nor while the crop step is loading or open (CropDialog).
      if (cropLockRef.current) return;
      // Nor while a drawing is opening (or failed to): nothing is editable.
      if (openStateRef.current !== "ready") return;
      const isInput = e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.isContentEditable;
      if (e.code === "Space" && !isInput) {
        e.preventDefault();
        setSpacePressed(true);
      }
      if (isInput) return;
      // "?" opens the shortcuts card, not over another window (the floor plan
      // sketch has its own). While it is open the card takes every key first
      // (components/Shortcuts.jsx), so none of these reach here.
      if (e.key === "?" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (!e.repeat && !floorPlanOpen && !printPreview && !readOnly && !showMeta && !showBoq && !showTitleBlock && !showNotes && !showProjects && !planGone && !tryPrompt.prompt) {
          e.preventDefault(); setShortcutsOpen(true);
        }
        return;
      }
      if (wallDraft && e.key === "Escape") { e.preventDefault(); cancelWall(); return; }
      // Esc drops the line being drawn. For Duct it also switches Duct off
      // (one press of Esc); Wire stays on, and a second Esc leaves it.
      // A zone being drawn: Esc drops it (and Zone), Enter closes it,
      // Backspace takes its last corner off.
      if (zoneDraftRef.current && e.key === "Escape") { e.preventDefault(); cancelZoneDraft(); setTool("select"); return; }
      if (zoneDraftRef.current && e.key === "Enter") { e.preventDefault(); closeZoneDraft(); return; }
      if (zoneDraftRef.current && e.key === "Backspace") {
        e.preventDefault();
        const pts = zoneDraftRef.current.points.slice(0, -1);
        zoneDraftRef.current = pts.length ? { points: pts } : null;
        setZoneDraft(d => (pts.length && d ? { ...d, points: pts } : null));
        return;
      }
      if (lineDraftRef.current && e.key === "Escape") { e.preventDefault(); cancelLine(); if (tool === "duct") setTool("select"); return; }
      if (lineDraftRef.current && e.key === "Enter") { e.preventDefault(); finishLine(); return; }
      if (lineDraftRef.current && e.key === "Backspace") {
        e.preventDefault(); // takes the last point off the run
        const nodes = lineDraftRef.current.nodes.slice(0, -1);
        lineDraftRef.current = nodes.length ? { ...lineDraftRef.current, nodes } : null;
        setLineDraft(d => (nodes.length && d ? { ...d, nodes } : null));
        return;
      }
      if (mirror && e.key === "Escape") { e.preventDefault(); stopPicking(); return; }
      if (picking && e.key === "Escape") { e.preventDefault(); stopPicking(); return; }
      if (mirror && e.key === "Enter") { e.preventDefault(); placeMirrorCopies(); return; }
      if ((e.metaKey || e.ctrlKey) && (e.key || "").toLowerCase() === "a" && !readOnly) { e.preventDefault(); pickAllOnFloor(); return; }
      if ((e.key === "Delete" || e.key === "Backspace") && pickedItems.length && !readOnly) { e.preventDefault(); deletePicked(); return; }
      // A selected zone with a corner chosen: Delete takes out that corner.
      if ((e.key === "Delete" || e.key === "Backspace") && selectedZone && activeCorner != null && zonePoints(selectedZone).length > 3 && !readOnly) { e.preventDefault(); removeActiveCorner(); return; }
      if (e.key === "Delete" || e.key === "Backspace") deleteSelected();
      else if (e.key === "r" || e.key === "R") rotateSelected();
      else if (e.key === "Escape") { setSelectedId(null); setSelectedFurnId(null); setSelectedWallId(null); setSelectedAnnoId(null); setSelectedWireId(null); setWireStart(null); setTool("select"); setPrintPreview(false); setShowMeta(false); setShowBoq(false); setShowProjects(false); }
      // Lower-cased with Shift checked: ⌘⇧Z comes through as "z" on a Mac (and
      // Caps Lock makes Ctrl+Z a "Z"), so the key alone can't tell undo from redo.
      else if ((e.metaKey || e.ctrlKey) && (e.key || "").toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
      else if ((e.metaKey || e.ctrlKey) && ((e.key || "").toLowerCase() === "y" || (e.shiftKey && (e.key || "").toLowerCase() === "z"))) { e.preventDefault(); redo(); }
      else if ((e.metaKey || e.ctrlKey) && e.key === "s") { e.preventDefault(); saveProject(); }
      else if ((e.metaKey || e.ctrlKey) && e.key === "p") {
        e.preventDefault();
        if (tryUsageRef.current.enabled) tryPrompt.show(LOCKED.export); // Try mode: printing is locked
        else setPrintPreview(true);
      }
      // A tool key leaves Select several (as choosing the tool on the bar does).
      else if (e.key === "v" || e.key === "V") { stopPicking(); setTool("select"); }
      else if (e.key === "w" || e.key === "W") { stopPicking(); setTool("wire"); }
      else if (e.key === "d" || e.key === "D") { stopPicking(); setTool("duct"); }
      else if (e.key === "h" || e.key === "H") { stopPicking(); setTool("pan"); }
      else if (e.key === "n" || e.key === "N") { stopPicking(); setTool("note"); }
      else if ((e.key === "c" || e.key === "C") && !e.ctrlKey && !e.metaKey && !readOnly) { stopPicking(); setTool("callout"); }
      else if ((e.key === "z" || e.key === "Z") && !e.ctrlKey && !e.metaKey && !readOnly) { stopPicking(); setTool("zone"); }
      else if (e.key === "+" || e.key === "=") {
        const r = viewportRef.current?.getBoundingClientRect();
        if (r) zoomAt(r.left + r.width/2, r.top + r.height/2, 1.2);
      }
      else if (e.key === "-" || e.key === "_") {
        const r = viewportRef.current?.getBoundingClientRect();
        if (r) zoomAt(r.left + r.width/2, r.top + r.height/2, 1/1.2);
      }
      else if (e.key === "0") fitToScreen();
    };
    const onKeyUp = (e) => {
      if (e.code === "Space") setSpacePressed(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKeyUp);
    };
  });

  // ---------- Projects (multi-project save/load) ----------
  // Project list lives in the cloud `projects` table (one row per drawing).
  const refreshProjectList = useCallback(async () => {
    try {
      const rows = await listProjects();
      setProjectList(rows.map(r => ({ id: r.id, name: r.name, updatedAt: r.updatedAt })));
    } catch (err) {
      console.error("Could not load projects", err);
    }
  }, []);

  // The list is only needed by the Projects window, which loads it when it
  // opens (onShowProjects): not fetched on every open of a drawing.

  // Let the route layer know the current project id (for linkable URLs).
  useEffect(() => {
    if (currentProjectId && onProjectId) onProjectId(currentProjectId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentProjectId]);

  // ---------- Save queue ----------
  // Saves run one at a time, in the order they were asked for, and the editor
  // stays usable meanwhile. A save can wait on a plan upload, so:
  //   - a save that had to wait for an earlier one saves the project as it is
  //     when its turn comes, so edits made during the wait are included, and
  //     a second Save of a new drawing updates the row the first one created;
  //   - loadGenRef changes whenever a different project is put in the editor.
  //     A save that runs or finishes after that -- or after the editor has
  //     closed -- writes the snapshot it was asked to save, to the row it was
  //     asked for, and leaves the editor (now showing another drawing, or
  //     another editor's) alone.
  // Whatever row a save is aimed at, it only writes over it through
  // writeRecord, below.
  const saveQueueRef = useRef(Promise.resolve());
  const queuedSavesRef = useRef(0);
  const loadGenRef = useRef(0);
  const enqueueSave = (snapshot, save) => {
    const gen = loadGenRef.current;
    const requestedId = currentProjectIdRef.current;
    const waited = queuedSavesRef.current > 0;
    queuedSavesRef.current += 1;
    const turn = saveQueueRef.current.then(() => {
      const stillLoaded = () => aliveRef.current && loadGenRef.current === gen;
      const current = stillLoaded();
      return save({
        // The store, not projectRef: a save queued behind a first Save sees
        // the row id that save stamped on the project before any re-render.
        p: current && waited ? useEditor.getState().project : snapshot,
        id: current ? currentProjectIdRef.current : requestedId,
        stillLoaded,
      });
    });
    const done = turn.finally(() => { queuedSavesRef.current -= 1; });
    saveQueueRef.current = done.catch(() => {});
    return done;
  };
  // Resolves once no save is queued or running, including saves queued while
  // it waits. Never rejects: the chain in saveQueueRef swallows save errors.
  const whenSavesSettled = async () => {
    while (queuedSavesRef.current > 0) await saveQueueRef.current;
  };

  // The save is on this device (lib/device/outbox uploads it). The Projects
  // list and Try totals are refreshed when it reaches the server (the outbox
  // listener below).
  const confirmSaved = () => {
    setSavedFlash(true);
    setTimeout(() => setSavedFlash(false), 1500);
  };

  // ---------- Save guard ----------
  // A drawing's row is only ever written over with that drawing's own work:
  //   - the project on screen carries _recordId, the row it was loaded from
  //     (openProjectById) or first saved as (insertAsNewProject). Anything
  //     else put in the editor -- a new drawing, a backup kept as a new
  //     drawing -- has none, and a project that reached the store from
  //     anywhere else would carry another row's id;
  //   - the write only lands if the row is still at the version this editor
  //     loaded or last saved (versionsRef). A tab or device that has been
  //     sitting on an older copy can't overwrite a newer save made elsewhere.
  // Either check failing writes nothing: saveProject keeps the work as a new
  // drawing instead (keepAsNewDrawing).
  //
  // Saves go to this device first (lib/device/outbox): writeRecord puts the
  // work on the device and returns at once; the outbox uploads it in the
  // background, retrying until there is signal, and only over the version it
  // was based on. If that version has changed or gone by then, the outbox
  // keeps the work as "<name> (copy)" and the listener below moves the editor
  // onto the copy and says so, as keepAsNewDrawing does.
  const belongsTo = (p, id) => Boolean(id && p && p._recordId === id && versionsRef.current.has(id));
  // Resolves to { ok: true, queued: true } once the work is on this device,
  // or { ok: false, reason } with nothing saved: "other" (not this row's
  // work) or "changed" (another tab's save of it is waiting). Throws only if
  // the device couldn't take it.
  const writeRecord = async (p, id, name) => {
    if (!belongsTo(p, id)) return { ok: false, reason: "other" };
    const imports = importsRef.current;
    retryOriginalPdfs(p);
    const data = await toDeviceForm(p);
    const r = await queueSave({ id, name, data, base: versionsRef.current.get(id), expect: lastTagRef.current });
    // Another tab's save of this drawing is waiting, made after this one
    // last looked: kept as a copy (saveProject), never merged over it.
    if (r.conflict) return { ok: false, reason: "changed" };
    // The backup stops saying a plan is unsaved once its save is made.
    const hadPlan = planUnsaved();
    importsSaved(imports);
    if (hadPlan && !planUnsaved()) backupNowRef.current();
    noteTag(r.tag);
    setSyncState(syncLabel(id));
    return { ok: true, queued: true };
  };
  // The name a save gives the row: the project name (a new drawing starts
  // with one, freshProject), else what unnamed drawings have always been.
  const drawingName = (p) => p?.meta?.projectName || "Untitled drawing";

  // Quick-save: writes to the currently open project, or creates one if new.
  // Nothing while a drawing is opening or failed to open: there is no
  // drawing on screen to save.
  const saveProject = () => {
    if (openStateRef.current !== "ready") return Promise.resolve(false);
    return enqueueSave(useEditor.getState().project, async ({ p, id, stillLoaded }) => {
      if (readOnlyRef.current) return false; // lapsed: read-only
      if (!id) {
        // Try mode: the database would refuse a save over the limit; say so first.
        if (tryUsageRef.current.blocksSave(null)) { tryPrompt.show(LOCKED.limit); return false; }
        return insertAsNewProject(p, p.meta?.projectName || defaultDrawingName(), { stillLoaded, rename: false });
      }
      // Kept as a new drawing below, which counts as one in Try mode.
      if (tryUsageRef.current.blocksSave(belongsTo(p, id) ? id : null)) { tryPrompt.show(LOCKED.limit); return false; }
      try {
        const r = await writeRecord(p, id, drawingName(p));
        if (!r.ok) return keepAsNewDrawing(p, r.reason, { stillLoaded });
        if (stillLoaded()) setProject(prev => mergeSavedPaths(prev, r.safe));
        confirmSaved();
        return true;
      } catch (err) {
        alert("Save failed: " + (err.message || err));
        return false;
      }
    });
  };

  // A save that may not write over its row (writeRecord) keeps the work as a
  // new drawing, named as a copy so the two can be told apart, and says so.
  // The row it was aimed at is left exactly as it is.
  const keepAsNewDrawing = async (p, reason, { stillLoaded }) => {
    if (tryUsageRef.current.blocksSave(null)) { tryPrompt.show(LOCKED.limit); return false; }
    const base = drawingName(p);
    const name = /\(copy\)$/.test(base) ? base : `${base} (copy)`;
    const ok = await insertAsNewProject(p, name, { stillLoaded, rename: true });
    if (ok) {
      const why = reason === "changed"
        ? "This drawing was changed or deleted somewhere else (another tab or device) after it was opened here, so your version can't replace it."
        : "What's on screen didn't come from this drawing, so it can't replace it.";
      setTimeout(() => window.alert(`${why}\n\nYour work has been saved as a new drawing, "${name}". The other drawing hasn't been changed.`), 0);
    }
    return ok;
  };

  // Apply a plan handed back from the embedded Floor Plan sketch, in place (no navigation).
  // scale / frame: the true scale and plan frame it was drawn at
  // (lib/cad/planScale). When that moved the plan on the sheet (a new scale,
  // or a plan that outgrew its frame), everything placed on the sheet moves
  // with it so each item stays on the same spot of the plan, and the title
  // block's Scale is set to match. That one is project-wide: with more than
  // one floor it shows the last plan sent. onSaved: the sketch moves its link
  // on to the new frame and scale once the drawing is saved with them.
  const applyFloorPlan = async ({ path, w, h, dataUrl, sketchId, sheetId, scale = null, frame = null, remap = null, legacyFrame = null, manual = false, stairs = null, onSaved = null }) => {
    const sid = sheetId || activeSheetIdRef.current;
    const plan = { path, w, h, src: dataUrl, sketchId, frame, scale, oldFrame: remap && remap.oldFrame, legacyFrame, stairs };
    const withPlan = (prev) => {
      let moved = false, outside = 0;
      const sheets = prev.sheets.map(s => {
        if (s.id !== sid) return s;
        const r = applyPlanToSheet(s, plan);
        if (r.remapped) { moved = true; outside = r.outside; }
        return r.sheet;
      });
      const next = { ...prev, sheets, ...(scale && sheets.some(s => s.id === sid) ? { meta: { ...prev.meta, scale: scaleLabel(scale) } } : {}) };
      return { next, moved, outside };
    };
    // Worked out now from the project as shown (the editor sits behind the
    // sketch, so nothing has changed it), as well as in the update below,
    // which React may only run later: the save never waits on that.
    const dry = withPlan(projectRef.current);
    let done = null;
    setProject(prev => { done = withPlan(prev); return done.next; });
    const { next: updated, moved, outside } = done || dry;
    // Undo must not put symbols back where they were on the old plan.
    if (moved) { setHistory([]); setFuture([]); }
    setFloorPlanOpen(false);
    if (currentProjectIdRef.current) {
      const ok = await enqueueSave(updated, async ({ p, id, stillLoaded }) => {
        try {
          // As renameSheet: only over its own row (writeRecord), else the
          // next Save keeps it as a new drawing.
          const r = await writeRecord(p, id, drawingName(p));
          if (!r.ok) return false;
          if (stillLoaded()) setProject(prev => mergeSavedPaths(prev, r.safe));
          return true;
        } catch (err) {
          console.error("Floor plan save failed:", err);
          return false;
        }
      });
      if (ok) onSaved?.();
    } else onSaved?.(); // no row yet: the sheet carries its frame into the first Save
    // Items the re-map left outside the drawing area: say so once the new plan is showing.
    if (outside) setTimeout(() => window.alert(outsideNote(outside, scale, manual)), 0);
  };

  // Save As: store the current canvas as a new named project (new cloud row)
  // Try mode: a copy keeps the original, so its symbols count twice.
  const saveProjectAs = (name) => {
    if (openStateRef.current !== "ready") return Promise.resolve(false);
    return enqueueSave(useEditor.getState().project, ({ p, stillLoaded }) => {
      if (readOnlyRef.current) return false; // lapsed: read-only
      if (tryUsageRef.current.blocksSave(null)) { tryPrompt.show(LOCKED.limit); return false; }
      return insertAsNewProject(p, name || p.meta?.projectName || defaultDrawingName(), { stillLoaded, rename: true });
    });
  };

  // Insert `p` as a new project row named `name`. Used by Save As and when a
  // save keeps its work as a new drawing (rename: true -- the editor takes the
  // new name), and by the first Save of a new drawing (rename: false -- a name
  // typed while it waited is kept).
  // Saved to this device at once with the id the new row will have, and
  // uploaded by the outbox (lib/device/outbox). Until it is, the version is
  // unknown (undefined): later saves of it join the waiting upload.
  const insertAsNewProject = async (p, name, { stillLoaded, rename }) => {
    try {
      const id = newDrawingId();
      const imports = importsRef.current;
      retryOriginalPdfs(p);
      const data = await toDeviceForm({ ...p, meta: { ...p.meta, projectName: name } });
      const { tag } = await queueSave({ id, name, data, kind: "insert" });
      importsSaved(imports);
      noteTag(tag, false);
      versionsRef.current.set(id, undefined);
      const safe = null;
      // A new drawing's crash-recovery backup is saved work from now on.
      if (newKeyRef.current && readDraft(NEW_DRAFT_KEY)?.sessionKey === newKeyRef.current) {
        removeDraft(NEW_DRAFT_KEY);
      }
      if (stillLoaded()) {
        // Set the ref now, not on the next render: a save queued behind this
        // one must update this row, not insert another. The project in the
        // store is stamped with the row at once for the same reason (the save
        // guard, writeRecord).
        currentProjectIdRef.current = id;
        newKeyRef.current = null;
        lastTagRef.current = tag;
        setCurrentProjectId(id);
        setSyncState(syncLabel(id));
        // Merged into the live project, so edits made while this save waited
        // on an upload survive.
        setProject(prev => ({
          ...mergeSavedPaths({
            ...prev,
            meta: { ...prev.meta, projectName: rename ? name : (prev.meta.projectName || name) },
          }, safe),
          _recordId: id,
        }));
      }
      confirmSaved();
      return true;
    } catch (err) {
      alert("Save failed: " + (err.message || err));
      return false;
    }
  };

  // Open the saved drawing `id` in this editor. Until it arrives the editor
  // shows "Opening drawing…" and nothing can be edited or saved (openState).
  // Only the newest open, in an editor still on screen, may land: an answer
  // that comes back after the editor closed or after a newer open is dropped,
  // so a slow connection can never put one drawing into another's editor.
  // initial: the open this editor was started for. It may offer the
  // crash-recovery backup, and if it fails it offers Retry or Back instead of
  // leaving a blank sheet that looks like the drawing.
  //
  // A drawing kept on this device (lib/device/drawings) opens at once from
  // that copy, editable straight away, and the server's version is checked in
  // the background (checkLatest). One that isn't is fetched as before, behind
  // "Opening drawing…". Plan images never hold up the open: they are shown
  // from this device's copies, or arrive in the background (linkPlansLater).
  const openSeqRef = useRef(0);
  const openProjectById = async (id, { initial = false } = {}) => {
    setStartedNew(false); // a saved drawing keeps whatever presets it has
    const seq = ++openSeqRef.current;
    const live = () => aliveRef.current && openSeqRef.current === seq;
    const uid = uidRef.current;

    // ---- This device's copy, if it has one ----
    let local = null, waiting = null;
    try {
      local = uid ? await deviceDrawing(uid, id) : null;
      waiting = uid ? (await pendingSaves(uid)).find(e => e.id === id) || null : null;
    } catch { local = null; waiting = null; }
    if (!live()) return;
    // A save of it still waiting is the newest work on this device.
    const kept = waiting && waiting.data ? waiting.data : local && local.data;
    if (kept) {
      // Nothing of this drawing goes up while its latest version is checked.
      holdSync(id);
      let shown = null;
      try {
        const np = normaliseProject(await fromDeviceForm(kept));
        const links = await cachedPlanLinks(collectImagePaths(np));
        shown = { ...linkPlans(np, links), activeSheetId: np.sheets[0].id, _recordId: id };
      } catch (err) {
        console.warn("device copy unreadable:", err?.message || err);
      }
      if (!live()) { releaseSync(id); return; }
      if (shown) {
        // Based on the version its waiting save was (if it has one), else the
        // version this copy is.
        const version = waiting ? waiting.base : local.version;
        showOpened(id, shown, version, initial, waiting ? waiting.tag : null);
        // A new drawing still waiting to upload has no server copy yet.
        if (waiting && waiting.kind === "insert") releaseSync(id);
        else checkLatest(id, seq, editSignature(shown), version, Boolean(waiting));
        return;
      }
      releaseSync(id);
    }

    // ---- Not on this device: fetched, as before ----
    setOpenState("opening");
    let loaded = null, version = null, missing = false;
    try {
      const rec = await getProjectRecord(id, { timeoutMs: 60000 });
      if (!live()) return;
      if (!rec || !rec.data) {
        missing = true;
      } else {
        const np = normaliseProject(rec.data);
        const links = await cachedPlanLinks(collectImagePaths(np));
        if (!live()) return;
        // Always open on the first drawing (ground floor), regardless of which
        // sheet was active when the project was last saved. Stamped with its
        // row: only this work may be saved over it (writeRecord).
        loaded = { ...linkPlans(np, links), activeSheetId: np.sheets[0].id, _recordId: id };
        version = rec.version;
        if (uid) rememberDrawing(uid, id, { name: rec.data?.meta?.projectName || "", data: rec.data, version });
      }
    } catch (err) {
      console.warn("Open failed:", err?.message || err);
      if (looksLikeNoSignal(err)) noteServer(false);
      if (!live()) return;
    }
    if (!loaded) {
      if (initial) { setOpenState(missing ? "missing" : "failed"); return; }
      setOpenState("ready"); // the drawing already on screen stays
      alert(missing ? "Could not find that project." : "Open failed.");
      return;
    }
    noteServer(true);
    showOpened(id, loaded, version, initial, null, true);
  };

  // Put an opened drawing on screen (either path above). fromServer: just
  // fetched from the server, so its version is confirmed; from this device's
  // copy it isn't, until checkLatest hears back.
  const showOpened = (id, loaded, version, initial, tag = null, fromServer = false) => {
    setConfirmed(fromServer);
    openedSigRef.current = editSignature(loaded);
    versionsRef.current.set(id, version);
    lastTagRef.current = null;
    noteTag(tag);
    // A new drawing on screen: nothing typed in its quote yet (the quote
    // closes, and so saves, before another drawing can open).
    quoteUnsavedRef.current = false;
    clearTimeout(quoteTimer.current); quoteTimer.current = null;
    setQuoteSave("idle");
    // Read now, before this drawing's own backup is written over the draft.
    const offer = initial ? draftOfferOnOpen(id, version, loaded) : null;
    importsSaved(importsRef.current);
    if (initial && (!offer || offer.fromUnsaved)) offerImportedPlan(id, version, loaded, Boolean(offer));
    // Bumped only when the project actually arrives: a save asked for before
    // this never binds to or merges into it, while a save that finishes
    // first -- or an open that fails -- still binds to the drawing on screen.
    loadGenRef.current += 1;
    setProject(loaded);
    currentProjectIdRef.current = id;
    setCurrentProjectId(id);
    setSyncState(syncLabel(id));
    setOpenNote("");
    setOpenState("ready");
    setShowProjects(false);
    setHistory([]); setFuture([]);
    setRecovery(offer);
    setTimeout(fitToScreen, 50);
    linkPlansLater();
  };

  // The server's version of a drawing opened from this device's copy. If it
  // is newer and nothing has been changed here since it was shown, the newer
  // version replaces it on screen. If something has (or this device had a
  // save of its own waiting), the work here is kept: when it goes up, the
  // outbox finds the newer version and saves it as "(copy)" -- the drawing
  // safety rule. With no signal, the device copy simply carries on, and the
  // check runs again when signal returns (the signal effect below).
  // sigShown: editSignature of the drawing as it was put on screen.
  const checkingRef = useRef(false);
  const checkLatest = async (id, seq, sigShown, version, hadWaiting) => {
    const live = () => aliveRef.current && openSeqRef.current === seq;
    checkingRef.current = true;
    try {
      const rec = await getProjectRecord(id, { timeoutMs: 60000 });
      noteServer(true);
      if (!live()) return;
      if (!rec || !rec.data) {
        setConfirmed("gone");
        setOpenNote("This drawing has been deleted somewhere else. Saving keeps your work as a new drawing.");
        return;
      }
      if (rec.version === version) { setConfirmed(true); return; } // this device's copy is the latest
      const edited = editSignature(useEditor.getState().project) !== sigShown;
      if (hadWaiting || edited) {
        setOpenNote("A newer version of this drawing was saved on another device. Your changes here will be saved as a copy.");
        return;
      }
      // Nothing changed here: a save asked for since holds nothing new.
      if (await discardSave(id, lastTagRef.current)) lastTagRef.current = null;
      const np = normaliseProject(rec.data);
      const links = await cachedPlanLinks(collectImagePaths(np));
      if (!live() || editSignature(useEditor.getState().project) !== sigShown) return;
      versionsRef.current.set(id, rec.version);
      const latest = {
        ...linkPlans(np, links),
        activeSheetId: np.sheets[0].id,
        _recordId: id,
      };
      setProject(prev => ({
        ...latest,
        activeSheetId: np.sheets.some(s => s.id === prev.activeSheetId) ? prev.activeSheetId : np.sheets[0].id,
      }));
      openedSigRef.current = editSignature(latest);
      // A backup on offer was made on the version just replaced: it can still
      // become a new drawing, but no longer goes back into this one.
      setRecovery(r => (r && r.kind === "restore" && r.projectId === id ? (onOpenAsNew ? { ...r, kind: "new", fromUnsaved: false } : null) : r));
      setHistory([]); setFuture([]);
      setSyncState(syncLabel(id));
      setConfirmed(true);
      const uid = uidRef.current;
      if (uid) rememberDrawing(uid, id, { name: rec.data?.meta?.projectName || "", data: rec.data, version: rec.version });
      setOpenNote("Updated to the latest version from the server.");
      setTimeout(() => setOpenNote(n => (n.startsWith("Updated to the latest") ? "" : n)), 4000);
      linkPlansLater();
    } catch (err) {
      // No signal: carry on with this device's copy.
      console.warn("latest version check failed:", err?.message || err);
      if (looksLikeNoSignal(err)) noteServer(false);
    } finally {
      checkingRef.current = false;
      releaseSync(id);
    }
  };

  // Signal gone or back (lib/device/connection): the status follows at once.
  // Back, and the drawing on screen came from this device's copy without
  // being checked (and nothing of it waits to upload, which would confirm
  // it): checked now.
  useEffect(() => subscribeSignal((now) => {
    setSignal(now);
    const id = currentProjectIdRef.current;
    if (!now || !id || confirmedRef.current || checkingRef.current || openStateRef.current !== "ready") return;
    if (outboxStatus(id)) return;
    if (!versionsRef.current.has(id) || versionsRef.current.get(id) === undefined) return;
    checkLatest(id, openSeqRef.current, openedSigRef.current, versionsRef.current.get(id), false);
  }), []); // eslint-disable-line react-hooks/exhaustive-deps -- refs and stable setters only

  // Plans without a link yet: images from this device's copies or downloaded
  // once (planCache), each shown as it arrives; original PDFs from the kept
  // copy if any, else a signed link as before, kept for next time in the
  // background. Never holds anything up; tried again when signal returns.
  const linkPlansLater = () => {
    const gen = loadGenRef.current;
    const ok = () => aliveRef.current && loadGenRef.current === gen;
    const p = useEditor.getState().project;
    const sheets = p?.sheets || [];
    const images = sheets.map(s => s.bgImage).filter(bg => bg && bg.path && !bg.src).map(bg => bg.path);
    const pdfs = sheets.map(s => s.bgImage).filter(bg => bg && bg.pdfPath && !bg.pdfSrc).map(bg => bg.pdfPath);
    if (images.length) {
      planLinks(images, { onEach: (path, link) => { if (ok()) setProject(prev => linkPlans(prev, new Map([[path, link]]))); } })
        .catch(() => {});
    }
    if (pdfs.length) {
      (async () => {
        const kept = await cachedPlanLinks(pdfs);
        const missing = pdfs.filter(x => !kept.has(x));
        const signed = missing.length ? await signPlanImages(missing) : new Map();
        if (ok()) setProject(prev => linkPlans(prev, new Map([...signed, ...kept])));
        if (missing.length) planLinks(missing).catch(() => {});
      })().catch(() => {});
    }
  };
  useEffect(() => {
    const again = () => linkPlansLater();
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- reads the store, not props

  // A plan on this drawing wouldn't load and its link has been made again
  // (lib/device/planCache repairPlan): the new one takes its place.
  useEffect(() => subscribePlanLinks((path, link, old) => setProject(prev => {
    let changed = false;
    const fresh = (src) => !src || src === old;
    const sheets = (prev?.sheets || []).map(s => {
      const bg = s.bgImage;
      if (!bg) return s;
      const patch = {
        ...(bg.path === path && fresh(bg.src) ? { src: link } : {}),
        ...(bg.pdfPath === path && fresh(bg.pdfSrc) ? { pdfSrc: link } : {}),
      };
      if (!Object.keys(patch).length) return s;
      changed = true;
      return { ...s, bgImage: { ...bg, ...patch } };
    });
    return changed ? { ...prev, sheets } : prev;
  })), []); // eslint-disable-line react-hooks/exhaustive-deps -- reads the store, not props

  // Once the drawing is up and nothing is happening, fetch the code the PDF
  // downloads, the quote, the sketch tool and PDF plans use, so they work
  // later without signal (lib/device/warmUp.js).
  useEffect(() => {
    if (openState !== "ready") return;
    return warmUpOffline({ delayMs: 5000 });
  }, [openState]);

  // Saves reaching the server (lib/device/outbox): the editor catches up.
  useEffect(() => subscribeOutbox((ev) => {
    const cur = currentProjectIdRef.current;
    if (ev.type === "status") {
      if (!ev.id || ev.id === cur) setSyncState(syncLabel(cur));
      return;
    }
    // The account wouldn't take this drawing's save (over the trial limit,
    // or no active subscription): it stays on this device; say why.
    if (ev.type === "refused") {
      if (ev.id === cur) tryPrompt.show(refusedPrompt(ev.reason, access.symbolLimit));
      return;
    }
    if (ev.previousId !== cur && ev.id !== cur) return; // another drawing
    // Not this editor's work (the same drawing saved in another tab): this
    // editor stays on the version it had, so its next save can't write over
    // that one (it becomes a copy).
    if (!ev.tag || !myTagsRef.current.has(ev.tag)) return;
    versionsRef.current.set(ev.id, ev.version);
    if (ev.id !== ev.previousId) {
      // Now a different row: the copy, or the id the database chose.
      versionsRef.current.delete(ev.previousId);
      currentProjectIdRef.current = ev.id;
      setCurrentProjectId(ev.id);
    }
    setProject(prev => {
      if (prev._recordId !== ev.previousId && prev._recordId !== ev.id) return prev;
      const next = { ...mergeSavedPaths(prev, ev.safe), _recordId: ev.id };
      return ev.type === "copied" ? { ...next, meta: { ...next.meta, projectName: ev.name } } : next;
    });
    setSyncState(syncLabel(ev.id));
    setConfirmed(true); // the server has this editor's latest save
    tryUsageRef.current.refresh(); // Try mode: the saved totals just changed
    if (ev.type === "copied") {
      const why = ev.reason === "deleted"
        ? "This drawing was deleted somewhere else after it was opened here, so your version can't go back into it."
        : "This drawing was changed somewhere else (another tab or device) after it was opened here, so your version can't replace it.";
      setTimeout(() => window.alert(`${why}\n\nYour work has been saved as a new drawing, "${ev.name}". The other drawing hasn't been changed.`), 0);
    }
  }), []); // eslint-disable-line react-hooks/exhaustive-deps -- refs and stable setters only
  // "Retry" after a failed first open.
  const retryOpen = () => {
    if (initialTarget?.projectId) openProjectById(initialTarget.projectId, { initial: true });
  };

  const deleteProjectById = async (id) => {
    try {
      // Note the project's stored files before its row goes.
      let paths = [];
      try {
        const data = await getProjectData(id);
        if (data) paths = collectImagePaths(normaliseProject(data));
      } catch { /* still delete the row even if we can't read it */ }
      await deleteProjectRow(id);
      // Nor kept on this device any more, nor any save of it still waiting.
      forgetDrawing(uidRef.current, id);
      forgetSaves(id);
      // Then, in the background, remove only the files nothing still uses.
      // Checked once this tab's saves have settled: a Save As still waiting on
      // an upload is about to insert a row that shares these files. Kept: any
      // file a remaining row refers to (a Save As copy shares its source's
      // files), the canvas shows (a deleted open drawing stays on screen and
      // can be saved again), or a save waiting on this device will refer to.
      if (paths.length) {
        whenSavesSettled()
          .then(async () => {
            const onCanvas = new Set(collectImagePaths(projectRef.current));
            const waiting = new Set((await pendingSaves(uidRef.current)).flatMap(e => collectImagePaths(e.data)));
            return unreferencedPlanPaths(paths.filter(path => !onCanvas.has(path) && !waiting.has(path)));
          })
          .then(deletePlanImages);
      }
      await refreshProjectList();
      if (currentProjectIdRef.current === id) {
        // Saved again, it becomes a new drawing.
        currentProjectIdRef.current = null;
        setCurrentProjectId(null);
      }
    } catch (err) {
      alert("Delete failed.");
    }
  };

  const newProject = () => {
    if (placed.length && !confirm("Start a new blank project? Unsaved changes to the current drawing will be lost.")) return;
    loadGenRef.current += 1; // see enqueueSave
    setProject(freshProject());
    setStartedNew(true);
    currentProjectIdRef.current = null;
    setCurrentProjectId(null);
    newKeyRef.current = newSessionKey();
    importsSaved(importsRef.current);
    setHistory([]); setFuture([]);
    setShowProjects(false);
    setTimeout(fitToScreen, 50);
  };

  // On entry from the dashboard: open a project, start fresh, or import.
  const didInit = useRef(false);
  useEffect(() => {
    if (didInit.current || !initialTarget) return;
    didInit.current = true;
    const t = initialTarget;
    loadGenRef.current += 1; // see enqueueSave
    // A blank sheet first, whatever the store still holds from the drawing
    // before (it outlives the editor), so nothing of another drawing is ever
    // in this editor, even behind "Opening drawing…".
    setProject(freshProject());
    setCurrentProjectId(null);
    if (t.mode === "open" && t.projectId) {
      openProjectById(t.projectId, { initial: true });
      return;
    }
    newKeyRef.current = newSessionKey();
    setStartedNew(true);
    if (t.category) setActiveCategory(t.category);
    if (t.mode === "import") setTimeout(() => fileInputRef.current?.click(), 250);
    setTimeout(fitToScreen, 60);
    if (t.restoreUnsaved) openHandedBackup();
    else {
      const offer = draftOfferOnNew();
      setRecovery(offer);
      if (!offer) offerImportedPlanOnNew();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A new drawing keeps a copy of the account's Presets & pricing as they are
  // now (lib/boqTemplate.js presetsSnapshot), and its quote is first built
  // from that copy, so presets changed later on the dashboard never reach
  // it. Only once the presets are really known (presetsReady), never from the
  // built-in defaults by mistake; never on a drawing that already has a copy
  // or a started quote, nor on one opened from the saved drawings.
  useEffect(() => {
    if (!startedNew || !presetsReady || readOnly) return;
    if (!project || project.quotePresets || project.boq) return;
    const copy = presetsSnapshot(accountPresets, accountPresetPrefs);
    setProject(p => (p && !p.quotePresets && !p.boq ? { ...p, quotePresets: copy } : p));
  }, [startedNew, presetsReady, readOnly, project, accountPresets, accountPresetPrefs, setProject]);

  // ---- Crash recovery: keep a local draft so work is never lost -------------
  // A backup is only offered once the drawing on screen has settled (opened,
  // or started new), never on a timer, and only ever restored into the
  // drawing it is a backup of: same id, and the version that just opened. An
  // unsaved new drawing's backup found while a saved drawing opens -- or one
  // made on an older version -- is offered as "Open as a new drawing", which
  // gives it a row of its own (see the draft keys at the top of this file).
  const projectRef = useRef(project); projectRef.current = project;
  const currentProjectIdRef = useRef(currentProjectId); currentProjectIdRef.current = currentProjectId;
  const draftTimer = useRef(null);
  const [recovery, setRecovery] = useState(null);
  const recoveryRef = useRef(recovery); recoveryRef.current = recovery;
  // A backup being looked at or on offer isn't written over by the drawing
  // just as it opened (nothing new in that): a second crash before Restore is
  // pressed would lose it. The first change made here is backed up as usual.
  const lookingRef = useRef(false);
  const backupHeld = () => Boolean(currentProjectIdRef.current && (lookingRef.current || recoveryRef.current))
    && editSignature(useEditor.getState().project) === openedSigRef.current;
  const planUnsaved = () => importsRef.current > savedImportsRef.current;
  const countPlaced = (p) => (p?.sheets || []).reduce((n, s) => n + ((s.placed && s.placed.length) || 0), 0);

  // ---- The quote saves itself ---------------------------------------------
  // What's typed in the quote is part of the drawing. A saved drawing is saved
  // QUOTE_SAVE_MS after the quote stops changing, and at once when the quote
  // closes. One never saved isn't (that would make a new drawing): the quote
  // says so. With a save still to make when the page goes, it's started, the
  // browser asks before leaving, and the backup is written at once
  // (backupNow), so reopening offers it back (draftOfferOnOpen).
  //   quoteSave: "idle" | "pending" | "saving" | "saved" | "failed" | "blocked"
  const QUOTE_SAVE_MS = 1200;
  const quoteTimer = useRef(null);
  const quoteSavingRef = useRef(false);
  // Typed in the quote since it was last saved (kept in the backup).
  const quoteUnsavedRef = useRef(false);
  const [quoteSave, setQuoteSave] = useState("idle");
  const saveQuoteNow = async () => {
    clearTimeout(quoteTimer.current); quoteTimer.current = null;
    const id = currentProjectIdRef.current;
    if (!id || readOnlyRef.current || openStateRef.current !== "ready") return;
    // Try mode over the limit: the account would refuse it (and Save says why).
    if (tryUsageRef.current.blocksSave(id)) { setQuoteSave("blocked"); return; }
    quoteSavingRef.current = true;
    setQuoteSave("saving");
    let ok = false;
    try { ok = (await saveProject()) !== false; } catch { ok = false; }
    quoteSavingRef.current = false;
    if (ok && !quoteTimer.current) quoteUnsavedRef.current = false;
    // Typed again while that saved: its own save is on the way.
    if (!quoteTimer.current) setQuoteSave(ok ? "saved" : "failed");
  };
  const saveQuoteNowRef = useRef(saveQuoteNow);
  saveQuoteNowRef.current = saveQuoteNow;
  onQuoteChangeRef.current = (before, after) => {
    // Opening a drawing's first quote only builds it: nothing typed yet.
    if (!before || before === after || JSON.stringify(before) === JSON.stringify(after)) return;
    if (readOnlyRef.current) return;
    quoteUnsavedRef.current = true;
    if (!currentProjectIdRef.current) return; // never saved: the quote says so
    setQuoteSave("pending");
    clearTimeout(quoteTimer.current);
    quoteTimer.current = setTimeout(() => saveQuoteNowRef.current(), QUOTE_SAVE_MS);
  };
  const closeQuote = () => {
    setShowBoq(false);
    if (quoteTimer.current) saveQuoteNow();
  };
  // The backup, written now (the debounced one below may not have run yet).
  const backupNow = () => {
    if (!didInit.current || openStateRef.current !== "ready") return;
    const p = useEditor.getState().project;
    if (!p || (countPlaced(p) === 0 && !(p.sheets || []).some(s => s && s.bgImage) && !p.boq)) return;
    if (backupHeld()) return;
    const draft = { savedAt: Date.now(), quoteUnsaved: quoteUnsavedRef.current, planUnsaved: planUnsaved(), project: stripImagesForDraft(p) };
    const id = currentProjectIdRef.current;
    if (id) writeSavedDraft({ projectId: id, version: versionsRef.current.get(id) ?? null, ...draft });
    else writeDraft(NEW_DRAFT_KEY, { projectId: null, sessionKey: newKeyRef.current, ...draft });
  };
  const backupNowRef = useRef(backupNow);
  backupNowRef.current = backupNow;
  useEffect(() => {
    const beforeUnload = (e) => {
      if (!quoteTimer.current && !quoteSavingRef.current) return;
      saveQuoteNowRef.current();
      e.preventDefault(); e.returnValue = "";
    };
    const pageHide = () => backupNowRef.current();
    const hidden = () => { if (document.visibilityState === "hidden") backupNowRef.current(); };
    window.addEventListener("beforeunload", beforeUnload);
    window.addEventListener("pagehide", pageHide);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      window.removeEventListener("pagehide", pageHide);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, []);

  // Debounced local autosave — survives tab crashes / reloads (esp. on iPad).
  // Not while a drawing is opening: there is nothing of it to back up yet.
  useEffect(() => {
    if (!didInit.current || openState !== "ready") return;
    if (countPlaced(project) === 0 && !bgImage && !project.boq) return;
    if (draftTimer.current) clearTimeout(draftTimer.current);
    draftTimer.current = setTimeout(() => {
      // Saved since this was scheduled: the next change backs it up by its id.
      if (!currentProjectId && currentProjectIdRef.current) return;
      if (backupHeld()) return;
      // Strip ALL image bytes (not just migrated ones) so the draft is a few
      // KB and reliably fits in localStorage — otherwise a freshly-imported
      // plan made the draft several MB, it silently failed, and a crash then
      // lost the user's work entirely.
      const draft = { savedAt: Date.now(), quoteUnsaved: quoteUnsavedRef.current, planUnsaved: planUnsaved(), project: stripImagesForDraft(project) };
      if (currentProjectId) {
        writeSavedDraft({ projectId: currentProjectId, version: versionsRef.current.get(currentProjectId) ?? null, ...draft });
      } else {
        writeDraft(NEW_DRAFT_KEY, { projectId: null, sessionKey: newKeyRef.current, ...draft });
      }
    }, 800);
    return () => { if (draftTimer.current) clearTimeout(draftTimer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, currentProjectId, bgImage, openState]);

  // What to offer once saved drawing `id` has opened at `version` (loaded):
  //   - its own backup, to Restore into it, when that holds more work and was
  //     made on the version that just opened;
  //   - the same backup made on an older version (or by the editor before
  //     this one, which didn't record it), as a new drawing: restoring it
  //     here would replace a newer save;
  //   - else this device's unsaved new drawing, as a new drawing.
  // Lapsed accounts can't save, so nothing is offered.
  const draftOfferOnOpen = (id, version, loaded) => {
    if (readOnlyRef.current) return null;
    const own = readSavedDraft(id);
    if (own) {
      const ownWork = (own.project._recordId ?? id) === id;
      const sameVersion = own.version != null && own.version === version;
      const more = countPlaced(own.project) > countPlaced(loaded);
      // Typed in the quote, and the page went before it saved.
      const quote = ownWork && sameVersion && own.quoteUnsaved === true
        && JSON.stringify(own.project.boq ?? null) !== JSON.stringify(loaded?.boq ?? null);
      if (more || quote) {
        if (ownWork && sameVersion) return { kind: "restore", projectId: id, project: own.project, savedAt: own.savedAt };
        if (more && onOpenAsNew) return { kind: "new", project: own.project, savedAt: own.savedAt, fromUnsaved: false };
      }
    }
    const unsaved = onOpenAsNew ? readUnsavedDraft() : null;
    if (unsaved && countPlaced(unsaved.project) > 0) {
      return { kind: "new", project: unsaved.project, savedAt: unsaved.savedAt, fromUnsaved: true };
    }
    return null;
  };
  // What to offer a new drawing: this device's unsaved new drawing, to Restore
  // into it (it has no row either).
  const draftOfferOnNew = () => {
    if (readOnlyRef.current) return null;
    const unsaved = readUnsavedDraft();
    if (unsaved && countPlaced(unsaved.project) > 0) {
      return { kind: "restore", projectId: null, project: unsaved.project, savedAt: unsaved.savedAt, sessionKey: unsaved.sessionKey || null };
    }
    return null;
  };

  // The same two, for a backup holding a plan that was imported and never
  // saved (the page went first), with or without symbols on it. Asked after
  // the drawing is up: this device's copy of the plan is looked for first.
  // instead: an unsaved new drawing is already on offer, and only this
  // drawing's own backup comes before that.
  const offerImportedPlan = async (id, version, loaded, instead) => {
    if (readOnlyRef.current) return;
    const gen = loadGenRef.current + 1; // showOpened is about to move it on
    const own = readSavedDraft(id);
    const unsaved = onOpenAsNew && !instead ? readUnsavedDraft() : null;
    lookingRef.current = true;
    try {
      let offer = null;
      if (own && (await hasUnsavedPlan(own, loaded))) {
        const ownWork = (own.project._recordId ?? id) === id;
        const sameVersion = own.version != null && own.version === version;
        if (ownWork && sameVersion) offer = { kind: "restore", projectId: id, project: own.project, savedAt: own.savedAt, plan: true };
        else if (onOpenAsNew) offer = { kind: "new", project: own.project, savedAt: own.savedAt, fromUnsaved: false, plan: true };
      }
      if (!offer && unsaved && (await hasUnsavedPlan(unsaved, null))) {
        offer = { kind: "new", project: unsaved.project, savedAt: unsaved.savedAt, fromUnsaved: true, plan: true };
      }
      if (offer && aliveRef.current && loadGenRef.current === gen) {
        // A newer version came while this looked: not back into this one.
        if (offer.kind === "restore" && versionsRef.current.get(id) !== version) {
          if (!onOpenAsNew) return;
          offer = { ...offer, kind: "new", fromUnsaved: false };
        }
        recoveryRef.current = offer;
        setRecovery(offer);
      }
    } catch (err) {
      console.warn("backup not looked at:", err?.message || err);
    } finally {
      lookingRef.current = false;
    }
  };
  const offerImportedPlanOnNew = async () => {
    if (readOnlyRef.current) return;
    const gen = loadGenRef.current;
    const unsaved = readUnsavedDraft();
    try {
      if (!unsaved || !(await hasUnsavedPlan(unsaved, null))) return;
    } catch { return; }
    if (!aliveRef.current || loadGenRef.current !== gen || currentProjectIdRef.current || importsRef.current) return;
    setRecovery({ kind: "restore", projectId: null, project: unsaved.project, savedAt: unsaved.savedAt, sessionKey: unsaved.sessionKey || null, plan: true });
  };

  const restoreDraft = async () => {
    const r = recovery;
    if (!r) return;
    if (r.kind === "new") { openBackupAsNew(r); return; }
    const gen = loadGenRef.current;
    // The draft stores only Storage paths, so re-mint signed URLs to render.
    const hydrated = await hydrateImages(r.project);
    // Only into the drawing it was offered for, and only if nothing else has
    // been put in the editor since.
    if (!aliveRef.current) return;
    if (loadGenRef.current !== gen || (currentProjectIdRef.current || null) !== (r.projectId || null)) {
      setRecovery(null);
      return;
    }
    loadGenRef.current += 1; // see enqueueSave
    // A plan it brings back still isn't saved.
    if (r.plan || (hydrated.sheets || []).some(s => s?.bgImage?.localImage && !s.bgImage.path)) importsRef.current += 1;
    setProject(r.projectId ? { ...asUnsaved(hydrated), _recordId: r.projectId } : asUnsaved(hydrated));
    if (!r.projectId && r.sessionKey) newKeyRef.current = r.sessionKey;
    setHistory([]); setFuture([]);
    setRecovery(null);
    setTimeout(fitToScreen, 60);
    linkPlansLater();
  };
  const dismissDraft = () => { recoveryRef.current = null; setRecovery(null); backupNow(); };

  // "Open as a new drawing": leave this drawing the usual way (a saved one is
  // saved on the way out), then the /new page opens the backup as an unsaved
  // new drawing (openHandedBackup). An unsaved new drawing's backup is read
  // there from its own draft; any other is handed over for this tab only.
  const openBackupAsNew = (r) => {
    setRecovery(null);
    leaveEditor(() => {
      try {
        if (r.fromUnsaved) window.sessionStorage.removeItem(HANDOFF_KEY);
        else window.sessionStorage.setItem(HANDOFF_KEY, JSON.stringify(r.project));
      } catch {
        if (!r.fromUnsaved) { window.alert("That backup couldn't be opened as a new drawing on this device."); return; }
      }
      onOpenAsNew?.();
    });
  };
  const openHandedBackup = async () => {
    let backup = null, sessionKey = null;
    try {
      backup = JSON.parse(window.sessionStorage.getItem(HANDOFF_KEY) || "null");
      window.sessionStorage.removeItem(HANDOFF_KEY);
    } catch { backup = null; }
    if (!backup) {
      const d = readUnsavedDraft();
      if (d) { backup = d.project; sessionKey = d.sessionKey || null; }
    }
    if (!backup || !Array.isArray(backup.sheets) || !backup.sheets.length) return;
    const gen = loadGenRef.current;
    const hydrated = await hydrateImages(backup);
    if (!aliveRef.current || loadGenRef.current !== gen || currentProjectIdRef.current) return;
    loadGenRef.current += 1; // see enqueueSave
    const sheets = hydrated.sheets;
    if (sheets.some(s => s && s.bgImage)) importsRef.current += 1; // nothing of it is saved yet
    setProject({ ...asUnsaved(hydrated), activeSheetId: sheets.some(s => s.id === hydrated.activeSheetId) ? hydrated.activeSheetId : sheets[0].id });
    if (sessionKey) newKeyRef.current = sessionKey;
    setHistory([]); setFuture([]);
    setTimeout(fitToScreen, 60);
    linkPlansLater();
  };

  // The status bar's "Not uploaded", tapped: why, and Subscribe. It tries
  // once more too, in case the account has changed since.
  const explainRefused = () => {
    tryPrompt.show(refusedPrompt(outboxReason(currentProjectIdRef.current), access.symbolLimit));
    syncNow();
  };

  // Where this drawing's save is, honestly (components/SheetParts.jsx
  // syncView): shown beside Save and in the status bar, in traffic-light
  // colours. Tapped: says why (refused), tries again now (waiting or stuck),
  // or says what it means.
  const sync = syncView({
    state: syncState,
    reason: currentProjectId ? outboxReason(currentProjectId) : null,
    signal,
    confirmed,
    saved: Boolean(currentProjectId),
  });
  const onSyncClick = () => {
    if (!sync) return;
    if (syncState === "refused") { explainRefused(); return; }
    if (syncState === "waiting" || syncState === "stuck" || syncState === "local") syncNow();
    setOpenNote(`${sync.text}. ${sync.detail.replace(/ Tap (to try now|for why)\.$/, "")}`);
  };
  // The quote's own line (components/SheetParts BillOfQuantities): saving,
  // then where the drawing's save is (the same words as the status bar), or
  // why it isn't saved -- never nothing.
  const quoteStatus = readOnly ? null
    : !currentProjectId ? { tone: "amber", text: "Not saved yet", detail: "This drawing hasn't been saved yet, so its quote hasn't either. Save the drawing to keep it.", action: "Save drawing", onAction: () => saveProject() }
    : quoteSave === "pending" || quoteSave === "saving" ? { tone: "amber", text: "Saving…", detail: "Saving this quote with the drawing." }
    : quoteSave === "failed" ? { tone: "red", text: "Couldn't save", detail: "This quote couldn't be saved. What you typed is still here.", action: "Try again", onAction: () => saveQuoteNow() }
    : quoteSave === "blocked" ? { tone: "red", text: "Not saved", detail: "This drawing is over the trial's symbol limit, so the quote can't be saved. What you typed is still here." }
    : sync ? { ...sync, onClick: onSyncClick }
    : null;

  // Try mode's Subscribe: save the drawing first (when the save is allowed) so
  // nothing is lost going through checkout, then open the Subscribe screen.
  const subscribeFromEditor = async () => {
    tryPrompt.hide();
    const hasWork = currentProjectIdRef.current || drawingSymbolCount(projectRef.current) > 0;
    if (hasWork && !tryUsageRef.current.blocksSave(currentProjectIdRef.current || null)) {
      try { await saveProject(); } catch { /* the local draft still holds it */ }
    }
    access.openSubscribe?.();
  };

  const exportJSON = () => {
    const data = JSON.stringify(asUnsaved(project), null, 2);
    const blob = new Blob([data], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = (meta.projectName || "plan").replace(/[^a-z0-9-_]+/gi, "_") + ".json";
    a.click();
  };
  const printSheet = () => {
    window.print();
  };

  const selectedItem = placed.find(p => p.id === selectedId);
  const selectedAnno = annotations.find(a => a.id === selectedAnnoId);
  const selectedCallout = selectedAnno && isCallout(selectedAnno) ? selectedAnno : null;
  const selectedZone = selectedAnno && isZone(selectedAnno) ? selectedAnno : null;

  // Cursor over viewport
  const viewportCursor =
    isPanning ? "grabbing" :
    (tool === "pan" || spacePressed) ? "grab" :
    tool === "wire" || tool === "duct" ? "crosshair" :
    tool === "wall" ? "crosshair" :
    tool === "note" ? "text" :
    tool === "callout" ? "crosshair" :
    tool === "zone" ? "crosshair" :
    tool === "stamp" ? "copy" :
    "default";

  // The current sheet's legend entries: each symbol once, and a custom box
  // or circle once per name (SheetParts legendItemsFor, shared with print).
  const legendItems = useMemo(() => legendItemsFor(placed), [placed]);

  // Title-block view: sheet name + drawing number come from the active sheet.
  // Leaving the editor must never lose a drawing. One that already has a cloud
  // row is saved on the way out, so the dashboard is always safe to click. One
  // that has never been saved has no row to write to, so it asks first rather
  // than silently creating or discarding anything.
  // `go` is where to (the dashboard, or a new drawing: openBackupAsNew).
  const leaveEditor = async (go) => {
    if (!go) return;
    // Still opening, or the open failed: there is no drawing here to keep.
    if (openStateRef.current !== "ready") { go(); return; }
    const p = useEditor.getState().project;
    const hasWork = countPlaced(p) > 0 || (p?.sheets || []).some(s => s && s.bgImage) || Boolean(p?.boq);
    if (readOnlyRef.current) { // lapsed: nothing can be saved
      if (lapsedWhileOpen.current && hasWork &&
          !confirm("Your account is now view-only, so any changes since your last save can't be saved. Download or print a copy from this screen first if you need them. Leave anyway?")) return;
      go();
      return;
    }
    if (hasWork) {
      if (currentProjectIdRef.current) {
        // Over its own row only; otherwise kept as a new drawing (saveProject).
        const ok = await saveProject();
        if (ok === false && !confirm("Your changes couldn't be saved. Leave anyway?")) return;
      } else if (!confirm("This drawing hasn't been saved yet. Leave without saving?")) {
        return;
      }
    }
    go();
  };
  const leaveToDashboard = () => leaveEditor(onHome);
  // The rail: anywhere in the app, the drawing saved (or asked about) first.
  const leaveTo = (href) => leaveEditor(onNavigate ? () => onNavigate(href) : href === "/" ? onHome : null);

  // ---- Floor plan round trip -----------------------------------------------
  // The sheet's plan came from a sketch when the sheet carries its sketchId (an
  // import clears it). Edit floor plan saves the drawing, then opens that
  // sketch over the editor; Back to drawing / Use this plan there updates this
  // same sheet at the plan's true scale (applyFloorPlan): the frame is kept
  // when it still fits, else symbols move with the plan, so they stay put on it.
  const openFloorPlan = (sketchId) => {
    setFloorPlanArgs({
      openSketchId: sketchId || null,
      // The ref: Edit floor plan saves first, and that save may have made
      // this a new drawing since this render.
      linkProject: currentProjectIdRef.current,
      linkSheet: activeSheet?.id || null,
      linkName: meta.projectName || "Floor plan",
    });
    setFloorPlanOpen(true);
  };
  const planFromSketch = Boolean(activeSheet?.sketchId && activeSheet?.bgImage);
  const editFloorPlan = async () => {
    const id = activeSheet?.sketchId;
    if (!id) return;
    // This device's copy of the sketch (lib/device/sketches.js), so the floor
    // plan opens with no signal too.
    let data = null;
    try { data = (await openSketch(id))?.data || null; }
    catch (err) { alert("Couldn't open the floor plan. Check your connection and try again."); return; }
    if (!data) { setPlanGone(true); return; }
    await saveProject();
    openFloorPlan(id);
  };

  // Status bar: the keys for what is happening now, as key caps
  // (components/Shortcuts.jsx StatusHint); on touch, what to tap or drag.
  const act = TOUCH ? "Tap" : "Click";
  const deselect = TOUCH ? [] : [["del", "to delete"], ["esc", "deselect"]];
  const statusParts = spacePressed ? ["Drag to pan", "let go of Space to stop"]
    : tool === "wall" ? (wallDraft ? [`${act} to set the end point`, !TOUCH && ["shift", "any angle"], !TOUCH && ["esc", "cancel"]] : [`${act} to start a wall`, !TOUCH && ["esc", "exit"]])
    : tool === "duct" ? [lineDraft ? `${act} the end of the duct` : `${act} a symbol or the plan to start the duct`, !TOUCH && lineDraft && ["shift", "keep it straight"], !TOUCH && ["esc", lineDraft ? "cancel" : "stop"]]
    : drawingLine ? [lineDraft ? `${act} the next point, double-${act.toLowerCase()} to finish` : `${act} a symbol or the plan to start the ${tool}`, !TOUCH && lineDraft && ["enter", "finish"], !TOUCH && ["esc", lineDraft ? "cancel" : "stop"]]
    : tool === "note" ? [`${act} the drawing to add a note`, !TOUCH && ["esc", "cancel"]]
    : tool === "callout" ? [calloutTip ? `${act} where the box goes` : `${act} the spot to point at`, !TOUCH && ["esc", "cancel"]]
    : tool === "zone" ? [zoneDraft && zoneDraft.points.length >= 3 ? `${act} the next corner, or the first one to close` : `${act} each corner of the area`, !TOUCH && ["shift", "keep it straight"], !TOUCH && zoneDraft && ["enter", "close"], !TOUCH && ["esc", "cancel"]]
    : tool === "stamp" ? [`${act} the drawing to place another`, `${act.toLowerCase()} the tile again to stop`, !TOUCH && ["esc", "stop"]]
    : tool === "pan" ? (TOUCH ? ["Drag to pan", "pinch to zoom"] : ["Drag to pan", ["wheel", "to zoom"], ["v", "select"]])
    : selectedId ? (TOUCH ? ["Drag to move it", "drag the round handle to rotate"] : ["Drag to move it", ["r", "rotate 15°"], ...deselect])
    : selectedFurnId ? ["Drag to move it", TOUCH ? "drag its handles to rotate or resize" : null, ...deselect]
    : selectedZone ? ["Drag inside it to move it, a corner to reshape it, a + to add a corner", ...deselect]
    : selectedAnnoId && isCallout(annotations.find(a => a.id === selectedAnnoId)) ? ["Drag the box to move it, the dot to move the arrow, the corner to resize", ...deselect]
    : selectedAnnoId ? ["Drag the note or its arrow to move it", ...deselect]
    : selectedWireId && lineType(wires.find(w => w.id === selectedWireId)) === "duct" && !readOnly
      ? (TOUCH ? ["Drag the dot at either end to move it", "Delete is in the inspector"] : ["Drag the dot at either end to move it", ["shift", "keep it straight"], ...deselect])
    : selectedWireId ? (TOUCH ? ["Delete is in the inspector"] : deselect)
    : selectedWallId ? (TOUCH ? ["Wall selected"] : deselect)
    : TOUCH ? ["Drag symbols in from the palette", "tap to select", "pinch to zoom"]
    : ["Drag symbols in from the palette", ["w", "wire"], ["n", "note"], ["space+drag", "to pan"]];

  const displayMeta = useMemo(
    () => ({ ...meta, sheetName: activeSheet.name, drawingNumber: activeSheet.drawingNumber || "" }),
    [meta, activeSheet.name, activeSheet.drawingNumber]
  );

  return (
    <ProjectTitleBlockContext.Provider value={effectiveTitleBlock}>
    {/* The slim rail on the left (app consistency, batch 6), then the editor
        exactly as before -- its own colours and font, so the sheet looks the
        same; it just has the rail's 56px less room. */}
    <div className="w-full flex" style={{ height: "100dvh" }}>
    <AppRail slim current="drawings" timesheets={railAccount.timesheets} initials={railAccount.initials} onLeave={leaveTo} />
    <div className="flex-1 min-w-0 relative">
    <div className="w-full h-screen flex flex-col bg-slate-100 text-slate-900 dark:bg-[#0E141B] dark:text-slate-100 overflow-hidden select-none"
         style={{ height: "100dvh", fontFamily: "var(--font-inter), ui-sans-serif, system-ui, -apple-system, sans-serif" }}>

      {/* ==================== TOP BAR ==================== */}
      <TopBar
        meta={meta}
        trialPill={access.isTry ? <TryPill used={tryUsage.used} limit={tryUsage.limit} onSubscribe={subscribeFromEditor} /> : null}
        onHome={null}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onShowMeta={() => setShowMeta(true)}
        onImport={() => fileInputRef.current.click()}
        onCropScale={activeSheet?.bgImage ? adjustCropScale : null}
        onUndo={undo} onRedo={redo}
        onSave={saveProject} savedFlash={savedFlash}
        syncView={sync} onSyncClick={onSyncClick}
        onShowProjects={() => { refreshProjectList(); setShowProjects(true); }}
        onExportJSON={access.isTry ? () => tryPrompt.show(LOCKED.saveFile) : exportJSON}
        onPrint={access.isTry ? () => tryPrompt.show(LOCKED.export) : () => setPrintPreview(true)}
        colourMode={colourMode}
        onToggleColour={() => setProject(p => ({ ...p, colourMode: ({ navy: "colour", colour: "red", red: "mono", mono: "navy" })[p.colourMode || "colour"] }))}
        wireStrength={wireStrength}
        onWireStrength={setWireStrength}
        onNormalise={normaliseSizes}
        normaliseFlash={normaliseFlash}
        snapEnabled={snapEnabled}
        onToggleSnap={() => setSnapEnabled(s => !s)}
        onShowBoq={() => setShowBoq(true)}
        onShowNotes={() => setShowNotes(true)}
        onShowTitleBlock={() => setShowTitleBlock(true)}
        onEditFloorPlan={planFromSketch && !readOnly ? editFloorPlan : null}
        sidebarHidden={sidebarHidden}
        onToggleSidebar={() => setSidebarHidden(s => !s)}
        onShowShortcuts={() => setShortcutsOpen(true)}
        shortcutsOpen={shortcutsOpen}
      />
      <input ref={fileInputRef} type="file" accept="image/*,.pdf" className="hidden"
             onChange={(e) => { handleFile(e.target.files[0]); e.target.value = ""; }} />

      {paletteGhost && (() => {
        if (paletteGhost.furnitureId) {
          const fsym = findFurniture(paletteGhost.furnitureId);
          return (
            <div style={{ position: "fixed", left: paletteGhost.x, top: paletteGhost.y, transform: "translate(-50%,-50%)", pointerEvents: "none", zIndex: 2000 }}>
              <svg viewBox={FURNITURE_VIEWBOX} width="60" height="60"
                   style={{ color: FURNITURE_COLOUR, filter: "drop-shadow(0 3px 8px rgba(0,0,0,.35))", opacity: 0.95 }}>
                {fsym?.svg}
              </svg>
            </div>
          );
        }
        const cols = resolveColours(paletteGhost.symbolId, colourMode || "colour");
        const sym = findSymbol(paletteGhost.symbolId);
        return (
          <div style={{ position: "fixed", left: paletteGhost.x, top: paletteGhost.y, transform: "translate(-50%,-50%)", pointerEvents: "none", zIndex: 2000 }}>
            <svg viewBox={VIEWBOX} width="50" height="50"
                 style={{ color: cols.body, "--feeder": cols.feeder, filter: "drop-shadow(0 3px 8px rgba(0,0,0,.35))", opacity: 0.95 }}>
              {sym?.svg}
            </svg>
          </div>
        );
      })()}

      {recovery && (
        <div className="flex items-center flex-wrap gap-x-3 gap-y-1 px-4 py-2 bg-[#FFF7E6] border-b border-amber-300 text-[12px] text-amber-900">
          {/* A backup of another drawing (kind "new") never goes into this
              one: it can only become a new drawing of its own. */}
          <span className="font-semibold">{recovery.kind === "new"
            ? (recovery.fromUnsaved ? "Unsaved new drawing found on this device" : "Unsaved work from an older copy of this drawing")
            : "Recovered unsaved work"}</span>
          <span className="text-amber-700">
            {recovery.kind === "new" && recovery.project?.meta?.projectName ? `${recovery.project.meta.projectName} · ` : ""}
            {recovery.plan ? "Imported plan · " : ""}{countPlaced(recovery.project)} symbols · {new Date(recovery.savedAt).toLocaleString()}
          </span>
          <div className="ml-auto flex gap-2">
            <button onClick={restoreDraft} className="px-3 py-1.5 rounded-md bg-[var(--action)] text-[color:var(--action-ink)] text-[11px] font-semibold uppercase tracking-wider hover:bg-[var(--action-hover)]">
              {recovery.kind === "new" ? "Open as a new drawing" : "Restore"}
            </button>
            <button onClick={dismissDraft} className="px-3 py-1.5 rounded-md bg-white/70 text-amber-800 text-[11px] font-semibold uppercase tracking-wider hover:bg-white">
              {recovery.kind === "new" && recovery.fromUnsaved ? "Not now" : "Dismiss"}
            </button>
          </div>
        </div>
      )}

      <div className="relative z-10 flex-1 flex overflow-hidden">

        {/* ==================== LEFT PALETTE ==================== */}
        {!sidebarHidden && (
          <PalettePanel
            onPalettePointerDown={onPalettePointerDown}
            stampId={tool === "stamp" ? stampId : null}
            onFurniturePointerDown={onFurniturePointerDown}
            symbolScale={symbolScale}
            setSymbolScale={setSymbolScale}
            colourMode={colourMode}
          />
        )}

        {/* ==================== WORKSPACE (sheet inside) ==================== */}
        <main className="flex-1 relative overflow-hidden bg-slate-200 dark:bg-[#0B1117] flex flex-col">
          <SheetTabs
            sheets={sheets}
            activeId={activeSheetId}
            onSwitch={switchSheet}
            onAdd={addSheet}
            onRename={renameSheet}
            onDelete={deleteSheet}
          />
          {/* Select several / Mirror copy: a bright bar of its own above the
              drawing (the drawing area gets shorter, nothing is covered), with
              what to do next in words, big buttons and an obvious Cancel. It
              goes when mirror copy ends: placed, cancelled or Esc. */}
          {(picking || mirror) && !readOnly && (() => {
            const n = pickedItems.length;
            const tapOr = TOUCH ? "Tap" : "Click";
            const copies = n === 1 ? "1 copy" : `${n} copies`;
            const off = mirrorPlan ? mirrorPlan.outside : 0;
            const [title, tip] = !mirror
              ? (n ? [`${n === 1 ? "1 symbol" : `${n} symbols`} picked. Add more, or press Mirror copy`, "Drag a box round symbols, or tap them, to add or take them out."]
                   : ["Pick the symbols to copy: drag a box round them, or tap them", "Or press Select all on this floor."])
              : !mirror.a ? [`${tapOr} two points on the party wall to set the mirror line`, "Anywhere along the party wall's centre line. Zoom in for accuracy."]
              : !mirror.bRaw ? [`Now ${tapOr.toLowerCase()} a second point on the same line`, "Further along the party wall. The line stays straight unless you untick Straight line."]
              : off ? [`${off === 1 ? "1 copy" : `${off} copies`} would land off the drawing area: redraw the line`, "Press Redraw line and set a different line."]
              : [`Check where the faint copies land, then press Place ${copies}`, "The faint symbols show where the copies will go."];
            const big = "min-h-[44px] px-3 lg:px-4 rounded-xl text-[14px] font-semibold flex items-center gap-2 whitespace-nowrap";
            const plain = `${big} bg-white text-[#1A2530] ring-1 ring-[#1A2530]/25 hover:bg-amber-50 disabled:opacity-50`;
            const main = `${big} bg-[var(--action)] text-[color:var(--action-ink)] hover:bg-[var(--action-hover)] shadow-sm disabled:opacity-45`;
            return (
              <div ref={mirrorBarRef} data-mirror-bar="" role="region" aria-label="Mirror copy"
                   className="shrink-0 relative z-20 flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 bg-amber-300 text-[#1A2530] border-b-2 border-amber-500 shadow-[0_8px_18px_-10px_rgba(16,28,40,0.45)]">
                <div className="flex items-center gap-3 min-w-0 flex-1 basis-[280px] min-h-[44px]" title={tip}>
                  <span className="shrink-0 w-10 h-10 rounded-xl bg-[#1A2530] text-amber-300 flex items-center justify-center" aria-hidden="true"><FlipHorizontal2 size={22}/></span>
                  <div className="min-w-0 text-[15px] font-bold leading-snug" role="status">{title}</div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {!mirror ? (
                    <>
                      <button type="button" onClick={pickAllOnFloor} className={plain}>Select all on this floor</button>
                      <button type="button" onClick={startMirror} disabled={!n} className={main}><FlipHorizontal2 size={18}/> Mirror copy</button>
                    </>
                  ) : (
                    <>
                      <label className={`${big} bg-white/70 ring-1 ring-[#1A2530]/20 cursor-pointer select-none`}>
                        <input type="checkbox" className="w-5 h-5 accent-[#2C97A8]" checked={!mirror.free} onChange={(e) => setMirror(m => ({ ...m, free: !e.target.checked }))}/>
                        Straight line
                      </label>
                      {/* Always there (off until a point is set), so the bar keeps its shape. */}
                      <button type="button" disabled={!mirror.a} onClick={() => setMirror(m => ({ ...m, a: null, bRaw: null, cursor: null }))} className={plain}>Redraw line</button>
                      <button type="button" onClick={placeMirrorCopies} disabled={!mirrorSet || !!off} className={main}>
                        <FlipHorizontal2 size={18}/> Place {copies}
                      </button>
                    </>
                  )}
                  <button type="button" onClick={stopPicking} className={`${plain} ring-2 ring-[#1A2530]/60`}><X size={18}/> Cancel</button>
                </div>
              </div>
            );
          })()}
          {/* Stamp mode: the same bright bar, saying what's being placed, with
              a big Done (the tile again, another tool or Esc stop it too). */}
          {tool === "stamp" && stampId && !readOnly && (() => {
            const sym = findSymbol(stampId);
            const cols = resolveColours(stampId, colourMode || "colour");
            return (
              <div role="region" aria-label="Stamp mode"
                   className="shrink-0 relative z-20 flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 bg-amber-300 text-[#1A2530] border-b-2 border-amber-500 shadow-[0_8px_18px_-10px_rgba(16,28,40,0.45)]">
                <div className="flex items-center gap-3 min-w-0 flex-1 basis-[280px] min-h-[44px]">
                  <span className="shrink-0 w-10 h-10 rounded-xl bg-white flex items-center justify-center" aria-hidden="true">
                    <svg viewBox={VIEWBOX} width="30" height="30" style={{ color: cols.body, "--feeder": cols.feeder }}>{sym?.svg}</svg>
                  </span>
                  <div className="min-w-0 text-[15px] font-bold leading-snug" role="status">
                    Stamping {stampLabel}. {TOUCH ? "Tap" : "Click"} the drawing to place each one.
                  </div>
                </div>
                <button type="button" onClick={() => setTool("select")}
                        className="min-h-[44px] px-3 lg:px-4 rounded-xl text-[14px] font-semibold flex items-center gap-2 whitespace-nowrap bg-[var(--action)] text-[color:var(--action-ink)] hover:bg-[var(--action-hover)] shadow-sm">
                  <Check size={18}/> Done
                </button>
              </div>
            );
          })()}
          {/* Callout on: the same bar as Wire and Duct, saying which tap is
              next, the colour for the callout, and Cancel. */}
          {tool === "callout" && !readOnly && (() => {
            const big = "min-h-[44px] px-3 lg:px-4 rounded-xl text-[14px] font-semibold flex items-center gap-2 whitespace-nowrap";
            const plain = `${big} bg-white text-[#1A2530] ring-1 ring-[#1A2530]/25 hover:bg-amber-50`;
            const chosen = `${big} bg-[#E6F6F8] text-[#1A2530] ring-2 ring-[#1A2530]`;
            const tapOr = TOUCH ? "tap" : "click";
            return (
              <div role="region" aria-label="Adding a callout" data-callout-bar="place"
                   className="shrink-0 relative z-20 flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 bg-amber-300 text-[#1A2530] border-b-2 border-amber-500 shadow-[0_8px_18px_-10px_rgba(16,28,40,0.45)]">
                <div className="flex items-center gap-3 min-w-0 flex-1 basis-[280px] min-h-[44px]">
                  <span className="shrink-0 w-10 h-10 rounded-xl bg-[#1A2530] text-amber-300 flex items-center justify-center" aria-hidden="true">
                    <MessageSquareDashed size={22}/>
                  </span>
                  {/* The same words for both taps (the status bar says which is
                      next), so the bar keeps its height and the drawing never
                      shifts between them. */}
                  <div className="min-w-0 text-[15px] font-bold leading-snug" role="status">
                    Callout: {tapOr} the spot to point at, then where the box goes.
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[12px] font-bold uppercase tracking-wide">Colour</span>
                  <CalloutColours value={calloutColourChoice} onChange={setCalloutColourChoice} plain={plain} chosen={chosen}/>
                  <button type="button" onClick={() => setTool("select")}
                          className={`${big} bg-[var(--action)] text-[color:var(--action-ink)] hover:bg-[var(--action-hover)] shadow-sm`}><X size={18}/> Cancel</button>
                </div>
              </div>
            );
          })()}
          {/* Zone on: the same bar as Duct, saying how to draw one, with Cancel
              and Done (closes the shape, three corners at least). Its words
              stay the same while drawing, so the bar never changes height and
              the drawing never shifts under the next tap. */}
          {tool === "zone" && !readOnly && (() => {
            const big = "min-h-[44px] px-3 lg:px-4 rounded-xl text-[14px] font-semibold flex items-center gap-2 whitespace-nowrap";
            const action = `${big} bg-[var(--action)] text-[color:var(--action-ink)] hover:bg-[var(--action-hover)] shadow-sm disabled:opacity-50`;
            const tapOr = TOUCH ? "tap" : "click";
            const n = zoneDraft ? zoneDraft.points.length : 0;
            return (
              <div role="region" aria-label="Drawing a zone" data-zone-bar="draw"
                   className="shrink-0 relative z-20 flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 bg-amber-300 text-[#1A2530] border-b-2 border-amber-500 shadow-[0_8px_18px_-10px_rgba(16,28,40,0.45)]">
                <div className="flex items-center gap-3 min-w-0 flex-1 basis-[280px] min-h-[44px]">
                  <span className="shrink-0 w-10 h-10 rounded-xl bg-[#1A2530] text-amber-300 flex items-center justify-center" aria-hidden="true">
                    <Pentagon size={22}/>
                  </span>
                  <div className="min-w-0 text-[15px] font-bold leading-snug" role="status">
                    Zone: {tapOr} round the corners of the area, then {tapOr} the first corner again (or double-{tapOr}) to close it.
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => { cancelZoneDraft(); setTool("select"); }} className={action}><X size={18}/> Cancel</button>
                  <button type="button" disabled={n < 3} onClick={() => { if (!closeZoneDraft()) { cancelZoneDraft(); setTool("select"); } }} className={action}>
                    <Check size={18}/> Done
                  </button>
                </div>
              </div>
            );
          })()}
          {/* Wire or Duct on: a bar of its own above the drawing (the Mirror copy
              bar's style, so the drawing gets shorter and nothing is covered,
              clear of the zoom buttons): what's being drawn and how, the
              arrowheads for the run, and Done (finishes it, back to Select). */}
          {drawingLine && !readOnly && (() => {
            const big = "min-h-[44px] px-3 lg:px-4 rounded-xl text-[14px] font-semibold flex items-center gap-2 whitespace-nowrap";
            const plain = `${big} bg-white text-[#1A2530] ring-1 ring-[#1A2530]/25 hover:bg-amber-50`;
            const chosen = `${big} bg-[#E6F6F8] text-[#1A2530] ring-2 ring-[#1A2530]`;
            const name = tool === "duct" ? "Duct" : "Wire";
            const tapOr = TOUCH ? "Tap" : "Click";
            return (
              <div role="region" aria-label={`Drawing a ${tool}`}
                   className="shrink-0 relative z-20 flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 bg-amber-300 text-[#1A2530] border-b-2 border-amber-500 shadow-[0_8px_18px_-10px_rgba(16,28,40,0.45)]">
                <div className="flex items-center gap-3 min-w-0 flex-1 basis-[280px] min-h-[44px]">
                  <span className="shrink-0 w-10 h-10 rounded-xl bg-[#1A2530] text-amber-300 flex items-center justify-center" aria-hidden="true">
                    {tool === "duct" ? <AirVent size={22}/> : <Cable size={22}/>}
                  </span>
                  <div className="min-w-0 text-[15px] font-bold leading-snug" role="status">
                    {tool === "duct"
                      ? <>Drawing: Duct. {tapOr} the start, then the end. Duct then switches off. It snaps straight when it&rsquo;s close to horizontal, vertical or 45°.</>
                      : <>Drawing: {name}. {tapOr} points to draw the run, double-{tapOr.toLowerCase()} to finish.</>}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {tool === "duct" ? (
                    <>
                      {/* A duct's arrows repeat all along it; this says which way they point. */}
                      <span className="text-[12px] font-bold uppercase tracking-wide">Airflow</span>
                      <div role="radiogroup" aria-label="Airflow" className="flex gap-1.5">
                        {DUCT_FLOWS.map(({ value: v, label }) => (
                          <button key={v} type="button" role="radio" aria-checked={ductFlowChoice === v} onClick={() => setDuctFlowChoice(v)}
                                  className={ductFlowChoice === v ? chosen : plain}>{label}</button>
                        ))}
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="text-[12px] font-bold uppercase tracking-wide">Arrows</span>
                      <div role="radiogroup" aria-label="Arrowheads" className="flex gap-1.5">
                        {[["none", "None"], ["start", "Start"], ["end", "End"], ["both", "Both"]].map(([v, label]) => (
                          <button key={v} type="button" role="radio" aria-checked={lineEnds === v} onClick={() => setLineEnds(v)}
                                  className={lineEnds === v ? chosen : plain}>{label}</button>
                        ))}
                      </div>
                    </>
                  )}
                  <button type="button" onClick={() => { finishLine(); setTool("select"); }}
                          className={`${big} bg-[var(--action)] text-[color:var(--action-ink)] hover:bg-[var(--action-hover)] shadow-sm`}>
                    <Check size={18}/> Done
                  </button>
                </div>
              </div>
            );
          })()}
          {/* A floor link just placed: put its partner on the other floor? */}
          {linkOffer && !readOnly && (() => {
            const arrow = linkOffer.up ? "↓" : "↑";
            const plain = "min-h-[40px] px-3 rounded-xl text-[13px] font-semibold flex items-center gap-2 whitespace-nowrap bg-white text-[#1A2530] ring-1 ring-[#1A2530]/25 hover:bg-slate-50";
            return (
              <div role="region" aria-label="Floor link"
                   className="shrink-0 relative z-20 flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 bg-[#E6F6F8] text-[#1A2530] border-b border-[#3FB7C9]/50">
                <div className="min-w-0 flex-1 basis-[260px] text-[14px] font-semibold leading-snug" role="status">
                  {linkOffer.target
                    ? `Put the matching ${arrow} on ${linkOffer.target.name}, in the same spot?`
                    : `There's no floor ${linkOffer.up ? "above" : "below"} this one yet. Add one with + Add floor, then place its partner there.`}
                </div>
                <div className="flex items-center gap-2">
                  {linkOffer.target && (
                    <button type="button" onClick={placeLinkPartner}
                            className="min-h-[40px] px-3 rounded-xl text-[13px] font-semibold flex items-center gap-2 whitespace-nowrap bg-[var(--action)] text-[color:var(--action-ink)] hover:bg-[var(--action-hover)] shadow-sm">
                      <Check size={16}/> Place it
                    </button>
                  )}
                  <button type="button" onClick={() => setLinkOffer(null)} className={plain}>
                    {linkOffer.target ? "No thanks" : "OK"}
                  </button>
                </div>
              </div>
            );
          })()}
          <div className="relative flex-1 overflow-hidden" style={{ cursor: viewportCursor }}>
          <Workspace
            viewportRef={viewportRef}
            drawingAreaRef={drawingAreaRef}
            sheetTransformRef={sheetTransformRef}
            pan={pan} zoom={zoom}
            meta={displayMeta} notes={notes}
            updateMeta={updateMeta}
            updateNotes={(n) => updateProject({ notes: n })}
            onSheetField={setActiveSheet}
            bgImage={bgImage}
            placed={placed} wires={wires} annotations={annotations}
            furniture={furniture}
            walls={walls}
            wallDraft={wallDraft} wallCursor={wallCursor}
            wallThickness={WALL_THICKNESS}
            legendItems={legendItems}
            colourMode={colourMode}
            wireStrength={wireStrength}
            symbolSize={48 * symbolScale}
            wireStart={wireStart}
            lineDraft={lineDraftView}
            lineGuide={endGuide || lineDraftView?.guide || zoneGuide || null}
            onLineEndDown={readOnly ? null : onLineEndDown}
            callout={{
              onDown: onCalloutDown,
              draft: tool === "callout" && calloutTip ? { tip: calloutTip, cursor: calloutCursor, colour: calloutColourChoice } : null,
              placeholder: "Type the text",
            }}
            zone={{
              onFillDown: onZoneFillDown,
              onHandleDown: onZoneHandleDown,
              activeCorner,
              draft: tool === "zone" && zoneDraft ? { points: zoneDraft.points, cursor: zoneDraft.cursor, ...nextZoneStyle(annotations) } : null,
            }}
            onWireSelect={onWireSelect}
            spacePressed={spacePressed}
            DRAW={DRAW}
            showGrid={snapEnabled}
            gridSize={GRID}
            onViewportMouseDown={onViewportMouseDown}
            onViewportMouseMove={onViewportMouseMove}
            onViewportMouseUp={onViewportMouseUp}
            onViewportDoubleClick={onViewportDoubleClick}
            onDrawingDrop={onDrawingDrop}
            onDrawingDragOver={onDrawingDragOver}
            onDrawingDragLeave={onDrawingDragLeave}
            onItemMouseDown={onItemMouseDown}
            onFurnitureMouseDown={onFurnitureMouseDown}
            startFurnRotating={startFurnRotating}
            startFurnResizing={startFurnResizing}
            onWallMouseDown={onWallMouseDown}
            onAnnotationBodyMouseDown={onAnnotationBodyMouseDown}
            onAnnotationAnchorMouseDown={onAnnotationAnchorMouseDown}
            startRotating={setRotatingId}
            onViewportPointerDownCapture={onViewportPointerDownCapture}
            multi={{
              selected: pickedSet,
              box: pickBox,
              line: mirror && mirror.a ? { a: mirror.a, b: mirrorB } : null,
              ghosts: mirrorPlan ? mirrorPlan.copies.map(c => ({ ...c, bad: offDrawing(c) })) : null,
            }}
          />

          {/* Floating tool toolbar */}
          {/* Tools, labelled and big, with Floor plan (opens the sketch for
              this drawing, round-tripping back here) at the top. */}
          <FloatingToolbar labelled tool={picking ? "several" : tool} tools={readOnly ? ["select", "wire", "duct"] : ["select", "wire", "duct", "callout", "zone", "several"]}
            lead={{ label: "Floor plan", icon: FloorPlanIcon, tip: "Floor plan: draw or edit this floor's plan, to scale", onClick: () => openFloorPlan(activeSheet?.sketchId) }}
            setTool={(t) => {
              if (t === "several") { startPicking(); return; }
              stopPicking();
              setTool(t); setWireStart(null); if (t !== "wall") cancelWall();
            }} />



          {/* Wall-type chooser — only while the wall tool is active */}
          {tool === "wall" && <WallTypeChooser value={wallType} onChange={setWallType} />}

          {/* A callout selected: its text, colour, Delete and Done, floating
              over the top of the drawing (so the drawing never shifts under a
              drag), below the zoom buttons and clear of the tools. The text
              box takes the typing as soon as one is placed. */}
          {selectedCallout && tool === "select" && !readOnly && (() => {
            const big = "min-h-[44px] px-3 rounded-xl text-[14px] font-semibold flex items-center gap-2 whitespace-nowrap";
            const plain = `${big} bg-white dark:bg-[#22303D] text-[#1A2530] dark:text-slate-100 ring-1 ring-[#1A2530]/25 dark:ring-[#2A3947] hover:bg-slate-50 dark:hover:bg-[#283643] shadow-md`;
            const chosen = `${big} bg-[#E6F6F8] dark:bg-[#22303D] text-[#1A2530] dark:text-slate-100 ring-2 ring-[#1A2530] dark:ring-[#5FD0E0] shadow-md`;
            const action = `${big} bg-[var(--action)] text-[color:var(--action-ink)] hover:bg-[var(--action-hover)] shadow-md`;
            return (
              <div role="region" aria-label="Callout" data-callout-bar="edit"
                   className={`absolute ${openNote ? "top-[6.5rem]" : "top-16"} left-20 right-4 z-20 flex flex-wrap items-center justify-center gap-2 pointer-events-none [&>*]:pointer-events-auto`}>
                <input ref={calloutInputRef} type="text" value={selectedCallout.text || ""} maxLength={CALLOUT.maxText}
                  onChange={(e) => onCalloutText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); e.currentTarget.blur(); setSelectedAnnoId(null); }
                  }}
                  placeholder="Callout text, e.g. Check height with client"
                  aria-label="Callout text"
                  className="flex-1 basis-[180px] min-w-0 max-w-[440px] min-h-[44px] px-3 rounded-xl text-[15px] bg-white dark:bg-[#0E141B] text-slate-900 dark:text-slate-100 ring-1 ring-slate-300 dark:ring-[#2A3947] focus:ring-2 focus:ring-[#3FB7C9] focus:outline-none placeholder:text-slate-400 shadow-md"/>
                <CalloutColours value={selectedCallout.colour || "black"} onChange={onCalloutColour} plain={plain} chosen={chosen} compact/>
                <button type="button" onClick={deleteSelected} className={action} aria-label="Delete callout"><Trash2 size={17}/> Delete</button>
                <button type="button" onClick={() => setSelectedAnnoId(null)} className={action}>
                  <Check size={18}/> Done
                </button>
              </div>
            );
          })()}

          {/* A zone selected: its name, colour, the legend, the chosen corner,
              Delete and Done, floating over the drawing like the callout
              bar. The name box takes the typing as soon as a zone is drawn. */}
          {selectedZone && tool === "select" && !readOnly && (() => {
            const big = "min-h-[44px] px-3 rounded-xl text-[14px] font-semibold flex items-center gap-2 whitespace-nowrap";
            const plain = `${big} bg-white dark:bg-[#22303D] text-[#1A2530] dark:text-slate-100 ring-1 ring-[#1A2530]/25 dark:ring-[#2A3947] hover:bg-slate-50 dark:hover:bg-[#283643] shadow-md`;
            const chosen = `${big} bg-[#E6F6F8] dark:bg-[#22303D] text-[#1A2530] dark:text-slate-100 ring-2 ring-[#1A2530] dark:ring-[#5FD0E0] shadow-md`;
            const action = `${big} bg-[var(--action)] text-[color:var(--action-ink)] hover:bg-[var(--action-hover)] shadow-md disabled:opacity-50`;
            const canRemove = activeCorner != null && zonePoints(selectedZone).length > 3;
            return (
              <div role="region" aria-label="Zone" data-zone-bar="edit"
                   className={`absolute ${openNote ? "top-[6.5rem]" : "top-16"} left-20 right-4 z-20 flex flex-wrap items-center justify-center gap-2 pointer-events-none [&>*]:pointer-events-auto`}>
                <input ref={zoneNameInputRef} type="text" value={selectedZone.name || ""} maxLength={ZONE.maxName}
                  onChange={(e) => onZoneName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); e.currentTarget.blur(); setSelectedAnnoId(null); }
                  }}
                  placeholder="Zone name, e.g. Zone 1 – Ground floor east"
                  aria-label="Zone name"
                  className="flex-1 basis-[180px] min-w-0 max-w-[400px] min-h-[44px] px-3 rounded-xl text-[15px] bg-white dark:bg-[#0E141B] text-slate-900 dark:text-slate-100 ring-1 ring-slate-300 dark:ring-[#2A3947] focus:ring-2 focus:ring-[#3FB7C9] focus:outline-none placeholder:text-slate-400 shadow-md"/>
                <div role="radiogroup" aria-label="Zone colour" className="flex gap-1">
                  {ZONE_COLOURS.map((c) => (
                    <button key={c.key} type="button" role="radio" aria-checked={selectedZone.colour === c.key} data-zone-colour={c.key}
                            aria-label={c.label} title={c.label} onClick={() => onZoneColour(c.key)}
                            className={`${selectedZone.colour === c.key ? chosen : plain} w-9 justify-center !px-0`}>
                      <span aria-hidden="true" className="w-5 h-5 rounded ring-1 ring-black/25" style={{ background: c.hex }}/>
                    </button>
                  ))}
                </div>
                {/* Its pattern: plain, stripes, cross-hatch or dots, each shown
                    in the zone's own colour. */}
                <div role="radiogroup" aria-label="Zone pattern" className="flex gap-1">
                  {ZONE_PATTERNS.map((p) => (
                    <button key={p.key} type="button" role="radio" aria-checked={zonePattern(selectedZone) === p.key} data-zone-pattern={p.key}
                            aria-label={p.label} title={p.label} onClick={() => onZonePattern(p.key)}
                            className={`${zonePattern(selectedZone) === p.key ? chosen : plain} w-9 justify-center !px-0`}>
                      <span aria-hidden="true" className="inline-flex">
                        <ZoneSwatch id={`zone-pat-bar-${p.key}`} hex={zoneColour(selectedZone.colour).hex} opacity={zoneOpacity(selectedZone)} pattern={p.key}
                          size={22} box={20} stroke={1.4} scale={0.5}/>
                      </span>
                    </button>
                  ))}
                </div>
                <button type="button" aria-pressed={!!selectedZone.legend} onClick={() => onZoneLegend(!selectedZone.legend)}
                        title="List this zone in the drawing's legend" className={selectedZone.legend ? chosen : plain}>
                  {selectedZone.legend && <Check size={16}/>} In legend
                </button>
                {activeCorner != null && (
                  <button type="button" onClick={removeActiveCorner} disabled={!canRemove} className={action}
                          title={canRemove ? "Take out the chosen corner" : "A zone keeps three corners at least"}>Remove corner</button>
                )}
                <button type="button" onClick={deleteSelected} className={action}><Trash2 size={17}/> Delete zone</button>
                <button type="button" onClick={() => setSelectedAnnoId(null)} className={action}>
                  <Check size={18}/> Done
                </button>
              </div>
            );
          })()}

          {/* Floating zoom toolbar */}
          <ZoomControls
            zoom={zoom}
            onIn={() => {
              const r = viewportRef.current.getBoundingClientRect();
              zoomAt(r.left + r.width/2, r.top + r.height/2, 1.2);
            }}
            onOut={() => {
              const r = viewportRef.current.getBoundingClientRect();
              zoomAt(r.left + r.width/2, r.top + r.height/2, 1/1.2);
            }}
            onFit={fitToScreen}
          />

          {/* PDF loading */}
          {pdfLoading && (
            <div className="absolute inset-0 z-30 bg-slate-900/30 backdrop-blur-sm flex items-center justify-center">
              <div className="bg-white px-8 py-5 rounded-xl ring-1 ring-slate-300 flex items-center gap-3">
                <Sparkles size={16} className="text-[#22808F] animate-pulse"/>
                <span className="text-xs tracking-[0.2em] uppercase text-slate-800">Rendering PDF</span>
              </div>
            </div>
          )}

          {/* External file drop overlay */}
          {draggingFile && (
            <div className="absolute inset-4 z-30 rounded-2xl border-2 border-dashed border-[#3FB7C9]/60 bg-[#ECF8FA] flex items-center justify-center pointer-events-none">
              <div className="text-[#22808F] text-sm tracking-[0.2em] uppercase">Drop to import</div>
            </div>
          )}

          {/* Status bar */}
          {openNote && (
            <div role="status" className="absolute top-3 left-1/2 -translate-x-1/2 z-20 max-w-[560px] w-[calc(100%-2rem)] flex items-start gap-3 px-4 py-2.5 rounded-xl bg-white dark:bg-[#16202B] ring-1 ring-slate-200 dark:ring-[#263441] shadow-[0_10px_30px_-10px_rgba(16,28,40,0.3)] text-[12.5px] leading-snug text-slate-700 dark:text-slate-200">
              <span className="flex-1">{openNote}</span>
              <button type="button" onClick={() => setOpenNote("")} aria-label="Dismiss" title="Dismiss"
                className="shrink-0 w-6 h-6 -mr-1 rounded-md flex items-center justify-center bg-[var(--action)] hover:bg-[var(--action-hover)] text-[color:var(--action-ink)]">
                <X size={13} />
              </button>
            </div>
          )}
          <StatusBar right={<><SyncStatus view={sync} onClick={onSyncClick} />SHEET A3 · {meta.scale}</>}>
            {/* The counts always show; the hint after them truncates. */}
            <StatusCount label="SYMBOLS" value={placed.length} />
            <StatusCount label="WIRES" value={wires.length} />
            <StatusCount label="NOTES" value={annotations.filter(a => !isZone(a)).length} />
            {annotations.some(isZone) && <StatusCount label="ZONES" value={annotations.filter(isZone).length} />}
            <span>TOOL <span className="text-[#22808F] ml-1">{tool.toUpperCase()}</span></span>
            <StatusHint parts={statusParts} />
          </StatusBar>
          </div>
        </main>

        {/* ==================== RIGHT INSPECTOR ==================== */}
        {!sidebarHidden && (
          inspectorHidden ? (
            <CollapsedPanel onExpand={() => setInspectorHidden(false)} />
          ) : (
            <Inspector
              selectedItem={selectedItem}
              selectedAnno={selectedAnno}
              wireSelected={!!selectedWireId}
              selectedWire={selectedWireId ? wires.find(w => w.id === selectedWireId) || null : null}
              onLine={readOnly ? null : (type, arrows) => { snapshot(); updateProject({ wires: wires.map(w => w.id === selectedWireId ? withLine(w, type, arrows) : w) }); }}
              updateLabel={updateLabel}
              updateShape={readOnly ? null : updateShape}
              updateAnnoText={updateAnnoText}
              onCalloutText={readOnly ? null : onCalloutText}
              onCalloutColour={readOnly ? null : onCalloutColour}
              zoneActions={readOnly ? null : {
                onName: onZoneName, onColour: onZoneColour, onPattern: onZonePattern, onOpacity: onZoneOpacity, onLegend: onZoneLegend,
                onRemoveCorner: removeActiveCorner,
                canRemoveCorner: !!selectedZone && activeCorner != null && zonePoints(selectedZone).length > 3,
              }}
              setRotation={setRotation}
              setItemScale={setItemScale}
              rotateSelected={rotateSelected}
              deleteSelected={deleteSelected}
              placed={placed}
              onCollapse={() => setInspectorHidden(true)}
              onEditFloorPlan={planFromSketch && !readOnly ? editFloorPlan : null}
            />
          )
        )}
      </div>

      {/* ==================== METADATA EDITOR ==================== */}
      {cropReq && (
        <CropDialog key={cropReq.id}
          mode={cropReq.mode} source={cropReq.source} initial={cropReq.initial} allowScale={cropReq.allowScale}
          work={cropReq.work} symbols={cropReq.symbols} sizeFactor={cropReq.sizeFactor}
          note={cropReq.note} error={cropError} busy={cropBusy}
          onCancel={() => { if (!cropBusy) endCrop(cropReq, { cancelled: true }); }}
          onApply={async (choice) => {
            setCropBusy(true); setCropError(null);
            try {
              const why = await cropReq.run(choice);
              if (why) setCropError(why); else endCrop(cropReq);
            } catch (err) {
              setCropError("Couldn't make the plan: " + (err?.message || err));
            } finally {
              setCropBusy(false);
            }
          }}
        />
      )}

      {showMeta && (
        <MetaEditor meta={displayMeta} updateMeta={updateMeta} onSheetField={setActiveSheet} onClose={() => setShowMeta(false)} />
      )}

      {/* ==================== PRINT PREVIEW ==================== */}
      {(printPreview || readOnly) && (
        <PrintPreview
          project={project}
          legendItems={legendItems}
          colourMode={colourMode}
          wireStrength={wireStrength}
          symbolScale={symbolScale}
          DRAW={DRAW}
          onClose={readOnly ? leaveToDashboard : () => setPrintPreview(false)}
          onPrint={printSheet}
          notice={readOnly ? readOnlyNotice : null}
          onShowBoq={readOnly ? () => setShowBoq(true) : null}
          closeLabel={readOnly ? "Back to dashboard" : null}
        />
      )}

      {/* ==================== BILL OF QUANTITIES ==================== */}
      {showBoq && (
        <BillOfQuantities project={project} updateBoq={updateBoq} onClose={closeQuote} readOnly={readOnly} saveStatus={quoteStatus} />
      )}

      {/* ==================== TITLE BLOCK TEMPLATE ==================== */}
      {showTitleBlock && (
        <TitleBlockEditor
          start={effectiveTitleBlock}
          isCustomised={!!project.titleBlock}
          onSaveProject={(tb) => updateProject({ titleBlock: tb })}
          onSaveDefault={(tb) => saveTitleBlock(tb)}
          onResetToDefault={() => updateProject({ titleBlock: null })}
          onClose={() => setShowTitleBlock(false)}
        />
      )}

      {showNotes && (
        <NotesEditor
          notes={notes}
          updateNotes={(n) => updateProject({ notes: n })}
          onClose={() => setShowNotes(false)}
        />
      )}

      {/* ==================== PROJECT MANAGER ==================== */}
      {showProjects && (
        <ProjectManager
          projectList={projectList}
          currentProjectId={currentProjectId}
          currentName={meta.projectName}
          onSaveAs={saveProjectAs}
          onOpen={openProjectById}
          onDelete={deleteProjectById}
          onNew={newProject}
          onClose={() => setShowProjects(false)}
        />
      )}

      {/* ==================== FLOOR PLAN — embedded sketch, same window ==================== */}
      {floorPlanOpen && (
        <div className="fixed inset-0 z-[60] bg-[#F4F6F9] dark:bg-[#0B1117]">
          {/* The sketch tool's code not on this device and no signal: says
              so and closes back to the drawing (components/NeedsSignal.jsx). */}
          <NeedsSignalBoundary onClose={() => setFloorPlanOpen(false)}>
          <CadSketchPanel
            embedded
            openSketchId={floorPlanArgs?.openSketchId || null}
            linkProject={floorPlanArgs?.linkProject || null}
            linkSheet={floorPlanArgs?.linkSheet || null}
            linkName={floorPlanArgs?.linkName || null}
            onClose={() => setFloorPlanOpen(false)}
            onApplyPlan={applyFloorPlan}
          />
          </NeedsSignalBoundary>
        </div>
      )}
    </div>
      {/* Edit floor plan: the linked sketch has been deleted. */}
      {planGone && (
        <div role="dialog" aria-modal="true" aria-labelledby="pw-plan-gone" onClick={() => setPlanGone(false)}
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[3px]">
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-[420px] rounded-2xl bg-white dark:bg-[#16202B] p-6 shadow-2xl text-slate-900 dark:text-slate-100">
            <h2 id="pw-plan-gone" className="text-[19px] font-bold mb-2" style={{ fontFamily: "var(--font-space-grotesk), sans-serif" }}>This floor plan can't be edited</h2>
            <p className="text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-300 mb-5">
              The sketch it was drawn in has been deleted. The plan on this sheet stays exactly as it is, with your symbols.
              To change it, draw a new floor plan for this sheet, or import a PDF or image.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPlanGone(false)}
                className="h-10 px-4 rounded-[10px] text-[13px] font-semibold bg-slate-100 text-[#1A2530] dark:bg-[#22303D] dark:text-slate-100">OK</button>
              <button type="button" onClick={() => { setPlanGone(false); openFloorPlan(null); }}
                className="h-10 px-4 rounded-[10px] text-[13px] font-semibold bg-[var(--action)] text-[color:var(--action-ink)] hover:bg-[var(--action-hover)]">Draw a new floor plan</button>
            </div>
          </div>
        </div>
      )}
      <ShortcutsCard open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} subtitle="Electrical drawing"
        groups={SHORTCUTS} touchGroups={TOUCH_GESTURES} />
      {/* Opening a saved drawing: over everything, so nothing can be edited
          or saved until it has arrived (openProjectById). If it can't be
          opened: Retry or Back, never a blank sheet that looks like it. */}
      {openState !== "ready" && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-[#F4F6F9] dark:bg-[#0B1117]"
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => e.preventDefault()}>
          {openState === "opening" ? (
            <div role="status" className="text-[10px] tracking-[0.3em] text-slate-400 uppercase">Opening drawing…</div>
          ) : (
            <div role="alertdialog" aria-modal="true" aria-labelledby="pw-open-failed"
              className="w-full max-w-[420px] rounded-2xl bg-white dark:bg-[#16202B] ring-1 ring-slate-200 dark:ring-[#263441] p-6 shadow-xl text-slate-900 dark:text-slate-100">
              <h2 id="pw-open-failed" className="text-[19px] font-bold mb-2" style={{ fontFamily: "var(--font-space-grotesk), sans-serif" }}>
                {openState === "missing" ? "This drawing can't be found" : "This drawing didn't open"}
              </h2>
              <p className="text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-300 mb-5">
                {openState === "missing"
                  ? "It may have been deleted, or it belongs to another account. Nothing has been changed."
                  : "It couldn't be fetched, probably because of the connection. Nothing has been changed. Try again, or go back to your drawings."}
              </p>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => onHome?.()}
                  className="h-10 px-4 rounded-[10px] text-[13px] font-semibold bg-slate-100 text-[#1A2530] dark:bg-[#22303D] dark:text-slate-100">Back</button>
                <button type="button" onClick={retryOpen}
                  className="h-10 px-4 rounded-[10px] text-[13px] font-semibold bg-[var(--action)] text-[color:var(--action-ink)] hover:bg-[var(--action-hover)]">Retry</button>
              </div>
            </div>
          )}
        </div>
      )}
      {/* Try mode: the Subscribe prompt (components/TryMode.jsx). */}
      <TryPrompt open={Boolean(tryPrompt.prompt)} title={tryPrompt.prompt?.title} body={tryPrompt.prompt?.body}
        onSubscribe={tryPrompt.prompt?.refused ? () => { tryPrompt.hide(); access.openSubscribe?.(); } : subscribeFromEditor}
        onClose={tryPrompt.hide} />
    </div>
    </div>
    </ProjectTitleBlockContext.Provider>
  );
}

