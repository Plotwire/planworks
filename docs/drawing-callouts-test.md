# Test plan: callouts on drawings

Branch **drawing-callouts**, on the **stripe-plotwire-test** link. Use **test
accounts only**. About 15 minutes on a laptop, plus 5 on an iPad. Nothing to
run in Supabase.

**Before you start:** close every Plotwire tab that was open before the test
link was updated, then open it fresh (or press **Ctrl+F5**).

## What's in it, in plain English

- **A Callout tool** in the drawing toolbar, between Duct and Select several.
  The keyboard key is **C**.
- **Placing one:** tap the spot you want to point at, then tap where the box
  should go, and type.
  - Enter or **Done** finishes it.
  - The tool then goes back to Select, the same as Duct does.
- **How it looks:**
  - The box has a dashed outline, rounded corners and bold text on white.
  - A straight arrow runs from the box to the spot.
  - Long text wraps onto more lines, and the box grows to fit it.
- **Selecting a callout** shows a bar over the top of the drawing with:
  - its text;
  - Black, Teal and Red;
  - **Delete** and **Done**.
  The Inspector on the right shows the same choices.
- **Changing a selected callout on the drawing:**
  - Drag the box to move it. The arrow tip stays on its spot.
  - Drag the **round dot** to move the arrow tip.
  - Drag the **square corner** to resize the box.
- **Colour:** Black (to start), Teal or Red.
  - A new callout uses the colour you picked last.
  - On a black-and-white drawing (the palette button), callouts are black like
    everything else.
- **Same as everything else you draw:** callouts work on every floor, undo and
  redo, save with the drawing, and save offline like any other change.
- **Print and PDF** match the screen.
  - In the PDF they're sharp at any zoom, drawn as lines like the symbols.
  - They sit on top of the symbols, as on screen.
- **Callouts are never counted in the quote.**
- **An empty callout isn't kept.** If you click away without typing anything,
  it goes.
- **iPad:** tap, tap, then type.
  - While placing one, a one-finger drag still pans and a pinch still zooms.
  - If the keyboard doesn't come up by itself, tap the text box in the bar.
- **Nothing else on the drawing changes.** I made the PDF of an existing
  drawing before and after this change and compared every pixel: identical.
  The print page and the on-screen drawing are identical too.

## Steps

### A. Placing callouts

1. **First callout.**
   - Open a drawing with some symbols and press **Callout**. The yellow bar
     says "click the spot to point at, then where the box goes".
   - Click a light switch, then click a little way off. A box appears with an
     arrow to the switch, the tool is back on **Select**, and the text box at
     the top has the cursor in it.
   - Type `Check height with client`. The words appear in the box as you type.
     Press **Enter**.
2. **A red one.**
   - Press **C** on the keyboard. In the yellow bar pick **Red**.
   - Click a spot, click where the box goes, type `Existing supply here`, and
     press **Done**.
3. **Changing your mind.** Press **Callout**, click a spot, then press
   **Cancel** (or Esc). Nothing is added.
4. **An empty one.** Place a callout, then click away without typing. It
   disappears.

### B. Changing a callout

5. Click a callout. The bar shows its text. Change the text, then change the
   colour to **Teal**.
6. Drag the box. The arrow follows it, and the tip stays on its spot.
7. Drag the **round dot** to point the arrow somewhere else.
8. Drag the **square corner**: the box gets wider or narrower and the text
   re-wraps. It can't be made smaller than its text.
9. **Delete** removes it, and **Ctrl+Z** brings it back. Ctrl+Z and Ctrl+Y
   also step back and forward through moves, resizes, colour changes and text
   changes.

### C. Floors, saving, offline

10. Add a callout on another floor and switch between floors. Each keeps its
    own callouts.
11. Save, close the drawing and open it again. The callouts are still there.
12. On the iPad, add a callout with no signal (aeroplane mode), then turn the
    signal back on. It saves like any other change.

### D. Print and PDF

13. **Save / Print.** The preview shows the callouts exactly as on screen.
    - **Download PDF:** same places and colours, and sharp when you zoom in.
    - **Print:** the same.
14. Switch the drawing to black and white (the palette button). The callouts
    are black.

### E. Quote

15. Open **Quote**. The callouts add nothing, and the counts are as before.

### F. iPad

16. Tap **Callout**, tap a spot, tap where the box goes, type with the on-screen
    keyboard, then tap **Done**.
17. While placing one, drag with one finger: the drawing pans. Pinch: it zooms.
18. Select a callout and drag the box, the round dot and the square corner with
    your finger.

### G. Nothing else changed

19. Open a drawing made before today and press **Download PDF**. It looks
    exactly as it always has.

## Worth knowing

- The older **Note** (keyboard **N**, a red box with an arrow) is still there,
  unchanged. Callouts are separate from it.
- Callouts are marks on the drawing only. They don't count, size or price
  anything.

## If something's wrong

Note the step number and what you saw (a screenshot helps). To go back, don't
merge.
