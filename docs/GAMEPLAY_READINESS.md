# Read-only gameplay readiness

Use this checklist for an audit. Report evidence, unknowns, blockers and a safe default. Readiness never grants approval.

1. **Scope and release.** Reconcile AGENTS, STATUS, decisions, main, open PRs and the last source change. Check validation and test count. For cancelled Pages runs look for newer successful push or workflow_run deployments on the same SHA, inspect steps and verify the published artifact. Check bot uploads separately under the [runbook](RUNBOOK.md).
2. **Runtime.** Pin the telemetry archive revision. Check age, shard, branch and module matches, warnings, consecutive world, heartbeat and frame ticks, lag and errors. Report sample count, CPU average and limit, minimum bucket and peak uncompressed Memory. Separate snapshots from current live claims.
3. **Economy.** Compare at least two disjoint complete windows from the same room, shard and gameplay version. Name intervals, gaps, exclusions and denominators. Check drops, source stocks, delivery capacity, controller progress within a level, staffing and turnover, backlog, post-spawn recovery, completed trips, waiting and measured carry need. Report missing evidence. Do not add overlapping route counts, treat repeated sample ticks as new observations or infer a cause from a trend.
4. **Defense.** Check controller downgrade margin, tower count, energy and damage, hostiles and response evidence. Missing energy or a lack of combat observations leaves capability unverified.
5. **Expansion.** Check [growth gates](COLONY_GROWTH.md) against current code. Report full spawn pool, staffing, replacement risk, downgrade and bucket margins, recent safe intel, danger, named mission authority, spare GCL, exact room and spawn tile, capacity and 35% reserve separately. Distinguish scouting, mining and settlement. Unknown gates cannot authorize activation.
6. **Decision.** State what the evidence supports, what could disprove it and which action needs approval. Apply standing routine gameplay and upload authorization; preserve any explicit scoped pause. Offer choices when material trade-offs remain.

## Historical comparison

Use a locally available telemetry-data commit. If absent, fetch only the latest archive commit with `git fetch --depth=1 origin telemetry-data` and pin `git rev-parse FETCH_HEAD`. Run `node scripts/ai-readiness.js ARCHIVE_SHA shard3 W19N23 10` with its full SHA. Start with ten readable summaries. Never print raw Memory or secrets.

The helper filters failed or unverified captures, then keeps the newest non-overlapping complete workforce windows. Intervals include start and exclude end. Sum loaded observations and divide by summed hauler observations. Stock and controller readings are point samples. Check that no deployment or recovery crossed the interval separately. If fewer than two comparable windows remain, report insufficient evidence. Limit retrieval to necessary summaries (maximum 30 per run).

For adjacent windows, intervalReview uses the existing surplus-window model. Distinguish its modeled road reserve after an extra upgrader from actual post-spawn recovery. A single positive point review cannot establish continuous saturation.
