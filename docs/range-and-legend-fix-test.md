# Product / range + Description, and the legend line fix: test steps

Branch `range-and-legend-fix`. Test on the test link (stripe-plotwire-test).

## A) Quote: Product / range and Description on every row

1. Open a drawing with sockets, switches, a cooker switch, downlights and an exit sign. Open **Quote**.
2. Closed lines look as before. Open **Socket outlets** (the arrow by its description).
   - Every row has: Type ×count, **Split**, **Product / range**, **Description**, Price each, Total.
   - Both boxes start blank. Nothing is filled in for you.
3. Click the Double row's **Product / range** box. A list offers the old colours (White, Brushed chrome...), plus any ranges you've typed before. Type `White – Click Mode`.
4. Type a **Description**: `2G switched, 13A`. Type a price: `12`.
   - The line's description reads `... 2 double – 2G switched, 13A – White – Click Mode ...`.
5. Click **Split** on the Double row.
   - A new part appears under it: ↳ × [1], its own Product / range, Description and price.
   - The Double row says **1 left of 2**.
   - Type `Brushed chrome – Knightsbridge` and price `18`. Totals: £12 + £18.
   - Type a split count bigger than the row (e.g. 5): the row says **split parts add up to more than 2** in amber.
   - The × removes the part.
6. Close the Quote and open another drawing's quote. Click a Product / range box. **White – Click Mode** and **Brushed chrome – Knightsbridge** are now offered (remembered for your account).
7. Open **Cooker switches**, **Downlights**, **Emergency exit signs**, **Light switches**. Every row has the two boxes and **Split**.
   - Cooker: Description `45A DP with neon, 1-gang plate`, Product / range `White – Click Mode`. Its description reads `1 × 45A switch – 45A DP with neon, 1-gang plate – White – Click Mode`.
8. **Preview → Materials list**: the Specification column shows the description and range.
   - **Client quote** (Full detail): with different prices on one line, each part shows its price (`1 double – Brushed chrome – Knightsbridge @ £18.00`).
9. **Back boxes** are unchanged: their own gang / depth / material picker, no range boxes.

### Presets

10. **Presets & pricing → Socket outlets** (open it). Each type has its price and a **+ Range price** link.
    - Click it on Double. Type or pick a range (e.g. `White – BG Nexus`), press Enter, type a price.
    - Save the presets.
11. Start a new quote on a drawing with doubles. Open Socket outlets. Type `white – bg nexus` (any case) in Double's Product / range. The price box picks up your preset price.
    - Any other range shows the type's price greyed in the box and uses it.

### Older quotes and presets

12. A quote saved before this, with a finish set (e.g. Black nickel):
    - The finish shows as the range of the same name, with the same price.
    - The quote total is the same as before.
    - Unsplit rows left on White show a blank range, as before.
13. Presets saved with finish prices show them as range prices under the colour's name (e.g. Brushed chrome £15).

## B) Legend: the layout line never covers an entry

14. Open a drawing with a short legend (a handful of symbols). The legend looks exactly as before on screen, in **Print** and in the **PDF**.
15. Open (or make) a drawing with a long legend: about 25+ entries, including zones ticked "Show in legend".
    - On screen, in Print and in the PDF, the last entry sits above `Layout drawing: indicative positions only, not a design.`
    - Long legends get smaller symbols and text, then two columns, to fit.
16. A huge legend (80+ entries): the entries that don't fit are replaced by `N more entries not shown: too many for one legend.` It sits above the layout line.

Checked locally on 30 Nov 2026:
- A 6-entry and a 21-entry drawing's PDFs are pixel-identical to master.
- 26-, 45- and 81-entry legends never reach the line.
