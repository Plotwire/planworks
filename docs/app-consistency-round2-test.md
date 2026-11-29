# Test plan: app consistency, round 2 (the Work Planner)

Round 2 of the app consistency plan: batches 4 and 5, combined on the
**stripe-plotwire-test** link. Use **test accounts only**. About 25 minutes on
a laptop, plus 10 on an iPad and a phone. Nothing to run in Supabase.

**Before you start:** close every Plotwire tab that was open before the test
link was updated, then open it fresh (or press **Ctrl+F5**).

## What's in this round, in plain English

- **Batch 4: the planner joins the app.**
  - It sits in the app's frame: the rail on the left with **Planner**
    highlighted, and the same top bar as the other sections. The rail
    replaces the planner's own "Dashboard" button.
  - It uses the **full width**, with no 1300px column in the middle and no
    big margins. The board fills the screen's height too.
  - **Wider days on bigger screens.** The days share all the width there is:
    on a 1440px laptop a whole week fits without scrolling sideways, and on
    a 1920px monitor each weekday is about 250px wide (it was about 170).
  - **The app's fonts and colours** (Inter and Space Grotesk) instead of
    Barlow and the planner's flat greys.
- **Batch 5: the planner's new look.**
  - **Job cards look like the timesheet entries:**
    - a white card with a **teal bar** down the left (**red** when it's
      Important);
    - the person's colour as a small **dot** by the time;
    - the site name bigger;
    - status as the app's **tags**: Booked grey, Done green, Cancelled red,
      Important red, Double-booked amber, "Day 2 of 3" grey.
  - **Navy day headers.** The day is in white and the date in teal. Today is
    picked out in teal.
  - The week and day tabs and the buttons are the app's own. The two share
    buttons are teal.
  - The Unscheduled tray and the key under the board match.
  - **The share picture** has the new look and is a little wider.
  - **The lads' view-only link** has the new look too, without the rail.
- **Not changed:** how anything works. Drag, stretch, menus, quick add,
  undo, duplicate, the tray, week tabs, day view, offline, view-only, share
  link, and share picture all behave as before.

## Steps (laptop)

1. **Open the planner** from the rail:
   - Planner is highlighted, and the top bar reads **Plotwire | Work
     planner**.
   - The board fills the width with no big margins, and a whole week shows
     without scrolling sideways.
2. **The look:**
   - The navy header has the small teal "Work Planner" label over your
     company name.
   - The day headers are navy, with the dates in teal and **Today** in teal.
   - Each person's name has a coloured dot.
   - Job cards have the teal bar, the dot and the tags.
   - The key at the bottom shows the same tags.
3. **Drag a job** to another day and another person: it moves, and "Moved
   to…" appears with **Undo**. Press Undo.
4. **Stretch a job** across days with the grip on its right edge: the cards
   show "Day 1 of 3" and so on. Undo.
5. **Right-click a job** (long-press on the iPad):
   - The menu works.
   - **Mark complete** gives a green **Done** tag.
   - **Edit**, tick **Mark as important** and save: a red bar and a red
     **Important** tag.
   - Put both back.
6. **Two jobs for one person at the same time on the same day:** both show
   the amber **Double-booked** tag.
7. **Unscheduled:**
   - Move a job to Unscheduled: the tray opens on the right as a card with a
     navy head.
   - Drag the job from the tray onto a day.
8. **Week tabs:** drag a job onto **Wk 2** and hold: the board switches to
   week 2, and you can drop it on a day there.
9. **Quick add:** double-click an empty space, type a job, press Enter.
10. **Today / Week / Day:** Day view shows a navy column head per person,
    with the app's day tabs. **Today** jumps to today.
11. **Share this week as image:** the picture has the new look (header,
    day headers, cards, key) and no buttons. Do the same in Day view.
12. **Get view-only link:** open the link in a private window. It shows the
    same new look, with no rail and no editing.
13. **Dark mode** (moon in the top bar): the board, cards and tags all go
    dark and stay readable.
14. **Settings** (the cog on the navy header): open and close. The
    company name you set shows in the header.

## Steps (iPad and phone)

15. **iPad:**
    - The rail shows short names.
    - Long-press a job: it lifts, and you can drag it to another day.
    - Release without moving: the menu opens.
16. **Phone:**
    - The planner shows the list (not the board) with the new header and
      day buttons. Cards have the teal bar and tags.
    - **+ add** is a teal button.

## If something's wrong

Note the step number and what you saw (a screenshot helps). Nothing in the
database changes; to go back, don't merge.
