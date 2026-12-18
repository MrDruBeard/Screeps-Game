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
- Candidate snapshots are copied to room Memory every 500 ticks and exported by the telemetry backup.
- Road construction records and outcome sampling are bounded to 50 records, but outcome sampling currently runs only inside `planAdaptiveRoads`; it will not execute while adaptive construction remains disabled.

## Gaps addressed in this PR

- Candidate scores now expose their existing traffic and connectivity components, plus concise human-readable reasons. The numeric scoring formula and candidate eligibility are unchanged.
- Tests explicitly cover movement attribution across owned/non-owned room boundaries.
- Tests verify that candidate explanations reconcile to the existing score.

## Known follow-up work

1. Make road-outcome sampling callable in report-only mode before adaptive construction is enabled.
2. Expand work-position protection to explicitly model configured miner/container work positions rather than relying only on current miner positions.
3. Reconcile aggregate move totals with pruned/evicted tile observations if traffic share is intended to represent only the currently retained tile set.
4. Add candidate freshness/confidence fields to the telemetry summary and dashboard.
5. Measure travel-time or delivery outcomes; traffic-before/after on a single tile is only a proxy.

## Safety status

Adaptive road construction remains disabled in the live loop. No planner behaviour, road-placement limits, candidate thresholds, or construction permissions are changed by this audit PR.
