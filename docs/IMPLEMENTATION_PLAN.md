# Implementation handoff
Owner-approved direction: see [decisions](DECISIONS.md) and [architecture](WORKFORCE_ARCHITECTURE.md). This document translates those decisions into proposed engineering assignments, not new gameplay policy. Current operating mode is recorded in STATUS; use the owner-authorized model.

## Delivery sequence
| Phase | Assignment | Acceptance evidence | Dependency |
|---|---|---|---|
| 1 | Inventory existing spawn, role and economy interfaces; introduce pure room demand and assignment contracts; shadow legacy decisions | Deterministic demand, no duplicate requests, no Memory or live behavior changes in initial increment | Current baseline |
| 2 | Generate and cache job-specific bodies; compare lifetime output, cost and travel | Legal affordable bodies, cache invalidation, emergency fallback, deterministic tests | 1 |
| 3 | Model local and long-distance hauling demand; reserve pickups and deliveries; keep two additional types dormant until justified | Throughput and utilization comparisons, no duplicate reservations, essential delivery protected | 1–2 |
| 4 | Consolidate builder/general repair execution; dedicated maintenance and conditional upgrading | Two maintenance workers retained, shared repair budget respected, construction and downgrade safety | 1–2 |
| 5 | Persistent assignments with hybrid review and net benefit scoring | Invalid jobs released, urgency overrides, no needless churn, compatible existing creeps | 1–4 |
| 6 | Predict staffing and replacement across generations | Travel/spawn lead time, no redundant replacements, recovery under low energy | 1–5 |
| 7 | Adaptive scouting and persistent room intelligence | Freshness/confidence, bounded records, no unapproved missions | 1–6 |
| 8 | Offline remote profitability and infrastructure ROI | Include travel, replacement, upkeep, risk and opportunity cost; reject uncertain candidates | 7 |
| 9 | Limited remote mining trial | Home readiness, scoped activation, measured net return, suspend/reassess path | 8 |
| 10 | Gradual multi-room operations | Sustained profitability and independent room recovery, bounded CPU/Memory | 9 |

Dependencies govern integration; independent pure logic, fixtures and documentation can overlap. Do not activate later phases merely because a prototype exists.

## Phase 1 first pull request
1. Verify main, current telemetry digest, matching backup, deployment and open PRs; locate existing economy, spawn and role interfaces and their tests.
2. Discover existing interfaces and propose compatible demand and assignment contracts; leave exact schemas and source navigation to the implementing agent.
3. Build deterministic pure functions for demand normalization and capacity comparison; preserve existing role dispatch and Memory. Start with shadow comparison rather than replacing the spawn planner.
4. Test missing observations, essential shortages, existing/spawning capacity, invalid targets, deterministic ordering and bounded output.
5. Record differences against existing decisions and CPU/Memory overhead; only then propose incremental integration. Do not claim observed outcomes from simulated or accepted intents.

### Phase 1 evidence · 2026-12-21

