# Screeps Game — Development North Star

Build a resilient, adaptive, economically efficient autonomous colony network that observes, decides, acts and learns from measured outcomes.

## Strategic objectives
- Reliable essential production, delivery, spawning and recovery.
- Adaptive workforce, job-specific bodies and lifetime productivity.
- Efficient logistics, traffic-aware infrastructure and sustainable controller progression.
- Proportionate in-game security, maintenance and resilient room layout.
- Persistent exploration intelligence, profitable remote operations and sustainable multi-room coordination.
- Explainable decisions, bounded CPU and Memory, regression tests and measured feedback.

## Canonical navigation
- [Operating rules](../AGENTS.md) and [current mode/checkpoint](../STATUS.md).
- [Owner decisions](DECISIONS.md): approved policy.
- [Workforce architecture](WORKFORCE_ARCHITECTURE.md): system design.
- [Implementation plan](IMPLEMENTATION_PLAN.md): sole active phase sequence and acceptance gates.
- [Runbook](RUNBOOK.md): release and recovery.
- [Historical milestone checklist and evidence](archive/2026-12-20-north-star.md): complete preserved pre-audit roadmap, including unfinished items; reconcile against active decisions and current code before acting.

Historical milestone numbering is not the current delivery sequence. Unfinished historical items remain discoverable; do not silently treat them as completed or authorized. Preserve Midnight backlog, private evidence checks, road review and infrastructure verification as applicable; current mode and priorities govern execution.

## Dashboard milestone checklist

Historical milestone grouping for the dashboard; not implementation order. Detailed evidence is in the archive above.

## Development workflow
- [x] Adopt [coordinated releases](DEVELOPMENT_WORKFLOW.md) with full regression coverage and exact verification.
- [ ] Compare PR counts, validation time and uploads across comparable releases before claiming savings.

## Native display
- [x] Group activity by role, separate event history from budgets, highlight expiry and recent regional observations.
- [x] Display site progress, projected unlocks, road condition, delays and provisional payback with bounded CPU and cached perimeter geometry.
- [ ] Compare live renderer CPU and room bytes across fresh samples and review legibility under crowding before changing the allowance.

