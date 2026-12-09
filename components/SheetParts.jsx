"use client";

import React, { useMemo, useState, useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  Upload, Trash2, Save, FolderOpen, Download, Undo2, Redo2,
  MousePointer2, Cable, BrickWall, RotateCw, ZoomIn, ZoomOut, Maximize2,
  Palette as PaletteIcon, Ruler, Hand, Type, Printer, Settings, Search, Sun, Moon, Mail,
  ChevronRight, ChevronLeft, X, FileText, PanelLeftClose, PanelLeftOpen,
  Grid3x3, ChevronDown, Check, ClipboardList, Plus, Clock, LayoutPanelTop, ImagePlus, SlidersHorizontal, Building2, PencilRuler, Keyboard,
  Crop, Info, BoxSelect, AirVent, ArrowLeft, Eye, EyeOff, MessageSquareDashed, Pentagon,
} from "lucide-react";
import {
  SYMBOLS, SYMBOL_META, CATEGORY_COLOURS, VIEWBOX, LIBRARY_CATEGORIES,
  findSymbol, findCategory, resolveColours,
} from "@/lib/symbols.jsx";
import { pickerGroups, librarySymbols, picksFromSettings } from "@/lib/symbolLibrary";
import SymbolLibrary from "@/components/SymbolLibrary";
import { findFurniture, FURNITURE, FURNITURE_VIEWBOX, FURNITURE_COLOUR } from "@/lib/furniture.jsx";
import { drawSymbol } from "@/lib/symbolPdf";
import { isCallout, isNote, drawCalloutPdf, CALLOUT_COLOURS } from "@/lib/callouts";
import { CalloutMark, CalloutEditorMarks } from "@/components/CalloutMark";
import { isZone, legendZones, zoneColour, zoneOpacity, zonePattern, ZONE_COLOURS, ZONE_PATTERNS, ZONE } from "@/lib/zones";
import { ZoneLayer, ZoneEditorMarks, ZoneSwatch } from "@/components/ZoneMark";
import { WIRE_STRENGTHS, normaliseWireStrength, wireStyle } from "@/lib/wireStrength";
import { LINE_TYPES, LINE_ARROWS, DUCT_FLOWS, DUCT_ARROW_GAP, SQUARE_LABEL, screenArrowGap, lineType, lineArrows, ductFlow, lineLook, lineArrowMarks, flowArrows, visibleEnds, linePoints, symbolGap, linesUsed } from "@/lib/lineTypes";
import { FLOOR_LINKS } from "@/lib/symbolDrafts/marks";
import { shapeGlyph } from "@/lib/symbolDrafts/shapes";
import { LABELLED_SHAPES, isLabelledShape, shapeName, shapeText, shapeLegendKey, shapeQuoteKey, cleanShapeName, cleanShapeText, SHAPE_NAME_MAX, SHAPE_TEXT_MAX, isShapeQuoteKey } from "@/lib/labelledShapes";
import { buildInitialBoq, addMissingLabour, reconcileBoq, hasTypedDrawingQtys, isDrawingLinked, newBoqItem, templateForEditing, templateForSaving, newTemplateItem, quoteStartPresets, groupBoq, groupingChanges, isGrouped, lineKey } from "@/lib/boqTemplate";
import { applyFamilies, familySymbols, FAMILIES, onlyPart, priceValue, pricePatch } from "@/lib/quoteFamilies";
import FamilyPanel from "@/components/quote/FamilyPanel";
import { useApp } from "@/components/AppShell";
import { DEFAULT_TITLEBLOCK, resizeImageToDataUrl } from "@/lib/titleBlock";
import { ensurePdfjs } from "@/lib/pdfjs";
import { useEditor } from "@/store/editorStore";
import { Masthead } from "@/components/TitleBlockMasthead";
import { isTouchDevice, supersampleFactor } from "@/lib/touch";
import { dataUrlToBlob, signPlanImage, signPlanImages } from "@/lib/planImages";
import { cachedPlanLinks } from "@/lib/device/planCache";
import { BOQ_ESTIMATE_NOTICE } from "@/lib/legal";
import { TrialSheetMark, TryPrompt, useTryPrompt, LOCKED } from "@/components/TryMode";
import { addDaysIso, QUOTE_VALID_DAYS, shownOnQuote, lineTotal as boqLineTotal, sectionTotal, boqTotals, outputSettings, materialsDoc, quoteDoc, docToCsv, QUOTE_DETAILS, QUOTE_SHOW, PRESET_SHOW, presetFor, hasQty, badNumberLines, parseNum, expiredValidUntil, fmtDate, CLIENT_NOTE_CHIPS, clientNoteLines, addNoteLine } from "@/lib/boqOutputs";
import BoqDocPages from "@/components/BoqDocPages";
import QuotePreview from "@/components/QuotePreview";
import { keyText, ariaKeys, SHOW_KBD, TOUCH, CLOSE_MENUS } from "@/components/Shortcuts";
import { SHEET, SHEET_PX_PER_MM, planFootprint, planBox } from "@/lib/cad/sheet";
import { hasTrueScale, scaleBarFor, validRect, SYMBOL_SCALE } from "@/lib/planCrop";
import { onStairs } from "@/lib/cad/planScale";
import { isWallSheet, wallScaleLabel, wallScaleOf } from "@/lib/wallView";
import { WallBackdrop, WallSettings, drawWallPdf } from "@/components/WallView";
import { isMissingCode, NEEDS_SIGNAL_ALERT } from "@/components/NeedsSignal";
import { StatusPill, StatusIcon } from "@/components/StatusMark";
import { watchSettingsUpload } from "@/lib/device/account";

// Per-project title block. The editor publishes the *effective* title block
// (the project's own, falling back to the account default) through this context
// so the on-sheet and print renderers show job-specific branding instead of one
// global block shared by every project.
export const ProjectTitleBlockContext = React.createContext(null);
export function useProjectTitleBlock() {
  return React.useContext(ProjectTitleBlockContext) || DEFAULT_TITLEBLOCK;
}

/* ============================================================================
 * The sheet model (SHEET), and planFootprint: where the plan sits inside the
 * drawing area. The editor, the print page and the PDF export all place the
 * plan with that one function, as does the sketch's true-scale export
 * (lib/cad/planScale), so symbols stay on the right wall line in all of them.
 * Both live in lib/cad/sheet, the one copy of the sheet's numbers.
 * ========================================================================= */

// tip: what the tool does, for the labelled toolbar's tooltip.
const TOOLS = {
  select: { icon: MousePointer2, label: "Select", hint: "V", tip: "Select: click a symbol to move, turn or delete it" },
  pan:    { icon: Hand,          label: "Pan",    hint: "H" },
  // Wire draws a run: click points (or symbols), double-click to finish. Duct
  // is two clicks, the start and the end.
  wire:   { icon: Cable,         label: "Wire",   hint: "W", tip: "Wire: click points or symbols to draw a run (e.g. a switch to its lights), double-click to finish" },
  duct:   { icon: AirVent,       label: "Duct",   hint: "D", tip: "Duct: click the start, then the end (e.g. an extractor to the outside wall)" },
  wall:   { icon: BrickWall,     label: "Wall",   hint: "" },
  note:   { icon: Type,          label: "Note",   hint: "N" },
  // A box of text with an arrow to a spot on the drawing (lib/callouts.js).
  callout: { icon: MessageSquareDashed, label: "Callout", hint: "C", tip: "Callout: click the spot to point at, then where the box goes, and type" },
  // A shaded area of the plan with its name, for zone charts (lib/zones.js).
  zone:   { icon: Pentagon,      label: "Zone",   hint: "Z", tip: "Zone: shade and label an area of the plan (click round its corners, double-click to close it). Zones are drawing marks only; how the zones are laid out is yours to decide." },
  // Pick several symbols (a box, or taps) for Mirror copy.
  several: { icon: BoxSelect,    label: "Select several", hint: "", tip: "Select several: pick symbols with a box or by tapping, then mirror copy them" },
};

/* A mirror copy (lib/planMirror; item.flip): the symbol reflected across its
 * own upright axis, with its text put back the right way round at the
 * mirrored spot (anchor swapped), so it never reads backwards. data-anchor
 * keeps the authored anchor for the PDF export (glyphToPrims), which mirrors
 * the shapes and places the text itself (lib/symbolPdf drawSymbol). */
const FLIPPED_GLYPHS = new Map();
function unflipText(node) {
  if (Array.isArray(node)) return node.map(unflipText);
  if (!React.isValidElement(node)) return node;
  if (typeof node.type === "function") {
    try { return unflipText(node.type(node.props)); } catch { return node; }
  }
  if (node.type === "text") {
    const x = Number(node.props.x) || 0;
    const a = node.props.textAnchor || "start";
    return React.cloneElement(node, {
      transform: `matrix(-1 0 0 1 ${2 * x} 0)`,
      textAnchor: a === "start" ? "end" : a === "end" ? "start" : a,
      "data-anchor": a,
    });
  }
  const kids = node.props && node.props.children;
  return kids == null ? node : React.cloneElement(node, undefined, ...React.Children.toArray(kids).map(unflipText));
}
// item: the placed symbol, for a custom box or circle's own text inside it
// (lib/labelledShapes.js); every other symbol draws the same whatever item.
export function symbolGlyph(sym, flip, item = null) {
  const text = item && isLabelledShape(sym.id) ? shapeText(item) : "";
  const svg = text ? shapeGlyph(sym.id, text) : sym.svg;
  if (!flip) return svg;
  const key = text ? `${sym.id}|${text}` : sym.id;
  let g = FLIPPED_GLYPHS.get(key);
  if (!g) {
    g = <g transform="matrix(-1 0 0 1 48 0)">{unflipText(svg)}</g>;
    if (FLIPPED_GLYPHS.size > 500) FLIPPED_GLYPHS.clear();
    FLIPPED_GLYPHS.set(key, g);
  }
  return g;
}

// A sheet's legend entries: each symbol once, in the order first placed. A
// custom box or circle is an entry per name (shapeLegendKey), showing its
// shape with its text, then its name; two names never merge.
//   [{ id, symbolId, symbol, meta: { description, height }, item? }]
export function legendItemsFor(placed) {
  const out = [], seen = new Set();
  for (const p of placed || []) {
    const symbol = findSymbol(p.symbolId);
    if (!symbol) continue;
    if (isLabelledShape(symbol.id)) {
      const id = shapeLegendKey({ ...p, symbolId: symbol.id });
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({ id, symbolId: symbol.id, symbol, meta: { description: shapeName({ ...p, symbolId: symbol.id }), height: null }, item: p });
      continue;
    }
    const id = p.symbolId;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, symbolId: id, symbol, meta: SYMBOL_META[id] || { description: symbol.name || id, height: null } });
  }
  return out;
}

/* ============================================================================
 * TOP BAR
 * ----------------------------------------------------------------------------
 * Left to right, in groups a new user can read:
 *   1. Dashboard + project name   2. File: Import, Save, Download
 *   3. Edit: Undo, Redo (icons)   4. Drawing: Installation notes, Title block, BOQ
 *   5. View menu: Grid, Reset sizes, colour, Hide panels, Light/dark
 *   6. Far right, Try mode only: the Trial pill + Subscribe
 * Groups are 8px either side of a 1px divider. Every button is the standard
 * action button (solid teal, navy icon and label). One row, no sideways
 * scrolling, down to 1180px (iPad landscape): under 1300px the longest label
 * shortens ("Notes") and the project name truncates sooner.
 * ========================================================================= */
export function TopBar({
  meta, onHome, theme, onToggleTheme, onShowMeta, onImport, onUndo, onRedo, onSave, savedFlash, onShowProjects,
  onExportJSON, onPrint, colourMode, onToggleColour, wireStrength, onWireStrength, onNormalise, normaliseFlash,
  snapEnabled, onToggleSnap, onShowBoq, onShowTitleBlock, onShowNotes,
  sidebarHidden, onToggleSidebar, trialPill = null, onEditFloorPlan = null, onShowShortcuts = null, shortcutsOpen = false,
  syncView: sync = null, onSyncClick = null, onCropScale = null,
}) {
  const projectLabel = meta.projectName || "Untitled Project";
  const sheetLabel = meta.sheetName || "Drawing";
  return (
    <TopBarShell>
      {/* 1. Back + project */}
      <TbGroup first>
        {onHome && <TbButton onClick={onHome} icon={ChevronLeft} label="Dashboard" title="Back to dashboard" fit="back" />}
        <TbBrand />
        <TbProjectPill label={projectLabel} title={`${projectLabel} — ${sheetLabel}`} onClick={onShowMeta} />
      </TbGroup>

      {/* 2. File */}
      <TbGroup label="File">
        <TbButton onClick={onImport} icon={Upload} label="Import" title="Import a plan (PDF or image)" />
        {onCropScale && <TbButton onClick={onCropScale} icon={Crop} label="Crop & scale" title="Adjust crop & scale: keep just the floor plan, and print a PDF plan to scale" />}
        <TbButton onClick={onSave} icon={Save} label={savedFlash ? "Saved ✓" : "Save"} title="Save" kbd="mod+s" flash={savedFlash} />
        {/* Where the save is: green synced, amber on this device / no signal, red not uploaded. */}
        <TbSyncMark view={sync} onClick={onSyncClick} />
        <TbButton onClick={onPrint} icon={Download} label="Download" title="Download a PDF or print" kbd="mod+p" />
      </TbGroup>

      {/* 3. Edit */}
      <TbGroup label="Edit">
        <TbButton onClick={onUndo} icon={Undo2} title="Undo" kbd="mod+z" iconOnly />
        <TbButton onClick={onRedo} icon={Redo2} title="Redo" kbd="mod+shift+z" iconOnly />
      </TbGroup>

      {/* 4. Drawing */}
      <TbGroup label="Drawing">
        <TbButton onClick={onShowNotes} icon={Type} label="Installation notes" shortLabel="Notes" title="Installation notes" />
        <TbButton onClick={onShowTitleBlock} icon={LayoutPanelTop} label="Title block" shortLabel="Title" title="Title block" />
        <TbButton onClick={onShowBoq} icon={ClipboardList} label="Quote" title="Quote: materials list and client quote" />
        {/* Only when this sheet's plan was drawn in Sketch a plan. Icon only
            under 1300px so the bar still fits one row at 1180px. */}
        {onEditFloorPlan && <TbButton onClick={onEditFloorPlan} icon={PencilRuler} label="Edit floor plan" title="Edit floor plan (opens the sketch this plan was drawn in)" collapse />}
      </TbGroup>

      {/* 5. View */}
      <TbGroup label="View">
        <ViewMenu
          snapEnabled={snapEnabled} onToggleSnap={onToggleSnap}
          onNormalise={onNormalise} normaliseFlash={normaliseFlash}
          colourMode={colourMode} onToggleColour={onToggleColour}
          wireStrength={wireStrength} onWireStrength={onWireStrength}
          sidebarHidden={sidebarHidden} onToggleSidebar={onToggleSidebar}
          theme={theme} onToggleTheme={onToggleTheme}
        />
        {onShowShortcuts && <TbShortcutsButton onClick={onShowShortcuts} open={shortcutsOpen} />}
      </TbGroup>

      {/* 6. Try mode: Trial pill + Subscribe, far right */}
      <TbTrialSlot>{trialPill}</TbTrialSlot>
    </TopBarShell>
  );
}

/* The toolbar parts below are shared with the Sketch a plan tool
 * (components/cad/CadSketch.jsx) so the two screens stay one app. */

// The bar itself: 48px, white / navy, one row.
// It never overflows: the bar measures itself (on resize, and when a label or
// name changes) and takes the first of the TB_FIT layouts that fits. Each
// layout is a set of things given up; data-fit-<name> on the bar marks each
// one, and the parts below hide or shorten on it:
//   sc     the Shortcuts button's label (its "?" badge stays)
//   long   long labels take their short form from 1300px too ("Drawing",
//          "Use plan", "Notes", "Title")
//   combo  the Ctrl/⌘ combination badges (Save, Download)
//   pill   the name pill's cap, 220px -> 140px
//   draw   the Draw tool labels: icon + key ("E"), the name in the tooltip
//   keys   the single-key badges
//   help   the Shortcuts "?" badge (the key to all the others)
//   back   the back button's label: icon only, at any width
//   pill2  the name pill's cap, down to 64px, at any width
// Order: the soft four one by one; then, if the tool names and their keys
// still don't both fit, the names go (icon + key) and the soft four come
// back and go again one by one; then the keys, "?", the back label, the pill.
// So from 1300px the keys always show; the badges only exist from 1300px (and
// never on touch), so under that only back / pill2 change anything.
const TB_SOFT = ["sc", "long", "combo", "pill"];
const TB_HARD = ["keys", "help", "back", "pill2"];
const TB_FLAGS = ["draw", ...TB_SOFT, ...TB_HARD];
const TB_FIT = [
  ...[0, 1, 2, 3, 4].map((n) => TB_SOFT.slice(0, n)),
  ...[0, 1, 2, 3, 4].map((n) => ["draw", ...TB_SOFT.slice(0, n)]),
  ...[1, 2, 3, 4].map((n) => ["draw", ...TB_SOFT, ...TB_HARD.slice(0, n)]),
];
export function TopBarShell({ children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const fit = () => {
      if (!el.isConnected) return;
      const end = el.getBoundingClientRect().right - parseFloat(getComputedStyle(el).paddingRight || "0") + 0.5;
      for (const drop of TB_FIT) {
        for (const f of TB_FLAGS) el.toggleAttribute("data-fit-" + f, drop.includes(f));
        let r = 0;
        for (const c of el.children) r = Math.max(r, c.getBoundingClientRect().right);
        if (r <= end) break;
      }
    };
    // Straight from the observers (no animation frame): it only touches the
    // bar, whose own size never changes with it.
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    const mo = new MutationObserver(fit);
    mo.observe(el, { childList: true, subtree: true, characterData: true });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    return () => { ro.disconnect(); mo.disconnect(); };
  }, []);
  return (
    <header ref={ref} className="group/tb relative z-30 flex items-center px-3 h-12 bg-pw-surface border-b border-pw-line whitespace-nowrap">
      {children}
    </header>
  );
}
// What the TopBarShell steps hide (see above). Written out in full so
// Tailwind sees the class names.
const TB_FIT_LABEL = { sc: "group-data-[fit-sc]/tb:!hidden", draw: "group-data-[fit-draw]/tb:!hidden", back: "group-data-[fit-back]/tb:!hidden" };
const TB_FIT_BADGE = { help: "group-data-[fit-help]/tb:!hidden", combo: "group-data-[fit-combo]/tb:!hidden", key: "group-data-[fit-keys]/tb:!hidden" };

// Plotwire wordmark: only from 1600px, where there is room for it.
export function TbBrand() {
  return (
    <span className="hidden min-[1600px]:inline font-semibold text-[15px] tracking-tight px-1 text-slate-900 dark:text-white"
      style={{ fontFamily: "var(--font-space-grotesk), sans-serif" }}>
      Plot<span className="text-[#3FB7C9]">wire</span>
    </span>
  );
}

// The project / sketch name pill; truncates sooner under 1300px, and sooner
// still when the bar is tight (TopBarShell pill / pill2).
export function TbProjectPill({ label, title, onClick, icon: Icon = FileText }) {
  return (
    <button type="button" onClick={onClick} title={title || label}
      className="group h-8 flex items-center gap-1.5 px-2 min-[1300px]:px-2.5 rounded-lg bg-[var(--action)] hover:bg-[var(--action-hover)] text-[color:var(--action-ink)] transition-colors text-[11px] font-semibold min-w-0">
      <Icon size={14} className="opacity-70 shrink-0"/>
      <span className="truncate max-w-[100px] min-[1300px]:max-w-[220px] min-[1300px]:group-data-[fit-pill]/tb:max-w-[140px] group-data-[fit-pill2]/tb:!max-w-[64px]">{label}</span>
      <ChevronRight size={12} className="opacity-70 shrink-0"/>
    </button>
  );
}

// Far right: the Try mode Trial pill + Subscribe (nothing otherwise).
export function TbTrialSlot({ children }) {
  if (!children) return null;
  return <div className="ml-auto pl-4 flex items-center shrink-0">{children}</div>;
}

// One toolbar group: a subtle divider with 8px either side (16px + 1px
// between groups), then the group's buttons 6px apart.
export function TbGroup({ first = false, label, children }) {
  return (
    <>
      {!first && <div aria-hidden className="w-px h-6 bg-slate-200 dark:bg-[#2A3947] mx-2 shrink-0" />}
      <div role="group" aria-label={label} className="flex items-center gap-1.5 shrink-0 min-w-0">{children}</div>
    </>
  );
}

// The standard action button: solid teal, navy icon and label. iconOnly for
// Undo/Redo (the title is the tooltip and the accessible name). shortLabel
// replaces the label under 1300px; collapse drops the label under 1300px
// (icon only, the title is the tooltip). active marks the tool in use:
// navy with a teal ring and icon, the teal button inverted.
// kbd: its shortcut (a key spec, components/Shortcuts.jsx). Always in the
// tooltip ("Save (Ctrl+S)" / "Save (⌘S)"; kbdTip words it instead); as a small
// badge after the label only from 1300px, never on touch, never iconOnly, and
// only while the bar has room (TopBarShell). fit: the TopBarShell step that
// drops this button's label when the bar is tight ("sc", "draw" or "back").
export function TbButton({ onClick, icon: Icon, label, shortLabel, title, kbd = null, kbdTip = null, fit = null, iconOnly = false, collapse = false, active = false, flash = false, disabled = false, trailing = null, buttonProps = {} }) {
  const size = iconOnly ? "w-8" : collapse ? "w-8 min-[1300px]:w-auto min-[1300px]:px-2.5" : "px-2 min-[1300px]:px-2.5";
  const tone = flash ? "bg-emerald-500 text-white"
    : active ? "bg-[#1A2530] text-[#5FD0E0] ring-2 ring-inset ring-[#3FB7C9] dark:bg-[#0B1117]"
    : "bg-[var(--action)] text-[color:var(--action-ink)] hover:bg-[var(--action-hover)]";
  const name = title || label;
  // The badge: a light chip on the teal button (navy key, about 6:1), a teal
  // one on the active navy button.
  const badge = flash ? "bg-white/25 text-white" : active ? "bg-[#3FB7C9]/20 text-[#5FD0E0]" : "bg-white/30 text-[color:var(--action-ink)]";
  const text = collapse ? <span className="hidden min-[1300px]:inline">{label}</span> : shortLabel ? (
    <>
      <span className="hidden min-[1300px]:inline group-data-[fit-long]/tb:!hidden">{label}</span>
      <span className="min-[1300px]:hidden min-[1300px]:group-data-[fit-long]/tb:!inline">{shortLabel}</span>
    </>
  ) : <span>{label}</span>;
  return (
    <button type="button" onClick={onClick} title={kbd ? `${name} (${kbdTip || keyText(kbd)})` : name} disabled={disabled}
      aria-label={iconOnly || collapse ? name : undefined}
      aria-keyshortcuts={kbd ? ariaKeys(kbd) : undefined}
      aria-pressed={active ? true : undefined} {...buttonProps}
      className={`h-8 shrink-0 flex items-center justify-center gap-1.5 rounded-lg text-[11px] font-semibold transition-colors disabled:opacity-50 disabled:cursor-default ${size} ${tone}`}>
      <Icon size={15} className="shrink-0" />
      {!iconOnly && (fit ? <span className={`contents ${TB_FIT_LABEL[fit]}`}>{text}</span> : text)}
      {kbd && SHOW_KBD && !iconOnly && (
        <span aria-hidden className={`hidden min-[1300px]:inline-flex items-center h-4 px-1 -mr-0.5 rounded text-[9.5px] font-semibold leading-none ${badge} ${TB_FIT_BADGE[kbd === "?" ? "help" : kbd.includes("+") ? "combo" : "key"]}`}
          style={{ fontFamily: "var(--font-jetbrains-mono), monospace" }}>{keyText(kbd)}</span>
      )}
      {trailing}
    </button>
  );
}

// Shortcuts (View group, both screens): opens the shortcuts card, or the
// touch gestures card on a touch device. Icon only under 1300px.
export function TbShortcutsButton({ onClick, open = false }) {
  return (
    <TbButton onClick={onClick} icon={Keyboard} label="Shortcuts" collapse fit="sc"
      title={TOUCH ? "Touch gestures" : "Keyboard shortcuts"} kbd={TOUCH ? null : "?"}
      buttonProps={{ "aria-haspopup": "dialog", "aria-expanded": open }} />
  );
}

// A toolbar dropdown: a TbButton with a chevron and a menu under it. Stays
// open while you try options; closes on Escape, a click elsewhere or the
// shortcuts card opening over it ("?", components/Shortcuts.jsx). `open`
// and `onOpenChange` are optional, for a menu that is opened from elsewhere.
// children may be a function of close().
export const TB_MENU_ITEM = "w-full flex items-center gap-2.5 px-3 h-9 rounded-lg text-[12px] font-medium text-slate-700 dark:text-slate-200 hover:bg-[#ECF8FA] dark:hover:bg-white/10 text-left";
export function TbMenu({ icon, label, title, open: openProp, onOpenChange, width = "w-60", children }) {
  const [openState, setOpenState] = useState(false);
  const open = openProp ?? openState;
  const setOpen = (v) => { const n = typeof v === "function" ? v(open) : v; setOpenState(n); onOpenChange && onOpenChange(n); };
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    const shut = () => setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    document.addEventListener(CLOSE_MENUS, shut);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); document.removeEventListener(CLOSE_MENUS, shut); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={ref} className="relative">
      <TbButton onClick={() => setOpen(o => !o)} icon={icon} label={label} title={title}
        trailing={<ChevronDown size={13} className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />}
        buttonProps={{ "aria-haspopup": "menu", "aria-expanded": open }} />
      {open && (
        <div role="menu" aria-label={label} className={`absolute left-0 top-full mt-1.5 ${width} p-1.5 rounded-xl bg-white dark:bg-[#16202B] ring-1 ring-slate-200 dark:ring-[#2A3947] shadow-[0_16px_40px_-12px_rgba(15,23,42,0.35)] z-50`}>
          {typeof children === "function" ? children(() => setOpen(false)) : children}
        </div>
      )}
    </div>
  );
}

// One row of a TbMenu. checked !== undefined makes it a checkbox item.
export function TbMenuItem({ icon: Icon, label, onClick, title, checked, right = null }) {
  const isCheck = checked !== undefined;
  return (
    <button type="button" role={isCheck ? "menuitemcheckbox" : "menuitem"} aria-checked={isCheck ? Boolean(checked) : undefined}
      onClick={onClick} className={TB_MENU_ITEM} title={title}>
      <Icon size={15} className="shrink-0 text-[#22808F]" /> <span className="flex-1">{label}</span>
      {right}
      {isCheck && checked && <Check size={14} className="text-[#22808F]" />}
    </button>
  );
}

// "View" dropdown: Grid, Reset sizes, colour mode, wire lines, Hide panels,
// Light/dark.
function ViewMenu({ snapEnabled, onToggleSnap, onNormalise, normaliseFlash, colourMode, onToggleColour,
                    wireStrength, onWireStrength, sidebarHidden, onToggleSidebar, theme, onToggleTheme }) {
  const colourLabel = colourMode === "navy" ? "Navy" : colourMode === "red" ? "Classic Red" : colourMode === "colour" ? "Colour" : "Mono";
  return (
    <TbMenu icon={SlidersHorizontal} label="View" title="View options" width="w-64">
      <TbMenuItem icon={Grid3x3} label="Grid" checked={Boolean(snapEnabled)} onClick={onToggleSnap} />
      <TbMenuItem icon={Ruler} label={normaliseFlash ? "Sizes reset ✓" : "Reset sizes"} onClick={onNormalise} title="Make all symbols the same size" />
      <TbMenuItem icon={PaletteIcon} label="Colours" onClick={onToggleColour} title="Cycle the symbol colours"
        right={<span className="text-[11px] font-semibold text-[#22808F]">{colourLabel}</span>} />
      {/* Wire lines: how dark and thick the dashed wiring lines draw, on screen,
          in print and in the PDF. Saved on the drawing. */}
      {onWireStrength && (
        <div className="px-3 pt-1.5 pb-2" title="How dark and thick the dashed wiring lines are, on screen, in print and in the PDF">
          <div className="flex items-center gap-2.5 h-7 text-[12px] font-medium text-slate-700 dark:text-slate-200">
            <Cable size={15} className="shrink-0 text-[#22808F]" /> Wire lines
          </div>
          <ChoiceGroup label="Wire lines" options={WIRE_STRENGTHS} value={normaliseWireStrength(wireStrength)} onChange={onWireStrength} />
        </div>
      )}
      <TbPanelsItem hidden={sidebarHidden} onClick={onToggleSidebar} />
      <TbThemeItem theme={theme} onClick={onToggleTheme} />
    </TbMenu>
  );
}

export function TbPanelsItem({ hidden, onClick }) {
  return <TbMenuItem icon={hidden ? PanelLeftOpen : PanelLeftClose} label={hidden ? "Show panels" : "Hide panels"} onClick={onClick} />;
}

export function TbThemeItem({ theme, onClick }) {
  if (!onClick) return null;
  return <TbMenuItem icon={theme === "dark" ? Sun : Moon} label={theme === "dark" ? "Light mode" : "Dark mode"} onClick={onClick} />;
}

/* ============================================================================
 * SHEET TABS — switch between the drawings (floors) in a project
 * ========================================================================= */
