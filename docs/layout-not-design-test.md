# Test plan: "layout, not design" wording

Branch **layout-not-design**, on the **stripe-plotwire-test** link. Use **test
accounts only**. About 10 minutes. Nothing to run in Supabase.

**Before you start:** close every Plotwire tab that was open before the test
link was updated, then open it fresh (or press **Ctrl+F5**).

## What's in it, in plain English

- **No design, certification or compliance wording in the app:**
  - The smoke detector's legend line is just "Smoke Detector". The old
    "(Grade D2, Cat LD3)" is gone.
  - The beacon and fire alarm power supply no longer quote EN 54 numbers.
  - Older drawings that never had installation notes used to fall back to
    wording that specified a BS 5839 fire alarm grade, mounting heights to
    Approved Document M and "in accordance with BS 7671". They now show:
    "IMPORTANT NOTE — Layout drawing only, showing the positions of
    client-required items. Positions, products and design to be confirmed by
    the installing contractor." New drawings still start with blank notes.
  - The Symbols panel heading is "ELECTRICAL LEGEND" (was "MEP LEGEND"). A new
    drawing's sheet name is "Ground Floor Electrical Layout" (was "Ground Floor
    MEP Plan").
  - The Zone tool's tooltip says zones are drawing marks only and that how
    they're laid out is the user's to decide. It no longer says "fire alarm
    zone charts".
  - A new quote's supplier note reads "Goods to be to current British
    Standards; supplier to confirm suitability." (was "Goods to comply with BS
    7671…"). Quotes already made keep their own notes, word for word.
- **Every drawing's legend now ends with a small line:** "Layout drawing:
  indicative positions only, not a design." It shows on screen, in print and
  in the PDF.
- **Mounting heights in the legend read as typical:** "450mm AFL typ.". Words
  like "Ceiling" or "Per location" are unchanged.
- **Terms of Service, new clause 5.7:** "Fire alarm symbols, zones and zone
  charts are layout aids only. They show the positions and areas you choose,
  nothing more. The design, zoning and compliance of any fire detection and
  alarm system (for example with BS 5839) are the responsibility of you or a
  competent designer. Plotwire does not check, approve or certify them."
- **Terms version is now 2026-11-29.** Every existing account sees the
  acceptance page once, with the same two tick boxes as now, then carries on as
  normal.

## Steps

1. **Accepting again.** Sign in with an existing test account. The terms page
   appears once, with the same two tick boxes. Tick both and carry on. Sign out
   and in again: it doesn't appear a second time.
2. **The Terms.** Open **/terms**. It shows "Version 2026-11-29" and clause
   **5.7** about fire alarm symbols, zones and zone charts.
3. **A drawing with a smoke detector.**
   - The legend says "Smoke Detector".
   - Heights read "… typ.".
   - The last line of the legend is "Layout drawing: indicative positions
     only, not a design."
   - The Symbols panel heading says ELECTRICAL LEGEND.
4. **Print and PDF.** **Save / Print**, then **Download PDF**. The same legend
   line is at the foot of the legend on every floor.
5. **A long legend.** On a drawing with many symbol types, the line still sits
   at the bottom of the legend column. If a legend is ever long enough to reach
   it, the legend runs under the line rather than through it.
6. **A new drawing.** Its sheet name is "Ground Floor Electrical Layout".
7. **Zone tool.** Hover the **Zone** button: the tip says zones are drawing
   marks only.
8. **A new quote.** The supplier notes say "Goods to be to current British
   Standards; supplier to confirm suitability." An older quote's notes are as
   they were.

## The marketing site

The site isn't part of this branch. Its page (`plotwire-site\index.html`) was
edited on this computer and not deployed. It's yours to check and deploy with
`vercel --prod`. The changed lines are in `Claude outputs\plotwire-site-index.diff`.

## If something's wrong

Note the step number and what you saw (a screenshot helps). To go back, don't
merge.