## Guiding principles
## Milestone 1 — Traffic-aware planning and adaptive roads
### 1.1 Traffic observation
- [x] Record actual movement by comparing each creep's current position with its previous recorded position.
- [x] Count a visit when a creep moves onto a tile; stationary work ticks are not counted.
- [x] Store sparse per-room data with decay and a hard tile cap.
- [x] Apply recency-weighted decay: individual tile evidence fades faster than the room-wide movement baseline, allowing inactive routes to lose relative priority to newly used routes.
- [x] Report traffic summaries.
### 1.2 Traffic heatmap and candidate scoring
- [x] Draw a RoomVisual heatmap.
- [x] Show proposed essential routes, approved shortcuts and traffic candidates in the native room view. Show alternatives by default in full mode, retain individual controls and distinguish pending sites.
- [x] Score repeated-traffic candidates using movement share, terrain, structures, work positions, and connectivity.
- [x] Keep candidate reporting available for diagnosis.
- [x] Expose tile age/freshness and explicit below-threshold states so the dashboard can show why observed tiles are not road candidates.
### 1.3 Safe road construction
- [x] Wire traffic-scored adaptive road placement into the live main loop; the legacy broad fallback road planner is skipped.
- [x] Enable guarded construction for eligible traffic tiles using live policy B: movement share ≥ 0.35%, at least 8 movement hits, 2 qualifying confidence snapshots, within 2 tiles of a completed road or owned infrastructure, and score ≥ 300.
- [x] Candidate scoring protects source/container and current miner work positions.
- [x] Candidate scoring checks terrain, structures, construction sites, and useful connectivity.
- [x] Enforce construction-site headroom and room-level reserves. Normal policy: 8 pending roads globally and 3 new sites per 500 ticks. Existing guarded surplus policy: 20 pending roads globally and 6 new sites per 100 ticks (traffic.js).
- [x] Keep construction decisions observable through candidate explanations, decision overlays, and bounded road outcome telemetry.
- [x] Record bounded road-review and construction-decision events, including leading options, rejected/deferred reasons, selected sites, and construction-capacity limits.
- [x] Implement W19N23 surplus road care and adjacent builder supply. Verify the upload and resulting behavior separately in STATUS.
- [x] Record B/B/C hybrid planning decisions and add offline ranking prototype (#192, main validation passed). Experimental route bonus is 50 points; no runtime integration.
- [ ] Connect archived layouts and approved traffic candidates to the offline comparison; evaluate maintenance and budget effects before live preview.
- [x] Implement guarded spawn access to source containers, controller, storage and rotating extension targets. Prioritize essential gaps, protect footprints and bound road worker time and energy independently.
- [x] Separate pending progress from completed movement surfaces and collect matched travel legs before and after road completion.
- [ ] Verify W19N23 route coverage, expenditure and matched travel results after deployment. Check RCL4 progression and reserves before changing rates.
- [ ] Review completed-road and post-build traffic outcomes over time; direct travel-time and delivery-impact evidence is still needed.
### 1.4 Validate the benefit
- [ ] Review live candidate quality and construction outcomes.
- [ ] Compare road build records, traffic samples, road condition, and CPU/Memory reports.
- [ ] Treat traffic counts as a proxy; add direct travel-time/fatigue metrics before claiming performance gains.
## Milestone 2 — Demand-driven economy and spawning
### 2.1 Economic observation and baseline metrics
- [x] P02 · 2026-12-18. Sample source stock, regeneration countdown, uniquely adjacent containers and nearby drops. Keep four endpoints. Compare complete 100-tick activity windows in the backup collector. 125 local tests passed. Live coverage and overhead need post-release verification. No policy changes.
- [ ] Track energy production and collection by source, using short rolling windows rather than single-tick snapshots.
- [ ] Track source-container energy levels and whether each container is generally filling, stable, or being emptied.
- [ ] Track dropped energy and identify persistent accumulation as a possible harvesting or hauling shortfall.
- [ ] Track energy delivered to spawns, extensions, towers, controller containers, and storage where observable.
- [ ] Track spawn energy availability, energy capacity, time spent unable to spawn, and whether energy is available but not being collected or delivered.
- [ ] Track active creep counts, relevant body-part capacity, spawning creeps, and creeps approaching replacement time.
- [ ] Keep per-room observations sparse, bounded, and cheap to update; define decay/rolling-window behaviour and safe defaults for missing history.
- [ ] Report the difference between observed conditions and inferred demand so decisions can be diagnosed.
### 2.2 Room economic state and operating policy
- [ ] Define understandable room states such as setup/transition, constrained, balanced growth, surplus, and emergency recovery.
- [ ] Use measured production, source-container trends, spawn energy, delivery demand, and available workforce to classify the state.
- [ ] Make balanced growth the normal policy: preserve a reliable core economy while leaning toward useful construction and controller progression when resources permit.
- [ ] Define essential economic capacity separately from growth capacity. Mining and energy delivery should be protected before adding optional builders or excess upgraders.
- [ ] Allow the system to reduce growth-role demand when energy is constrained, while retaining a sensible minimum workforce where possible.
- [ ] Add hysteresis or minimum state durations so small fluctuations do not cause repeated switching between policies.
- [ ] Make thresholds configurable and tune them from reports rather than treating initial values as universal.
### 2.3 Source and miner demand
- [ ] Determine whether each source has a usable container and a valid stationary mining position before requesting a dedicated miner.
- [ ] Estimate source output and the WORK capacity needed to harvest it, respecting source regeneration and Screeps harvest mechanics.
- [ ] Account for the miner assigned to each source, its active WORK parts, spawning state, and remaining lifetime.
- [ ] Avoid duplicate miner requests for a source that already has a suitable miner or a replacement in progress.
- [ ] Size miner bodies according to room energy capacity and the useful work capacity the source can support.
- [ ] Preserve the generalist-harvester transition while source infrastructure is incomplete.
- [ ] Detect under-mining separately from hauling shortages; a full source container usually points to a different problem than an empty one.
### 2.4 Hauler and energy-delivery demand
- [ ] Estimate the energy throughput that must be moved from each source to its consumers.
- [ ] Use route distance as an initial travel-cost estimate, then incorporate observed container fill trends and delivery results.
- [ ] Estimate required CARRY capacity for the round trip, including the time spent collecting and delivering.
- [ ] Compare required capacity with the active CARRY capacity of haulers assigned to the room; account for spawning and near-death replacements.
- [ ] Detect source containers that persistently fill, dropped energy that persists, and critical consumers that remain empty.
- [ ] Detect excess hauling capacity through persistently empty source containers, idle haulers, or low utilization.
- [ ] Avoid overreacting to one source-container snapshot; use sustained evidence before adding or removing capacity.
- [ ] Keep detailed pickup reservation and multi-hauler target coordination as a later Logistics milestone unless a minimal change is required to make demand measurements reliable.
### 2.5 Builder demand and construction priorities
- [ ] Estimate remaining construction workload across active sites, using progress remaining and required energy.
- [ ] Prioritize strategically useful sites, including essential infrastructure and planned room development; avoid treating every site as equally urgent.
- [ ] Consider whether builders can obtain energy and reach sites efficiently.
- [ ] Estimate how many builders can be usefully employed without starving mining, hauling, spawning, or upgrading.
- [ ] Reduce builder demand when construction workload is small, blocked, or beyond the room's current economic capacity.
- [ ] Increase builder demand when substantial prioritized work exists and the room has sufficient energy throughput.
- [ ] Prevent builder population from remaining high after construction demand disappears; builders can transition to useful fallback work where appropriate.
### 2.6 Upgrader demand and controller progression
- [ ] Consider controller level, progress to the next level, downgrade timer, and the room's current economic state.
- [ ] Estimate energy available for upgrading after essential mining, hauling, spawn, and defence needs are covered.
- [ ] Lean toward faster controller progression when the economy has reliable surplus, without allowing growth to destabilize energy delivery.
- [ ] Increase upgrade priority when downgrade risk becomes meaningful, even if normal growth demand is low.
- [ ] Account for controller-container energy and other available energy sources without treating one storage threshold as the sole signal.
- [ ] Reduce upgrader demand when the room is constrained, while retaining enough capacity to avoid preventable downgrade.
- [ ] Reassess demand as the room approaches a new RCL and structure limits or new infrastructure opportunities change.
- [x] Apply a shared room-wide adaptive upgrader energy budget: 10% baseline, 20% with confirmed surplus, 40% with surplus and saturated delivery destinations, and a 5% override when spawn energy is below 35% capacity. Record the evidence and reason whenever the selected budget changes.
### 2.7 Emergency recovery and controlled role reduction
- [ ] Detect conditions such as an empty or persistently underfilled spawn, no effective energy-delivery workforce, missing source coverage, or a prolonged source-to-consumer imbalance.
- [ ] Identify the likely cause before selecting a recovery response: insufficient harvesting, insufficient hauling, lost miners, or temporary energy shortage.
- [ ] Temporarily reduce builder and discretionary upgrader demand when the room needs to restore its core economy.
- [ ] Maintain minimum role coverage where practical; allow a stronger emergency override when the room is genuinely unable to recover under normal priorities.
- [ ] Give recovery creeps suitable affordable bodies so the room can restart production instead of waiting indefinitely for an ideal body.
- [ ] Use recovery priorities to avoid spawning several redundant emergency creeps for the same shortage.
- [ ] Exit recovery gradually when delivery and production indicators recover; use hysteresis to prevent oscillation.
- [ ] Report the trigger, suspected cause, selected recovery action, and the evidence that recovery has succeeded.
### 2.7.1 Surplus and route review · 2026-12-18
- [~] P04/P05 shadow evidence. Two historical complete cycles took 218 and 183 ticks including 180 and 152 ticks without delivery targets. Compare confirmed cargo changes, movement, fatigue and waiting in the collector. More trips, terrain, road coverage and source-level attribution remain open.
- [x] Report construction backlog and flag a possible one-WORK upgrader trial only after sustained surplus with headroom. No gameplay activation. P05 #121 validated with 135 tests and matching modules in archive 50442424931.
### 2.8 Spawn scheduling, body sizing, and replacement planning
- [~] P05 · 2026-12-18. First archive-only turnover scenario. Four disjoint 200-tick windows ending 84954343, 84954843, 84955443 and 84956143 showed full source containers at capture and 85–93% of hauler ticks loaded without a delivery target. Compare expiring and spawning parts separately. Keep measured hauling need unknown until route cycles are available. Remaining work includes P04 travel evidence, regeneration and boost adjustments, builder backlog and retrospective accuracy. No gameplay activation.
- [ ] Represent role requests with priority, requested capacity, reason, and urgency.
- [ ] Prioritize emergency recovery and essential economy first, followed by the normal balanced-growth allocation of builders and upgraders.
- [ ] Account for creeps already spawning, active creeps, and replacements already requested before creating another request.
- [ ] Predict replacement needs from creep lifetime and spawn time so essential roles are replaced before a service gap occurs.
- [ ] Avoid unnecessary churn by retaining useful existing creeps and not replacing them simply because a newly calculated ideal body is larger.
- [ ] Select body sizes using room energy capacity, currently available energy, role usefulness, and spawn time.
- [ ] Decide when to wait for a stronger body versus spawning a smaller useful body immediately; emergency recovery should favour timely, affordable capacity.
- [ ] Ensure one spawn's decisions remain deterministic and explainable, with a clear fallback when a requested body cannot be built.
- [ ] Keep the design compatible with rooms that have multiple spawns in future, without requiring multi-spawn optimization in the first implementation.
### 2.9 Decision reporting and outcome measurement
- [ ] Report each room's economic state and the key observations that produced it.
- [ ] Report estimated demand versus active capacity for miners, haulers, builders, and upgraders.
- [ ] Report spawn requests, priorities, reasons, body cost, and whether a request was delayed or unaffordable.
- [x] Record adaptive controller-upgrade budget decisions with the selected share, budget, spawn reserve, source-container fill, dropped energy, and delivery free capacity.
- [ ] Track persistent warning signals such as full source containers, dropped energy, spawn starvation, and controller downgrade risk.
- [ ] Compare economic indicators before and after population changes over useful sampling windows.
- [ ] Track CPU and Memory overhead introduced by economic observations and demand calculations.
- [ ] Treat correlations as evidence, not proof: for example, fewer full containers do not by themselves prove that overall room efficiency improved.
### 2.10 Tests and validation
- [ ] Test economic-state classification against constrained, balanced, surplus, and recovery scenarios.
- [ ] Test miner demand per source, including missing containers, spawning miners, and near-death replacements.
- [ ] Test hauler demand using different source outputs, route distances, container trends, and existing CARRY capacity.
- [ ] Test builder demand using workload, site priority, and constrained energy availability.
- [ ] Test upgrader demand using surplus, controller progression, and downgrade risk.
- [ ] Test spawn priorities, body affordability, replacement timing, duplicate-request prevention, and emergency overrides.
- [ ] Test hysteresis and recovery exit conditions to prevent role oscillation.
- [ ] Keep tests deterministic with mocked game state; validate CPU/Memory costs in live rooms after deployment.
## Milestone 3 — Logistics and energy-flow optimization
## Milestone 4 — Automated defence and recovery
## Milestone 5 — Intelligent room layout and infrastructure
- [x] Exercise offline read-only queries against a pinned GitHub digest and benchmark local retrieval (#177).
- [x] Replay the offline perimeter planner and check gate reachability on W19N23 layouts (#178).
- [x] Test a local Cloudflare Worker with a pinned compact GitHub digest and mock access checks.
- [x] Verify read-only GitHub digest reports and ordered comparisons against two archive captures (see docs/READ_BRIDGE.md).
- [ ] Verify a native ChatGPT screeps_health call when a supported connection is available. Direct MCP transport checks are separate.
- [x] Configure hourly private watches for confirmed telemetry problems. Delivery and available fields need operational verification.
- [x] Add allowlisted diagnostics and offline perimeter previews without game writes.
- [ ] Verify a private shard3 Memory read with a dedicated read-only credential and compare with the next backup. Keep the public Worker isolated.
- [x] Implement offline directional perimeter access and planned road preview per #208; distinct gates for useful directions, routes and gates before walls.
- [x] Activate staged W19N23 construction and verify both private core shields, repair and first access road in telemetry (#220–223).
- [ ] Verify live shield upkeep, road continuity, both private gates and 38 walls at the shared durability floor. Remote development is permitted; staged live readiness and scoped authorization remain required.
## Milestone 6 — Remote mining and autonomous expansion
- [ ] Develop adaptive scouting, persistent room intelligence and net-profit-ranked remote mining trials under the approved architecture; stage live activation.
## Creep movement and activity observability
- [x] P03 · 2026-12-18. Group work and travel observations by role, retain explicit no-target reasons for haulers and distinguish fatigue from stationary travel. 128 local tests passed, including hauler action traces. P02 #118 uploaded successfully with matching modules and heartbeat 84953304. Await complete source windows before forecasting.
- [x] Capture owned-creep positions once per game tick after role intents are selected.
- [x] Record the current action intent and target coordinates for travel, harvesting, pickup, withdrawal, transfer, building, upgrading, healing, and attacking.
- [x] Keep the dashboard frame history bounded to 301 consecutive ticks per room (roughly 15 minutes at normal tick speed); compact tuple records reduce persistent Memory overhead.
- [x] Export the 301-tick action timeline through encrypted telemetry backups without exposing creep names.
- [x] Preserve the full 250-sample economy window in readable telemetry summaries (roughly 25,000 ticks at the 100-tick sample interval).
- [x] Show each creep's current action in the 3D scene and animate energy movement between creeps and their interaction targets.
- [x] Show each 3D creep's current energy/capacity, abbreviated role, and current action/decision in a compact A/B R D label.
- [x] Make the 3D map legend reflect the active layer: traffic intensity, only the road-decision states present, or base map objects when overlays are off.
- [x] Make traffic heatmap and road-decision overlays mutually exclusive while allowing both to be switched off.
- [x] Visually distinguish completed roads from road construction sites in the 3D scene.
- [ ] Monitor Memory size and CPU after deployment; compact records and the bounded frame cap should keep the additional per-tick history within budget.
## Cross-cutting engineering work
- [x] Keep validation workflow and automated tests running before deployment.
- [ ] Expand tests for roles, spawning, planner decisions, memory migration, and recovery.
- [ ] Track CPU and Memory budgets for new systems.
- [ ] Keep persistent Memory schemas versioned and migration-safe.
- [ ] Add decision and outcome reporting across systems.
## Implementation sequence
## Miscellaneous / Dashboard
- [x] Index Screeps dependencies and parser-supported functions, recommend regression tests and [measure local retrieval scenarios](AI_EFFICIENCY.md).
- [x] Link static VM test paths and container maintenance fixtures to indexed source files and [measure missed candidates](AI_EFFICIENCY.md#vm-test-discovery).
- [x] Document [selective delegation](AI_EFFICIENCY.md#selective-delegation) and compare optional local records for equivalent tasks.
- [x] Support [fresh chats and orchestrator handoffs](START_CHAT.md) without npm dependencies and flag stale index components.
- [x] Verify [gameplay readiness](GAMEPLAY_READINESS.md) with disjoint workforce samples and replacement deployment checks.
- [x] Command Centre, rolling eight-hour replay and mobile pinch zoom implemented.
- [ ] Verify ongoing publication freshness and live gameplay outcomes.
### Strategic road simulation checkpoint — 2026-12-20
- [x] Archive adapter, terrain-aware route generation and coverage report (#194–196).
- [x] Owner B: offline surplus strategic threshold scenarios and historical review integration (#197–198).
- [ ] Compare distinct archived candidate samples and quantify construction, maintenance and movement trade-offs.
- [ ] Validate advisory preview before requesting scoped gameplay activation.
### Repair coverage and economic intelligence — 2026-12-20
- [x] Implement permanent repairer, replacement reserve, weighted energy and temporary recovery (#228).
- [x] Verify #228 deployment and telemetry (archive 94cae87, tick 84980331).
- [x] Coordinate persistent repair jobs and implement shared defensive HP policy and map overlays (#229–233).
- [x] Verify #233 runtime and encrypted archive (deployment 50601567698, bce2613).
- [ ] Compare sustained objective retention, repair costs and builder mobility across scheduled samples.
- [ ] Measure income, expenditure, delivery efficiency, waste and productive investment.
- [x] Deploy surplus-only road extension, unclaimed builder assistance and defense intent totals (#237).
- [ ] Compare overnight samples for actual use and energy costs. In archive 2568b07 the first 15 frames after upload showed one repairer making three defensive repairs on a single target. Its cargo fell by nine energy. The shared counters increased from six to nine discretionary energy between e0982ca and 2568b07, with no emergency spending. Builder idle 15/15. Last recorded traffic review had no candidate. Require a fresh review before evaluating road expansion.
### W19N23 infrastructure
- [x] 2026-12-20 · Midnight replaces the standalone interfaces locally. Pages retains the recording and roadmap for readers. Keep private monitoring data off Pages.
- [x] Verify private segment 91 against live room ticks.
- [ ] Validate private worker observations and one-hour local forecasts when Midnight resumes. This is not a blanket hold on approved gameplay implementation; retain relevant simulation and release validation.
- [ ] Preserve Midnight backlog: compact/standard/expanded local views, manual startup, optional tray and sign-in launch, quiet hours, warnings, safe low-allowance milestones; keep account and simulation data private and public recording/roadmap available. Verify implementation status locally.
- [ ] Implement owner 1C/2B/3C/4B/5B/6B in staged isolated trials: parallel repair targets, shared adaptive 10–40% surplus budget, continuous HP milestones bounded by hitsMax, minimum two repairers with measured expansion and earlier replacement, adaptive ordinary maintenance. Compare actual HP growth, energy, construction throughput and reserve safety before activation.
- [x] 2026-12-20 · Local only. Verified an isolated Steam runner on a partial RCL3 replica through 1,500 turnover ticks. Local test reports remain separate from the two published tabs.
- [ ] Check whether a synthetic 1,500 HP wall is included in the regenerated defense plan before interpreting the breach test.
- [ ] Compare shadow income and spending across replacement cycles. Add individual deadlines, wear and reserve forecasts before activating adaptive allocations. Verify parallel band repairs, fallback work and AI Insights against measured outcomes.
- [x] Implement distributed tower placement, next-tier road reservations, storage-first parallel construction, private shields and tiered map previews.
- [ ] Verify the first RCL4 storage and extension sites after controller unlock. Check actual refill travel, access and shield costs before tuning.
- [x] Verify #239 live RCL3 reservations at tick 84982647 (archive 0e1d445). All eleven footprints match the tested RCL4 plan. Later levels remain advisory.
- [ ] Confirm private extension shield construction and emergency maintenance across later surplus reviews. No active site appeared in the initial ten-tick check.
