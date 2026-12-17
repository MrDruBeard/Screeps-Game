# Screeps Game — Development North Star

**Purpose:** Build a resilient, increasingly autonomous Screeps AI that observes what is happening in its rooms, makes evidence-based decisions, and improves its economy, infrastructure, defence, and reach over time.

This document is the long-term direction for the project. It is a roadmap, not a promise that every feature will be implemented exactly as written. We should ship in small, testable increments and update this document when evidence from the game changes our priorities.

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
- [x] Report traffic summaries.

### 1.2 Traffic heatmap and candidate scoring

- [x] Draw a RoomVisual heatmap.
- [x] Score repeated-traffic candidates using movement share, terrain, structures, work positions, and connectivity.
- [x] Keep candidate reporting available for diagnosis.

### 1.3 Safe road construction

- [x] Build only on eligible, repeatedly travelled tiles.
- [x] Protect source/container and current miner work positions.
- [x] Respect global/per-room construction-site headroom and pending-road limits.
- [x] Limit new road sites per planning interval.
- [x] Prefer tiles connected to existing roads or useful infrastructure.
- [x] Preserve the original spawn-to-source/controller road planner as a fallback when adaptive candidates are unavailable.
- [x] Record build-time traffic, build tick, and later road/traffic outcome samples.

### 1.4 Validate the benefit

- [ ] Review live candidate quality and construction outcomes.
- [ ] Compare road build records, traffic samples, road condition, and CPU/Memory reports.
- [ ] Treat traffic counts as a proxy; add direct travel-time/fatigue metrics before claiming performance gains.

**Milestone exit criteria:** Traffic data remains bounded; the planner proposes sensible candidates; construction limits are respected; tests cover scoring/pruning/eligibility; observed performance is neutral or improved.

---

## Milestone 2 — Demand-driven economy and spawning

**Goal:** Produce the creeps the room needs, in the roles and quantities it needs, at the time they are useful.

- Measure source output, container fill levels, dropped energy, spawn energy availability, and delivery demand.
- Calculate miner and hauler requirements from source count, route distance, throughput, and available energy.
- Detect whether energy is accumulating at sources or whether consumers are starved.
- Allocate builders according to active construction demand.
- Allocate upgraders according to controller needs and available surplus.
- Prioritize emergency recovery when the room cannot reliably refill its spawn.
- Add spawn queue priorities and avoid unnecessary churn or duplicate role assignments.

**Milestone exit criteria:** Population decisions respond to measured shortages/surpluses; the room recovers from common economic stalls; tests cover role demand and spawn priorities.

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

## Cross-cutting engineering work

- [x] Keep validation workflow and automated tests running before deployment.
- [ ] Expand tests for roles, spawning, planner decisions, memory migration, and recovery.
- [ ] Track CPU and Memory budgets for new systems.
- [ ] Keep persistent Memory schemas versioned and migration-safe.
- [ ] Add decision and outcome reporting across systems.

## Next implementation sequence

1. Review adaptive road candidates and build records in live rooms.
2. Add direct travel-time/fatigue observations to measure whether roads help.
3. Begin demand-driven spawning from measured source throughput, container fill, spawn energy, and delivery demand.
4. Add tests for role demand, spawn priority, and emergency recovery.

## North-star outcome

A successful long-term bot should be able to **observe → diagnose → decide → act → measure results** across its economy, infrastructure, defence, and expansion, while remaining stable, efficient, and understandable.
