# Personal ranking canvas

Each year has an overview and a collection of category boards. The default layout covers movies, TV shows, books, albums, artists, live sets, festivals, vacations and trips, and video games. Start with a template, then build each year around what mattered to you.

## Migration verification

Keep **schema 7** as the development baseline. The app release number and
archive format are independent. Reusing 1 would route modern boards through
the legacy category reader. Even an empty archive could lose its templates
and all-time page when mislabeled. Use a new schema number for a future
incompatible change and retain the older readers.

The [v1.0.0 release](https://github.com/mrdc1790/yearly-favorites-studio/releases/tag/v1.0.0)
ships HTML and checksums. Its reader accepts schemas 1–6 and its writer emits
6. Keep the original backup before opening it in a newer build. The released
reader rejects a v7 download even if every card is ranked.

On December 28 the published HTML matched its SHA-256 file. A fictional
archive made with the tagged v1.0.0 model retained independent list order,
ratings and nested rankings through v7 save and reopen. The released model
rejected the v7 copy. Run `node --test tests/model.test.cjs tests/archive-compatibility.test.cjs`
to check the legacy category conversion and synthetic v2–v7 inputs against
the current reader. These fixtures exercise supported fields, without
claiming to reproduce every historical writer.

All 30 tests passed for the v7 change. Offline Chromium checks covered filtering, ranking, unranking and downloading backups. Both v6 and v7 backups passed the archive parser. Reversing only the schema bump and verified placeholder changes reproduced the complete original archive. Keep the v6 copy for rollback with older builds. See the roadmap for unresolved legacy A placements.

## How the lists work

- **Experienced** uses the year you watched, read, played, heard, or attended something.
- **Released** uses the release year. Use the year of a season, edition, or recording when that's what the pick describes.
- **Happened** uses the year an event took place. An older festival set you found online can be an experience this year while retaining the date of the performance.

One card can be in two lists on the same board. Editing its title, dates, or note edits the card in both places. Order and tier are separate for each list. A list can only rank cards whose relevant date matches the year. The form fills in that date when you select a list and leave the date blank. First review your cards in ranked order or drop them into tiers. Switching from tiers to ranked order flattens the visible rows from S to D.

## Storage and compatibility

Archive schema version 7 contains `years`, `templates`, and an optional `allTime` page. Annual pages contain a year number, title, introduction, and ordered `boards`. Each board has its own pick pool and ordered `{ id, tier }` references in `lists.experienced` and `lists.origin`. Each placement accepts S–D or `unranked`. Versions 1–6 retain their original order and tiers without guessing intent. The unranked group keeps source order within each list and is excluded from ballots and position numbers. A pick can also store credits, event context, genre tags, and a personal score. Trips can store a departure date, return date, and companion names. All-time boards use the same layout and one ranking per board. The archive reader checks references, tiers, uniqueness, and annual date matches before replacing an open archive.

Version 1 uses ordered `{ title, note }` entries under `categories`. Loading it keeps the year, category order, notes, and ranks. Its entries become Experienced placements in the corresponding year. Release and event years remain unknown. A version 2 backup opens with its two annual lists and starts without an all-time page. Version 3 backups preserve all-time lists. Version 4 backups preserve trip details. Version 5 added Spotify album and playlist IDs. Version 6 adds an optional `ranking` with a name and ordered titles to each pick.

Browser storage holds a recovery draft for the HTML file when the browser supports it. A separate browser preference remembers the last year or all-time page, board, and selected list when reopening a draft. The preference stays in the browser. A stale tab avoids overwriting a changed draft and can still download a separate backup. A `.template.json` file contains a name and board settings for creating new years. A `.ballot.json` file contains a display name, scope, and ranked entries for comparison. Ballots are opened separately from backups and compare against the selected page.

Ballot selection lasts for one dialog. The preview and download use the
same checkboxes. Export validates the schema and the comparison reader's
4 MB limit against the encoded JSON. Excluded lists stay in the full
archive. Comparison uses only title, credit and context within each board
and list, excluding ambiguous repeats from shared positions.

## Where card rankings can go next

Each card can contain one named list of titles. Edit titles as text, or open the saved ranking from either placement and choose **Reorder entries** to move them with the arrow buttons, by number or by dragging a title to a position on desktop. The backup and Markdown export include the saved order.

- **Entry editing.** Try optional half-point scores on fictional episodes and tracks in the sample. Confirm that moving entries keeps each score attached and clearing a score leaves order intact. Persistent entry scores still need evaluation. The parent card already supports an editable score, and the media importers keep source ratings with their provenance. If nested entries gain import support, preserve both the original source value and any personal edit through re-import, merge, and backup.
- **Deeper lists and reusable profiles.** In **Explore a sample → Try deeper rankings**, open a season of Second Ferry or an album by Glass Orchard. Move an episode or track up, return and move its parent. Check that reopening the parent keeps its own ordering. Closing the exercise resets both trees. The exercise never enters archive storage or exports. A shared profile could open from multiple years, and stable source IDs could let a track appear in both an album list and a cross-artist ranking. Validate those workflows before choosing an archive migration.
- **Director filmography imports.** Start from a user-supplied film table. Preview matched credits and uncertain identities, then let the user select titles and choose their order. Use fictional data for public examples.

## Try it with a real year

Start with one or two categories and a mix of old discoveries and this year's releases. Rank a couple of picks in both lists, save and reopen the backup, then export the year to Markdown. Try the template in an empty archive and check that it starts with the layout you expected. Use this pass to see which categories and layouts you actually want to carry into the next year.
