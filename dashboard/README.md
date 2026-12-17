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
