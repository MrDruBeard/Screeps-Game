# Screeps — Colony intelligence master roadmap and AI handover
**Planning baseline: 2026-12-18 | Owner-approved direction | Implementation not authorized by this report**

## 1. Mission and authority
Build an interconnected network of autonomous colonies through measured, incremental improvements. Intelligence, reliability and economic efficiency take precedence over rushing controller levels or room count. The governing loop is observe → diagnose → decide → act → measure. Preserve the canonical repository North Star and AGENTS.md; this handover supplements them, not replaces them. Owner approval of strategic preferences is not approval to deploy a particular algorithm, threshold or gameplay change. This document is a planning artifact only.

## 2. Owner decision register (all 20 answers)
| ID | Approved direction | Engineering implication |
|---|---|---|
| 1 C | Intelligent autonomous AI | Optimize decision quality rather than RCL alone. |
| 2 B | Balanced measured growth | Stage changes and compare outcomes. |
| 3 C | Routine autonomy within approved boundaries | No autonomous rewriting of policies or deployment permissions. |
| 4 C | Energy-flow intelligence first | Establish trustworthy flow accounting before control changes. |
| 5 B | Specialized roles with intelligent assignments | Retain roles; improve job selection. |
| 6 C | Economically useful secondary work | Respect primary duty, travel cost and reservations. |
| 7 C | Predictive replacement | Account for spawn queue, body duration and travel. |
| 8 D | Dynamic surplus allocation, slight infrastructure preference | Protect critical reserves; favor worthwhile infrastructure among otherwise comparable uses. |
| 9 D | Hybrid planned/adaptive layout | Reserve future space while learning actual routes. |
| 10 C | Route-level road economics | Evaluate completed routes, not just hot tiles. |
| 11 C | Long-term non-destructive planning | Preview future structures without demolition. |
| 12 C | Central director for major priorities | Director allocates budgets; roles retain execution. |
| 13 C | Rules plus measured historical outcomes | Explainable policies; no unapproved self-tuning. |
| 14 D | Different decision intervals | Urgent safety checks fast; strategic decisions slower. |
| 15 B | Flag poor optimization for review | Recommend changes; do not silently revert or experiment. |
| 16 C | Energy flow and logistics dashboard first | Show bottlenecks and provenance before decorative additions. |
| 17 C | Explain evidence, constraints, alternatives, action and outcome | Standard decision records. |
| 18 C | Separate efficiency ratings | Mining, hauling, workforce and infrastructure; no misleading overall score. |
| 19 C | Remote mining after stable self-maintaining home | Evidence-based readiness gate. |
| 20 D | Interconnected autonomous colony network | Room-local autonomy with bounded inter-room coordination. |

## 3. Evidence and starting state
Sources: uploaded Screeps Development North Star.md (original roadmap); previous read-only repository review of MrDruBeard/Screeps-Game main, canonical docs/DEVELOPMENT_NORTH_STAR.md, AGENTS.md, traffic audit, construction-first workforce and telemetry backup documentation. The repository version is newer than the uploaded roadmap. Re-read live repository before implementation; do not treat this handover as current source code.

Historical baseline reported in the previous review: W19N23 shard3, 2026-12-18 12:28 UTC; 301 consecutive frames; 13 creeps in frames, snapshot 14 including spawning; average CPU 3.82, latest 4.72 against limit 20; bucket 10,000; Memory approximately 660 KB. Activity counts: 1,651 idle, 1,308 travel intents, 602 harvest, 400 upgrade, 71 build, 31 withdraw, 8 transfer, 1 pickup. These are recorded categories, not proof of wasted work or confirmed energy transfers. Eight completed roads, three pending, eleven placements; no 5,000-tick outcome samples at that baseline. Latest archive previously listed: backups/2026-12-18T20-42-42-563Z-50384331078.summary.json on telemetry-data; content not analyzed. Do not extrapolate the historical sample to current conditions.

Existing capabilities reported in prior review: movement-only sparse traffic tracking, decay, confidence sampling, capped road placement, connectivity checks; shared adaptive upgrade budget; report-only workforce demand; bounded activity/error records; public telemetry backups and encrypted full Memory; observatory with 3D map, replay, cryptid workers and visitor/technical views. Preserve these features. Existing traffic parameters reportedly include 200 tiles, 250-tick decay, 500-tick confidence sampling, 3 roads per 500 ticks and 8 pending; verify in code. Existing upgrade budget reportedly uses 10/20/40% regeneration tiers and 5% under spawn pressure; do not overwrite these defaults based on this document.

