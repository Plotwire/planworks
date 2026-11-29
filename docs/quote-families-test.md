# Test plan: product families on the quote (phase 1)

Branch **quote-families**, on the **stripe-plotwire-test** link. Use **test
accounts only**. About 25 minutes on a laptop. Nothing to run in Supabase.

**Before you start:** close every Plotwire tab that was open before the test
link was updated, then open it fresh (or press **Ctrl+F5**).

## What's in it, in plain English

- **New quotes are grouped: one line per product.**
  - For example, every exit sign is one line, "Emergency exit signs ×6",
    whatever its arrow. Its description is the breakdown: "2 left, 3 right,
    1 up".
  - The drawing is unchanged. You still place the exact symbol, and that
    symbol is what the breakdown counts.
- **The 13 product families:** socket outlets, weatherproof sockets, light
  switches, fused spurs, DP switches & isolators, cooker switches (the 45A DP
  and both cooker control units), downlights, back boxes, emergency exit
  signs, emergency lights, smoke/heat/CO alarms, data & phone outlets, and TV
  & satellite outlets.
- **Opening a line.** Each family line has an **arrow** in front of its
  description. Open it to see:
  - **What's counted:** each version drawn, with its count and price. You can
    type a different count for this quote; clear it to go back to the
    drawing's count.
  - **Prices:**
    - The **price each** is the line's Unit rate.
    - Where a version costs more or less (a double socket, a double-sided
      sign), give it **its own price**. If you leave it blank, it uses the
      price each.
  - **Options:**
    - **Priced options** can add a **+£ each** for each choice (for example,
      brushed steel +£4, USB-C +£3).
    - **Label options** only print on the quote and never change the price.
      These include exit sign direction, downlight IP rating, fire-rated,
      tilt and dimmable.
- **Your decisions are built in:**
  - Weatherproof sockets are their own line.
  - Timer, PIR, wireless and fan-boost switches are on the Light switches
    line.
  - The 45A DP and the cooker control units are one Cooker switches line,
    with neon as an option.
  - Downlights have one price.
  - Exit signs have one price, with double-sided the only priced version.
  - Clean earth and UPS sockets have their own prices.
- **Two whole-quote settings: Finish and Back box material.**
  - They're at the top of the quote, above First Fix.
  - Any line can pick its own: open it and change **Finish** or **Back
    boxes**.
- **Back boxes are one line, counted from the accessories drawn.**
  - Each accessory starts with its usual box (a double socket in a 2G 35mm,
    a light switch in a 1G 25mm, and so on).
  - Open the Back boxes line to change any of them, or set one to **No box**.
  - Plotwire only counts and prices. The sizes are yours to change.
- **The template mistakes are fixed on new quotes:**
  - External sockets, 2-way, intermediate, dimmer, pull cord and keycard
    switches now count their symbols.
  - The PIR lighting sensor line counts the lighting PIR, not the intruder
    PIR.
  - The fibre ONT isn't counted as a data point. It gets a line of its own.
  - The repeated "Round band" line is gone.
- **Quotes you'd already started don't change.**
  - They look and total exactly as before. I checked 60 made-up old quotes
    against a frozen copy of the old quote code: every line, total, PDF page
    and CSV was identical.
  - They show a note at the top with a **Switch to grouped quote** button.
    It shows you a **preview** first: the old total next to the new one, and
    a list of anything that changes. Nothing changes until you press Switch.
  - After switching, **Back to the old layout** puts the quote back exactly
    as it was.
- **Presets.** The family lines are on the Presets page too. They have the
  same arrow, with prices for each version and their options, and the
  Finish and Back box material defaults. As before, presets only reach
  drawings started after you change them.
- **PDF and preview.** These use the same pages as before. A family line is
  one row with the breakdown in its description. If its versions have
  different prices, the client quote puts each price in the description
  (only when unit prices are shown) and leaves the unit price blank.

## Steps

### A. A quote you'd already started (old layout)