// Also the strip over the Sketch a plan canvas: one tab (the sketch), label
// "Plan", no onAdd so there is no Add floor button.
// onAddWall: + Add becomes a choice, Floor or Wall view (lib/wallView).
export function SheetTabs({ sheets, activeId, onSwitch, onAdd, onRename, onDelete, label = "Drawings", onAddWall = null }) {
  const [editingId, setEditingId] = useState(null);
  const [addMenu, setAddMenu] = useState(null); // the menu's place on screen, while open
  const addBtnRef = useRef(null);
  useEffect(() => {
    if (!addMenu) return;
    // A press on + Add itself is left to its own click (which closes it).
    const close = (e) => {
      if (e.type === "keydown" && e.key !== "Escape") return;
      if (e.type === "pointerdown" && addBtnRef.current && addBtnRef.current.contains(e.target)) return;
      setAddMenu(null);
    };
    const t = setTimeout(() => { window.addEventListener("pointerdown", close); window.addEventListener("keydown", close); window.addEventListener("resize", close); }, 0);
    return () => { clearTimeout(t); window.removeEventListener("pointerdown", close); window.removeEventListener("keydown", close); window.removeEventListener("resize", close); };
  }, [addMenu]);
  const openAddMenu = () => {
    const r = addBtnRef.current && addBtnRef.current.getBoundingClientRect();
    setAddMenu(r ? { left: Math.max(8, Math.min(r.left, window.innerWidth - 228)), top: r.bottom + 4 } : { left: 8, top: 48 });
  };
  const [draft, setDraft] = useState("");
  // Escape closes the input, and some browsers fire blur when a focused element
  // is removed -- which would commit the very edit we just cancelled. The flag
  // lets commit() know the edit was abandoned.
  const cancelledRef = useRef(false);
  // Double-TAP detection. A plain <div> doesn't reliably get a dblclick on iOS /
  // Android, so touch gets its own "two taps in a row" check; mouse keeps the
  // native onDoubleClick.
  const lastTapRef = useRef({ id: null, at: 0 });

  const startRename = (s) => { cancelledRef.current = false; setDraft(s.name); setEditingId(s.id); };
  const commit = () => {
    if (cancelledRef.current) { cancelledRef.current = false; setEditingId(null); return; }
    const name = draft.trim();
    if (editingId && name) onRename(editingId, name); // a blank name keeps the old one
    setEditingId(null);
  };
  const cancel = () => { cancelledRef.current = true; setEditingId(null); };

  const onTabPointerUp = (s, e) => {
    if (e.pointerType !== "touch" || editingId === s.id) return;
    const now = Date.now();
    const prev = lastTapRef.current;
    if (prev.id === s.id && now - prev.at < 400) {
      lastTapRef.current = { id: null, at: 0 };
      startRename(s);
    } else {
      lastTapRef.current = { id: s.id, at: now };
    }
  };

  return (
    <div className="flex items-stretch gap-1.5 px-3 h-11 bg-[#2C3E50] border-b border-black/25 shadow-sm shrink-0 overflow-x-auto
                    [&::-webkit-scrollbar]:h-0">
      <div className="flex items-center pr-1 text-[9px] font-medium tracking-wider text-slate-300/75 uppercase shrink-0"
           style={{ fontFamily: "var(--font-jetbrains-mono), monospace" }}>
        {label}
      </div>
      {sheets.map(s => {
        const active = s.id === activeId;
        return (
          <div key={s.id}
            onClick={() => !active && onSwitch(s.id)}
            onDoubleClick={() => startRename(s)}
            onPointerUp={(e) => onTabPointerUp(s, e)}
            title={active ? "Double-click (or double-tap) to rename" : "Click to open - double-click or double-tap to rename"}
            // touch-action: manipulation stops iOS treating the second tap as
            // zoom-the-page, so the double-tap reaches us as a rename.
            style={{ touchAction: "manipulation" }}
            className={`group relative flex items-center gap-2 px-3 my-1.5 rounded-lg cursor-pointer transition-all shrink-0 ${
              active
                ? "bg-white ring-1 ring-[#3FB7C9]/60 shadow-sm text-slate-900"
                : "bg-white/10 hover:bg-white/20 text-slate-200"
            }`}>
            {isWallSheet(s)
              ? <span title="Wall view" aria-label="Wall view" className={`w-2 h-1.5 rounded-[1px] shrink-0 ${active ? "bg-[#3FB7C9]" : "bg-slate-400"}`}/>
              : <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${active ? "bg-[#3FB7C9]" : "bg-slate-400"}`}/>}
            {editingId === s.id ? (
              <input
                autoFocus value={draft}
                // Focusing selects the whole name, so typing replaces it.
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commit}
                onKeyDown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") cancel(); }}
                onClick={(e) => e.stopPropagation()}
                onPointerUp={(e) => e.stopPropagation()}
                aria-label="Drawing name"
                // Grows with the name so a longer one stays readable while typing.
                style={{ width: Math.min(260, Math.max(96, (draft.length + 1) * 7.5)) }}
                className="text-[12px] font-medium bg-transparent outline-none border-b border-[#3FB7C9] text-slate-900"/>
            ) : (
              <span className={`text-[12px] whitespace-nowrap select-none ${active ? "font-semibold text-slate-900" : "font-medium"}`}>
                {s.name}
              </span>
            )}
            {sheets.length > 1 && (
              <button
                onClick={(e) => { e.stopPropagation(); if (confirm(`Delete "${s.name}"? This removes that drawing and everything on it.`)) onDelete(s.id); }}
                onPointerUp={(e) => e.stopPropagation()}
                title="Delete drawing"
                className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-500 transition-opacity shrink-0">
                <X size={12}/>
              </button>
            )}
          </div>
        );
      })}
      {onAdd && !onAddWall && (
      <button
        onClick={onAdd}
        title="Add another drawing (e.g. First floor)"
        className="flex items-center gap-1 px-2.5 my-1.5 rounded-lg text-[11px] font-medium text-[#5fd0e0] hover:bg-white/10 transition-colors shrink-0">
        <Plus size={13}/> Add floor
      </button>
      )}
      {onAdd && onAddWall && (
      <button
        ref={addBtnRef}
        onClick={() => (addMenu ? setAddMenu(null) : openAddMenu())}
        aria-haspopup="menu" aria-expanded={!!addMenu}
        title="Add a floor or a wall view"
        className="flex items-center gap-1 px-2.5 my-1.5 rounded-lg text-[11px] font-medium text-[#5fd0e0] hover:bg-white/10 transition-colors shrink-0">
        <Plus size={13}/> Add
      </button>
      )}
      {addMenu && typeof document !== "undefined" && createPortal(
        <div role="menu" aria-label="Add" data-add-menu=""
          onPointerDown={(e) => e.stopPropagation()}
          // height: the page's "body > div { height: 100% }" would stretch it.
          style={{ position: "fixed", left: addMenu.left, top: addMenu.top, zIndex: 80, height: "auto" }}
          className="w-[220px] rounded-xl bg-pw-surface ring-1 ring-pw-line shadow-xl p-1.5 text-pw-ink">
          <button type="button" role="menuitem" onClick={() => { setAddMenu(null); onAdd(); }}
            className="w-full text-left px-3 py-2.5 rounded-lg hover:bg-[#ECF8FA] dark:hover:bg-white/5">
            <div className="text-[12.5px] font-semibold">Floor</div>
            <div className="text-[10.5px] text-pw-muted">Another floor plan, e.g. First floor</div>
          </button>
          <button type="button" role="menuitem" onClick={() => { setAddMenu(null); onAddWall(); }}
            className="w-full text-left px-3 py-2.5 rounded-lg hover:bg-[#ECF8FA] dark:hover:bg-white/5">
            <div className="text-[12.5px] font-semibold">Wall view</div>
            <div className="text-[10.5px] text-pw-muted">One wall drawn to scale, for a wall layout</div>
          </button>
        </div>,
        document.body
      )}
    </div>
  );
}

/* ============================================================================
 * PALETTE (left sidebar)
 * ========================================================================= */
// The Symbols panel's view, remembered on this device ("mine" or "all").
const PALETTE_VIEW_KEY = "plotwire.palette.view";
function readPaletteView() {
  try { return window.localStorage.getItem(PALETTE_VIEW_KEY) === "all" ? "all" : "mine"; } catch { return "mine"; }
}
function savePaletteView(v) {
  try { window.localStorage.setItem(PALETTE_VIEW_KEY, v); } catch { /* private mode: not remembered */ }
}
const PALETTE_SWITCH = (on) => `flex-1 h-10 rounded-lg text-[12.5px] font-semibold transition-colors ${
  on ? "bg-[#D8F0F4] text-[#1A2530] ring-1 ring-[#3FB7C9]/50 dark:bg-[#3FB7C9]/20 dark:text-[#E6F7FA] dark:ring-[#3FB7C9]/50"
     : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#22303D]"
}`;

export function Palette({ onPalettePointerDown, onFurniturePointerDown, symbolScale, setSymbolScale, colourMode, stampId = null }) {
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState("electrical"); // "electrical" | "floor"
  // The symbols this account ticked in its Symbol Library (by default the
  // Domestic starter: the picker exactly as it always was). Ticks only change
  // what is offered here; placed symbols always draw (findSymbol).
  const { symbolLibrary, recentSymbols } = useApp();
  const [libraryOpen, setLibraryOpen] = useState(false);
  // Two views, the last one remembered on this device: "mine", the symbols
  // ticked in the Symbol Library (the panel as it always was), and "all",
  // every symbol in the library by category, ready to place. Placing one from
  // All never ticks it; Recent keeps it to hand.
  const [view, setViewState] = useState("mine");
  useEffect(() => { setViewState(readPaletteView()); }, []);
  const setView = (v) => { setViewState(v); savePaletteView(v); };
  const [openCats, setOpenCats] = useState(() => new Set()); // All: the categories folded open
  const scrollRef = useRef(null);
  const catRefs = useRef({});
  // After the ticked symbols, the custom box and circle
  // (lib/labelledShapes.js) and the floor links (drawing marks,
  // lib/symbolDrafts/marks.jsx): offered to every account, without a tick,
  // unless they're ticked already (then they're in their own group).
  const groups = useMemo(() => {
    const out = pickerGroups(picksFromSettings(symbolLibrary)).map((g) => ({ ...g, items: [...g.items] }));
    const have = new Set(out.flatMap((g) => g.items.map((i) => i.sym.id)));
    const offer = (label, ids, category) => {
      const items = ids.filter((id) => !have.has(id))
        .map((id) => ({ sym: findSymbol(id), meta: SYMBOL_META[id] || {}, category })).filter((i) => i.sym);
      if (!items.length) return;
      const same = out.find((g) => g.label === label);
      if (same) same.items.push(...items); else out.push({ label, items });
    };
    offer("Custom symbols", LABELLED_SHAPES, "shapes");
    offer("Floor links", FLOOR_LINKS, "marks");
    return out;
  }, [symbolLibrary]);
  const all = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  // Every symbol in the library, by its category (drafts never).
  const library = useMemo(() => {
    const syms = librarySymbols();
    return LIBRARY_CATEGORIES
      .map((c) => ({ key: c.key, label: c.label, items: syms.filter((sym) => sym.category === c.key).map((sym) => ({ sym, meta: SYMBOL_META[sym.id] || {}, category: c.key })) }))
      .filter((c) => c.items.length);
  }, []);
  const everything = useMemo(() => library.flatMap((c) => c.items), [library]);
  // Recent: the account's last symbols placed (lib/recentSymbols.js), newest
  // first, from anywhere in the library (so one placed from All stays to
  // hand). None yet: no Recent row at all.
  const recent = useMemo(() => {
    const offered = new Map(everything.map((i) => [i.sym.id, i]));
    return (recentSymbols || []).map((e) => offered.get(e.id)).filter(Boolean);
  }, [recentSymbols, everything]);
  const q = query.trim().toLowerCase();
  const matches = ({ sym, meta }) =>
    (meta?.description || sym.name).toLowerCase().includes(q) ||
    sym.name.toLowerCase().includes(q) ||
    String(sym.code || "").toLowerCase().includes(q) ||
    String(sym.searchWords || "").toLowerCase().includes(q);
  const searchResults = q ? (view === "all" ? everything : all).filter(matches) : null;
  // My symbols: matches from the rest of the library, ready to place.
  const elsewhere = useMemo(() => {
    if (!q || view === "all") return [];
    const here = new Set(all.map((i) => i.sym.id));
    return everything.filter((i) => !here.has(i.sym.id) && matches(i));
  }, [q, all, everything, view]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggleCat = (key) => setOpenCats((o) => { const n = new Set(o); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  // A category chip: open that category and bring it to the top of the list.
  const jumpTo = (key) => {
    setOpenCats((o) => (o.has(key) ? o : new Set([...o, key])));
    requestAnimationFrame(() => {
      const box = scrollRef.current, el = catRefs.current[key];
      if (box && el) box.scrollTop = Math.max(0, el.offsetTop - 8);
    });
  };
  // Opens the Symbol Library over the editor, to tick what My symbols offers.
  const moreLink = (
    <button type="button" onClick={() => setLibraryOpen(true)}
      className="w-full mt-1 mb-1 flex items-center justify-center gap-1.5 rounded-lg py-2 text-[12px] font-semibold text-[#22808F] dark:text-[#5fd0e0] border border-dashed border-[#2C97A8]/60 hover:bg-[#2C97A8]/10 transition-colors">
      <Plus size={13}/> {view === "all" ? "Choose My symbols…" : "More symbols…"}
    </button>
  );

  // A double-tap (double-click) on a tile starts stamp mode with it
  // (components/ElectricalPlanTool.jsx); that tile gets a thick teal ring.
  const stampRing = (id) => (id === stampId ? " ring-[3px] !ring-[#2C97A8] bg-[#3FB7C9]/10" : "");
  const tileTitle = (label, meta) => label + (meta?.height ? ` · ${meta.height}` : "") + " · double-tap to place one after another";

  const Tile = ({ sym, meta }) => {
    const cols = resolveColours(sym.id, colourMode || "colour");
    const label = meta?.description || sym.name;
    return (
      <div
        onPointerDown={(e) => onPalettePointerDown(e, sym.id)}
        style={{ touchAction: "none" }}
        title={tileTitle(label, meta)}
        aria-pressed={sym.id === stampId ? true : undefined}
        className={`group relative bg-white dark:bg-[#22303D] hover:bg-slate-50 dark:hover:bg-[#283643] rounded-xl ring-1 ring-slate-200 dark:ring-[#2A3947] hover:ring-[#3FB7C9]/40 hover:shadow-sm
                   cursor-grab active:cursor-grabbing p-3 flex flex-col items-center gap-2 select-none [&>*]:pointer-events-none
                   transition-all duration-200 hover:-translate-y-0.5${stampRing(sym.id)}`}>
        <svg viewBox={VIEWBOX} width="46" height="46"
             style={{ color: cols.body, "--feeder": cols.feeder, filter: `drop-shadow(0 0 5px ${cols.body}30)`, pointerEvents: "none" }}
             className="relative z-10 transition-transform duration-200 group-hover:scale-110">
          {sym.svg}
        </svg>
        <div className="relative z-10 text-[9px] text-center text-slate-700 dark:text-slate-200 leading-tight font-medium line-clamp-3">{label}</div>
        {meta?.height && (
          <div className="text-[8px] text-slate-500 tabular-nums">{meta.height}</div>
        )}
      </div>
    );
  };

  // A Recent tile: the symbol alone, small, four to a row; its name in the
  // tooltip. Picked up and placed exactly like a tile in the list.
  const RecentTile = ({ sym, meta }) => {
    const cols = resolveColours(sym.id, colourMode || "colour");
    const label = meta?.description || sym.name;
    return (
      <div
        onPointerDown={(e) => onPalettePointerDown(e, sym.id)}
        style={{ touchAction: "none" }}
        title={tileTitle(label, meta)}
        aria-label={label}
        aria-pressed={sym.id === stampId ? true : undefined}
        data-recent-symbol={sym.id}
        className={`bg-white dark:bg-[#22303D] hover:bg-slate-50 dark:hover:bg-[#283643] rounded-lg ring-1 ring-slate-200 dark:ring-[#2A3947] hover:ring-[#3FB7C9]/40
                   cursor-grab active:cursor-grabbing h-11 flex items-center justify-center select-none [&>*]:pointer-events-none transition-colors${stampRing(sym.id)}`}>
        <svg viewBox={VIEWBOX} width="30" height="30" style={{ color: cols.body, "--feeder": cols.feeder, pointerEvents: "none" }}>
          {sym.svg}
        </svg>
      </div>
    );
  };

  // Furniture tile (Floor Plan mode). Always navy, no colour modes.
  const FurnTile = ({ item }) => (
    <div
      onPointerDown={(e) => onFurniturePointerDown(e, item.id)}
      style={{ touchAction: "none" }}
      title={item.name}
      className="group relative bg-white dark:bg-[#22303D] hover:bg-slate-50 dark:hover:bg-[#283643] rounded-xl ring-1 ring-slate-200 dark:ring-[#2A3947] hover:ring-[#3FB7C9]/40 hover:shadow-sm
                 cursor-grab active:cursor-grabbing p-3 flex flex-col items-center gap-2 select-none [&>*]:pointer-events-none
                 transition-all duration-200 hover:-translate-y-0.5">
      <svg viewBox={FURNITURE_VIEWBOX} width="46" height="46"
           style={{ color: FURNITURE_COLOUR, pointerEvents: "none" }}
           className="relative z-10 transition-transform duration-200 group-hover:scale-110 dark:invert">
        {item.svg}
      </svg>
      <div className="relative z-10 text-[9px] text-center text-slate-700 dark:text-slate-200 leading-tight font-medium line-clamp-3">{item.name}</div>
    </div>
  );

  const floor = false; // Floor-plan furniture retired: the sketch is now the floor-plan tool
  return (
    <SidePanel side="left" title={floor ? "Floor Plan" : "Symbols"} eyebrow={floor ? "LAYOUT" : "ELECTRICAL LEGEND"}>

      {!floor && (
      <div className="px-3 py-3 border-b border-slate-200 dark:border-[#263441]">
        <div data-palette-switch="" role="group" aria-label="Which symbols to show"
             className="flex gap-1 p-1 mb-2.5 rounded-xl bg-slate-50 dark:bg-[#0E141B] ring-1 ring-slate-200 dark:ring-[#2A3947]">
          <button type="button" aria-pressed={view === "mine"} onClick={() => setView("mine")} className={PALETTE_SWITCH(view === "mine")}>My symbols</button>
          <button type="button" aria-pressed={view === "all"} onClick={() => setView("all")} className={PALETTE_SWITCH(view === "all")}>All symbols</button>
        </div>
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search symbols"
            placeholder={view === "all" ? "Search every symbol…" : "Search symbols…"}
            className="w-full pl-9 pr-8 py-2 text-[12.5px] bg-white dark:bg-[#0E141B] rounded-lg ring-1 ring-slate-300 dark:ring-[#2A3947] focus:ring-[#3FB7C9]/50 focus:outline-none text-slate-900 dark:text-slate-100 placeholder:text-slate-400"/>
          {query && (
            <button onClick={() => setQuery("")} aria-label="Clear search" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700">
              <X size={13}/>
            </button>
          )}
        </div>
      </div>
      )}

      {/* All symbols: a chip for each category, to jump to it (opened). */}
      {!floor && view === "all" && !q && (
        <div data-palette-chips="" className="px-3 py-2 border-b border-slate-200 dark:border-[#263441] flex gap-1.5 overflow-x-auto
                        [&::-webkit-scrollbar]:h-1 [&::-webkit-scrollbar-thumb]:bg-slate-300/60 [&::-webkit-scrollbar-thumb]:rounded-full">
          {library.map((c) => (
            <button key={c.key} type="button" onClick={() => jumpTo(c.key)}
              className="shrink-0 h-8 px-2.5 rounded-full text-[11px] font-semibold whitespace-nowrap bg-slate-50 text-slate-700 ring-1 ring-slate-200 hover:bg-[#D8F0F4] hover:ring-[#3FB7C9]/40
                         dark:bg-[#22303D] dark:text-slate-200 dark:ring-[#2A3947] dark:hover:bg-[#3FB7C9]/15">
              {c.label}
            </button>
          ))}
        </div>
      )}

      {/* Recent: stays in view above the list (at most two rows of four), so
          the symbol just used is never a scroll away. Not while searching. */}
      {!floor && !q && recent.length > 0 && (
        <div data-palette-recent className="px-3 pt-2.5 pb-3 border-b border-slate-200 dark:border-[#263441]">
          <div className={`px-0.5 mb-1.5 ${SECTION_LABEL}`}>Recent</div>
          <div className="grid grid-cols-4 gap-1.5">
            {recent.map(({ sym, meta }) => <RecentTile key={sym.id} sym={sym} meta={meta} />)}
          </div>
        </div>
      )}

      <div data-palette-scroll ref={scrollRef} className="relative flex-1 overflow-y-auto px-3 py-3
                      [&::-webkit-scrollbar]:w-1.5
                      [&::-webkit-scrollbar-track]:bg-transparent
                      [&::-webkit-scrollbar-thumb]:bg-slate-300/60
                      [&::-webkit-scrollbar-thumb]:rounded-full">
        {floor ? (
          <>
            <div className="px-0.5 mb-2 text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
              Drag onto the plan to sketch a layout. Not counted as electrical.
            </div>
            {["Furniture", "Openings"].map((grp) => {
              const items = FURNITURE.filter((it) => (it.group || "Furniture") === grp);
              if (!items.length) return null;
              return (
                <section key={grp} className="mb-4 last:mb-1">
                  <div className={`px-0.5 mb-2 ${SECTION_LABEL}`}>{grp}</div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {items.map((item) => <FurnTile key={item.id} item={item} />)}
                  </div>
                </section>
              );
            })}
          </>
        ) : searchResults ? (
          <>
            {searchResults.length ? (
              <div className="grid grid-cols-2 gap-2.5">
                {searchResults.map(({ sym, meta }) => <Tile key={sym.id} sym={sym} meta={meta} />)}
              </div>
            ) : (
              <div className="text-center text-[12px] text-slate-500 py-6">{elsewhere.length ? `None of your symbols match “${query}”.` : `No symbols match “${query}”.`}</div>
            )}
            {elsewhere.length > 0 && (
              <section data-palette-elsewhere="" className="mt-4">
                <div className={`px-0.5 mb-2 ${SECTION_LABEL}`}>In the full library</div>
                <div className="grid grid-cols-2 gap-2.5">
                  {elsewhere.map(({ sym, meta }) => <Tile key={sym.id} sym={sym} meta={meta} />)}
                </div>
                <div className="mt-3">{moreLink}</div>
              </section>
            )}
          </>
        ) : view === "all" ? (
          <>
            {library.map((c) => {
              const open = openCats.has(c.key);
              return (
                <section key={c.key} data-palette-cat={c.key} ref={(el) => { catRefs.current[c.key] = el; }} className="mb-2">
                  <button type="button" aria-expanded={open} onClick={() => toggleCat(c.key)}
                    className="w-full min-h-[40px] flex items-center gap-2 px-2 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-[#22303D]">
                    <ChevronDown size={14} className={`shrink-0 text-slate-500 transition-transform ${open ? "" : "-rotate-90"}`}/>
                    <span className={`flex-1 ${SECTION_LABEL}`}>{c.label}</span>
                    <span className="text-[10px] tabular-nums font-semibold text-slate-500 dark:text-slate-400">{c.items.length}</span>
                  </button>
                  {open && (
                    <div className="grid grid-cols-2 gap-2.5 mt-1.5 mb-3">
                      {c.items.map(({ sym, meta }) => <Tile key={sym.id} sym={sym} meta={meta} />)}
                    </div>
                  )}
                </section>
              );
            })}
            {moreLink}
          </>
        ) : (
          <>
            {groups.map((g) => (
              <section key={g.label} className="mb-4">
                <div className={`px-0.5 mb-2 ${SECTION_LABEL}`}>{g.label}</div>
                <div className="grid grid-cols-2 gap-2.5">
                  {g.items.map(({ sym, meta }) => <Tile key={sym.id} sym={sym} meta={meta} />)}
                </div>
              </section>
            ))}
            {!groups.length && <div className="text-center text-[12px] text-slate-500 py-6">No symbols ticked for this picker.</div>}
            {moreLink}
          </>
        )}
      </div>

      {!floor ? (
      <div className="border-t border-slate-200 dark:border-[#263441] px-4 py-3 bg-[#E3EAF3] dark:bg-[#141C24]">
        <div className="flex items-center justify-between mb-1.5">
          <span className="uppercase tracking-wider text-[9px] text-slate-500">Symbol Size</span>
          <span className="tabular-nums text-slate-700 text-[10px]">{Math.round(symbolScale*100)}%</span>
        </div>
        <input type="range" min={SYMBOL_SCALE.min} max={SYMBOL_SCALE.max} step="0.1" value={symbolScale}
               onChange={(e) => setSymbolScale(parseFloat(e.target.value))}
               className="w-full accent-[#3FB7C9]"/>
      </div>
      ) : (
      <div className="border-t border-slate-200 dark:border-[#263441] px-4 py-3 bg-[#E3EAF3] dark:bg-[#141C24] text-[9px] text-slate-500 leading-relaxed">
        Select a piece on the plan to move, rotate or delete it.
      </div>
      )}
      {libraryOpen && typeof document !== "undefined" && createPortal(
        <SymbolLibrary modal onClose={() => setLibraryOpen(false)}/>,
        document.body,
      )}
    </SidePanel>
  );
}

/* ============================================================================
 * SIDE PANELS — shared with the Sketch a plan tool
 * ----------------------------------------------------------------------------
 * The left panel has the navy header (title + mono eyebrow); the right one
 * (Inspector) a plain header with an optional collapse arrow.
 * ========================================================================= */
export function SidePanel({ side = "left", title, eyebrow = null, onCollapse = null, children }) {
  const left = side === "left";
  return (
    <aside className={`w-64 bg-[#EBEFF6] dark:bg-[#1A2530] ${left ? "border-r" : "border-l"} border-pw-line flex flex-col`}>
      {left ? (
        <div className="px-4 h-11 flex items-center justify-between bg-pw-brand border-b border-black/25 shadow-sm">
          <div className="text-[15px] font-semibold text-white" style={{ fontFamily: "var(--font-space-grotesk), sans-serif" }}>{title}</div>
          {eyebrow && <div className="text-[9px] tracking-wider text-slate-300/70 font-medium" style={{ fontFamily: "var(--font-jetbrains-mono), monospace" }}>{eyebrow}</div>}
        </div>
      ) : (
        <div className="pl-4 pr-2 h-11 flex items-center justify-between border-b border-pw-line">
          <div className="text-[15px] font-semibold text-pw-ink" style={{ fontFamily: "var(--font-space-grotesk), sans-serif" }}>{title}</div>
          {onCollapse && (
            <button onClick={onCollapse} title={`Hide ${String(title).toLowerCase()}`}
              className="w-8 h-8 flex items-center justify-center rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-[#263441]">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18l6-6-6-6"/></svg>
            </button>
          )}
        </div>
      )}
      {children}
    </aside>
  );
}

// A collapsed right panel: a thin strip with the arrow to bring it back.
export function CollapsedPanel({ onExpand, title = "Show inspector" }) {
  return (
    <div className="w-9 bg-[#EBEFF6] dark:bg-[#1A2530] border-l border-pw-line flex flex-col items-center pt-1.5">
      <button onClick={onExpand} title={title}
        className="w-8 h-8 flex items-center justify-center rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-[#263441]">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
      </button>
    </div>
  );
}

// Inspector building blocks: the small uppercase section label, a choice chip
// (on / off) and the slate panel button.
export const PANEL_LABEL = "text-[9px] tracking-[0.2em] uppercase text-slate-500 dark:text-slate-400";
export const panelChoice = (on) => `px-1 py-1 text-[9px] tracking-wider rounded-md transition-all ${
  on ? "bg-[#D8F0F4] text-[#22808F] ring-1 ring-[#3FB7C9]/30 dark:bg-[#3FB7C9]/15 dark:text-[#5FD0E0] dark:ring-[#3FB7C9]/40"
     : "bg-slate-50 text-slate-600 dark:text-slate-300 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-[#22303D] dark:ring-[#2A3947] dark:hover:bg-[#283643]"
}`;
export const PANEL_BTN = "px-3 py-2 bg-pw-surface ring-1 ring-pw-line hover:ring-[var(--teal-600)] text-pw-ink-2 hover:text-pw-ink rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1.5 transition-all";
export const PANEL_BTN_DANGER = "px-3 py-2 bg-pw-surface ring-1 ring-pw-line hover:ring-red-400 hover:bg-red-500/[0.08] hover:text-red-600 dark:hover:text-red-300 text-pw-ink-2 rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1.5 transition-all";

/* Panel section label -- "SOCKETS & DATA" in the symbol palette, and the
 * section labels in the Sketch a plan panels. slate-600 / slate-400 keep it
 * AA on the panel colours in light and dark. */
export const SECTION_LABEL = "text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-600 dark:text-slate-400";
export function SectionLabel({ children, className = "mb-2" }) {
  return <div className={`px-0.5 ${className} ${SECTION_LABEL}`}>{children}</div>;
}

// Readable panel body / helper text (13px / 12px, AA in both themes).
export const PANEL_TEXT = "text-[13px] leading-snug text-slate-800 dark:text-slate-100";
export const PANEL_HELP = "text-[12px] leading-relaxed text-slate-600 dark:text-slate-300";

/* Pick-one control. Selected = the app's solid teal button (navy text);
 * unselected = white with a thin border. Obvious at a glance which is on.
 * columns: how many to a row (default all in one). */
export function ChoiceGroup({ options, value, onChange, label, columns = null }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${columns || options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={String(o.value)} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.value)}
            className={`h-9 px-1.5 rounded-lg text-[13px] font-semibold whitespace-nowrap transition-colors ${
              on ? "bg-[var(--action)] text-[color:var(--action-ink)] ring-1 ring-[var(--action)] hover:bg-[var(--action-hover)]"
                 : "bg-white text-[#1A2530] ring-1 ring-slate-300 hover:bg-slate-50 dark:bg-[#0E141B] dark:text-slate-100 dark:ring-[#2A3947] dark:hover:bg-[#16202B]"
            }`}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// A settings row: label (and optional helper line) left, on/off switch right.
export function ToggleRow({ label, hint = null, checked, onChange }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
      className="w-full flex items-center gap-3 py-1.5 text-left">
      <span className="flex-1 min-w-0">
        <span className={`block font-medium ${PANEL_TEXT}`}>{label}</span>
        {hint && <span className={`block ${PANEL_HELP}`}>{hint}</span>}
      </span>
      <span aria-hidden className={`relative shrink-0 w-10 h-6 rounded-full transition-colors ${checked ? "bg-[var(--action)]" : "bg-slate-300 dark:bg-[#2A3947]"}`}>
        <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-4" : ""}`} />
      </span>
    </button>
  );
}

// Schedule-style list: label left, teal number / value right (as the editor's
// Inspector schedule).
export function ScheduleRows({ rows }) {
  return (
    <table className="w-full tabular-nums">
      <tbody>
        {rows.map(([name, v]) => (
          <tr key={name} className="border-b border-slate-200 dark:border-[#263441] last:border-0">
            <td className={`py-2 ${PANEL_TEXT}`}>{name}</td>
            <td className="py-2 text-right text-[13px] text-[#1C6F7C] dark:text-[#5FD0E0] font-semibold">{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// Readable panel button (13px). danger = delete.
export function PanelAction({ onClick, children, danger = false, primary = false, className = "" }) {
  return (
    <button type="button" onClick={onClick}
      className={`h-9 px-3 rounded-lg text-[13px] font-semibold flex items-center justify-center gap-1.5 ring-1 transition-colors ${className} ${
        danger ? "bg-white text-red-700 ring-red-300 hover:bg-red-50 dark:bg-[#0E141B] dark:text-red-300 dark:ring-red-400/40 dark:hover:bg-red-500/10"
        : primary ? "bg-[var(--action)] text-[color:var(--action-ink)] ring-transparent hover:bg-[var(--action-hover)]"
               : "bg-white text-[#1A2530] ring-slate-300 hover:bg-slate-50 dark:bg-[#0E141B] dark:text-slate-100 dark:ring-[#2A3947] dark:hover:bg-[#16202B]"
      }`}>
      {children}
    </button>
  );
}

/* ============================================================================
 * WORKSPACE — the dark surround + the sheet inside it
 * ========================================================================= */
/* How long the sheet must hold still before the composited layer is released.
   Long enough not to be dropped between two frames of a drag, short enough
   that the re-raster is not noticeable. */
const SETTLE_MS = 180;

export function Workspace({
  viewportRef, drawingAreaRef, sheetTransformRef, pan, zoom,
  meta, notes, updateMeta, updateNotes, onSheetField,
  bgImage, placed, wires, annotations,
  furniture,
  walls, wallDraft, wallCursor, wallThickness,
  legendItems, colourMode, wireStrength, symbolSize,
  wireStart, onWireSelect,
  spacePressed, DRAW, showGrid, gridSize,
  onViewportMouseDown, onViewportMouseMove, onViewportMouseUp, onViewportDoubleClick,
  onDrawingDrop, onDrawingDragOver, onDrawingDragLeave,
  onItemMouseDown, onAnnotationBodyMouseDown, onAnnotationAnchorMouseDown,
  onFurnitureMouseDown, startFurnRotating, startFurnResizing,
  onWallMouseDown,
  startRotating,
  multi = null, onViewportPointerDownCapture = null, lineDraft = null,
  lineGuide = null, onLineEndDown = null, callout = null, zone = null,
  wall = null, wallName = "",
}) {
  /* ------------------------------------------------------------------------
   * Symbols went blurry on zoom and never recovered.
   *
   * will-change: transform promotes this whole 1587x1123 subtree to its own
   * composited layer. That is what keeps panning smooth -- but a PERMANENT
   * layer means the compositor scales a CACHED TEXTURE on zoom instead of
   * re-rasterising the vectors, so every symbol softens and stays soft. The
   * print preview renders byte-identical markup and is sharp precisely
   * because nothing in its ancestor chain is promoted.
   *
   * So: promote for the gesture, release once the sheet holds still, and the
   * layer re-rasterises at the new scale. Same settle idea PlanBackground uses
   * for its windowed redraw. Written straight to the node rather than through
   * state, so a gesture does not re-render the sheet on every frame.
   * --------------------------------------------------------------------- */
  /* Supersample factor. 1 everywhere except a touch device with the flag on,
     where it is 2. See lib/touch.js for why, and for the hard cap. */
  const N = supersampleFactor();

  useEffect(() => {
    const el = sheetTransformRef && sheetTransformRef.current;
    if (!el) return;
    // DESKTOP: promote for the gesture, release on settle so the layer
    // re-rasterises at the new scale.
    //
    // TOUCH: iOS keeps the sheet on a composited layer of its own regardless,
    // because pinch mutates the transform continuously, and then stretches
    // that layer's cached raster -- which is why removing the hint fixed
    // desktop but not the iPad, and why CadSketch is soft too even though it
    // zooms via an SVG <g> rather than CSS. So instead of promoting, nudge a
    // paint-affecting property once the gesture settles: that dirties the
    // layer and forces a re-rasterisation at the scale now on screen.
    // Costs one frame, changes no coordinate, and cannot move a symbol.
    if (isTouchDevice()) {
      let raf = 0;
      const id = setTimeout(() => {
        el.style.opacity = "0.999";
        raf = requestAnimationFrame(() => { el.style.opacity = ""; });
      }, SETTLE_MS);
      // Always clear the opacity on the way out: if a new gesture starts
      // between setting it and the frame that resets it, it must not stick.
      return () => { clearTimeout(id); if (raf) cancelAnimationFrame(raf); el.style.opacity = ""; };
    }
    el.style.willChange = "transform";
    const id = setTimeout(() => { el.style.willChange = "auto"; }, SETTLE_MS);
    return () => clearTimeout(id);
  }, [pan.x, pan.y, zoom, sheetTransformRef]);

  return (
    <div
      ref={viewportRef}
      className="absolute inset-0 overflow-hidden"
      style={{
        background: "radial-gradient(circle at 50% 50%, #e2e8f0, #cbd5e1 90%)",
        touchAction: "none",
        WebkitTouchCallout: "none",
      }}
      onPointerDownCapture={onViewportPointerDownCapture || undefined}
      onPointerDown={onViewportMouseDown}
      onPointerMove={onViewportMouseMove}
      onPointerUp={onViewportMouseUp}
      onPointerCancel={onViewportMouseUp}
      onDoubleClick={onViewportDoubleClick}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Sheet, transformed by pan + zoom. will-change is applied for the
          duration of a gesture only -- see the effect above. */}
      <div ref={sheetTransformRef} style={{
        position: "absolute", top: 0, left: 0,
        transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom / N})`,
        transformOrigin: "0 0",
      }}>
        {/* Supersample. CSS zoom scales LAYOUT -- boxes, padding and type
            alike -- so the whole sheet lays out N times larger without a
            single hardcoded size changing, and the wrapper above divides its
            transform by the same N. The mapping from stored coordinates to
            the screen is identical; only the density of the raster changes.
            N is 1 for everyone except a touch device with the flag on. */}
        <div data-sheet-zoom style={N > 1 ? { zoom: N } : undefined}>
        <Sheet
          drawingAreaRef={drawingAreaRef}
          meta={meta} notes={notes}
          updateMeta={updateMeta} updateNotes={updateNotes} onSheetField={onSheetField}
          bgImage={bgImage}
          placed={placed} wires={wires} annotations={annotations}
          furniture={furniture}
          walls={walls} wallDraft={wallDraft} wallCursor={wallCursor} wallThickness={wallThickness}
          legendItems={legendItems}
          colourMode={colourMode}
          wireStrength={wireStrength}
          symbolSize={symbolSize}
          wireStart={wireStart} onWireSelect={onWireSelect}
          spacePressed={spacePressed}
          DRAW={DRAW}
          showGrid={showGrid} gridSize={gridSize}
          zoom={zoom} pan={pan} viewportRef={viewportRef}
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
          startRotating={startRotating}
          multi={multi}
          lineDraft={lineDraft}
          lineGuide={lineGuide}
          onLineEndDown={onLineEndDown}
          callout={callout}
          zone={zone}
          wall={wall}
          wallName={wallName}
        />
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * THE SHEET ITSELF — white page rendered at SHEET.width × SHEET.height
 * This is what prints. Layout:
 *   ┌────────────────────────────────────────────────────────┐
 *   │ LEGEND  │  DRAWING AREA              │  NOTES           │
 *   │         │                            │                  │
 *   │         │                            │                  │
 *   │         │                            │                  │
 *   ├─────────┴────────────────────────────┴──────────────────┤
 *   │ TITLE BLOCK                                              │
 *   └──────────────────────────────────────────────────────────┘
 * ========================================================================= */
export function Sheet({
  drawingAreaRef,
  meta, notes, updateMeta, updateNotes, onSheetField,
  bgImage, placed, wires, annotations, legendItems,
  furniture,
  walls, wallDraft, wallCursor, wallThickness,
  colourMode, wireStrength, symbolSize, wireStart, onWireSelect,
  spacePressed, DRAW, showGrid, gridSize, zoom, pan, viewportRef,
  onDrawingDrop, onDrawingDragOver, onDrawingDragLeave,
  onItemMouseDown, onAnnotationBodyMouseDown, onAnnotationAnchorMouseDown,
  onFurnitureMouseDown, startFurnRotating, startFurnResizing,
  onWallMouseDown,
  startRotating,
  multi = null, lineDraft = null, lineGuide = null, onLineEndDown = null, callout = null, zone = null,
  wall = null, wallName = "",
}) {
  const { access = {} } = useApp();
  const trial = Boolean(access.isTry);
  // With the screen-space plan, the paper is white everywhere but the
  // drawing area, which paints its own white unless the plan shows through
  // it from under the sheet (PlanBackground). Set after mount: the server
  // can't know the device.
  const [screenPlan, setScreenPlan] = useState(false);
  useEffect(() => { setScreenPlan(screenPlanEnabled()); }, []);
  const paper = screenPlan
    ? [
        `0 0 / 100% ${DRAW.y}px`,
        `0 ${DRAW.y + DRAW.h}px / 100% ${SHEET.height - DRAW.y - DRAW.h}px`,
        `0 ${DRAW.y}px / ${DRAW.x}px ${DRAW.h}px`,
        `${DRAW.x + DRAW.w}px ${DRAW.y}px / ${SHEET.width - DRAW.x - DRAW.w}px ${DRAW.h}px`,
      ].map((at) => `linear-gradient(#ffffff, #ffffff) ${at} no-repeat`).join(", ")
    : "#ffffff";
  return (
    <div
      data-sheet-bg
      style={{
        width: SHEET.width,
        height: SHEET.height,
        background: paper,
        color: "#0a0a0a",
        position: "relative",
        boxShadow: "0 20px 50px -12px rgba(15,23,42,0.25), 0 0 0 1px rgba(15,23,42,0.08)",
        fontFamily: "ui-sans-serif, system-ui, -apple-system, sans-serif",
      }}
    >
      {/* Sheet border */}
      <div style={{
        position: "absolute",
        left: SHEET.margin, top: SHEET.margin,
        width: SHEET.width - SHEET.margin*2,
        height: SHEET.height - SHEET.margin*2,
        border: "1px solid #0a0a0a",
        pointerEvents: "none",
      }}/>

      {/* LEGEND COLUMN */}
      <LegendColumn legendItems={legendItems} colourMode={colourMode} wires={wires} wireStrength={wireStrength} zones={legendZones(annotations)} />

      {/* NOTES COLUMN */}
      <NotesColumn notes={notes} updateNotes={updateNotes} />

      {/* DRAWING AREA */}
      <DrawingArea
        drawingAreaRef={drawingAreaRef}
        DRAW={DRAW}
        bgImage={bgImage}
        placed={placed} wires={wires} annotations={annotations}
        furniture={furniture}
        walls={walls} wallDraft={wallDraft} wallCursor={wallCursor} wallThickness={wallThickness}
        colourMode={colourMode} wireStrength={wireStrength} symbolSize={symbolSize}
        wireStart={wireStart} onWireSelect={onWireSelect}
        spacePressed={spacePressed} zoom={zoom} pan={pan} viewportRef={viewportRef}
        showGrid={showGrid} gridSize={gridSize}
        onDrop={onDrawingDrop}
        onDragOver={onDrawingDragOver}
        onDragLeave={onDrawingDragLeave}
        onItemMouseDown={onItemMouseDown}
        onFurnitureMouseDown={onFurnitureMouseDown}
        startFurnRotating={startFurnRotating}
        startFurnResizing={startFurnResizing}
        onWallMouseDown={onWallMouseDown}
        onAnnotationBodyMouseDown={onAnnotationBodyMouseDown}
        onAnnotationAnchorMouseDown={onAnnotationAnchorMouseDown}
        startRotating={startRotating}
        multi={multi}
        lineDraft={lineDraft}
        lineGuide={lineGuide}
        onLineEndDown={onLineEndDown}
        callout={callout}
        zone={zone}
        wall={wall}
        wallName={wallName}
      />

      {/* TITLE BLOCK */}
      <TitleBlock meta={meta} updateMeta={updateMeta} onSheetField={onSheetField} />

      {/* Try mode: one faint Plotwire logo centred on the sheet -- on the
          sheet only, never over the toolbars or panels. */}
      {trial && <TrialSheetMark />}
    </div>
  );
}

/* ----------------------------------------------------------------------------
 * SHEET COLUMN HEADER — a bold teal title bar used at the top of the Legend
 * and Notes columns. Bleeds to the column edges (negative margins) so it reads
 * as a section header. Bodies below stay white.
 * ------------------------------------------------------------------------- */
function SheetColumnHeader({ children, padL = 14, padR = 12, padT = 12 }) {
  return (
    <div style={{
      background: "#3FB7C9",
      color: "#08313a",
      fontSize: 11.5,
      fontWeight: 800,
      letterSpacing: "0.09em",
      textTransform: "uppercase",
      padding: "6px 12px 7px",
      margin: `-${padT}px -${padR}px 10px -${padL}px`,
    }}>{children}</div>
  );
}
// fly (escaped, newlines → <br>).
function notesToHtml(n) {
  if (!n) return "";
  if (/<[a-z!/][\s\S]*>/i.test(n)) return n;
  return n
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br>");
}

// Wrap the current selection (inside rootEl) in a span carrying inline style.
/* ----------------------------------------------------------------------------
 * LEGEND COLUMN — auto-generated from placed symbols
 * ------------------------------------------------------------------------- */
/* The legend's entries have the column to themselves down to the layout line
 * (LayoutNote), which has its own space at the foot, so it never covers an
 * entry. Their sizes, roomiest first: [0] is the legend as it has always been
 * drawn; a legend too long for its column takes the first size it fits at
 * (useLegendFit) -- smaller symbols and text, less space round each entry
 * and, for the very longest, two columns. 3px under each entry at every
 * size: the PDF's picture of the page sets text a pixel or two lower than
 * the screen, and the text must stay clear of the line under it. */
const LEGEND_FITS = [
  { pad: "3px 0", gap: 5, icon: 22, iconCol: 26, colGap: 6, cols: 1, name: 9, sub: 8, lh: null, ukGap: 10 },
  { pad: "1px 0 3px", gap: 2, icon: 18, iconCol: 21, colGap: 5, cols: 1, name: 8.5, sub: 7.5, lh: 1.2, ukGap: 6 },
  { pad: "0 0 3px", gap: 1, icon: 15, iconCol: 18, colGap: 4, cols: 1, name: 8, sub: 7, lh: 1.2, ukGap: 4 },
  { pad: "0 0 3px", gap: 1, icon: 15, iconCol: 18, colGap: 4, cols: 2, name: 8, sub: 7, lh: 1.2, ukGap: 4 },
];
// One entry: its symbol (or line, or zone swatch), its name, its height.
const legendRow = (f) => ({ display: "grid", gridTemplateColumns: `${f.iconCol}px 1fr`, alignItems: "center", gap: f.colGap, padding: f.pad, borderBottom: "0.5px solid #e5e5e5" });
const legendName = (f) => ({ fontSize: f.name, fontWeight: 600, color: "#171717", lineHeight: f.lh || 1.2 });
const legendSub = (f) => ({ fontSize: f.sub, color: "#525252", marginTop: 1, ...(f.lh ? { lineHeight: f.lh } : {}) });
// The entries' list: one column, or two. gap: the space between entries (the
// print sheet's legend has always had none).
const legendList = (f, gap) => (f.cols > 1
  ? { display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", columnGap: 8, rowGap: gap }
  : gap ? { display: "flex", flexDirection: "column", gap } : undefined);

/* Which of LEGEND_FITS a legend takes: measured on the page itself (the
 * editor's sheet and the print sheet alike, before anything is painted),
 * starting at the roomiest, again only when the entries change or the page's
 * fonts arrive. Still too long at the smallest, the entries that don't fit
 * give way to a line saying how many (LegendMore). key: the legend's entries
 * (legendKey).
 * -> [ref for the entries' box, the LEGEND_FITS index, more]. */
const LEGEND_MORE_H = 14;
function useLegendFit(key) {
  const ref = useRef(null);
  const [fonts, setFonts] = useState(() => (typeof document !== "undefined" && document.fonts && document.fonts.status === "loaded" ? 1 : 0));
  useEffect(() => {
    if (fonts || typeof document === "undefined" || !document.fonts) return undefined;
    let live = true;
    document.fonts.ready.then(() => { if (live) setFonts(1); });
    return () => { live = false; };
  }, [fonts]);
  const k = `${key}#${fonts}`;
  const [fit, setFit] = useState({ key: null, level: 0, more: null, done: false });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || (fit.key === k && fit.done)) return;
    // New entries: measure again from the roomiest size.
    if (fit.key !== k && (fit.level || fit.more)) { setFit({ key: k, level: 0, more: null, done: false }); return; }
    const box = el.getBoundingClientRect();
    if (!el.offsetHeight || !box.height) return; // not laid out yet (hidden)
    const s = el.offsetHeight / box.height; // the editor's sheet may be zoomed
    const below = (e) => (e.getBoundingClientRect().bottom - box.bottom) * s;
    const over = Array.from(el.children).some((c) => below(c) > 0.5);
    if (over && fit.level < LEGEND_FITS.length - 1) { setFit({ key: k, level: fit.level + 1, more: null, done: false }); return; }
    let more = null;
    if (over) {
      const rows = Array.from(el.querySelectorAll("[data-legend-row]"));
      const i = rows.findIndex((r) => below(r) > -LEGEND_MORE_H);
      if (i >= 0) more = { n: rows.length - i, top: Math.floor((rows[i].getBoundingClientRect().top - box.top) * s) };
    }
    setFit({ key: k, level: fit.level, more, done: true });
  });
  const mine = fit.key === k;
  return [ref, mine ? fit.level : 0, mine ? fit.more : null];
}
// The entries that don't fit even at the smallest size, covered over from the
// first of them down, and how many.
function LegendMore({ more }) {
  if (!more) return null;
  return (
    <div data-legend-more="" style={{
      position: "absolute", left: 0, right: 0, top: more.top, bottom: 0,
      background: "#ffffff", paddingTop: 3, fontSize: 7.5, fontWeight: 600, lineHeight: 1.2, color: "#525252",
    }}>{more.n} more {more.n === 1 ? "entry" : "entries"} not shown: too many for one legend.</div>
  );
}
const legendKey = (legendItems, wires, zones) => [
  legendItems.map((i) => i.id).join(","),
  linesUsed(wires).map((l) => `${l.type}${l.arrows ? "+" : ""}`).join(","),
  (zones || []).map((z) => `${z.id}:${z.name}:${z.pattern || ""}`).join(","),
].join("|");
// The legend column: the box beside the drawing, its entries in a box that
// stops above the layout line (flex, so the line keeps its place at the foot).
const legendColumnStyle = (clip) => ({
  position: "absolute",
  left: SHEET.margin,
  top: SHEET.margin,
  width: SHEET.legendWidth,
  height: SHEET.height - SHEET.margin * 2 - SHEET.titleHeight - 8,
  borderRight: "1px solid #0a0a0a",
  padding: "12px 12px 12px 14px",
  ...(clip ? { overflow: "hidden" } : {}),
  display: "flex",
  flexDirection: "column",
});
const LEGEND_BODY = { flex: "1 1 0", minHeight: 0, overflow: "hidden", position: "relative" };

// The line kinds the drawing uses (wires, ducts: lib/lineTypes.js), after the
// symbols in both legends, each with a sample of the line as it prints.
function LegendLines({ wires, colourMode, wireStrength, f = LEGEND_FITS[0] }) {
  return linesUsed(wires).map(({ type, arrows }) => {
    const look = lineLook({ type }, wireStrength, colourMode);
    return (
      <div key={type} data-legend-row="" style={legendRow(f)}>
        <svg viewBox="0 0 22 22" width={f.icon} height={f.icon} style={{ flexShrink: 0 }}>
          <LineMark pts={[{ x: 1, y: 11, gap: 0 }, { x: 21, y: 11, gap: 0 }]} w={{ type, arrows: arrows ? "end" : "none" }} look={look} stroke={look.colour} width={look.width}/>
        </svg>
        <div style={{ minWidth: 0 }}>
          <div style={legendName(f)}>{type === "duct" ? "Duct" : "Wire"}</div>
          {arrows && (
            <div style={legendSub(f)}>
              {type === "duct" ? "Arrows show the airflow direction" : "Arrow shows the direction"}
            </div>
          )}
        </div>
      </div>
    );
  });
}

// Zones ticked "Show in legend" (lib/zones.js): a swatch as the zone is
// drawn (its colour, and its pattern if it has one), and its name. Nothing
// when there are none. idPrefix: keeps the editor's and the print sheet's
// pattern ids apart.
function LegendZones({ zones, idPrefix = "zone-leg", f = LEGEND_FITS[0] }) {
  return (zones || []).map((z) => {
    const hex = zoneColour(z.colour).hex;
    return (
      <div key={z.id} data-legend-zone={z.id} data-legend-row="" style={legendRow(f)}>
        <ZoneSwatch id={`${idPrefix}-${z.id}`} hex={hex} opacity={zoneOpacity(z)} pattern={zonePattern(z)} px={f.icon}/>
        <div style={{ minWidth: 0 }}>
          <div style={legendName(f)}>{String(z.name).trim()}</div>
        </div>
      </div>
    );
  });
}

// A symbol's mounting height in the legend: a measurement reads as typical
// ("450mm AFL typ."), a layout convention, not a specification; "Ceiling",
// "Per location" and so on as they are.
export const legendHeight = (h) => (h && /\d\s*mm/i.test(h) && !/\btyp/i.test(h) ? `${h} typ.` : h);

// The line at the foot of every drawing's legend, on screen, in print and in
// the PDF: a layout drawing, not a design. Its own space at the foot of the
// column (8px from the bottom, as it always sat); the entries stop above it.
export const LAYOUT_NOTE = "Layout drawing: indicative positions only, not a design.";
function LayoutNote() {
  return (
    <div data-layout-note="" style={{
      marginTop: 6, marginBottom: -4, flexShrink: 0,
      paddingTop: 4, borderTop: "0.5px solid #e5e5e5", background: "#ffffff",
      fontSize: 8, lineHeight: 1.3, color: "#525252",
    }}>{LAYOUT_NOTE}</div>
  );
}

function LegendColumn({ legendItems, colourMode, wires = [], wireStrength, zones = [] }) {
  const [bodyRef, level, more] = useLegendFit(legendKey(legendItems, wires, zones));
  const f = LEGEND_FITS[level];
  return (
    <div style={legendColumnStyle(true)}>
      <SheetColumnHeader padL={14} padR={12} padT={12}>Electrical Legend</SheetColumnHeader>
      <div ref={bodyRef} data-legend-body="" style={LEGEND_BODY}>
        {/* Blank until symbols are placed: just the heading, no prefilled text. */}
        {legendItems.length > 0 && (
          <div style={{ fontSize: 8.5, color: "#404040", marginBottom: f.ukGap, letterSpacing: "0.06em" }}>
            UK ARCHITECTURAL · TO BE READ IN COLOUR
          </div>
        )}

        {legendItems.length === 0 && !zones.length ? null : (
          <div style={legendList(f, f.gap)}>
            {legendItems.map(({ id, symbolId, symbol, meta, item }) => {
              const cols = resolveColours(symbolId || id, colourMode);
              return (
                <div key={id} data-legend-row="" style={legendRow(f)}>
                  <svg viewBox={VIEWBOX} width={f.icon} height={f.icon}
                       style={{ color: cols.body, "--feeder": cols.feeder, flexShrink: 0 }}>
                    {symbolGlyph(symbol, false, item)}
                  </svg>
                  <div style={{ minWidth: 0 }}>
                    <div style={legendName(f)}>
                      {meta.description}
                    </div>
                    {meta.height && (
                      <div style={legendSub(f)}>
                        {legendHeight(meta.height)}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            <LegendLines wires={wires} colourMode={colourMode} wireStrength={wireStrength} f={f} />
            <LegendZones zones={zones} idPrefix="zone-leg-ed" f={f} />
          </div>
        )}
        <LegendMore more={more} />
      </div>
      <LayoutNote />
    </div>
  );
}

/* ----------------------------------------------------------------------------
 * NOTES COLUMN — editable installation notes
 * ------------------------------------------------------------------------- */
function NotesColumn({ notes }) {
  return (
    <div style={{
      position: "absolute",
      right: SHEET.margin,
      top: SHEET.margin,
      width: SHEET.notesWidth,
      height: SHEET.height - SHEET.margin * 2 - SHEET.titleHeight - 8,
      borderLeft: "1px solid #0a0a0a",
      padding: "12px 14px",
      overflow: "hidden",
      pointerEvents: "none",   // display only — drags pass through to the sheet
    }}>
      <SheetColumnHeader padL={14} padR={14} padT={12}>Installation Notes</SheetColumnHeader>
      <div className="pw-notes" style={{ fontSize: 9, color: "#262626", lineHeight: 1.5 }}
           dangerouslySetInnerHTML={{ __html: notesToHtml(notes) }} />
    </div>
  );
}

/* ----------------------------------------------------------------------------
 * NOTES EDITOR — now a TipTap rich-text editor in its own module. Re-exported
 * here so existing imports from SheetParts keep working unchanged.
 * ------------------------------------------------------------------------- */
export { default as NotesEditor } from "@/components/NotesEditor";

/* ----------------------------------------------------------------------------
 * DRAWING AREA — the main canvas where the plan + symbols + annotations live
 * ------------------------------------------------------------------------- */
// Feature flag for the iPad sharp-plan experiment. Off by default (ships dark).
// Enable per-device without a redeploy by adding ?sharpplan=1 to the URL, or
// globally via the NEXT_PUBLIC_SHARP_PLAN env var.
function sharpPlanEnabled() {
  if (typeof window === "undefined") return false;
  try {
    if (new URLSearchParams(window.location.search).get("sharpplan") === "1") return true;
  } catch { /* ignore */ }
  return process.env.NEXT_PUBLIC_SHARP_PLAN === "true";
}

/* The plan drawn in screen space (Safari and every other WebKit browser:
 * Mac, iPad, iPhone).
 *
 * WebKit draws the plan canvas into the zoomed sheet's layer at the sheet's
 * layout size (times the device scale, and the supersample N on touch) and
 * then stretches that layer by the zoom (lib/touch.js). However many pixels
 * the canvas holds, at 500% it reaches the screen about four times coarser
 * than the screen: crisp in Chrome and Edge, which draw at the zoom, soft in
 * Safari on a Mac or an iPad.
 *
 * So once the view holds still, the visible part of the plan is drawn again
 * into a canvas that is NOT inside the zoomed sheet: it sits under it in the
 * viewport, one canvas pixel per screen pixel, and the drawing area is made
 * see-through over it. Symbols, walls and the grid stay in the sheet above.
 * While a pinch or pan moves the sheet, the canvas inside the sheet shows
 * instead (it moves with it), and the screen one is drawn again on settle.
 *
 * ?screenplan=0 turns it off on a device, ?screenplan=1 on (any browser). */
function screenPlanEnabled() {
  if (typeof window === "undefined") return false;
  try {
    const v = new URLSearchParams(window.location.search).get("screenplan");
    if (v === "1") return true;
    if (v === "0") return false;
  } catch { /* ignore */ }
  return isWebKitEngine();
}

// Safari, and every browser on an iPhone or iPad (all WebKit underneath).
// Not Chrome or Edge, whose user agents say "AppleWebKit" too.
function isWebKitEngine() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (/iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return true;
  return /AppleWebKit/.test(ua) && !/(Chrome|Chromium|CriOS|Edg|OPR|SamsungBrowser|Android)\//.test(ua);
}

/* ----------------------------------------------------------------------------
 * PLAN SOURCES — a PDF page and a decoded bitmap, behind one interface
 * ----------------------------------------------------------------------------
 * A plan source answers two questions: how big is it in its own coordinates,
 * and draw me this rectangle of it at this scale. A pdf.js page and an <img>
 * both can, and nothing below this line needs to know which one it is holding.
 *
 * That is what lets an imported image get the same treatment as a PDF. The
 * image case used to be a plain <img> element, and that is the bug this fixes:
 * iOS keeps the zoom wrapper on a composited layer and stretches that layer's
 * cached raster, so an <img> went soft on zoom no matter how many pixels the
 * file actually held -- a 4400px PNG imported on a laptop was blurry on an
 * iPad at ordinary magnification. Redrawing the visible window into a canvas
 * at device resolution on every settle sidesteps the cached raster entirely.
 *
 * What it does NOT do is make the two formats equal at extreme zoom: a PDF
 * re-renders from vectors and has no resolution of its own, while a bitmap
 * runs out at its native pixels. It removes the loss that was never the file's
 * fault.
 * ------------------------------------------------------------------------- */
// crop: the area of the page the plan shows (lib/planCrop), in the page's
// own points as pdf.js shows them; the source is just that area.
function pdfSource(page, crop = null) {
  const base = page.getViewport({ scale: 1 });
  const c = validRect(crop) ? crop : { x: 0, y: 0, w: base.width, h: base.height };
  return {
    w: c.w, h: c.h,
    draw(ctx, r, scale) {
      return page.render({
        canvasContext: ctx,
        viewport: page.getViewport({ scale }),
        transform: [1, 0, 0, 1, -(c.x + r.x) * scale, -(c.y + r.y) * scale],
      });
    },
  };
}

function bitmapSource(img) {
  return {
    w: img.naturalWidth, h: img.naturalHeight,
    draw(ctx, r, scale, cw, ch) {
      drawRegionSmooth(ctx, img, r, cw, ch);
      // drawImage is synchronous, but the caller waits on a promise and may
      // cancel, so hand back the same shape a pdf.js RenderTask has.
      return { promise: Promise.resolve(), cancel() {} };
    },
  };
}

/* Draw rectangle `r` of `img` into a cw x ch canvas, stepping any large
 * minification down in halves.
 *
 * A single drawImage that shrinks by more than about 3x samples the source too
 * sparsely: the browser takes a fixed number of taps per output pixel, so most
 * source pixels are never read and fine detail aliases into moire instead of
 * averaging away. A floor plan is the worst possible input for that -- hatching,
 * dashed services, hairline grid -- and the ratio is at its highest at
 * fit-to-screen, which is the one zoom level that already looked right. So
 * halve repeatedly until the last step is inside 2x, where the built-in
 * filtering behaves, and only then draw.
 *
 * imageSmoothingQuality = "high" on top: on Safari that selects the better
 * downsampler, and at these sizes it costs nothing worth measuring.
 */
function drawRegionSmooth(ctx, img, r, cw, ch) {
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  let src = img, sx = r.x, sy = r.y, sw = r.w, sh = r.h;
  // Counted rather than while(true): a degenerate size must not spin forever.
  for (let step = 0; sw / cw > 3 && step < 6; step++) {
    const tw = Math.max(cw, Math.round(sw / 2));
    const th = Math.max(ch, Math.round(sh / 2));
    const mid = document.createElement("canvas");
    mid.width = tw; mid.height = th;
    const mctx = mid.getContext("2d", { alpha: false });
    // alpha:false starts the canvas opaque BLACK, so a plan with transparency
    // would come through on black instead of white. Same white fill the final
    // offscreen canvas gets, for the same reason.
    mctx.fillStyle = "#ffffff"; mctx.fillRect(0, 0, tw, th);
    mctx.imageSmoothingEnabled = true;
    mctx.imageSmoothingQuality = "high";
    mctx.drawImage(src, sx, sy, sw, sh, 0, 0, tw, th);
    if (src !== img) { src.width = src.height = 0; } // release as we go
    src = mid; sx = 0; sy = 0; sw = tw; sh = th;
  }
  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, cw, ch);
  if (src !== img) { src.width = src.height = 0; }
}

// Where an element inside the sheet is on screen. WebKit (Safari, every iPad
// browser) gives boxes inside the sheet's CSS zoom -- the supersample N on
// touch devices -- in unzoomed pixels: left, top, width and height all
// divided by N, measured from the window's corner. Chrome and Edge give screen
// pixels. The wrapper around the zoom isn't zoomed itself, so comparing the
// two widths gives the factor: exactly 1 in Chrome and Edge, and N in WebKit.
function sheetRect(el) {
  const r = el.getBoundingClientRect();
  const zoomed = el.closest("[data-sheet-zoom]");
  const outer = zoomed && zoomed.parentElement;
  const inner = zoomed && zoomed.getBoundingClientRect().width;
  const k = outer && inner ? outer.getBoundingClientRect().width / inner : 1;
  if (!(k > 0) || Math.abs(k - 1) < 1e-3) return r;
  return { left: r.left * k, top: r.top * k, right: r.right * k, bottom: r.bottom * k, width: r.width * k, height: r.height * k };
}

/* A true-scale plan's scale bar (lib/planCrop scaleBarFor), in the drawing
 * area's bottom-left corner. Its length is true on paper (sheet units per mm
 * along the sheet's width), in the editor, the print page and the PDF, which
 * is made from the print page. Nothing for a fitted plan: that has no scale. */
// scale: a wall view's own (lib/wallView), else the plan's true scale.
function ScaleBar({ bg, scale = null }) {
  const sheetScale = scale || (hasTrueScale(bg) ? bg.sheetScale : null);
  if (!sheetScale) return null;
  const { metres, mm, step } = scaleBarFor(sheetScale);
  const len = mm * SHEET_PX_PER_MM.x;
  const n = Math.max(1, Math.round(metres / step));
  const seg = len / n, pad = 6, bar = 6, top = 12;
  const ink = "#0a0a0a";
  return (
    <div data-scale-bar aria-label={`Scale bar: ${metres} m at 1:${sheetScale}`}
         style={{ position: "absolute", left: 8, bottom: 8, padding: "3px 6px 4px", background: "rgba(255,255,255,0.94)",
                  border: "1px solid #cbd5e1", borderRadius: 3, pointerEvents: "none", color: ink,
                  fontFamily: "ui-sans-serif, system-ui, -apple-system, sans-serif", lineHeight: 1.15, zIndex: 1 }}>
      <svg width={len + pad * 2} height={top + bar + 1} style={{ display: "block", overflow: "visible" }} aria-hidden="true">
        {Array.from({ length: n }, (_, i) => (
          <rect key={i} x={pad + i * seg} y={top} width={seg} height={bar} fill={i % 2 ? "#ffffff" : ink} stroke={ink} strokeWidth="0.8" />
        ))}
        {Array.from({ length: n + 1 }, (_, i) => (
          <text key={i} x={pad + i * seg} y={top - 3} fontSize="8" textAnchor="middle" fill={ink}>
            {+(i * step).toFixed(2)}{i === n ? " m" : ""}
          </text>
        ))}
      </svg>
      <div style={{ fontSize: 7, marginTop: 2, whiteSpace: "nowrap" }}>1:{sheetScale} @ A3 · Print at 100% / actual size</div>
    </div>
  );
}

// The screen-space plan's canvas stays inside iOS's limits: a 12.9in iPad's
// whole screen is about 5.6M pixels.
const SCREEN_MAX_AREA = 12_000_000;
const SCREEN_MAX_DIM = 4096;

function PlanBackground({ bgImage, imageDisplay, viewportRef }) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const srcRef = useRef(null);
  const taskRef = useRef(null);
  // Monotonic render id: only the newest completed render may be swapped in.
  const seqRef = useRef(0);
  const [loaded, setLoaded] = useState(0);

  // The screen-space plan (screenPlanEnabled): its canvas lives in the
  // viewport, under the zoomed sheet.
  const [screenOn] = useState(screenPlanEnabled);
  const screenRef = useRef(null);
  const screenTaskRef = useRef(null);
  const screenSeqRef = useRef(0);
  // Which canvas shows the plan: the screen one (a still view, sharp) or the
  // one in the sheet (it moves with a gesture). The drawing area and the
  // plan's box stay white unless the screen one is showing through them.
  // Written straight to the nodes: React sets those backgrounds once and
  // leaves them alone after.
  const showScreen = (on) => {
    const sc = screenRef.current, cv = canvasRef.current, wrap = wrapRef.current;
    const show = Boolean(on && sc);
    if (sc) sc.style.visibility = show ? "visible" : "hidden";
    if (cv) cv.style.visibility = show ? "hidden" : "visible";
    if (wrap) {
      wrap.style.background = show ? "transparent" : "#ffffff";
      if (wrap.parentElement) wrap.parentElement.style.background = show ? "transparent" : "#ffffff";
    }
  };
  useEffect(() => {
    const vp = viewportRef?.current;
    if (!screenOn || !vp) return;
    const c = document.createElement("canvas");
    c.setAttribute("aria-hidden", "true");
    c.style.cssText = "position:absolute;left:0;top:0;width:0;height:0;pointer-events:none;visibility:hidden";
    vp.insertBefore(c, vp.firstChild); // first, so the sheet paints over it
    screenRef.current = c;
    return () => { showScreen(false); c.remove(); screenRef.current = null; };
  }, [screenOn, viewportRef]); // eslint-disable-line react-hooks/exhaustive-deps -- showScreen reads refs only

  // Load whichever source this sheet has, once per source. A PDF wins when both
  // are present: the raster stored alongside it is only the preview rasterised
  // at import time, and the vector redraws sharper at any zoom.
  // A PDF that can't be shown (no pdf.js, or no PDF file, with no signal)
  // gives way to the plan image stored with it rather than leave the sheet
  // blank. Tried again next time the sheet is shown.
  const [brokenPdf, setBrokenPdf] = useState(null);
  const pdfSrc = bgImage?.pdfSrc && bgImage.pdfSrc !== brokenPdf ? bgImage.pdfSrc : null;
  const imgSrc = pdfSrc ? null : (bgImage?.src || null);
  const pdfPage = bgImage?.pdfPage || 1;
  // The cropped area, by value: a new crop of the same PDF redraws from it.
  const cropKey = validRect(bgImage?.crop) ? [bgImage.crop.x, bgImage.crop.y, bgImage.crop.w, bgImage.crop.h].join(",") : "";
  // The plan's shape on the sheet. When it changes (a new plan, or a new crop
  // or scale with the symbols moved to match), what the canvas holds is
  // cleared at once rather than shown out of line until the redraw.
  const shapeKey = [bgImage?.w, bgImage?.h, cropKey, bgImage?.sheetScale || ""].join("|");
  const firstShape = useRef(true);
  useLayoutEffect(() => {
    if (firstShape.current) { firstShape.current = false; return; }
    const cv = canvasRef.current;
    if (cv) { cv.width = 0; cv.height = 0; }
  }, [shapeKey]);
  // A PDF is opened once per file (pdf.js holds all of it, with a worker of
  // its own), and freed when the plan changes or goes.
  const [pdfPageObj, setPdfPageObj] = useState(null);
  useEffect(() => {
    let dead = false, task = null;
    srcRef.current = null;
    if (typeof window === "undefined" || (!pdfSrc && !imgSrc)) return;
    (async () => {
      try {
        if (pdfSrc) {
          const pdfjs = await ensurePdfjs();
          if (dead) return;
          task = pdfjs.getDocument(pdfSrc);
          const pdf = await task.promise;
          const page = await pdf.getPage(pdfPage || 1);
          if (dead) return;
          setPdfPageObj(page); // drawn from below, with its crop
          return;
        } else {
          // NO crossOrigin, deliberately. bgImage.src is usually a signed
          // Supabase URL, so drawing it taints this canvas -- which is harmless
          // HERE because nothing ever reads this canvas back: the PDF export
          // photographs PrintSheet's own <img> inside #print-root, never this
          // one. Asking for CORS would be the riskier choice, because a storage
          // response without the header fails the load outright and leaves the
          // plan blank. If a readback is ever added to THIS canvas -- a
          // toDataURL, a getImageData, an html2canvas pass over the editor --
          // that trade reverses and this needs crossOrigin plus a non-CORS
          // retry. It will fail silently otherwise.
          const img = new Image();
          // Gate on load, NOT on decode(). img.decode() looks like the tidier
          // wait -- it promises a frame-ready bitmap -- but it does not resolve
          // at all while the tab is in the background: Chrome defers the decode
          // and the promise simply never settles, even with the image fully
          // fetched (complete true, naturalWidth set). Awaiting it meant a plan
          // opened in a backgrounded tab never drew, and stayed blank after the
          // tab came forward because nothing retriggers the load. onload always
          // fires; the decode then happens inside the first drawImage, which is
          // exactly what the old <img> did anyway.
          await new Promise((res, rej) => {
            img.onload = () => res();
            img.onerror = () => rej(new Error("could not load the plan image"));
            img.src = imgSrc;
          });
          if (dead) return;
          srcRef.current = bitmapSource(img);
        }
        setLoaded(n => n + 1);
      } catch (e) {
        console.warn("PlanBackground load failed:", e?.message);
        if (pdfSrc && !dead) setBrokenPdf(pdfSrc);
      }
    })();
    return () => {
      dead = true;
      setPdfPageObj(null);
      if (task) { try { task.destroy(); } catch { /* already gone */ } }
    };
  }, [pdfSrc, imgSrc, pdfPage]);

  // The PDF's page as the plan: just its cropped area. A new crop of the same
  // PDF only changes what is drawn; the file isn't opened again.
  useEffect(() => {
    if (!pdfPageObj) return;
    srcRef.current = pdfSource(pdfPageObj, bgImage?.crop);
    setLoaded(n => n + 1);
  }, [pdfPageObj, cropKey]); // eslint-disable-line react-hooks/exhaustive-deps -- bgImage.crop is read by value (cropKey)

  // Re-render the visible window whenever the on-screen geometry SETTLES.
  // We watch the wrapper's real screen rect rather than React zoom/pan props,
  // because pinch-zoom on touch devices is written straight to the DOM and does
  // NOT update those props until you lift your fingers — so a prop-based trigger
  // redraws at the stale pre-pinch scale and looks blurry. Watching the actual
  // rect catches every case: wheel zoom, imperative pinch, pan and resize. The
  // on-screen canvas never exceeds the viewport, so memory stays flat at any
  // zoom while redrawing from the source keeps it sharp.
  useEffect(() => {
    if (!imageDisplay) return;

    const renderWindow = () => {
      const src = srcRef.current;
      const wrap = wrapRef.current, cv = canvasRef.current;
      if (!src || !wrap || !cv) return;
      try {
        const pr = sheetRect(wrap);                        // page rect on screen (post-transform)
        if (pr.width < 2 || pr.height < 2) return;
        const vp = viewportRef?.current;
        const vr = vp ? vp.getBoundingClientRect()
                      : { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
        const ix0 = Math.max(pr.left, vr.left), iy0 = Math.max(pr.top, vr.top);
        const ix1 = Math.min(pr.right, vr.right), iy1 = Math.min(pr.bottom, vr.bottom);
        if (ix1 - ix0 < 2 || iy1 - iy0 < 2) return;        // page off-screen
        // Overdraw a margin around the viewport so ordinary panning stays
        // inside already-drawn content instead of reaching a hard edge.
        //
        // Order matters here, and it used to be the wrong way round. The old
        // code padded by a fixed 25% a side and applied the pixel caps to the
        // PADDED box, so the margin was paid for out of sharpness. At
        // fit-to-screen the page is smaller than the viewport, the padding
        // clamps away against the page edge, no cap fires, and the render
        // lands at the full supersampled density. Zoomed in the page is larger
        // than the viewport, the full 25% is claimed, 1.5x a side is 2.25x the
        // area, and the caps drag the density back down -- on a 12.9in iPad
        // from 1.6x device pixels to about 1.17x. That is exactly the reported
        // symptom: sharp at fit, progressively softer as you magnify, on the
        // iPad only (desktop is N = 1 at DPR 1 and never reaches a cap).
        //
        // So fix the density FIRST and let the margin have whatever budget is
        // left over. Density is what the user looks at; the margin only shows
        // if you flick faster than the 130ms settle. A soft plan is visible
        // everywhere, a short margin is visible occasionally.
        // With the screen-space plan on, this canvas only shows while a
        // gesture moves the sheet, so device resolution is plenty.
        const SS = screenOn ? 1 : 2 / supersampleFactor(); // supersample factor
        const MAX_AREA = 12_000_000;                       // ~12MP visible-window budget
        const MAX_DIM = 4096;                              // iOS-safe per-side limit
        const OVERDRAW_MAX = 0.25;                         // never more than 25% a side
        // Render ABOVE device resolution (supersample) so fine text stays crisp
        // at maximum zoom, then let the device downsample it. SS is divided by
        // the sheet's supersample factor: with that flag on the sheet lays out N
        // times larger, so this canvas's box grows by N too, and stacking the
        // old SS on top multiplied the backing store by N squared -- which blew
        // the caps and cropped a third of the plan off on an iPad. Dividing
        // keeps the total pixel count exactly what it was before the flag.
        const visW = ix1 - ix0, visH = iy1 - iy0;
        let density = Math.min(window.devicePixelRatio || 1, 2) * SS;
        // Density is only ever reduced if the BARE visible window will not fit,
        // which no current device comes close to -- a 12.9in iPad at N = 1.25
        // asks for about 10MP of the 12MP budget. It stays here so a future
        // larger screen degrades gracefully instead of cropping.
        const bareW = visW * density, bareH = visH * density;
        let q = 1;
        if (bareW * bareH > MAX_AREA) q = Math.min(q, Math.sqrt(MAX_AREA / (bareW * bareH)));
        if (Math.max(bareW, bareH) > MAX_DIM) q = Math.min(q, MAX_DIM / Math.max(bareW, bareH));
        density *= q;
        // Whatever headroom is left buys margin. Both caps are checked because
        // either can be the binding one: a wide shallow window hits the per-side
        // limit long before it hits the area limit.
        const uw = visW * density, uh = visH * density;
        const grow = Math.max(1, Math.min(Math.sqrt(MAX_AREA / (uw * uh)),
                                          MAX_DIM / Math.max(uw, uh)));
        const OVERDRAW = Math.max(0, Math.min(OVERDRAW_MAX, (grow - 1) / 2));
        const mx = visW * OVERDRAW, my = visH * OVERDRAW;
        const ox0 = Math.max(pr.left, ix0 - mx), oy0 = Math.max(pr.top, iy0 - my);
        const ox1 = Math.min(pr.right, ix1 + mx), oy1 = Math.min(pr.bottom, iy1 + my);
        const fx0 = (ox0 - pr.left) / pr.width, fy0 = (oy0 - pr.top) / pr.height;
        const fx1 = (ox1 - pr.left) / pr.width, fy1 = (oy1 - pr.top) / pr.height;
        // Source coordinates: PDF points for a page, pixels for a bitmap.
        // The fractions above are what carry the position, so which one it
        // is makes no difference from here down.
        const rpx = fx0 * src.w, rpy = fy0 * src.h;
        const rpw = (fx1 - fx0) * src.w, rph = (fy1 - fy0) * src.h;
        if (rpw < 1 || rph < 1) return;
        // Clamping the padded box against the page edge above can only shrink
        // it, so both caps still hold here by construction -- there is nothing
        // left to clamp a second time.
        const bw = (ox1 - ox0) * density, bh = (oy1 - oy0) * density;
        // Derive ONE scale, from whichever axis is tighter, and size the canvas
        // FROM that scale. The scale used to come from the width alone while the
        // height was set from its own clamped value, so whatever a cap trimmed
        // got drawn past the edge of the buffer and was silently cropped. Taking
        // the minimum and sizing from it renders the whole plan smaller instead:
        // a crop is impossible by construction, and losing part of a drawing is
        // a far worse failure than softness.
        const renderScale = Math.min(bw / rpw, bh / rph); // source units -> bitmap px
        const cw = Math.max(1, Math.round(rpw * renderScale));
        const ch = Math.max(1, Math.round(rph * renderScale));
        // Draw into an OFFSCREEN canvas and swap it in only when it is
        // complete. Sizing the visible canvas clears it, so the old code went
        // blank the moment a redraw started and stayed blank until the render
        // finished -- which is what showed as empty bands when panning into
        // fresh area. Briefly stale and soft beats briefly missing.
        const off = document.createElement("canvas");
        off.width = cw; off.height = ch;
        const octx = off.getContext("2d", { alpha: false });
        octx.fillStyle = "#ffffff"; octx.fillRect(0, 0, cw, ch);
        if (taskRef.current) { try { taskRef.current.cancel(); } catch {} }
        const seq = ++seqRef.current;
        const task = src.draw(octx, { x: rpx, y: rpy, w: rpw, h: rph }, renderScale, cw, ch);
        taskRef.current = task;
        task.promise.then(() => {
          // A newer render started while this one was in flight: its result is
          // the current one, so drop this quietly rather than flashing an
          // older view over it.
          if (seq !== seqRef.current) return;
          const live = canvasRef.current;
          if (!live) return;
          live.width = cw; live.height = ch;
          live.style.left = (fx0 * imageDisplay.w) + "px";
          live.style.top = (fy0 * imageDisplay.h) + "px";
          live.style.width = ((fx1 - fx0) * imageDisplay.w) + "px";
          live.style.height = ((fy1 - fy0) * imageDisplay.h) + "px";
          live.getContext("2d", { alpha: false }).drawImage(off, 0, 0);
        }).catch(() => { /* cancelled or failed: leave what is on screen */ });
      } catch (e) { /* transient during fast moves — next settle re-renders */ }
    };

    // The screen-space plan for the view now on screen, keyed by the settle
    // it was asked for: drawn off screen, and swapped in only if the view is
    // still where it was. One canvas pixel per device pixel, in the viewport.
    const renderScreen = (key) => {
      const src = srcRef.current, wrap = wrapRef.current, sc = screenRef.current, vp = viewportRef?.current;
      const da = wrap && wrap.parentElement;
      if (!src || !sc || !vp || !da) return;
      try {
        const dpr = window.devicePixelRatio || 1;
        const vr = vp.getBoundingClientRect(), ar = sheetRect(da), pr = sheetRect(wrap);
        // The drawing area's part of the viewport, in whole device pixels
        // from the viewport's corner.
        const L = Math.floor((Math.max(ar.left, vr.left) - vr.left) * dpr);
        const T = Math.floor((Math.max(ar.top, vr.top) - vr.top) * dpr);
        const R = Math.ceil((Math.min(ar.right, vr.right) - vr.left) * dpr);
        const B = Math.ceil((Math.min(ar.bottom, vr.bottom) - vr.top) * dpr);
        const cw = R - L, ch = B - T;
        if (cw < 2 || ch < 2 || cw * ch > SCREEN_MAX_AREA || Math.max(cw, ch) > SCREEN_MAX_DIM) return;
        // The plan's part of that. Its offset is whole pixels; the source
        // rectangle carries the fraction, so the plan lands where it is.
        const ox = (pr.left - vr.left) * dpr, oy = (pr.top - vr.top) * dpr;
        const px0 = Math.max(Math.floor(ox), L), py0 = Math.max(Math.floor(oy), T);
        const px1 = Math.min(Math.ceil(ox + pr.width * dpr), R), py1 = Math.min(Math.ceil(oy + pr.height * dpr), B);
        const scale = (pr.width * dpr) / src.w; // source units -> device pixels
        let reg = null, task = { promise: Promise.resolve(), cancel() {} };
        if (px1 - px0 >= 1 && py1 - py0 >= 1) {
          reg = document.createElement("canvas");
          reg.width = px1 - px0; reg.height = py1 - py0;
          const rctx = reg.getContext("2d", { alpha: false });
          rctx.fillStyle = "#ffffff"; rctx.fillRect(0, 0, reg.width, reg.height);
          task = src.draw(rctx, { x: (px0 - ox) / scale, y: (py0 - oy) / scale, w: reg.width / scale, h: reg.height / scale }, scale, reg.width, reg.height);
        }
        if (screenTaskRef.current) { try { screenTaskRef.current.cancel(); } catch {} }
        screenTaskRef.current = task;
        const seq = ++screenSeqRef.current;
        task.promise.then(() => {
          if (seq !== screenSeqRef.current || key !== lastKey || !done || screenRef.current !== sc) return;
          sc.width = cw; sc.height = ch; // clears it; drawn again below, before any paint
          sc.style.left = (L / dpr) + "px"; sc.style.top = (T / dpr) + "px";
          sc.style.width = (cw / dpr) + "px"; sc.style.height = (ch / dpr) + "px";
          const sctx = sc.getContext("2d", { alpha: false });
          sctx.fillStyle = "#ffffff"; sctx.fillRect(0, 0, cw, ch);
          if (reg) sctx.drawImage(reg, px0 - L, py0 - T);
          showScreen(true);
        }).catch(() => { /* cancelled or failed: the sheet's canvas stays */ })
          .finally(() => { if (reg) reg.width = reg.height = 0; });
      } catch (e) { /* the sheet's canvas stays */ }
    };

    // Poll the wrapper's screen rect; redraw once it has held still ~130ms.
    // With the screen-space plan, every frame: the moment the sheet moves,
    // its own canvas has to take over, or the plan would lag the symbols.
    let lastKey = "", changedAt = 0, done = false;
    const tick = () => {
      const wrap = wrapRef.current;
      if (!wrap) return;
      const r = wrap.getBoundingClientRect();
      const key = Math.round(r.left) + "|" + Math.round(r.top) + "|" +
                  Math.round(r.width) + "|" + Math.round(r.height);
      if (key !== lastKey) { lastKey = key; changedAt = Date.now(); done = false; if (screenOn) showScreen(false); }
      else if (!done && Date.now() - changedAt >= 130) { done = true; if (screenOn) renderScreen(key); renderWindow(); }
    };
    if (screenOn) {
      let raf = 0;
      const loop = () => { tick(); raf = requestAnimationFrame(loop); };
      raf = requestAnimationFrame(loop);
      return () => { cancelAnimationFrame(raf); showScreen(false); };
    }
    const iv = setInterval(tick, 60);
    return () => clearInterval(iv);
  }, [loaded, imageDisplay?.x, imageDisplay?.y, imageDisplay?.w, imageDisplay?.h, viewportRef]);

  if (!imageDisplay) return null;
  return (
    <div ref={wrapRef} style={{
      position: "absolute",
      left: imageDisplay.x, top: imageDisplay.y,
      width: imageDisplay.w, height: imageDisplay.h,
      background: "#ffffff", overflow: "hidden", pointerEvents: "none",
    }}>
      <canvas ref={canvasRef} style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none", ...(sharpPlanEnabled() ? { transform: "translateZ(0)", willChange: "transform", backfaceVisibility: "hidden" } : null) }} />
    </div>
  );
}

// Switch-to-light link lines ("wires") draw with wireStyle() (lib/wireStrength):
// the drawing's Wire lines setting (Light / Standard / Bold) decides how dark
// and thick they are. The editor and the print sheet both use it, and the PDF
// overlay is captured from the print sheet, so screen, print and PDF match.
// Hovered (Select tool) or selected in the editor, a line shows at full
// strength. Saved wires are unchanged.
// A line can instead be a duct, and either can carry arrowheads
// (lib/lineTypes.js): LineMark draws one, with its arrowheads stopping at the
// edge of the symbols they point at, for the editor and the print sheet alike.
// A duct's arrows instead repeat all along it, pointing the way the air goes
// (lib/lineTypes.js lineArrowMarks): spacing, in sheet units, is about 40 px
// apart on screen at any zoom (the editor passes screenArrowGap); left out,
// the printed spacing (the print sheet, so the PDF too, and the legend).
// pts: the points the line runs through ([{ x, y, gap }], lib/lineTypes.js
// linePoints): two for a straight line, more where it bends.
const ptsAttr = (pts) => pts.map((p) => `${p.x},${p.y}`).join(" ");
function LineMark({ pts, w, look, stroke, width, spacing = DUCT_ARROW_GAP }) {
  const heads = lineArrowMarks(pts, w, look.width, spacing);
  return (
    <>
      <polyline points={ptsAttr(pts)} fill="none"
        stroke={stroke} strokeWidth={width} strokeDasharray={look.dash} strokeLinecap="butt" strokeLinejoin="round"
        style={{ pointerEvents: "none" }}/>
      {heads.map((h, i) => <polygon key={i} points={h} fill={stroke} style={{ pointerEvents: "none" }}/>)}
    </>
  );
}

function DrawingArea({
  drawingAreaRef, DRAW, bgImage, placed, wires, annotations,
  furniture,
  walls, wallDraft, wallCursor, wallThickness,
  colourMode, wireStrength, symbolSize, wireStart, onWireSelect, spacePressed,
  zoom, pan, viewportRef, showGrid, gridSize,
  onDrop, onDragOver, onDragLeave,
  onItemMouseDown, onAnnotationBodyMouseDown, onAnnotationAnchorMouseDown,
  onFurnitureMouseDown, startFurnRotating, startFurnResizing,
  onWallMouseDown,
  startRotating,
  // Select several / Mirror copy (components/ElectricalPlanTool): { selected
  // (Set of symbol ids), box ({ x0, y0, x1, y1 }), line ({ a, b }), ghosts
  // (the copies to come, bad: off the drawing area) }.
  multi = null,
  // The Wire / Duct tool's run being drawn: { pts: [{ x, y }], cursor, type,
  // flow (a duct's airflow, lib/lineTypes.js ductFlow) }.
  lineDraft = null,
  // A duct straightened to horizontal, vertical or 45° (lib/lineTypes.js
  // squareSnap), while it's drawn or an end is dragged: { a, b, dir }, a
  // faint guide through a and b. Editor only, never printed.
  lineGuide = null,
  // A press on a selected duct's end handle: (event, wireId, "start" | "end").
  onLineEndDown = null,
  // Callouts (lib/callouts.js): { onDown(event, callout, "box" | "tip" |
  // "size"), draft ({ tip, cursor, colour }: one being placed), placeholder }.
  callout = null,
  // Zones (lib/zones.js): { onFillDown(event, zone), onHandleDown(event,
  // zone, "corner" | "side", index), activeCorner, draft ({ points, cursor,
  // colour }: one being drawn) }.
  zone = null,
  // A wall view (lib/wallView): the wall's settings and the sheet's name,
  // drawn to scale under everything placed (WallBackdrop).
  wall = null, wallName = "",
}) {
  const placedById = useMemo(() => new Map(placed.map((p) => [p.id, p])), [placed]);
  // tool + selection come straight from the store now — no longer threaded
  // down through Workspace → Sheet → DrawingArea.
  const tool = useEditor(s => s.tool);
  const selection = useEditor(s => s.selection);
  const selectedId = selection?.kind === "symbol" ? selection.id : null;
  const selectedFurnId = selection?.kind === "furniture" ? selection.id : null;
  const selectedWallId = selection?.kind === "wall" ? selection.id : null;
  const selectedAnnoId = selection?.kind === "annotation" ? selection.id : null;
  const selectedWireId = selection?.kind === "wire" ? selection.id : null;
  const [hoverWireId, setHoverWireId] = useState(null);
  const wireLook = wireStyle(wireStrength, colourMode);
  // Place the bgImage in the drawing area: fitted, or at its true scale.
  const imageDisplay = useMemo(
    () => (bgImage ? planBox(DRAW, bgImage) : null),
    [bgImage, DRAW.w, DRAW.h]
  );

  return (
    <div
      ref={drawingAreaRef}
      data-drawing-bg
      style={{
        position: "absolute",
        left: DRAW.x, top: DRAW.y,
        width: DRAW.w, height: DRAW.h,
        background: "#ffffff",
        border: "1px solid #0a0a0a",
        overflow: "hidden",
      }}
      onDrop={onDrop}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
    >
      {!bgImage && !wall && !(walls && walls.length) && !(furniture && furniture.length) && tool !== "wall" && (
        <div style={{
          position: "absolute", inset: 0,
          display: "flex", alignItems: "center", justifyContent: "center",
          flexDirection: "column", gap: 8,
          color: "#a3a3a3", pointerEvents: "none",
        }}>
          <div style={{
            width: 44, height: 44, borderRadius: 12,
            background: "#f5f5f5", display: "flex",
            alignItems: "center", justifyContent: "center",
            border: "1px solid #e5e5e5",
          }}>
            <Upload size={18} />
          </div>
          <div style={{ fontSize: 11, color: "#737373", fontWeight: 500 }}>No drawing loaded</div>
          <div style={{ fontSize: 9, color: "#a3a3a3" }}>Click <b>Import</b> or drop a PDF/image here</div>
        </div>
      )}

      {bgImage && imageDisplay && (
        <PlanBackground
          bgImage={bgImage}
          imageDisplay={imageDisplay}
          viewportRef={viewportRef}
        />
      )}

      {wall && <WallBackdrop wall={wall} name={wallName} />}

      <ScaleBar bg={bgImage} scale={wall ? wallScaleOf(wall) : null} />

      {/* Grid overlay — drawn above the imported plan, below symbols, so the
          Grid toggle shows alignment lines even when a document is loaded */}
      {showGrid && (
        <div style={{
          position: "absolute", inset: 0,
          pointerEvents: "none",
          backgroundImage:
            `linear-gradient(to right, rgba(37,99,235,0.18) 1px, transparent 1px),` +
            `linear-gradient(to bottom, rgba(37,99,235,0.18) 1px, transparent 1px)`,
          backgroundSize: `${gridSize}px ${gridSize}px`,
        }}/>
      )}

      <svg width={DRAW.w} height={DRAW.h}
           style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none", overflow: "visible" }}>
        {/* Zones (lib/zones.js) first, under everything else, as in the print
            sheet. A press on one is ElectricalPlanTool's onZoneFillDown. */}
        <ZoneLayer annotations={annotations} onFillDown={zone ? zone.onFillDown : null} idPrefix="zone-pat-ed"/>
        {/* Wires and ducts: straight between two symbols, or a run with free
            ends and bends (lib/lineTypes.js linePoints) */}
        {wires.map(w => {
          const pts = linePoints(w, placedById, (s) => symbolGap(symbolSize * (s.scale ?? 1)));
          if (!pts) return null;
          const isSel = w.id === selectedWireId;
          const selectable = tool === "select";
          const full = selectable && w.id === hoverWireId; // hovered: full strength
          const look = lineLook(w, wireStrength, colourMode);
          const isDuct = lineType(w) === "duct";
          const points = ptsAttr(pts);
          return (
            <g key={w.id}>
              {/* Wide invisible hit area so the thin line is easy to click/tap */}
              <polyline
                points={points} fill="none"
                stroke="transparent" strokeWidth={14} strokeLinecap="round" strokeLinejoin="round"
                style={{ cursor: selectable ? "pointer" : "default", pointerEvents: selectable ? "stroke" : "none" }}
                onPointerDown={(e) => { if (selectable) { e.stopPropagation(); onWireSelect?.(w.id); } }}
                onPointerEnter={() => setHoverWireId(w.id)}
                onPointerLeave={() => setHoverWireId((h) => (h === w.id ? null : h))}
              />
              {isSel && (
                <polyline
                  points={points} fill="none"
                  stroke="#3FB7C9" strokeWidth={isDuct ? 7 : 5} strokeLinecap="round" strokeLinejoin="round"
                  opacity={0.55} style={{ pointerEvents: "none" }}
                />
              )}
              <LineMark pts={pts} w={w} look={look} spacing={screenArrowGap(zoom)}
                stroke={isSel ? "#22808F" : full ? look.hoverColour : look.colour}
                width={isSel ? Math.max(1.8, look.width) : full ? look.hoverWidth : look.width}/>
            </g>
          );
        })}
        {/* The run being drawn with the Wire or Duct tool: its points so far,
            and a stretch to the pointer */}
        {lineDraft && lineDraft.pts.length > 0 && (() => {
          const look = lineLook({ type: lineDraft.type }, wireStrength, colourMode);
          const shown = lineDraft.cursor ? [...lineDraft.pts, lineDraft.cursor] : lineDraft.pts;
          // a duct shows its airflow arrows as it's drawn
          const flow = lineDraft.type === "duct" && shown.length > 1 ? flowArrows(shown, lineDraft.flow, look.width, screenArrowGap(zoom)) : [];
          return (
            <g style={{ pointerEvents: "none" }}>
              {shown.length > 1 && (
                <polyline points={ptsAttr(shown)} fill="none" stroke={look.hoverColour} strokeWidth={look.width}
                  strokeDasharray={look.dash} strokeLinejoin="round" opacity={0.85}/>
              )}
              {flow.map((h, i) => <polygon key={`f${i}`} data-draft-arrow="" points={h} fill={look.hoverColour} opacity={0.85}/>)}
              {lineDraft.pts.map((p, i) => (
                <circle key={i} cx={p.x} cy={p.y} r={i === 0 ? 3.2 : 2.4} fill="#ffffff" stroke={look.hoverColour} strokeWidth={1.2}/>
              ))}
            </g>
          );
        })()}

        {/* Annotations (leader lines first so they're behind text). Callouts
            are drawn on their own, below. */}
        {annotations.filter(isNote).map(a => {
          const isSel = a.id === selectedAnnoId;
          const stroke = colourMode === "mono" ? "#0a0a0a" : "#dc2626";
          // Compute leader line endpoints
          const dx = a.anchorX - a.x;
          const dy = a.anchorY - a.y;
          const len = Math.hypot(dx, dy);
          const ux = len > 0 ? dx / len : 0;
          const uy = len > 0 ? dy / len : 0;
          // Start the leader at the edge of the text block
          const startX = a.x + ux * 18;
          const startY = a.y + uy * 6;
          // Arrowhead at the anchor end
          const ah = 6; // size
          const angle = Math.atan2(dy, dx);
          const ax1 = a.anchorX - ah * Math.cos(angle - Math.PI/7);
          const ay1 = a.anchorY - ah * Math.sin(angle - Math.PI/7);
          const ax2 = a.anchorX - ah * Math.cos(angle + Math.PI/7);
          const ay2 = a.anchorY - ah * Math.sin(angle + Math.PI/7);
          return (
            <g key={a.id} style={{ pointerEvents: "none" }}>
              <line x1={startX} y1={startY} x2={a.anchorX} y2={a.anchorY}
                    stroke={stroke} strokeWidth={1.3}/>
              <polygon points={`${a.anchorX},${a.anchorY} ${ax1},${ay1} ${ax2},${ay2}`} fill={stroke}/>
              {isSel && (
                <circle cx={a.anchorX} cy={a.anchorY} r={5}
                        fill="rgba(251,191,36,0.4)" stroke="#d97706" strokeWidth={1}
                        style={{ pointerEvents: "all", cursor: "grab" }}
                        onPointerDown={(e) => onAnnotationAnchorMouseDown(e, a)}/>
              )}
            </g>
          );
        })}

        {/* Walls (floor-plan layer) — the structural shell, drawn beneath
            everything else. Thick navy polylines with mitred corners. */}
        {(walls || []).map(wall => {
          if (!wall.points || wall.points.length < 2) return null;
          const th = (wallThickness && wallThickness[wall.type]) || 12;
          const ptsStr = wall.points.map(p => `${p.x},${p.y}`).join(" ");
          const isSel = wall.id === selectedWallId;
          return (
            <g key={wall.id}>
              {isSel && (
                <polyline points={ptsStr} fill="none" stroke="#3FB7C9" strokeWidth={th + 8}
                          strokeLinejoin="round" strokeLinecap="round" opacity="0.35"
                          style={{ pointerEvents: "none" }}/>
              )}
              <polyline points={ptsStr} fill="none" stroke="#2C3E50" strokeWidth={th}
                        strokeLinejoin="miter" strokeLinecap="square"
                        style={{ pointerEvents: "none" }}/>
              <polyline points={ptsStr} fill="none" stroke="transparent" strokeWidth={Math.max(th, 14)}
                        strokeLinejoin="round" strokeLinecap="round"
                        style={{ pointerEvents: tool === "select" ? "stroke" : "none", cursor: "pointer" }}
                        onPointerDown={(e) => onWallMouseDown(e, wall)}/>
            </g>
          );
        })}

        {/* Furniture (floor-plan layer) — rendered BENEATH the electrical
            symbols so the symbols always sit on top. Never billed/legended. */}
        {(furniture || []).map(item => {
          const fsym = findFurniture(item.furnitureId);
          if (!fsym) return null;
          const isSel = item.id === selectedFurnId;
          const itemScale = item.scale ?? 4;
          const itemSize = symbolSize * itemScale;
          const half = itemSize / 2;
          const hs = Math.min(Math.max(1 / (zoom || 1), 0.6), 6); // keep the rotate handle a steady on-screen size at any zoom
          const handleOffset = half + 20 * hs;
          const hDotR = 9 * hs, hHitR = 26 * hs, hLineW = Math.max(1, 1.6 * hs), hDash = `${3*hs} ${2*hs}`;
          return (
            <g key={item.id}
               transform={`translate(${item.x - half} ${item.y - half}) rotate(${item.rotation} ${half} ${half})`}>
              {isSel && (
                <>
                  <rect x={-6} y={-6} width={itemSize+12} height={itemSize+12} rx={8}
                        fill="rgba(63,183,201,0.10)"/>
                  <rect x={-3} y={-3} width={itemSize+6} height={itemSize+6} rx={6}
                        fill="none" stroke="#2C97A8" strokeWidth={1.2}/>
                </>
              )}
              <rect x={0} y={0} width={itemSize} height={itemSize} fill="transparent"
                    style={{
                      pointerEvents: "all",
                      cursor: (tool === "pan" || spacePressed) ? "grab" : "move",
                    }}
                    onPointerDown={(e) => onFurnitureMouseDown(e, item)}/>
              <svg x={0} y={0} width={itemSize} height={itemSize} viewBox={FURNITURE_VIEWBOX}
                   style={{ color: FURNITURE_COLOUR, overflow: "visible", pointerEvents: "none" }}>
                {fsym.svg}
              </svg>
              {isSel && tool === "select" && !spacePressed && (
                <g style={{ pointerEvents: "all", cursor: "grab", touchAction: "none" }}
                   onPointerDown={(e) => { e.stopPropagation(); try { viewportRef.current?.setPointerCapture?.(e.pointerId); } catch {} startFurnRotating(item.id); }}>
                  {/* enlarged invisible touch target so the handle is easy to grab on iPad */}
                  <circle cx={half} cy={-handleOffset} r={hHitR} fill="transparent" stroke="none"/>
                  <line x1={half} y1={-3} x2={half} y2={-handleOffset+hDotR}
                        stroke="#2C97A8" strokeWidth={hLineW} strokeDasharray={hDash}/>
                  <circle cx={half} cy={-handleOffset} r={hDotR}
                          fill="#3FB7C9" stroke="#fff" strokeWidth={hLineW}/>
                </g>
              )}
              {isSel && tool === "select" && !spacePressed && (
                <g style={{ pointerEvents: "all", cursor: "nwse-resize" }}
                   onPointerDown={(e) => { e.stopPropagation(); startFurnResizing(item.id); }}>
                  <rect x={itemSize-5} y={itemSize-5} width={10} height={10} rx={2}
                        fill="#3FB7C9" stroke="#fff" strokeWidth={1}/>
                  <path d={`M${itemSize-2} ${itemSize+1} L${itemSize+1} ${itemSize-2}`}
                        stroke="#fff" strokeWidth={1} fill="none"/>
                </g>
              )}
            </g>
          );
        })}

        {/* Symbols */}
        {placed.map(item => {
          const sym = findSymbol(item.symbolId);
          if (!sym) return null;
          const isSel = item.id === selectedId;
          const isWireStart = item.id === wireStart;
          const isPicked = !!(multi && multi.selected && multi.selected.has(item.id));
          const itemScale = item.scale ?? 1;
          const itemSize = symbolSize * itemScale;
          const half = itemSize / 2;
          const cols = resolveColours(item.symbolId, colourMode);
          const hs = Math.min(Math.max(1 / (zoom || 1), 0.6), 6); // keep the rotate handle a steady on-screen size at any zoom
          const handleOffset = half + 20 * hs;
          const hDotR = 9 * hs, hHitR = 26 * hs, hLineW = Math.max(1, 1.6 * hs), hDash = `${3*hs} ${2*hs}`;
          // Dropped (or moved) onto the plan's stairs: allowed, with a small
          // amber "On stairs" under it while it is selected. Editor only -
          // never printed.
          const stairWarn = isSel && onStairs(bgImage, item.x, item.y);
          return (
            <g key={item.id} data-sym-id={item.id}>
            {stairWarn && (
              <g pointerEvents="none" transform={`translate(${item.x} ${item.y + half + 10 + (item.label ? 12 : 0)})`}>
                <rect x={-28} y={-8} width={56} height={15} rx={7.5} fill="#FEF3C7" stroke="#D97706" strokeWidth={1}/>
                <text x={0} y={3} fontSize={9} textAnchor="middle" fill="#92400E"
                      fontFamily="ui-sans-serif, system-ui, sans-serif" fontWeight="700">On stairs</text>
              </g>
            )}
            <g transform={`translate(${item.x - half} ${item.y - half}) rotate(${item.rotation} ${half} ${half})`}>
              {(isSel || isWireStart || isPicked) && (
                <>
                  <rect x={-6} y={-6} width={itemSize+12} height={itemSize+12} rx={8} data-picked={isPicked ? "" : undefined}
                        fill={isWireStart ? "rgba(251,191,36,0.18)" : "rgba(251,191,36,0.10)"}/>
                  <rect x={-3} y={-3} width={itemSize+6} height={itemSize+6} rx={6}
                        fill="none" stroke="#d97706" strokeWidth={1.2}
                        strokeDasharray={isWireStart ? "4 3" : "none"}/>
                </>
              )}
              {/* Transparent hit area — whole symbol box is clickable, not
                  just the painted strokes. Critical for the wire tool. */}
              <rect x={0} y={0} width={itemSize} height={itemSize} fill="transparent"
                    style={{
                      pointerEvents: "all",
                      cursor: tool === "wire" ? "crosshair" : (tool === "pan" || spacePressed) ? "grab" : "move",
                    }}
                    onPointerDown={(e) => onItemMouseDown(e, item)}/>
              <svg x={0} y={0} width={itemSize} height={itemSize} viewBox={VIEWBOX}
                   style={{
                     color: cols.body, "--feeder": cols.feeder,
                     overflow: "visible", pointerEvents: "none",
                     cursor: tool === "wire" ? "crosshair" : (tool === "pan" || spacePressed) ? "grab" : "move",
                   }}>
                {symbolGlyph(sym, item.flip, item)}
              </svg>
              {item.label && (
                <text x={half} y={itemSize + 9} fontSize={9} textAnchor="middle"
                      fill="#171717" fontFamily="ui-sans-serif, system-ui, sans-serif" fontWeight="600"
                      transform={`rotate(${-item.rotation} ${half} ${itemSize + 9})`}>
                  {item.label}
                </text>
              )}
              {isSel && tool === "select" && !spacePressed && (
                <g style={{ pointerEvents: "all", cursor: "grab", touchAction: "none" }}
                   onPointerDown={(e) => { e.stopPropagation(); try { viewportRef.current?.setPointerCapture?.(e.pointerId); } catch {} startRotating(item.id); }}>
                  {/* enlarged invisible touch target so the handle is easy to grab on iPad */}
                  <circle cx={half} cy={-handleOffset} r={hHitR} fill="transparent" stroke="none"/>
                  <line x1={half} y1={-3} x2={half} y2={-handleOffset+hDotR}
                        stroke="#d97706" strokeWidth={hLineW} strokeDasharray={hDash}/>
                  <circle cx={half} cy={-handleOffset} r={hDotR}
                          fill="#fbbf24" stroke="#fff" strokeWidth={hLineW}/>
                </g>
              )}
            </g>
            </g>
          );
        })}

        {/* Mirror copy: where the copies will land (faint; boxed red if off
            the drawing area), the selection box, and the mirror line. */}
        {multi && multi.ghosts && multi.ghosts.map(g => {
          const gs = findSymbol(g.symbolId);
          if (!gs) return null;
          const size = symbolSize * (g.scale ?? 1), half = size / 2;
          const gc = resolveColours(g.symbolId, colourMode);
          return (
            <g key={g.id} data-mirror-ghost={g.bad ? "off" : ""} opacity={0.5} style={{ pointerEvents: "none" }}
               transform={`translate(${g.x - half} ${g.y - half}) rotate(${g.rotation} ${half} ${half})`}>
              {g.bad && <rect x={-5} y={-5} width={size + 10} height={size + 10} rx={7} fill="rgba(220,38,38,0.12)" stroke="#dc2626" strokeWidth={1.5} vectorEffect="non-scaling-stroke"/>}
              <svg x={0} y={0} width={size} height={size} viewBox={VIEWBOX} style={{ color: gc.body, "--feeder": gc.feeder, overflow: "visible" }}>
                {symbolGlyph(gs, g.flip, g)}
              </svg>
            </g>
          );
        })}
        {multi && multi.box && (() => {
          const b = multi.box;
          return <rect data-select-box="" x={Math.min(b.x0, b.x1)} y={Math.min(b.y0, b.y1)} width={Math.abs(b.x1 - b.x0)} height={Math.abs(b.y1 - b.y0)}
                       fill="rgba(251,191,36,0.10)" stroke="#d97706" strokeWidth={1.5} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" style={{ pointerEvents: "none" }}/>;
        })()}
        {multi && multi.line && multi.line.a && (() => {
          const { a, b } = multi.line;
          const len = b ? Math.hypot(b.x - a.x, b.y - a.y) : 0;
          const ux = len ? (b.x - a.x) / len : 0, uy = len ? (b.y - a.y) / len : 0;
          const far = 5000;
          return (
            <g data-mirror-line="" style={{ pointerEvents: "none" }}>
              {len > 0 && <line x1={a.x - ux * far} y1={a.y - uy * far} x2={a.x + ux * far} y2={a.y + uy * far}
                                stroke="#d97706" strokeOpacity={0.45} strokeWidth={1} strokeDasharray="4 4" vectorEffect="non-scaling-stroke"/>}
              {b && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#d97706" strokeWidth={2} vectorEffect="non-scaling-stroke"/>}
              <circle cx={a.x} cy={a.y} r={4} fill="#fbbf24" stroke="#d97706" strokeWidth={1.5} vectorEffect="non-scaling-stroke"/>
              {b && <circle cx={b.x} cy={b.y} r={4} fill="#fbbf24" stroke="#d97706" strokeWidth={1.5} vectorEffect="non-scaling-stroke"/>}
            </g>
          );
        })()}

        {/* A duct snapped horizontal, vertical or 45°: a faint guide right
            across the drawing, through its fixed end, and a small label by
            the moving end. A steady on-screen size at any zoom. */}
        {lineGuide && lineGuide.a && lineGuide.b && (() => {
          const { a, b, dir } = lineGuide;
          const len = Math.hypot(b.x - a.x, b.y - a.y);
          if (!len) return null;
          const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len, far = 5000;
          const hs = Math.min(Math.max(1 / (zoom || 1), 0.6), 6);
          const label = SQUARE_LABEL[dir] || "";
          return (
            <g data-square-guide={dir} style={{ pointerEvents: "none" }}>
              <line x1={a.x - ux * far} y1={a.y - uy * far} x2={a.x + ux * far} y2={a.y + uy * far}
                    stroke="#d97706" strokeOpacity={0.5} strokeWidth={1} strokeDasharray="4 4" vectorEffect="non-scaling-stroke"/>
              {label && (
                <text x={b.x + 10 * hs} y={b.y - 10 * hs} fontSize={11 * hs} fontWeight="700" fill="#92400E"
                      stroke="#ffffff" strokeWidth={3 * hs} paintOrder="stroke" strokeLinejoin="round"
                      fontFamily="ui-sans-serif, system-ui, sans-serif">{label}</text>
              )}
            </g>
          );
        })()}

        {/* A selected duct: a round handle at each end. Drag one to move that
            end (components/ElectricalPlanTool onLineEndDown): onto a symbol,
            or a free point that snaps horizontal, vertical or 45°. Not on
            wires. Above the symbols, so an end on a symbol can be grabbed. */}
        {onLineEndDown && tool === "select" && !spacePressed && selectedWireId && (() => {
          const w = wires.find((x) => x.id === selectedWireId);
          if (!w || lineType(w) !== "duct") return null;
          const pts = linePoints(w, placedById, (s) => symbolGap(symbolSize * (s.scale ?? 1)));
          if (!pts) return null;
          const ends = visibleEnds(pts);
          const hs = Math.min(Math.max(1 / (zoom || 1), 0.6), 6);
          return ["start", "end"].map((end) => (
            <g key={end} data-duct-end={end} style={{ pointerEvents: "all", cursor: "grab", touchAction: "none" }}
               onPointerDown={(e) => onLineEndDown(e, w.id, end)}>
              <circle cx={ends[end].x} cy={ends[end].y} r={20 * hs} fill="transparent" stroke="none"/>
              <circle cx={ends[end].x} cy={ends[end].y} r={6.5 * hs} fill="#fbbf24" stroke="#d97706" strokeWidth={1.5} vectorEffect="non-scaling-stroke"/>
            </g>
          ));
        })()}

        {/* Annotation text blocks (rendered last so they're on top) */}
        {annotations.filter(isNote).map(a => {
          const isSel = a.id === selectedAnnoId;
          const stroke = colourMode === "mono" ? "#0a0a0a" : "#dc2626";
          // Wrap text by guessing — split on newlines first, then split long lines
          const lines = a.text.split("\n").flatMap(line => wrapText(line, 22));
          const padding = 4;
          const lineHeight = 11;
          const textW = Math.max(60, ...lines.map(l => estimateWidth(l, 8.5)));
          const textH = lines.length * lineHeight + padding * 2 - 2;
          return (
            <g key={a.id + "-text"}
               style={{ pointerEvents: "all", cursor: "move" }}
               onPointerDown={(e) => onAnnotationBodyMouseDown(e, a)}>
              <rect
                x={a.x - textW/2 - padding}
                y={a.y - textH/2}
                width={textW + padding*2}
                height={textH}
                rx={3}
                fill={isSel ? "rgba(255,255,200,0.95)" : "rgba(255,255,255,0.95)"}
                stroke={isSel ? "#d97706" : stroke}
                strokeWidth={isSel ? 1.2 : 1}
                strokeDasharray="4 2.5"
              />
              {lines.map((line, i) => (
                <text
                  key={i}
                  x={a.x}
                  y={a.y - textH/2 + padding + lineHeight * (i + 1) - 2}
                  fontSize={8.5}
                  textAnchor="middle"
                  fill={stroke}
                  fontWeight={600}
                  fontFamily="ui-sans-serif, system-ui, sans-serif"
                  style={{ pointerEvents: "none" }}
                >{line}</text>
              ))}
            </g>
          );
        })}
        {/* Callouts (lib/callouts.js), above everything placed, as in the
            print sheet and the PDF. A press on the box selects it and moves
            it (components/ElectricalPlanTool onCalloutDown). */}
        {annotations.filter(isCallout).map(c => (
          <CalloutMark key={c.id} c={c} colourMode={colourMode}
            placeholder={callout?.placeholder || null}
            boxProps={callout?.onDown ? {
              style: { pointerEvents: "all", cursor: tool === "select" ? "move" : undefined },
              onPointerDown: (e) => callout.onDown(e, c, "box"),
            } : { style: { pointerEvents: "none" } }}/>
        ))}
        {callout && (() => {
          const sel = selectedAnnoId ? annotations.find(a => a.id === selectedAnnoId && isCallout(a)) : null;
          if (!sel && !callout.draft) return null;
          return (
            <CalloutEditorMarks selected={sel} draft={callout.draft} zoom={zoom} colourMode={colourMode} bounds={DRAW}
              onHandleDown={tool === "select" && !spacePressed ? callout.onDown : null}/>
          );
        })()}
        {/* A selected zone's corner handles, and a zone being drawn: on top,
            so they can always be grabbed. Never printed. */}
        {zone && (() => {
          const sel = selectedAnnoId ? annotations.find(a => a.id === selectedAnnoId && isZone(a)) : null;
          if (!sel && !zone.draft) return null;
          return (
            <ZoneEditorMarks selected={sel} activeCorner={sel ? zone.activeCorner : null} draft={zone.draft} zoom={zoom}
              onHandleDown={tool === "select" && !spacePressed ? zone.onHandleDown : null}/>
          );
        })()}
        {/* Wall draft — the in-progress polyline + rubber-band to the cursor.
            Rendered last so it sits on top while drawing. */}
        {wallDraft && wallDraft.points && wallDraft.points.length > 0 && (() => {
          const pts = wallDraft.points;
          const last = pts[pts.length - 1];
          const th = (wallThickness && wallThickness[wallDraft.type]) || 12;
          const ptsStr = pts.map(p => `${p.x},${p.y}`).join(" ");
          return (
            <g style={{ pointerEvents: "none" }}>
              {pts.length >= 2 && (
                <polyline points={ptsStr} fill="none" stroke="#2C3E50" strokeWidth={th}
                          strokeLinejoin="miter" strokeLinecap="square" opacity="0.45"/>
              )}
              {wallCursor && (
                <line x1={last.x} y1={last.y} x2={wallCursor.x} y2={wallCursor.y}
                      stroke="#3FB7C9" strokeWidth={th} strokeLinecap="square"
                      opacity="0.5" strokeDasharray="7 6"/>
              )}
              {pts.map((p, i) => (
                <circle key={i} cx={p.x} cy={p.y} r={4.5} fill="#fff" stroke="#3FB7C9" strokeWidth={1.5}/>
              ))}
              {wallCursor && (
                <circle cx={wallCursor.x} cy={wallCursor.y} r={4.5} fill="#3FB7C9" stroke="#fff" strokeWidth={1.5}/>
              )}
            </g>
          );
        })()}
      </svg>
    </div>
  );
}

// Naive text wrapping helpers for SVG annotations
function wrapText(line, maxChars) {
  if (line.length <= maxChars) return [line];
  const words = line.split(" ");
  const out = [];
  let current = "";
  for (const w of words) {
    if ((current + " " + w).trim().length > maxChars) {
      if (current) out.push(current);
      current = w;
    } else {
      current = (current ? current + " " : "") + w;
    }
  }
  if (current) out.push(current);
  return out;
}
function estimateWidth(s, fontSize) {
  return s.length * fontSize * 0.55;
}

/* ----------------------------------------------------------------------------
 * TITLE BLOCK — bottom strip, editable fields
 * ------------------------------------------------------------------------- */
/* ----------------------------------------------------------------------------
 * TITLE BLOCK — the masthead lives in its own module so the sheet, the print
 * sheet and the business screen preview all render the same component.
 * ------------------------------------------------------------------------- */
function MastheadFrame({ children }) {
  return (
    <div style={{
      position: "absolute",
      left: SHEET.margin,
      top: SHEET.height - SHEET.margin - SHEET.titleHeight,
      width: SHEET.width - SHEET.margin * 2,
      height: SHEET.titleHeight,
    }}>{children}</div>
  );
}

function TitleBlock({ meta, updateMeta, onSheetField }) {
  const tb = useProjectTitleBlock() || DEFAULT_TITLEBLOCK;
  const { access = {} } = useApp();
  return (
    <MastheadFrame>
      <Masthead tb={tb} meta={meta} editable updateMeta={updateMeta} setSheet={onSheetField} trial={Boolean(access.isTry)} />
    </MastheadFrame>
  );
}

/* ============================================================================
 * INSPECTOR (right sidebar)
 * ========================================================================= */
export function Inspector({
  selectedItem, selectedAnno, wireSelected, selectedWire = null, onLine = null,
  updateLabel, updateShape = null, updateAnnoText, setRotation, setItemScale,
  rotateSelected, deleteSelected, placed, onCollapse, onEditFloorPlan = null,
  onCalloutText = null, onCalloutColour = null, zoneActions = null,
  wall = null, onWallChange = null,
}) {
  return (
    <SidePanel side="right" title="Inspector" onCollapse={onCollapse}>

      {selectedItem ? (
        <SymbolInspector
          item={selectedItem}
          updateLabel={updateLabel}
          updateShape={updateShape}
          setRotation={setRotation}
          setItemScale={setItemScale}
          rotateSelected={rotateSelected}
          deleteSelected={deleteSelected}
        />
      ) : selectedAnno && isZone(selectedAnno) ? (
        <ZoneInspector zone={selectedAnno} actions={zoneActions} deleteSelected={deleteSelected} />
      ) : selectedAnno && isCallout(selectedAnno) ? (
        <CalloutInspector
          callout={selectedAnno}
          onText={onCalloutText}
          onColour={onCalloutColour}
          deleteSelected={deleteSelected}
        />
      ) : selectedAnno ? (
        <AnnoInspector
          anno={selectedAnno}
          updateAnnoText={updateAnnoText}
          deleteSelected={deleteSelected}
        />
      ) : wireSelected ? (
        <WireInspector wire={selectedWire} onLine={onLine} deleteSelected={deleteSelected} />
      ) : (
        <EmptyInspector placed={placed} onEditFloorPlan={onEditFloorPlan} wall={wall} onWallChange={onWallChange} />
      )}
    </SidePanel>
  );
}

function SymbolInspector({ item, updateLabel, updateShape = null, setRotation, setItemScale, rotateSelected, deleteSelected }) {
  const sym = findSymbol(item.symbolId);
  const meta = SYMBOL_META[item.symbolId];
  const cols = resolveColours(item.symbolId, "colour");
  const shape = !!sym && isLabelledShape(sym.id);
  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4
                    [&::-webkit-scrollbar]:w-1.5
                    [&::-webkit-scrollbar-thumb]:bg-white/10
                    [&::-webkit-scrollbar-thumb]:rounded-full">
      <div>
        <div className={`${PANEL_LABEL} mb-2`}>Type</div>
        <div className="flex items-center gap-3">
          <svg viewBox={VIEWBOX} width="44" height="44"
               style={{ color: cols.body, "--feeder": cols.feeder, filter: `drop-shadow(0 0 8px ${cols.body}50)` }}
               className="bg-slate-50 dark:bg-[#22303D] rounded-lg ring-1 ring-slate-200 dark:ring-[#2A3947] p-1.5">
            {sym ? symbolGlyph(sym, false, item) : null}
          </svg>
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">{sym?.name}</div>
            {meta?.height && <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">{meta.height}</div>}
          </div>
        </div>
        {meta?.description && !shape && (
          <div className="text-[10px] text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">{meta.description}</div>
        )}
      </div>

      {/* A custom box or circle (lib/labelledShapes.js): its Name (legend
          and quote) and the few characters drawn inside it. */}
      {shape && (
        <div data-shape-inspector="" className="space-y-3">
          <div>
            <label htmlFor="shape-name" className={`${PANEL_LABEL} mb-1.5 block`}>Name</label>
            <input id="shape-name" data-shape-name="" type="text" value={cleanShapeName(item.shapeName)} maxLength={SHAPE_NAME_MAX}
              disabled={!updateShape}
              onChange={(e) => updateShape && updateShape("shapeName", e.target.value)}
              placeholder="e.g. Wiska box"
              className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0E141B] rounded-lg ring-1 ring-slate-200 dark:ring-[#2A3947] focus:ring-[#3FB7C9]/40 focus:bg-white focus:outline-none transition-all text-slate-900 dark:text-slate-100 placeholder:text-slate-400"/>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              Shown in the legend and counted on the quote under this name. Blank: {shapeName({ symbolId: sym.id })}.
            </div>
          </div>
          <div>
            <label htmlFor="shape-text" className={`${PANEL_LABEL} mb-1.5 block`}>Text in the shape</label>
            <input id="shape-text" data-shape-text="" type="text" value={cleanShapeText(item.shapeText)} maxLength={SHAPE_TEXT_MAX * 2}
              disabled={!updateShape}
              onChange={(e) => updateShape && updateShape("shapeText", e.target.value)}
              placeholder="e.g. WB"
              className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0E141B] rounded-lg ring-1 ring-slate-200 dark:ring-[#2A3947] focus:ring-[#3FB7C9]/40 focus:bg-white focus:outline-none transition-all text-slate-900 dark:text-slate-100 placeholder:text-slate-400"/>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              Up to {SHAPE_TEXT_MAX} characters. Blank: the plain shape.
            </div>
          </div>
        </div>
      )}

      <div>
        <div className={`${PANEL_LABEL} mb-1.5`}>Label / Reference</div>
        <input
          type="text"
          value={item.label}
          onChange={(e) => updateLabel(e.target.value)}
          placeholder="e.g. S1 / K-01"
          className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0E141B] rounded-lg ring-1 ring-slate-200 dark:ring-[#2A3947] focus:ring-[#3FB7C9]/40 focus:bg-white focus:outline-none transition-all text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
        />
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Stat label="X" value={Math.round(item.x)}/>
        <Stat label="Y" value={Math.round(item.y)}/>
        <Stat label="ROT" value={Math.round(item.rotation) + "°"}/>
      </div>

      <div className="pt-3 border-t border-slate-200">
        <div className="flex items-center justify-between mb-2">
          <span className={PANEL_LABEL}>Rotation</span>
          <span className="tabular-nums text-slate-800 dark:text-slate-200 text-[10px]">{Math.round(item.rotation)}°</span>
        </div>
        <input type="range" min="0" max="359" step="1" value={item.rotation}
               onChange={(e) => setRotation(parseInt(e.target.value))}
               className="w-full accent-[#3FB7C9] mb-2"/>
        <div className="grid grid-cols-4 gap-1">
          {[0, 90, 180, 270].map(deg => (
            <button key={deg} onClick={() => setRotation(deg)}
              className={panelChoice(Math.round(item.rotation) === deg)}>{deg}°</button>
          ))}
        </div>
      </div>

      <div className="pt-3 border-t border-slate-200">
        <div className="flex items-center justify-between mb-2">
          <span className={PANEL_LABEL}>Scale</span>
          <span className="tabular-nums text-slate-800 dark:text-slate-200 text-[10px]">{Math.round((item.scale ?? 1)*100)}%</span>
        </div>
        <input type="range" min="0.4" max="3" step="0.05" value={item.scale ?? 1}
               onChange={(e) => setItemScale(parseFloat(e.target.value))}
               className="w-full accent-[#3FB7C9] mb-2"/>
        <button onClick={() => setItemScale(1)}
          className="w-full px-2 py-1.5 text-[9px] uppercase tracking-wider bg-slate-50 text-slate-600 dark:text-slate-300 ring-1 ring-slate-200 hover:bg-slate-100 rounded-md transition-all">
          Reset to 100%
        </button>
      </div>

      <div className="flex gap-2 pt-3 border-t border-slate-200">
        <button onClick={rotateSelected}
          className={`flex-1 ${PANEL_BTN}`}>
          <RotateCw size={12}/> +15°
        </button>
        <button onClick={deleteSelected}
          className={`flex-1 ${PANEL_BTN_DANGER}`}>
          <Trash2 size={12}/> Delete
        </button>
      </div>
    </div>
  );
}

function AnnoInspector({ anno, updateAnnoText, deleteSelected }) {
  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4">
      <div>
        <div className={`${PANEL_LABEL} mb-2`}>Annotation</div>
        <div className="text-[10px] text-slate-600 dark:text-slate-300 leading-relaxed mb-3">
          Edit the note text below. Drag the box to move it. Drag the amber dot at the arrow tip to point it elsewhere.
        </div>
      </div>
      <div>
        <div className={`${PANEL_LABEL} mb-1.5`}>Text</div>
        <textarea
          value={anno.text}
          onChange={(e) => updateAnnoText(e.target.value)}
          rows={5}
          className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0E141B] rounded-lg ring-1 ring-slate-200 dark:ring-[#2A3947] focus:ring-[#3FB7C9]/40 focus:bg-white focus:outline-none transition-all text-slate-900 dark:text-slate-100 resize-none"
        />
      </div>
      <button onClick={deleteSelected}
        className={`w-full ${PANEL_BTN_DANGER}`}>
        <Trash2 size={12}/> Delete annotation
      </button>
    </div>
  );
}

// A selected zone (lib/zones.js): its name, colour, how see-through it is,
// whether the legend lists it, taking out the chosen corner, and Delete. The
// same as the zone bar over the drawing (components/ElectricalPlanTool), with
// the fill's strength here only. actions: null when it can't be changed.
function ZoneInspector({ zone, actions, deleteSelected }) {
  const a = actions || {};
  const off = !actions;
  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4">
      <div>
        <div className={`${PANEL_LABEL} mb-2`}>Zone</div>
        <div className="text-[10px] text-slate-600 dark:text-slate-300 leading-relaxed">
          Drag inside it to move it, a round corner to move that corner, and a + to add a corner. Tap a corner to choose it, then Remove corner (or Delete) takes it out.
        </div>
      </div>
      <div>
        <div className={`${PANEL_LABEL} mb-1.5`}>Name</div>
        <input data-zone-inspector-name="" type="text" value={zone.name || ""} maxLength={ZONE.maxName} disabled={off}
          onChange={(e) => a.onName && a.onName(e.target.value)}
          placeholder="e.g. Zone 1 – Ground floor east"
          className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0E141B] rounded-lg ring-1 ring-slate-200 dark:ring-[#2A3947] focus:ring-[#3FB7C9]/40 focus:bg-white focus:outline-none transition-all text-slate-900 dark:text-slate-100 placeholder:text-slate-400"/>
      </div>
      <div>
        <div className={`${PANEL_LABEL} mb-1.5`}>Colour</div>
        <div role="radiogroup" aria-label="Zone colour" className="grid grid-cols-4 gap-1">
          {ZONE_COLOURS.map((c) => (
            <button key={c.key} type="button" role="radio" aria-checked={zone.colour === c.key} disabled={off}
              onClick={() => a.onColour && a.onColour(c.key)}
              className={`${panelChoice(zone.colour === c.key)} flex items-center justify-center gap-1`}>
              <span aria-hidden="true" className="w-2.5 h-2.5 rounded-sm ring-1 ring-black/20" style={{ background: c.hex }}/>
              {c.label}
            </button>
          ))}
        </div>
      </div>
      <div>
        <div className={`${PANEL_LABEL} mb-1.5`}>Pattern</div>
        <div role="radiogroup" aria-label="Zone pattern" className="grid grid-cols-2 gap-1">
          {ZONE_PATTERNS.map((p) => (
            <button key={p.key} type="button" role="radio" aria-checked={zonePattern(zone) === p.key} disabled={off}
              data-zone-inspector-pattern={p.key} onClick={() => a.onPattern && a.onPattern(p.key)}
              className={`${panelChoice(zonePattern(zone) === p.key)} flex items-center justify-center gap-1.5`}>
              <ZoneSwatch id={`zone-pat-insp-${p.key}`} hex={zoneColour(zone.colour).hex} opacity={zoneOpacity(zone)} pattern={p.key}
                size={16} box={12} stroke={1.2} scale={0.45}/>
              {p.label}
            </button>
          ))}
        </div>
      </div>
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className={PANEL_LABEL}>Shading</span>
          <span className="tabular-nums text-slate-800 dark:text-slate-200 text-[10px]">{Math.round(zoneOpacity(zone) * 100)}%</span>
        </div>
        <input type="range" min={ZONE.minOpacity} max={ZONE.maxOpacity} step="0.05" value={zoneOpacity(zone)} disabled={off}
          aria-label="Zone shading" onChange={(e) => a.onOpacity && a.onOpacity(parseFloat(e.target.value))}
          className="w-full accent-[#3FB7C9]"/>
      </div>
      <label className="flex items-center gap-2 text-xs text-slate-800 dark:text-slate-200">
        <input type="checkbox" checked={!!zone.legend} disabled={off} onChange={(e) => a.onLegend && a.onLegend(e.target.checked)}
          className="w-4 h-4 accent-[#2C97A8]"/>
        Show in the legend
      </label>
      {a.onRemoveCorner && a.canRemoveCorner && (
        <button onClick={a.onRemoveCorner} className={`w-full ${PANEL_BTN}`}>
          Remove the chosen corner
        </button>
      )}
      <button onClick={deleteSelected} disabled={off} className={`w-full ${PANEL_BTN_DANGER}`}>
        <Trash2 size={12}/> Delete zone
      </button>
    </div>
  );
}

// A selected callout (lib/callouts.js): its text and colour, and Delete. The
// same as the callout bar over the drawing (components/ElectricalPlanTool).
function CalloutInspector({ callout, onText, onColour, deleteSelected }) {
  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4">
      <div>
        <div className={`${PANEL_LABEL} mb-2`}>Callout</div>
        <div className="text-[10px] text-slate-600 dark:text-slate-300 leading-relaxed">
          Drag the box to move it, the round dot to move the arrow tip, and the square corner to resize the box.
        </div>
      </div>
      <div>
        <div className={`${PANEL_LABEL} mb-1.5`}>Text</div>
        <textarea
          data-callout-inspector-text=""
          value={callout.text || ""}
          onChange={(e) => onText && onText(e.target.value)}
          rows={4} maxLength={300}
          className="w-full px-3 py-2 text-xs bg-white dark:bg-[#0E141B] rounded-lg ring-1 ring-slate-200 dark:ring-[#2A3947] focus:ring-[#3FB7C9]/40 focus:bg-white focus:outline-none transition-all text-slate-900 dark:text-slate-100 resize-none"
        />
      </div>
      <div>
        <div className={`${PANEL_LABEL} mb-1.5`}>Colour</div>
        <LineOptions label="Callout colour" value={callout.colour || "black"} onChange={(v) => onColour && onColour(v)}
          options={CALLOUT_COLOURS.map((c) => ({ value: c.key, label: c.label }))}/>
      </div>
      <button onClick={deleteSelected}
        className={`w-full ${PANEL_BTN_DANGER}`}>
        <Trash2 size={12}/> Delete callout
      </button>
    </div>
  );
}

// Wire or duct, and its arrowheads (lib/lineTypes.js): a row of choices, used
// by the inspector for a selected line.
function LineOptions({ options, value, onChange, label, size = "panel" }) {
  const on = "bg-[#3FB7C9]/15 text-[#1C6E7B] dark:text-[#5FD0E0] ring-1 ring-[#3FB7C9]/45";
  const off = size === "panel"
    ? "bg-slate-50 dark:bg-[#22303D] ring-1 ring-slate-200 dark:ring-[#2A3947] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#283643]"
    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10";
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={`${size === "panel" ? "flex-1 px-2 py-1.5 rounded-md text-[10.5px]" : "px-2.5 py-1.5 rounded-lg text-[11px] uppercase tracking-wide"} font-semibold transition-colors ${value === o.value ? on : off}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

// A duct has Airflow (which way its arrows point, all along it) in place of
// a wire's Arrowheads; a wire's choices are as they were.
function WireInspector({ wire, onLine, deleteSelected }) {
  const type = lineType(wire), arrows = lineArrows(wire);
  const name = type === "duct" ? "Duct" : "Wire";
  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4">
      <div>
        <div className={`${PANEL_LABEL} mb-2`}>{name}</div>
        <div className="text-[10px] text-slate-600 dark:text-slate-300 leading-relaxed mb-3">
          This line runs between symbols or points on the plan. Remove it below, or press Delete / Backspace.
          {type === "duct" && onLine ? " Drag the dot at either end to move that end." : ""}
        </div>
      </div>
      {wire && onLine && (
        <>
          <div>
            <div className={`${PANEL_LABEL} mb-1.5`}>Line</div>
            <LineOptions options={LINE_TYPES} value={type}
              onChange={(t) => onLine(t, t === "duct" && type !== "duct" ? ductFlow(wire) : arrows)} label="Line"/>
          </div>
          {type === "duct" ? (
            <div>
              <div className={`${PANEL_LABEL} mb-1.5`}>Airflow</div>
              <LineOptions options={DUCT_FLOWS} value={ductFlow(wire)} onChange={(f) => onLine("duct", f)} label="Airflow"/>
              <div className="mt-1.5 text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                The arrows repeat along the duct, all pointing the way the air goes. The start is where the duct was begun; choose End → Start to reverse them.
              </div>
            </div>
          ) : (
            <div>
              <div className={`${PANEL_LABEL} mb-1.5`}>Arrowheads</div>
              <LineOptions options={LINE_ARROWS} value={arrows} onChange={(a) => onLine(type, a)} label="Arrowheads"/>
              <div className="mt-1.5 text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                The start is where the line was begun.
              </div>
            </div>
          )}
        </>
      )}
      <button onClick={deleteSelected}
        className={`w-full ${PANEL_BTN_DANGER}`}>
        <Trash2 size={12}/> Delete {name}
      </button>
    </div>
  );
}

function EmptyInspector({ placed, onEditFloorPlan = null, wall = null, onWallChange = null }) {
  // Each symbol by its name; a custom box or circle by the name the user
  // gave it, as the quote counts them (lib/labelledShapes.js).
  const counts = {}, names = {};
  placed.forEach(p => {
    const sym = findSymbol(p.symbolId);
    if (!sym) return;
    const shape = isLabelledShape(sym.id) ? { ...p, symbolId: sym.id } : null;
    const key = shape ? shapeQuoteKey(shape) : sym.name;
    if (!names[key]) names[key] = shape ? shapeName(shape) : sym.name;
    counts[key] = (counts[key] || 0) + 1;
  });
  const entries = Object.keys(counts).map((k) => [k, names[k], counts[k]])
    .sort((a, b) => { const x = `${a[1]},${a[2]}`, y = `${b[1]},${b[2]}`; return x < y ? -1 : x > y ? 1 : 0; });
  return (
    <div className="flex-1 overflow-y-auto p-4 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed
                    [&::-webkit-scrollbar]:w-1.5
                    [&::-webkit-scrollbar-thumb]:bg-white/10
                    [&::-webkit-scrollbar-thumb]:rounded-full">
      <div className="mb-4 text-slate-600 dark:text-slate-300">Select a symbol or annotation to inspect.</div>
      {/* A wall view (lib/wallView): its size, scale and grid. */}
      {wall && <WallSettings wall={wall} onChange={onWallChange} />}
      {onEditFloorPlan && (
        <div className="mb-5">
          <div className="text-slate-500 dark:text-slate-400 uppercase tracking-[0.2em] text-[9px] mb-2">Floor plan</div>
          <div className="mb-2.5 text-slate-600 dark:text-slate-300">This sheet&rsquo;s plan was drawn in Sketch a plan.</div>
          <button type="button" onClick={onEditFloorPlan}
            className="w-full h-9 flex items-center justify-center gap-1.5 rounded-lg text-[12px] font-semibold bg-[var(--action)] text-[color:var(--action-ink)] hover:bg-[var(--action-hover)] transition-colors">
            <PencilRuler size={15} /> Edit floor plan
          </button>
        </div>
      )}
      <div className="text-slate-500 dark:text-slate-400 uppercase tracking-[0.2em] text-[9px] mb-2">Schedule</div>
      {!entries.length ? (
        <div className="text-slate-400 mt-2 text-[10px] italic">No items placed yet.</div>
      ) : (
        <table className="w-full text-[10px] tabular-nums">
          <tbody>
            {entries.map(([key, name, n]) => (
              <tr key={key} className="border-b border-slate-100">
                <td className="py-1.5 text-slate-700 dark:text-slate-300">{name}</td>
                <td className="py-1.5 text-right text-[#22808F] font-semibold">{n}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export function Stat({ label, value }) {
  return (
    <div className="bg-slate-50 dark:bg-[#22303D] rounded-lg ring-1 ring-slate-200 dark:ring-[#2A3947] px-2.5 py-2">
      <div className="text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[8.5px] mb-0.5">{label}</div>
      <div className="tabular-nums text-slate-900 dark:text-slate-100 font-medium text-[11px]">{value}</div>
    </div>
  );
}

/* ============================================================================
 * FLOATING TOOLBARS
 * ========================================================================= */
// tools: the TOOLS keys to show, or [key, { icon, label, hint }] pairs (the
// Sketch a plan tool passes its own Select and Pan).
// labelled (the drawing editor): compact buttons, icon above a word, in the
// standard solid teal so a new user can't miss them (still 44px tall, a
// fingertip on iPad), straight on the grey with no panel behind them; the
// tool in use goes dark navy with light-teal words, so it's never mistaken
// for the others.
// lead: one action button above the tools ({ label, icon, tip, onClick }),
// the editor's Floor plan. Without labelled, the plain icon toolbar (the
// Floor Plan sketch's).
export function FloatingToolbar({ tool, setTool, tools = ["select", "wire"], labelled = false, lead = null }) {
  const list = tools.map((t) => (Array.isArray(t) ? t : [t, TOOLS[t]]));
  if (labelled) {
    const btn = "relative w-full min-h-[44px] rounded-lg flex flex-col items-center justify-center gap-[3px] px-0.5 py-1 text-[9.5px] font-semibold leading-[1.15] text-center transition-colors";
    const idle = "bg-[var(--action)] text-[color:var(--action-ink)] hover:bg-[var(--action-hover)]";
    const on = "bg-[#1A2530] text-[#5FD0E0] ring-2 ring-[#3FB7C9]";
    return (
      <div role="toolbar" aria-label="Tools" data-tools-labelled=""
           className="absolute top-5 left-5 z-20 w-[44px] flex flex-col gap-[3px]">
        {lead && (
          <>
            <button type="button" onClick={lead.onClick} title={lead.tip} aria-label={lead.label} className={`${btn} ${idle}`}>
              <lead.icon size={15}/>
              <span>{lead.label}</span>
            </button>
            <div aria-hidden="true" className="h-1.5"/>
          </>
        )}
        {list.map(([key, info]) => {
          const Icon = info.icon;
          const active = tool === key;
          return (
            <button key={key} type="button" onClick={() => setTool(key)}
              title={`${info.tip || info.label}${info.hint ? ` (${info.hint})` : ""}`}
              aria-label={info.label} aria-pressed={active} aria-keyshortcuts={info.hint || undefined}
              className={`${btn} ${active ? on : idle}`}>
              <Icon size={15}/>
              <span>{info.label}</span>
              {SHOW_KBD && info.hint && (
                <span aria-hidden className="hidden min-[1300px]:block absolute right-[3px] top-[2px] text-[7px] leading-none font-semibold opacity-70"
                  style={{ fontFamily: "var(--font-jetbrains-mono), monospace" }}>{info.hint}</span>
              )}
            </button>
          );
        })}
      </div>
    );
  }
  return (
    <div className="absolute top-4 left-4 z-20 flex flex-col bg-white dark:bg-[#16202B] rounded-2xl ring-1 ring-slate-200/70 dark:ring-[#2A3947] shadow-[0_10px_30px_-10px_rgba(16,28,40,0.22)] overflow-hidden">
      {list.map(([key, info]) => {
        const Icon = info.icon;
        const active = tool === key;
        return (
          <button key={key}
            onClick={() => setTool(key)}
            title={info.hint ? `${info.label} (${info.hint})` : info.label}
            aria-label={info.label} aria-keyshortcuts={info.hint || undefined}
            className={`relative p-2.5 transition-colors duration-150 ${
              active ? "text-[#22808F]" : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10"
            }`}>
            {active && <div className="absolute inset-0 bg-[#ECF8FA] dark:bg-[#3FB7C9]/15"/>}
            {active && <div className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 bg-[#3FB7C9] rounded-r-full"/>}
            <Icon size={15} className="relative"/>
            {/* Its key, tiny in the corner: from 1300px, not on touch. */}
            {SHOW_KBD && info.hint && (
              <span aria-hidden className={`hidden min-[1300px]:block absolute right-[3px] bottom-[2px] text-[8px] leading-none font-semibold ${active ? "text-[#22808F] dark:text-[#5FD0E0]" : "text-slate-500 dark:text-slate-400"}`}
                style={{ fontFamily: "var(--font-jetbrains-mono), monospace" }}>{info.hint}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

// External / internal wall chooser, floated over the canvas while a wall tool
// is active. `className` places it (it sits beside other floating controls).
export function WallTypeChooser({ value, onChange, hint = "click start · click end", className = "top-4 left-44" }) {
  return (
    <div className={`absolute ${className} z-20 flex items-center gap-1 bg-white dark:bg-[#16202B] rounded-xl ring-1 ring-slate-200/70 dark:ring-[#2A3947] shadow-[0_10px_30px_-10px_rgba(16,28,40,0.22)] p-1`}>
      {["external", "internal"].map((t) => (
        <button key={t} onClick={() => onChange(t)}
          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold uppercase tracking-wide transition-colors ${
            value === t ? "bg-[#3FB7C9]/15 text-[#1C6E7B] dark:text-[#5FD0E0] ring-1 ring-[#3FB7C9]/45" : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10"
          }`}>
          {t === "external" ? "External" : "Internal"}
        </button>
      ))}
      <div className="w-px h-5 bg-slate-200 dark:bg-[#2A3947] mx-0.5"/>
      <span className="px-1.5 text-[10px] text-slate-500 dark:text-slate-400 whitespace-nowrap">{hint}</span>
    </div>
  );
}

// The strip along the bottom of the canvas: counts and the tool hint on the
// left (clipped, never wrapping), sheet / view info on the right.
export function StatusBar({ children, right = null }) {
  return (
    <div className="absolute bottom-0 left-0 right-0 px-4 h-7 bg-pw-surface text-pw-muted text-[10px] tracking-wider flex justify-between items-center gap-4 border-t border-pw-line">
      <div className="flex items-center gap-5 min-w-0 overflow-hidden whitespace-nowrap">{children}</div>
      <div className="text-slate-400 shrink-0 whitespace-nowrap" style={{ fontFamily: "var(--font-jetbrains-mono), monospace" }}>{right}</div>
    </div>
  );
}

// One "LABEL value" count in the status bar.
export function StatusCount({ label, value }) {
  return <span>{label} <span className="text-[#22808F] ml-1" style={{ fontFamily: "var(--font-jetbrains-mono), monospace" }}>{value}</span></span>;
}

// The drawing's save status, honestly (components/StatusMark.jsx colours):
//   state      its save on this device (lib/device/outbox): "local",
//              "syncing", "waiting", "stuck", "refused", "synced" or null
//              (nothing of it waiting);
//   signal     lib/device/connection hasSignal();
//   confirmed  the server has confirmed the version on screen this session
//              (opened from the server, its version checked, or a save of it
//              uploaded); "gone" if the server no longer has it;
//   saved      it has been saved at least once.
// Resolves to { tone, text, detail }, or null for a new drawing not saved
// yet with signal. Green only for work the server has confirmed, with
// signal now; while anything waits, or with no signal, amber; red when the
// account won't take a save.
export function syncView({ state, reason = null, signal, confirmed, saved }) {
  if (state === "refused") {
    return { tone: "red", text: "Not uploaded", detail: reason === "subscription"
      ? "Saved on this device, but your subscription isn't active, so your account won't take it. Tap for why."
      : "Saved on this device, but it's over the trial limit, so your account won't take it. Tap for why." };
  }
  if (state === "stuck") {
    return { tone: "red", text: "Not uploaded", detail: "Saved on this device, but your account wouldn't take it yet. Plotwire keeps trying. Tap to try now." };
  }
  if (state === "local" || state === "syncing" || state === "waiting") {
    const later = state === "waiting" || !signal;
    return later
      ? { tone: "amber", text: "Saved on this device, will upload when signal returns", detail: "Saved on this device. It uploads by itself when there's signal. Tap to try now." }
      : { tone: "amber", text: "Saved on this device, uploading…", detail: "Saved on this device, and going up to your account now." };
  }
  if (!signal) {
    return { tone: "amber", text: "No signal: saves will wait on this device", detail: "No signal. Nothing of this drawing is waiting to upload. Saves made now stay on this device and upload when signal returns." };
  }
  if (!saved) return null;
  if (confirmed === "gone") {
    return { tone: "red", text: "Not uploaded", detail: "This drawing was deleted somewhere else. Saving keeps your work as a new drawing." };
  }
  if (confirmed || state === "synced") return { tone: "green", text: "Synced", detail: "Saved to your account." };
  return { tone: "amber", text: "Checking with your account…", detail: "Checking this drawing against your account." };
}

// The status bar's pill: the words in full. Tapping does what the detail says.
export function SyncStatus({ view, onClick }) {
  if (!view) return null;
  return <StatusPill tone={view.tone} text={view.text} title={view.detail} onClick={onClick} size="md" className="mr-3" />;
}

// The same, as a mark beside Save in the top bar: glanceable, the words in
// its tooltip and the status bar.
function TbSyncMark({ view, onClick }) {
  if (!view) return null;
  return (
    <button type="button" onClick={onClick} title={`${view.text}. ${view.detail}`} aria-label={view.text} data-tone={view.tone}
      className="pw-sync-mark ml-1.5 shrink-0 h-9 w-9 rounded-[10px] grid place-items-center border-2">
      <StatusIcon tone={view.tone} size={20} />
      <style>{`
        .pw-sync-mark[data-tone=green]{background:#DCFCE7;border-color:#4ADE80}
        .pw-sync-mark[data-tone=amber]{background:#FEF3C7;border-color:#FBBF24}
        .pw-sync-mark[data-tone=red]{background:#FEE2E2;border-color:#F87171}
        html.dark .pw-sync-mark[data-tone=green]{background:rgba(22,163,74,.22);border-color:#22C55E}
        html.dark .pw-sync-mark[data-tone=amber]{background:rgba(245,158,11,.22);border-color:#F59E0B}
        html.dark .pw-sync-mark[data-tone=red]{background:rgba(220,38,38,.24);border-color:#EF4444}
        @media print{.pw-sync-mark{display:none !important}}
      `}</style>
    </button>
  );
}

// keys: the editor's + / - / 0 in the tooltips (the sketch has no zoom keys).
export function ZoomControls({ zoom, onIn, onOut, onFit, keys = true }) {
  return (
    <div className="absolute top-4 right-4 z-20 flex bg-white dark:bg-[#16202B] rounded-2xl ring-1 ring-slate-200/70 dark:ring-[#2A3947] shadow-[0_10px_30px_-10px_rgba(16,28,40,0.22)] overflow-hidden">
      <button onClick={onOut} title={keys ? "Zoom out (-)" : "Zoom out"} aria-label="Zoom out" aria-keyshortcuts={keys ? "-" : undefined} className="p-2.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors">
        <ZoomOut size={14}/>
      </button>
      <div className="px-3 self-center text-[11px] text-slate-700 dark:text-slate-200 tabular-nums border-x border-slate-200 dark:border-[#2A3947] min-w-[56px] text-center" style={{ fontFamily: "var(--font-jetbrains-mono), monospace" }}>
        {Math.round(zoom*100)}%
      </div>
      <button onClick={onIn} title={keys ? "Zoom in (+)" : "Zoom in"} aria-label="Zoom in" aria-keyshortcuts={keys ? "+" : undefined} className="p-2.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors">
        <ZoomIn size={14}/>
      </button>
      <button onClick={onFit} title={keys ? "Fit (0)" : "Zoom to fit"} aria-label="Zoom to fit" aria-keyshortcuts={keys ? "0" : undefined}
              className="p-2.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors border-l border-slate-200 dark:border-[#2A3947]">
        <Maximize2 size={14}/>
      </button>
    </div>
  );
}

/* ============================================================================
 * PROJECT MANAGER (modal) — save, open, and delete named projects
 * ========================================================================= */
export function ProjectManager({
  projectList, currentProjectId, currentName,
  onSaveAs, onOpen, onDelete, onNew, onClose,
}) {
  const [name, setName] = React.useState(currentName || "");
  const [confirmDelete, setConfirmDelete] = React.useState(null);

  const sorted = [...(projectList || [])].sort((a, b) =>
    (b.updatedAt || "").localeCompare(a.updatedAt || "")
  );

  const fmtDate = (iso) => {
    if (!iso) return "";
    try {
      const d = new Date(iso);
      return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
    } catch { return ""; }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-6"
         onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()}
           className="bg-white rounded-2xl ring-1 ring-slate-200 w-full max-w-lg max-h-[85vh] flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <div className="text-[10px] tracking-[0.3em] uppercase text-slate-500">Projects</div>
            <div className="text-base font-semibold mt-0.5 text-slate-900">Save &amp; open jobs</div>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md">
            <X size={16}/>
          </button>
        </div>

        {/* Save current as a new project */}
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="text-[9px] tracking-[0.2em] uppercase text-slate-500 mb-2">Save current drawing as</div>
          <div className="flex gap-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Project name (e.g. Dalton — Plot 7)"
              className="flex-1 px-3 py-2 text-sm bg-white rounded-lg ring-1 ring-slate-200 focus:ring-[#3FB7C9] focus:outline-none transition-all text-slate-900 placeholder:text-slate-400"
            />
            <button
              onClick={() => { if (name.trim()) onSaveAs(name.trim()); }}
              disabled={!name.trim()}
              className="px-4 py-2 bg-[var(--action)] text-[color:var(--action-ink)] rounded-lg text-[10px] uppercase tracking-wider font-semibold hover:bg-[var(--action-hover)] transition disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap">
              Save As
            </button>
          </div>
        </div>

        {/* Saved projects list */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          <div className="flex items-center justify-between mb-3">
            <div className="text-[9px] tracking-[0.2em] uppercase text-slate-500">
              Saved projects ({sorted.length})
            </div>
            <button onClick={onNew}
              className="flex items-center gap-1 text-[10px] text-slate-500 hover:text-slate-800 transition">
              <Plus size={12}/> New blank
            </button>
          </div>

          {sorted.length === 0 ? (
            <div className="text-sm text-slate-500 italic py-8 text-center">
              No saved projects yet. Name your current drawing above and click Save As to keep it.
            </div>
          ) : (
            <div className="space-y-1.5">
              {sorted.map(p => {
                const isCurrent = p.id === currentProjectId;
                return (
                  <div key={p.id}
                       className={`flex items-center gap-3 px-3 py-2.5 rounded-lg ring-1 transition-all ${
                         isCurrent ? "bg-[#ECF8FA] ring-[#9FE1EC]" : "bg-white ring-slate-200 hover:ring-slate-300"
                       }`}>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate flex items-center gap-2">
                        {p.name}
                        {isCurrent && <span className="text-[8px] uppercase tracking-wider text-[#22808F] bg-[#D8F0F4] px-1.5 py-0.5 rounded-full">Open</span>}
                      </div>
                      <div className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                        <Clock size={9}/> {fmtDate(p.updatedAt)}
                      </div>
                    </div>
                    {confirmDelete === p.id ? (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] text-slate-500">Delete?</span>
                        <button onClick={() => { onDelete(p.id); setConfirmDelete(null); }}
                          className="px-2 py-1 bg-red-500 text-white rounded text-[9px] uppercase tracking-wider hover:bg-red-600">Yes</button>
                        <button onClick={() => setConfirmDelete(null)}
                          className="px-2 py-1 bg-slate-100 text-slate-600 rounded text-[9px] uppercase tracking-wider hover:bg-slate-200">No</button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button onClick={() => onOpen(p.id)}
                          className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md text-[10px] uppercase tracking-wider font-medium">
                          Open
                        </button>
                        <button onClick={() => setConfirmDelete(p.id)}
                          title="Delete"
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md">
                          <Trash2 size={13}/>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-6 py-3 border-t border-slate-200 text-[10px] text-slate-400">
          Projects are saved in this browser. Use <span className="text-slate-600">JSON</span> export for a portable backup.
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * BILL OF QUANTITIES (modal) — auto-counted schedule of placed symbols
 * ========================================================================= */

/* ============================================================================
 * PRESETS & PRICING — the full page (app/presets, from the dashboard) where
 * the account's starting items, specs, prices and VAT are edited. Saved in the
 * account's settings (boqTemplate, boqPrefs), as before. A new drawing keeps a
 * copy as they are when it's started (lib/boqTemplate.js presetsSnapshot).
 * ========================================================================= */
// onClose({ changed, saved }): changed -- anything was changed this time;
// saved -- resolves to { ok, error } once what was typed is kept.
export function BoqTemplateEditor({ saved, savedPrefs, onSave, onClose }) {
  const [tpl, setTpl] = useState(() => templateForEditing(saved));
  const [vatOn, setVatOn] = useState(savedPrefs?.vatOn !== false);
  // Family lines opened up (their prices for each version and their options).
  const [openRows, setOpenRows] = useState(() => new Set());
  // The same sections as the quote (lib/quoteSections.js), each foldable;
  // the ones with no lines yet start folded.
  const [foldedPresets, setFoldedPresets] = useState(() => new Set(tpl.filter((sec) => !(sec.items || []).length).map((sec) => sec.key)));
  const togglePresetSection = (key) => setFoldedPresets((f) => { const n = new Set(f); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  const toggleRow = (id) => setOpenRows((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState(false);

  // Saved as it's typed: a moment after the last change, and at once however
  // the box closes (X, Close, a click outside) or the page goes. It goes to
  // this device first and up to the account from there (lib/device/account),
  // so nothing typed is dropped, and the line at the bottom says where it is.
  //   save: "saved" (nothing new typed), "editing", "saving", "failed"
  const [save, setSave] = useState("saved");
  const [saveError, setSaveError] = useState(null);
  const [upload, setUpload] = useState({ state: "saved", error: null });
  useEffect(() => watchSettingsUpload(setUpload), []);
  const latest = useRef({ tpl, vatOn });
  latest.current = { tpl, vatOn };
  // What's stored, to tell a real change from none (typed and put back, or
  // React running the effect twice).
  const snap = (t, v) => JSON.stringify([templateForSaving(t), v]);
  const stored = useRef(null);
  if (stored.current === null) stored.current = snap(tpl, vatOn);
  const dirty = useRef(false), timer = useRef(null);
  const changed = useRef(false), lastError = useRef(null);
  const saveNow = () => {
    clearTimeout(timer.current); timer.current = null;
    if (!dirty.current) return Promise.resolve(true);
    dirty.current = false;
    setSave("saving");
    const { tpl: t, vatOn: v } = latest.current;
    return Promise.resolve()
      .then(() => onSave(templateForSaving(t), { ...(savedPrefs || {}), vatOn: v }))
      .then(() => { stored.current = snap(t, v); lastError.current = null; if (!dirty.current) setSave("saved"); setSaveError(null); return true; },
        (e) => { dirty.current = true; lastError.current = e?.message || String(e); setSave("failed"); setSaveError(lastError.current); return false; });
  };
  const saveRef = useRef(saveNow);
  saveRef.current = saveNow;
  useEffect(() => {
    if (snap(tpl, vatOn) === stored.current) { dirty.current = false; clearTimeout(timer.current); setSave((v) => (v === "editing" ? "saved" : v)); return; }
    dirty.current = true;
    changed.current = true;
    setSave("editing");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => saveRef.current(), 600);
  }, [tpl, vatOn]);
  // Closed with the quote window, or the page going: whatever's typed goes now.
  useEffect(() => {
    const leaving = (e) => {
      if (!dirty.current) return;
      saveRef.current();
      if (e.type === "beforeunload") { e.preventDefault(); e.returnValue = ""; }
    };
    window.addEventListener("beforeunload", leaving);
    window.addEventListener("pagehide", leaving);
    return () => {
      window.removeEventListener("beforeunload", leaving);
      window.removeEventListener("pagehide", leaving);
      if (dirty.current) saveRef.current();
    };
  }, []);
  const close = () => {
    const done = saveNow().then((ok) => ({ ok, error: lastError.current }));
    onClose({ changed: changed.current, saved: done });
  };
  const status = save === "failed"
    ? { tone: "red", text: "Couldn't save", detail: `Not saved: ${saveError || "unknown error"}. Your changes are still here. Press Save presets to try again.` }
    : save === "editing" || save === "saving" ? { tone: "amber", text: "Saving…", detail: "Saving your changes." }
    : upload.state === "failed" ? { tone: "red", text: "Not uploaded", detail: `Saved on this device, but your account wouldn't take it${upload.error ? ` (${upload.error})` : ""}. Plotwire keeps trying.` }
    : upload.state === "waiting" ? { tone: "amber", text: "Saved on this device, will upload when signal returns", detail: "Saved on this device. It uploads by itself when there's signal." }
    : upload.state === "uploading" ? { tone: "amber", text: "Saved on this device, uploading…", detail: "Saved on this device, and going up to your account now." }
    : { tone: "green", text: "Saved", detail: "Saved to your account." };

  const setItem = (si, id, f, v) => setTpl(t => t.map((sec, i) => i !== si ? sec : ({ ...sec, items: sec.items.map(it => it.id === id ? { ...it, [f]: v } : it) })));
  // A family with one type (downlights) is priced on its line; the rest by
  // type, inside. The line says how many of its types have a price.
  const oneType = (it) => { const def = FAMILIES[it.family]; return def && !def.computed && def.types.length === 1 ? def.types[0].key : null; };
  const presetPriced = (it) => {
    const def = FAMILIES[it.family];
    const n = Object.values(it.prices || {}).filter((v) => parseNum(v).value > 0).length;
    if (!def) return "";
    if (def.computed) return n ? `${n} box type${n === 1 ? "" : "s"} priced` : "Prices by box type";
    if (def.types.length === 1) return "One price for every type";
    return n ? `${n} of ${def.types.length} types priced` : `Prices for ${def.types.length} types`;
  };
  const patchItem = (si, id, patch) => setTpl(t => t.map((sec, i) => i !== si ? sec : ({ ...sec, items: sec.items.map(it => it.id === id ? { ...it, ...patch } : it) })));
  const addItem = (si) => setTpl(t => t.map((sec, i) => i !== si ? sec : ({ ...sec, items: [...sec.items, newTemplateItem()] })));
  const removeItem = (si, id) => setTpl(t => t.map((sec, i) => i !== si ? sec : ({ ...sec, items: sec.items.filter(it => it.id !== id) })));
  const setTitle = (si, v) => setTpl(t => t.map((sec, i) => i !== si ? sec : ({ ...sec, title: v })));

  // Save now (also the way to try again after a failure).
  const doSave = async () => {
    setBusy(true);
    dirty.current = true;
    const ok = await saveNow();
    setBusy(false);
    if (ok) { setFlash(true); setTimeout(() => setFlash(false), 1800); }
  };

  const cell = "w-full bg-transparent outline-none rounded-md px-2 py-1.5 focus:bg-pw-teal-soft focus:ring-1 focus:ring-[#3FB7C9]/40";

  // The Presets page's content (app/presets): it sits in the app's frame with
  // the rail (components/PresetsPage.jsx, components/shell/AppFrame.jsx), so
  // it starts with the standard page header and uses the app's colours
  // (pw-..., light and dark). Not a box over a drawing: presets are set here,
  // and a drawing's quote only ever changes its own prices. Leaving by the
  // rail saves whatever's typed (the effect above, on the way out).
  return (
    <div className="font-pw text-pw-ink">
      <section className="pw-hero">
        <div className="pw-hero-glow" />
        <div className="pw-hero-inner">
          <div>
            <div className="pw-eyebrow">Presets &amp; pricing</div>
            <h1>Your starting items, specs &amp; prices</h1>
            <p>What every new drawing&rsquo;s quote starts with. Changes save as you type.</p>
          </div>
          <div className="pw-hero-actions"><StatusPill tone={status.tone} text={status.text} title={status.detail} size="sm" /></div>
        </div>
      </section>
      <div role="note" className="flex items-start gap-3 rounded-2xl ring-1 ring-[var(--pw-teal-soft-line)] bg-pw-teal-soft px-4 py-3 text-[14px] leading-snug text-pw-ink">
        <Info size={20} className="mt-px shrink-0 text-[var(--teal-700)] dark:text-pw-teal" aria-hidden="true"/>
        <span><b>These are the starting point for every new drawing.</b> A new drawing keeps the presets it was started with, and changing them here never changes a quote you’ve already started. Inside a drawing you can still change any price on its quote, for that job only.</span>
      </div>
      <p className="mt-3 text-[13px] leading-relaxed text-pw-ink-2">
        Items marked <b>auto</b> take their quantity from the drawing. A <b>unit rate</b> is your selling price for one, before VAT; leave it blank for none. Changes save as you type.
      </p>
      <p className="mt-2 text-[13px] leading-relaxed text-pw-ink-2">
        Lines with an <b>arrow</b> are one line per product (for example, every exit sign, whatever its arrow). Open one to set a price for each type, and for a type in another finish if you want.
      </p>
      {tpl.map((sec, si) => {
        const shut = foldedPresets.has(sec.key);
        return (
        <section key={sec.key || si} data-section={sec.key} className={`${si === 0 ? "mt-5" : "mt-3"} bg-pw-surface rounded-2xl ring-1 ring-pw-line px-4 sm:px-5 py-3`}>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => togglePresetSection(sec.key)} aria-expanded={!shut} data-section-toggle
              aria-label={shut ? `Open ${sec.title}` : `Fold ${sec.title}`}
              className="w-9 h-9 shrink-0 grid place-items-center rounded-md text-[var(--teal-700)] dark:text-pw-teal hover:bg-pw-teal-soft">
              <ChevronDown size={18} className={`transition-transform ${shut ? "-rotate-90" : ""}`} aria-hidden="true"/>
            </button>
            <input value={sec.title} onChange={(e) => setTitle(si, e.target.value)} aria-label="Section name"
              className="flex-1 min-w-0 text-[17px] font-bold font-pw-head text-pw-ink bg-transparent outline-none focus:bg-pw-teal-soft rounded-md px-1.5 py-1"/>
            {shut && <span className="shrink-0 text-[13px] text-pw-muted">{(sec.items || []).length ? `${sec.items.length} line${sec.items.length === 1 ? "" : "s"}` : "No lines yet"}</span>}
          </div>
          {!shut && (<>
          <div className="overflow-x-auto mt-1">
            <table className="w-full min-w-[560px] border-collapse">
              <thead>
                <tr className="text-left text-pw-muted uppercase tracking-wider text-[11px] border-b border-pw-line">
                  <th className="py-2 w-8">#</th><th className="py-2 pr-2">Item</th><th className="py-2 pr-2">Specification / notes</th>
                  <th className="py-2 w-14 text-center">Qty</th><th className="py-2 w-[120px] pr-1 text-right">Unit rate</th><th className="w-9"></th>
                </tr>
              </thead>
              <tbody>
                {sec.items.map((it, ii) => it.family ? (
                  <React.Fragment key={it.id}>
                    <tr data-family={it.family} className="group border-b border-pw-line-2">
                      <td className="py-1 text-pw-muted tabular-nums text-[13px]">{ii + 1}</td>
                      <td className="py-1 pr-1">
                        <div className="flex items-center gap-1">
                          <button type="button" onClick={() => toggleRow(it.id)} aria-expanded={openRows.has(it.id)} data-family-toggle
                            aria-label={openRows.has(it.id) ? `Close ${it.item}` : `Open ${it.item}: a price for each type`}
                            className="w-8 h-8 shrink-0 grid place-items-center rounded-md text-[var(--teal-700)] dark:text-pw-teal hover:bg-pw-teal-soft">
                            <ChevronDown size={16} className={`transition-transform ${openRows.has(it.id) ? "" : "-rotate-90"}`} aria-hidden="true"/>
                          </button>
                          <input value={it.item} onChange={(e) => setItem(si, it.id, "item", e.target.value)} className={`${cell} text-[14px] font-medium text-pw-ink`} placeholder="Item"/>
                        </div>
                      </td>
                      <td className="py-1 pr-1">
                        <button type="button" onClick={() => toggleRow(it.id)} className="px-2 py-1.5 text-left text-[13px] text-pw-muted hover:text-[var(--teal-700)] dark:hover:text-pw-teal">
                          {presetPriced(it)}
                        </button>
                      </td>
                      <td className="py-1 text-center"><span title="Quantity auto-fills from the drawing, with a breakdown of each version" className="text-[10px] uppercase tracking-wider text-[var(--teal-700)] dark:text-pw-teal bg-[#3FB7C9]/15 rounded px-1.5 py-0.5">auto</span></td>
                      <td className="py-1 pr-1">
                        {oneType(it) ? (
                          <div className="flex items-center gap-1">
                            <span className="text-[13px] text-pw-muted">£</span>
                            <NumField value={(it.prices || {})[oneType(it)] ?? ""} keepBlank onChange={(v) => patchItem(si, it.id, { prices: { ...(it.prices || {}), [oneType(it)]: v } })} aria-label={`Unit rate for ${it.item || "this line"}`}
                              title="Your selling price for one, before VAT. Blank for none."
                              className={`${cell} text-[14px] text-right tabular-nums text-pw-ink${parseNum((it.prices || {})[oneType(it)]).bad ? " ring-1 ring-amber-400 bg-amber-50 dark:bg-amber-900/30" : ""}`} placeholder="—"/>
                          </div>
                        ) : (
                          <button type="button" onClick={() => toggleRow(it.id)} className="w-full text-right px-2 py-1.5 text-[12px] font-semibold text-[var(--teal-700)] dark:text-pw-teal hover:underline">By type</button>
                        )}
                      </td>
                      <td className="py-1 text-center"><button onClick={() => removeItem(si, it.id)} aria-label="Delete line" className="p-1.5 opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100 text-pw-muted-2 hover:text-red-500"><X size={16}/></button></td>
                    </tr>
                    {openRows.has(it.id) && (
                      <tr className="border-b border-pw-line-2">
                        <td></td>
                        <td colSpan={5} className="pb-2 pr-1">
                          <FamilyPanel line={it} presets onChange={(patch) => patchItem(si, it.id, patch)} />
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ) : (
                  <tr key={it.id} className="group border-b border-pw-line-2">
                    <td className="py-1 text-pw-muted tabular-nums text-[13px]">{ii + 1}</td>
                    <td className="py-1 pr-1"><input value={it.item} onChange={(e) => setItem(si, it.id, "item", e.target.value)} className={`${cell} text-[14px] font-medium text-pw-ink`} placeholder="Item"/></td>
                    <td className="py-1 pr-1"><input value={it.spec} onChange={(e) => setItem(si, it.id, "spec", e.target.value)} className={`${cell} text-[13px] text-pw-ink-2`} placeholder="Spec / notes"/></td>
                    <td className="py-1 text-center">{it.sf ? <span title="Quantity auto-fills from the drawing" className="text-[10px] uppercase tracking-wider text-[var(--teal-700)] dark:text-pw-teal bg-[#3FB7C9]/15 rounded px-1.5 py-0.5">auto</span> : <span className="text-pw-muted-2 text-[12px]">—</span>}</td>
                    <td className="py-1 pr-1">
                      <div className="flex items-center gap-1">
                        <span className="text-[13px] text-pw-muted">£</span>
                        <NumField value={it.rate} keepBlank onChange={(v) => setItem(si, it.id, "rate", v)} aria-label={`Unit rate for ${it.item || "this line"}`}
                          title={parseNum(it.rate).bad ? "Not a number, so it won't be saved" : "Your selling price for one, before VAT. Blank for none."}
                          className={`${cell} text-[14px] text-right tabular-nums text-pw-ink${parseNum(it.rate).bad ? " ring-1 ring-amber-400 bg-amber-50 dark:bg-amber-900/30" : ""}`} placeholder="—"/>
                      </div>
                    </td>
                    <td className="py-1 text-center"><button onClick={() => removeItem(si, it.id)} aria-label="Delete line" className="p-1.5 opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100 text-pw-muted-2 hover:text-red-500"><X size={16}/></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button onClick={() => addItem(si)} className="mt-3 text-[13px] text-[var(--teal-700)] hover:text-[#08313a] dark:text-pw-teal dark:hover:text-white font-semibold flex items-center gap-1"><Plus size={16}/> Add item to {sec.title}</button>
          </>)}
        </section>
        );
      })}
      <div className="mt-5 mb-4 bg-pw-surface rounded-2xl ring-1 ring-pw-line px-4 sm:px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-[14px] text-pw-ink-2 cursor-pointer select-none">
          <input type="checkbox" checked={vatOn} onChange={(e) => setVatOn(e.target.checked)} className="w-5 h-5 accent-[var(--action)]"/>
          Charge VAT (20%) on new quotes
        </label>
        <div className="flex gap-2">
          <button onClick={close} className="pw-btn is-plain">Back to dashboard</button>
          <button onClick={doSave} disabled={busy} className={flash ? "pw-btn bg-emerald-500 text-white" : "pw-btn is-primary"}>
            {flash ? "Saved ✓" : busy ? "Saving…" : "Save presets"}
          </button>
        </div>
      </div>
    </div>
  );
}

// readOnly: a lapsed subscription's view -- nothing can be edited, but the
// materials list and client quote can still be chosen and downloaded.
// saveStatus: where the quote's save is ({ tone, text, detail, onClick?,
// action?, onAction? }, components/ElectricalPlanTool quoteStatus), shown by
// Close, so it's never left unsaid.
export function BillOfQuantities({ project, updateBoq, onClose, readOnly = false, saveStatus = null }) {
  const { boqTemplate, boqPrefs, saveBoqPrefs, companyBrand, access = {} } = useApp();
  const [customOpen, setCustomOpen] = useState(false);
  // Preview (components/QuotePreview.jsx): the document Download PDF makes,
  // on screen, beside the quote on a wide screen and instead of it on a
  // narrow one. Allowed in Try mode too; only the downloads are locked.
  const [previewOpen, setPreviewOpen] = useState(false);
  // Try mode: everything on screen works -- prices, totals, labour, VAT,
  // client fields, On-quote ticks, both outputs. Only the downloads (PDF and
  // CSV) are locked; they open the Subscribe prompt (components/TryMode.jsx).
  const outputsLocked = Boolean(access.isTry);
  const tryPrompt = useTryPrompt();
  const downloadsAllowed = () => {
    if (!outputsLocked) return true;
    tryPrompt.show(LOCKED.download);
    return false;
  };
  const meta = project.meta || {};
  // A started quote is the drawing's own: opened as it was saved. A drawing's
  // first quote is built from the Presets & pricing the drawing was started
  // with (its own copy, lib/boqTemplate.js quoteStartPresets), or, for a
  // drawing made before copies existed, the presets as they are now. Presets
  // are edited on the dashboard (app/presets), not in here: prices changed on
  // this quote are for this job only.
  const [boq, setBoqState] = useState(() => {
    const start = quoteStartPresets(project, boqTemplate, boqPrefs);
    const base = project.boq
      ? addMissingLabour(project.boq, boqTemplate)
      : buildInitialBoq(project, SYMBOL_META, findSymbol, start.template, start.prefs);
    return reconcileBoq(base, project, SYMBOL_META, findSymbol);
  });
  // Every change re-works the family lines of a grouped quote (their counts,
  // breakdown, prices and totals: lib/quoteFamilies.js). A quote in the old
  // layout goes through untouched.
  const setBoq = (next) => setBoqState((b) => applyFamilies(typeof next === "function" ? next(b) : next));
  const grouped = isGrouped(boq);
  // Family lines opened up (their breakdown, prices and dropdowns).
  const [openLines, setOpenLines] = useState(() => new Set());
  const toggleLine = (id) => setOpenLines((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  // Switch to grouped quote: the preview shown before anything changes.
  const [switchView, setSwitchView] = useState(null);
  // Grouped quotes are in sections (lib/quoteSections.js), each foldable. A
  // section with nothing to fill in -- only lines counted from the drawing,
  // none drawn -- isn't shown; one with nothing quoted yet starts folded.
  const [folded, setFolded] = useState(() => foldedAtStart(boq));
  const toggleSection = (key) => setFolded((f) => { const n = new Set(f); if (n.has(key)) n.delete(key); else n.add(key); return n; });

  // Persist edits to the project (saved with the project on Save).
  useEffect(() => { updateBoq?.(boq); /* eslint-disable-next-line */ }, [boq]);

  const gbp = (n) => "\u00A3" + (Number(n) || 0).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  // Same arithmetic as the PDF and CSV (lib/boqOutputs.js).
  const lineTotal = boqLineTotal;
  const subtotal = sectionTotal;
  const { net: projectTotal, vatOn, vat } = boqTotals(boq);

  // Which output the Download buttons produce, and its options. Saved on the
  // BOQ so they come back with the drawing.
  const outSet = outputSettings(boq);
  const setOutput = (output) => setBoq(b => ({ ...b, output }));
  const setSkipEmpty = (skipEmpty) => setBoq(b => ({ ...b, materials: { ...(b.materials || {}), skipEmpty } }));
  const badLines = badNumberLines(boq);
  // Valid until (typed or default) already in the past, else null.
  const expiredOn = expiredValidUntil(boq.meta);
  // An expired quote is never downloaded without saying so.
  const okToExport = () => doc.kind !== "quote" || !expiredOn
    || window.confirm(`This quote expired on ${fmtDate(expiredOn)}, and that date will be printed on it. Download anyway?\n\nTo fix it, update Date issued or Valid until.`);
  const badCell = (v) => parseNum(v).bad ? " ring-1 ring-amber-400 bg-amber-50" : "";
  const badTitle = (v) => parseNum(v).bad ? "Not a number, so this counts as 0" : undefined;
  // What the client sees (lib/boqOutputs QUOTE_SHOW): saved with this quote, and
  // remembered for the user's next new quote. A preset just sets the ticks.
  const applyShow = (show) => {
    const detail = presetFor(show) || "custom";
    setBoq(b => ({ ...b, quote: { ...(b.quote || {}), detail, show } }));
    saveBoqPrefs?.({ quote: { detail, show } });
  };
  const setDetail = (detail) => applyShow({ ...PRESET_SHOW[detail] });
  const hiddenCount = boq.sections.reduce((n, sec) => n + sec.items.filter(it => !shownOnQuote(it) && hasQty(it)).length, 0);
  // Header branding from Business information: the company logo (data-URI,
  // same cached copy the title block uses) and the contact lines under the
  // name. Both are simply absent when the profile has none.
  const brandDetails = companyBrand?.details || [];
  const brandName = brandDetails.find(d => d.label === "Company")?.value || "";
  const docOpts = {
    projectName: meta.projectName || "",
    company: meta.company || boq.meta.preparedBy || brandName,
    logo: companyBrand?.logo || null,
    companyLines: brandDetails.filter(d => ["Address", "Tel", "Email", "Web"].includes(d.label))
      .map(d => (d.label === "Address" ? d.value : `${d.label} ${d.value}`)),
  };
  // Materials list keeps the Plotwire estimate notice; the client quote uses
  // its own neutral wording (see quoteDoc).
  const doc = outSet.output === "quote"
    ? quoteDoc(boq, docOpts)
    : materialsDoc(boq, { ...docOpts, notice: BOQ_ESTIMATE_NOTICE });

  const setMeta = (f, v) => setBoq(b => ({ ...b, meta: { ...b.meta, [f]: v } }));
  // A quantity typed on a drawing-linked line is marked qtyManual so reopening
  // the BOQ keeps it; clearing the field hands the line back to the drawing.
  const setItem = (si, id, f, v) => setBoq(b => ({ ...b, sections: b.sections.map((sec, i) => i !== si ? sec : ({ ...sec, items: sec.items.map(it => {
    if (it.id !== id) return it;
    const next = { ...it, [f]: v };
    if (f === "qty" && isDrawingLinked(it, isGrouped(b))) next.qtyManual = String(v).trim() !== "";
    return next;
  }) })) }));
  // A family line's picks, prices, typed counts or note (FamilyPanel).
  const setFamily = (si, id, patch) => setBoq(b => ({ ...b, sections: b.sections.map((sec, i) => i !== si ? sec : ({ ...sec, items: sec.items.map(it => (it.id === id ? { ...it, ...patch } : it)) })) }));
  const addItem = (si) => setBoq(b => ({ ...b, sections: b.sections.map((sec, i) => i !== si ? sec : ({ ...sec, items: [...sec.items, newBoqItem()] })) }));
  // Deleting an auto-added line remembers its symbol so it doesn't come back
  // on the next open ("Reset to presets" clears the list). Deleting a family
  // line does the same for its symbols, so they don't come back as lines of
  // their own.
  const removeItem = (si, id) => setBoq(b => {
    const gone = b.sections[si]?.items.find(it => it.id === id);
    const dismissed = gone?.fromDrawing && gone.symbolId
      ? [...new Set([...(b.dismissed || []), lineKey(gone)])]
      : gone?.family ? [...new Set([...(b.dismissed || []), ...familySymbols(gone.family)])] : b.dismissed;
    return { ...b, dismissed, sections: b.sections.map((sec, i) => i !== si ? sec : ({ ...sec, items: sec.items.filter(it => it.id !== id) })) };
  });
  const setSectionTitle = (si, v) => setBoq(b => ({ ...b, sections: b.sections.map((sec, i) => i !== si ? sec : ({ ...sec, title: v })) }));
  const setNote = (i, v) => setBoq(b => ({ ...b, notes: b.notes.map((n, idx) => idx === i ? v : n) }));
  const addNote = () => setBoq(b => ({ ...b, notes: [...b.notes, ""] }));
  const removeNote = (i) => setBoq(b => ({ ...b, notes: b.notes.filter((_, idx) => idx !== i) }));
  // Notes for the client (lib/boqOutputs.js): plain text, one note per line,
  // printed on the client quote above the totals. A chip adds its line.
  const clientNotes = boq.clientNotes || "";
  const clientNoteSet = new Set(clientNoteLines(clientNotes));
  const setClientNotes = (v) => setBoq(b => ({ ...b, clientNotes: v }));
  const addClientNote = (line) => setBoq(b => ({ ...b, clientNotes: addNoteLine(b.clientNotes, line) }));
  // Opening already re-counts the drawing; Refresh also replaces quantities
  // typed over drawing-linked lines, so it asks first when there are any.
  const refresh = () => {
    if (hasTypedDrawingQtys(boq) && !window.confirm("Replace the quantities you've typed on drawing-linked lines with the counts from the drawing?")) return;
    setBoq(b => reconcileBoq(b, project, SYMBOL_META, findSymbol, { overrideTyped: true }));
  };
  const resetToTemplate = () => {
    if (!window.confirm("Rebuild this quote from your current Presets & pricing (on the dashboard) and the current drawing? Quantities re-pull from the drawing, and every price goes back to your preset price (blank where a preset line has none). Only this job's quote changes."
      + (grouped ? "" : "\n\nIt's rebuilt in the new grouped layout: one line per product, with dropdowns."))) return;
    setBoq(buildInitialBoq(project, SYMBOL_META, findSymbol, boqTemplate, boqPrefs));
  };
  // Switch to grouped quote (an old-layout quote only): work out the grouped
  // version and what changes, and show it. Nothing is saved until Switch.
  const openSwitch = () => {
    const next = groupBoq(boq, project, SYMBOL_META, findSymbol, boqPrefs);
    setSwitchView({ next, changes: groupingChanges(boq, next), output: outSet.output === "quote" ? "quote" : "materials" });
  };
  const confirmSwitch = () => {
    if (!switchView) return;
    setFolded(foldedAtStart(switchView.next));
    setBoq(switchView.next);
    setSwitchView(null);
  };
  // Back to the old layout: exactly the quote as it was before switching.
  const switchBack = () => {
    if (!boq.prevLayout) return;
    if (!window.confirm("Go back to this quote as it was before you switched to the grouped layout? Anything changed since switching is lost.")) return;
    setBoq(boq.prevLayout);
  };

  const printRef = useRef(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const fileBase = () => (meta.projectName || "plan").replace(/[^a-z0-9-_]+/gi, "_");

  const downloadPDF = async () => {
    if (!downloadsAllowed()) return; // Try mode: locked output
    if (!printRef.current || !okToExport()) return;
    setPdfBusy(true);
    try {
      const [{ default: jsPDF }, h2cMod] = await Promise.all([import("jspdf"), import("html2canvas")]);
      const html2canvas = h2cMod.default;
      const pages = printRef.current.querySelectorAll(".boq-page");
      if (!pages.length) { setPdfBusy(false); return; }
      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      const W = pdf.internal.pageSize.getWidth();
      const Hpt = pdf.internal.pageSize.getHeight();
      for (let i = 0; i < pages.length; i++) {
        const canvas = await html2canvas(pages[i], { scale: 2, backgroundColor: "#ffffff", useCORS: true, logging: false, windowWidth: 794 });
        const img = canvas.toDataURL("image/jpeg", 0.95);
        if (i > 0) pdf.addPage();
        pdf.addImage(img, "JPEG", 0, 0, W, Hpt);
      }
      pdf.save(`${fileBase()}_${doc.fileSuffix}.pdf`);
    } catch (e) {
      // The PDF maker's code not on this device yet, and no signal.
      alert(isMissingCode(e) ? NEEDS_SIGNAL_ALERT : "PDF export failed: " + (e?.message || e));
    } finally {
      setPdfBusy(false);
    }
  };

  const downloadCSV = () => {
    if (!downloadsAllowed()) return; // Try mode: locked output
    if (!okToExport()) return;
    const blob = new Blob([docToCsv(doc)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${fileBase()}_${doc.fileSuffix}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const cell = "w-full bg-transparent outline-none rounded px-1.5 py-1 focus:bg-pw-teal-soft focus:ring-1 focus:ring-[#3FB7C9]/40";

  // Called as a function, not used as <MetaField/>: a component defined inside
  // render is a new type every keystroke, so React would remount the input.
  // date: a date box, shown in the device's own format (dd/mm/yyyy in the UK)
  // with a picker, stored as YYYY-MM-DD. `fallback` is shown while the field
  // is empty (e.g. the 30-day default). Text that isn't a date -- typed into
  // an older BOQ -- keeps a plain text box so it isn't hidden.
  const metaField = ({ label, field, strong, placeholder, warning, date, fallback, hint }) => {
    const raw = boq.meta[field] || "";
    const asDate = date && (raw === "" || /^\d{4}-\d{2}-\d{2}$/.test(raw));
    return (
      <div key={field} className="border-b border-pw-line-2 py-1.5">
        <div className="flex items-center gap-2">
          <div className="text-[9px] uppercase tracking-wider text-pw-muted w-28 shrink-0">{label}</div>
          <input type={asDate ? "date" : "text"} value={asDate ? (raw || fallback || "") : raw}
            onChange={(e) => setMeta(field, e.target.value)}
            placeholder={placeholder || "—"}
            className={`${cell} text-[12px] ${strong ? "font-semibold text-pw-ink" : "text-pw-ink-2"}${warning ? " ring-1 ring-amber-400 bg-amber-50" : ""}`}/>
          {hint && !raw && <span className="text-[10px] text-pw-muted whitespace-nowrap shrink-0">{hint}</span>}
        </div>
        {warning && <div role="alert" className="ml-[120px] mt-1 text-[11px] font-medium text-amber-800">{warning}</div>}
      </div>
    );
  };
  const defaultValidUntil = addDaysIso(boq.meta.dateIssued, QUOTE_VALID_DAYS);

  // A family line (grouped quotes): its name, its breakdown as the
  // specification (the arrow opens it: what's counted, prices, dropdowns), its
  // quantity from the drawing, its one price and its total. Called as a
  // function, like metaField, so its inputs keep their focus.
  const familyRow = (it, ii, si) => {
    const open = openLines.has(it.id);
    const typed = it.family === "backbox" && Object.values(it.boxEdits || {}).some((e) => String(e?.qty ?? "").trim() !== "");
    // One row only (one type in one finish, or one box type): its price can be
    // typed right here on the closed line.
    const one = onlyPart(it, boq.counts);
    const oneValue = !one ? "" : one.box ? ((it.prices || {})[one.box] ?? "") : priceValue(it, one.t, one.part);
    const onePatch = (v) => (one.box ? { prices: { ...(it.prices || {}), [one.box]: v } } : pricePatch(it, one.t, one.part, v));
    return (
      <React.Fragment key={it.id}>
        <tr data-family={it.family} className={`group border-b border-pw-line-2 ${it.hideOnQuote ? "bg-pw-paper" : ""}`}>
          <td className="py-0.5 text-pw-muted tabular-nums text-[11px] align-middle">{ii + 1}</td>
          <td className="py-0.5 pr-1"><input value={it.item} onChange={(e) => setItem(si, it.id, "item", e.target.value)} className={`${cell} text-[12px] font-medium text-pw-ink`} placeholder="Item"/></td>
          <td className="py-0.5 pr-1">
            <button type="button" onClick={() => toggleLine(it.id)} aria-expanded={open} data-family-toggle
              title={open ? "Close this line" : "Open this line: each type drawn, its range, description and price"}
              className="w-full flex items-start gap-1 text-left rounded px-1 py-1 text-[11px] text-pw-muted hover:bg-pw-teal-soft">
              <ChevronDown size={13} className={`mt-px shrink-0 text-[#22808F] dark:text-pw-teal transition-transform ${open ? "" : "-rotate-90"}`} aria-hidden="true"/>
              <span className="min-w-0">{it.spec || "Nothing drawn yet"}</span>
            </button>
          </td>
          <td className={`py-0.5 pr-2.5 text-right tabular-nums text-[12px] text-pw-ink ${typed ? "italic" : ""}`}
            title={typed ? "Includes a count typed for this quote (open the line to see it)" : "Counted from the drawing"}>
            {it.qty === "" || it.qty == null ? "—" : it.qty}
          </td>
          <td className="py-0.5 pr-1">
            {one ? (
              <div className="flex items-center justify-end gap-0.5">
                <span className="text-pw-muted text-[11px]">£</span>
                <NumField value={oneValue} onChange={(v) => setFamily(si, it.id, onePatch(v))} keepBlank title={badTitle(oneValue) || "Price each"}
                  className={`${cell} text-[12px] text-right tabular-nums${badCell(oneValue)}`} placeholder={!one.box && one.part.rate ? one.part.rate.toFixed(2) : "0.00"}/>
              </div>
            ) : (
              <button type="button" onClick={() => toggleLine(it.id)} title={it.qty ? "A price for each type: open the line" : "Nothing drawn yet"}
                className="w-full text-right px-1.5 py-1 text-[12px] tabular-nums text-pw-ink-2 hover:text-[#22808F] dark:hover:text-pw-teal">
                {it.qty ? (it.unit != null ? gbp(it.unit) : <span className="text-[11px] text-pw-muted">by type</span>) : "—"}
              </button>
            )}
          </td>
          <td className="py-0.5 text-right tabular-nums text-[12px] font-semibold text-pw-ink pr-1">{lineTotal(it) ? gbp(lineTotal(it)) : "—"}</td>
          <td className="py-0.5 text-center">
            <input type="checkbox" checked={shownOnQuote(it)} onChange={(e) => setItem(si, it.id, "hideOnQuote", !e.target.checked)}
              title={shownOnQuote(it) ? "Shown on the client quote" : "Hidden from the client quote (still counts in the totals)"}
              aria-label="Show on client quote" className="accent-[var(--action)] w-3.5 h-3.5 cursor-pointer"/>
          </td>
          <td className="py-0.5 text-center">
            <button onClick={() => removeItem(si, it.id)} aria-label="Delete line" className="opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100 text-pw-muted-2 hover:text-red-500"><X size={12}/></button>
          </td>
        </tr>
        {open && (
          <tr className="border-b border-pw-line-2">
            <td></td>
            <td colSpan={7} className="pb-2 pr-1">
              <FamilyPanel line={it} boq={boq} onChange={(patch) => setFamily(si, it.id, patch)} />
            </td>
          </tr>
        )}
      </React.Fragment>
    );
  };

  return (
    // Read-only opens from the print preview (z 60), so it sits above it.
    <div className={`fixed inset-0 ${readOnly ? "z-[65]" : "z-50"} bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4`} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()}
        className={`bg-pw-surface rounded-2xl ring-1 ring-pw-line w-full ${previewOpen ? "max-w-[1440px]" : "max-w-5xl"} max-h-[92vh] flex flex-col shadow-2xl overflow-hidden`}>

        {/* Off-screen print layout captured for PDF export */}
        <div aria-hidden style={{ position: "absolute", left: -10000, top: 0, width: 794, pointerEvents: "none" }}>
          <div ref={printRef}>
            <BoqDocPages doc={doc} />
          </div>
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-6 h-14 bg-[#2C3E50] shrink-0">
          <div>
            <div className="text-[10px] tracking-[0.16em] uppercase text-pw-teal font-pw-mono">Quote</div>
            <div className="text-white font-semibold text-[15px] -mt-0.5" style={{ fontFamily: "var(--font-space-grotesk), sans-serif" }}>
              {boq.meta.development || meta.projectName || "Untitled Project"}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {readOnly ? (
              <span className="px-2.5 py-1 rounded-md text-[10px] uppercase tracking-wider font-semibold bg-amber-100 text-amber-900">View only</span>
            ) : (
              <span className="hidden sm:inline text-[11px] text-[#9fd8e2]" title="Your presets for new drawings are in Presets & pricing on the dashboard">
                Prices here are for this job only
              </span>
            )}
            <button onClick={onClose} aria-label="Close" className="text-pw-muted-2 hover:text-white"><X size={18}/></button>
          </div>
        </div>

        {readOnly && (
          <div className="px-6 py-2 bg-amber-50 border-b border-amber-200 text-[11.5px] text-amber-900 shrink-0">
            {access.paymentOverdue
              ? "Your last payment didn’t go through, so this quote is view-only until it’s paid. You can still download the materials list and client quote."
              : "Your subscription has ended, so this quote is view-only. You can still download the materials list and client quote."}
          </div>
        )}

        {/* disabled on a fieldset switches off every input, tick box and add/
            remove button inside it at once -- the read-only view. The fieldset
            sits INSIDE the scrolling area: as the flex child itself it could
            not shrink, so the BOQ stopped scrolling once taller than the window. */}
        <div className="flex-1 min-h-0 flex">
        <div className={`flex-1 min-w-0 overflow-y-auto px-6 py-5 text-pw-ink${previewOpen ? " hidden lg:block" : ""}`}>
        <fieldset disabled={readOnly} className="m-0 p-0 border-0 min-w-0">
          {/* A quote saved before product families: kept exactly as it was,
              with a way to switch (a preview first). */}
          {!grouped && !readOnly && (
            <div role="note" data-old-layout className="flex flex-wrap items-center gap-3 rounded-xl ring-1 ring-[var(--pw-teal-soft-line)] bg-pw-teal-soft px-4 py-3 mb-5">
              <span className="flex-1 min-w-[240px] text-[12.5px] leading-snug text-pw-ink">
                <b>This quote uses the old layout</b>: a line for each version of a product. New quotes group them, one line per product with dropdowns. Nothing changes here unless you switch.
              </span>
              <button type="button" onClick={openSwitch} data-switch-grouped className="pw-btn is-primary is-sm">Switch to grouped quote</button>
            </div>
          )}
          {/* Metadata grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 mb-4">
            {metaField({ label: "Development", field: "development", strong: true })}
            {metaField({ label: "Site address", field: "siteAddress" })}
            {metaField({ label: "Prepared by", field: "preparedBy", strong: true })}
            {metaField({ label: "Supplier", field: "supplier" })}
            {metaField({ label: "Drawing no.", field: "drawingNo" })}
            {metaField({ label: "Date issued", field: "dateIssued", date: true })}
            {metaField({ label: "Required on site", field: "requiredOnSite" })}
          </div>

          {/* Client details: used on the client quote only. */}
          <div className="text-[9px] uppercase tracking-wider text-[#22808F] dark:text-pw-teal font-semibold mb-1">Client (quote only)</div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 mb-5">
            {metaField({ label: "Client name", field: "clientName", strong: true })}
            {metaField({ label: "Client address", field: "clientAddress" })}
            {metaField({ label: "Quote reference", field: "quoteRef" })}
            {metaField({ label: "Valid until", field: "validUntil", date: true, fallback: defaultValidUntil, hint: "30 days after issue",
              warning: expiredOn ? `This quote has expired (${fmtDate(expiredOn)}) — update the dates.` : null })}
          </div>

          {/* Notes to supplier */}
          <div className="rounded-xl ring-1 ring-pw-line bg-pw-paper px-4 py-3 mb-6">
            <div className="text-[9px] uppercase tracking-wider text-[#22808F] dark:text-pw-teal font-semibold mb-2">Notes to supplier <span className="normal-case tracking-normal font-normal text-pw-muted">(materials list only)</span></div>
            {boq.notes.map((n, i) => (
              <div key={i} className="group flex items-start gap-2 mb-1">
                <span className="text-pw-muted text-[11px] mt-1.5">•</span>
                <input value={n} onChange={(e) => setNote(i, e.target.value)} className={`${cell} text-[11px] text-pw-ink-2`}/>
                <button onClick={() => removeNote(i)} aria-label="Delete note" className="opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100 text-pw-muted-2 hover:text-red-500 mt-1.5"><X size={12}/></button>
              </div>
            ))}
            <button onClick={addNote} className="text-[10px] text-pw-muted hover:text-[#22808F] mt-1 ml-4">+ Add note</button>
          </div>

          {/* A quote switched from the old layout: the way back. */}
          {grouped && boq.prevLayout && !readOnly && (
            <div data-switched className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl ring-1 ring-pw-line bg-pw-paper px-4 py-2 mb-6 text-[12px] text-pw-ink-2">
              <span>Switched from the old layout.</span>
              <button type="button" onClick={switchBack} data-switch-back className="font-semibold text-[#22808F] dark:text-pw-teal hover:underline">
                Back to the old layout
              </button>
            </div>
          )}

          {/* Sections. Grouped quotes: in order, each foldable, the ones with
              nothing to fill in not shown (see foldedAtStart). */}
          {boq.sections.map((sec, si) => {
            if (grouped && !sectionShown(sec)) return null;
            const shut = grouped && folded.has(sec.key);
            return (
            <div key={sec.key || si} className={grouped ? "mb-5" : "mb-7"} data-section={grouped ? sec.key : undefined}>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1 min-w-0">
                  {grouped && (
                    <button type="button" onClick={() => toggleSection(sec.key)} aria-expanded={!shut} data-section-toggle
                      aria-label={shut ? `Open ${sec.title}` : `Fold ${sec.title}`}
                      className="w-7 h-7 shrink-0 grid place-items-center rounded-md text-[#22808F] dark:text-pw-teal hover:bg-pw-teal-soft">
                      <ChevronDown size={15} className={`transition-transform ${shut ? "-rotate-90" : ""}`} aria-hidden="true"/>
                    </button>
                  )}
                  <input value={sec.title} onChange={(e) => setSectionTitle(si, e.target.value)}
                    className="min-w-0 text-[14px] font-bold text-pw-ink bg-transparent outline-none focus:bg-pw-teal-soft rounded px-1"/>
                  {shut && <span className="shrink-0 text-[11px] text-pw-muted">{sec.items.length} line{sec.items.length === 1 ? "" : "s"}</span>}
                </div>
                  <div className="text-right">
                    <div className="text-[8px] uppercase tracking-wider text-pw-muted">Subtotal</div>
                    <div className="text-[14px] font-bold text-[#22808F] dark:text-pw-teal tabular-nums">{gbp(subtotal(sec))}</div>
                  </div>
              </div>
              {!shut && (<>
              {sec.subtitle && <div className="text-[10px] text-pw-muted -mt-1 mb-1.5 px-1">{sec.subtitle}</div>}
              <table className={`w-full border-collapse${grouped ? " table-fixed min-w-[680px]" : ""}`}>
                {/* Grouped quotes: the same column widths in every section, so they line up. */}
                {grouped && (
                  <colgroup>
                    <col style={{ width: 24 }}/><col style={{ width: "28%" }}/><col/><col style={{ width: 56 }}/>
                    <col style={{ width: 96 }}/><col style={{ width: 96 }}/><col style={{ width: 48 }}/><col style={{ width: 24 }}/>
                  </colgroup>
                )}
                <thead>
                  <tr className="text-left text-pw-muted uppercase tracking-wider text-[8.5px] border-b border-pw-line">
                    <th className="py-1.5 w-6">#</th>
                    <th className="py-1.5 pr-2">Item</th>
                    <th className="py-1.5 pr-2">Specification / Notes</th>
                    <th className="py-1.5 pr-2 w-14 text-right">Qty</th>
                    <th className="py-1.5 pr-2 w-24 text-right">Unit Rate</th>
                    <th className="py-1.5 w-24 text-right">Total</th>
                    <th className="py-1.5 w-12 text-center" title="Show this line on the client quote. Hidden lines still count in the totals.">On quote</th>
                    <th className="w-6"></th>
                  </tr>
                </thead>
                <tbody>
                  {sec.items.map((it, ii) => it.family ? familyRow(it, ii, si) : (
                    <tr key={it.id} className={`group border-b border-pw-line-2 ${it.hideOnQuote ? "bg-pw-paper" : ""}`}>
                      <td className="py-0.5 text-pw-muted tabular-nums text-[11px] align-middle">{ii + 1}</td>
                      <td className="py-0.5 pr-1"><input value={it.item} onChange={(e) => setItem(si, it.id, "item", e.target.value)} className={`${cell} text-[12px] font-medium text-pw-ink`} placeholder="Item"/></td>
                      <td className="py-0.5 pr-1"><input value={it.spec} onChange={(e) => setItem(si, it.id, "spec", e.target.value)} className={`${cell} text-[11px] text-pw-muted`} placeholder="Spec / notes"/></td>
                      <td className="py-0.5 pr-1"><NumField value={it.qty} onChange={(v) => setItem(si, it.id, "qty", v)} keepBlank={isDrawingLinked(it, grouped)}
                        title={badTitle(it.qty) || (!isDrawingLinked(it, grouped) ? undefined : it.qtyManual ? "Typed quantity. Kept when the quote reopens; clear it to use the drawing count." : "Counted from the drawing")}
                        className={`${cell} text-[12px] text-right tabular-nums ${isDrawingLinked(it, grouped) && it.qtyManual ? "italic" : ""}${badCell(it.qty)}`} placeholder="—"/></td>
                      <td className="py-0.5 pr-1">
                        <div className="flex items-center justify-end gap-0.5">
                          <span className="text-pw-muted text-[11px]">£</span>
                          <NumField value={it.rate} onChange={(v) => setItem(si, it.id, "rate", v)} title={badTitle(it.rate)} className={`${cell} text-[12px] text-right tabular-nums${badCell(it.rate)}`} placeholder="0.00"/>
                        </div>
                      </td>
                      <td className="py-0.5 text-right tabular-nums text-[12px] font-semibold text-pw-ink pr-1">{lineTotal(it) ? gbp(lineTotal(it)) : "\u2014"}</td>
                      <td className="py-0.5 text-center">
                        <input type="checkbox" checked={shownOnQuote(it)} onChange={(e) => setItem(si, it.id, "hideOnQuote", !e.target.checked)}
                          title={shownOnQuote(it) ? "Shown on the client quote" : "Hidden from the client quote (still counts in the totals)"}
                          aria-label="Show on client quote" className="accent-[var(--action)] w-3.5 h-3.5 cursor-pointer"/>
                      </td>
                      <td className="py-0.5 text-center">
                        <button onClick={() => removeItem(si, it.id)} aria-label="Delete line" className="opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100 text-pw-muted-2 hover:text-red-500"><X size={12}/></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button onClick={() => addItem(si)} className="mt-2 text-[11px] text-[#22808F] dark:text-pw-teal hover:text-[#08313a] font-medium flex items-center gap-1">
                <Plus size={13}/> Add item to {sec.title}
              </button>
              </>)}
            </div>
            );
          })}

          {/* Grouped quotes: a line can still go in a section that isn't shown. */}
          {grouped && !readOnly && boq.sections.some((sec) => !sectionShown(sec)) && (
            <div className="mb-6 flex flex-wrap items-center gap-2 text-[11px] text-pw-muted" data-add-to-section>
              <Plus size={13} className="text-[#22808F] dark:text-pw-teal"/> Add a line to
              <select value="" onChange={(e) => { const si = boq.sections.findIndex((x) => x.key === e.target.value); if (si >= 0) { addItem(si); setFolded((f) => { const n = new Set(f); n.delete(e.target.value); return n; }); } }}
                aria-label="Add a line to another section"
                className="h-7 rounded-md bg-pw-surface ring-1 ring-pw-line px-1.5 text-[12px] text-pw-ink outline-none focus:ring-2 focus:ring-[#3FB7C9]/50">
                <option value="" disabled>another section&hellip;</option>
                {boq.sections.filter((x) => !sectionShown(x)).map((x) => <option key={x.key} value={x.key}>{x.title}</option>)}
              </select>
            </div>
          )}

          {/* Try mode: quantities only. Prices, totals, quotes and downloads
              unlock with a subscription. */}

          {/* Notes for the client: printed on the client quote, under "Notes",
              just above the totals (lib/boqOutputs.js quoteDoc). Empty: nothing
              printed. Each chip adds its line once; everything stays editable. */}
          <div className="rounded-xl ring-1 ring-pw-line bg-pw-paper px-4 py-3 mb-4" data-client-notes>
            <label htmlFor="quote-client-notes" className="block text-[9px] uppercase tracking-wider text-[#22808F] dark:text-pw-teal font-semibold mb-2">
              Notes for the client <span className="normal-case tracking-normal font-normal text-pw-muted">(client quote only, printed above the totals)</span>
            </label>
            <textarea id="quote-client-notes" value={clientNotes} onChange={(e) => setClientNotes(e.target.value)}
              rows={Math.min(10, Math.max(3, clientNotes.split(/\n/).length + 1))}
              placeholder="One note per line. Leave empty and nothing is printed."
              className="w-full resize-y rounded-lg bg-pw-surface ring-1 ring-pw-line px-3 py-2 text-[12px] leading-relaxed text-pw-ink-2 outline-none focus:ring-2 focus:ring-[#3FB7C9]/50"/>
            <div className="flex flex-wrap items-center gap-1.5 mt-2" role="group" aria-label="Add a common note">
              {CLIENT_NOTE_CHIPS.map((line) => {
                const added = clientNoteSet.has(line);
                return (
                  <button key={line} type="button" onClick={() => addClientNote(line)} disabled={added}
                    title={added ? "Already in the notes" : "Add this line to the notes"}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${added
                      ? "bg-pw-teal-soft text-[#22808F] dark:text-pw-teal ring-1 ring-[#3FB7C9]/40 cursor-default"
                      : "bg-[var(--action)] text-[color:var(--action-ink)] hover:bg-[var(--action-hover)]"}`}>
                    {added ? <Check size={12}/> : <Plus size={12}/>} {line}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Qty/Rate that isn't a number counts as zero -- say so. */}
          {badLines.length > 0 && (
            <div role="alert" className="rounded-lg ring-1 ring-amber-300 bg-amber-50 px-4 py-2.5 mb-3 text-[11.5px] text-amber-900">
              <b>{badLines.length} line{badLines.length === 1 ? " has" : "s have"} a Qty or Rate that isn&rsquo;t a number</b>, so {badLines.length === 1 ? "it counts" : "they count"} as &pound;0:{" "}
              {badLines.slice(0, 5).map(l => `${l.item || "(no name)"} (${l.section})`).join(", ")}{badLines.length > 5 ? ", \u2026" : ""}.
              {" "}A word like &ldquo;TBC&rdquo; is fine on the materials list.
            </div>
          )}

          {/* Totals */}
          <div className="rounded-xl ring-1 ring-pw-line bg-pw-paper px-5 py-4 mt-2">
            <div className="text-[9px] uppercase tracking-wider text-pw-muted font-semibold mb-2">Totals</div>
            {boq.sections.filter((sec) => !grouped || sectionQuoted(sec)).map((sec, i) => (
              <div key={i} className="flex justify-between border-b border-pw-line-2 py-1.5 text-[12px]">
                <span className="text-pw-ink-2">{sec.title}</span>
                <span className="tabular-nums font-medium">{gbp(subtotal(sec))}</span>
              </div>
            ))}
            <div className="flex items-end justify-between mt-3 pt-2 border-t-2 border-pw-ink">
              <div className="text-[13px] font-bold text-pw-ink">{vatOn ? "Total (ex VAT)" : "Total"}</div>
              <div className="text-[22px] font-bold text-pw-ink tabular-nums">{gbp(projectTotal)}</div>
            </div>
            <label className="flex items-center gap-1.5 mt-2 text-[11px] text-pw-ink-2 cursor-pointer select-none w-fit">
              <input type="checkbox" checked={vatOn} onChange={(e) => setBoq(b => ({ ...b, vatOn: e.target.checked }))} className="accent-[var(--action)]"/>
              Charge VAT ({boq.vatRate}%)
            </label>
            {vatOn && (
              <>
                <div className="flex justify-between py-1 text-[12px] mt-1">
                  <span className="text-pw-ink-2">VAT @ {boq.vatRate}%</span>
                  <span className="tabular-nums">{gbp(vat)}</span>
                </div>
                <div className="flex justify-between py-1 text-[12px] font-semibold">
                  <span className="text-pw-ink-2">Total inc. VAT</span>
                  <span className="tabular-nums">{gbp(projectTotal + vat)}</span>
                </div>
              </>
            )}
          </div>
          {/* Permanent, not dismissible: see BOQ_ESTIMATE_NOTICE in lib/legal.js. */}
          <p className="text-[11px] leading-snug text-pw-ink mt-3">{BOQ_ESTIMATE_NOTICE}</p>
          <div className="text-[10px] text-pw-muted mt-1">Unit rates are your selling prices. The materials list shows quantities only; the client quote shows prices.</div>
        </fieldset>
        </div>
        {previewOpen && (
          <QuotePreview doc={doc} output={outSet.output} onOutput={setOutput} onClose={() => setPreviewOpen(false)}
            className="w-full lg:w-[44%] lg:min-w-[420px] lg:border-l lg:border-pw-line" />
        )}
        </div>

        {/* Output: which document Download PDF / CSV produce, and its options. */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-6 py-2.5 border-t border-pw-line bg-pw-paper shrink-0 text-[11px] text-pw-ink-2">
          <div className="flex items-center gap-2">
            <span className="text-[9px] uppercase tracking-wider text-pw-muted font-semibold">Download</span>
            <div className="flex rounded-md ring-1 ring-pw-line overflow-hidden" role="radiogroup" aria-label="Output">
              {[["materials", "Materials list"], ["quote", "Client quote"]].map(([k, label]) => (
                <button key={k} role="radio" aria-checked={outSet.output === k} onClick={() => setOutput(k)}
                  className={`px-3 py-1.5 text-[11px] font-semibold ${outSet.output === k ? "bg-[var(--action)] text-[color:var(--action-ink)]" : "bg-pw-surface text-pw-ink-2 hover:bg-pw-paper"}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          {outSet.output === "materials" && (
            <>
              <label className="flex items-center gap-1.5 cursor-pointer select-none">
                <input type="checkbox" checked={outSet.skipEmpty} onChange={(e) => setSkipEmpty(e.target.checked)} className="accent-[var(--action)]"/>
                Skip lines with no quantity
              </label>
              <span className="text-pw-muted">No prices. Labour is left off.</span>
            </>
          )}
          {outSet.output === "quote" && (
            <>
              <div className="flex items-center gap-3" role="radiogroup" aria-label="Quote detail">
                {QUOTE_DETAILS.map(d => (
                  <label key={d.key} title={d.hint} className="flex items-center gap-1.5 cursor-pointer select-none">
                    <input type="radio" name="quote-detail" checked={outSet.detail === d.key} onChange={() => setDetail(d.key)} className="accent-[var(--action)]"/>
                    {d.label}
                  </label>
                ))}
              </div>
              <button type="button" onClick={() => setCustomOpen(o => !o)} aria-expanded={customOpen}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold ring-1 ${customOpen || outSet.detail === "custom" ? "bg-[var(--action)] text-[color:var(--action-ink)] ring-[var(--action)]" : "bg-pw-surface text-pw-ink-2 ring-pw-line hover:bg-pw-paper"}`}>
                Customise{outSet.detail === "custom" ? " (custom)" : ""}
              </button>
              {customOpen && (
                <div className="basis-full flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg bg-pw-surface ring-1 ring-pw-line px-3 py-2" role="group" aria-label="Show on the client quote">
                  <span className="text-[9px] uppercase tracking-wider text-pw-muted font-semibold">Client sees</span>
                  {QUOTE_SHOW.map(o => (
                    <label key={o.key} className="flex items-center gap-1.5 cursor-pointer select-none">
                      <input type="checkbox" checked={outSet.show[o.key]} onChange={(e) => applyShow({ ...outSet.show, [o.key]: e.target.checked })} className="accent-[var(--action)]"/>
                      {o.label}
                    </label>
                  ))}
                  <span className="text-pw-muted">The grand total is always shown.</span>
                </div>
              )}
              {expiredOn && (
                <span className="font-medium text-amber-800">Valid until {fmtDate(expiredOn)} has passed: update the dates.</span>
              )}
              {hiddenCount > 0 && outSet.show.total && (
                <span className="text-pw-muted">{hiddenCount} line{hiddenCount === 1 ? "" : "s"} hidden, included as &ldquo;Other materials &amp; sundries&rdquo;</span>
              )}
            </>
          )}
        </div>

        {/* Footer. Wraps on a phone, so Preview and the downloads stay in reach. */}
        <div className="flex flex-wrap items-center justify-between gap-y-2 px-6 py-3 border-t border-pw-line shrink-0">
          <div className={`flex gap-1 ${readOnly ? "invisible" : ""}`} aria-hidden={readOnly || undefined}>
            <button onClick={refresh} title="Re-count every drawing-linked quantity, replacing any you've typed"
              className="h-8 px-3 text-[12px] text-[#22808F] dark:text-pw-teal hover:bg-pw-teal-soft rounded-lg font-semibold flex items-center gap-1.5">
              <RotateCw size={12}/> Refresh from drawing
            </button>
            <button onClick={resetToTemplate} title="Rebuild this quote from your current Presets & pricing (on the dashboard). Only this job changes."
              className="h-8 px-3 text-[12px] text-pw-muted hover:text-[#22808F] dark:hover:text-pw-teal hover:bg-pw-teal-soft rounded-lg font-semibold">
              Reset to presets
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 ml-auto">
            {saveStatus && (
              <span className="flex items-center gap-1.5 min-w-0" data-quote-save={saveStatus.tone}>
                <StatusPill tone={saveStatus.tone} text={saveStatus.text} title={saveStatus.detail} size="sm" onClick={saveStatus.onClick || null} />
                {saveStatus.action && (
                  <button onClick={saveStatus.onAction} className="pw-btn is-primary is-sm">{saveStatus.action}</button>
                )}
              </span>
            )}
            <button onClick={onClose} className="pw-btn is-plain is-sm">Close</button>
            <button onClick={() => setPreviewOpen(o => !o)} aria-pressed={previewOpen} data-quote-preview-toggle
              title={previewOpen ? "Hide the preview" : "See exactly what Download PDF makes, without downloading"}
              className="pw-btn is-primary is-sm">
              {previewOpen ? <EyeOff size={12}/> : <Eye size={12}/>} {previewOpen ? "Hide preview" : "Preview"}
            </button>
            <button onClick={downloadCSV} className="pw-btn is-plain is-sm"><Download size={12}/> CSV</button>
            <button onClick={downloadPDF} disabled={pdfBusy} style={pdfBusy ? { opacity: 0.6, cursor: "wait" } : undefined}
              className="pw-btn is-primary is-sm">
              <Download size={12}/> {pdfBusy ? "Building…" : "Download PDF"}
            </button>
          </div>
        </div>
      </div>

      {/* Try mode: shown when a locked download is clicked. */}
      <TryPrompt open={Boolean(tryPrompt.prompt)} title={tryPrompt.prompt?.title} body={tryPrompt.prompt?.body}
        onSubscribe={() => { tryPrompt.hide(); access.openSubscribe?.(); }} onClose={tryPrompt.hide} />

      {switchView && (
        <SwitchToGrouped view={switchView} was={boq} docOpts={docOpts} gbp={gbp}
          onOutput={(output) => setSwitchView((v) => ({ ...v, output }))}
          onCancel={() => setSwitchView(null)} onConfirm={confirmSwitch} />
      )}

    </div>
  );
}

// Grouped quotes' sections on screen: shown when there's something in them
// to fill in or quoted -- a section of only lines counted from the drawing,
// none drawn, isn't (the client quote and materials list leave off empty
// sections too); folded at first when nothing in it is quoted yet.
const lineQuoted = (it) => hasQty(it) || boqLineTotal(it) !== 0;
const sectionQuoted = (sec) => sec.items.some(lineQuoted);
const sectionShown = (sec) => sec.items.some((it) => lineQuoted(it) || !isDrawingLinked(it, true));
const foldedAtStart = (boq) => new Set(isGrouped(boq) ? boq.sections.filter((sec) => !sectionQuoted(sec)).map((sec) => sec.key) : []);

// Switch to grouped quote: before anything changes, the grouped version of
// this quote (the same pages Download PDF would make), the totals before and
// after, and anything that changes (a price each, a typed quantity, the old
// back box lines). Keep the old layout leaves the quote exactly as it was.
function SwitchToGrouped({ view, was, docOpts, gbp, onOutput, onCancel, onConfirm }) {
  const { next, changes, output } = view;
  const before = boqTotals(was), after = boqTotals(next);
  const linesOf = (b) => b.sections.reduce((n, s) => n + s.items.filter((it) => hasQty(it)).length, 0);
  const doc = output === "quote" ? quoteDoc(next, docOpts) : materialsDoc(next, { ...docOpts, notice: BOQ_ESTIMATE_NOTICE });
  const symbolName = (id) => {
    const s = findSymbol(id);
    const name = (s && s.name) || SYMBOL_META[id]?.description || id;
    return s?.code && !name.includes(`(${s.code})`) ? `${name} (${s.code})` : name;
  };
  const each = (v) => (v == null ? null : `${gbp(v)} each`);
  const same = Math.abs(before.net - after.net) < 0.005;
  return (
    <div className="fixed inset-0 z-[70] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4" onClick={onCancel}>
      <div role="dialog" aria-modal="true" aria-label="Switch to grouped quote" data-switch-dialog onClick={(e) => e.stopPropagation()}
        className="bg-pw-surface rounded-2xl ring-1 ring-pw-line w-full max-w-[1200px] max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-pw-ink">
        <div className="flex items-center justify-between px-6 h-14 bg-[#2C3E50] shrink-0">
          <div className="text-white font-semibold text-[15px]" style={{ fontFamily: "var(--font-space-grotesk), sans-serif" }}>Switch to grouped quote?</div>
          <button onClick={onCancel} aria-label="Close" className="text-pw-muted-2 hover:text-white"><X size={18}/></button>
        </div>
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
          <div className="lg:w-[42%] overflow-y-auto px-6 py-5 text-[12.5px] leading-relaxed text-pw-ink-2">
            <p>Each product becomes one line with dropdowns, and the breakdown of what&rsquo;s drawn goes in its description. Your prices, client details, notes and everything else carry over. <b>Nothing is saved until you press Switch.</b></p>
            <div className="mt-4 rounded-xl ring-1 ring-pw-line bg-pw-paper px-4 py-3">
              <div className="flex justify-between py-1"><span>Lines with a quantity</span><span className="tabular-nums font-semibold text-pw-ink">{linesOf(was)} &rarr; {linesOf(next)}</span></div>
              <div className="flex justify-between py-1"><span>{before.vatOn ? "Total (ex VAT)" : "Total"}</span><span className="tabular-nums font-semibold text-pw-ink" data-switch-totals>{gbp(before.net)} &rarr; {gbp(after.net)}</span></div>
              {before.vatOn && <div className="flex justify-between py-1"><span>Total inc. VAT</span><span className="tabular-nums">{gbp(before.gross)} &rarr; {gbp(after.gross)}</span></div>}
            </div>
            <div className="mt-4 text-[9px] uppercase tracking-wider text-[#22808F] dark:text-pw-teal font-semibold">What changes</div>
            {changes.length === 0 ? (
              <p className="mt-1">{same ? "Every price and quantity carries over: the total is the same." : "No price each changes."}</p>
            ) : (
              <ul className="mt-1 list-disc pl-5 space-y-1" data-switch-changes>
                {changes.map((c, i) => (
                  <li key={i}>
                    {c.kind === "price" && <>
                      <b className="text-pw-ink">{isShapeQuoteKey(c.symbolId) ? (c.to || c.from) : symbolName(c.symbolId)} &times;{c.qty}</b>:{" "}
                      {c.from ? <>{each(c.before)} on &ldquo;{c.from}&rdquo;</> : "not on the quote before"} &rarr;{" "}
                      {c.to ? <>{each(c.after)} on &ldquo;{c.to}&rdquo;</> : "not on the quote now"}.
                      {c.toFamily ? " Open that line to give it its own price." : c.to && !c.after ? " A line of its own starts with no price." : ""}
                    </>}
                    {c.kind === "typed" && <><b className="text-pw-ink">{c.item}</b>: you&rsquo;d typed {c.typed}; the grouped line uses the drawing&rsquo;s count. You can type a count in its breakdown.</>}
                    {c.kind === "backbox" && <><b className="text-pw-ink">{c.item}</b> ({String(c.qty ?? "").trim() || "no qty"} at {gbp(parseNum(c.rate).value)}) is replaced by one Back boxes line, counted from the accessories drawn.{c.types && c.types.length ? ` Its price goes to ${c.types.join(" and ")}; any other box type starts with no price.` : ""}</>}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 text-[11.5px] text-pw-muted">After switching, <b>Back to the old layout</b> (at the top of the quote) puts this quote back exactly as it is now.</p>
          </div>
          <QuotePreview doc={doc} output={output} onOutput={onOutput} onClose={onCancel}
            className="flex-1 min-h-[320px] lg:border-l lg:border-pw-line" />
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 px-6 py-3 border-t border-pw-line shrink-0">
          <button onClick={onCancel} className="pw-btn is-plain is-sm">Keep the old layout</button>
          <button onClick={onConfirm} data-switch-confirm className="pw-btn is-primary is-sm">Switch to grouped quote</button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * METADATA EDITOR (modal)
 * ========================================================================= */
export function MetaEditor({ meta, updateMeta, onSheetField, onClose }) {
  const setSheet = onSheetField || (() => {});
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/30 backdrop-blur-sm flex items-center justify-center p-6"
         onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()}
           className="bg-white rounded-2xl ring-1 ring-slate-300 w-full max-w-xl p-6">
        <div className="flex items-center justify-between mb-5">
          <div>
            <div className="text-[10px] tracking-[0.3em] uppercase text-slate-500">Project Settings</div>
            <div className="text-base font-semibold mt-0.5">Sheet metadata</div>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md">
            <X size={16}/>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <MetaField label="Project name"   value={meta.projectName}   onChange={(v) => updateMeta({ projectName: v })} />
          <MetaField label="Plot / address" value={meta.plot}          onChange={(v) => updateMeta({ plot: v })} />
          <MetaField label="Sheet name (this floor)" value={meta.sheetName}     onChange={(v) => setSheet({ name: v })} />
          <MetaField label="Scale"          value={meta.scale}         onChange={(v) => updateMeta({ scale: v })} />
          <MetaField label="Drawing number (this floor)" value={meta.drawingNumber} onChange={(v) => setSheet({ drawingNumber: v })} />
          <MetaField label="Date"           value={meta.date}          onChange={(v) => updateMeta({ date: v })} type="date"/>
          <MetaField label="Revision"       value={meta.revision}      onChange={(v) => updateMeta({ revision: v })} />
          <MetaField label="Revision note"  value={meta.revNote}       onChange={(v) => updateMeta({ revNote: v })} />
          <MetaField label="Company"        value={meta.company}       onChange={(v) => updateMeta({ company: v })} span={2}/>
        </div>

        <div className="mt-4 pt-4 border-t border-slate-200">
          <div className="text-[9px] tracking-[0.25em] uppercase text-slate-400 mb-3">Client — used for emailing drawings</div>
          <div className="grid grid-cols-2 gap-3">
            <MetaField label="Client name"  value={meta.clientName}  onChange={(v) => updateMeta({ clientName: v })} />
            <MetaField label="Client email" value={meta.clientEmail} onChange={(v) => updateMeta({ clientEmail: v })} type="email"/>
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button onClick={onClose}
            className="px-4 py-2 bg-[var(--action)] text-[color:var(--action-ink)] rounded-md text-[10px] uppercase tracking-wider font-semibold hover:bg-[var(--action-hover)] transition">
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

/* A quote number cell (Qty, Unit rate). Focused on a 0, it is empty with 0
 * as a grey placeholder, so typing starts fresh; any other value is selected
 * on focus (click or iPad tap) so typing replaces it. Left empty, it becomes
 * "0" - except keepBlank (a Qty counted from the drawing, where empty means
 * "use the drawing count"). Untouched, the value is never rewritten, so
 * totals and saved quotes don't change. */
function NumField({ value, onChange, keepBlank = false, placeholder, ...rest }) {
  const [zeroEdit, setZeroEdit] = useState(false); // showing "" for a 0
  const touched = useRef(false), justFocused = useRef(false);
  const isZero = (v) => { const p = parseNum(v); return !p.bad && p.value === 0 && String(v ?? "").trim() !== ""; };
  return (
    <input {...rest} inputMode="decimal"
      value={zeroEdit ? "" : (value ?? "")}
      placeholder={zeroEdit ? "0" : placeholder}
      onFocus={(e) => {
        touched.current = false;
        if (isZero(value)) { setZeroEdit(true); return; }
        // Select it all, after the tap / click has placed the caret (iOS needs the delay).
        const el = e.target; justFocused.current = true;
        requestAnimationFrame(() => { try { el.setSelectionRange(0, el.value.length); } catch { el.select(); } });
      }}
      onMouseUp={(e) => { if (justFocused.current) { justFocused.current = false; e.preventDefault(); } }}
      onChange={(e) => { touched.current = true; setZeroEdit(false); onChange(e.target.value); }}
      onBlur={() => {
        justFocused.current = false;
        if (zeroEdit) { setZeroEdit(false); return; }          // a 0, left as it was
        if (touched.current && String(value ?? "").trim() === "" && !keepBlank) onChange("0");
      }}
    />
  );
}

function MetaField({ label, value, onChange, type = "text", span = 1 }) {
  return (
    <div style={{ gridColumn: span === 2 ? "1 / span 2" : "auto" }}>
      <div className="text-[9px] tracking-[0.2em] uppercase text-slate-500 mb-1.5">{label}</div>
      <input
        type={type} value={value || ""}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 text-sm bg-slate-50 rounded-lg ring-1 ring-slate-200 focus:ring-[#3FB7C9]/40 focus:bg-slate-100 focus:outline-none transition-all text-slate-900"
      />
    </div>
  );
}

/* ============================================================================
 * TITLE BLOCK EDITOR  (per-account template: detail lines + logos)
 * Set once here, applied to every drawing and synced via the account.
 * ========================================================================= */
export function TitleBlockEditor({ start, isCustomised, onSaveProject, onSaveDefault, onResetToDefault, onClose }) {
  const base = start || DEFAULT_TITLEBLOCK;
  const [details, setDetails] = React.useState(() =>
    (base.details && base.details.length ? base.details : DEFAULT_TITLEBLOCK.details).map(d => ({ ...d }))
  );
  const [logos, setLogos] = React.useState(() => [...(base.logos || [])]);
  const [alsoDefault, setAlsoDefault] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState("");
  const fileRef = React.useRef(null);

  const addDetail = () => setDetails(d => [...d, { label: "", value: "" }]);
  const setDetail = (i, key, v) => setDetails(d => d.map((x, j) => (j === i ? { ...x, [key]: v } : x)));
  const removeDetail = (i) => setDetails(d => d.filter((_, j) => j !== i));

  const onPickLogos = async (e) => {
    const files = [...(e.target.files || [])];
    e.target.value = "";
    for (const f of files) {
      try { const url = await resizeImageToDataUrl(f); setLogos(l => [...l, url]); }
      catch { setError("Couldn't read one of those images."); }
    }
  };
  const removeLogo = (i) => setLogos(l => l.filter((_, j) => j !== i));

  const save = async () => {
    setSaving(true); setError("");
    try {
      const tb = { details: details.filter(d => d.label || d.value), logos };
      onSaveProject?.(tb);                 // applies to THIS job only
      if (alsoDefault) await onSaveDefault?.(tb); // optional account default for new jobs
      onClose();
    } catch (err) {
      setError(err.message || "Couldn't save the default. Make sure the user_settings table exists.");
    } finally {
      setSaving(false);
    }
  };

  // The account default IS the company profile now, so what used to read as
  // "reset" is really "adopt my company details here". Drawings carrying their
  // own override predate the profile and cannot otherwise pick it up.
  // Confirmed, because that override may hold details typed for this job alone.
  const useCompanyDetails = () => {
    if (!window.confirm("Use your company details on this drawing? The title block details saved for this job will be replaced.")) return;
    onResetToDefault?.();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-6" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()}
           className="bg-white rounded-2xl ring-1 ring-slate-200 w-full max-w-2xl max-h-[88vh] flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <div className="text-[10px] tracking-[0.3em] uppercase text-slate-500">Title block</div>
            <div className="text-base font-semibold mt-0.5 text-slate-900">This job&rsquo;s title block</div>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md"><X size={16}/></button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          <p className="text-[12px] text-slate-500 -mt-1">These details and logos appear on this drawing and its PDF. They apply to <span className="font-semibold text-slate-700">this job only</span> — other projects keep their own. Project, sheet, scale, date, drawing number and revision stay editable per drawing.</p>

          {/* Only for drawings that carry their own override -- on anything
            * else there is nothing to replace, so it is not shown. */}
          {isCustomised && onResetToDefault && (
            <div className="rounded-xl ring-1 ring-[#2C97A8]/35 bg-[#2C97A8]/10 px-4 py-3.5">
              <div className="text-[12px] font-semibold text-slate-800">This drawing has its own title block</div>
              <div className="text-[11.5px] text-slate-500 mt-0.5 mb-3">It was set for this job, so it ignores the company details on your account.</div>
              <button onClick={useCompanyDetails}
                className="flex items-center gap-2 px-3.5 py-2 rounded-md bg-[#2C97A8] hover:bg-[#35A9BC] text-[#1A2530] text-[10px] uppercase tracking-wider font-semibold transition-colors">
                <Building2 size={14} className="text-[#1A2530] shrink-0"/> Use my company details on this drawing
              </button>
            </div>
          )}

          {/* Logos */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="text-[10px] tracking-[0.2em] uppercase text-slate-500">Logos</div>
              <button onClick={() => fileRef.current?.click()}
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-[10px] uppercase tracking-wide font-semibold rounded-md bg-slate-100 text-slate-700 hover:bg-slate-200">
                <ImagePlus size={13}/> Add logo
              </button>
              <input ref={fileRef} type="file" accept="image/*" multiple onChange={onPickLogos} className="hidden"/>
            </div>
            {logos.length === 0 ? (
              <div className="text-[12px] text-slate-400 italic py-3 px-3 rounded-lg bg-slate-50 ring-1 ring-slate-200">No logos yet — add your company and accreditation logos.</div>
            ) : (
              <div className="flex flex-wrap gap-3">
                {logos.map((src, i) => (
                  <div key={i} className="relative group rounded-lg ring-1 ring-slate-200 bg-slate-50 p-2 flex items-center justify-center" style={{ height: 56 }}>
                    <img src={src} alt="" style={{ height: 40, width: "auto", maxWidth: 120, objectFit: "contain" }}/>
                    <button onClick={() => removeLogo(i)} title="Remove"
                      className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-white ring-1 ring-slate-300 text-slate-500 hover:text-red-600 hover:ring-red-300 flex items-center justify-center shadow-sm">
                      <X size={11}/>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Detail lines */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="text-[10px] tracking-[0.2em] uppercase text-slate-500">Details</div>
              <button onClick={addDetail}
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-[10px] uppercase tracking-wide font-semibold rounded-md bg-slate-100 text-slate-700 hover:bg-slate-200">
                <Plus size={13}/> Add line
              </button>
            </div>
            <div className="space-y-2">
              {details.map((d, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input value={d.label} onChange={(e) => setDetail(i, "label", e.target.value)} placeholder="Label (e.g. Tel)"
                    className="w-40 px-3 py-2 text-sm bg-slate-50 rounded-lg ring-1 ring-slate-200 focus:ring-[#3FB7C9]/40 focus:outline-none text-slate-900"/>
                  <input value={d.value} onChange={(e) => setDetail(i, "value", e.target.value)} placeholder="Value"
                    className="flex-1 px-3 py-2 text-sm bg-slate-50 rounded-lg ring-1 ring-slate-200 focus:ring-[#3FB7C9]/40 focus:outline-none text-slate-900"/>
                  <button onClick={() => removeDetail(i)} title="Remove"
                    className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md shrink-0"><Trash2 size={14}/></button>
                </div>
              ))}
              {details.length === 0 && (
                <div className="text-[12px] text-slate-400 italic">No detail lines — add your company name, address, phone, email, registration…</div>
              )}
            </div>
            <div className="text-[11px] text-slate-400 mt-2">The first line shows largest, as your company name.</div>
          </div>

          {error && <div className="text-[12px] text-red-600 bg-red-50 ring-1 ring-red-200 rounded-lg px-3 py-2">{error}</div>}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 flex items-center gap-3">
          <label className="flex items-center gap-2 text-[12px] text-slate-600 cursor-pointer select-none mr-auto">
            <input type="checkbox" checked={alsoDefault} onChange={(e) => setAlsoDefault(e.target.checked)}
              className="w-4 h-4 rounded accent-[#3FB7C9]"/>
            Also save as my default for new jobs
          </label>
          <button onClick={onClose} className="px-4 py-2 text-[10px] uppercase tracking-wider font-semibold rounded-md bg-slate-100 text-slate-700 hover:bg-slate-200">Cancel</button>
          <button onClick={save} disabled={saving}
            className="px-4 py-2 bg-[var(--action)] text-[color:var(--action-ink)] rounded-md text-[10px] uppercase tracking-wider font-semibold hover:bg-[var(--action-hover)] transition disabled:opacity-60">
            {saving ? "Saving…" : "Apply to this job"}
          </button>
        </div>
      </div>
    </div>
  );
}


/* ============================================================================
 * PRINT PREVIEW
 * Renders a clean copy of the sheet at 1:1, full-screen,
 * with the rest of the app hidden via the print stylesheet.
 * ========================================================================= */
// ---------------------------------------------------------------------------
// Vector-symbol export helpers. The print DOM already renders every symbol as
// real SVG (tagged data-sym-glyph); we read its shapes + resolved colours
// straight from the DOM and hand them to the pdf-lib engine, so the export
// never has to rasterise symbols (which is what crashed iPad and shifted them).
// ---------------------------------------------------------------------------
function cssColorToHex(c) {
  if (!c || c === "none" || c === "transparent") return null;
  if (c[0] === "#") return c;
  const m = c.match(/rgba?\(([^)]+)\)/i);
  if (!m) return null;
  const parts = m[1].split(",").map((s) => parseFloat(s));
  if (parts.length >= 4 && parts[3] === 0) return null; // fully transparent
  const [r, g, b] = parts;
  const hx = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${hx(r)}${hx(g)}${hx(b)}`;
}

function parseGroupTransform(str) {
  const out = { tx: 0, ty: 0, rot: 0 };
  if (!str) return out;
  const t = str.match(/translate\(\s*([-\d.]+)[ ,]+([-\d.]+)/);
  if (t) { out.tx = parseFloat(t[1]); out.ty = parseFloat(t[2]); }
  const r = str.match(/rotate\(\s*([-\d.]+)/);
  if (r) out.rot = parseFloat(r[1]);
  return out;
}

// Walk a glyph <svg> and turn its primitive children into engine prims.
function glyphToPrims(glyphEl) {
  const prims = [];
  const nodes = glyphEl.querySelectorAll("path, line, rect, circle, polyline, polygon, text");
  nodes.forEach((el) => {
    const cs = window.getComputedStyle(el);
    const fill = cssColorToHex(cs.fill);
    const stroke = cssColorToHex(cs.stroke);
    if (!fill && !stroke) return;
    const strokeWidth = parseFloat(cs.strokeWidth) || 1.5;
    let dash = null;
    if (cs.strokeDasharray && cs.strokeDasharray !== "none") {
      dash = cs.strokeDasharray.split(/[ ,]+/).map((n) => parseFloat(n)).filter((n) => !isNaN(n));
      if (!dash.length) dash = null;
    }
    const tag = el.tagName.toLowerCase();
    const fo = parseFloat(cs.fillOpacity);
    const so = parseFloat(cs.strokeOpacity);
    const base = {
      fill, stroke, strokeWidth, strokeDasharray: dash,
      fillOpacity: Number.isFinite(fo) ? fo : 1,
      strokeOpacity: Number.isFinite(so) ? so : 1,
    };
    const num = (a) => parseFloat(el.getAttribute(a)) || 0;
    if (tag === "path") prims.push({ ...base, kind: "path", d: el.getAttribute("d") || "" });
    else if (tag === "line") prims.push({ ...base, kind: "line", x1: num("x1"), y1: num("y1"), x2: num("x2"), y2: num("y2") });
    else if (tag === "rect") prims.push({ ...base, kind: "rect", x: num("x"), y: num("y"), w: num("width"), h: num("height"), rx: num("rx"), ry: num("ry") });
    else if (tag === "circle") prims.push({ ...base, kind: "circle", cx: num("cx"), cy: num("cy"), r: num("r") });
    else if (tag === "text") {
      // Read the attributes, not the computed style: font-size resolves in the
      // element's own user units here, and the attribute is what the symbol
      // library actually authored. No symbol sets dominant-baseline, so the
      // y attribute is the baseline, which is what pdf-lib wants.
      const weight = parseInt(el.getAttribute("font-weight") || cs.fontWeight, 10) || 400;
      prims.push({
        ...base,
        kind: "text",
        text: el.textContent || "",
        x: num("x"), y: num("y"),
        fontSize: parseFloat(el.getAttribute("font-size")) || parseFloat(cs.fontSize) || 6,
        // A mirror copy's text keeps its authored anchor here (symbolGlyph).
        anchor: el.getAttribute("data-anchor") || el.getAttribute("text-anchor") || cs.textAnchor || "start",
        bold: weight >= 600,
      });
    }
    else if (tag === "polyline" || tag === "polygon") {
      const pts = (el.getAttribute("points") || "").trim().split(/\s+/).map((p) => p.split(",").map(Number)).filter((p) => p.length === 2);
      prims.push({ ...base, kind: tag, points: pts });
    }
  });
  return prims;
}

// Build a placement job (in PDF points) for one glyph element. clip: the
// sheet's plan was sent at a true scale (bgImage.planFrame), whose re-map
// (lib/cad/planScale remapSheet) can leave symbols outside the drawing area:
// one wholly outside it (turned any way) is left out, as the editor and print
// page hide it (the area clips). One partly inside prints whole, as before.
// Older sheets print every symbol, exactly as they always have.
function glyphToJob(glyphEl, DRAW, sx, sy, PAGE_H, clip = false) {
  const size = parseFloat(glyphEl.getAttribute("width")) || 0;
  if (!size) return null;
  const g = glyphEl.parentNode; // the <g> carrying translate()/rotate()
  const { tx, ty, rot } = parseGroupTransform(g && g.getAttribute ? g.getAttribute("transform") : "");
  const half = size / 2;
  const localX = tx + half, localY = ty + half;      // symbol centre in DRAW space
  const r = half * Math.SQRT2;
  if (clip && (localX + r < 0 || localY + r < 0 || localX - r > DRAW.w || localY - r > DRAW.h)) return null;
  const cx = (DRAW.x + localX) * sx;                  // → PDF points
  const cy = PAGE_H - (DRAW.y + localY) * sy;         // pdf-lib is bottom-left
  return { prims: glyphToPrims(glyphEl), cx, cy, size: size * sx, rotationDeg: rot, flip: glyphEl.hasAttribute("data-sym-flip") };
}

/* ============================================================================
 * Raster plan layer for the PDF export
 * ----------------------------------------------------------------------------
 * When a sheet's original PDF can't be embedded as vector (image and CAD
 * plans, older drawings, PDFs pdf-lib can't open), the stored plan image is
 * placed on the page as its OWN layer rather than riding along in the page
 * screenshot, which tops out at 288 dpi (192 on touch) and made the plan go
 * soft when zoomed in.
 *
 * Capped at EXPORT_PLAN_DPI across the plan's box on the page, and at a pixel
 * budget each device is known to handle: 12 MP is the on-screen plan's
 * desktop budget, 9 MP the importer's touch budget.
 * ========================================================================= */
const EXPORT_PLAN_DPI = 400;
const EXPORT_PLAN_MAX_SIDE = 4096;
const EXPORT_PLAN_MAX_AREA_DESKTOP = 12_000_000;
const EXPORT_PLAN_MAX_AREA_TOUCH = 9_000_000;

// Fetch one of a plan's files for the export. `url` is the link the sheet
// already has -- a local blob: link from this session, or a signed link that
// may have expired -- and `path` is its stored copy. The existing link is used
// first, so nothing local or still valid is downloaded again; if it is missing
// or fails, the copy kept on this device (lib/device/planCache) is used, so a
// PDF can be made with no signal; failing that, a fresh signed link is minted
// from `path` and tried once.
export async function fetchPlanFile(url, path) {
  let res = url ? await fetch(url).catch(() => null) : null;
  if ((!res || !res.ok) && path) {
    const kept = (await cachedPlanLinks([path]).catch(() => new Map())).get(path);
    if (kept && kept !== url) res = await fetch(kept).catch(() => null);
  }
  if ((!res || !res.ok) && path) {
    const fresh = await signPlanImage(path);
    if (fresh) res = await fetch(fresh);
  }
  if (!res) throw new Error("plan file could not be downloaded");
  if (!res.ok) throw new Error(`plan file download failed (HTTP ${res.status})`);
  return res;
}

async function loadPlanBlob(src, path) {
  // dataUrlToBlob rather than fetch: fetch on a multi-MB data URL is itself
  // memory-heavy on iOS Safari (see lib/planImages.js).
  if (src && src.startsWith("data:")) return dataUrlToBlob(src);
  return (await fetchPlanFile(src, path)).blob();
}

// "png", "jpeg" or null, from the file's first bytes (the stored content type
// isn't always right, e.g. a .pdf imported with an empty type).
async function sniffImageKind(blob) {
  const b = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  return null;
}

// EXIF orientation of a JPEG: 1 (upright) when the tag is absent, 2-8 when
// present, 0 when the headers can't be read. Browsers apply this tag when they
// show the photo, and bg.w/h were measured that way; pdf-lib embeds the bytes
// as stored and ignores it. So only an upright JPEG may skip the canvas path.
async function jpegOrientation(blob) {
  try {
    const v = new DataView(await blob.slice(0, 65536).arrayBuffer());
    let off = 2; // past the SOI marker
    while (off + 4 <= v.byteLength) {
      if (v.getUint8(off) !== 0xff) return 0;                 // not a marker: can't read
      const type = v.getUint8(off + 1);
      if (type === 0xff) { off += 1; continue; }              // fill byte before a marker
      if (type === 0xda) return 1;                            // start of scan: headers had no Exif
      if (type === 0xe1 && v.getUint32(off + 4) === 0x45786966) { // APP1 "Exif"
        const tiff = off + 10;
        const little = v.getUint16(tiff) === 0x4949; // "II"
        const ifd = tiff + v.getUint32(tiff + 4, little);
        const count = v.getUint16(ifd, little);
        for (let i = 0; i < count; i++) {
          const entry = ifd + 2 + i * 12;
          if (v.getUint16(entry, little) === 0x0112) return v.getUint16(entry + 8, little);
        }
        return 1;
      }
      off += 2 + v.getUint16(off + 2);
    }
    return 0; // headers run past what was read: treat as unknown
  } catch {
    return 0; // unreadable headers: let the browser decode it
  }
}

function loadImageElement(url) {
  // onload rather than decode(): decode() never resolves in a background tab.
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("could not decode the plan image"));
    img.src = url;
  });
}

function canvasToBytes(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? b.arrayBuffer().then((buf) => resolve(new Uint8Array(buf)), reject)
                : reject(new Error("could not encode the plan image"))),
      type, quality
    );
  });
}

// pdf-lib keeps a PNG's decoded pixels until save() unless the image is
// embedded straight away; doing it per sheet keeps a long export's memory flat
// on iPad. Output is identical.
async function embedNow(imagePromise) {
  const image = await imagePromise;
  await image.embed();
  return image;
}

// pdf-lib only decodes an embedded page's content when the whole document is
// saved, so a malformed source page (no content, a corrupt or unsupported
// stream) used to throw at out.save() and fail EVERY sheet of the export.
// This does the same decoding in a throwaway document, so a bad page throws
// straight away -- inside its own sheet's try -- and only that sheet falls
// back to its image layer.
//
// The throwaway copy is never written, so it skips compression (the costly
// half of the work) by storing streams uncompressed, and it lives only in this
// function, so its memory is freed as soon as the check is done.
async function assertPageEmbeds(PDFDocument, srcDoc, pageIndex) {
  const probe = await PDFDocument.create();
  probe.context.flateStream = (contents, dict) => probe.context.stream(contents, dict);
  const [page] = await probe.embedPdf(srcDoc, [pageIndex]);
  await page.embed();
}

// Embed the stored plan image in `pdf`, at no more than the export cap for a
// plan box `widthIn` inches wide. Returns the pdf-lib image.
async function embedStoredPlan(pdf, src, path, w, h, widthIn) {
  const blob = await loadPlanBlob(src, path);
  const kind = await sniffImageKind(blob);

  const touch = isTouchDevice();
  const maxArea = touch ? EXPORT_PLAN_MAX_AREA_TOUCH : EXPORT_PLAN_MAX_AREA_DESKTOP;
  const scale = Math.min(
    1,
    (widthIn * EXPORT_PLAN_DPI) / w,
    EXPORT_PLAN_MAX_SIDE / Math.max(w, h),
    Math.sqrt(maxArea / (w * h))
  );

  // Already within the cap: embed the stored bytes as they are. Lossless, and
  // pdf-lib passes JPEG data straight through without decoding it -- so only
  // an upright JPEG qualifies (see jpegOrientation). A PNG is decoded in JS by
  // pdf-lib, so on touch devices it takes the canvas path and becomes a JPEG,
  // the importer's rule for keeping iPad memory down.
  const passThrough = scale >= 1 && (
    (kind === "jpeg" && (await jpegOrientation(blob)) === 1) ||
    (kind === "png" && !touch)
  );
  if (passThrough) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return embedNow(kind === "png" ? pdf.embedPng(bytes) : pdf.embedJpg(bytes));
  }

  // Too big, a rotated photo, a PNG on touch, or a format pdf-lib can't embed
  // (WebP, GIF): let the browser decode it, and resample to the cap.
  // Loaded from a local object URL of the fetched bytes, so the canvas is never
  // tainted by the cross-origin signed link.
  const url = URL.createObjectURL(blob);
  let canvas = null;
  try {
    const img = await loadImageElement(url);
    const cw = Math.max(1, Math.round(img.naturalWidth * scale));
    const ch = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas = document.createElement("canvas");
    canvas.width = cw; canvas.height = ch;
    const ctx = canvas.getContext("2d", { alpha: false });
    ctx.fillStyle = "#ffffff"; // alpha:false starts black; plans need white
    ctx.fillRect(0, 0, cw, ch);
    drawRegionSmooth(ctx, img, { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight }, cw, ch);
    // Same rule as the importer: PNG keeps line art crisp on desktop; JPEG
    // keeps memory and file size down on touch devices and for photos.
    const asPng = kind === "png" && !touch;
    const bytes = await canvasToBytes(canvas, asPng ? "image/png" : "image/jpeg", asPng ? undefined : 0.9);
    return await embedNow(asPng ? pdf.embedPng(bytes) : pdf.embedJpg(bytes));
  } finally {
    if (canvas) canvas.width = canvas.height = 0; // release before html2canvas runs
    URL.revokeObjectURL(url);
  }
}

/* Plan links in the print preview.
 * A plan's src / pdfSrc are signed links that expire (lib/planImages.js) and
 * are otherwise only minted when the drawing is opened. So a drawing left open
 * for a working day would preview and export with a MISSING plan. The export
 * renews a link that fails (fetchPlanFile); the preview renews them once if a
 * plan image fails to load, or straight away for a plan with no link at all. */
function planPaths(sheets) {
  return sheets.flatMap((s) => [s.bgImage?.path, s.bgImage?.pdfPath]).filter(Boolean);
}

// Only signed (http) links expire. Local blob:/data: links from this session
// never do, and must be kept: they are the plan the user is looking at, and
// using them needs no network.
const isRenewable = (url) => !url || /^https?:/i.test(url);

// A copy of `bg` using freshly signed links where `links` has them.
function withFreshLinks(bg, links) {
  if (!bg || !links || !links.size) return bg;
  const src = bg.path && isRenewable(bg.src) ? links.get(bg.path) : null;
  const pdfSrc = bg.pdfPath && isRenewable(bg.pdfSrc) ? links.get(bg.pdfPath) : null;
  if (!src && !pdfSrc) return bg;
  return { ...bg, ...(src ? { src } : {}), ...(pdfSrc ? { pdfSrc } : {}) };
}

// notice / closeLabel: used when the preview is the whole view (a lapsed
// subscription's read-only drawings) rather than a step from the editor.
export function PrintPreview({ project, legendItems, colourMode, wireStrength, symbolScale = 1, DRAW, onClose, onPrint, notice = null, closeLabel = null, onShowBoq = null }) {
  const { meta, notes } = project;
  const projectSheets = project.sheets && project.sheets.length
    ? project.sheets
    : [{ id: "legacy", name: meta.sheetName, drawingNumber: meta.drawingNumber,
         bgImage: project.bgImage, placed: project.placed || [], wires: project.wires || [], annotations: project.annotations || [] }];

  // Renewed plan links (see withFreshLinks). null until a renewal is needed.
  const [freshLinks, setFreshLinks] = useState(null);
  const sheets = useMemo(
    () => projectSheets.map((s) => (s.bgImage ? { ...s, bgImage: withFreshLinks(s.bgImage, freshLinks) } : s)),
    [projectSheets, freshLinks]
  );
  // At most one successful renewal per preview. An empty result (offline, a
  // signing hiccup) doesn't count, so a later image error can try again; a
  // plan that still fails after a successful renewal is genuinely unavailable.
  const renewal = useRef("idle"); // "idle" | "busy" | "done"
  const renewLinks = () => {
    if (renewal.current !== "idle") return;
    renewal.current = "busy";
    signPlanImages(planPaths(projectSheets)).then((links) => {
      if (links.size) { setFreshLinks(links); renewal.current = "done"; }
      else renewal.current = "idle";
    });
  };
  // A plan image failed to load -- almost always an expired link.
  const onPlanError = renewLinks;
  // A plan with a stored copy but no link (signing failed when the drawing
  // was opened) renders an <img> with no src, which never fires an error.
  useEffect(() => {
    if (projectSheets.some((s) => s.bgImage?.path && !s.bgImage.src)) renewLinks();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [mounted, setMounted] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [zoom, setZoom] = useState(1);
  const pointers = useRef(new Map());
  const pinch = useRef(null);

  // Fit the large A3 page to the screen width — essential on iPad, where the
  // page is far wider than the viewport. Also reused by the "Fit" button.
  const fitWidth = () => {
    const avail = (typeof window !== "undefined" ? window.innerWidth : SHEET.width) - 28;
    setZoom(Math.min(1, Math.max(0.18, avail / SHEET.width)));
  };
  const adjustZoom = (f) => setZoom(z => Math.min(2, Math.max(0.18, +(z * f).toFixed(3))));

  // Two-finger pinch to zoom the preview (one finger still scrolls).
  const onPagesPointerDown = (e) => {
    if (e.pointerType === "mouse") return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const p = [...pointers.current.values()];
      pinch.current = { dist: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), zoom };
    }
  };
  const onPagesPointerMove = (e) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && pinch.current && pinch.current.dist > 0) {
      const p = [...pointers.current.values()];
      const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      setZoom(Math.min(2, Math.max(0.18, pinch.current.zoom * (d / pinch.current.dist))));
      if (e.cancelable) e.preventDefault();
    }
  };
  const onPagesPointerUp = (e) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
  };

  useEffect(() => { setMounted(true); fitWidth(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const fileBase = () => (meta.projectName || meta.plot || "drawing").replace(/[^a-z0-9-_]+/gi, "_");

  // One-click PDF.
  //
  // The plan itself is embedded as TRUE VECTOR — the original imported PDF page,
  // dropped straight into the output — so it stays razor-sharp at any zoom. No
  // raster ceiling, no iOS canvas-size cap (which is why bumping the screenshot
  // scale never helped: Safari silently clamps any canvas over ~16.7MP).
  //
  // When that isn't possible (image or CAD plans, older drawings, a PDF pdf-lib
  // can't open), the stored plan image is placed as its own layer instead, at
  // up to EXPORT_PLAN_DPI. The plan is never left inside the page screenshot.
  //
  // Everything the app draws on top (wires, dimensions, title block, notes,
  // legend, borders) is captured as a TRANSPARENT overlay and laid over the
  // plan; the white "paper" is the PDF page itself. Symbols are redrawn as
  // vector. Only if both plan layers fail does the screenshot carry the plan,
  // on white, so the sheet still exports.
  const downloadPDF = async () => {
    setPdfBusy(true);
    // Declared out here, not inside the try: the finally restores them, and a
    // const scoped to the try block is not in scope there -- every export threw
    // a ReferenceError on the way out.
    let scaleEl = null;
    let savedScaleTransform = null;
    try {
      const [{ PDFDocument, StandardFonts, degrees, rgb, pushGraphicsState, popGraphicsState, concatTransformationMatrix, rectangle, clip, endPath }, h2cMod] = await Promise.all([import("pdf-lib"), import("html2canvas")]);
      const html2canvas = h2cMod.default;
      const pageEls = document.querySelectorAll("#print-root .print-page");
      // Preview is scaled to fit the screen (.pp-scale). html2canvas measures the
      // page THROUGH that transform, so at any zoom other than 100% the captured
      // plan lands at a different scale/offset than the symbols (which use
      // zoom-independent transforms). Neutralise it for the export, restore after.
      scaleEl = document.querySelector("#print-root .pp-scale");
      savedScaleTransform = scaleEl ? scaleEl.style.transform : null;
      if (scaleEl) scaleEl.style.transform = "none";
      if (!pageEls.length) { setPdfBusy(false); return; }

      // A3 landscape in PDF points (1mm = 72/25.4 pt). The SHEET fills the page.
      const MM = 72 / 25.4;
      const PAGE_W = 420 * MM; // 1190.55
      const PAGE_H = 297 * MM; // 841.89
      const sx = PAGE_W / SHEET.width;
      const sy = PAGE_H / SHEET.height;

      // The overlay only carries wires + app text (the plan and symbols have
      // their own layers), so a modest scale is sharp enough AND stays under
      // the iOS canvas cap.
      const shotScale = isTouchDevice() ? 2 : 3;

      const out = await PDFDocument.create();

      // Embedded ONCE for the whole document, not per symbol. The symbol
      // library sets a generic sans stack and weight 600/700, so Helvetica and
      // Helvetica-Bold are the standard-font equivalents.
      const font = await out.embedFont(StandardFonts.Helvetica);
      const fontBold = await out.embedFont(StandardFonts.HelveticaBold);

      for (let i = 0; i < pageEls.length; i++) {
        const el = pageEls[i];
        const bg = (sheets[i] && sheets[i].bgImage) || null;
        const page = out.addPage([PAGE_W, PAGE_H]);

        // 1. Vector plan underlay — only if we still hold the source PDF.
        let vectorOK = false;
        const sheetLabel = `sheet ${i + 1}` + (sheets[i]?.name ? ` ("${sheets[i].name}")` : "");
        if (bg && (bg.pdfSrc || bg.pdfPath) && bg.w && bg.h) {
          try {
            const bytes = await (await fetchPlanFile(bg.pdfSrc, bg.pdfPath)).arrayBuffer();
            const idx = Math.max(0, (bg.pdfPage || 1) - 1);
            const srcDoc = await PDFDocument.load(bytes);
            // Architect PDFs are commonly saved with a /Rotate flag. The on-screen
            // preview honours it, so the export must too — otherwise the plan comes
            // out turned and stretched and the symbols no longer line up.
            const rot = ((srcDoc.getPage(idx).getRotation().angle % 360) + 360) % 360;
            // A malformed page throws here, so only this sheet falls back.
            await assertPageEmbeds(PDFDocument, srcDoc, idx);
            // A cropped plan: just that area of the page (lib/planCrop cropBox).
            const cb = bg.cropBox;
            const [embedded] = cb && [cb.left, cb.bottom, cb.right, cb.top].every(Number.isFinite) && cb.right > cb.left && cb.top > cb.bottom
              ? [await out.embedPage(srcDoc.getPage(idx), cb)]
              : await out.embedPdf(srcDoc, [idx]);
            // Displayed (rotation-applied) dimensions: what the preview shows and
            // what the symbols were positioned against.
            const swap = rot === 90 || rot === 270;
            const dw = swap ? embedded.height : embedded.width;
            const dh = swap ? embedded.width : embedded.height;
            // Contain inside DRAW, centred — the same helper as the on-screen plan,
            // so the vector underlay lands exactly where the raster preview did.
            // At its true scale when it has one (planBox), so a length on it
            // measures true on the paper.
            const fp = hasTrueScale(bg) ? planBox(DRAW, bg) : planFootprint(DRAW, dw, dh);
            const pw = fp.w, ph = fp.h;
            const planX = DRAW.x + fp.x;
            const planY = DRAW.y + fp.y;
            const X = planX * sx;
            const Wt = pw * sx;
            const Ht = ph * sy;
            const Yb = PAGE_H - (planY + ph) * sy; // bottom of footprint (pdf-lib is bottom-left)
            // pdf-lib rotates a page about its (x,y) origin, so each /Rotate needs
            // its own origin offset. These four cases are verified against rendered
            // ground truth for 0 / 90 / 180 / 270.
            const place =
              rot === 90  ? { x: X,      y: Yb + Ht, width: Ht, height: Wt, rotate: degrees(-90) } :
              rot === 180 ? { x: X + Wt, y: Yb + Ht, width: Wt, height: Ht, rotate: degrees(180) } :
              rot === 270 ? { x: X + Wt, y: Yb,      width: Ht, height: Wt, rotate: degrees(90) } :
                            { x: X,      y: Yb,      width: Wt, height: Ht, rotate: degrees(0) };
            page.drawPage(embedded, place);
            vectorOK = true;
          } catch (err) {
            vectorOK = false; // any trouble → fall back to raster for this page
            // Say why, so a soft plan can be traced. Never log the URL: signed
            // links carry an access token.
            console.warn(`PDF export: ${sheetLabel} plan not embedded as vector —`, err?.name || "Error", err?.message || String(err));
          }
        } else if (bg) {
          console.warn(`PDF export: ${sheetLabel} has no original PDF (image, CAD sketch or older import), so its plan is exported from the stored image.`);
        }

        // 1b. Raster plan layer — when there's no vector plan, place the stored
        //     plan image on the page as its own layer, in exactly the box the
        //     preview shows it in, instead of leaving it to the screenshot.
        let rasterOK = false;
        if (!vectorOK && bg && (bg.src || bg.path) && bg.w && bg.h) {
          try {
            const fp = planBox(DRAW, bg);
            const rect = {
              x: (DRAW.x + fp.x) * sx,
              y: PAGE_H - (DRAW.y + fp.y + fp.h) * sy, // pdf-lib is bottom-left
              width: fp.w * sx,
              height: fp.h * sy,
            };
            const image = await embedStoredPlan(out, bg.src, bg.path, bg.w, bg.h, rect.width / 72);
            page.drawImage(image, rect);
            rasterOK = true;
          } catch (err) {
            console.warn(`PDF export: ${sheetLabel} plan image could not be placed as its own layer —`, err?.name || "Error", err?.message || String(err));
          }
        }
        // 1c. A wall view (lib/wallView): the wall drawn as vector, as the
        //     plan layer is, kept to the drawing area as the sheet keeps it.
        const wallSheet = sheets[i] && isWallSheet(sheets[i]) ? sheets[i] : null;
        let wallDrawn = false;
        if (wallSheet) {
          try {
            page.pushOperators(pushGraphicsState(), rectangle(DRAW.x * sx, PAGE_H - (DRAW.y + DRAW.h) * sy, DRAW.w * sx, DRAW.h * sy), clip(), endPath());
            drawWallPdf(page, wallSheet.wall, wallSheet.name, { DRAW, sx, sy, PAGE_H, font, fontBold, charset: new Set(fontBold.getCharacterSet()) }, { rgb });
            wallDrawn = true;
          } catch (err) {
            console.warn(`PDF export: ${sheetLabel} wall not drawn as vector —`, err?.name || "Error", err?.message || String(err));
          } finally {
            page.pushOperators(popGraphicsState());
          }
        }
        const planDrawn = vectorOK || rasterOK || wallDrawn;

        // 2. Overlay capture. When the plan has its own layer, hide the plan
        //    image and make the plan-area + sheet backgrounds transparent so the
        //    layer shows through; restore the DOM straight after.
        const planImg = el.querySelector('img[alt="plan"]');
        const planArea = el.querySelector('[data-plan-area]');
        const sheetRoot = el.firstElementChild;
        const saved = [];
        if (planDrawn) {
          // .print-page gets its white from the stylesheet; an inline override
          // beats it. The other two are inline whites stacked over the plan.
          saved.push([el, "background", el.style.background]); el.style.background = "transparent";
          if (planImg)   { saved.push([planImg, "visibility", planImg.style.visibility]); planImg.style.visibility = "hidden"; }
          if (planArea)  { saved.push([planArea, "background", planArea.style.background]); planArea.style.background = "transparent"; }
          if (sheetRoot) { saved.push([sheetRoot, "background", sheetRoot.style.background]); sheetRoot.style.background = "transparent"; }
        }
        // The wall is on the page already (1c): left out of the overlay.
        if (wallDrawn) {
          for (const wEl of el.querySelectorAll("[data-wall-view]")) {
            saved.push([wEl, "visibility", wEl.style.visibility]);
            wEl.style.visibility = "hidden";
          }
        }

        // Symbols → true vector. Read each glyph's shapes + placement from the
        // DOM now, then HIDE the glyphs so html2canvas never rasterises them —
        // that raster of many symbols is what exhausts iOS Safari and crashes
        // the export. The symbols are redrawn as crisp vector below.
        const glyphEls = Array.from(el.querySelectorAll('[data-sym-glyph]'));
        const symbolJobs = [];
        for (const gEl of glyphEls) {
          const job = glyphToJob(gEl, DRAW, sx, sy, PAGE_H, !!(bg && bg.planFrame));
          if (job) symbolJobs.push(job);
          saved.push([gEl, "visibility", gEl.style.visibility]);
          gEl.style.visibility = "hidden";
        }
        // Callouts (lib/callouts.js) likewise: drawn as vector after the
        // symbols, so they sit on top of them as on screen.
        const callouts = ((sheets[i] && sheets[i].annotations) || []).filter(isCallout);
        if (callouts.length) {
          for (const cEl of el.querySelectorAll("[data-callout]")) {
            saved.push([cEl, "visibility", cEl.style.visibility]);
            cEl.style.visibility = "hidden";
          }
        }

        let overlayCanvas;
        try {
          overlayCanvas = await html2canvas(el, {
            scale: shotScale,
            backgroundColor: planDrawn ? null : "#ffffff",
            useCORS: true,
            logging: false,
            width: el.offsetWidth,
            height: el.offsetHeight,
          });
        } finally {
          saved.forEach(([node, prop, val]) => { node.style[prop] = val || ""; });
        }

        const png = await embedNow(out.embedPng(overlayCanvas.toDataURL("image/png")));
        page.drawImage(png, { x: 0, y: 0, width: PAGE_W, height: PAGE_H });

        // Draw the symbols on top, as vector, exactly where they sit on screen.
        for (const job of symbolJobs) {
          // Never fail the whole export over one glyph -- but say so. This
          // catch silently hid every missing <text> for as long as they were
          // unsupported; the next unhandled tag should be noisy.
          try {
            drawSymbol(page, job, { rgb, degrees, font, fontBold, pushGraphicsState, popGraphicsState, concatTransformationMatrix });
          } catch (e) {
            console.warn("PDF export: skipped a symbol —", e && e.message, job && job.prims);
          }
        }

        // Then the callouts, kept to the drawing area as the sheet keeps them.
        if (callouts.length) {
          const charset = new Set(fontBold.getCharacterSet());
          page.pushOperators(pushGraphicsState(), rectangle(DRAW.x * sx, PAGE_H - (DRAW.y + DRAW.h) * sy, DRAW.w * sx, DRAW.h * sy), clip(), endPath());
          for (const c of callouts) {
            try {
              drawCalloutPdf(page, c, { DRAW, sx, sy, PAGE_H, colourMode, font: fontBold, charset }, { rgb });
            } catch (e) {
              console.warn("PDF export: skipped a callout —", e && e.message);
            }
          }
          page.pushOperators(popGraphicsState());
        }
      }

      const bytes = await out.save();
      const blob = new Blob([bytes], { type: "application/pdf" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = fileBase() + ".pdf";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    } catch (e) {
      // The PDF maker's code not on this device yet, and no signal.
      alert(isMissingCode(e) ? NEEDS_SIGNAL_ALERT : "PDF export failed: " + (e?.message || e));
    } finally {
      if (scaleEl) scaleEl.style.transform = savedScaleTransform;
      setPdfBusy(false);
    }
  };

  // "Data copy (.json)": the whole drawing's data, for the user's records.
  // Nothing in the app imports it.
  const downloadBackup = () => {
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = fileBase() + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const emailClient = () => {
    const greeting = meta.clientName ? `Hi ${meta.clientName},` : "Hi,";
    const what = sheets.length > 1 ? `the electrical drawings (${sheets.length} floors)` : "the electrical drawing";
    const forWhat = meta.plot ? ` for ${meta.plot}` : (meta.projectName ? ` for ${meta.projectName}` : "");
    const body = [
      greeting,
      "",
      `Please find attached ${what}${forWhat}.`,
      "",
      "Any questions, just let me know.",
    ].join("\n");
    const subject = `Electrical drawings — ${meta.projectName || meta.plot || "your project"}`;
    const href = `mailto:${meta.clientEmail || ""}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.location.href = href;
  };

  const legendFor = legendItemsFor;

  if (!mounted) return null;

  // Rendered as a direct child of <body> so it's clear of the editor's
  // overflow-hidden / fixed-height shell — that's what lets every sheet
  // print onto its own page instead of just the first.
  return createPortal(
    <div id="print-root">
      <div className="pp-chrome">
        <div>
          <div className="pp-eyebrow">Save / Print</div>
          <div className="pp-title">{meta.projectName || "Project"} · {sheets.length} {sheets.length === 1 ? "drawing" : "drawings"}</div>
          {notice && <div className="pp-notice" role="status">{notice}</div>}
        </div>
        <div className="pp-actions">
          <div className="pp-zoom">
            <button onClick={() => adjustZoom(1/1.2)} aria-label="Zoom out">−</button>
            <button onClick={fitWidth} aria-label="Fit to screen">Fit</button>
            <button onClick={() => adjustZoom(1.2)} aria-label="Zoom in">+</button>
          </div>
          <span className="pp-hint">Download the PDF, then attach it to your client email.</span>
          <button onClick={onClose} className="pp-btn pp-btn-ghost">{closeLabel || "Close"}</button>
          {onShowBoq && (
            <button onClick={onShowBoq} className="pp-btn pp-btn-ghost" title="View and download the quote">
              <ClipboardList size={12}/> Quote
            </button>
          )}
          <button onClick={downloadBackup} className="pp-btn pp-btn-ghost" title="Download a copy of this drawing's data for your records.">Data copy (.json)</button>
          <button onClick={emailClient} className="pp-btn pp-btn-email"><Mail size={12}/> Email client</button>
          <button onClick={onPrint} className="pp-btn pp-btn-email"><Printer size={12}/> Print</button>
          <button onClick={downloadPDF} disabled={pdfBusy} className="pp-btn pp-btn-primary" style={pdfBusy ? { opacity: 0.6, cursor: "wait" } : undefined}>
            <Download size={12}/> {pdfBusy ? "Building…" : "Download PDF"}
          </button>
        </div>
      </div>

      <div className="pp-pages"
           onPointerDown={onPagesPointerDown}
           onPointerMove={onPagesPointerMove}
           onPointerUp={onPagesPointerUp}
           onPointerCancel={onPagesPointerUp}
           style={{ touchAction: "pan-x pan-y" }}>
        <div className="pp-scale" style={{ transform: `scale(${zoom})`, transformOrigin: "top center" }}>
          {sheets.map((s) => (
            <div key={s.id} className="print-page">
              <PrintSheet
                meta={{ ...meta, sheetName: s.name, drawingNumber: s.drawingNumber || meta.drawingNumber, ...(isWallSheet(s) ? { scale: wallScaleLabel(s.wall) } : {}) }}
                notes={s.notes || notes}
                bgImage={s.bgImage}
                wall={isWallSheet(s) ? s.wall : null}
                wallName={s.name}
                placed={s.placed} wires={s.wires} annotations={s.annotations}
                legendItems={legendFor(s.placed)}
                colourMode={colourMode}
                wireStrength={wireStrength}
                symbolScale={typeof s.symbolScale === "number" ? s.symbolScale : symbolScale}
                DRAW={DRAW}
                onPlanError={onPlanError}
              />
            </div>
          ))}
        </div>
      </div>

      <style>{`
        #print-root{position:fixed; inset:0; z-index:60; background:rgba(15,23,42,.5); overflow:auto; font-family:var(--font-inter),system-ui,sans-serif}
        #print-root .pp-notice{margin-top:4px; font-size:12px; font-weight:600; color:#7A3E00}
        #print-root .pp-chrome{position:sticky; top:0; z-index:2; background:#fff; border-bottom:1px solid #e2e8f0; padding:12px 20px; display:flex; align-items:center; justify-content:space-between; gap:16px}
        #print-root .pp-eyebrow{font-size:10px; letter-spacing:.3em; text-transform:uppercase; color:#64748b}
        #print-root .pp-title{font-size:14px; font-weight:600; margin-top:2px; color:#0f172a}
        #print-root .pp-actions{display:flex; align-items:center; gap:12px}
        #print-root .pp-hint{font-size:10px; color:#64748b}
        #print-root .pp-hint b{color:#0f172a}
        /* One treatment for every button in this bar, matching the editor toolbar
           and the dashboard nav: neutral at rest, solid teal with a dark navy
           label on hover. The -ghost / -email / -primary classes are kept on the
           markup but all share this now, so the bar reads as one set. */
        #print-root .pp-btn{display:flex; align-items:center; gap:6px; padding:7px 14px; border-radius:7px; font-size:10px; letter-spacing:.08em; text-transform:uppercase; font-weight:600; border:none; cursor:pointer; background:#f1f5f9; color:#1e293b; transition:background .15s ease, color .15s ease}
        #print-root .pp-btn:hover:not(:disabled){background:#2C97A8; color:#1A2530}
        #print-root .pp-pages{display:flex; flex-direction:column; align-items:center; padding:32px}
        #print-root .pp-scale{display:flex; flex-direction:column; align-items:center; gap:32px; will-change:transform}
        #print-root .pp-zoom{display:flex; align-items:center; gap:2px; background:#f1f5f9; border-radius:7px; padding:2px}
        #print-root .pp-zoom button{min-width:30px; height:28px; border:none; background:transparent; color:#1e293b; font-size:14px; font-weight:700; border-radius:5px; cursor:pointer; padding:0 6px}
        #print-root .pp-zoom button:hover{background:#e2e8f0}
        #print-root .print-page{width:${SHEET.width}px; height:${SHEET.height}px; background:#fff; box-shadow:0 20px 50px -10px rgba(0,0,0,.5); flex:none}

        @media print {
          @page { size: A3 landscape; margin: 0; }
          html, body { background:#fff !important; }
          body > div:not(#print-root){ display:none !important; }
          #print-root{ position:static !important; inset:auto !important; background:#fff !important; overflow:visible !important; }
          #print-root .pp-chrome{ display:none !important; }
          #print-root .pp-pages{ display:block !important; padding:0 !important; gap:0 !important; }
          #print-root .pp-scale{ transform:none !important; display:block !important; gap:0 !important; }
          #print-root .print-page{
            box-shadow:none !important;
            width:${SHEET.width}px !important; height:${SHEET.height}px !important;
            overflow:hidden;
            page-break-after:always; break-after:page;
          }
          #print-root .print-page:last-child{ page-break-after:auto; break-after:auto; }
          #print-root .print-page *{ -webkit-print-color-adjust:exact !important; print-color-adjust:exact !important; }
        }
      `}</style>
    </div>,
    document.body
  );
}

// A non-interactive version of the Sheet used by Print Preview.
function PrintSheet({ meta, notes, bgImage, placed, wires, annotations, legendItems, colourMode, wireStrength, symbolScale = 1, DRAW, onPlanError, wall = null, wallName = "" }) {
  return (
    <div style={{
      width: SHEET.width, height: SHEET.height,
      background: "#ffffff", color: "#0a0a0a",
      position: "relative",
      fontFamily: "ui-sans-serif, system-ui, -apple-system, sans-serif",
    }}>
      <div style={{
        position: "absolute",
        left: SHEET.margin, top: SHEET.margin,
        width: SHEET.width - SHEET.margin*2,
        height: SHEET.height - SHEET.margin*2,
        border: "1px solid #0a0a0a",
      }}/>
      <LegendColumnStatic legendItems={legendItems} colourMode={colourMode} wires={wires} wireStrength={wireStrength} zones={legendZones(annotations)} />
      <NotesColumnStatic notes={notes} />
      <DrawingAreaStatic
        DRAW={DRAW}
        bgImage={bgImage}
        placed={placed} wires={wires} annotations={annotations}
        colourMode={colourMode}
        wireStrength={wireStrength}
        symbolScale={symbolScale}
        onPlanError={onPlanError}
        wall={wall}
        wallName={wallName}
      />
      <TitleBlockStatic meta={meta} />
    </div>
  );
}

function LegendColumnStatic({ legendItems, colourMode, wires = [], wireStrength, zones = [] }) {
  const [bodyRef, level, more] = useLegendFit(legendKey(legendItems, wires, zones));
  const f = LEGEND_FITS[level];
  return (
    <div style={legendColumnStyle(false)}>
      <SheetColumnHeader padL={14} padR={12} padT={12}>Electrical Legend</SheetColumnHeader>
      <div ref={bodyRef} data-legend-body="" style={LEGEND_BODY}>
        {legendItems.length > 0 && (
          <div style={{ fontSize: 8.5, color: "#404040", marginBottom: f.ukGap, letterSpacing: "0.06em" }}>
            UK ARCHITECTURAL · TO BE READ IN COLOUR
          </div>
        )}
        <div style={legendList(f, f.cols > 1 ? f.gap : 0)}>
          {legendItems.map(({ id, symbolId, symbol, meta, item }) => {
            const cols = resolveColours(symbolId || id, colourMode);
            return (
              <div key={id} data-legend-row="" style={legendRow(f)}>
                <svg viewBox={VIEWBOX} width={f.icon} height={f.icon}
                     style={{ color: cols.body, "--feeder": cols.feeder }}>
                  {symbolGlyph(symbol, false, item)}
                </svg>
                <div style={f.cols > 1 ? { minWidth: 0 } : undefined}>
                  <div style={legendName(f)}>
                    {meta.description}
                  </div>
                  {meta.height && <div style={legendSub(f)}>{legendHeight(meta.height)}</div>}
                </div>
              </div>
            );
          })}
          <LegendLines wires={wires} colourMode={colourMode} wireStrength={wireStrength} f={f} />
          <LegendZones zones={zones} idPrefix="zone-leg-print" f={f} />
        </div>
        <LegendMore more={more} />
      </div>
      <LayoutNote />
    </div>
  );
}

function NotesColumnStatic({ notes }) {
  return (
    <div style={{
      position: "absolute",
      right: SHEET.margin, top: SHEET.margin,
      width: SHEET.notesWidth,
      height: SHEET.height - SHEET.margin * 2 - SHEET.titleHeight - 8,
      borderLeft: "1px solid #0a0a0a",
      padding: "12px 14px",
      overflow: "hidden",
    }}>
      <SheetColumnHeader padL={14} padR={14} padT={12}>Installation Notes</SheetColumnHeader>
      <div className="pw-notes" style={{ fontSize: 9, color: "#262626", lineHeight: 1.5 }}
           dangerouslySetInnerHTML={{ __html: notesToHtml(notes) }} />
    </div>
  );
}

function DrawingAreaStatic({ DRAW, bgImage, placed, wires, annotations, colourMode, wireStrength, symbolScale = 1, onPlanError, wall = null, wallName = "" }) {
  const imageDisplay = useMemo(
    () => (bgImage ? planBox(DRAW, bgImage) : null),
    [bgImage, DRAW.w, DRAW.h]
  );
  const wireLook = wireStyle(wireStrength, colourMode);

  return (
    <div data-plan-area="" style={{
      position: "absolute",
      left: DRAW.x, top: DRAW.y, width: DRAW.w, height: DRAW.h,
      background: "#ffffff", border: "1px solid #0a0a0a", overflow: "hidden",
    }}>
      {bgImage && imageDisplay && (
        <img src={bgImage.src} alt="plan" onError={onPlanError}
             style={{
               position: "absolute",
               left: imageDisplay.x, top: imageDisplay.y,
               width: imageDisplay.w, height: imageDisplay.h,
               display: "block",
             }}/>
      )}
      {wall && <WallBackdrop wall={wall} name={wallName} />}
      <ScaleBar bg={bgImage} scale={wall ? wallScaleOf(wall) : null} />
      <svg width={DRAW.w} height={DRAW.h}
           style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
        <ZoneLayer annotations={annotations} idPrefix="zone-pat-print"/>
        {(() => {
          const byId = new Map(placed.map((p) => [p.id, p]));
          return wires.map(w => {
            const pts = linePoints(w, byId, (s) => symbolGap(48 * symbolScale * (s.scale ?? 1)));
            if (!pts) return null;
            const look = lineLook(w, wireStrength, colourMode);
            return <g key={w.id}><LineMark pts={pts} w={w} look={look} stroke={look.colour} width={look.width}/></g>;
          });
        })()}
        {annotations.filter(isNote).map(a => {
          const stroke = colourMode === "mono" ? "#0a0a0a" : "#dc2626";
          const dx = a.anchorX - a.x;
          const dy = a.anchorY - a.y;
          const len = Math.hypot(dx, dy);
          const ux = len > 0 ? dx / len : 0;
          const uy = len > 0 ? dy / len : 0;
          const startX = a.x + ux * 18;
          const startY = a.y + uy * 6;
          const ah = 6;
          const angle = Math.atan2(dy, dx);
          const ax1 = a.anchorX - ah * Math.cos(angle - Math.PI/7);
          const ay1 = a.anchorY - ah * Math.sin(angle - Math.PI/7);
          const ax2 = a.anchorX - ah * Math.cos(angle + Math.PI/7);
          const ay2 = a.anchorY - ah * Math.sin(angle + Math.PI/7);
          return (
            <g key={a.id}>
              <line x1={startX} y1={startY} x2={a.anchorX} y2={a.anchorY}
                    stroke={stroke} strokeWidth={1.3}/>
              <polygon points={`${a.anchorX},${a.anchorY} ${ax1},${ay1} ${ax2},${ay2}`} fill={stroke}/>
            </g>
          );
        })}
        {placed.map(item => {
          const sym = findSymbol(item.symbolId);
          if (!sym) return null;
          const itemScale = item.scale ?? 1;
          const itemSize = 48 * symbolScale * itemScale;
          const half = itemSize / 2;
          const cols = resolveColours(item.symbolId, colourMode);
          return (
            <g key={item.id}
               transform={`translate(${item.x - half} ${item.y - half}) rotate(${item.rotation} ${half} ${half})`}>
              <svg data-sym-glyph="" data-sym-flip={item.flip ? "" : undefined} x={0} y={0} width={itemSize} height={itemSize} viewBox={VIEWBOX}
                   style={{ color: cols.body, "--feeder": cols.feeder, overflow: "visible" }}>
                {symbolGlyph(sym, item.flip, item)}
              </svg>
              {item.label && (
                <text x={half} y={itemSize + 9} fontSize={9} textAnchor="middle"
                      fill="#171717" fontFamily="ui-sans-serif, system-ui, sans-serif" fontWeight="600"
                      transform={`rotate(${-item.rotation} ${half} ${itemSize + 9})`}>
                  {item.label}
                </text>
              )}
            </g>
          );
        })}
        {annotations.filter(isNote).map(a => {
          const stroke = colourMode === "mono" ? "#0a0a0a" : "#dc2626";
          const lines = a.text.split("\n").flatMap(line => wrapText(line, 22));
          const padding = 4;
          const lineHeight = 11;
          const textW = Math.max(60, ...lines.map(l => estimateWidth(l, 8.5)));
          const textH = lines.length * lineHeight + padding * 2 - 2;
          return (
            <g key={a.id + "-text"}>
              <rect
                x={a.x - textW/2 - padding}
                y={a.y - textH/2}
                width={textW + padding*2}
                height={textH}
                rx={3}
                fill="rgba(255,255,255,0.95)"
                stroke={stroke}
                strokeWidth={1}
                strokeDasharray="4 2.5"
              />
              {lines.map((line, i) => (
                <text
                  key={i}
                  x={a.x}
                  y={a.y - textH/2 + padding + lineHeight * (i + 1) - 2}
                  fontSize={8.5}
                  textAnchor="middle"
                  fill={stroke}
                  fontWeight={600}
                >{line}</text>
              ))}
            </g>
          );
        })}
        {annotations.filter(isCallout).map(c => <CalloutMark key={c.id} c={c} colourMode={colourMode}/>)}
      </svg>
    </div>
  );
}

/* The print sheet. Deliberately the SAME component as the working sheet --
 * html2canvas photographs this DOM for the PDF, so the two must not drift. */
function TitleBlockStatic({ meta }) {
  const tb = useProjectTitleBlock() || DEFAULT_TITLEBLOCK;
  return (
    <MastheadFrame>
      <Masthead tb={tb} meta={meta} />
    </MastheadFrame>
  );
}






