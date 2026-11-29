# Test plan: back box split by box type, and zone patterns

Branch **quote-boxes-zone-patterns**, on the **stripe-plotwire-test** link. Use
**test accounts only**. About 15 minutes. Nothing to run in Supabase.

**Before you start:** close every Plotwire tab that was open before the test
link was updated, then open it fresh (or press **Ctrl+F5**).

## What's in it, in plain English

### A. Back box split

- **Every split row is now a full box type.** Each has its own gang (1G, 2G,
  3G), depth (16, 25, 35, 47mm), material, count and price each.
  - For example, "2G 35mm × 3" can split into:
    - 2G 35mm metal × 1 (the row's own type);
    - 2G 47mm metal × 1;
    - 1G 25mm dry-lining × 1.
  - The line on the quote then reads "1 × 2G 35mm metal, 1 × 2G 47mm metal,
    1 × 1G 25mm dry-lining", and each type is priced on its own.
- **The row's own count is said in words.** The bare "×1" next to Metal is
  gone.
  - The row now says, for example, "**1 left of 3**": the 3 boxes in the row,
    less those split off below.
  - If the split rows add up to more than the row's count, it says so, for
    example "split rows add up to 4, more than 3".
- **A new split row** starts as one box of the row's size, in a material the
  row hasn't got yet. Change its gang, depth, material and count as needed.
- **Quotes split before this change don't change:** same lines, prices and
  totals. A part saved then (just a material) still takes its row's gang and
  depth, as it always did.

### B. Zone patterns

- **32 different zones on a floor.**
  - The first 8 zones on a floor take the eight colours plain.
  - The next 8 take the same colours with diagonal stripes, then cross-hatch,
    then dots.
  - A colour-and-pattern pair that's free (for example after a zone is deleted)
    is used first.
- **A Pattern choice beside Colour:** Plain, Stripes, Cross-hatch or Dots.
  - In the zone bar, as four small squares in the zone's own colour.
  - In the Inspector, named.
- **Patterns stay see-through.** The zone's colour shows lightly, with the
  stripes or dots a little stronger in the same colour. The plan and the
  symbols show through as before.
- **The legend square shows the pattern** for a zone ticked In legend.
- **Print and PDF** show the patterns as on screen.
- **Zones drawn before this change stay plain** and draw exactly as they did.

### Nothing else changed

I compared existing work before and after this change:
- **Two quotes:** Plot 7 and Plot 9, the second with a back box split saved
  the old way. The quote screen, client quote and materials list are
  identical, with the same totals.
- **Two drawings:** one with plain zones, callouts and notes, and one without.
  The on-screen drawing, legend, print pages and every pixel of the PDF are
  identical.

## Steps

### A. Back box split

1. Open a drawing's **Quote** and open **Back boxes**. Pick a row with 3 or
   more boxes (say 2G 35mm × 3).
2. Press **Split** twice. Two rows appear under it, each with gang, depth,
   material and a count.
3. Set the first to **2G**, **47mm**, **Metal**, × **1**, and the second to
   **1G**, **25mm**, **Dry-lining**, × **1**.
4. The row above says **1 left of 3**.
   - Give each type a price. Each row's total uses its own price.
   - The line reads "1 × 2G 35mm metal, 1 × 2G 47mm metal, 1 × 1G 25mm
     dry-lining".
5. Change a split row's count to **5**. The row above says the split rows add
   up to more than its count. Put it back to 1.
6. **Preview**: the client quote and the materials list list each box type with
   its count on the Back boxes line.
7. **Remove** (×) a split row: its boxes go back to the row's own type.
8. **An older quote with a split:** open one split before today. Its lines,
   prices and total are as they were.

### B. Zone patterns

9. On a floor, draw nine zones (**Z**, click the corners, click the first
   corner again).
   - The first eight are plain, in eight colours.
   - The ninth is **red with stripes**.
10. Select a zone.
    - In the bar, press the **cross-hatch** square: the zone is cross-hatched,
      still see-through.
    - In the Inspector, pick **Dots**.
    - Pick **Plain** to go back.
11. Tick **In legend** on a patterned zone. Its legend square shows the
    pattern.
12. **Save / Print → Download PDF.** The patterns, the legend squares and the
    see-through look are as on screen. **Print** is the same.
13. **Undo** (Ctrl+Z) steps back through pattern changes, as with colour.
14. **An older drawing with zones:** open one drawn before today. Its zones are
    plain and look the same as before.

## If something's wrong

Note the step number and what you saw (a screenshot helps). To go back, don't
merge.
