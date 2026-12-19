# Screeps telemetry backups

This project uses scheduled GitHub Actions rather than an always-on collector.

## Schedule and collection window

The [scheduled workflow](../.github/workflows/telemetry-backup.yml) requests shard3 Memory every 15 minutes in UTC. Runs can be delayed or missed. Manual dispatch is available. The [deploy workflow](../.github/workflows/deploy.yml) also snapshots after the shard advances at least 10 ticks from the pre-upload reading. Both workflows share a concurrency group.

In-game economy observations are sampled every 100 ticks and retain the latest 250 samples per owned room. At normal tick speed this represents about 25,000 ticks. Wall time varies with tick speed. The backup therefore preserves a rolling window that overlaps successive snapshots. This is a bounded history, not a guarantee that every tick or every event is recorded.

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

Public summaries can include room layouts, positions, worker keys, cargo, activity, decisions, traffic, heartbeat and bounded error details. Treat all exported fields as public. Only the full Memory payload is encrypted.

## Verify a deployment

1. In [backups](https://github.com/MrDruBeard/Screeps-Game/tree/telemetry-data/backups), match the deploy run ID to both files. Compare the summary with the preceding capture for the same shard and room.
2. Check `freshness.worldTick`, the room's `frameTick`, signed `frameLagTicks`, `economyTick`, and `runtimeHeartbeat.lastSuccess`. Expect the frame and success ticks to advance across captures. Missing clocks or frames mean unknown. Economy samples can trail frames.
3. If frames stall, compare compressed digests, heartbeat phase, consecutive failures, last failure and telemetry errors. A successful upload alone cannot confirm the active code branch. Separate recovery windows from normal operation.
4. Deduplicate frames by shard, room and tick. Overlapping archives and identical payloads cannot establish independent outcomes. Record gaps and sampled CPU, bucket and Memory size.

## Read-only runtime checks

Scheduled, manual and post-deployment snapshots compare the active World code branch with the upload target using one authenticated GET. The collector retains only `activeBranchCheck` and `moduleCheck` (match, mismatch or unknown) from the code response. The latter compares all deployed module names and contents to the checkout’s top-level src JavaScript files. A match identifies the branch, never the running commit. Unavailable or denied reads leave the backup intact. Changes to the collector script on main trigger a backup independently of bot deployment.

`runtimeWarnings` flags branch mismatch, consecutive loop failures, missing freshness and frame lag over ten ticks (the deployment observation interval). A warning prompts comparison with the next capture. No automatic switch, restart or game write occurs. Older summaries may lack these fields.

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

The backup step uses SCREEPS_TOKEN to read Memory. The deploy step separately uses it to upload code. Its Screeps auth-token scope must permit GET /api/user/memory. The workflow never writes to Screeps.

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