## 4. Architecture target
Keep role modules responsible for execution. Observation modules produce bounded facts; diagnostic modules infer bottlenecks; policy modules propose priorities; a director eventually arbitrates major budgets; executors apply only approved policies; reporting records decisions and outcomes. Separate observed, estimated, inferred, proposed and executed fields. A report-only feature must not change movement, spawning, target selection, construction, resource allocation or action ordering. Do not introduce extra game intents for measurement. Avoid a wholesale rewrite.

Candidate integration points (verify actual interfaces): src/main.js, activity.js, diagnostics.js, economy.js, economicPolicy.js, workforceDemand.js, upgradeBudget.js, spawner.js, traffic.js, planner.js, reporter.js, migrations.js, utils.js and role.*.js. Dashboard/public/index.html, analytics.js and north-star.js were seen in prior review; verify paths. Prefer pure calculation functions and existing reporting interfaces over speculative new frameworks.

## 5. Storyboard and delivery sequence
| Chapter | Colony capability | Exit gate |
|---|---|---|
| I Observant | Energy flow, idle reasons, trustworthy baseline | Coverage and uncertainty visible; no gameplay changes |
| II Efficient | Route economics, workforce demand, hauling diagnostics | Bottlenecks supported by multiple comparable windows |
| III Predictive | Replacement and capacity forecasts | Shadow predictions compared with actual outcomes |
| IV Coordinated | Reservations and economic director | Approved policy trials improve target metrics without starving critical needs |
| V Architect | Infrastructure budgets and layout preview | Valid non-destructive plans, measured route benefit |
| VI Resilient | Recovery and health monitoring | Simulated failures recover; alerts explain degraded state |
| VII Expanding | Remote readiness and pilot | Home stable; remote net benefit and withdrawal criteria approved |
| VIII Network | Multi-room coordination | Local autonomy survives loss of coordination; transfers benefit both rooms |

## 6. Implementation assignments
Each package below is a separate reviewable unit. Dependencies are logical, not permission to implement. R = read-only analysis; S = shadow/report-only; A = explicit gameplay approval required. Dashboard changes also require an explicitly scoped implementation request. Proposed tests and metrics are acceptance targets, not measured achievements.

### P01 — Telemetry baseline and data audit
**Mode:** R | **Dependencies:** None

**Assignment:** Read newest public summary and several preceding snapshots; identify shard, room, commit if available, tick coverage, schema, duplicate frames and gaps. Compare nonoverlapping windows; inspect current source and tests.

**Deliverable:** Baseline table, field dictionary, ranked bottleneck hypotheses and missing evidence.

**Acceptance and tests:** Deduplicate by shard/room/tick; never interpret missing as zero; separate snapshot counts from frame counts. No writes to repository.

### P02 — Per-source energy flow
**Mode:** S | **Dependencies:** P01

**Assignment:** Track observed source depletion/regeneration, container stock, dropped energy, miner work and hauling endpoints where attributable. Record consumer categories and storage deltas. Distinguish estimated intent amounts from confirmed stock changes; retain unattributed residual.

**Deliverable:** Per-source and room flow report, coverage, stock trends and residual; versioned bounded schema.

**Acceptance and tests:** Fixtures for regeneration, full container, simultaneous actions, missing observations, dropped energy and reset. No invented exact attribution.

### P03 — Idle and blocked-work diagnosis
**Mode:** S | **Dependencies:** P01

**Assignment:** Classify stationary productive work, waiting for energy, waiting for demand, fatigue, blocked movement, no target, spawning and unknown using available evidence. Keep intent and outcome separate.

**Deliverable:** Role-level time distribution and top recurring reasons with sample counts.

**Acceptance and tests:** Stationary miner not idle merely because position unchanged; missing frames unknown; failed intent not automatically congestion.

### P04 — Route journey and fatigue analysis
**Mode:** S | **Dependencies:** P01,P03

**Assignment:** Observe origin/destination journeys, elapsed ticks, successful moves, fatigue and interruptions. Group by route, direction and body/load class. Compare existing road coverage and terrain.

**Deliverable:** Route profiles with sample sizes, median and tail duration, uncertainty and cost.

**Acceptance and tests:** Interrupted journeys excluded or marked; reset-safe tracking; no extra pathfinding each tick; fatigue distinct from collision.

### P05 — Workforce forecasting
**Mode:** S | **Dependencies:** P02,P03; P04 improves estimates