1. **The old quote is unchanged.**
   - Open a drawing whose quote you started before today, and open its
     **Quote**.
   - Everything is exactly as before: the lines, prices and total. There's
     also a teal note at the top: "This quote uses the old layout".
   - Download a PDF if you like: it's the same as before.
2. **The switch preview.**
   - Press **Switch to grouped quote**. A preview opens. Nothing has changed
     yet.
   - Check the **lines** and **total, before → after**.
   - Check the list of what changes. For example, an intruder PIR that was
     priced on the PIR lighting sensor line now gets a line of its own.
   - Use the Materials list / Client quote switch to look at both.
3. **Keep the old layout.** Press **Keep the old layout**. The quote is
   exactly as it was.
4. **Switch, then switch back.**
   - Press **Switch to grouped quote** again, then **Switch to grouped
     quote** in the preview. The quote is now grouped.
   - Press **Back to the old layout** (top right of the Finish bar) and
     confirm. The quote is back exactly as before, with the same total.

### B. A new quote (grouped)

5. **A new drawing with family symbols.** Start a new drawing and place:
   - 2 exit signs arrow left, 3 arrow right and 1 arrow up;
   - a few single and double sockets, and one double USB;
   - some 1-gang and 2-gang switches, a 2-way and an intermediate;
   - a few downlights (and one IP-rated);
   - a dimmer, an intruder PIR and a fibre ONT.
6. **Open its Quote.**
   - There's no old-layout note; there is the **Finish / Back box material**
     bar.
   - Second Fix has **Emergency exit signs 6**, described "2 left, 3 right,
     1 up".
   - **Dimmer switch** counts the dimmer; the intruder PIR and the ONT have
     lines of their own.
   - There's no "Round band" line in First Fix.
7. **Exit signs.**
   - Open the line with its arrow and type a **Price each** of 40.
   - The total is 6 × £40.
   - Set **Mode** to Maintained: it prints in the description, and the price
     doesn't change.
   - Add a double-sided sign to the drawing and reopen the quote: it's
     counted on the same line at its own **Double-sided** price (once you've
     typed one).
8. **Sockets.**
   - Open the line.
   - Give **Single** and **Double** prices, and a **Double with USB** price.
   - The line total adds them up, and the unit rate cell says "prices vary".
9. **Finish.**
   - Set the quote's **Finish** to Brushed steel: every accessory line now
     says "Brushed steel".
   - In the socket line, type a **+£ each** for Brushed steel: only that
     line's total goes up.
   - Set the socket line's own **Finish** to White plastic: only that line
     changes back.
10. **Back boxes.**
    - Open the **Back boxes** line (First Fix). It lists each size counted
      from your accessories.
    - Change the single sockets to **47mm**: the sizes regroup, and a
      **Usual** button puts it back.
    - Set the quote's **Back box material** to Dry-lining: the description
      says dry-lining.
11. **Typed count.**
    - In the exit sign line, type 8 in the "left" Qty. The line uses 8.
    - Press **Refresh from drawing** and confirm: it goes back to 2.
12. **Preview and PDF.**
    - Press **Preview**, then **Client quote**. Each family is one row with
      the breakdown in its description.
    - Download the PDF: it matches the preview.

### C. Presets

13. **Presets & pricing.**
    - The family lines have an arrow.
    - Open **Socket outlets** and give **Double** a price.
    - Set the **Finish** default under Whole-quote settings. It saves as you
      type.
14. **Presets on new drawings.**
    - Start a **new** drawing with a double socket and open its quote: the
      double socket has your preset price, and the Finish is your default.
    - A drawing started before the change keeps the presets it started with
      (as always).

## Not in this phase (on purpose)

- The other families from the audit, for example external lights, fire
  system parts, door entry and care.
- Supply & fit / fit only.
- Grouping the template's own lines: cable, clips, breakers and duct.

## If something's wrong

Note the step number and what you saw (a screenshot helps). Old quotes are
never changed unless you press Switch. To go back, don't merge.
