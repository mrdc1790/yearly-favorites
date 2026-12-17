# Contributor guidance

- Edit the shell, styles, and scripts under `src/`. Use Node.js 18 or newer and run `npm run build` to regenerate the standalone `index.html`.
- Run `npm test` before submitting changes. Open the resulting HTML directly in a browser with networking disabled when checking UI changes.
- Keep the core app usable offline without accounts, a build-time package install, or runtime service dependencies. Preserve compatibility with existing archive files.
- Use fictional data for examples, tests, issue reproductions, and screenshots. Keep personal backups, source exports, and credentials outside the repository.
- Build downloadable releases from the approved source revision and verify that the HTML carries the project’s license notice.