**Assignment:** Estimate source WORK requirement from actual regeneration and harvest modifiers; estimate hauling CARRY from throughput and measured round-trip time. Compare productive capacity, active population, spawning and near-expiry capacity. Forecast construction demand from backlog and work rates.

**Deliverable:** Per-role and per-source capacity gap, confidence, suggested body/role options.

**Acceptance and tests:** Test low energy, missing route, multiple sources, boosts if supported, expiry, zero demand and spawn capacity constraints. No spawn decisions changed.

### P06 — Predictive replacement recommendations
**Mode:** S | **Dependencies:** P05

**Assignment:** Compute lead time from expected queue wait + body spawn duration + travel + uncertainty margin. Compare remaining TTL with lead time; predict gaps and unnecessary overlap.

**Deliverable:** Replacement due windows, reasons, predicted downtime and retrospective accuracy.

**Acceptance and tests:** Test queue contention, spawning creep, remote travel, early death, insufficient energy, global reset. No duplicate recommendations for same slot.

### P07 — Hauler reservation dry run
**Mode:** S | **Dependencies:** P02,P03; P04 optional

**Assignment:** Simulate pickup and delivery reservations against current assignments, available stock, free capacity and expiry. Compare contention and potential unserved demand. Do not alter actual target choice.

**Deliverable:** Shadow ledger, conflicts, alternative assignments and estimated benefit.

**Acceptance and tests:** Multiple haulers, partial pickup, disappearing target, expired reservation, full destination, emergency spawn demand; bounded ledger.

### P08 — Road investment dry run
**Mode:** S | **Dependencies:** P04

**Assignment:** Rank connected route segments by observed use, travel/fatigue savings, construction and maintenance burden, uncertainty and work-position conflicts. Compare with existing traffic candidates.

**Deliverable:** Route investment candidates and before/after measurement plan.

**Acceptance and tests:** No construction calls; reject invalid tiles, protected miner positions, disconnected segments and low confidence. Existing caps unchanged.

### P09 — Economic director recommendations
**Mode:** S | **Dependencies:** P02,P05,P07

**Assignment:** Propose operating modes: recovery, stabilization, infrastructure, balanced growth and surplus upgrading. Reserve essential spawn/logistics needs first; apply slight infrastructure preference to discretionary surplus. Add hysteresis and explicit reasons.

**Deliverable:** Budget proposals, rejected alternatives, constraints and mode transitions.

**Acceptance and tests:** Test starvation, backlog absent, storage full, low confidence and oscillation; budget sums cannot exceed estimated available discretionary energy.

### P10 — Activate predictive replacement
**Mode:** A | **Dependencies:** P06 + owner approval

**Assignment:** Integrate approved replacement policy into existing spawner with deduplication, conservative margins and emergency priority.

**Deliverable:** Small isolated PR and outcome comparison.

**Acceptance and tests:** No duplicate spawn, no starvation, recovery priority preserved; compare downtime and overlap against baseline.

### P11 — Activate hauling reservations
**Mode:** A | **Dependencies:** P07 + owner approval

**Assignment:** Integrate approved bounded reservations into existing hauler assignment; release on completion, invalidation, expiry and death.

**Deliverable:** Reduced contention without critical delivery delay.

**Acceptance and tests:** Test partial actions, target loss, reset and fallback; compare delivered energy and travel per delivery.

### P12 — Activate economic allocation
**Mode:** A | **Dependencies:** P09 + owner approval

**Assignment:** Connect approved director budgets to existing workforce/upgrade/construction policy; retain hard safety constraints. Introduce one policy dimension per trial.

**Deliverable:** Explainable allocation and measured infrastructure progress.

**Acceptance and tests:** No reserve violation, runaway mode switching or conflicting budgets; preserve current recovery and upgrade safeguards.

### P13 — Construction and layout preview
**Mode:** S | **Dependencies:** P08,P09

**Assignment:** Map existing structures, reserved work positions, candidate roads and future extension/storage/tower/link locations subject to RCL and terrain. Score accessibility and future conflicts.

**Deliverable:** Non-destructive preview with phased backlog and rejected sites.

**Acceptance and tests:** No demolition or construction calls; valid coordinates, connectivity, structure limits and protected positions.

### P14 — Recovery and regression testing
**Mode:** S; A for policy changes | **Dependencies:** P01 onward

**Assignment:** Simulate missing miner/hauler, low spawn energy, blocked route, lost container, global reset, CPU pressure and degraded telemetry. Record detection and recovery evidence.

**Deliverable:** Scenario matrix, health alerts and recommendations.

