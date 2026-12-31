# Yearly Favorites roadmap

See [PLAN.md](PLAN.md) for architecture and [TUTORIAL.md](TUTORIAL.md) for usage.

## Product priorities

These priorities describe desired outcomes, not release commitments. The Now / Next / Later sections track discovery and candidate work; their ordering may change with evidence.

- **P0 — Foundational experience:** Make access and first-time onboarding frictionless, aiming for a first ranking within two minutes. Make saving and recovery safe and understandable, and make previous rankings easy to resume.
- **P1 — Core product experience:** Make ranking intuitive and enjoyable on desktop and mobile. Explore attractive, privacy-conscious sharing, friend comparisons and social ranking activities, and deep nested rankings for creative catalogs and hierarchical collections.
- **P2 — Workflow improvements:** Preserve history and compare years, capture candidates quickly, improve import review and reconciliation, and make board templates reusable.
- **P3 — Optional enhancements:** Explore descriptive analytics and optional metadata enrichment without overwhelming casual users or requiring external services.

## Now — [validate v1.2.0-rc.1](RELEASE-READINESS.md#remaining-acceptance)

- [x] [Keep the v7 archive baseline](PLAN.md#migration-verification) and verify v1–v7 input compatibility. Preserve the original v6 download for use with the published v1.0.0 app.

- [ ] During the real-year walkthrough, locate imported trips and festivals from the annual page. Check that users can tell an empty default board from a populated custom history board and distinguish recorded attendance from a deliberate favorite. See [history walkthrough](TUTORIAL.md#find-imported-history-and-choose-favorites).
- [x] Reorder matching ranked slots with genre and release filters. Show runtime-based Album or EP badges and fill missing runtimes on exact Spotify album matches.
- [x] Add explicit Unranked placements, an Unranked only filter and per-list ranking controls. Preserve personal tiers and independent ratings on archive reload.
- [x] Reproduce and fix hidden imports and cross-board filters with fictional rows. Verify that an invalid date cannot assign a year and that a valid second date still qualifies its own list.

The app reopens the last year or all-time page, board, and selected list when restoring a browser draft. An offline Chromium pass at 1,280 and 360 CSS pixels covered the fictional Movies CSV, the Watched and Released lists, Face-off apply and undo, direct moves within filtered lists, nested ordering by keyboard and emulated touch, backup preview and restore, draft resume, Markdown export, and ballot comparison. Desktop dragging also passed. The harness loaded the standalone bundle through an intercepted local URL because the workspace browser blocks direct file URLs. The pass observed no HTTP requests beyond that local load.

- [ ] Complete a real-year tutorial pass: import, experienced/released lists, Face-off, nested rankings, backup/reopen, export and ballot comparison.
- [ ] Record friction with reproduction steps and expected behavior; use fictional examples in public reports.
- [ ] Test physical Android and iOS devices where available, downloaded HTML, touch reorder, narrow screens, backup import/export, and Safari; distinguish untested platforms.
- [ ] Evaluate a hosted fictional demo on a separate origin. Verify storage isolation, no personal data, no background network requests, backup portability and mobile behavior before deployment approval.
- [ ] Check keyboard navigation and manual screen-reader behavior.
- [ ] Use the [fictional walkthrough and observer key](FIRST-USE.md). Observe nontechnical users independently open the app, create and rank several movie candidates, distinguish experienced from released rankings, save, close and resume, share and compare with another person, and complete comparable tasks on supported mobile devices. Record task completion, observed friction and assistance required. With follow-up, record whether participants voluntarily return; do not add telemetry. Treat independent completion and voluntary repeat usage as product success signals.
- [ ] Investigate hosted access as a possible way to reduce onboarding friction, alongside the hosted fictional demo evaluation above. Do not assume hosting, accounts, a backend or deployment.

### Hosted sample decision: keep the download as the entry point

Two simulated HTTPS origins in a fresh Chromium profile kept their drafts
separate. At 320 × 568, **Explore a sample** opened the fictional rankings
in one tap and **Back to my archive** left that origin empty. Reloading the
other origin retained the Books draft. Its downloaded JSON reopened in
the standalone HTML with networking disabled, including scores and order.
The browser observed no additional page requests.

Repeat with `node scripts/check-portability.cjs` after the normal build and
test. This optional check uses Playwright Core and an existing Chromium
executable. Set `PW_CORE` to the absolute package directory if it is outside
the Node module search path and `PW_CHROME` to the browser executable.
The check runs at 320 × 568 and 1366 × 768 with touch enabled. It checks focus containment on opening the yearbook and group ranking, and horizontal fit after previewing the PNG. It serves the bundle from memory in the test context. No server is published.
The offline phase now reorders Chapters, downloads and reopens the result,
checks the entire archive including both ratings, and compares a Released-only
ballot while verifying that the full browser draft remains intact.

Defer deployment. The current sample still asks newcomers to open the app
and choose the sample. It also exposes the regular backup picker. Before
hosting, check whether a demo actually reduces setup friction with new users,
isolate it from the personal editor and test the native mobile download.
Offline reopening here used the saved HTML. The hosted URL has no offline
installation guarantee.

### Check ballot feedback with a screen reader

With the fictional Books archive, share a ballot from the year overview.
Open **Compare ballots** and select that file. Listen for the count of lists
with shared picks while focus stays on the file control. Choose an archive
instead and check that the previous result clears and an error is announced.
Then compare a valid ballot with entirely different titles. Expect zero
shared lists and no lingering error.

Repeat a title with identical credits and context on one ballot. Check that
the status reports the ambiguity, the matching title appears separately, and
other shared picks keep their original positions. Recheck with a unique
title after loading a malformed file. On December 29 this passed offline
in Chromium at 320, 412 and 1280 CSS pixels using a 23-entry Books ballot.

An offline Chromium check at 320 × 568 and 412 × 892 found a polite status
in the accessibility tree, correct totals for both ballots, and no horizontal
overflow. Actual spoken feedback and native mobile file pickers still need
a device pass.

### Protect the newer tab

The offline check opens a second tab that saves a different draft and a
2030 Movies selection. Navigating to Books in the stale 2026 tab must leave
both the newer archive and its resume location intact. Save any edits in
the older tab as a separate backup before reloading.

### Try restoring an older list

Add a newer empty year to the fictional Books example. Open the older Books
board, select just the Read list and download a backup. Ask a tester to get
back to the same list after opening that download. Observe whether they
notice the return option and can identify the active year without help.

Offline Chromium verified that **Return to** restores the earlier board and
single list through a reload. Cancel kept the active list. An unrelated year
offered no return option. Leaving the option unchecked opened the newest
overview. Independent first-use observation remains open.

### Recheck ratings after a phone backup

In a fresh browser profile, open the downloaded HTML offline and use **Open
backup** with [the fictional Books archive](../examples/reorder.json). On
Fictional Hills, open **Chapters**, choose **Reorder entries**, move Two
earlier once and **Save order**. Download the backup and reopen that download.
Expect Two, One, Three with Fictional Harbor still first. Check the downloaded
JSON for Fictional Hills: personal rating 8, Goodreads rating 5, source ID
12345 and date 2026-01-01.

Desktop Chromium passed this check offline with touch emulation at 360 × 740.
For keyboard coverage, extend Chapters to 16 entries. Move the first entry
to the end and back using Enter. Check focus stays visible above the sticky
buttons, the status announces the position, and Escape returns focus to
Chapters. Offline desktop Chromium passed all 30 moves at 320 × 568,
320 × 740 and 1280 × 800, including the browser accessibility status text.
For a long-list check, extend the fictional Books list to 23 ranked cards.
Move the first book to position 23 by number, then back to 1. Focus used
to land below the viewport after the first move. On December 29, both
positions and the saved Chapters control stayed in view in offline Chromium
at 320 × 568, 390 × 844 (emulated touch) and 1280 × 800. The downloaded
archive matched the input except for the intended chapter swap.

The portability script now exercises 16 chapters at both viewport sizes.
It rejects position 17, moves Chapter 1 down and back with 30 Enter presses,
checks focus against the sticky footer after every move and verifies Escape
returns to the same control with the original archive intact. Status text
is checked in the browser. Spoken announcements still need a listener.

Record the physical phone, screen reader, browser and result separately. Optional episode and track scores are available only in the disposable
sample exercise. Personal archives still have no entry scores.

## Next — candidate improvements
| Idea | Value / acceptance criterion |
| --- | --- |
| Quick capture and unranked inbox | Use the Unranked inbox to find pending decisions across boards. Check that people can distinguish deliberate tiers from unranked imports. |
| Card ranking improvements | Entry arrow buttons support pointer, touch, and keyboard input and preserve the parent card's placement. Desktop title dragging uses the target row’s position. Verify the saved order and parent ratings on a phone using the buttons. Scores per entry remain a sample experiment. See [PLAN.md](PLAN.md). |
| Friend comparisons and social activities | Share ballot supports individual lists and a matching preview. Duplicate matches are flagged. Observe whether two people can independently select, exchange and compare the intended lists. Main offers optional partial votes on common lists and can ignore hidden context or credits during comparisons. Check whether participants understand the denominator and missing votes. |
| Ranking ergonomics | Select a rank number to move a pick directly to a position. With filters on, the move stays within matching slots. Evaluate search, filter improvements, bulk selection and undo. |
| Import review | IMDb Movies can add an existing card to a second list after explicit selection. Spreadsheet previews flag unsupported scores and tiers. A validation failure discards the pending batch. Replays preserve notes, scores and order. Undo import restores the previous board before another edit. Observe whether people distinguish a second placement from a new card, resolve skipped rows and find undo. |
| Year comparison | Compare years or backups and filter to the largest moves. Check whether users distinguish list movement from a change in personal score. |
| Historical snapshots | The fictional CSV exchange previews original ranks, scores and sources, then adds unranked All-time candidates. Verify a private source separately before adoption. |
| Backup UX | Restore previews show years, pick counts and templates, with an option to download the current archive before replacement. Merge previews identify skipped ambiguous cards by year, board, title and reason. Check whether users can resolve them and whether they need a last-backup date. |
| Shareable yearbook | Main previews one PNG per selected list and offers optional credits. Observe whether people catch unintended disclosures before downloading or printing. |
| Board templates | Improve reusable category layouts based on actual use; avoid mandatory uniform scoring. |
| Ranking confidence | Explore pairwise review of uncertain neighbors rather than forcing full reranking. |

## Later — exploratory
- [ ] **Category-aware date views and defaults.** Keep independent Experienced in and Released in rankings where both dates matter for media. Default festivals and live sets to a single Attended in view and vacations to a single Trip year view. Hide release-year controls for these defaults. Consider which labels and views custom boards should offer, including how to distinguish a recorded set's performance year from the year someone watched it.
- [ ] **Review legacy A placements.** Investigate ambiguous A placements retained during migration to schema v7. Compare historical import logic with private backups and original source records to distinguish automatic assignments from deliberate personal rankings. Document the evidence for each conclusion and preserve uncertain placements in their original tier and order. An A alone cannot establish intent.
- Test the disposable TV and music hierarchy in the sample before changing archive storage. Evaluate reusable profiles and try the director filter with fictional IMDb rows. See [PLAN.md](PLAN.md).
- Descriptive analytics: genre mix, repeat favorites, rank movement and score distributions; distinguish missing data and small samples.
- Optional local metadata enrichment or import adapters; no mandatory service dependencies.
- Portable multi-device workflow: improve explicit backup export, transfer, and restore between devices; make the current copy and conflict risks clear.
- Friend ballot comparison enhancements, including agreement measures and transparent aggregation.
- Installable hosted experience only if real-device testing demonstrates value; keep standalone HTML supported.

## Guardrails and prioritization
The app is intentionally offline-first: its core workflows run locally without a database server, account system, automatic cross-device synchronization, or required external service. Browser drafts are local recovery aids, not durable backups; users explicitly export and transfer backup files between devices. Optional hosted access or integrations must not make those dependencies necessary. Verify core workflows with networking disabled and check backup export and restore across browser contexts when changing storage or portability.

Use fictional public fixtures, preserve backward-compatible archives, require explicit sharing, and keep private source exports out of the repository. No telemetry is required. Detailed external rankings remain separate from curated boards. Do not implement every idea by default. Promote ideas after repeated friction or a clear user outcome; record effort, evidence, acceptance criteria and status. Build and test each bounded change, verify offline behavior and archive replay, and checkpoint before expanding scope. No deployment or infrastructure expansion without approval.

## Ranked list tools

- [x] Preview a Top 10 boundary swap and present a countdown with optional podium guesses. See the [walkthrough](TUTORIAL.md#finish-and-present-a-ranked-list). Physical phone and screen-reader validation remain open.
- [x] Compare festival transfers and movie pairings in temporary [planning views](TUTORIAL.md#plan-from-your-rankings). Movie runtime uses the optional minutes field.
- [x] Append selected visible unranked picks and undo the most recent ranking action. Verified backup replay and exact undo with a fictional archive. Independent workflow observation remains open.
- [x] [Compare two years](TUTORIAL.md#compare-two-years) locally for matching annual boards and individual lists. Historical snapshots and selective publication remain open.

### Movie ratings

- [x] Review IMDb and Letterboxd links, keep provider dates separate and fill missing sources from a Films CSV. Verify offline import, undo and backup replay. Older builds can lose the additional fields on save.

### Score review

- [x] Offer a one-time score preview for visible cards, separate pending from ranked picks, protect unchecked positions and support explicit tier thresholds. Tested zero, absent and tied scores, both lists, undo and backup export. No background reordering.
- [x] Show one list on entry to matching annual event boards and summarize both placements in the editor. Preserve distinct years, orders and unranked membership. All-time keeps its existing single ranking.

### Nested ranking validation

Touch checks also cover main list tiles. Emulated gestures moved a filtered pick without shifting hidden entries, placed a card into an empty tier and preserved the other annual list after undo.

Offline Chrome with a fictional archive verified emulated grip dragging, gesture cancellation, undo, Escape, keyboard reorder, live position text and exact backup restoration including ratings. Narrow layouts wrap long entries beside the arrow buttons. Physical phone and screen reader checks remain open.
- [x] Search visible picks by title, credit or context and select credit and context independently in ballot previews and downloads. Independent exchange observation remains open.
- [x] Print selected lists with a local preview, optional credits and a per-list limit. Offline Chrome print styles checked with fictional data. Physical printing remains unverified.
- [x] Reuse a saved nested list as an editable copy in a new card across matching boards. Verified cancel, independent edits and archive readback. Shared profiles and deeper nesting remain exploratory.
- [x] Preview a single dated candidate CSV in All-time, preserve the original rank and scale for review and keep source details outside the archive. Mixed snapshots and repeated identifiers block import. Historical comparison across archived source files remains open.
- [x] Show exact shared positions and tier matches with up to five largest differences. Keep ambiguous identities out of the calculation.
- [x] Open pending rankings from a year-wide inbox with separate list counts and unranked filtering.
- [x] Compare multiple local ballots using shared picks, explicit individual votes, equal weighting and duplicate warnings. Independent friend testing remains open.
- [x] Protect unreadable drafts from automatic replacement. Original text download, cancellation, competing tabs and explicit recovery verified offline.
- [x] Review neighboring positions starting anywhere in a ranked list, with skip, undo and preview before applying. Offline Chrome checked filtered slot preservation and exact undo.
- [x] Support subsets of boards when saving a reusable template or starting a year. Confirmed layout switching, empty-selection validation and private metadata exclusion.
- [x] Inspect earlier archive snapshots on the same board and year without replacing the active draft. Verified offline with alternate order, list switching and an absent year.
- [x] Download a single selected yearbook list as a PNG after reviewing the rendered image. Verified the downloaded image matches the preview in offline Chrome.
- [x] Filter IMDb Movie candidates by a director before explicit selection. Offline checks cover co-directors, repeated IDs, hidden selections, unranked placement and preserving edited credit.
- [x] Show source record numbers and reasons for skipped, repeated or invalid-date spreadsheet records during review.
- [x] Move a nested entry directly to a numbered position. Verified keyboard and touch movement, cancellation and source rating preservation on fictional cards.
- [x] Select individual boards for merging and preview updated counts and conflicts before applying. Verified cancellation, one-board import, All-time isolation and idempotent replay.
