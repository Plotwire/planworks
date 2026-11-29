# Test plan: app consistency, round 3 (drawing editor, Sketch and Quote)

Round 3 of the app consistency plan: batch 6, on the **stripe-plotwire-test**
link. Use **test accounts only**. About 20 minutes on a laptop, plus 5 on an
iPad. Nothing to run in Supabase.

**Before you start:** close every Plotwire tab that was open before the test
link was updated, then open it fresh (or press **Ctrl+F5**).

## What's in this round, in plain English

- **The slim rail in the drawing editor.**
  - The same rail as everywhere else, but narrow (about 56px) so the drawing
    keeps its room. With a mouse the names slide out on hover; on the iPad a
    small name sits under each icon. **All drawings** is highlighted.
  - It replaces the editor's **Dashboard** button, so the top bar starts with
    the drawing's name.
  - **It never loses work.** Clicking anything on the rail goes through the
    same check the Dashboard button always used:
    - a saved drawing is saved on the way out;
    - a drawing that's never been saved asks first;
    - a view-only account is warned.
- **The slim rail in Sketch a plan.**
  - The same slim rail on Sketch's own page; its Dashboard button goes.
  - When Sketch opens over a drawing (**Edit floor plan**), it still fills the
    screen with **Back to drawing**, as before.
  - Its loading screen is the app's colour, not dark navy.
- **The same colours for the toolbar, side panels and status bar** as the rest
  of the app. They look almost the same.
  - The panel buttons in the Inspector (**+15°**, **Delete**) are now the
    app's plain buttons, in normal letters, not small grey capitals.
- **The Quote window.**
  - The app's buttons along the bottom: **Close** and **CSV** plain, and
    **Preview** and **Download PDF** teal, in normal letters.
  - **Refresh from drawing** and **Reset to presets** are in normal letters.
  - **Dark mode** now works in the Quote window. The previewed pages stay
    white, because they're the document.
- **Not changed:** the drawing itself, and every printed and PDF page. I
  checked this against master before pushing:
  - I made the plan PDF, the Client quote PDF and the Materials list PDF of
    the same drawing with master and with this round.
  - I compared every pixel of every page: **0 pixels different** on all
    three.

## Steps (laptop)

1. **Open a drawing.** On the left is the slim dark rail with All drawings
   highlighted. Hover the icons: each name slides out over the drawing. There's
   no Dashboard button in the top bar. Everything else in the top bar is as
   before.
2. **Leave a saved drawing by the rail:** move a symbol, then click
   **Presets** on the rail. It saves the drawing and opens Presets. Go back to
   the drawing: the move is still there.
3. **Leave a new drawing by the rail:**
   - Start a **New drawing**, place a symbol, click **Dashboard** on the
     rail. It asks **"This drawing hasn't been saved yet. Leave without
     saving?"**
   - **Cancel** stays on the drawing. **OK** goes to the dashboard.
4. **Help on the rail:** the Help menu opens over the drawing, and its note
   works.
5. **The drawing looks the same:** the sheet, symbols, legend, title block and
   notes are exactly as before. There's just slightly less room beside them
   (press **Fit** if you like).
6. **Inspector buttons:** select a symbol. **+15°** and **Delete** are plain
   white buttons with normal letters, and they still work.
7. **Quote:**
   - Open **Quote**. The bottom buttons are Close, CSV, Preview and Download
     PDF in the app's style.
   - Switch to dark mode (**View** → dark): the Quote window goes dark and
     stays readable. Press **Preview**: the pages stay white. Back to light.
8. **PDFs unchanged:**
   - **Download** → **Download PDF** for the plan, and **Download PDF** in
     the Quote for both the Client quote and the Materials list.
   - Compare them with copies made before this round (from the live app):
     they look identical.
9. **Sketch a plan** (from the dashboard):
   - The slim rail is on the left, and the bar starts with the sketch's
     name.
   - Click **Dashboard** on the rail: back to the dashboard.
10. **Edit floor plan** (on a drawing whose plan came from Sketch): Sketch
    opens over the drawing, filling the screen with **Back to drawing**, as
    before.

## Steps (iPad)

11. Open a drawing:
    - The slim rail shows small names under the icons.
    - Tapping a rail icon saves and leaves, as in step 2.
    - Drawing with your finger, pinch-zoom and dragging symbols all work as
      before.

## If something's wrong

Note the step number and what you saw (a screenshot helps). Nothing in the
database changes; to go back, don't merge.
