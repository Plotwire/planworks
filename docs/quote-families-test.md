# Test plan: product families on the quote (phase 1, simplified)

Branch **quote-families**, on the **stripe-plotwire-test** link. Use **test
accounts only**. About 20 minutes on a laptop. Nothing to run in Supabase.

**Before you start:** close every Plotwire tab that was open before the test
link was updated, then open it fresh (or press **Ctrl+F5**).

## What's in it, in plain English

- **One quote line per product.**
  - Closed, a line reads "Socket outlets, 17, £xx", with a short breakdown
    such as "4 single, 10 double, 2 double USB".
  - The drawing is unchanged: you still place the exact symbol you need.
- **Opening a line (its arrow) shows only what's drawn.**
  - Each type gets one row: "Double ×10", "Single ×4", "Double USB ×2". A
    pricier version is already its own symbol, so it's its own row with its
    own price.
  - Versions that only differ by a label are one row with one price:
    "Exit signs ×6 (2 left, 3 right, 1 up)", "Downlights ×12 (10 standard,
    2 IP-rated)". The double-sided exit sign is its own symbol, so it's its
    own row.
  - **+ Add type** at the bottom adds a type that isn't drawn (rare). You type
    how many.
- **Accessories have a Finish on each row,** White unless you change it.
  - This covers sockets, spurs, DP switches, cooker switches, light switches,
    data and TV.
  - The finishes are White, Brushed chrome, Polished chrome, Black nickel,
    Antique brass, Screwless white, or Other (you type the name).
- **Split** shares a row across finishes.
  - For example, Double ×10 becomes 9 White and 1 Brushed chrome.
  - Each finish can have its own price. If you leave it blank, it uses the
    White price.
- **Gone:**
  - every dropdown option inside lines (USB type, IP, fire-rated, maintained,
    testing, neon...);
  - the Finish and Back box material bar at the top of the quote.
- **Back boxes (First Fix) are one line, counted from the accessories drawn.**
  - Open it to see a list by box type: "1G 25mm metal ×9", "2G 35mm metal
    ×13".
  - You can change any row's gang, depth, material (Metal, Dry-lining,
    Plastic, Surface) or count, and add a row.
  - Each box type has its own price.
- **One price on the closed line.** When a line has just one row (say, only
  double sockets drawn), you can type its price on the closed line. With more
  than one row it says "by type": open it to price each row.
- **The template mistakes stay fixed:**
  - 2-way, intermediate, dimmer, pull cord, external socket and keycard now
    count their symbols;
  - the PIR lighting sensor line counts the lighting PIR;
  - the ONT has its own line;
  - the repeated "Round band" line is gone.
- **Quotes you'd already started don't change.**
  - They look and total exactly as before. I checked 60 made-up old quotes
    against a frozen copy of the old quote code: every line, total, PDF page
    and CSV was identical.
  - **Switch to grouped quote** shows a preview first: the old total next to
    the new one, and anything that changes. Nothing changes until you press
    Switch.
  - After switching, **Back to the old layout** puts the quote back exactly.
- **Presets.**
  - Each family line lists **every** type, so you can set its price.
  - **+ Finish price** sets a type's price in another finish (for example,
    Double in Brushed chrome).
  - As before, presets only reach drawings started after you change them.

## Steps

### A. A quote you'd already started

1. **The old quote is unchanged.**
   - Open a drawing whose quote you started before today, and open its
     **Quote**.
   - It's exactly as before, with a teal note at the top: "This quote uses
     the old layout".
2. **The switch preview.**
   - Press **Switch to grouped quote**. Check the **total before → after**
     and the list of changes.
   - For example, an old "25mm back boxes" price now only prices the 25mm
     boxes, and the preview says so.
3. **Keep, then switch and switch back.**
   - Press **Keep the old layout**: nothing changes.
   - Switch again and confirm. Then press **Back to the old layout** (just
     above First Fix) and confirm. It's back exactly as before.

### B. A new quote

4. **A new drawing.** Start a new drawing and place:
   - 2 exit signs arrow left, 3 arrow right, 1 arrow up and 1 double-sided;
   - some double and single sockets, and one double USB;
   - a few downlights (and one IP-rated);
   - a few light switches.
5. **Open its Quote.**
   - There's no bar at the top.
   - **Emergency exit signs** reads "2 left, 3 right, 1 up, 1 double-sided",
     with "by type" in the price column.
6. **Exit signs.**
   - Open the line: two rows, **Exit signs ×6 (2 left, 3 right, 1 up)** and
     **Double-sided ×1**.
   - Give each a price; the line total adds up.
7. **Sockets.**
   - Open the line: only the types you drew, each with **Finish: White**.
   - Give Single and Double a price.
8. **Split.**
   - Press **Split** on Double. A second row appears, in Brushed chrome ×1.
     The White row now shows the rest.
   - Give Brushed chrome its own price: only that row changes.
   - The closed line now reads "... double (9 white, 1 brushed chrome) ...".
   - Change a finish to **Other** and type a name: it shows in the
     description.
9. **Add type.** Press **+ Add type**, pick Double UPS, and type 2 with a
   price: it's added to the line. Remove it with its ✕.
10. **One row = price on the line.** On a line with only one row drawn (say,
    only downlights), type the price straight into the closed line's price
    box.
11. **Back boxes.**
    - Open **Back boxes** (First Fix): one row per box type, counted from
      your accessories.
    - Change a row to **Dry-lining**, change a count, and **+ Add type** a
      3G box. Price each row.
    - **Refresh from drawing** puts typed counts back to the drawing's. The
      box types you chose stay.
12. **Preview and PDF.**
    - **Preview → Client quote**: one row per product, with the breakdown in
      its description.
    - Download the PDF: it matches the preview.

### C. Presets

13. **Presets & pricing.**
    - Family lines show "Prices for N types". Open **Socket outlets**: every
      type is listed. Give **Double** a price.
    - Press **+ Finish price**, pick Brushed chrome, and give it a price.
    - **Downlights** take one price straight on the line.
    - **Back boxes** list the usual box types to price, plus **+ Add type**
      for others.
14. **Presets on new drawings.** Start a **new** drawing with double sockets
    and open its quote: Double has your price. Split one into Brushed chrome:
    it takes your Brushed chrome price.

## Not in this phase (on purpose)

- The other families from the audit, for example external lights, fire
  system parts, door entry and care.
- Grouping the template's own lines: cable, clips, breakers and duct.

## If something's wrong

Note the step number and what you saw (a screenshot helps). Old quotes are
never changed unless you press Switch. To go back, don't merge.
