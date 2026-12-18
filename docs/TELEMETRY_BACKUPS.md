# Screeps telemetry backups

This project uses scheduled GitHub Actions rather than an always-on collector.

## Schedule and collection window

The workflow requests the complete Screeps Memory object from shard3 once per hour, at 17 minutes past the hour (UTC). GitHub Actions scheduled workflows can start later than their nominal time, and a scheduled run can occasionally be delayed or missed. Manual workflow dispatch remains available.

In-game economy observations are sampled every 100 ticks and retain the latest 250 samples per owned room. At normal tick speed this represents about 25,000 ticks, or roughly 6.9 hours. The backup therefore preserves a rolling window that overlaps the hourly snapshots. This is a bounded history, not a guarantee that every tick or every event is recorded.

Each economy sample includes:
- Source energy, source-container energy/capacity, dropped energy, spawn energy, and stored energy by structure category.
- Workforce totals, roles, WORK/CARRY parts, spawning creeps, and near-replacement creeps.
- Per-tick creep cargo energy/capacity and collection/delivery mode, plus a 12-pile dropped-energy location sample and grouped delivery free capacity every 100 ticks.
- CPU used at sampling time, CPU limit, CPU bucket, and serialized Memory size.

The room report exposes the latest performance sample, average sampled CPU use, minimum sampled CPU bucket, and maximum sampled Memory size across the retained window.

## What is archived

The workflow stores:
- An encrypted copy of the complete compressed Memory payload.
- A readable summary of room economy history and economic-policy state.
- Latest and rolling performance measurements where available.
- Capture timestamp, archive format, compressed size, and SHA-256 digest.

The summary deliberately avoids creep names and other per-creep Memory details. Per-tick creep playback includes only bounded cargo balances and the working-mode flag needed to distinguish observed collection- and delivery-mode idle frames. The encrypted archive preserves the complete Memory object for later recovery or deeper analysis.

## Important limitations

This is periodic backup plus bounded in-game telemetry, not continuous external monitoring:
- GitHub scheduled workflows may start later than their nominal schedule.
- Console output and CPU WebSocket events are not available as historical REST snapshots, so the workflow does not claim to archive every console message or every tick of CPU data.
- CPU, bucket, and Memory size are sampled every 100 ticks; short spikes between samples can be missed.
- Memory size is measured when the economy sample is taken and includes the global serialized Memory object.
- The backup captures the Memory state at the time of each successful run. It cannot reconstruct events that happened between snapshots and were not retained in Memory.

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