**Acceptance and tests:** No deliberate live failure injection; tests use fixtures. Any changed recovery behavior needs approval.

### P15 — Remote readiness assessment
**Mode:** S | **Dependencies:** P10–P14 evidence

**Assignment:** Evaluate home replacement reliability, reserves, hauling headroom, CPU, route access, remote source yield and expected upkeep. Identify withdrawal conditions.

**Deliverable:** Readiness report and candidate-room economics; no remote actions.

**Acceptance and tests:** Unknown route/risk data lowers confidence; no arbitrary RCL-only gate; home stability demonstrated across multiple windows.

### P16 — Approved remote pilot
**Mode:** A | **Dependencies:** P15 + owner approval

**Assignment:** Scope one remote operation, bounded workforce and expenditure; track net energy after spawn, travel and maintenance costs; preserve home priority.

**Deliverable:** Pilot outcome and stop/continue recommendation.

**Acceptance and tests:** Test loss of visibility, route disruption, worker loss, home emergency and withdrawal; no automatic further expansion.

### P17 — Inter-colony coordination
**Mode:** A | **Dependencies:** Successful remote pilot and additional colony approval

**Assignment:** Design room-local directors, resource requests, capacity advertisements and bounded transfer commitments. Handle stale data and isolated rooms.

**Deliverable:** Network architecture and staged pilot.

**Acceptance and tests:** No single coordinator dependency; no double commitment; donor reserves protected; room-local fallback.

## 7. Measurement contract and proposed formulas
Use tick windows rather than wall-clock duration for in-game rates. Report sample count, first/last tick, missing ticks, schema version and confidence. Compare like room, RCL, population, route and operating mode where practical. A 301-frame sample can identify hypotheses but is insufficient for long-term causal conclusions. Use short windows for detection and longer windows (candidate 500, 5,000 and 20,000 ticks) for outcome evaluation; these are proposals, not approved constants.

- Mining: estimated harvested energy / available source energy over comparable regeneration windows; distinguish unharvested source stock from container overflow and dropped energy.
- Hauling: confirmed or estimated delivered energy / active hauling ticks; label the measurement type. Required carry parts ≈ ceil(energy per tick × round-trip ticks / capacity per carry part), with modifiers and uncertainty accounted for. Never divide by zero or assume perfect utilization.
- Workforce: useful observed work / eligible observed worker ticks; show role-specific distributions, unknowns and planned waiting separately. Replacement gap = time between outgoing capacity loss and incoming productive arrival, not just spawn completion.
- Infrastructure: compare route journey ticks, fatigue, delivered energy and construction/repair expenditure before and after; do not equate a hot tile with a bottleneck. Separate construction progress from completed usable infrastructure.
- Energy allocation: reserve critical needs first; discretionary energy = conservative available inflow and usable stock minus essential commitments and reserve requirement. Do not double-count internal transfers as new production. A slight infrastructure preference is a tie-break or modest bias, not a fixed percentage. Quantify and request approval before activating any numerical bias.
- Confidence: show coverage, sample count, attribution quality and confounders; unknown metrics remain unknown. Avoid a single overall colony score. Separate domain ratings may be introduced only with documented normalization, weights and missing-data handling.

## 8. Director and role contracts
Director inputs: source flow, spawn refill pressure, reserve stock, workforce gaps, construction backlog, route costs, controller requirements and telemetry confidence. Outputs: proposed mode, budget by purpose, priority constraints, validity period and explanation. Roles choose legal local actions within approved constraints; director does not micromanage every move. Emergency safeguards outrank discretionary infrastructure. Secondary work is eligible only when primary work is not currently useful, the secondary task has positive expected benefit after travel and switching cost, and the worker can resume primary duty promptly. Avoid task thrashing through a proposed commitment interval or hysteresis, to be tuned in shadow mode.

Suggested cadence (not approved constants): immediate checks for urgent state; per-tick inexpensive observations; periodic aggregates around 100 ticks; route/workforce reevaluation around 500 ticks or meaningful events; strategic reviews over thousands of ticks. Reuse existing schedules where appropriate. Expensive scans must be budgeted and skipped gracefully under CPU pressure. Do not let missing telemetry disable essential existing behavior.

