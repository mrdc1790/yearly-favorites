# Yearly Favorites

Yearly Favorites is an offline-first app for anyone who wants to create, enjoy, preserve, share, and compare annual and all-time rankings. Keep track of the films, shows, records, books, games, live events, and trips you want to remember, and compare picks with friends.

The goal is an accessible, enjoyable experience that requires no technical knowledge: easy setup, intuitive ranking, understandable saving and recovery, comfortable mobile use, and thoughtful sharing. Advanced capabilities should be available without overwhelming casual users. Adam’s Rankings remains separate personal recordkeeping and data infrastructure.

A single film card can rank differently in **Watched in 2026** and **Released in 2026**. An older discovery can top your watched list while new releases keep their own ranking.

[Download the current HTML from main](https://raw.githubusercontent.com/mrdc1790/yearly-favorites-studio/main/index.html) · [Latest packaged release](https://github.com/mrdc1790/yearly-favorites-studio/releases/latest/download/yearly-favorites.html) · [User guide](docs/TUTORIAL.md)

![Fictional Movies board with separate Watched in 2026 and Released in 2026 rankings](docs/screenshots/fictional-movies.png)

## Open your first collection

1. Save the current HTML as `index.html` and open it in a recent browser. If the link displays source text, use **Save link as** on the link above. From a checkout, open `index.html` directly.
2. Choose **Explore a sample**. Compare the Movies lists or open **TV shows → Second Ferry → Seasons**.
3. Choose **Back to my archive → Start a year**. Add a few picks and use **Download backup** to keep a separate copy. Start on desktop if your phone previews downloaded HTML without running it.

The [v1.2.0-rc.1 prerelease](https://github.com/mrdc1790/yearly-favorites-studio/releases/download/v1.2.0-rc.1/yearly-favorites-v1.2.0-rc.1.html) adds Favorite Days and linked movie records. Download a backup before testing. Both the candidate and stable v1.1.0 use schema 7. Older builds can drop private day nominations and extra movie sources when saving. See the [device checklist](docs/RELEASE-READINESS.md) before adopting the candidate.

## Curate and compare

- **Create annual and all-time boards.** Use ordered lists, S–D tiers, or a Face-off to review a proposed order from pairwise choices.
- **Capture the context.** Keep notes, tags, optional scores, and trip dates. Add an ordered list to a card for a show’s seasons or an album’s tracks.
- **[Favorite Days](docs/TUTORIAL.md#favorite-days)** in v1.2.0-rc.1 lets you search local journal titles, compare dates privately and approve individual titles for the printed yearbook.
- **Review imports.** Paste spreadsheet cells or open a CSV or TSV. Dedicated importers support IMDb ratings, Letterboxd diaries, and Goodreads library exports. On Movies, confirm a match to show both providers on one card. Use the current build for linked backups. Album imports can group Spotify track rows by album.
- **Reuse and share deliberately.** Save a board layout as a template. [Choose which lists to share](docs/TUTORIAL.md#share-one-list-with-a-friend), compare ballots with friends, or merge new cards from another archive while preserving existing ranks.

### Finish a year

- Find unfinished lists in the [unranked inbox](docs/TUTORIAL.md#review-pending-picks-for-a-year). Check close calls with [neighbor review](docs/TUTORIAL.md#review-neighboring-positions).
- On main, [undo a board import](docs/TUTORIAL.md#undo-an-import) before your next edit. Try the [first-use exercise](docs/FIRST-USE.md) to practice recovery and sharing with fictional files.
- Check what changed against an [earlier backup](docs/TUTORIAL.md#compare-an-earlier-backup-without-restoring-it). If the browser cannot open your draft, [keep the original before replacing it](docs/TUTORIAL.md#recover-an-unreadable-browser-draft).
- [Compare group votes](docs/TUTORIAL.md#rank-with-a-group) or [preview a yearbook](docs/TUTORIAL.md#print-a-yearbook) to save one picture per selected list.

### Rank by personal score

Choose **By score** to [preview a sort or tier changes](docs/TUTORIAL.md#preview-a-ranking-by-score). Only checked cards move. Use **Undo ranking** to restore the previous order.

On main after v1.2.0-rc.1, select a rank number and choose **Find my spot** to position one pick by comparing it with a few others. Review the overall rank and neighbors before confirming.

For [same-year events](docs/TUTORIAL.md#same-year-events), matching lists open in one view. You can always display both and rank them independently.

### Rank items inside a card

Edit a pick, expand **Ranking inside this card**, and give the list a name. Enter one title per line in rank order and open the named list from the saved card.

## Privacy and portability

The offline app processes files on your device and runs without accounts, telemetry, or automatic sync. Its recovery draft is unencrypted browser storage. Storage availability varies by browser and file location, so keep dated backups. Selecting a Spotify link opens Spotify.

| Export | What it carries |
| --- | --- |
| Backup JSON | The full archive, including notes, source metadata, and templates. Keep it private. |
| Ballot JSON | One page’s rankings, board names, titles, credits, context, and an optional display name. Preview the shared fields first. |
| Markdown | A readable page that can include notes, scores, and trip details. Review it before sharing. |
| Template JSON | The layout, including names, colors, and settings. |

## Browse the sample archive

[Fictional 2026](examples/2026.md) · [Fictional 2025](examples/2025.md) · [Sample import CSV](examples/movies-2026.csv) · [Blank Markdown template](templates/year.md)

## Build and test

The runtime is plain HTML, CSS, and JavaScript. A Node script bundles the app into the tracked `index.html`. The versioned archive model validates imports and migrates older backups. [Architecture and archive format](docs/PLAN.md)

Use Node.js 18 or newer. Run `npm run build` and `npm test` from the source directory. The build and tests require no package installation.

## License

[MIT](LICENSE) covers the project files and the bundled app. You own your archive and choose what to share from it.

## EPs and albums

On Albums, edit a Spotify favorite or any other release and enter its total runtime in minutes. For new CSV picks, include Album Runtime Minutes with the complete release length. Spotify links alone supply no runtime. Auto treats releases under 30 minutes as EPs and 30 minutes or longer as albums. Choose EP or Album manually to override Auto. Both includes unclassified picks marked Runtime needed. Dragging a filtered rank tile reorders only matching slots in that list. Switching filters preserves rankings.
