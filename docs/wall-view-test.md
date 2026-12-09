# Wall view, batch 1: the wall view sheet: test steps

Branch `wall-view`. Test on the test link (stripe-plotwire-test).

Batch 1 is the sheet itself: a wall drawn to scale from its size, on its own sheet, printing with its own scale. You can place the usual symbols on it. Equipment boxes, doors and windows, trunking, heights and the "Count on the quote" switch come in batches 2 to 5.

Start in any drawing (a new one is fine).

## A) Add a wall view

1. Under the drawing, next to the sheet tabs, the button now reads **+ Add** (it used to read + Add floor). Tap it: a small menu offers **Floor** ("Another floor plan, e.g. First floor") and **Wall view** ("One wall drawn to scale, for a wall layout").
2. Tap **Floor**: a new floor is added, as + Add floor did before. Delete it again (or keep it, it doesn't matter).
3. Tap **+ Add**, then **Wall view**. The **Add a wall view** box opens:
   - Name **Wall A** (or the next free letter), Wall length **4000** mm, Wall height **2400** mm.
   - Scale **Auto · 1:20**, with 1:10 greyed out (a 4 m wall doesn't fit A3 at 1:10; hovering says "Too big for A3 at 1:10").
   - **Faint grid on the wall** is on.
4. Type the name **Wall A, Plant room**, length **4200**, height **2700**. Auto still says 1:20.
5. Type a length of **60000**: the box says "Between 500 and 40,000 mm." in red, and **Add wall view** can't be tapped. Put **4200** back.
6. Tap **Add wall view**. A new tab **Wall A, Plant room** opens, with a small rectangle marker on its tab. On the sheet:
   - The heading **WALL A, PLANT ROOM**, and under it "Wall view · 4,200 × 2,700 mm · 1:20".
   - The wall: solid ends marked **L** and **R**, a dashed line marked **CEILING**, a heavy floor line with hatching under it marked **FLOOR**, and a faint grid every 500 mm.
   - A scale bar bottom left reading 1:20.
   - The title block's **Scale** says **1:20 @ A3**, and it can't be typed into here (hovering says it's set in the wall view's settings).
   - The bottom bar says **SHEET A3 · 1:20 @ A3**.
   - There's no **Floor plan** button on the left of a wall view.
7. Tap **+ Add**, then **Wall view** again: the name now suggests **Wall B**. Press **Esc** or **Cancel**: nothing is added.

## B) It's drawn to scale

8. Use a ruler on a printout or the PDF later (section E). At 1:20, the 4,200 mm wall is **210 mm** across on A3 and the 2,700 mm height is **135 mm**.

## C) Change the wall in the Inspector

9. With nothing selected, the **Inspector** shows **Wall view**: "4,200 × 2,700 mm at 1:20. Everything on the wall keeps its place (from the left end and the floor) when you change these.", then Length, Height, Scale and the grid switch.
10. Drag a **Double Socket** onto the wall, about halfway along and half a metre up.
11. Change **Length** to **6000** and press Enter (or tap away). The wall gets longer, Auto changes to **1:25**, and the socket stays the same distance from the left end and the floor. It stays the same size on the page.
12. **Undo**: the wall goes back to 4,200 at 1:20, the socket with it. **Redo**, then Undo again.
13. Tap **1:50**: the wall gets smaller on the page, the title block, scale bar and bottom bar all say 1:50, and the socket keeps its spot on the wall.
14. Tap **Auto · 1:20** to go back. Try **1:10**: it's greyed out while it doesn't fit.
15. Turn **Faint grid on the wall** off: the grid goes. Back on: it comes back. Each change is one Undo.
16. Type a height of **20000**: the Inspector says the allowed range and puts the old height back.
17. Pick 1:10 on a short wall (e.g. length 1500, height 1200), then make it longer (e.g. 4000). 1:10 no longer fits, so it goes back to **Auto**.

## D) No plan on a wall view

18. On the wall view, tap **Import**: a note says "A wall view is drawn from its size, so it doesn't take a plan. To import a plan, add a floor: + Add, then Floor." Nothing opens.
19. Drag a PDF or a photo from your computer onto the wall view: the same note, and nothing is imported.
20. Go to the **Ground floor** tab: Import, the Floor plan button and the title block's Scale all work as before, and the bottom bar shows the floor's own scale (e.g. NTS).

## E) Print and PDF

21. **Download**: the preview shows one page per sheet. The wall view's page has the wall, the socket, the legend (listing the socket), the scale bar, and **1:50 @ A3** (or whichever scale) in the title block. The floor's page still shows the floor's own scale.
22. **Download PDF** and open it. On the wall view's page:
    - The wall's lines and words are sharp when you zoom right in (they're drawn as lines, not a picture).
    - Measure the wall: at 1:20, 4,200 mm is 210 mm on the A3 page; at 1:50 it's 84 mm.
    - The title block shows the wall view's name and its scale.
23. **Print** (to paper or "Save as PDF") at 100% / actual size on A3: the same measurements hold.

## F) Saving and the quote

24. **Save**, reload the page and open the wall view tab: the size, scale, grid and the socket are all as you left them.
25. Open **Quote**: the socket on the wall view is counted with everything else, as on any sheet. (Batch 5 adds a switch to leave a wall view out.)
26. In a Try account, symbols on a wall view count towards the 25, as on any sheet.

## G) iPad

27. On the iPad, in both ways round: + Add opens its menu under the button, the Add a wall view box fits on the screen, and the Inspector's scale buttons are easy to tap.
28. Pinch to zoom and drag to pan on a wall view work as on a floor.

## Wording

29. Nothing new says "design". It says "wall view", "wall layout" and "indicative positions", and the legend still ends "Layout drawing: indicative positions only, not a design."