## 9. Dashboard track — independent implementation scope
D01 energy-flow view: source → container → hauler → consumer/storage; label estimated versus observed values and unattributed flow. D02 bottleneck panel: persistent source stock, spawn pressure, idle reasons and coverage. D03 decision inspector: evidence, constraints, alternatives, proposed/executed action and eventual outcome. D04 creep histories: role, task, journey, replacement status and unknown intervals. D05 route map: completed roads, route travel cost, fatigue and proposed segments; distinguish traffic from congestion. D06 deployment comparison: commit/tick windows and confounders. D07 layout preview: future structures, reserved tiles, phase and conflicts. D08 forecasts: replacement windows, workforce gaps and readiness. Preserve observatory identity, 3D map, replay and visitor/technical modes. No dashboard work is authorized by this report. Prefer backwards-compatible schema, explicit missing states, and tests against historical and current payloads. Never publish encrypted Memory contents or secrets. Dashboard-only deployments must not upload game code.

## 10. Decision record schema (proposal)
A compact record should contain: schemaVersion, decisionId, room, tick, policyVersion, mode (shadow/executed), evidence summary, coverage/confidence, constraints, alternatives with rejection reasons, selected recommendation, expected outcome, evaluation window, actual outcome or pending/unknown. Keep bounded ring buffers and aggregate older records. Avoid per-tick verbose duplication. A shadow record must never be labeled executed. Link outcomes to the original decision ID and policy version.

## 11. Engineering and release gates
Before coding: read AGENTS.md and canonical North Star on current main; inspect source, tests, CI and telemetry schema; identify baseline commit and existing feature overlap; report scope and explicit permissions. Use feature branches and small PRs. For each package: add deterministic fixtures, verify missing-data behavior and global reset, review Memory migration and bounds, measure CPU overhead where possible, and run repository-prescribed validation. For shadow changes, compare game-intent traces or equivalent mocks before/after under identical inputs. A report-only change can still affect CPU and Memory; it is not risk-free. Establish budget from current measurements, not arbitrary limits. Update canonical roadmap/changelog and dashboard signals as required by AGENTS.md when authorized to implement. Do not merge or deploy untested changes. Follow repository approval rules, verify deployed commit and post-deploy snapshot. Record rollback instructions; owner preference is to flag poor optimization for review rather than silently revert gameplay. If a severe regression occurs, follow existing authorized incident procedures and ask owner where authority is unclear.

## 12. Next AI session — recommended execution order
Start with P01 only: inspect current main and newest telemetry, compare at least several distinct windows if available, then report what is already implemented and what remains. Do not spend tokens rebuilding features already present. Next propose P02 and P03 as small report-only increments; P05 follows reliable flow/idle inputs, and P07 may begin as a bounded shadow simulation once its inputs exist. P04 can be pulled forward if hauling estimates are too uncertain. Do not bundle P10–P17 into the first session. If tokens are limited, finish one tested package rather than leaving several partial changes. Prioritize a compact schema and pure functions over UI polish. Ask for approval before repository writes if the next request is ambiguous; ask separately before any gameplay activation.

### Copy-ready instruction for the next development AI
Read this handover and the live repository AGENTS.md and docs/DEVELOPMENT_NORTH_STAR.md. My strategic choices are recorded in section 2. Begin with P01 and return a current evidence-based baseline, existing implementation inventory, and exact proposed scope for P02/P03. Do not change game behavior, dashboard behavior, repository files, branches, issues or deployment settings unless my new request explicitly authorizes that scope. When I authorize implementation, work in small tested packages, preserve existing systems, use report-only shadow logic before gameplay changes, and request explicit approval for activation. Prioritize energy-flow intelligence and measured infrastructure benefit. Finish each session with changed files, tests, evidence, blockers, approval status, next package and a concise continuation prompt. Do not claim deployment or measurement you have not verified.

## 13. Session checkpoint template
- Baseline commit / branch / room / shard / telemetry tick range:
- Package ID and permission scope:
- Existing implementation discovered:
- Files changed (or none):
- Tests run and actual results:
- Evidence and metric coverage:
- CPU/Memory impact (measured or unknown):
- Decisions made and owner approvals:
- Blockers, regressions and unresolved questions:
- Deployment status and verification:
- Next smallest assignment and continuation prompt:

## 14. Remaining approval gates and limitations
Owner has approved the twenty strategic choices, including a slight infrastructure preference, but has not specified numerical thresholds, exact reserve levels, director weights, score formulas, rollout timing or remote readiness duration. Those are intentionally unresolved. This roadmap proposes package boundaries, dependencies, metrics and cadence; they are engineering recommendations, not owner-approved implementation specifications. The latest archive was not analyzed in this planning session; historical telemetry is not current evidence. No source-code audit, tests, deployments or repository modifications were performed in creating this handover. Save this file alongside the project context or supply it to the next AI; it does not replace the canonical repository documentation.