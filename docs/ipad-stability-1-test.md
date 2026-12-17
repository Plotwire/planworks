# iPad stability, round 1: test steps

Branch `ipad-stability-1`. Not merged: the live app is still the old version, so on the same iPad you can compare **before** (the live app) with **after** (the test link).

What changed:

1. **Dashboard:** each card shows a small picture of its plan, made once on the iPad and kept. Before, every card opened the full-size plan.
2. **Imports:** a plan is kept on the iPad the moment you place it, before any Save.
3. **Stored pictures:** the app no longer re-saves them over themselves (that's what made Safari lose them). One that won't open is fetched from your account again by itself.

## Before you start (about 10 minutes, mostly waiting)

- Use the **same iPad** for both, on **Wi-Fi**, charged above 20%, with Low Power Mode off.
- Open both as ordinary **Safari tabs**, not from a Home Screen icon.
- The test link uses your real account, so for the import tests use a throwaway drawing called `TEST iPad`, and delete it at the end.
- The test link keeps its own copy of everything on the iPad. The first time, open its dashboard and wait for the green line **"Ready to work offline: all … drawings and their plans are on this device"**. Then scroll slowly to the bottom once, so the small pictures are made. Testing before that isn't a fair comparison.
- **Don't log out of the live app or clear Safari's data** while anything there says it's waiting to upload.

## A) Dashboard: before and after

Do this on the **live app** first, then the **test link**. Close Safari fully between the two (swipe up from the bottom and hold, then flick Safari away).

1. Open the dashboard. Count the seconds until the plans show on the cards.
2. Scroll to the bottom and back to the top, 5 times, at normal speed.
3. Open a drawing with a big plan, wait until it's sharp, go back to the dashboard. Do that 10 times, with a different drawing each time.
4. Write down for each:

| | Live app (before) | Test link (after) |
|---|---|---|
| Seconds until the plans show | | |
| Times the page reloaded by itself | | |
| "A problem repeatedly occurred" messages | | |
| Cards with a "?" or no plan | | |

**Pass:** no reloads on the test link, every card shows its plan, and the cards look the same as on the live app.

**The iPad's own record:** Settings > Privacy & Security > Analytics & Improvements > Analytics Data. Look for names starting **JetsamEvent** with today's date. The iPad writes one when it closes something to free memory. Note the time you start each half, then count the new ones in each. They cover every app, so treat them as a rough guide.

## B) A crash before Save doesn't lose the plan

Test link only.

5. **New drawing** > **Import** > pick a PDF > place it (**Use whole page**). Don't press Save.
6. Count to 5, then close Safari fully (flick it away).
7. Open the test link again and start a **New drawing**. A yellow bar says **"Recovered unsaved work · Imported plan"**. Press **Restore**: the plan is back, and sharp.
8. Save it as `TEST iPad` and wait for the green tick.
9. Now a saved drawing: open `TEST iPad`, import a **different** PDF, don't save, and close Safari fully.
10. Open **another** drawing first, then open `TEST iPad`. The yellow bar offers the second plan. **Restore** brings it back; **Dismiss** keeps the drawing as it was saved.
11. Same again with no signal: open a new drawing, wait 30 seconds, turn on **Airplane Mode**, import a PDF, close Safari, open the test link again and press **Restore**. Save (it says it will upload later), then turn Airplane Mode off: it uploads, and the tick goes green.

To see the old behaviour, do steps 5 to 7 on the live app: with no symbols placed, nothing is offered back.

**Still not covered:** a crash while the crop window is open, before the plan is placed. Pick the file again.

## C) Stored pictures

12. On the test link, find **Testbeds – Leeds**. It should show its plan, not a "?". That tells us the copy in your account is good.
13. Open and close the dashboard 10 times during the day. No card should turn into a "?".

**The "?" on the live app won't go yet.** That bad copy belongs to the live app's own storage, which the test link can't see. It's only repaired once this is merged: the first time you open the live dashboard with signal after that.

## D) Nothing else changed

14. Open 3 old drawings, one of them old and busy: the plan, symbols, wires and notes are where they were.
15. Download a PDF of one from the live app and from the test link: they look the same.
16. Open its quote in both: the lines and totals are the same.
17. With the green line showing, turn on Airplane Mode: the dashboard and a drawing still open on the test link.

## If it still crashes

Write down what you were doing, which drawing, roughly how long the app had been open, and the time. If there's a JetsamEvent at that time, open it and send a screenshot of the top of it.

Import itself (opening a very large PDF) and slow uploads are not changed in this round: those are rounds 2 and 3.
