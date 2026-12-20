# Implementation handoff
Owner-approved direction: see [decisions](DECISIONS.md) and [architecture](WORKFORCE_ARCHITECTURE.md). This document translates those decisions into proposed engineering assignments, not new gameplay policy. Current session is documentation-only; resume runtime work on owner direction, preferably GPT-6.3 Low.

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
2. Define a minimal room demand record: room, job kind, target, requested capacity, priority, reason, urgency and observation confidence. Define a workforce snapshot with active capacity, spawning capacity and remaining lifetime. Exact names and representation follow current code.
3. Build deterministic pure functions for demand normalization and capacity comparison; preserve existing role dispatch and Memory. Start with shadow comparison rather than replacing the spawn planner.
4. Test missing observations, essential shortages, existing/spawning capacity, invalid targets, deterministic ordering and bounded output.
5. Record differences against existing decisions and CPU/Memory overhead; only then propose incremental integration. Do not claim observed outcomes from simulated or accepted intents.

## Experiment protocol
Use baseline and candidate configurations, a stated hypothesis, comparable observation windows and measured outcomes. Start offline or shadow-only. Keep changes bounded, reversible and individually attributable. Protect mining, delivery, spawning, controller safety, maintenance and reserves. Track energy, lifetime productivity, CPU, reliability and Memory. Unknown evidence is not zero. Do not introduce numerical thresholds without calibration. Revert or suspend candidates that violate established safeguards; retain the previous known-good policy and document the reason. Live rollout requires existing RUNBOOK gates and scoped authorization.

## Handoff checklist
Read AGENTS and STATUS first; use this plan only for the active phase. Verify source and tests rather than trusting this document as a code inventory. Keep owner-approved decisions canonical; do not re-ask settled choices. Update STATUS with exact next action, PR/head, validation, deployment and actual blockers. No gameplay edits in the documentation-only session.
