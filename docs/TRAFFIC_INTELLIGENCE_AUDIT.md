# Traffic Intelligence v1 — audit baseline

Date: 2026-12-18

## Scope

This audit covers the existing movement-observation, road-candidate, construction-safety, telemetry, and dashboard pipeline. It does not activate adaptive road construction.

## Existing behaviour verified by source inspection

- Movement observations are recorded when a creep's current room/coordinates differ from its previous tick's stored position.
- The destination tile is counted only when its room is currently visible and owned.
- Traffic is stored per owned room in sparse tile records.
- Tile observations and the aggregate move count decay every 1,000 ticks by a factor of 0.9.
- Tile records are pruned below one hit and capped at 200.
- Candidate generation applies minimum hit/share thresholds, terrain/structure/site checks, protected work-tile checks, and infrastructure connectivity.
- Candidate generation is dry-run. The live main loop calls candidate reporting and snapshots, but does not call `planAdaptiveRoads`.
- Candidate snapshots are recorded every 500 ticks and exported by the telemetry backup.
- Candidate confidence is report-only: a candidate is labelled `new`, `emerging`, or `repeated` according to whether it appears in one, two, or at least three distinct snapshots. A gap greater than 750 ticks resets its streak. Per-tile history is capped at 200 records and stale records are pruned after 1,500 ticks.
- Planned infrastructure construction sites are exported separately from completed structures. They are diagnostic context only and never satisfy the candidate connectivity requirement.
- Road construction records and outcome sampling are bounded to 50 records. `sampleRoadOutcomes` is called independently from the live main loop and remains observational while adaptive construction is disabled.

## Gaps addressed in this PR

- Candidate scores expose their existing traffic and connectivity components, plus concise human-readable reasons. The numeric scoring formula and candidate eligibility are unchanged.
- Candidate confidence is tracked across distinct 500-tick snapshots without changing eligibility, scores, or construction behaviour.
- Planned infrastructure sites are identified separately; they are not treated as completed connectivity anchors.
- Telemetry and dashboard explain confidence, its sampling window, and pending infrastructure.
- Tests cover movement attribution across owned/non-owned room boundaries, score explanations, confidence progression/reset, and separation of planned infrastructure.

## Known follow-up work

1. Expand work-position protection to explicitly model configured miner/container work positions rather than relying only on current miner positions.
2. Reconcile aggregate move totals with pruned/evicted tile observations if traffic share is intended to represent only the currently retained tile set.
3. Add report-only staged-connection analysis for disconnected high-traffic tiles, with complete path safety checks and route-level value scoring.
4. Measure travel-time or delivery outcomes; traffic-before/after on a single tile is only a proxy.

## Safety status

Adaptive road construction remains disabled in the live loop. No planner behaviour, road-placement limits, candidate thresholds, or construction permissions are changed by this audit PR.
