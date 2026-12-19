# Screeps Game — Development North Star

**Purpose:** Build a resilient, increasingly autonomous Screeps AI that observes what is happening in its rooms, makes evidence-based decisions, and improves its economy, infrastructure, defence, and reach over time.

This document is the long-term direction for the project. It is a roadmap, not a promise that every feature will be implemented exactly as written. We should ship in small, testable increments and update this document when evidence from the game changes our priorities.

For session instructions use [AGENTS.md](../AGENTS.md). For current work see the [Storyboard checkpoint](https://github.com/MrDruBeard/Screeps-Storyboard/blob/HEAD/DEVELOPMENT_CHECKPOINT.md). Dated snapshots describe their own observation windows.

## Guiding principles

1. **Keep the live bot stable.** Develop on feature branches; validate before merging; avoid deploying untested changes.
2. **Measure before optimizing.** Collect useful, bounded metrics before making the AI react to them.
3. **Prefer adaptive decisions.** Use observed room conditions and demand rather than fixed creep counts wherever practical.
4. **Respect Screeps constraints.** CPU, Memory size, construction-site limits, structure limits, pathfinding cost, and game mechanics are design constraints.
5. **Make changes observable.** Reports should explain what the AI noticed, what it decided, and whether the change helped.
6. **Build incrementally.** Keep modules small, test their logic, and avoid large rewrites that make regressions hard to isolate.

---

## Milestone 1 — Traffic-aware planning and adaptive roads

**Goal:** Learn where creeps actually travel, then improve infrastructure based on repeated movement patterns.

### 1.1 Traffic observation

- [x] Record actual movement by comparing each creep's current position with its previous recorded position.
- [x] Count a visit when a creep moves onto a tile; stationary work ticks are not counted.
- [x] Store sparse per-room data with decay and a hard tile cap.
- [x] Apply recency-weighted decay: individual tile evidence fades faster than the room-wide movement baseline, allowing inactive routes to lose relative priority to newly used routes.
- [x] Report traffic summaries.

### 1.2 Traffic heatmap and candidate scoring

- [x] Draw a RoomVisual heatmap.
- [x] Score repeated-traffic candidates using movement share, terrain, structures, work positions, and connectivity.
- [x] Keep candidate reporting available for diagnosis.
- [x] Expose tile age/freshness and explicit below-threshold states so the dashboard can show why observed tiles are not road candidates.

### 1.3 Safe road construction

- [x] Wire traffic-scored adaptive road placement into the live main loop; the legacy broad fallback road planner is skipped.
- [x] Enable guarded construction for eligible traffic tiles using live policy B: movement share ≥ 0.35%, at least 8 movement hits, 2 qualifying confidence snapshots, within 2 tiles of a completed road or owned infrastructure, and score ≥ 300.
- [x] Candidate scoring protects source/container and current miner work positions.
- [x] Candidate scoring checks terrain, structures, construction sites, and useful connectivity.
- [x] Enforce construction-site headroom, a hard maximum of 8 pending road sites globally, the room-level cap, and a maximum of 3 new road sites per 500 ticks.
- [x] Keep construction decisions observable through candidate explanations, decision overlays, and bounded road outcome telemetry.
- [x] Record bounded road-review and construction-decision events, including leading options, rejected/deferred reasons, selected sites, and construction-capacity limits.
- [ ] Review completed-road and post-build traffic outcomes over time; direct travel-time and delivery-impact evidence is still needed.

### 1.4 Validate the benefit

- [ ] Review live candidate quality and construction outcomes.
- [ ] Compare road build records, traffic samples, road condition, and CPU/Memory reports.
- [ ] Treat traffic counts as a proxy; add direct travel-time/fatigue metrics before claiming performance gains.

**Milestone exit criteria:** Traffic data remains bounded; the planner proposes sensible candidates; construction limits are respected; tests cover scoring/pruning/eligibility; observed performance is neutral or improved.

---

## Milestone 2 — Demand-driven economy and spawning

**Goal:** Produce the creeps the room needs, in the roles and quantities it needs, at the time they are useful. Move from mostly fixed role targets toward a measured, predictive system that supports balanced growth with a modest bias toward room progression.

**Operating policy:** In normal conditions, maintain a sustainable mining and delivery economy while investing available surplus in construction and controller progression. When the economy is under pressure, reduce nonessential growth roles rather than allowing the room to stall. During a genuine recovery emergency, temporarily prioritize restoring reliable energy production and delivery.

### 2.1 Economic observation and baseline metrics

- [x] P02 · 2026-12-18. Sample source stock, regeneration countdown, uniquely adjacent containers and nearby drops. Keep four endpoints. Compare complete 100-tick activity windows in the backup collector. 125 local tests passed. Live coverage and overhead need post-release verification. No policy changes.

Build a bounded picture of the room's energy economy before making spawning decisions depend on it.

- [ ] Track energy production and collection by source, using short rolling windows rather than single-tick snapshots.
- [ ] Track source-container energy levels and whether each container is generally filling, stable, or being emptied.
- [ ] Track dropped energy and identify persistent accumulation as a possible harvesting or hauling shortfall.
- [ ] Track energy delivered to spawns, extensions, towers, controller containers, and storage where observable.
- [ ] Track spawn energy availability, energy capacity, time spent unable to spawn, and whether energy is available but not being collected or delivered.
- [ ] Track active creep counts, relevant body-part capacity, spawning creeps, and creeps approaching replacement time.
- [ ] Keep per-room observations sparse, bounded, and cheap to update; define decay/rolling-window behaviour and safe defaults for missing history.
- [ ] Report the difference between observed conditions and inferred demand so decisions can be diagnosed.

**Design note:** A single full container or empty spawn is not enough to infer a long-term shortage. Prefer trends over a sampling window, and distinguish temporary fluctuations from persistent imbalance.

### 2.2 Room economic state and operating policy

Classify the room's current economic condition and use it to select a spawning policy.

- [ ] Define understandable room states such as setup/transition, constrained, balanced growth, surplus, and emergency recovery.
- [ ] Use measured production, source-container trends, spawn energy, delivery demand, and available workforce to classify the state.
- [ ] Make balanced growth the normal policy: preserve a reliable core economy while leaning toward useful construction and controller progression when resources permit.
- [ ] Define essential economic capacity separately from growth capacity. Mining and energy delivery should be protected before adding optional builders or excess upgraders.
- [ ] Allow the system to reduce growth-role demand when energy is constrained, while retaining a sensible minimum workforce where possible.
- [ ] Add hysteresis or minimum state durations so small fluctuations do not cause repeated switching between policies.
- [ ] Make thresholds configurable and tune them from reports rather than treating initial values as universal.

### 2.3 Source and miner demand

Estimate mining demand per source instead of relying only on a room-wide miner count.

- [ ] Determine whether each source has a usable container and a valid stationary mining position before requesting a dedicated miner.
- [ ] Estimate source output and the WORK capacity needed to harvest it, respecting source regeneration and Screeps harvest mechanics.
- [ ] Account for the miner assigned to each source, its active WORK parts, spawning state, and remaining lifetime.
- [ ] Avoid duplicate miner requests for a source that already has a suitable miner or a replacement in progress.
- [ ] Size miner bodies according to room energy capacity and the useful work capacity the source can support.
- [ ] Preserve the generalist-harvester transition while source infrastructure is incomplete.
- [ ] Detect under-mining separately from hauling shortages; a full source container usually points to a different problem than an empty one.

### 2.4 Hauler and energy-delivery demand

Calculate hauling demand from observed source output and transport requirements, not only a fixed formula based on path distance.

- [ ] Estimate the energy throughput that must be moved from each source to its consumers.
- [ ] Use route distance as an initial travel-cost estimate, then incorporate observed container fill trends and delivery results.
- [ ] Estimate required CARRY capacity for the round trip, including the time spent collecting and delivering.
- [ ] Compare required capacity with the active CARRY capacity of haulers assigned to the room; account for spawning and near-death replacements.
- [ ] Detect source containers that persistently fill, dropped energy that persists, and critical consumers that remain empty.
- [ ] Detect excess hauling capacity through persistently empty source containers, idle haulers, or low utilization.
- [ ] Avoid overreacting to one source-container snapshot; use sustained evidence before adding or removing capacity.
- [ ] Keep detailed pickup reservation and multi-hauler target coordination as a later Logistics milestone unless a minimal change is required to make demand measurements reliable.

### 2.5 Builder demand and construction priorities

Assign builders according to useful remaining work and room capacity, rather than construction-site count alone.

- [ ] Estimate remaining construction workload across active sites, using progress remaining and required energy.
- [ ] Prioritize strategically useful sites, including essential infrastructure and planned room development; avoid treating every site as equally urgent.
- [ ] Consider whether builders can obtain energy and reach sites efficiently.
- [ ] Estimate how many builders can be usefully employed without starving mining, hauling, spawning, or upgrading.
- [ ] Reduce builder demand when construction workload is small, blocked, or beyond the room's current economic capacity.
- [ ] Increase builder demand when substantial prioritized work exists and the room has sufficient energy throughput.
- [ ] Prevent builder population from remaining high after construction demand disappears; builders can transition to useful fallback work where appropriate.

### 2.6 Upgrader demand and controller progression

Balance controller progression, downgrade safety, and the value of investing energy elsewhere.

- [ ] Consider controller level, progress to the next level, downgrade timer, and the room's current economic state.
- [ ] Estimate energy available for upgrading after essential mining, hauling, spawn, and defence needs are covered.
- [ ] Lean toward faster controller progression when the economy has reliable surplus, without allowing growth to destabilize energy delivery.
- [ ] Increase upgrade priority when downgrade risk becomes meaningful, even if normal growth demand is low.
- [ ] Account for controller-container energy and other available energy sources without treating one storage threshold as the sole signal.
- [ ] Reduce upgrader demand when the room is constrained, while retaining enough capacity to avoid preventable downgrade.
- [ ] Reassess demand as the room approaches a new RCL and structure limits or new infrastructure opportunities change.
- [x] Apply a shared room-wide adaptive upgrader energy budget: 10% baseline, 20% with confirmed surplus, 40% with surplus and saturated delivery destinations, and a 5% override when spawn energy is below 35% capacity. Record the evidence and reason whenever the selected budget changes.

### 2.7 Emergency recovery and controlled role reduction

Recover from common economic stalls without permanently overreacting to short-lived shortages.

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

Make spawn decisions as a prioritized plan rather than a sequence of unrelated role checks.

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

Make population decisions understandable and measure whether they improve the room.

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

**Milestone exit criteria:** The room's population responds to sustained measured demand rather than fixed role counts; essential mining and delivery remain reliable during normal growth; builders and upgraders use surplus productively with a slight progression bias; common economic stalls trigger targeted recovery; spawning avoids duplicate requests and unnecessary churn; reports explain decisions and outcomes; tests cover demand calculations, priorities, and recovery behaviour.


---

## Milestone 3 — Logistics and energy-flow optimization

**Goal:** Move energy to the right place with less wasted travel and idle capacity.

- Improve source-container pickup assignment so multiple haulers do not target the same small load.
- Track delivery demand at spawns, extensions, towers, controller containers, and storage.
- Improve route-aware carry-capacity estimates.
- Detect full containers, dropped energy, and idle haulers.
- Tune priorities based on room phase and current demand.
- Use traffic information to identify costly logistics routes.

**Milestone exit criteria:** Reports show fewer persistent full source containers and fewer critical energy shortages, without excessive creep or CPU overhead.

---

## Milestone 4 — Automated defence and recovery

**Goal:** Turn threat detection into proportionate, reliable defensive action.

- Add tower targeting and repair/heal priorities.
- Assess hostile presence and threat level before spending energy.
- Maintain critical structures and defensive ramparts according to risk.
- Add emergency spawn priorities when the economy or room is threatened.
- Evaluate Safe Mode conditions conservatively and avoid wasting limited uses.
- Test peaceful, hostile, damaged-room, and low-energy scenarios.

**Milestone exit criteria:** Defensive behaviour is predictable, does not waste resources on harmless conditions, and has tests for key decisions.

---

## Milestone 5 — Intelligent room layout and infrastructure

**Goal:** Plan the room as a coherent system instead of placing each structure in isolation.

- Improve extension placement and road connectivity.
- Plan storage and tower positions with access and coverage in mind.
- Introduce links when the room level and economy justify them.
- Consider rampart protection and repair costs.
- Coordinate roads, containers, work positions, and future structure space.
- Revisit layouts as the room develops, without destructive or wasteful replanning.

**Milestone exit criteria:** New infrastructure follows a consistent layout strategy and improves access, resilience, or throughput.

---

## Milestone 6 — Remote mining and autonomous expansion

**Goal:** Expand only when the home room can support it, then operate remote rooms safely and efficiently.

- Evaluate candidate rooms for sources, distance, route safety, and hostile activity.
- Require a stable home-room economy before expansion.
- Establish remote mining, hauling, and reservation operations as appropriate.
- Plan roads and containers for remote routes.
- Monitor remote profitability and withdraw when the risk/cost outweighs the benefit.
- Progress toward additional colonies and inter-room resource coordination.

**Milestone exit criteria:** Remote operations are self-monitoring, economically justified, and recover safely from loss or threat.

---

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

Start with a trustworthy baseline. The initial Storyboard sequence is P01 telemetry audit → P02 per-source flow → P03 idle diagnosis → P05 workforce forecasting → P07 reservation simulation. Check package dependencies and the rolling checkpoint before starting. Test recommendations against outcomes before requesting approval for any live change.

## Historical snapshot — 2026-12-17

### Traffic and roads

At this checkpoint the loop recorded and scored movement without placing adaptive roads. The fallback planner was available. Since then, [the main loop](../src/main.js) has enabled guarded placement and outcome sampling and disabled fallback roads. See the [traffic audit](TRAFFIC_INTELLIGENCE_AUDIT.md) for the gates and remaining measurement gaps.

### Economy and workforce baseline

- Economy snapshots are sampled every 100 ticks and capped at 250 samples per room.
- Current samples include aggregate source energy, aggregate source-container energy/capacity, dropped energy, spawn energy availability/capacity, energy stored in selected structures, creep roles and body-part capacity, spawning and near-replacement counts, controller status, workforce estimates, CPU, and serialized Memory size.
- These are useful baseline signals, but they are not yet a complete throughput model. In particular, source-container trends are room-wide aggregates, and structure energy changes are sampled stock/net changes rather than exact delivery totals.
- Miner demand is estimated per source against a standard 5-WORK harvest target. Hauler demand is an initial distance-based CARRY estimate. These are report-only estimates; they do not currently create spawn requests.
- Economic policy classifies rooms into setup/transition, constrained, balanced growth, surplus, or emergency recovery. Normal state changes use confirmation hysteresis; setup and emergency states can apply immediately. The policy currently records diagnostic transitions and does not control spawning.
- The existing spawner still uses its established role-count and container/energy heuristics, with a basic emergency harvester response when the delivery workforce is absent. It is not yet demand-driven.

### Dashboard, reliability, and Memory safety

- The telemetry dashboard includes room health, workforce, traffic, decision history, and sampled energy trends, alongside the earlier performance and backup views.
- Versioned [Memory migrations](MEMORY_MIGRATIONS.md) run before creep cleanup. The original hourly backup and 25-tick deployment delay have since changed. See [current backup timing and verification](TELEMETRY_BACKUPS.md). A pre-deployment snapshot remains a follow-up.
- The latest main-branch validation and Screeps deployment workflows both completed successfully after the Memory snapshot change.
- Automated tests currently cover traffic, workforce demand, economy sampling, economic-policy classification/transitions, dashboard analytics, main-loop ordering, migrations, and telemetry backup behaviour. Coverage for full spawn planning, recovery scenarios, and live adaptive-road execution still needs expansion.

## North-star outcome

A successful long-term bot should be able to **observe → diagnose → decide → act → measure results** across its economy, infrastructure, defence, and expansion, while remaining stable, efficient, and understandable.


### Report-only workforce demand baseline (current implementation)

The first demand-calculation step is intentionally diagnostic; it does not issue spawn requests or alter role behaviour.

- Per-source miner reporting compares assigned active WORK, spawning WORK, and near-replacement WORK against the sustainable source harvest target (5 WORK parts under standard source regeneration mechanics).
- Hauler reporting compares active/spawning/near-replacement CARRY capacity against the existing distance-based estimate used by the spawner. If any source distance is missing, the room-wide hauler requirement is reported as unknown rather than inventing a value.
- These estimates are an initial baseline, not a complete throughput model. Source output, round-trip travel time, container trends per source, and actual delivery utilization remain future improvements. A near-replacement creep is shown separately and is not counted as dependable active/spawning capacity.
- All calculations are read-only and are produced when the normal room report is printed.


## Operations analytics addendum — 2026-12-18

This addendum supersedes the older 2026-12-17 implementation notes where they describe adaptive road construction as inactive. The live room uses approved road policy B, with a maximum of 8 pending road construction sites globally.

### Five read-only operational views

The dashboard now includes an Operations analysis tab covering:

1. **Creep efficiency:** per-role action-frame ratios for work, travel intent, actual position changes, and idle time. Travel intent is not treated as proof that a creep moved; movement is measured by comparing consecutive positions.
2. **Energy logistics:** counts of recorded harvest, pickup, withdrawal, and transfer action ticks, grouped by target type and tile. These are interaction counts, not energy quantities or throughput measurements.
3. **Idle-time watchlist:** highlights non-defender creeps with at least 30 observed frames and at least 50% idle action frames. Defenders are excluded from the watchlist because standby is expected. The threshold is a review prompt, not an automatic declaration of wasted capacity.
4. **Road effectiveness:** reports placed/completed/pending roads and compares the recorded pre-build tile-traffic proxy with the later sample. The comparison is explicitly not normalized for time, traffic decay, travel time, or delivery speed; it cannot alone prove a road improved efficiency.
5. **Workforce balance:** compares the live roster with report-only per-source miner WORK and distance-based hauler CARRY estimates, plus construction workload and replacement counts. Recommendations are diagnostic only.

### Data and safety boundaries

- The analyses use the latest archived per-tick creep window (up to 301 frames) and the latest economy/workforce sample.
- Missing tick intervals are detected and shown rather than silently treated as complete.
- Per-creep identifiers are shown only as temporary dashboard labels; creep names are not exported.
- Road outcome records are exported as a bounded, name-free list of at most 50 records per room.
- Energy action counts do not represent energy amounts. Exact delivered quantities and per-source throughput still require additional instrumentation.
- Road traffic-before/after values are tile-hit proxies affected by the traffic decay and observation windows. Direct route-time or delivery-impact measurements remain future work.
- No changes are made to creep roles, movement, spawning, energy allocation, defence, or adaptive road placement by these analytics.

### Initial live baseline

The 2026-12-18 12:28 UTC backup for shard3 room W19N23 contained 301 consecutive creep frames with no missing ticks, 13 creeps in the latest position snapshot, and 14 in the workforce sample (including one spawning). Average CPU across retained economy samples was 3.82, with latest sampled CPU 4.72 / 20 and CPU bucket 10,000. Serialized Memory was approximately 660 KB.

Within that 301-frame window, recorded action frames included 1,651 idle, 1,308 travel-intent, 602 harvest, 400 upgrade, 71 build, 31 withdraw, 8 transfer, and 1 pickup. These are per-creep action-frame counts, not energy quantities. The initial review suggests examining hauler idle frames and miner WORK coverage, but the analytics intentionally does not change the roster.

The same backup reported 8 completed roads, 3 pending road sites, and 11 total recorded placements. No 5,000-tick road outcome samples were present yet, so no road-benefit conclusion is justified.

### Next measurement improvements

- Add bounded action-level energy quantity estimates for successful pickup, withdrawal, transfer, and harvest intents; keep them clearly labelled as estimates until explicit amount arguments and resolved server outcomes are captured.
- Record per-source container fill and delivery demand separately rather than relying only on room-wide aggregate stock.
- Add travel-intent versus actual movement stall durations and route-level journey summaries.
- Collect enough post-build road samples before evaluating traffic changes; later add route-time/delivery comparisons if reliable measurements can be obtained.
- Keep all five dashboards observational until their metrics have been validated against live examples.


### Telemetry quality follow-up — 2026-12-18

The first post-deployment snapshot for the operations dashboard covered a 301-tick span but contained 246 observed frames, leaving 55 missing ticks. The dashboard now reports observed ticks against the expected span, and role movement percentages use only consecutive observed intervals.

The initial action recorder treated only successful actions and ERR_NOT_IN_RANGE as explicit intents; other API error results previously fell through to the default idle label. The recorder now marks those results as blocked with the attempted action and error code. The dashboard separates blocked action frames from idle frames and lists the recorded error codes. Older frames cannot be retroactively reclassified, so their idle figures must be interpreted as “no successful or out-of-range action intent recorded,” not definitive proof that the creep was intentionally idle.

This is telemetry-only instrumentation. It does not change the action result, movement, task selection, spawning, or any other bot decision.


### Energy quantity and transfer-visualization follow-up — 2026-12-18

- The creep activity recorder now attaches a bounded estimated energy quantity to successful transfer, withdrawal, pickup, and harvest intents. Transfer/withdrawal estimates use the creep's and target's pre-intent stores and free capacity; pickup uses resource amount and creep free capacity; harvest uses active WORK parts and available source energy.
- These values are explicitly labelled estimates, not server-confirmed deltas. Existing role wrappers do not pass explicit amount arguments into the recorder, and Screeps intents resolve asynchronously; exact resolved transfer quantities remain a future instrumentation step.
- Compact creep-frame tuples and encrypted telemetry summaries carry the estimate and its kind. Operations analytics aggregates estimated energy by action/target tile and shows sample coverage. The reporter must copy the estimate from the per-tick action record into the frame; regression tests cover both tuple fields.
- The dashboard compares those estimates with periodic net stock changes for source containers, dropped energy, spawns, extensions, towers, controller containers, and storage when at least two economy samples fall inside the playback window. These are contextual balances, not exact per-creep delivery attribution, because production and consumption can occur between samples. The sum of harvest, pickup, withdrawal, and transfer estimates is gross action volume and may count the same energy at multiple stages.
- 3D transfer playback uses a larger additive energy orb plus animated glow volumes at sender and receiver. Creep action labels have a higher render order and remain visible above ground overlays.
- All additions are observational. No creep tasks, movement, role allocation, spawning, energy policy, defence, or road construction behaviour changes.


### Telemetry resilience and dashboard command-centre follow-up

- The main loop now attempts the reporter from a `finally` path when any earlier phase throws. The original game-loop exception is rethrown unchanged; a secondary reporter error is recorded where possible and does not replace an already-active original error.
- Loop failures are stored as at most 12 compact records in `Memory.telemetryErrors` with tick, phase, error name, and a bounded message. Encrypted telemetry backups export only those bounded fields; no stack traces or creep names are included.
- The dashboard navigation is consolidated into Overview and Traffic & Workforce. The 3D colony view is the primary Overview surface, with its traffic heatmap and decision overlays controlled directly on the map. Supporting analysis is grouped into collapsible topic sections.
- This is observability and presentation only. It does not change creep task selection, movement, role allocation, spawning, economy policy, defence, or adaptive road construction.


### Mobile map and dashboard rendering refinement — 2026-12-18

- The Overview map controls now occupy a dedicated bar below the map viewport rather than obscuring terrain, structures, or creeps. Control labels are shortened for narrow screens.
- The map key is collapsed by default and groups objects and overlays into a small set of categories rather than repeating every creep role and road-decision state.
- Mobile map layout reduces nested horizontal padding and increases the map's usable width. The initial 3D camera framing is closer on mobile and desktop.
- Historical chart rendering now skips null or malformed data points before reading their values, preventing a single missing sample from breaking the Overview.
- Presentation and defensive dashboard rendering only; no Screeps bot behaviour or telemetry schema changed.


### Responsive map framing detail — 2026-12-18

The isometric 3D map now starts at a camera radius of 540 for viewports up to 700 px wide and 640 for wider screens, with a 38-degree field of view. The user can still zoom, orbit, pan and reset the view. A regression test pins the mobile/desktop camera breakpoints so future styling changes do not silently restore the more distant framing.


### Full-bleed mobile map viewport — 2026-12-18

At viewport widths up to 700 px, the Overview map section extends to the screen edges while the surrounding dashboard content retains its normal gutter. This removes the final outer side margins from the map without widening the rest of the page.

### Overview and movement heatmap rendering fix — 2026-12-18

- Removed a legacy inline-flex `.map-key` rule that conflicted with the expandable Overview map key; the concise key is now visible by default.
- The Traffic & Workforce movement heatmap now redraws when its tab becomes visible, validates tile coordinates and counts, and displays a compact intensity legend plus active-tile count.
- Room selectors now tolerate missing elements and empty room lists, preserve a valid selection, and use a safe selected-room helper instead of unguarded `.value` reads.
- Dashboard rendering only; no bot logic or telemetry format changes.


## Implementation update — 2026-12-18

This update records the adaptive economy work and the expanded traffic-decision visibility added after the previous North Star revision. Implementation and automated tests are tracked separately from live outcome validation.

### Adaptive controller-upgrade budget

- [x] Replace the fixed controller-upgrade allowance with a room-wide per-tick budget based on estimated source regeneration and observed surplus/delivery conditions.
- [x] Use a 10% baseline; increase to 20% when source-container/dropped-energy evidence confirms surplus; increase to 40% when surplus coincides with saturated delivery destinations; reduce to 5% when spawn energy is below 35% of capacity.
- [x] Share the cap across all upgraders in the room. Failed and out-of-range actions do not spend the budget.
- [x] Emit a bounded diagnostic event when the selected budget changes, including the reason and the supply/delivery evidence behind it.
- [ ] Review live budget transitions and controller progress over multiple room-economy cycles before tuning thresholds.

The policy is intentionally conservative when spawn reserves are low. It does not change creep role selection, spawn priorities, hauling, or target selection. See `docs/adaptive-upgrade-budget.md` for exact thresholds and calculation details.

### Recency-aware traffic and road decisions

- [x] Shorten the traffic decay interval to 250 ticks.
- [x] Decay the room-wide movement baseline by 0.95 per interval and each tile's weighted movement evidence by 0.75 per interval. The stronger tile decay deliberately makes inactive routes lose relative priority; new movement adds fresh evidence immediately.
- [x] Preserve the sparse 200-tile cap, minimum weighted-hit/share filters, infrastructure-connectivity rules, work-tile protection, confidence snapshots, and guarded construction limits.
- [x] Expose tile freshness/age and explicit `insufficient-evidence` and `below-share` states in the decision overlay.
- [x] Store at most 48 compact traffic decision events per room. Review events capture candidate/state counts, leading options, deferred options, their reasons, and the active thresholds. Construction events capture sites created and any capacity/limit reason that deferred further placement.
- [x] Export the bounded decision history and tile freshness in encrypted telemetry summaries, and show the event journal in the dashboard.
- [ ] Validate candidate turnover and road outcomes in live rooms. Weighted traffic is a planning signal, not a direct measurement of travel time or delivery improvement.

The decay values are initial tuning parameters, not universal constants. Keep the current score, eligibility, confidence, construction-rate, and pending-site safeguards stable while gathering live evidence.

### Bot decision visibility

- [x] Combine traffic review/construction events with existing spawn, defence, recovery, economic-state, and upgrade-budget diagnostics in the dashboard's recent-decision timeline.
- [x] Record the selected spawn role and rationale, energy/body deferrals, unavailable/busy spawns, and no-request decisions. Identical spawn deferrals are rate-limited to avoid filling Memory with per-tick duplicates.
- [x] Keep decision history bounded and summaries concise. Events report observations, rule outcomes, actions, and deferral reasons; they are an auditable decision trace, not a dump of private chain-of-thought.
- [ ] Extend structured decision records to additional planners and role/workforce decisions as those systems become more adaptive. Every new record should identify its evidence, selected action, alternatives/constraints, and later outcome where measurable.

### 3D structure labels and zoom-legible badges — 2026-12-18

- [x] Add floating labels for energy/resource stores: containers, storage, terminals, links, labs, factories, spawns, extensions, towers, power spawns, and nukers show compact used/capacity values.
- [x] Construction sites for labelled structure types show a build-progress percentage.
- [x] Capture aggregate structure-store usage and capacity in the existing bounded room-layout snapshot; structures without a store remain unlabelled. Layouts refresh every 100 ticks, so new fields appear after the next refreshed layout is archived.
- [x] Render badges with strong contrast and compact text-measured backgrounds at a fixed in-world size; do not auto-scale them with camera zoom.
- [x] Keep labels observational and dashboard-only; no game decisions or structure interactions are changed.


### 3D label and completed-road visual refinement — 2026-12-18

- [x] Double the 3D floating-label text size and badge padding together while retaining text-measured backgrounds and fixed in-world sizing.
- [x] Replace the uniform flat completed-road tile with individually varied paved surfaces, visible block joints, contrasting edge strips, and subtle per-tile wear. Road construction sites retain their separate amber work-in-progress appearance.
- [x] Keep all changes in dashboard rendering; no bot policy, road placement, or telemetry behaviour changes.


## Miscellaneous / Dashboard

These items are presentation, tooling, documentation, and operator-workflow improvements. They do not represent Screeps game-policy changes.

### SquishyAJ Observatory · 2026-12-18

- [x] Replace the public legacy viewer with one Three.js island shared by the Observatory and command centre. Remove the old renderer and redundant public GLB copies. Keep original art in docs.
- [x] Open on a capybara welcome, guided camera tour, day and night scenery, clickable workers, a collection, milestones and a plain-language colony report.
- [x] Keep per-worker nicknames on the device and offer a family link with a copy of the names. Visitors can adopt them locally. This is a snapshot, not a shared online account.
- [x] Bundle public recording summaries at Pages build time, check for a newer compatible summary at startup, and keep movement gaps visible in technical replay.
- [x] Keep dashboard packaging, Pages and dashboard regression changes independent of Screeps uploads. Mixed changes containing bot edits still trigger deployment.
- [ ] Review visitor feedback, mobile performance and recording coverage before adding new camera stops.

### SquishyAJ command centre · 2026-12-18

- [x] Establish SquishyAJ as the colony identity for the local Firefox prototype, with Mosslight by day, Moonwell by night and a capybara badge.
- [x] Add six role-specific cryptids, work animations, creep tags and a model viewer for structures and construction stages in the local prototype.
- [x] Combine recorded movement and building layouts into an eight-hour replay window, starting 15 minutes from the last distinct recording. Offer optional gap skipping and playback up to 96×. Times are estimates and missing ticks remain marked.
- [x] Add Colony insights to compare dropped energy with spawn reserves, check delivery capacity and hauling demand, and review road traffic before and after construction.
- [x] Add a North Star tab that reads this GitHub Markdown file and identifies offline copies.
- [x] Give the largest active haulers a load-based Caddy to Nessie transformation in the local viewer. Require a recorded capacity of at least 250, equal to the largest hauler capacity in the frame, and a load above 50%. Keep smaller, half-full, empty and unknown haulers as Caddies.
- [x] Separate Pages publishing from game uploads for roadmap and dashboard-only pushes. Mixed pushes containing bot changes still deploy normally.
- [x] Integrate the SquishyAJ prototype into the published dashboard with a shared map and a dedicated visitor entrance.
- [ ] Measure gaps between archives and improve recording coverage within CPU and Memory limits.

These entries describe the local prototype. Publishing the roadmap does not publish the prototype or change game policy.

### Dashboard and 3D map changelog — 2026-12-18

- [x] Make the native Three.js colony map the only map renderer. Remove the legacy SVG/isometric 2D/2.5D rendering and its separate animation, zoom, and pan code; retain only the minimal map data carrier required by the 3D renderer.
- [x] Make the dashboard North Star a dedicated top-level tab, automatically rendered from this canonical Markdown file rather than a manually duplicated JavaScript checklist.
- [x] Sort dashboard checklist entries automatically by status: completed, in progress, then planned.
- [x] Keep dashboard-only changes in this Miscellaneous / Dashboard section, separate from game-function milestones.
- [x] Double floating-label text and badge padding, and add visibly varied paving details to completed 3D road tiles (PR #107).
- [x] Add a persistent project workflow guide covering North Star review, validation, merge, Screeps deployment, Pages deployment, and post-deployment verification.


### Canonical North Star publishing — 2026-12-18

- [x] Publish the canonical Markdown North Star as a same-origin dashboard asset during the Pages workflow; documentation-only roadmap updates now trigger a Pages deployment as well as dashboard code changes.


### Legacy map CSS cleanup — 2026-12-18

- [x] Remove the remaining unused 2D/2.5D map styles, palettes, sprite effects, and obsolete zoom/pan control styling; rename the room grid to make its 3D-only purpose explicit.


### P01 freshness and runtime recovery — 2026-12-18

- [x] #112 exported world, frame and economy ticks with signed lag. Missing observations remain unknown. The approved deployment wait changed from 25 to 10 game ticks.
- [x] #113 added heartbeat and failure diagnostics. Run 50410914422 recorded 11 consecutive module-load failures at tick 84951910.
- [x] #114 deferred the upgradeBudget import to break the utils cycle. In W19N23, world, frame and successful heartbeat advanced together from 84951960 (run 50411379340) to 84952222 (50413704939). Both observations had zero consecutive failures.
- [~] Complete the P01 audit and independently confirm the active code branch. Recovered frames alone do not establish steady-state performance.

### Agent onboarding — 2026-12-18

- [x] Consolidate session instructions, link operating guides to source and tests, and check documentation links and Pages packaging in validation. Markdown-only changes skip bot uploads. North Star changes still publish here.

### Bot deployment scope — 2026-12-18

- [x] Restrict automatic bot uploads to changes matching the uploader's top-level `src/*.js` modules. Preserve manual dispatch, validation and independent Pages publishing. AGENTS.md already skipped bot uploads. Tests, tools and configuration alone now skip them too. Verify publication in the linked release runs before treating a change as live.

### P01 archive diagnostics — 2026-12-18

- [x] Verify deployment filtering in #116. Main validation 50419673450 and Pages 50419673394 passed without a bot upload.
- [x] Add a read-only active World branch comparison and bounded archive warnings outside the game loop. Capture 50417928535 showed a 383-tick lag after recovery. Recheck the release snapshot before diagnosing another outage. No gameplay changes or automatic recovery.
- [x] Link the World API and document the external read-only checks, authentication boundaries and deployment target in AGENTS.md.
- [x] Owner disabled repository sync after the editor showed root files and a blank main. Rerunning validated deployment 50411379340 restored a successful heartbeat at 84953052 with one tick of lag. Compare the full module set and contents during backups to catch same-branch replacement. The cause remains unconfirmed.

### Source and worker insights · 2026-12-18

- [x] #118 and #119 passed deployment and encrypted backup checks. Archive 50423561751 covered all 100 frames from 84953343 to 84953443 (end exclusive). Stock fell 204 and 200, consistent with estimated harvest. 104 worker ticks had no delivery target in eight recent frames. This does not establish why. CPU 6.69 and Memory 1,055,679 bytes were sampled before #119 took effect.
- [x] Show latest source readings, estimated transfers, residuals, worker activity and coverage in Colony insights. Legacy snapshots omit unavailable panels. 131 tests passed locally. Verify Pages independently of the bot.

### Adaptive construction workforce trial (2026-12-18)
When established-room economic policy reports surplus, spawn energy is at least 80%, and controller downgrade time is at least 3000 ticks, remaining construction progress can raise the existing builder target to three (one per 5000 remaining progress, rounded up, bounded by existing baseline and three). Existing recovery, mining, hauling and starter infrastructure priorities remain unchanged. Initial thresholds are provisional; review actual construction throughput, reserve pressure and controller progress before further expansion. Regression validation passed at 0254775370a5c2f4f102bb851903d10153c9defc (run 50445290149); live verification pending.

### Construction surplus allowance trial
When unfinished construction exists and controller downgrade time is at least 3000 ticks, halve surplus controller upgrade allowance (20/40% becomes 10/20%). Preserve baseline and emergency tiers. This is an indirect reservation, not a guaranteed builder energy allocation; measure actual builder throughput and unused upgrade budget. Initial adaptive builder deployment snapshot passed live heartbeat/module checks. New trial validation pending.

### Construction target priority trial
Builders prefer containers, then spawn/extension/storage capacity, then roads, then other sites. Unreachable preferred targets fall back to any reachable site. Road ranking by measured traffic remains a separate improvement. Validate and observe before tuning.

### Surplus road expansion trial
When economic state is surplus, spawn reserve >=80% and downgrade >=3000, allow six approved roads per 100 ticks, 20 pending globally, room site ceiling 25 with five reserved. Otherwise retain policy B limits. Existing confidence, traffic and eligibility requirements unchanged. Measure actual placements and completion; thresholds provisional.

### Adaptive road discovery (owner selected)
Sample candidates every 100 ticks in protected surplus, 500 otherwise; retain two distinct qualifying observations. Pending road sites contribute connectivity alongside completed roads, without relaxing protected tiles or traffic thresholds. Observe road completion and CPU before further acceleration.

### 2026-12-19 · Milestone 1 road review and P04/P05 evidence
Feature branch report only. Run `node scripts/road-review.js before.summary.json after.summary.json W19N23` on two ordered summaries from the same shard. Compare new reviews and timestamped road records by frame, economy samples by sample tick. Counts cover retained evidence only (48 events, 50 records). Missing fields return null where the collector preserves absence. Check heartbeat and module match separately.

Local replay of #127 deployment 50447364681 to scheduled backup 50448371293 found one new review at 84957244. Of 65 tiles, 24 already had roads, 39 lacked hits, two missed traffic share and none qualified. No observed placements or completions. Economy 84957143–84957243 gained 196 controller progress, with 550 spawn and 4000 source energy stored at both ends, dropped energy up 251, CPU 6.63 to 6.77, bucket 10000. One interval cannot establish impact. Gather more distinct samples before tuning. No bot, dashboard or Memory changes. Report tracked in [#128](https://github.com/MrDruBeard/Screeps-Game/pull/128).

#### 2026-12-19 · Offline threshold replay only
Replayed reviews 84957144 and 84957244 with main ca8f447 traffic scoring, starting with empty confidence history. Reconstructed weighted hits from archived share times review total moves (approximate due to rounding). Used matching room layouts and miner positions, unchanged protection and connectivity, two observations. Results are scoring approvals at the second review, before construction limits. They do not measure travel savings.

| Minimum hits | Share | Score | Candidates first / second | Approved |
| --- | --- | --- | --- | --- |
| 8 | 0.35% | 300 | 0 / 0 | 0 |
| 8 | 0.20% | 300 | 2 / 0 | 0 |
| 8 | 0.15% | 300 | 5 / 2 | 0 |
| 8 | 0.15% | 220 | 5 / 2 | 2 |
| 6 | 0.10% | 200 | 8 / 5 | 4 |

At 0.15% and 220, (24,17) and (27,20) scored approximately 288 and 233. Last-visit ages rose from 436 to 536 and 74 to 174 ticks. Neither received a new visit between reviews. Keep live settings unchanged and test requiring a new visit before increasing confidence on a relaxed policy. No deployment of simulated thresholds.

### 2026-12-19 · Milestone 1 protected surplus trial
Report #128 merged at 2271c15. Owner authorized live development after simulation. Under the existing surplus guard (80% spawn reserve and 3000 downgrade ticks), allow 0.15% traffic share and score 220 with eight weighted hits. Require two qualifying surplus reviews 100–199 ticks apart and a new movement onto the tile since the first. Relaxed approval expires after 100 ticks. Ordinary 0.35% / 300 eligibility retains separate confidence. Existing work tile, construction and pending limits stand. Three scalar fields per bounded confidence entry, no migration required.

Local replay of 84957144 and 84957244 found five then two candidates and zero approvals with the new movement check. Targeted tests passed 29/29 including reserve loss, confidence isolation and expiry. Release pending CI and live verification. Compare placements, completions, reserve, CPU and controller progress over distinct windows. Revert this trial if needed through a validated PR.

### 2026-12-19 · P04/P05 surplus and construction comparison
#129 deployed at eda6674. Main validation 50449466772, Pages 50449466758 and deployment 50449466744 passed. Shard3 frame 84957500 matched the active branch and modules. Last review 84957444 predates activation.

Offline only. The road-review command now compares construction progress at matching type and coordinates, reports unmatched sites separately and checks new 100-tick stock samples. Matching without IDs assumes site continuity. Budget readings are endpoints only. The extra upgrader model uses the current 200-energy body and one continuously supplied unboosted WORK. Ideal progress excludes spawning, travel and refills. The reserve comparison models an immediate purchase before refilling.

Replay of economy ticks 84957243–84957443 showed +392 controller progress, two saturated new samples, six unused budget units at both ends and no sites. A purchase at 550 energy would leave 350, temporarily 90 below the protected road reserve. Measure refill time before staffing changes. Targeted local validation 33/33. Report pending GitHub validation. No bot or Memory change.

### 2026-12-19 · P05 measure reserve recovery after accepted spawns
#130 report merged e4a6003. During the last five paired 550-capacity observations below the 80% threshold, three returned to full by the next 100-tick sample. These are overlapping observations, not isolated purchases.
Track the first subsequent tick at or above 80% and full after an accepted spawn intent. Store up to 12 rows per room, time out after 500 ticks, and distinguish gaps, capacity changes and overlapping purchases. Subsequent ticks may include same-tick supply. This measures room recovery, not attribution to individual haulers. No spawn or construction decisions changed. The collector exports allowlisted fields. Local targeted validation 60/60 including busy spawn, reset, interrupted observations, cap and export. Awaiting CI and first live observations.

### 2026-12-19 · P04 join overlapping hauler journeys and distinguish travel surfaces
#131 deployed at 2a04036. Main validation 50450431370, Pages 50450431325, deploy 50450431326 and backup 50450431357 passed. Frame 84957672 matched active code and branch, CPU 5.20, bucket 10000, Memory 744203 bytes. The first two #129 surplus reviews had zero qualifying tiles with eight weighted hits outside existing roads. No observed placements. No post-spawn refill measured yet.

Run `node scripts/route-window.js W19N23 first.summary.json second.summary.json [...]` offline. Use a finite batch since unique frames stay in process memory. Group cargo-confirmed pickup cycles by pickup tile, adjacent source when unambiguous, destination, return pickup and capacity. Exclude gaps, conflicting observations and cargo discontinuities. Movement surfaces use only preceding layouts under 100 ticks old. Treat them as proxies, never as measured road savings.

Local replay of four backups ending 50450431357 retained 820 ticks and removed 384 repeats. Three complete cycles delivered 750 energy, spent 1063 of 1162 worker ticks waiting for destinations, had zero fatigue, and included 43 moves without current surface evidence. Three unfinished cycles excluded. Insufficient evidence to reduce hauler staffing. Local targeted tests 65/65. Report only, awaiting CI.

### 2026-12-19 · P07 simulate hauler reservations at measured stock ticks
#132 merged 4d39bd8, validation 50450776653 and Pages 50450776606 passed. Add a collector-only haulReservations comparison of existing claims and priority allocation to same-tick observed stock. Each tick starts independently. One target per worker, immediate expiry, up to four observations of 100 workers, 12 piles and eight alternative assignments per side. Aggregate structures by category, identify loose energy by tile. Counts are idealized capacity bounds ignoring travel and reachability. Differences may be negative. Do not infer actual throughput or activate reservations from this signal alone.
Across eight distinct economy ticks 84956943–84957643 all three haulers were loaded with no delivery target at each sample. Zero observed delivery conflicts and zero spare capacity. This does not rule out contention between samples. Local targeted 86/86 including overlapping claims, missing and expired targets, partial cargo, spawn priority, bounded output and collector integration. Awaiting CI and archive verification. No game intents or Memory changes.

### 2026-12-19 · P06 forecast miner replacements and record observed harvest switches
#133 merged 43b7444, validation 50451045516, Pages 50451045404 and collector 50451045469 passed. Three aligned frames had no competing claims. Shadow P06 records up to three slots and three spawn queues in the latest economy sample only. Approximately 212 bytes in the two-source fixture. No new pathfinding, staffing changes or intents.

The collector computes a full-capacity miner body and compares a 50-tick replacement threshold to an earliest-due schedule with five ticks of margin. Cached source distance is a proxy. Road and plain scenarios assume an unboosted miner with one MOVE and no congestion. Ignore future refill wait and unrelated jobs. On current 17 and 13 tile proxies, full 5-WORK miners risk 17 and 5 ticks of uncovered time even in the road scenario. Do not activate from estimates. Compare actual miner switches separated by frames with no accepted harvest, which may also reflect source depletion. Rerun across multiple windows, deduplicating source and switch tick. Local targeted 93/93, awaiting deployment and first 100-tick sample.

### 2026-12-19 · Protect decaying source and controller containers with one maintenance builder
#134 merged a641099, main 50451371796, Pages 50451371804, deploy 50451371763 and collector 50451371790 passed. Deployment heartbeat 84957829 matched code and branch. The first forecast needs a later economy sample.

Reliability priority under owner-authorized live development. Source containers declined from 40000/40000 at 84957143 to 30000/35000 of 250000 at 84957743. No active repair routine. When core and guard roles are covered and no sites or builders exist, request one WORK/CARRY/MOVE builder for 200 energy at full spawn charge, preserving 35%, 3000 downgrade ticks and a 100-tick miner replacement buffer. Start maintenance at 20%, retain the job to 35%. Below or at 10% prioritize urgent repairs over non-container construction. Refill from the target at range one or use normal energy collection. The builder can return to ordinary building and budgeted upgrading. No broad road or wall repair. Local targeted tests 97/97. Verify active code, builder purchase, reserve recovery and actual container hits after deployment.

2026-12-19 · Initial CI exposed a construction fallback fixture without creep Memory. Skip maintenance lookup entirely while building a container, preserve any existing repair job and leave fallback routing intact. Local tests including the original fallback passed 99/99.

### 2026-12-19 · P08 compare infrastructure condition, repair activity and road costs
#135 merged 488f29d after fixing fallback, validation 50451777465, Pages 50451777416 and deploy 50451777460 passed. Snapshot world 84957903, frame 84957902, code and branch match. First 550-energy miner refill reached reserve in 10 ticks and full in 28. Another was still refilling. Forecast appeared in the 84957843 sample. No builder had spawned at this point.

The collector now separates frame-level repair intents from sampled container health. The offline road-review command compares net hits at matching coordinates and surfaces the five weakest roads. Rank only approved, connected, unoccupied tiles with two observed travel arrivals, by next-tick fatigue per build energy then visits per build energy. Plain/swamp costs are 300/1500 energy. Base decay costs one repair energy per 1000 ticks before traffic wear. No claim of saved time. For before/after evidence compare the same pickup route, load, surface coverage, fatigue and travel after completion. Current layouts cannot prove continuous structure identity or site accessibility. No in-game changes. Targeted local 104/104. Awaiting CI and live collector verification.

### 2026-12-19 · P09 compare protected surplus proposals in the collector
#136 merged 5e62f34, validation 50452161966, Pages 50452161903, backup 50452161911 passed. At 84957952 the new builder had spawned and recovered the 80% reserve after six ticks. Observed one miner switch with 37 ticks without an accepted harvest. No inference of lost income from that alone.

Collector-only economicReview, no activation. Recovery and imminent replacement pressure take priority. Require three strong readings plus the existing surplus policy, measured logistics and two complete harvest windows. An intervening spawn prevents using an older stock sample. A 100-tick proposal is bounded by observed source container stock above 80%, estimated harvest and remaining upgrade headroom. The latter is a snapshot ceiling, not a throughput measurement. Favor infrastructure up to 55% where work exists, further prioritize critical container demand, and hold unassigned energy. These are illustrative ceilings, not guarantees of delivery or worker capacity. Local 110/110 including 80 budget combinations. Awaiting CI and collector replay.

### 2026-12-19 · P06 compare observed miner arrival with forecast travel
#137 merged 97bca7e. Main validation 50452427329, Pages 50452427284 and collector 50452427361 passed. Frame 84957995 showed 24 accepted repair intents at (42,18), builder reserve/full recovery 6/17 ticks and a new hauler purchase. The director held discretionary proposals pending a new stock sample.

Match a full-cost miner purchase only to a unique new active miner at the expected birth tick. Require contiguous frames to first accepted harvest and skip ambiguous or partial cases. This proxy is for owned-room review, not worker identification. Use source and purchase tick to deduplicate. Local replay through 84957995 observed purchase-to-harvest durations 87 and 59 ticks, including 52 and 26 fatigue ticks. Gaps between accepted harvests were 37 and 9. Actual transit exceeded the all-road estimates by 20 and 4 ticks. One event per source cannot establish a stable distribution. Local targeted tests 112/112. No spawn changes. Verify collector and subsequent container health.

### 2026-12-19 · P06 miner replacement replay across backups

#138 merged 6df1423. Validation 50452734125, Pages 50452734154 and backup 50452734180 passed. Across 15 summaries from 84958049 to 84965559 both (27,20) and (24,17) became roads. The 500-energy builder recovered reserve/full in 30/32 ticks. Source containers reached 50100 and 62500 hits at the last layout. RCL 3, 9226/135000. Route replay saw 113 complete cycles and 70 interrupted across 4513 distinct frames.

Run `node scripts/miner-window.js W19N23 10 summary*.json` with public summaries. Deduplicate by source and purchase tick, reconcile refill records by tick, exclude conflicts and keep unknown gaps separate. Source ending 47 had four observed gaps totaling 122 ticks (22–37), source 48 three totaling 35 (9–13). Advancing each purchase independently by 30 ticks leaves 12 and 0 gap ticks with 10 and 55 excess ticks respectively. At 10 ticks earlier, 82 and 6 remain. These are arithmetic scenarios with fixed travel. Excess is not measured overlap. Prior observed full refill is a proxy only. Missing purchases, spawn occupancy, energy eligibility and simultaneous changes limit interpretation. No income estimate or live threshold change.

Local Node 20 targeted tests 7/7. Offline only, no loop, Memory or dashboard code changes. Verify CI and Pages after publication. Next compare queue occupancy and affordability before P10 activation.

### 2026-12-19 · P10 guarded miner replacement in W19N23

#139 merged 39e80b8, main validation 50499151928 passed 199/199 and Pages 50499151959 published the P06 replay. Owner approved both measured leads, full room energy, existing workforce priority and validated automatic deployment.

Start one 550-energy miner at or below 80 TTL for source ending 47 (42,18) or 60 for 48 (12,19) when all sources have containers and normal roles including reserve defense are covered. Prefer lower TTL if both qualify. Retain ordinary coverage at 50 and emergency priorities. No new Memory, pathfinding or dashboard code. The shadow forecast's liveThreshold and liveRoadGap describe the 50-tick fallback only. Inspect spawn reasons for actual early purchases.

All 12 baseline miner purchases started full. Seven matched arrivals had 22–37 and 9–13 tick gaps respectively. Replay the next cycles per source using miner-window.js with 0 advance. Check gaps, overlap on the container, refill, delayed roles and controller progress as the two purchase schedules drift apart. A clean upload alone cannot confirm improvement. Revert via validated PR if needed. Local Node 20 subset 32/32. Verify merge, upload, ten ticks, encrypted snapshot, active modules and Pages in Storyboard.

### 2026-12-19 · P11 delivery contention baseline

#140 merged b37047d, 203/203 on main 50499838490, Pages 50499838436 and upload 50499838472 passed. Encrypted backup at frame 84965879 matched active modules. Verify miner outcomes when the next handoffs appear. Continue independent work between scheduled snapshots.

Run `node scripts/route-window.js W19N23 summary*.json` and compare deliveryTargets alongside completed routes. Group by target type and exact tile per tick, distinguish travel from transfer, and only count cargo changes for consecutive valid worker observations. Unknown includes gaps, lost workers and unexplained increases. A decrease is a proxy for delivery. Unchanged cargo alone cannot establish cause.

Baseline 15 archives through 84965559, 4513 distinct frames. Seven extension target-ticks with simultaneous transfers had 14 attempts, 8 decreases totaling 350 and 6 unchanged. All 57 solo extension attempts decreased cargo. With one transfer plus travel, 53 decreased and 2 were unknown. Multiple transfers at containers yielded 10 unchanged of 28, at spawns 1 of 6. Do not infer contention from proximity alone. Test a one-tick extension claim after accepted transfers only with owner approval. Compare travel, energy delivered, refill times and idle workers. Offline only, no bot, Memory or dashboard changes. Node 20 targeted 40/40. Verify CI and Pages.

### 2026-12-19 · P11 extension delivery pilot

#141 merged c6eafa0. Branch and PR passed 206/206. Main validation 50500322189 and Pages 50500322198 passed. Verified the public delivery baseline heading.

Owner approved W19N23 extensions only. After an accepted transfer, count at most the hauler's carried energy up to the extension's free space. Later haulers skip that extension only once the full space is covered. Recompute each game tick. Failed requests and travel reserve nothing. No changes to pickups, other rooms, spawn, tower or container eligibility. The existing controller and storage fallback remains. Claims are transient, keyed by extension ID and bounded by targeted extensions. No additional path search or persistent Memory. Accepted intents can still fail during resolution.

Local Node 20 targeted suite 44/44. Verify upload and snapshot. Compare new deliveryTargets against the #141 baseline, including solo, shared and travel observations, with comparable refill demand. Watch spawn refill delay, energy per completed journey and idle ticks. Revert via tested PR on regression. No further activation approved.

### 2026-12-19 · Miscellaneous / Dashboard · Observatory freshness

#142 merged e747854. Both branch and PR passed 210/210. Main validation 50500462734, Pages 50500462806 and upload 50500462780 passed. Encrypted snapshot at 84965977 matched the branch and modules. Wait for comparable delivery samples before interpreting the pilot.

Owner reported a stale Observatory. The visitor replay loop began 15 minutes behind the snapshot and open tabs lacked automatic data checks. Both modes now start paused at the newest known tick. Show snapshot age and manual refresh in visitor mode. Check the latest telemetry commit on open and every five minutes while visible, with a throttled visibility check. Download only the newer public summary from the pinned commit. Refresh the latest map, deferring updates during replay or profile editing. Keep cached data on failure. Backups remain periodic.

Targeted Node 20 tests 47/47. Chromium with captured responses advanced from 84965879 to 84965977 on the new layout with matching RCL 3 progress 10160/135000. Checked visitor and command modes, mobile and desktop, and failed-request fallback. Verify Pages publication. Existing open tabs require a one-time reload.

### 2026-12-19 · Miscellaneous / Dashboard · Rolling eight-hour map

#143 merged c1035ca. Main validation 50500889463 passed 213/213. Pages 50500889454 passed, published map reached tick 84965977. Owner clarified the replay window itself needs to slide forward with time.

Move both ends every 30 seconds and on visibility changes. Show eight hours ending now, limit the cursor to recorded times, mark unrecorded edges and retain internal gaps. Preserve historical inspection until the selected time ages out. A fully expired archive stays visible as a labelled last snapshot with playback disabled. Package by capture time, removing the 100-file cap. Rebuild Pages after successful main backup and upload workflows. No bot changes. Local Node 20 subset 49/49 including 151 dense fixtures. Chromium checked the 28800000 ms span. Verify CI, Pages and subsequent producer-triggered publication when available.

### 2026-12-19 · Miscellaneous / Dashboard · Command Centre only

#144 merged 7c6037d, main validation 50501267892 and Pages 50501267917 passed. Published slider advanced both boundaries with an exact eight-hour span. Automatic rebuild after a later producer run remains to be observed.

Owner retired the guest view and reported mismatched replay and snapshot times. Start directly in Command Centre for all links. Keep crew profiles and nickname sharing inside the stats panel. Label the frame clock as Replay or Latest in UTC, show road count from the displayed layout and provide a Latest button that stops playback, selects the snapshot layout and checks for updates. Historical frames still use the last known layout at their tick.

Chromium with captured public responses showed 66 roads at 84965977, 31 on a historical layout and 66 after Latest. This verifies switching between layouts, not the age or origin of a particular open tab. Targeted Node 20 tests 57/57. No gameplay edits. Verify published site.

### 2026-12-19 · Miscellaneous / Dashboard · Mobile pinch zoom

#145 merged 131c645, main validation 50501567078 passed 216/216 and Pages 50501567122 published. Backup-triggered Pages rebuild 50501635258 also passed.

Owner reported pinch zoom unavailable. The canvas held one drag and disabled native touch gestures. Track map pointers including worker labels, anchor zoom at the ground below the midpoint, and translate with two fingers. Retain one-finger orbit, tap inspection and desktop controls. Suppress taps after pinches and rebase the remaining pointer on release or cancellation. No bot changes. Node 20 subset 60/60 and Chromium touch emulation at 390 × 844 passed zoom 1× to 2× to 1×, pan, cancellation and subsequent orbit. Verify Pages and physical-device feedback.

### 2026-12-19 · Milestones 4–6 · Five gameplay prototypes

Owner selected defense, exploration, base planning, remote mining and expansion in order. Local branch gameplay/colony-growth based on #146 (595e012), separate from offline economic review. See [prototype controls and limitations](COLONY_GROWTH.md). No live policy change, selected destination, deployment or dashboard work. Start release review with defense alone. Keep mining and claiming behind readiness review and explicit destination selection. Last reviewed home snapshot RCL 3 and 800 capacity cannot fund a claimer while preserving the 35% reserve. Local Node 20 test coverage includes tower targets, retreat, scouting, preview, remote cargo, recall and settlement handoff. Live CPU, route access and survival still need verification.

Local Node 20 validation passed 229/229 including ten new scenarios. Unpublished.

Owner answers 1A 2C 3A 4B 5D 6C 7B 8B 9C 10A recorded in the prototype guide. Local update targets all foreign creeps, allows essential repairs, routes scouts up to two exits, protects busy lanes, supports a standing defended mining order and separates settlement suggestions from exact-room approval. Defense remains local. Self-sufficiency before specialization and broad gameplay coverage before optimization are roadmap priorities. Node 20 validation passed 234/234. No live changes.

Round 2 choices recorded in [Colony growth](COLONY_GROWTH.md). Local defense and scouting work adds adaptive outpost guards, reinforcement and survey-based recovery, plus weighted settlement suggestions. Fortification, resource pooling and market features remain advisory. Command Centre adds read-only colony cards. Local Node 20 validation passed 239/239. Card rendering checked against a historical summary and synthetic regional values using a DOM stub. No live orders, publication or browser test.

### 2026-12-19 · Gameplay release candidate
Owner authorized validated deployment. Enable first tower at W19N23, defense, planning and advisory reviews. Expeditions remain dormant without orders. Round 3 direction recorded in the colony guide. Public Command Centre reads an owner-ID-checked GitHub note as text only. No game orders through public Pages. Verify CI, Pages and upload snapshot.
