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

Create a dedicated traffic module that records movement observations per room and tile.

- Detect actual movement by comparing each creep's current position with its previous recorded position.
- Count a visit when a creep moves onto a tile; do not count every tick a stationary creep occupies its work tile.
- Track sparse tile data rather than allocating a full 2,500-tile map unnecessarily.
- Use a rolling window or decay so obsolete routes gradually lose priority.
- Keep Memory bounded: cap stored tiles, prune stale/low-value entries, and sample/aggregate efficiently.
- Separate owned-room movement from remote-room observations when remote operations exist.

### 1.2 Traffic heatmap and candidate scoring

For each tile, derive useful signals such as:

- Recent movement visits.
- Share of room movement observations.
- Number of distinct creeps using the tile, where practical.
- Whether it already has a road or road construction site.
- Terrain and construction eligibility.
- Whether the tile is a stationary work position or otherwise unsuitable.

A configurable initial rule could require a minimum observation count and a minimum share of recent movement before considering a road. Thresholds must be tuned from real room reports rather than treated as universal constants.

**Important distinction:** High traffic is not automatically congestion. Roads reduce movement fatigue; they do not allow two creeps to occupy the same tile. Later, we should separately investigate congestion and bottlenecks using signals such as repeated blocked moves, crowded work positions, and route alternatives.

### 1.3 Safe road construction

- Build only on valid road locations and avoid conflicting structures/sites.
- Respect construction-site caps and prioritize the best candidates.
- Prefer useful connections to existing road networks and important destinations.
- Avoid building roads under stationary miners or on tiles that should remain clear for work.
- Re-evaluate periodically rather than rebuilding the same routes every tick.
- Keep the current spawn-to-source/controller route planning as a fallback while traffic data accumulates.

### 1.4 Validate the benefit

Report traffic observations, candidate tiles, roads proposed/built, and CPU/Memory cost. Compare energy delivery and travel performance before and after road changes. Do not assume that more roads are always better.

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

These activities support every milestone:

- Expand automated tests for roles, spawning, planner decisions, memory migration, and recovery.
- Keep a validation workflow on pull requests and require validation before deployment.
- Add CPU and Memory budgets to new systems.
- Make persistent Memory schemas versioned and migration-safe.
- Keep runtime caches in the global heap where appropriate, but never rely on them surviving a global reset.
- Add reports for decisions and outcomes, not just raw counts.
- Keep the code modular, extracting systems gradually rather than rewriting the bot all at once.

## Immediate implementation sequence

1. Create `traffic.js` with movement-only observations and bounded, decaying per-room data.
2. Add tests for movement detection, aggregation, decay/pruning, and Memory bounds.
3. Add traffic summary output to the reporter.
4. Add road candidate scoring in a dry-run/report-only mode.
5. Review actual heatmap summaries and tune thresholds.
6. Enable construction of the highest-value eligible road candidates behind conservative caps.
7. Measure the result before moving on to demand-driven spawning.

## Decision record: traffic-based road idea

The project will use **movement frequency on roadless tiles** as a signal for new roads. The initial design intentionally counts a creep when it changes position, rather than counting its presence on every tick. This avoids falsely ranking a miner's stationary container tile as a busy travel corridor.

The percentage threshold should be calculated against recent movement observations in that room, with a minimum absolute visit count as a noise filter. Both thresholds should be configurable and tuned from reports. Traffic is one input to road priority, not the only input: construction eligibility, connectivity, terrain, work positions, and existing roads also matter.

## North-star outcome

A successful long-term bot should be able to **observe → diagnose → decide → act → measure results** across its economy, infrastructure, defence, and expansion, while remaining stable, efficient, and understandable.
