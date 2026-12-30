# Next stable release readiness

## Candidate

The post-v1.1.0 changes include import undo, recovery safeguards, comparison
and sharing improvements, and nested ranking controls. A minor release
(v1.2.0) fits the added functionality. The archive schema remains v7.

## Validation

- Build and all 61 automated tests passed on December 30.
- Offline Chrome workflows passed at 320 × 568 and 1366 × 768.
- The browser checks cover backup replay, scores, keyboard focus, import
  undo and selective sharing. The narrow viewport uses desktop emulation.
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
