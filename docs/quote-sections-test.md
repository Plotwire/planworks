# Test plan: quote sections and Split placement

Branch **quote-sections**, on the **stripe-plotwire-test** link. Use **test
accounts only**. About 15 minutes on a laptop. Nothing to run in Supabase.

**Before you start:** close every Plotwire tab that was open before the test
link was updated, then open it fresh (or press **Ctrl+F5**).

## What's in it, in plain English

- **Split sits next to the type name.**
  - Each row reads "Double ×4 **Split**". Split is no longer by the price,
    where it read like splitting the price.
- **Back box rows can be split too.**
  - "2G 35mm ×13 **Split**" gives, for example, 9 Metal and 4 Dry-lining.
  - Each material has its own price.
- **The quote is in clear sections, in this order:**
  1. First fix: cable, clips, back boxes, sundries.
  2. Sockets & small power: sockets, weatherproof sockets, fused spurs,
     cooker switches, flex and cooker outlets, shaver, floor boxes.
  3. Switches & controls: light switches, dimmers, pull cords, grid,
     occupancy and PIR sensors, time clocks, contactors.
  4. Lighting: downlights, pendants, surface and wall lights, LED tape,
     battens, panels, external lighting.
  5. Isolators: DP and fan isolators, rotary and enclosed isolators,
     industrial sockets.
  6. Fire & emergency: smoke/heat/CO alarms, exit signs, emergency lights,
     the fire alarm system.
  7. Data, TV & AV.
  8. Heating & ventilation: fans, thermostats, heaters, towel rails, and the
     ducting lines.
  9. Distribution: consumer units, breakers, meters, SPD.
  10. EV & renewables.
  11. Security & door entry.
  12. Other.
  13. Labour, at the end as before.
- **How sections show on screen.** Each section has a header, a subtotal and
  an arrow to fold it.
  - A section with nothing to fill in is hidden. That means its only lines
    are counted from the drawing and none are drawn, for example EV &
    renewables when no charger is drawn.
  - A section with lines to type in (consumer unit, breakers, ducting,
    labour) shows, but starts folded until something is quoted in it.
  - **Add a line to…** at the bottom puts a line in a hidden section.
- **The client quote and materials list follow the same sections.**
  - Sections with nothing in them are left off, as before.
  - "Section totals only" and the subtotal tick boxes work as before.
- **Quotes you'd already started (old layout) don't change.** If you switch
  one to grouped, it comes out in sections.
- **Grouped quotes made since this morning's release** are put into the
  sections the first time they open. Same lines, prices and total.
- **The Presets page has the same sections.**
  - Each folds, and the empty ones (Security & door entry, Other) start
    folded with "No lines yet".
  - Lines you'd added yourself go to the matching section: a line in the old
    Second Fix goes to Other, Consumer Unit to Distribution, Ducting to
    Heating & ventilation.

## Steps

### A. A new quote

1. **Sections.** Start a new drawing and place:
   - sockets and a fused spur;
   - light switches and a dimmer;
   - downlights;
   - an exit sign and a smoke alarm;
   - an extractor fan;
   - a data point.

   Open its **Quote**. The sections are in the order above, each with its
   own subtotal. **EV & renewables**, **Security & door entry** and
   **Other** aren't shown.
2. **Folding.**
   - **Distribution**, **Heating & ventilation** and **Labour** start folded
     ("8 lines", etc.). Open Distribution with its arrow and type a consumer
     unit quantity and price.
   - Fold **Sockets & small power**: it shrinks to its header and subtotal.
3. **Add a line to a hidden section.** At the bottom, **Add a line to… → EV &
   renewables**: the section appears with a blank line to fill in.
4. **Split by the type.**
   - Open **Socket outlets**: each row reads "Double ×N **Split**".
   - Press Split: a Brushed chrome row appears underneath.
5. **Back boxes.**
   - Open **Back boxes** (First fix) and press **Split** on the 2G row.
   - Set the new row to **Dry-lining** with a count, and give each material
     a price. The line's description lists both.
6. **Client quote and materials list.**
   - Press **Preview**. The client quote shows the same sections in the same
     order, with subtotals and empty sections left off.
   - Switch **Section totals only**: only the section totals.
   - Materials list: the same sections, no Labour.

### B. Quotes started before

7. **An old-layout quote** (started before families): it's exactly as
   before. **Switch to grouped quote** → the preview shows it in sections →
   Switch. **Back to the old layout** still puts it back.
8. **A grouped quote made since this morning's release:** it opens in the
   sections, with the same total as before.

### C. Presets

9. **Presets & pricing.**
   - The same sections, each foldable.
   - **Security & door entry** and **Other** are folded with "No lines yet".
     Open one and **Add item**.
   - Start a new drawing: its quote has your line in that section.

## Sections I wasn't sure about (easy to move)

- **Care** (nurse call, disabled toilet alarm) → **Other**.
- **Ducting lines** (duct, bends, grilles) → **Heating & ventilation**.
- **Electric shower, water heater, boiler, cylinder, cooker hood** →
  **Heating & ventilation**.
- **Heat pumps** → **EV & renewables**.
- **Outside tap** → **Other**.
- **Motor connection and hand dryer** → **Sockets & small power**.
- **Junction box, earth rod, bonding** → **Distribution**.
- **Main isolator, EV isolator, solar DC/AC isolators** → **Isolators**.
- **Doorbells** → **Security & door entry**.
- **Speakers, hearing loop, HDMI/AV** → **Data, TV & AV**.
- **Labour** stays as its own last section.

## If something's wrong

Note the step number and what you saw (a screenshot helps). To go back, don't
merge.
