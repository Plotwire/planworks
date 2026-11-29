# Test plan: quote preview and Notes for the client

Branch **quote-preview**, on the **stripe-plotwire-test** link. Use **test
accounts only**. About 20 minutes on a laptop, plus 5 on your phone. Nothing
to run in Supabase.

**Before you start:** close every Plotwire tab that was open before the test
link was updated, then open it fresh (or press **Ctrl+F5**).

## What's new, in plain English

- **Preview.** A teal **Preview** button on the Quote screen, beside CSV and
  Download PDF. It shows the document Download PDF makes, on screen, without
  downloading.
  - On a laptop it sits **beside** the quote. On a phone it shows **instead
    of** the quote, with the Download settings still underneath.
  - **Materials list / Client quote** at the top of the preview switches the
    document. It's the same switch as the Download one, so the preview is
    always the document Download PDF will make.
  - **It's the same pages as the PDF**, not a lookalike. The PDF has always
    been a picture of a set of A4 pages the app draws out of sight. The
    preview shows those very pages, made from the same information, just
    scaled down to fit, with the page breaks in the same places.
  - **It updates as you go:** prices, quantities, the On quote ticks, Charge
    VAT, Full detail / Line totals only / Section totals only, Customise,
    client details, notes.
  - **Try mode:** the preview works; the downloads stay locked, as now.
- **Notes for the client.** A box on the Quote screen, just above Totals.
  - Type one note per line. It's saved with that drawing's quote.
  - On the **client quote** it prints under **"Notes"**, just above the
    Summary (the totals). Not on the materials list.
  - **Quick-add chips:** Client to supply light fittings, Wiring only,
    Accessories supplied by others, Price excludes making good, Price valid for
    30 days. A tap adds the line on its own line; a chip already used shows a
    tick. Everything stays editable.
  - **Empty box, nothing printed.** Quotes made before today print exactly as
    they did.
  - A long set of notes carries on over the page ("Notes (cont.)").
  - The client quote's CSV lists the notes too, before the totals.
- **On a phone**, the buttons along the bottom of the Quote screen now wrap
  onto two rows, so Preview and the downloads are always in reach.

## Steps (laptop)

1. Open a drawing that already has a priced quote (a subscribed test account).
   Press **Quote**. Note the totals, then press **Download PDF** and keep that
   file to compare in step 9.
2. **Open the preview:** press **Preview**. The preview opens on the right,
   with "1 page" (or however many) at the top and **"Exactly what Download PDF
   makes"** underneath. The button now says **Hide preview**.
3. **Switch documents:** press **Client quote** at the top of the preview. The
   preview changes, and the **Download** switch at the bottom moves to Client
   quote too. Press **Materials list**: both change back.
4. **Live changes** (on Client quote): change a **unit rate**: the line, the
   section total and the Summary change in the preview as you type. Untick
   **Charge VAT**: the VAT lines go. Pick **Line totals only**: the Qty and
   Unit price columns go. Press **Customise** and untick **Section
   subtotals**. Untick **On quote** on a line: it disappears and "Other
   materials & sundries" appears (when line totals are shown). Put it all back.
5. **Notes:** in **Notes for the client** (above Totals), tap **Wiring only**
   and **Price excludes making good**. Each appears on its own line in the box
   and its chip shows a tick. In the preview, a **NOTES** box appears just
   above the **SUMMARY** with both lines. Type a line of your own: it appears
   as you type. Delete a chip's line from the box: its chip goes back to a
   **+**.
6. **Materials list:** switch the preview to **Materials list**: no Notes box
   (the notes are for the client only; Notes to supplier is still there as
   before).
7. **Long notes:** paste 40 or more lines into the box. The client quote runs
   onto another page, and the next page starts with **"NOTES (CONT.)"**.
   Nothing is cut off at the bottom of a page. Then cut it back to two or
   three lines.
8. **Saved:** press **Save drawing** (or let it save), **Close** the quote,
   reload the page, open **Quote** again: the notes are still there.
9. **Same as the PDF:** on **Client quote**, press **Download PDF**. Open the
   file next to the preview: the same pages, the same page breaks, the Notes
   box in the same place, the same totals.
10. **Empty means nothing:** clear the notes box completely. The Notes box
    goes from the preview, and a fresh **Download PDF** has no Notes. The PDF
    from step 1 (made before the notes) looks the same as this one.
11. **Close the preview** with **Hide preview** or the teal **×**: the Quote
    screen goes back to its usual width.

## Steps (Try mode and phone)

12. **Try mode** (a new test account, not subscribed): open a drawing's Quote,
    press **Preview**: it works, notes and all. **Download PDF** and **CSV**
    still show **"Downloads come with a subscription"**.
13. **Phone:** open a quote and press **Preview**. The preview fills the
    screen in place of the quote, with Download, Full detail / Line totals
    only / Section totals only and Customise underneath; changing those
    changes the preview. All the buttons along the bottom are visible (two
    rows). **Hide preview** brings the quote back.
14. **View only:** an account whose subscription has ended (if you have one):
    the quote is view-only, but **Preview** still works and the notes box
    can't be edited.

## If something's wrong

Note the step number and what you saw (a screenshot helps). Nothing in the
database changes; to go back, don't merge.
