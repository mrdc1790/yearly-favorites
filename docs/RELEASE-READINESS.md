# Next stable release readiness

## Candidate

[v1.2.0-rc.1](https://github.com/mrdc1790/yearly-favorites-studio/releases/tag/v1.2.0-rc.1) is a prerelease. Verify the [HTML](https://github.com/mrdc1790/yearly-favorites-studio/releases/download/v1.2.0-rc.1/yearly-favorites-v1.2.0-rc.1.html) against its [SHA-256 file](https://github.com/mrdc1790/yearly-favorites-studio/releases/download/v1.2.0-rc.1/yearly-favorites-v1.2.0-rc.1.html.sha256). Use a fictional archive for acceptance.

## Remaining acceptance

- [ ] Open the downloaded HTML on a physical Android phone. Record model, OS, browser and result.
- [ ] Test touch, scrolling, cancel and undo with [the reorder example](../examples/reorder.json). Transfer and restore the resulting backup and compare parent and nested positions.
- [ ] With a human screen-reader user, check spoken position, keyboard focus recovery and Favorite Days sharing approvals. Record actual results.
- [ ] Record independent first use and any blockers before deciding on stable publication.

The post-v1.1.0 changes include import undo, recovery safeguards, comparison
and sharing improvements, nested ranking controls, score previews,
same-year event views and Favorite Days. A minor release
(v1.2.0) fits the added functionality. The archive schema remains v7.

## Validation

- The earlier December 31 [candidate](https://github.com/mrdc1790/yearly-favorites-studio/commit/422ac07402b014dbde10b74716c604fc53d08e1f) passed 75 repository tests. Later builds add calendar lookup, comparison and annual rollover checks. Verify the checksum from the matching build before testing.
- Offline Chrome workflows passed at 320 × 568 and 1366 × 768.
- The browser checks cover backup replay, scores, keyboard focus, import
  undo and selective sharing. Emulated gestures cover filtered rank tiles,
  empty tiers, nested entry grips, cancellation and undo. The narrow
  viewport uses desktop emulation.
- A fictional 2027 board exercises three genres, both annual lists and
  all three release filters. Each of 18 touch and 18 desktop drags checks
  the entire archive, including hidden positions and release overrides.
  The resulting backup must reopen with the same order.
- On the phone, use the fictional reorder archive. Drag a chapter, undo
  and save a second move. Check the parent rank and scores after transfer
  and reopen. Try scrolling from a card title, dragging its tile and
  moving to an empty tier. Listen for the position and restored focus.
- Save linked IMDb and Letterboxd records with the new build. Earlier
  v7 readers can discard the additional source, dates or Favorite Days
  chapter when resaving. Keep the original backup.
- Offline checks also exercised a score preview with protected positions,
  undo, divergence of matching annual lists and an older event experienced
  later. Check both orders after restoring a backup.
- With fictional data, nominate two days, change their order and reopen
  the backup. Approve one title for the yearbook. Verify that the image
  shows just that title, clearing approval removes the preview and reopening
  the print dialog starts with no approved titles. Never use real journal
  entries during device acceptance.
- Physical phone file opening, transfer, touch and spoken screen-reader
  feedback remain to be verified. Record device and browser results.
- Independent first use and private historical adoption remain open
  research items. Laptop checkout alignment requires laptop evidence.

## Publication

After the physical checks pass, build from the approved revision and
verify the HTML license notice. Publish the HTML and its SHA-256 checksum
with release notes. Preserve v1.1.0 and earlier assets. Replace the private
Drive application copy in place and verify its SHA-256 against the release.
Update the tutorial and shared records with the published tag and checksums.
