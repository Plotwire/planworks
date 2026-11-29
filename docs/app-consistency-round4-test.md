# Test plan: app consistency, round 4 (outside screens and the tidy)

Round 4 of the app consistency plan: batches 7 and 8, combined on the
**stripe-plotwire-test** link. Use **test accounts only**. About 15 minutes
on a laptop, plus 5 on a phone with a worker login. Nothing to run in
Supabase.

**Before you start:** close every Plotwire tab that was open before the test
link was updated, then open it fresh (or press **Ctrl+F5**).

## What's in this round, in plain English

- **Batch 7: the screens outside the app's frame** (no rail on any of them).
  - **Sign-in.** It looks exactly as before in light mode (I compared every
    element on the sign-in and sign-up screens with master: identical). It
    now follows **dark mode**: if you last used Plotwire in dark mode, the
    sign-in page is dark too. The fields, notes, error boxes and links all
    have dark versions; the navy brand panel is the same.
  - **The same goes for** the "accept the terms" page and the email-link
    page, which share the sign-in layout.
  - **The legal pages** (Terms, Privacy, Data Processing) follow dark mode
    too. Light mode is unchanged (compared: identical). A small
    development-mode warning on them is fixed as well.
  - **The workers' app** has a **light/dark button** next to Sign out. It
    already had dark mode, but nothing to switch it on.
  - **Subscribe and the payment screens** already use the app's fonts and
    teal buttons, and are always dark navy by design: unchanged.
- **Batch 8: the tidy.**
  - **The Barlow fonts are gone**, so there are three fewer font files to
    download. Nothing uses them since the planner moved to the app's fonts.
  - **No screen keeps its own copy of the colours any more.** Everything
    takes them from the one shared list.
    - The dashboard and Timesheets are exactly as before, light and dark
      (compared element by element).
    - The workers' app, Symbol library and Business information use the
      shared dark greys, a shade different from their own.
  - **The old unused app file is deleted**, and it's off your tidy-up list.
- **Printed and PDF output unchanged:** I compared the plan PDF, the Client
  quote PDF and the Materials list PDF of the same drawing against master.
  Every pixel of every page matched: **0 different**.

## Steps (laptop)

1. **Sign-in, light:** sign out. The sign-in page looks exactly as before.
   Press **Create an account**: the same.
2. **Sign-in, dark:**
   - Sign in, switch to dark mode (the moon), then sign out again. The
     sign-in page is now dark: dark fields, readable text, teal links, and
     the same navy panel on the left.
   - Try a wrong password: the red error box is readable in dark too.
   - Sign back in and switch to light.
3. **Legal pages:**
   - Open **Terms of Service** from the foot of the sign-in page: the same
     as before in light.
   - Switch to dark mode first, then open it: dark, readable, teal links.
4. **Everything else looks the same:** the dashboard, Timesheets, the
   planner, a drawing, the Quote, Presets and Symbols, in light and dark. The
   dark Symbol library and Business information have very slightly
   different greys; that's intended.
5. **PDFs:** download a plan PDF and a quote PDF. They're the same as before.

## Steps (phone, worker login)

6. Sign in as a **worker** (Timesheets).
   - There's a **moon** button next to Sign out. Tap it: the week goes dark.
   - Tap the **sun**: back to light. The choice stays when you come back.

## If something's wrong

Note the step number and what you saw (a screenshot helps). Nothing in the
database changes; to go back, don't merge.