- [x] Map the existing interfaces. In src/main.js the room economy and policy run before spawner.run. The economy snapshot calls workforceDemand.getSummary. The spawner checks availability, defense and emergency recovery before nextPlan. Later reserve checks, maintenance, missions and creep dispatch remain authoritative.
- [x] Compare mining and local hauling offline in scripts/room-demand.js. Use an independent room source list and one matching summary. One request per source for WORK and one per room for CARRY, at most four. Credit active and spawning parts once, report expiring parts separately. Missing capacity prevents a proposed assignment. Empty slots precede partial shortages, with sorted source IDs breaking ties. This is a test hypothesis only. Compare the first proposal with an already captured nextPlan result. Never rerun nextPlan on a live room because it can cache distances.
- [x] Require repeatable output, no duplicate targets, no changed inputs or live decisions, and zero persistent Memory writes. Run node --test tests/room-demand.test.js tests/workforceDemand.test.js tests/spawner.test.js. Six paired fixtures agreed on full coverage, expiring miner, spawning successor and reduced hauler body. Only the shadow detected lost WORK on an assigned miner and destroyed CARRY on a hauler. No extra creep is justified by these fixtures alone.
- [x] Replay the anonymized two-source capacity sample at tick 84996143 from backup 50698114409. No gap at 5 + 5 WORK and 15 CARRY. No simultaneous legacy plan was recorded. On Node 20 after 10,000 warmups, median incremental process CPU for normalization was 0.47 microseconds/call across five batches of 100,000. Serialized result 415 bytes with short synthetic IDs. No live code loaded, no live CPU measurement or heap estimate.
- [x] Add capacitySnapshot to scripts/ai-readiness.js. Replay filtered fields from the last three W19N23 summaries at telemetry-data 01e0c1a. Exclude 84995043 for incomplete coverage. In [84995443,84995643) and [84995943,84996143), loaded idle observations without delivery targets were 123/402 and 268/400 hauler-ticks respectively. Only the first overlapped recorded spawn refills. The intervening 300 ticks are outside these windows. Both endpoints showed no modeled WORK or CARRY gaps, no expiring parts and zero tracked delivery space. No causal inference or staffing change.
- [x] Guard the live comparison without transferring spawn authority. Early replacement at 80 ticks remains a legacy-only decision in the fixture. A partial miner and missing hauler yield a raw miner proposal while the planner prioritizes hauling. Busy, hostile and emergency paths bypass observation. An observer exception leaves the original spawn intent intact. No change to visuals or creep assignments.
- [x] Compare baseline 2c14546 with source hash fd6fa80f566c on isolated revision 3 fixture 335e3ad, 2026-12-21. Require zero runtime failures and unchanged spawn count, workforce, progress, defense HP and drops. Both 120-tick shortage and turnover pairs matched, as did 420-tick turnover (nine spawns, nine creeps, 72,997 controller progress, 810,952 defense HP, 9,872 drops). The long run recorded three agreements, 0.376–0.533 engine CPU per comparison and 278 serialized bytes for all three. Peak sampled Memory increased 204 bytes. The short shortage run recorded one agreement and short turnover none. These tests do not establish live performance.
- [x] Deploy observation only (#262, 579fb96). Exact active World branch and module readback passed on 2026-12-21 at 01:36:23 UTC. Exclude the earlier mismatched capture from run 50708525545. The archive readiness report groups shadow observations by room and tick independently of economic windows. It excludes conflicting rows and reports unavailable or unrelated decisions outside the agreement denominator. A zero denominator is missing evidence.
- [x] Compare affordable miner and hauler proposals between samples and track observed roster activation separately from acceptance. The detailed native workforce overlay uses existing opacity and CPU gates. In paired 420-tick turnover trials (revision 3, fixture 335e3ad, source hashes fd6fa80f566c and d0c99d4af6f5), periodic sampling missed all four core orders. Event comparisons captured all four plus the three periodic observations. Seven agreements, two haulers first active after 48 ticks and two miners after 18. Both runs had nine spawns, nine creeps, 72,997 controller progress, 810,952 defense HP and 9,872 drops. No runtime failures.
- [ ] Verify the first post-release [shadow samples](TELEMETRY_BACKUPS.md#workforce-shadow-comparisons) and health. Audit divergent decisions before changing any live priorities. In W19N23 the tracked destinations had no free space in 9/15 samples at ticks 84993243–84994643 and 11/15 at 84994743–84996143 (100-tick spacing, no gaps). Source containers were full throughout. These snapshots do not measure delivered energy. Compare completed trips, available sinks and useful work over matched windows before changing staffing. Keep the legacy fallback and measure in-engine overhead before activation.

### Owner-directed workforce integration · 2026-12-21

The owner moved useful work, perimeter strength and peaceful exploration ahead of further hauling experiments. These scoped releases bring forward parts of phases 4 and 7. The remaining phase gates and separate approval for mining and settlement still apply.

- [x] Use worker jobs for W19N23 construction, retaining existing builders, two maintenance positions and priority recovery. Spare workers share repair claims with towers and reinforce distinct weak sections. At RCL3 rotate routine goals in 2,500 HP increments. Credit 40% of observed positive surplus flow below 25% of the normal target, 25% below half, then 10%. Emergency overrides remain. One free worker can supplement upgrading under saturated surplus with build, replacement, safety and CPU gates.
- [x] Send one MOVE scout at a time to adjacent W18N23 and W20N23. Refresh after 1,500 ticks. Back off 3,000 ticks after danger or a lost scout. Avoid known occupied or fortified rooms. Return after first observation. Set room Memory scoutingPaused to true to recall or stop. Protect home staff and manual missions. No claim, reservation, attack or mining operation.
- [x] Isolated revision 3 engine tests against b6c0569. The 300-tick lab fixture seeded one road site and prior refill evidence. Both finished construction. Candidate 83e2f6872587 ended at 833,252 defense HP versus 814,852 and 72,998 controller progress versus 72,785. Minimum HP stayed 10,201. Recorded repairer waits fell from 389 to 119. Both 120-tick breach and shortage comparisons matched baseline on controller, defense, workforce and drops. Unit scenarios exercise scouting and recall. The isolated engine cannot validate travel across live exits.
- [ ] Check post-release worker actions, completed sites, minimum and lower-decile HP, controller progress, replacement continuity, CPU, and scout departures and sightings over matching windows. No projected result is a confirmed live outcome.

## Phase completion gates
Before implementation, identify metrics, units, baseline, observation window, acceptable regression limits and required evidence for the active phase. Calibrate limits from evidence rather than inventing policy thresholds. Record deterministic test results, review findings and measured runtime outcomes where applicable. Distinguish implementation complete, validated, deployed and runtime verified; offline-only phases need no live deployment. Missing evidence remains pending, not a pass. Preserve existing release gates.

## Experiment protocol
Use baseline and candidate configurations, a stated hypothesis, comparable observation windows and measured outcomes. Start offline or shadow-only. Keep changes bounded, reversible and individually attributable. Protect mining, delivery, spawning, controller safety, maintenance and reserves. Track energy, lifetime productivity, CPU, reliability and Memory. Unknown evidence is not zero. Do not introduce numerical thresholds without calibration. Revert or suspend candidates that violate established safeguards; retain the previous known-good policy and document the reason. Live rollout requires existing RUNBOOK gates and scoped authorization.

## Handoff checklist
Read AGENTS and STATUS first; use this plan only for the active phase. Verify source and tests rather than trusting this document as a code inventory. Keep owner-approved decisions canonical; do not re-ask settled choices. Update STATUS with exact next action, PR/head, validation, deployment and actual blockers. Respect the current operating mode in STATUS.

## Next rollout — owner-approved adaptive general workforce (2026-12-21)
Supersedes fixed maintenance staffing and single surplus helper in earlier rollout tasks; earlier checked items describe historical implementation, not current target policy.
- [ ] Centralize persistent general-worker assignments with urgent emergency overrides, invalid-target recovery and periodic net-benefit review.
- [ ] Simulate adaptive staffing with one dedicated upgrader, no dedicated maintenance guarantee, and protected recovery/replacement reserves. Transition existing roles naturally.
- [ ] Gate additional upgrading on every wall/rampart meeting its adaptive RCL/economy/threat target, essential construction complete, and measured surplus; fail closed on missing evidence.
- [ ] Compare baseline and candidate under construction, wear, shortage, breach, replacement and surplus scenarios; measure output, idle/travel, reserve health and CPU.
- [ ] Validate incremental PRs, exact active World readback and live outcomes; continue scoped scouting evidence collection independently.

- [ ] Apply initial 25,000 HP milestone, adaptive 10–40% reinforcement surplus share and RCL 4 progression priority; protect emergency maintenance and reserve gates. Validate controller and defensive progress together.

- [ ] Stage guarded 6–8 general worker demand during sustained surplus; verify energy consumption, controller progress, coverage and CPU before expanding live staffing.

- [ ] Implement and validate: Owner approved two-phase flexible energy targets (E/t at income 20): RCL3 spawn 5.73, upgrade 5, construction 1.27, maintenance 2, reinforcement 4, reserves/loss 2; RCL4 spawn 5.73, upgrade 1, construction 3.27, maintenance 2, reinforcement 6, reserves/loss 2. Progressive 250000 HP defense target at RCL4; predictive decay maintenance; minimal sustained upgrading until defense readiness. Essential infrastructure and emergency reserves override targets; unused allocations transferable. Full affordable worker bodies approved.

- [ ] Owner approved temporary RCL3 controller rush: flexible 8 E/t upgrade, 1 E/t discretionary reinforcement; all available general workers may assist under shared controller budget without defense milestone. Essential maintenance, construction, recovery and reserves protected. Restore defense eligibility at RCL4; plan storage and ten additional extensions after workforce release.

## Owner sequencing — 2026-12-21
Complete dynamic building optimization (C/D/C/B/C/C/D/A): compare terrain-aware layouts through RCL8, validate direct replacement, and sequence reconstruction with essential coverage intact. Then review safe remote source mining to increase net energy available for construction and replacements. Remote profitability and readiness phases 7–9 remain applicable; no new live remote authorization from this sequencing note.
