# Import, back up, and share your yearbook

## Open your own year

1. Download [v1.2.0-rc.1](https://github.com/mrdc1790/yearly-favorites-studio/releases/download/v1.2.0-rc.1/yearly-favorites-v1.2.0-rc.1.html) and open the HTML locally in a desktop browser. Keep a fresh backup before trying this prerelease. Earlier schema 7 builds can lose Favorite Days and linked movie details when saving. Try **Explore a sample** to see a finished year. **Back to my archive** returns to your own workspace.
2. Use the same file and browser profile to try to recover your local draft. When storage is available, the app returns to your last year or all-time board and selected ranking list. Download regular backups before moving the file, switching devices, or clearing browser data. **Open backup** previews the years, pick counts, and saved templates in the selected file. If an archive is already open, you can download a copy of it from the preview before choosing **Replace archive**. If the same year and board exist in the backup, select **Return to** in the preview to reopen the current ranking list. Leave it unchecked to start at the newest overview. This choice uses the board name and year, so check the title and picks after replacement. To try someone else's archive alongside your own, use a separate browser profile.
3. Choose **Start a year**, then open Movies, TV shows, Books, Video games, Albums, or another board. Use **All-time favorites** for rankings that span years.

   **New year** suggests the first unused year starting with the current year. Enter an earlier year for a retrospective. New boards start empty. Annual and All-time rankings stay separate. When restoring a backup, check the private day count alongside the pick count before replacing your draft.

## Try rankings three levels deep

Choose **Explore a sample** then **Try deeper rankings**. Open **Season 1**, give **Pier Nine** an optional score of 8.5, move it up and return to **Second Ferry**. Move Season 1 up and reopen it. Pier Nine should still be first with 8.5. A zero is a score. Choose **No score** to clear it. Scores never sort the list. Switch to **Music albums** to try the same exercise with tracks. **Done** discards the exercise. Your own cards still support one list each.

## Find imported history and choose favorites

Apply owner corrections first and explicit viewing dates next. Use IMDb and Letterboxd rating dates to discover annual candidates. Treat Trakt as supplemental history. For episode ratings, review the parent series and count distinct episodes outside Studio. Keep source dates in the private evidence. Add confirmed titles Unranked on the intended annual list. Leave the day unknown when only the year is confirmed.

Before correcting a year, use **Download backup** in the original browser profile. Test **Open backup** in a separate profile. **Merge cards** preserves existing edits, so check both years for an old placement. Download and reopen the corrected JSON before uploading it privately under a new filename.

Open the year and check the board name. A custom history board has its own cards and order. For example, a trip saved under Calendar trip history will appear there even if Vacations and trips is empty. If the destination is empty, download a backup first, then use Board settings to give the populated board a distinct name if needed. Check both boards before removing any layout. Opening or merging a backup preserves separate board names.

For a first walkthrough, find one event in Festivals and one stay in Vacations and trips. Check the dates, then decide which you want to rank. A festival can also be a trip. Record the performance and the trip separately when each matters to you. Look for repeat visits by date before adding a second card.

**Unranked** keeps a card on a list without assigning it a position or personal tier. New picks, pasted titles, media history and spreadsheet rows start here. An explicit S, A, B, C or D in a spreadsheet Tier column applies to that placement. Scores, stars and provider ratings are independent. Backups keep their existing placements on open or merge.

Choose **Unranked only** alongside genre or year filters. In a ranked list choose **Rank** to append a card, then click its position to move it. **Unrank** returns it to the waiting section. On tier boards drag to a tier or open the card and choose a placement for each list. You can rank a movie in Watched and leave it unranked in Released. The two lists share notes and ratings.

Face-off and shared ballots use ranked picks only. Markdown includes an Unranked section without position numbers. Older backups keep every existing S–D value. If a previous import used a placeholder, check its provenance before changing it. Use this updated HTML for version 7 files and keep a copy of the previous backup.

## Undo an import

After **Import**, **Import CSV** or **Paste a list**, choose **Undo import** on the same board to restore both lists and the earlier cards, including dates and ratings. Check the result before making another change. The next edit, opening another archive or reloading clears this one-step option. An exported backup is a separate file and stays unchanged. Keep a backup before merging archives. Undo import covers board imports only.

## Add cards from a trial or another backup

1. Open your regular yearbook and choose **Merge cards**.
2. Select the trial or backup JSON. Choose the boards by year or All-time and review the counts. Use **Select all** for a complete merge. New pages carry over their title and introduction. **Download current backup** keeps a copy before you submit. Matching cards keep the details already in your archive. New cards go after existing cards in the same list or tier. Boards with a conflicting list type are skipped.
3. Choose **Merge cards** in the preview, then **Download backup** to keep the combined archive. Use **Open backup** when you want to restore or replace the entire archive instead. To refresh albums in a newer draft, save a backup first. Select only Albums for the intended year. A merge fills missing runtimes for identical Spotify album IDs and can add Spotify links. Check the new picks before merging. Existing order, runtime values and manual release types win.

If **Skipped for review** appears, check the year, board and title shown for each
card. A single source ID with conflicting years or several possible matches
needs review. You can merge the other cards now and return to the original
backup later. Two different album IDs or two different IDs from the same
media provider keep editions separate even when their titles match.

## Move between devices with Google Drive

1. Make a private Google Drive folder for the yearbook. Keep a copy of `yearly-favorites.html` there and designate one JSON file as your current backup. Keep older dated snapshots for recovery.
2. On a new device, download the HTML and the current JSON from Drive. Open the HTML locally and choose **Open backup** with the current JSON. Save any unsaved work on that device before opening it.
3. Edit your ranks, then choose **Download backup**. Upload that new JSON to Drive as the current copy before switching devices. If you use Drive's desktop sync, wait until it finishes. Use one device at a time for edits to the current copy.
4. If you edited two copies, keep both. Open the copy whose existing ranks you want to keep and use **Merge cards** to bring in new picks from the other. Reconcile edits to cards already present by hand. Use **Share ballot** for friends.

Drive stores the files. The app loads the downloaded HTML and JSON locally and uses a browser draft between exports. The Drive preview does not run the app or synchronize its storage. Phone browsers vary in whether they can run a downloaded HTML file.

## Turn source rows into cards

| Source | What to import | How to assign the year |
| --- | --- | --- |
| Letterboxd | Extract the export ZIP and select `diary.csv` under **Import → IMDb, Letterboxd, or Goodreads** on Movies | The diary's **Watched Date** |
| IMDb | Select the ratings CSV in the same importer on Movies or TV shows | For **Watched**, review the candidates suggested by **Date Rated**. On Movies, choose **Released** to use IMDb's **Release Date** without assigning a watch year. |
| Goodreads | Select the library CSV in the same importer on Books | **Date Read**. Undated books can be added by hand if you remember when you read them. |
| Ranking sheet | On the corresponding board, choose **Import**, then paste a header and selected rows or upload that tab as CSV | Use watch, finish, play, or listening evidence where recorded. Select the checkbox for undated rows only after confirming that you experienced them that year. |

**Link two movie ratings.** Download a backup first. Import one provider, then open the other CSV. Check **Confirm same movie** only after checking the title and release year. If a second list is offered, confirm that placement too. A link on the current list keeps your order, tier, personal score and notes. Undo import reverses the batch before your next edit. Duplicate matches or competing IDs need review. A changed title or missing year can appear as a new card. Leave it unchecked if you already have it.

IMDb shows **Date Rated**. Letterboxd shows **Watched Date** and labels the diary **Date** as logged. Optional **Review Date** and Letterboxd **Date Rated** columns add separate dates. A blank score means no score was imported. Generated Trakt log messages stay in the editor and backup. A log timestamp cannot establish an exact viewing day.

Use this build or newer to reopen and save linked records. Older builds can drop the second provider and optional dates when saving. Merge can fill a missing second source from a linked backup with a matching provider ID. It keeps existing values.

**Fill missing providers from Films.** On Movies, choose Add pick → Import CSV and open a Films CSV with the columns below. The header can follow up to four introductory rows. Use ISO dates (YYYY-MM-DD) and plain numeric scores.

```csv
Title,Release year,IMDb ID,IMDb / 10,IMDb date rated,Letterboxd URL,Letterboxd / 5,Letterboxd date rated,Last watched (Letterboxd)
```

Review the title, release year, ratings and dates before choosing Add selected. This updates missing providers across the board without changing either list, adding titles or changing saved scores. Ambiguous matches and ID conflicts need review. Letterboxd can supply a rating without a known viewing day alongside an IMDb record. A standalone Letterboxd record requires a watch date. The file stays local.

For an IMDb movie you watched in its release year, you can import the
two lists in either order. Choose the other list and check the matching
card in the preview. Only select **Watched** if you can confirm the watch
year. The second placement starts unranked and shares the existing card's
notes and ratings. A different saved year or duplicate IMDb IDs require
review. After import, the app shows the destination list and clears genre
and same-year filters so the selected cards are visible.

On any board, choose **Preview rows** when importing a sheet and check the cards you want. To practice, create a blank 2026 year and choose **Movies → Import**. Paste or select the [fictional movie CSV](../examples/movies-2026.csv), then preview the rows. One movie belongs in Watched, one in Released, and one in both.

A rating date, a backlog entry, and a playlist addition each describe different events. Leave missing dates and scores blank until you can confirm them. Match rows using the title, release year, creator, and source ID when available.

The preview shows each destination list, source score when present, and tier
or unranked status. **Select all** selects only new cards and additions to a
second list. A successful import shows both available lists with filters reset.
Switching boards also clears filters.

Use a four-digit year, year and month, or a calendar date such as
`2026-04-30` or `4/30/2026`. The preview counts rows with invalid dates.
For example, a movie with a valid release date and an impossible watched date
can still enter Released. The checkbox for blank dates applies only to empty
experience fields.

The spreadsheet preview labels new cards, cards that gain a placement, already ranked cards and conflicts. Include **Release year** for works with the same title and creator, and **Album URI** or **Album URL** when a Spotify album ID is available. A matching card keeps its title, notes, score, order and tiers. If more than one card matches or the proposed placement conflicts with an existing year, resolve it in the app before retrying. The result message counts skipped conflicts.

The spreadsheet importer accepts the `Hip-Hop rubric total` and `EDM rubric total` columns as personal scores out of 10. Use an all-time board when those scores have no associated experience year.

## Share one list with a friend

Open **Share ballot** on the year or all-time page. All ranked lists start
selected each time you open the dialog. Choose **Clear selection** and
check only the list you want, such as Movies · Watched. You can leave
Released out even when the same movie appears on both lists.

Credits start selected and context starts hidden. Match the same sharing choices with your friend because matching uses title, credit and context. Expand the preview to inspect selected details. Check for personal
details in those fields and in your optional display name. Choose **Download
ballot** and send that file to your friend. They can open it in **Compare
ballots**. If the file exceeds 4 MB, share smaller groups of lists.

## Rank and reuse a board

Search picks by title, credit or context. Search combines with Unranked only and other filters. Clear the search box to restore the full filtered view.

- Use the arrow buttons or drag the rank tiles to reorder a list. On a ranked list, select a rank number to move the pick directly to a position. With filters on, drag a ranked tile within its list or click its number. The position is among matching picks and other picks keep their slots. **Face-off** asks you to choose between pairs and lets you review the new order before applying it. Use **Board settings** to switch to S–D tiers.
- On a touchscreen, scroll from the title or the space between cards. Drag from the rank tile onto the upper or lower half of a visible card. On an unfiltered tier board, drop onto an empty tier to move there. For a distant position, tap the rank number or edit the tier on the card. **Undo ranking** reverses the last move.
- On a pick, expand **Ranking inside this card** to add a named list such as Seasons or Tracks. Open the saved list and choose **Reorder entries**. Drag the dotted grip on touchscreens or the title on desktop. Scroll beside the grip. Use the arrows for small moves or enter a position for a long jump. **Undo move** steps back through pending changes. **Cancel** discards them all. **Save order** applies them without moving the parent card.
- Use **All-time favorites → From my years** on a matching board to copy selected picks. Their all-time order is independent of their yearly placements.
- Use **Save as template** to keep a year’s layout. From **Templates**, download or import an app template, or start a year using a saved layout. The [blank Markdown template](../templates/year.md) can be edited in any text editor.

## Keep a copy and share the right file

Use Letterboxd's diary date first for movie watch years. The watched and ratings exports identify titles and ratings, and their dates can reflect when you added the title to Letterboxd. Use Trakt watch history as supplemental evidence if you want it. For **Released**, decide whether to group films by festival premiere or wide release. For albums, an **Album URI** or **Album URL** column adds a clickable Spotify link.

| Button | Use it for |
| --- | --- |
| **Download backup** | A complete, restorable copy of your years, all-time rankings, notes, and templates. The app shows when you make changes or start a download. Check your downloads and keep a dated copy somewhere private. |
| **Open backup** | Restore the JSON archive on a new device or browser. Check that the year and a few cards appear after opening it. |
| **Share ballot** | Send friends the current page's display name (optional), year or all-time scope, board names, titles, ranks or tiers, and optional credits and context. The preview shows the lists that will be included. Notes, scores, source IDs and links, and structured trip dates and companions are omitted. Text typed into a shared field can still identify a person, venue, or destination. |
| **Compare ballots** | Compare your selected page with a friend's ballot. Shared picks match on board, list, title, credit and context. Repeated matches appear separately so you can distinguish editions or visits. The preview shows the first ten from each side and compares the full lists. |
| **Export Markdown** | A readable copy of the current page, including notes and trip details. Review it before sharing. |
| **Save as template** | Reuse board names and settings for next year. A template download includes the template name and board names. Review both for personal details. |

Backups and other downloads are ordinary files. The browser draft is also unencrypted, so use a private browser profile on a shared device. To remove a draft, first keep a backup, then clear the relevant browser storage and close other open copies of the app. Copies of exported files stay wherever you downloaded, synced, or shared them. When you choose a Spotify link, it opens Spotify in a new tab.

## Finish and present a ranked list

Clear filters to use **Review Top 10** with at least ten ranked picks and a challenger. Choose #8–10 and compare with #11–12 or nominate up to two unranked picks. Check the preview before swapping. An unranked challenger sends the displaced pick to Unranked. Cancel discards the preview.

Choose **Countdown** on a ranked list with at least two visible ranked picks. Filters narrow the countdown. Choose a length and start before handing over the screen. **Guess the podium** lets a friend choose three distinct titles from the shuffled selection first. Tap Reveal or press Right Arrow to advance. Finish returns to your private board. Guesses last only for this round.

## Plan from your rankings

On **Live sets**, choose **Plan a split** and select two sets. Enter their times, when to leave the first and how long the walk takes. Each festival night runs from noon to the following morning. Try another pair to compare alternatives.

On **Albums**, **Hip-Hop / Rap** includes Rap tags. **Other** includes explicit Other or Other Genres tags and picks linked to a playlist ending in " - Fav Albums - Other Genres". A pick can also appear in its specific genre or Untagged. Dragging changes the matching slots in the active annual list. All albums reflects those moves. Download a backup to keep the order and runtime values.

On **Movies**, edit cards to add runtime in minutes and optional genres. **Double feature** subtracts your opener and break from the total. It suggests the highest ranked fitting movie in each group and lists missing runtimes separately.

Both tools need two visible ranked picks. Close the dialog to discard the plan.

### Same-year events

When you select an annual event board with identical lists, Studio shows **Experienced** once. **Both** shows the two lists. Each order stays independent. Moving a card in the automatic single view reveals both lists when the rankings diverge. Selecting a view yourself keeps that view. All-time still has one ranking.

For a new same-year performance, **Include in both** fills both years and checks both placements. On a saved card in both lists, the summary shows the year and both ranks or tiers. Open **Edit years or lists** to change them. For a recording from 2025 first experienced in 2027, use the 2027 board, enter 2025 as the event year and keep only Experienced checked. No new date or placement is inferred from a title.

### Preview a ranking by score

For a single card on **main after v1.2.0-rc.1**, try **Find my spot** instead of sorting by score. Start with a ranked list whose other picks are already in the order you want. For an unranked card, choose **Rank** first. That separate action appends it.

Select its rank number, then **Find my spot**. Pick your favorite in each pair. **Back one comparison** revisits a choice. You can type a position at any time. Check the overall rank and both neighbors before choosing **Move pick**. With filters on, the number field refers to matching picks and the preview includes hidden neighbors. **Cancel** discards the comparisons. **Undo ranking** reverses the move. Use **Unrank** separately to return an appended card to the waiting section.

Choose **By score** on a list with personal scores out of 10. Imported provider badges and calculated TV totals do not count as personal scores. Zero is a score. Blank scores stay in place.

- **Append unranked picks** puts checked cards after the existing ranking, highest score first. Ties keep their previous order.
- **Reorder ranked picks** swaps only the checked positions. Uncheck a card to protect its position. The numbers show the proposed change in the full list even when filters are on.
- On a tier board enter descending minimums for S, A, B and C. Each boundary includes the exact score. Lower scores go to D. Only checked cards can change tier. Cards that stay in a tier keep their relative order.

Check the list name and the proposed moves, then choose **Apply preview** or **Cancel**. **Undo ranking** restores the last order before another change. The other list is independent. Thresholds last only for the current preview. Later edits to scores never rearrange a list automatically.

### Rank a batch and undo a move

When at least two unranked picks are visible on a ranked list, use **Rank several**. Select the picks to append in the displayed order. Select all applies only to the visible candidates.

**Undo ranking** restores the previous order and ranked status after a batch, a move, a rank or unrank action, a Face-off or a cutoff swap. One ranking action is available at a time, on the affected list, until its placements change or the page reloads. Backups contain the resulting ranking only.

## Compare two years

Open an annual board with a matching name and kind in another year. Choose **Compare years**, then the other year and list. The arrow reads from the selected comparison year to the open year. Numbers are ranks and letters are tiers. Both **Compare years** and **Compare backup** count shared picks that moved up, moved down or stayed put. Choose **Show changes only, largest moves first** to sort changed matches by distance. Distances use full list positions or tier steps. A new entry can move another pick down even if your preferences stayed the same. Comparisons across formats show both values without calculating movement.

The comparison uses complete ranked lists even if the board is filtered. “Only ranked” describes list membership. A pick may still be unranked in the other year. Titles, credits, contexts and trip start dates must match after trimming and ignoring case. Repeated matches, differences in release or event year, and conflicting IDs from the same provider are set aside. A changed title or credit can appear separately in both years. This view stays local.

## Print a yearbook

Open a year or All-time and select **Print yearbook**. Check the lists to include, choose five, ten or all ranked entries per list, and preview the result. Tiers use their displayed order. Credits are opt-in. Check titles for personal details and disable browser headers and footers to omit local paths. Choose **Print or save PDF** and select the destination in the system dialog.

## Reuse an ordered list

Add a pick and expand **Ranking inside this card**. Under **Reuse a ranking from this category**, select an existing list from a board with the same name and date type, then choose **Copy entries**. Edit the copied titles and ranking name before saving. Only the ranking name and ordered entries carry over. The new pick starts unranked. Future edits are independent.

## Review one dated historical ranking

Keep the original private source and the candidate CSV from review_snapshot.py together. Open a separate trial archive, select **All-time favorites**, open the corresponding board and choose **Import**. Preview the CSV. Compare the category, source, day, row identifiers, ties, gaps and original scores with the source. Cancel if the category or identity is wrong.

Only selected titles and credits enter the archive as unranked candidates. Source dates describe the snapshot. Evidence stays in the CSV. Replaying the same file should show the existing picks. Check the downloaded backup before returning to your regular archive.

### Read agreement between friends

Open **Compare ballots** and choose a ballot. If a friend omitted details, try **Ignore context** or **Ignore credits** in the comparison or group view. These switches hide those fields on every side of the comparison without changing the files. Check for different editions or visits before trusting the results. Repeated identities stay out of shared rankings. Each matching list counts exact matches among uniquely shared picks. Expand **Largest differences** for up to five gaps. Positions use each full ranked list, including picks unique to one person. Tiers count steps from S through D. Mixed formats show their original labels side by side.

## Review pending picks for a year

Choose **Unranked inbox** on the year header or All-time page. Counts are per list. A title waiting on two lists appears in both counts. Choose a list to open its unranked view with other filters cleared. Rank the picks you want and reopen the inbox to see what remains.

## Rank with a group

Select **Compare ballots** then **Group ranking**. Choose up to ten ballot files together from the same year or All-time. The combined file limit is 12 MB, with 4 MB per ballot. Uncheck **Include my current rankings** if your own vote is already in the files. Check the voter order and any duplicate warning.

The result uses lists present on every ballot. By default, picks must match uniquely by title, credit and context on every list. **Include picks with at least two votes** also shows partial matches. Check vote counts before comparing two votes with ten. A dash marks an absent vote and contributes nothing to the mean. Repeated matches stay excluded. Share consistent detail fields. Each person contributes the original position, including positions taken by their individual favorites. Tiers use S through D as 0 through 4. Lower means win and equal means tie. Mixed formats are skipped. Close the dialog to discard the comparison.

## Recover an unreadable browser draft

If you choose a second backup, merge file or template while the first is still loading, only the latest file opens. Check the filename before confirming.

If the draft is damaged or uses a newer format, **Download original draft** saves its text privately. Keep the original and try a compatible version of the app. Automatic saving pauses until you have opened or created a replacement archive. Check its contents and download a separate backup, then choose **Replace with current archive** and confirm. A change in another tab blocks replacement. Save the archive in your current tab before reloading.

## Review neighboring positions

Choose **Review neighbors** on a ranked list with two or more ranked picks. Start at the position you want to reconsider. Choose the pick that belongs higher, or skip the pair. The next comparison uses the lower pick and its next neighbor. Use **Undo choice** to go back. Expand **Preview changes** and apply when ready. Filtered review keeps hidden positions fixed. Cancel discards all choices.

## Reuse a few categories

Choose **Save as template** on a year. Clear the selection, check the boards to reuse and name the layout. Open **Templates** and choose **Use layout**. The year starts with the checked boards in their original order. Switching the starting layout selects all boards in the new layout. Review the selection before creating the year.

## Compare an earlier backup without restoring it

Open a board and choose **Compare backup**. Choose a private archive JSON from the same year or All-time scope. The board name and date type must match. Select the list to inspect. Read the arrow from the saved file to your current archive. Only ranked picks appear. A missing match may mean the title, credit, context, date or rank status changed. A tier and a numbered rank use different scales. Close the preview to return to the current board.

### Save lists as pictures

In **Print yearbook**, select lists with up to ten visible entries each. Use **Next image** and **Previous image** to review each list separately after previewing. Download each picture you want to keep. The number in the filename follows preview order. Choose **Preview image**, check the rendered names and credits, then **Download PNG**. The local image is 1080 × 1350. Changing the selection clears the prior image. If a long title cannot fit, the app explains how to use the print view.

## Review films by director

From Movies, add a pick and choose **Import CSV**. Load your IMDb ratings export with a Directors column. Choose the intended watched or released list, then filter by director. Comma-separated collaborators each appear in the filter. Hidden selections are cleared when you change directors. Review the visible titles and dates before adding them. New films receive the full director credit and start unranked. Existing credits are preserved when adding another placement. The candidate pool is limited to eligible rows in this file.

## Trace a spreadsheet warning

After **Preview rows**, expand **Review import warnings**. Check for ignored scores outside the 0–10 scale and unknown tiers. Correct the source and preview again if needed. An unknown tier starts unranked. If a selected row fails validation, the batch leaves the board unchanged. Conflicts marked as skipped do not block other rows. Record numbers include nonempty header and preamble records. Quoted multiline cells count as one record. Repeated entries point to their first eligible record. Check both date columns if a row qualified for one list. Review shows the first 200 warnings. Editing the source clears the preview and selections.

For long lists inside a card, choose **Reorder entries**, select **Entry to move**, enter **New position** and press Enter or choose **Move entry**. Choose **Save order** once you have reviewed the order. Escape discards the pending moves.

## Favorite Days

Open a year and choose **Favorite Days**. Select a date, enter your own title and nominate it. Use **Up** and **Down** to order the private chapter. Select a ranked title to rename or remove it.

Even without a journal, search for a trip, movie, book or event on this year’s Experienced list. The calendar uses trip date ranges, Letterboxd watch dates, Goodreads read dates and event context containing only a YYYY-MM-DD date. Live sets also accepts a single U.S. date like `2/14/2027` or `Festival · Day 1 · 2/14/2027`. It ignores ratings, review dates and release-only picks. These reminders stay in the calendar. They never nominate a day or appear in its yearbook chapter.

Optionally open a local Journal Companion JSON export. Studio groups experience titles by the UTC day of `sortDate` in milliseconds. Check late nights against your local calendar. Without a sort date, titles starting with an ISO date such as 2024-02-29 still work. A dot marks a memory and a star marks a nomination. Search by word or date, then choose a matching day. Changing or clearing the file removes the old journal titles and keeps your title in progress. Press Enter to save the title. Closing the calendar clears the history.

Choose **Compare days** to review adjacent nominees. Choose the day you prefer, undo a choice or cancel the comparison. Only **Apply day order** changes the ranking. **Undo day change** reverses the most recent nomination, removal, title edit or move while the calendar stays open.

**Download backup** includes private nominations, dates and order. Use **Open backup** in this build to restore them. Older builds can discard this field when saving. Merge cards, Markdown and ballots exclude this chapter. In **Print yearbook**, check only the individual titles you want to include in the PDF or PNG. Approvals reset when you close the dialog. Dates and source text stay out of the chapter unless you type them into a title.
