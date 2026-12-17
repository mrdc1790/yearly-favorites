# Personal ranking canvas

Each year has an overview and a collection of category boards. The default layout covers movies, TV shows, books, albums, artists, live sets, festivals, vacations and trips, and video games. Start with a template, then build each year around what mattered to you.

## How the lists work

- **Experienced** uses the year you watched, read, played, heard, or attended something.
- **Released** uses the release year. Use the year of a season, edition, or recording when that's what the pick describes.
- **Happened** uses the year an event took place. An older festival set you found online can be an experience this year while retaining the date of the performance.

One card can be in two lists on the same board. Editing its title, dates, or note edits the card in both places. Order and tier are separate for each list. A list can only rank cards whose relevant date matches the year. The form fills in that date when you select a list and leave the date blank. First review your cards in ranked order or drop them into tiers. Switching from tiers to ranked order flattens the visible rows from S to D.

## Storage and compatibility

Archive schema version 6 contains `years`, `templates`, and an optional `allTime` page. Annual pages contain a year number, title, introduction, and ordered `boards`. Each board has its own pick pool and ordered `{ id, tier }` references in `lists.experienced` and `lists.origin`. A pick can also store credits, event context, genre tags, and a personal score. Trips can store a departure date, return date, and companion names. All-time boards use the same layout and one ranking per board. The archive reader checks references, tiers, uniqueness, and annual date matches before replacing an open archive.

Version 1 uses ordered `{ title, note }` entries under `categories`. Loading it keeps the year, category order, notes, and ranks. Its entries become Experienced placements in the corresponding year. Release and event years remain unknown. A version 2 backup opens with its two annual lists and starts without an all-time page. Version 3 backups preserve all-time lists. Version 4 backups preserve trip details. Version 5 added Spotify album and playlist IDs. Version 6 adds an optional `ranking` with a name and ordered titles to each pick.

Browser storage holds a recovery draft for the HTML file when the browser supports it. A stale tab avoids overwriting a changed draft and can still download a separate backup. A `.template.json` file contains a name and board settings for creating new years. A `.ballot.json` file contains a display name, scope, and ranked entries for comparison. Ballots are opened separately from backups and compare against the selected page.

## Where card rankings can go next

The first version keeps a single named list on a card. A future show or artist profile could live once in the archive and be opened from multiple years. Its seasons, episodes, albums, and tracks could have their own source IDs so the same track can appear in an album ranking and a cross-artist songs board. A director credit could open a filmography seeded from the Films sheet and let the user select and order the movies they want to rank. Import previews should show the source matches and keep candidate order separate from deliberate ranking.

## Try it with a real year

Start with one or two categories and a mix of old discoveries and this year's releases. Rank a couple of picks in both lists, save and reopen the backup, then export the year to Markdown. Try the template in an empty archive and check that it starts with the layout you expected. Use this pass to see which categories and layouts you actually want to carry into the next year.
