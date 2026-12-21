# Screeps telemetry backups

This project uses scheduled GitHub Actions rather than an always-on collector.

## Workforce shadow comparisons

The spawner compares fresh demand with the single existing nextPlan result on eligible 100-tick economy samples and affordable miner or hauler proposals between samples. Between samples the collector uses a fresh workforce summary. Bound observations by the archive heartbeat, since the last economy sample may be older. Busy spawns, hostiles, emergency recovery, missing infrastructure and low CPU headroom skip comparison. Missing observations cannot establish agreement. The comparison precedes optional reserve checks and fallback jobs, so it says nothing about whether a spawn occurred.

The room keeps at most 12 demandShadow rows. Deduplicate by room and tick across archives. Each summary row reports tick, raw comparison, guard category, proposed capacity role and CPU used for that comparison (including lazy module loading, excluding final storage). The guard explains which cases require the legacy decision, including early replacements, competing priorities and unconfirmed gaps. The legacy planner retains control even on agreement. No targets, bodies, plan Memory or arbitrary messages are exported by this field.

For accepted miner and hauler orders, spawnRefills.activeAfter is the elapsed time in ticks to the first observation of a matching non-spawning creep in the live roster. Match on room, request tick and role. Missing values mean activation was not observed within the retained rows and 500-tick tracking horizon. Activation does not establish arrival at the job, energy delivered or successful work.

In detailed native visuals, the workforce line under the defense budget lists WORK by source and room CARRY as active plus spawning parts versus required parts. Expiring parts are excluded. The latest request changes to active with the observed delay. Hide just this line with visuals.overlay('workforce', false) or restore it with visuals.overlay('workforce', true).

## Schedule and collection window

The [scheduled workflow](../.github/workflows/telemetry-backup.yml) requests shard3 Memory every 15 minutes in UTC. Runs can be delayed or missed. Manual dispatch is available. The [deploy workflow](../.github/workflows/deploy.yml) verifies uploaded active branch and modules without waiting for ticks or snapshots. Scheduled backups run independently. A successful main-branch deployment also triggers a separate backup. It reads the shard clock after deployment and polls up to four times at 15-second intervals for a completed heartbeat beyond that clock. If freshness cannot be confirmed, it still attempts an ordinary encrypted backup and records a warning. The summary postDeploy field records the trigger SHA and observation status, not proof that the exact revision executed (a newer upload may intervene). Neither waiting nor backup failure blocks deployment.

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

1. In [backups](https://github.com/MrDruBeard/Screeps-Game/tree/telemetry-data/backups), find the first scheduled capture after deployment and its matching encrypted archive. Compare the summary with the preceding capture for the same shard and room. This is nonblocking runtime monitoring, not an upload gate.
2. Check `freshness.worldTick`, the room's `frameTick`, signed `frameLagTicks`, `economyTick`, and `runtimeHeartbeat.lastSuccess`. Expect the frame and success ticks to advance across captures. Missing clocks or frames mean unknown. Economy samples can trail frames.
3. If frames stall, compare compressed digests, heartbeat phase, consecutive failures, last failure and telemetry errors. A successful upload alone cannot confirm the active code branch. Separate recovery windows from normal operation.
4. Deduplicate frames by shard, room and tick. Overlapping archives and identical payloads cannot establish independent outcomes. Record gaps and sampled CPU, bucket and Memory size.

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

## P02 source observations

Optional room.energyFlow v1 stores latest stocks and up to three 100-tick comparisons. The last four economy samples retain sourceStocks. Shared containers and ambiguous drops remain in room totals only. Nearby drops indicate location, not origin. Windows use [start, end) pre-action observations. Deduplicate across captures by shard, room, start and end.

Compare stockDelta with harvestEstimate. Their sum (unexplainedSourceDelta) can include regeneration, other actors and estimation error. regenerationPossible flags a positive delta or a known reset countdown within the window. Missing frames or unknown amounts invalidate estimated totals. Destinations group transfer intents by target type without claiming attribution to a specific source. Container and storage deltas measure net stock only.

## P03 worker observations

Optional workReport v1 uses up to 301 unique frames. Each observed worker contributes once per frame. Missing frames have no assigned activity. Travel compares positions only on consecutive ticks for the same worker. Stationary travel does not prove congestion. Work is a recorded intent. No delivery or pickup target means the existing selector returned none. This cannot distinguish full destinations from inaccessible ones. Legacy idle records retain cargo context when available. New compact frame tuples optionally append spawning (1) or travel fatigue (2) at index 16.

## P05 shadow scenario

Optional workforceForecast v1 runs in the collector only. Available now counts active plus near-expiry parts. After turnover assumes current spawns finish and creeps with at most 50 ticks remaining expire. No new spawns are assumed. baselineGap uses the existing standard WORK or distance-based CARRY target, not measured demand. No round-trip evidence means measuredCarryRequirement stays null.

Use consecutive complete 100-tick intervals ending at the latest economy reading. At least two are needed for per-source estimated rates and loaded wait share. The review flag requires a majority of observed non-spawning hauler ticks loaded without a delivery target, full spawn and source pools at the endpoint and positive dropped stock. This is a diagnostic heuristic, not proof of wasted capacity or a spawn instruction.

## Hauling and surplus review

haulJourneys v1 links consecutive same-worker frames, verifying cargo changes after pickup, withdraw and transfer intents. A cycle runs from collecting while empty through at least one delivery to the next collection while empty. Group by origin type, first destination type and cargo capacity. Median and nearest-rank p90 include waiting. Movement counts cover travel intents only. Outbound time ends at first confirmed transfer and may include cycles lacking a return. Interrupted counts include unfinished observations. Avoid pooling overlapping archives.

surplusReview v1 checks three consecutive 100-tick stock samples for full spawn and source pools, at most one free delivery unit and positive drops increasing across the interval. Require loaded waits, fresh site data and a recent budget. Review unfinished sites before considering one additional unboosted upgrade WORK. The 5,000-tick downgrade guard and one-unit tolerance are reporting heuristics only. Budget headroom is a single reading. No new intents, policies or Memory fields.
