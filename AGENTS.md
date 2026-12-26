# Contributor guidance

- For archive or importer work, check the [history walkthrough](docs/TUTORIAL.md#find-imported-history-and-choose-favorites). Verify the intended year, board, list and visible order after parsing. Use unranked for history without explicit tiers. Preserve deliberate tiers and independent provider scores. Never infer intent from a legacy tier letter alone.

- Edit the shell, styles, and scripts under `src/`. Use Node.js 18 or newer and run `npm run build` to regenerate the standalone `index.html`.
- Run `npm test` before submitting changes. Open the resulting HTML directly in a browser with networking disabled when checking UI changes.
- Keep the core app usable offline without accounts, a build-time package install, or runtime service dependencies. Preserve compatibility with existing archive files.
- Use fictional data for examples, tests, issue reproductions, and screenshots. Keep personal backups, source exports, and credentials outside the repository.
- Build downloadable releases from the approved source revision and verify that the HTML carries the project’s license notice.
