# Traffic Intelligence v1 — audit baseline

Date: 2026-12-18

## Scope

This audit covers movement observation, road-candidate scoring, construction safety, telemetry, and the first guarded adaptive-road rollout.

## Existing behaviour verified by source inspection

- Movement observations are recorded when a creep's current room/coordinates differ from its previous tick's stored position.
- The destination tile is counted only when its room is currently visible and owned.
- Traffic is stored per owned room in sparse tile records.
- Tile observations and the aggregate move count decay every 1,000 ticks by a factor of 0.9.
- Tile records are pruned below one hit and capped at 200.
- Candidate generation applies minimum hit/share thresholds, terrain/structure/site checks, protected work-tile checks, and infrastructure connectivity.
- Candidate generation remains constrained by traffic, terrain, structure/site, protected work-tile, and completed-infrastructure connectivity checks. The live main loop now calls `planAdaptiveRoads` only through a confidence- and score-gated approval filter.
- Candidate snapshots are recorded every 500 ticks and exported by the telemetry backup.
- Candidate confidence is tracked every 500 ticks: `new`, `emerging`, or `repeated` according to one, two, or at least three distinct snapshots. A gap greater than 750 ticks prevents approval. Per-tile history is capped at 200 records and stale records are pruned after 1,500 ticks.
- Automatic approval requires a candidate score of at least 500 and at least three confidence samples. Scores and confidence are unchanged by the construction action.
- Planned infrastructure construction sites are exported separately from completed structures. They are diagnostic context only and never satisfy the candidate connectivity requirement.
- Road construction records and outcome sampling are bounded to 50 records. `sampleRoadOutcomes` is called independently from the live main loop and remains observational; it does not create sites.

## Guarded construction rollout

- Traffic-scored road placement is enabled only for candidates with score >= 500 and confidence >= 3 distinct 500-tick snapshots.
- At most 2 road sites may be created per 500 ticks.
- At most 8 road construction sites may be pending globally; the builder also preserves the existing global and room construction-site reserves.
- Legacy bulk spawn-to-source/controller road placement is disabled in the live loop so it cannot bypass the approval rule or pending-site cap.
- Candidate tiles still must be directly connected to completed infrastructure and pass all existing road-eligibility and protected-work-tile checks. Planned construction sites do not count as anchors.
- Construction sites are not completed roads; the bot measures completion and later traffic outcomes separately.

## Gaps addressed in this PR

- Candidate scores expose their existing traffic and connectivity components, plus concise human-readable reasons. The numeric scoring formula and candidate eligibility are unchanged.
- Candidate confidence is tracked across distinct 500-tick snapshots. It is now used as an additional construction gate, without changing candidate scoring or eligibility.
- Planned infrastructure sites are identified separately; they are not treated as completed connectivity anchors.
- Telemetry and dashboard explain confidence, its sampling window, and pending infrastructure.
- Tests cover movement attribution across owned/non-owned room boundaries, score explanations, confidence progression/reset, and separation of planned infrastructure.

## Known follow-up work

1. Expand work-position protection to explicitly model configured miner/container work positions rather than relying only on current miner positions.
2. Reconcile aggregate move totals with pruned/evicted tile observations if traffic share is intended to represent only the currently retained tile set.
3. Add report-only staged-connection analysis for disconnected high-traffic tiles, with complete path safety checks and route-level value scoring.
4. Measure travel-time or delivery outcomes; traffic-before/after on a single tile is only a proxy.

## Safety status

Guarded traffic-road construction is enabled under the limits above. The system does not build low-confidence or disconnected candidates, and legacy bulk road placement remains disabled. Expansion beyond these limits requires another explicit approval.
