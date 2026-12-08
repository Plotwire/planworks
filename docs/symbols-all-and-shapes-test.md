# My symbols / All symbols, and the custom box and circle: test steps

Branch `symbols-all-and-shapes`. Test on the test link (stripe-plotwire-test).

## A) My symbols | All symbols

1. Open any drawing. At the top of the **Symbols** panel there's a switch: **My symbols | All symbols**.
2. Tap **All symbols**.
   - Every approved symbol shows, by category, each with its count (e.g. Sockets & power 41).
   - Categories start shut. Tap a category's name to open it; tap again to shut it.
   - A row of chips (Sockets & power, Lighting...) sits under the search. Tap **Custom symbols**: that category opens and the panel scrolls to it.
   - The link at the bottom reads **Choose My symbols…**.
3. Drag a symbol you haven't ticked (e.g. **Isolator Switch**) onto the drawing.
   - It places as usual and shows under **Recent**.
   - Tap **My symbols**: it is **not** added to your ticked symbols.
4. Tap, and double-tap (stamp), tiles in the All view: they behave as they do in My symbols.
5. In **My symbols**, search `isolator`.
   - Your ticked matches show first.
   - Underneath, **In the full library** lists the other matches. Drag one in: it places.
6. In **All symbols**, search `box`: matches from the whole library. Clear the search with the ×: the categories come back.
   - Search `custom` or `labelled` (in either view, and on the **Symbol library** page): both **Custom box** and **Custom circle** show.
7. Leave the panel on **All symbols**, reload the page: it opens on All symbols again (remembered on this device; another device keeps its own choice).
8. No drafts are offered in either view.
9. Repeat 2–5 on an iPad or phone (tap and drag by touch), and in dark mode.

## B) Custom box and custom circle

10. In **My symbols**, the **Custom symbols** group shows **Custom box** and **Custom circle** (every account, without ticking them).
11. Drag a **Custom box** onto the drawing. The inspector shows:
    - **Name** (e.g. `Wiska box`, up to 40 characters): used in the legend and on the quote.
    - **Text in the shape** (e.g. `WB`, up to 4 characters). Typing `WBXYZ` keeps `WBXY`.
    - **Label / Reference**, as before.
12. Type Name `Wiska box`, Text `WB`. The box shows **WB** on the drawing, and **Type** in the inspector shows it too.
13. Place 4 more boxes named `Wiska box`, one named `wiska box` (lower case), a circle named `Pump isolator` with text `PUMP`, and one box and one circle left blank.
14. Size, rotate (90° and 15°), flip, recolour, undo and redo them. The text turns with the shape, and still reads the right way round when flipped.
15. Double-tap the box tile to stamp: each new box copies the last one's Name and Text.

### Legend

16. Each different shape + name is its own legend entry, showing its text:
    - `Wiska box` (box), `Pump isolator` (circle), `Custom box` and `Custom circle` for the blank ones.
    - A circle named `Wiska box` is a separate legend entry from the boxes.
    - Other symbols' entries are unchanged.

### Quote

17. Open **Quote** → **Other**. One line per name:
    - `Wiska box` × 6 (the lower-case one counts with them), `Pump isolator` × 1, `Custom box` × 1, `Custom circle` × 1.
    - No price, product, range or description is filled in for you.
18. On the Wiska line, type a price `12.50` and change its wording to `Wiska adaptable box 150`. Total: £75.00.
19. Close the quote, add one more `Wiska box` to the drawing, reopen the quote:
    - The line is now × 7, still reads `Wiska adaptable box 150` at £12.50.
20. Delete a custom box or circle's line from the quote, then place another shape with that name: the line stays deleted (as for other symbols).

### Print, PDF, offline, Try

21. **Download → Print** and **Download PDF**: shape text is sharp and readable on the drawing and in the legend.
    - A character the PDF font can't draw (e.g. `→`) prints as `?`.
22. Go offline (aeroplane mode), add and name a shape, come back online: it saves and syncs like any symbol.
23. On a Try account, custom boxes and circles count toward the 25 Try symbols.

### Older drawings

24. Open a drawing made before this change: it looks the same on screen, in Print and in the PDF. Its quote is unchanged.

Checked locally on 8 Dec 2026:
- A plain drawing's PDF (8 everyday symbols, short legend) is pixel-identical to master (41cd351).
- Steps 2–7, 10–19 and 21 in Chrome at 1440 and 1024 wide, light and dark mode.
- After the rename to Custom: the panel group and Symbol library tab read **Custom symbols**; searching `labelled`, `custom` or `square` finds them; unnamed ones read Custom box / Custom circle in the legend, inspector and quote. A quote saved before the rename keeps its typed prices and wording.
- Not checked locally: a real iPad, offline sync, Try counting (they use the same code as other symbols).
