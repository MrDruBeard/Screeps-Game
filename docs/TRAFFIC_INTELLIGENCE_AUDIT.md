# Traffic Intelligence — implementation audit

Date: 2026-12-18

## Scope

This audit describes the live source implementation of movement observation, recency-weighted road-candidate scoring, confidence tracking, guarded road construction, decision history, and dashboard telemetry. The [source](../src/traffic.js) and [tests](../tests/traffic.test.js) are authoritative; this document is maintained to match them.

## Movement observation and recency model

- Movement is recorded only when a creep's current room/coordinates differ from its previous recorded position.
- The destination tile is counted only when its room is currently visible and owned.
- Traffic is stored as sparse per-owned-room tile records; stationary work ticks are not counted as movement.
- Decay runs in 250-tick intervals.
- The room-wide movement baseline is multiplied by 0.95 per interval.
- Each tile's weighted movement evidence is multiplied by 0.75 per interval. This is deliberately faster than the room-wide baseline, so inactive routes lose relative priority while newly used routes gain weight immediately.
- The displayed traffic share is a recency-weighted evidence share, not a literal lifetime percentage of all movement.
- Tile records are pruned below one weighted hit and capped at 200. Candidate confidence history is separately capped at 200 records.
- Candidate freshness is exposed as fresh (last seen within 250 ticks), cooling (within 1,000 ticks), or stale (older than 1,000 ticks).

## Candidate scoring and decision states

- Candidate generation requires at least 8 weighted hits and at least 0.35% recency-weighted room movement share.
- Candidates must pass terrain, structure, construction-site, protected work-position, and completed-infrastructure connectivity checks.
- Candidate connectivity accepts adjacency or a location within two tiles of completed roads/owned infrastructure. Planned construction sites are diagnostic context only and do not satisfy connectivity.
- Traffic score is rounded weighted hits × 10. Connectivity contributes up to 160 points. Total score is the sum.
- Decision overlays distinguish approved, pending, built, emerging, candidate, waiting, disconnected, blocked, below-share, and insufficient-evidence.
- Decision records include tile age/freshness, weighted hits/share, score where available, confidence samples, and a human-readable reason.
- Candidate snapshots run every 500 ticks. Confidence is new at one sample, emerging at two, and repeated at three or more. A gap greater than 750 ticks prevents approval; stale history is pruned after 1,500 ticks.

## Guarded construction policy

Automatic road placement uses the current source policy:

- Weighted movement share >= 0.35%.
- Weighted movement hits >= 8.
- Candidate score >= 300.
- At least 2 qualifying 500-tick confidence snapshots; latest sample gap must be no more than 750 ticks.
- Candidate must pass the terrain, structure/site, protected-work-position, and connectivity rules above.
- At most 3 new road sites per 500 ticks.
- At most 8 pending road sites globally, while preserving the existing global and room construction-site reserves.
- Legacy bulk spawn-to-source/controller road placement is skipped in the live main loop so it cannot bypass the traffic approval rule or pending-site cap.

Construction decisions do not bypass the candidate gates. A road construction event records approved candidates considered, sites actually created, and any reason additional sites were deferred (per-interval limit, construction reserve/pending cap, or Screeps result).

## Decision history and dashboard

- At each qualifying 500-tick candidate snapshot, a bounded review event records candidate/state counts, leading options, deferred options, reasons, and the policy thresholds used.
- Road placement records a separate construction event with the selected coordinates/scores and applicable limits.
- At most 48 traffic decision events are retained per room.
- The readable telemetry summary exports the bounded event history, tile last-seen age, weighted traffic fields, and the decay parameters.
- Traffic events are also merged with existing spawn, defence, recovery, economic-policy, and upgrade-budget diagnostics in the dashboard's general recent-decision timeline.
- The Traffic & Workforce dashboard shows the traffic-specific decision journal, candidate freshness, road outcomes, and map overlays.
- The journal is an auditable trace of observed evidence, rule outcomes, actions and deferrals; it is not a dump of private chain-of-thought.

## Tests

The automated suite covers movement-only attribution, decay and Memory bounds, new-route priority relative to inactive routes, candidate thresholds, connectivity, protected work tiles, confidence progression/reset, construction limits, road outcome sampling, decision event contents, and bounded telemetry export.

## Known follow-up work

1. Expand work-position protection to explicitly model configured miner/container work positions rather than relying only on current miner positions.
2. Reconcile the room-wide denominator with pruned/evicted tile observations if the share is later intended to represent only currently retained tile evidence. Under the current model, the denominator is a room-wide decaying activity baseline and the numerator is deliberately more recency-weighted.
3. Add report-only staged-connection analysis for disconnected high-traffic tiles, with complete path safety checks and route-level value scoring.
4. Measure route travel time, movement stalls, fatigue, and delivery outcomes. Traffic-before/after at a single tile remains only a proxy and cannot prove a road improved efficiency.
5. Review live candidate turnover and Memory/CPU impact before tuning the 250-tick interval or 0.75/0.95 decay factors.

## Safety status

Guarded traffic-road construction remains enabled under the policy above. Recency weighting changes which candidates rise or fall in priority; it does not remove terrain, work-position, connectivity, confidence, construction-capacity, per-interval, or pending-site safeguards. The bot does not infer congestion solely from high traffic.
