# Test plan: app consistency, round 1 (one theme, one rail, three screens)

Round 1 of the app consistency plan: batches 1, 2 and 3, combined on the
**stripe-plotwire-test** link. Use **test accounts only**. About 20 minutes on
a laptop, plus 5 on a phone or tablet. Nothing to run in Supabase.

**Before you start:** close every Plotwire tab that was open before the test
link was updated, then open it fresh (or press **Ctrl+F5**).

## What's in this round, in plain English

- **Batch 1, nothing should look different.**
  - One shared list of the app's colours and fonts (the dashboard's), light
    and dark.
  - Shared buttons, cards, page headers, tags and tables, ready for the
    next rounds.
  - The sign-in and Subscribe screens' style names are fenced in so they can
    never clash with anything else. I compared every element on those
    screens against today's live version: identical.
  - The only change you might notice: the colour behind the pages is now
    the same cool grey as every screen, not a warm beige. You'd only have
    seen the beige for a moment between pages, or when a page bounced on an
    iPad.
- **Batch 2, one left rail.**
  - The dashboard and Timesheets now share the same rail, so there is no
    copy that can drift.
  - Timesheets gains **Help**, **Business information** and your initials
    at the bottom of the rail, as on the dashboard.
- **Batch 3, three more screens in the app's frame.**
  - **Symbol library**, **Presets** and **Business information** now have
    the rail on the left. Above each page is the same top bar as the
    dashboard and Timesheets: Plotwire, the page's name, the light/dark
    switch, your account and sign out.
  - Each page starts with the same navy page header.
  - The library uses the full width. Presets uses the full width and now
    has **dark mode**. Business information sits in a tidy column.
  - Their own "×" and "← Dashboard" buttons are gone: the rail does that
    now.
- **Not changed:**
  - The drawing editor, the Quote, the planner and the workers' app.
  - The printed and PDF output.
  - The Symbol library box that opens over a drawing. It keeps its own
    title and close button.

## Steps (laptop)

1. **Dashboard:** it looks exactly as before. The rail has the Plotwire mark,
   Dashboard (highlighted), All drawings, Symbol library, Work planner,
   Timesheets (only with the add-on), Presets, then Help, Business
   information and your initials. Hover each icon: a teal pill slides out
   with its name. **Help** opens the menu, and **Using Plotwire offline on
   iPad** opens the note.
2. **Symbol library** (from the rail):
   - Symbols is highlighted in the rail. The top bar reads **Plotwire |
     Symbol library**, with the light/dark switch, your account and sign
     out.
   - The navy header says **Your symbols**, and the card of symbols uses
     the full width.
   - Tick a symbol: **Saved** appears at the right of the search row. Untick
     it again.
3. **Presets** (from the rail):
   - The navy header **Your starting items, specs & prices** has the save
     status on the right.
   - The note is teal now, not blue.
   - Change a price, wait a second: **Saved**. Then click **Dashboard** in
     the rail straight after another change, reopen Presets, and the change
     is still there.
4. **Dark mode on Presets:** press the moon in the top bar. Presets goes dark,
   tables and boxes included (it used to stay white). Press the sun to come
   back.
5. **Business information** (the gear at the bottom of the rail):
   - It's highlighted. The header says **Your company details**, and the form
     sits in a column underneath.
   - Change something and press **Save**: it says Saved and goes back to the
     dashboard, as before.
6. **Help everywhere:** on the Business information page, press **Help** in
   the rail. The same menu and note as on the dashboard.
7. **Timesheets** (an account with the add-on): the rail now has **Help**,
   **Business information** and your initials at the bottom. All drawings in
   its rail opens the dashboard at your list of drawings, as before.
8. **Inside a drawing:** open a drawing's symbol picker (**Symbol library**
   from the editor). It's still the box over the drawing with its own title
   and close button. Close it.
9. **Sign-in and Subscribe:** sign out. The sign-in and sign-up screens look
   exactly as before. In a Try account, press **Subscribe**: the Subscribe
   screen looks exactly as before.

## Steps (phone or tablet)

10. Open **Presets**, **Symbol library** and **Business information**. The
    rail shows the short names under the icons (Dashboard, Drawings, Symbols,
    Planner, Presets, Help, Business). The top bar is compact, and the page
    fits the screen. The Presets tables scroll sideways inside their cards.

## If something's wrong

Note the step number and what you saw (a screenshot helps). Nothing in the
database changes; to go back, don't merge.
