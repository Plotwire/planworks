# Test plan: zone charts

Branch **drawing-zones**, on the **stripe-plotwire-test** link. Use **test
accounts only**. About 15 minutes on a laptop, plus 5 on an iPad. Nothing to
run in Supabase.

**Before you start:** close every Plotwire tab that was open before the test
link was updated, then open it fresh (or press **Ctrl+F5**).

## What's in it, in plain English

- **A Zone tool** in the drawing toolbar, between Callout and Select several.
  The keyboard key is **Z**.
  - While drawing, a yellow bar shows (like Duct) with **Cancel** and **Done**.
- **Drawing a zone:**
  - Click round the corners of the area.
  - To close the shape, click the **first corner** again, double-click the
    last corner, or press **Enter** or **Done**.
  - **Esc** cancels, and **Backspace** takes off the last corner.
  - Each side snaps exactly horizontal, vertical or 45° when it's close to
    one. Hold **Shift** to force it.
  - After one zone the tool goes back to Select.
- **After closing:**
  - The zone takes the next colour not yet used on that floor: red, orange,
    yellow, green, blue, purple, pink, grey.
  - It's named "Zone 3" (zones are numbered across the whole building). The
    name box has the cursor in it with the name picked out, so you just type
    "Zone 3 – First floor west".
- **How it looks:**
  - A see-through fill (30%) with a solid outline in the same colour.
  - The name sits in a white label inside the zone, so it's never covered by
    the fill. On an L-shaped zone the label still goes inside it.
- **Zones sit underneath everything:** symbols, wires, ducts, callouts and
  notes all show on top and can still be clicked.
- **A zone selected** shows a bar over the drawing with:
  - its name;
  - the eight colours;
  - **In legend**;
  - **Delete zone** and **Done**.
  The Inspector on the right has the same, plus a **Shading** slider (10–60%).
- **Changing a selected zone:**
  - Drag inside it to move the whole zone.
  - Drag a **round corner** to move that corner.
  - Drag or tap a **+** on a side to add a corner there.
  - Tap a corner to choose it (it gets a ring), then **Remove corner** (or the
    Delete key) takes it out. A zone keeps three corners at least.
- **Moving a zone by mistake:** a zone that isn't selected can't be dragged.
  Tap it first to pick it. A drag on an unselected zone pans the drawing as
  usual.
- **Show in legend:** tick **In legend** and the drawing's legend lists it with
  a coloured square and its name. Only ticked zones are listed.
- **Same as everything else you draw:** zones work on every floor, undo and
  redo, save with the drawing, and save offline like any other change.
  - Cropping the plan or sending it at a new scale moves the zones with it.
- **Print and PDF** match the screen, see-through, with the overlaps mixing.
- **Zones are never counted in the quote.**
- **iPad:**
  - Tap each corner, and double-tap the last one (or tap Done) to close.
  - A one-finger drag still pans while you're drawing.
- **Nothing else on the drawing changes.** I compared two existing drawings
  before and after this change, one with callouts on two floors and one
  without. The PDF pixels, the print pages, the on-screen drawing and the
  legend all came out identical.
- **Also fixed on the Callout bar:** its words no longer change between the
  two taps. On a narrow screen the changing words could make the bar change
  height, shifting the drawing between taps.

## Steps

### A. Drawing zones

1. **First zone.**
   - Open a drawing with symbols and press **Zone** (or **Z**). The yellow
     bar shows.
   - Click four corners round a room, then click the first corner again.
   - The room shades red, the tool is back on **Select**, and the name box at
     the top has "Zone 1" picked out. Type `Zone 1 – Ground floor east`, then
     press **Enter**.
2. **Second zone.** Press **Z** again and draw a second area next to the first.
   - Double-click the last corner to close it.
   - It's orange, and it's called "Zone 2".
3. **Straight sides.** While drawing, click a corner slightly off level with
   the previous one: the side snaps exactly level. Hold **Shift** to force a
   side straight.
4. **Changing your mind.**
   - Press **Z**, click two corners, then **Backspace**: one goes.
   - Press **Esc**: the shape goes and the tool is back on Select.

### B. Changing a zone

5. **Pick it.**
   - Drag inside a zone that isn't selected: the drawing pans and the zone
     doesn't move.
   - Tap it: it's selected, with handles on the corners and a + on each side.
6. **Name and colour.**
   - Change the name in the bar, and pick **Blue**.
   - In the Inspector, slide **Shading** up and down.
7. **Reshape it.**
   - Drag a round corner.
   - Drag a + out to make a new corner, or tap a + to add one in the middle of
     the side.
   - Tap a corner (it gets a ring), then **Remove corner**.
8. **Move it.** Drag inside the selected zone: the whole zone moves.
9. **Still on top.** Click a symbol inside a zone: the symbol is selected, not
   the zone.
10. **Undo.** **Delete zone** removes it, and **Ctrl+Z** brings it back. Ctrl+Z
    and Ctrl+Y also step through drawing a zone, moving it, reshaping it and
    changing its colour.

### C. Legend, floors, saving

11. Tick **In legend** on one zone. The drawing's legend lists it, with its
    coloured square and name. The other zone isn't listed.
12. On another floor, draw a zone. It starts red again (colours are per floor)
    and is numbered on from the others ("Zone 3").
13. Save, close the drawing and open it again. The zones are all still there.
14. On the iPad, draw a zone with no signal (aeroplane mode), then turn the
    signal back on. It saves like any other change.

### D. Print and PDF

15. **Save / Print.** The preview shows the zones as on screen: see-through,
    with the labels and the legend entry.
    - **Download PDF:** the same, with the colours mixing where two zones
      overlap.
    - **Print:** the same.

### E. Quote

16. Open **Quote**. The zones add nothing, and the counts are as before.

### F. iPad

17. Tap **Zone**, then tap the corners. Drag with one finger part-way through:
    the drawing pans and no corner is added. Double-tap the last corner to
    close it, then type a name.
18. Select the zone and drag a corner and a + with your finger.

### G. Nothing else changed

19. Open a drawing made before today and press **Download PDF**. It looks
    exactly as it always has.

## Worth knowing

- Zones are marks on the drawing only. They don't count, size or price
  anything.
- On a black-and-white drawing (the palette button) zones keep their colours,
  because colour is the point of a zone chart.

## If something's wrong

Note the step number and what you saw (a screenshot helps). To go back, don't
merge.
