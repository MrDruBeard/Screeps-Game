# Local Screeps telemetry dashboard

The dashboard reads the public, human-readable backup summaries from the repository's \`telemetry-data\` branch. It does not access Screeps directly and does not need the Screeps token or telemetry encryption key.

## Run locally

Requirements: Node.js 18 or newer.

1. Clone or pull the repository.
2. Open a terminal in the repository folder.
3. Run:

   \`\`\`sh
   npm run dashboard
   \`\`\`

4. Open http://localhost:4173 in your browser.
5. Press Ctrl+C in the terminal to stop the dashboard.

Optional: set \`DASHBOARD_PORT\` to use another local port.

## Dashboard tabs

- **Overview:** latest backup, room coverage, recent snapshots, and active economy rooms.
- **Performance:** CPU, bucket, and serialized Memory history across backups.
- **Room economy:** source energy, spawn energy, dropped/container energy, and workforce.
- **Backup history:** all available snapshots, encrypted archive availability, and latest-vs-previous comparison.

The dashboard refreshes on demand with the Refresh button. The local server caches GitHub backup listings for five minutes to avoid excessive API requests. Charts use hourly snapshots; performance fields will appear only in backups that contain performance telemetry. Older summaries remain supported.

This is a read-only local viewer. It does not modify the game, GitHub branches, or backup data.


## Published dashboard diagnostics

The hosted dashboard reads summary JSON files from the public `telemetry-data` branch through GitHub's Contents API. If the header reports a connection or rendering problem, the status now includes the failing stage and a concise error message; the browser console records the full error object. A missing dashboard element is reported in the console and skipped rather than causing a null-element property access to stop the rest of the page.

The published page declares its own SVG favicon at `./favicon.svg`, so browsers use the project-page asset instead of requesting a missing site-root `/favicon.ico`.

If the archive is reachable but has no summary files, the dashboard reports that separately from a network/API failure. These changes affect dashboard presentation and diagnostics only; they do not alter Screeps bot behaviour or telemetry data.
