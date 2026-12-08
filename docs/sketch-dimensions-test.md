# Sketch a plan: select, move, delete and hide dimensions: test steps

Branch `sketch-dimensions`. Test on the test link (stripe-plotwire-test).

Before you start, open a sketch that already has a few dimensions (any old sketch with dimensions will do), or draw a couple of walls and add 3 or 4 dimensions with the **Dimension** tool (Draw group, or the **M** key).

## A) Select and delete

1. Tool **Select**. Tap a dimension's **figure** (e.g. `4,050`). It turns teal with a light teal band behind it, and the **Inspector** shows **Dimension**: Length, Off the points, Flip side, Hide all dimensions, Delete dimension.
   - The bottom bar reads "Drag it away from the wall · Del to delete · Ctrl Z undo · Esc deselect".
2. Tap empty space or press **Esc**: it deselects. Now tap the dimension's **line** (not the figure): it selects too.
   - Its short end lines are easy to catch where they stand clear of a wall. Where an end line runs along a wall, tapping there still picks the wall, as before.
3. With a dimension selected, press **Delete**: it goes, and the schedule's **Dimensions** count drops by 1.
4. **Undo** (Ctrl Z or the Undo button): it comes back. **Redo**: it goes again. Undo once more to keep it.
5. Select it again and press **Backspace**: it goes. Undo.
6. Select it and tap **Delete dimension** in the Inspector: it goes. Undo.
7. Check nothing else changed selecting: tapping a room name still selects the room, tapping a wall still selects the wall, tapping a door still selects the door.

## B) Move it out of the way

8. Select a dimension and **drag** it away from the wall. It slides out (in grid steps when Snap is on), and a readout shows **Off the points ... mm**. Let go: it stays there.
9. Drag it back towards the wall and past it: it goes over to the other side.
10. One Undo puts a whole drag back in one go.
11. In the Inspector, type **1500** in **Off the points** and press Enter: it moves to 1,500 mm off. Undo puts it back.
12. Tap **Flip side**: it jumps to the other side at the same distance. Undo.

## C) Show dimensions on / off

13. **View → Show dimensions** (it's ticked). Untick it: every dimension disappears. None is deleted; the schedule reads e.g. **Dimensions 4 (hidden)**.
14. On the left, **Floor plan → Layers → Dimensions** shows off too. Tap it: they all come back, and **View → Show dimensions** is ticked again. These are the same switch.
15. Select a dimension and tap **Hide all dimensions** in the Inspector: they all hide.
16. Each of 13–15 can be undone with Undo.
17. With them hidden, pick the **Dimension** tool. A note says "Dimensions are hidden. The next one you place shows them all again." with a **Show dimensions** button. Place a new dimension: all of them show again (one Undo removes the new one and hides them again).
18. Hide them, **Save**, reload the page (or Open the sketch again): they're still hidden. The switch is saved with the sketch.

## D) Into the electrical drawing

19. With dimensions **showing**, tap **Use this plan** and send it to a drawing: the plan arrives with its dimensions, as before.
20. In the drawing, tap **Edit floor plan**, hide dimensions in the sketch, then tap **Use this plan** (choose **Update existing drawing** if it asks):
    - The plan comes back with no dimensions.
    - The plan stays the same size and in the same place on the sheet, and your placed symbols stay on the same spots.
21. Show them again and update once more: they're back.
22. Move a dimension further out, update the drawing: the plan shows it in its new place.

Note: in the electrical drawing, dimensions are only part of the plan picture; they can't be picked there. To hide or move them, use **Edit floor plan**, change them in the sketch, then **Use this plan** again.

## E) iPad / phone, and old sketches

23. Repeat A, B and C on an iPad with your finger: the figure and line are easy to tap, a drag moves the dimension, and the **Delete dimension** button is in the Inspector (no keyboard needed).
24. Open an older sketch saved before this change: every dimension is still there and showing, in the same place. Nothing is removed or moved until you do it.
25. Send an older sketch's plan to a drawing without touching dimensions: it looks exactly as before.
