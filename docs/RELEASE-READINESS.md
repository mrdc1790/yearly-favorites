# Next stable release readiness

## Candidate

The post-v1.1.0 changes include import undo, recovery safeguards, comparison
and sharing improvements, and nested ranking controls. A minor release
(v1.2.0) fits the added functionality. The archive schema remains v7.

## Validation

- The December 31 build passed 68 repository tests, including linked movie imports and backup replay.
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
  v7 readers can discard the additional source or dates when resaving.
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
