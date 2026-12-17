# Screeps telemetry backups

This project uses scheduled GitHub Actions rather than an always-on collector.

## What is collected

Every six hours, the workflow requests the complete Screeps Memory object through the authenticated read-only Memory endpoint. Screeps returns a gzip-compressed JSON payload.

The workflow stores:
- An encrypted copy of the complete compressed Memory payload.
- A readable summary of room economy samples and economic-policy state.
- Capture timestamp, archive format, compressed size, and SHA-256 digest.

The summary deliberately avoids creep names and other per-creep Memory details. The encrypted archive preserves the complete Memory object for later recovery or deeper analysis.

## Important limitations

This is periodic backup, not continuous telemetry:
- GitHub scheduled workflows may start later than their nominal schedule.
- Console output and CPU WebSocket events are not available as historical REST snapshots, so this workflow does not claim to archive every console message or every tick of CPU data.
- The backup captures the Memory state at the time of each successful run. It cannot reconstruct events that happened between snapshots and were not retained in Memory.
- The bot's existing rolling economy history remains bounded by its in-game sampling configuration.

## Storage and privacy

The repository is public. Full Memory archives must therefore be encrypted before they are committed.

AES-256-GCM encryption uses the GitHub Actions secret TELEMETRY_ENCRYPTION_KEY. It must contain a randomly generated 32-byte key encoded as 64 hexadecimal characters or base64. Keep a secure copy of this key outside GitHub. Without it, encrypted archives cannot be recovered.

The existing SCREEPS_TOKEN secret is used only to read Memory. Its Screeps auth-token scope must permit GET /api/user/memory. The workflow never writes to Screeps.

The archives are stored on the separate telemetry-data branch. This is intentional: commits to that branch do not trigger the bot's main-branch deployment workflow.

## Setup

1. In the repository's Settings → Secrets and variables → Actions, add TELEMETRY_ENCRYPTION_KEY.
2. Generate a 32-byte random key locally, encode it as hex or base64, and save a secure offline copy. Never commit the key or paste it into source files.
3. Confirm SCREEPS_TOKEN is present and has read access to the Memory endpoint.
4. Run the Backup Screeps Memory workflow manually from Actions once to verify the connection and backup.
5. Check the telemetry-data branch for an encrypted archive and its matching summary JSON file.

## Restore / inspect an archive

With the same TELEMETRY_ENCRYPTION_KEY available in the environment, run:

    node scripts/backup-telemetry.js --decrypt <archive.json.gz.enc> <memory.json>

The resulting JSON file contains the complete Memory snapshot. Treat it as private operational data.

## Validation

The backup script uses Node.js built-in modules only. Its tests cover response decoding, malformed payload rejection, encryption/authentication, summary extraction, and archive round-tripping.
