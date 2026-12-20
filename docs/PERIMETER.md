# W19N23 perimeter

The owner authorized live construction on shard3 using the cleared-room plan at tick 84978194. The [runtime](../src/fortify.js) reads the same 62 approved jobs as [Pages](../scripts/fortification-report.js). It checks the pinned terrain and friendly eight-direction access before placement. No legacy wall removal remains. [Rollout policy](DEFENSE_SCENARIO.md#live-rollout--2026-12-20-utc) covers reserves and durability.

## Offline perimeter review

Call `require('./scripts/perimeter').plan(room.layout, options)` with a sanitized
archive layout. No game globals, writes or construction intents. Never pass raw
Memory. The planner assumes one owned room and complete terrain.

PR #208 supersedes two-gate planning. A useful cardinal direction has a
non-corner walkable edge reachable from the spawn area before the proposed
barrier. The transition review evaluates this after hypothetical legacy-wall
removal. Each useful direction gets a distinct private rampart and a traversable
colony-to-exit route; if a distinct assignment is impossible, block. Existing
roads are favored, swamps penalized, and optional expansion reserves excluded
from road routes. The heuristic balances barrier length and weighted travel
across two to five tiles of growth buffer; it is not a minimum cut.
Eight-way floods test worker containment, including diagonals.

The result retains the gate/wall stages for compatibility and adds
`accessRoutes`, `accessRoads`, `constructionOrder` (roads, private gates,
walls), and `activationHold`. Routes include the exit tile; road proposals
exclude room edges and existing roads. Road/rampart overlap is deliberate.
Surplus and free site slots may produce up to three hypothetical candidates,
never live intents; existing retained walls or transition removals suppress
the preview batch. Terrain-weighted construction estimates include roads.
Neighboring room labels are advisory only; no remote activity is enabled.

Pages compares archived structures and sites with the approved footprint. Gate paving and ramparts count separately. Inspect private flags and current hits in the sanitized layout. A built segment can still be fragile. Offline reports retain their own activation hold and never issue construction intents.

## Defense review for future agents — 2026-12-20 UTC

### What the current plan proves

At main 167d9d3 (#212), the planner compares growth contours, edge bands
and eight-way terrain distance from exits at depths 2–5. Pages reported
38 new walls, 20 new road tiles and two private gates at W19N23 tick
84977543. The 85-wall comparison was an earlier candidate. On tick 84976943
all nine sampled workers could reach each assigned exit separately and
none was reachable from the exits through closed gates. Repeat on fresh
layouts. These checks assume the final geometry after hypothetical removals.
They do not establish survival time, safe removal order or a global minimum.

### Mechanics and local implications

- [Official defense guide](https://docs.screeps.com/defense.html) and
  [World API](https://docs.screeps.com/api/#StructureRampart) — private
  ramparts pass friendly creeps and cover co-located structures. Walls
  block both sides. New barriers start at one hit. Budget immediate repair
  before treating a segment as protection. Check controller-level caps.
- [Constants](https://github.com/screeps/common/blob/master/lib/constants.js)
  and [tower API](https://docs.screeps.com/api/#StructureTower) — the tower
  at (24,14) is range 23 from east (47,22) and 22 from west (2,30)
  using max coordinate difference. At range 20+ baseline attack is 150
  versus 600 at range 5 or less. Repair falls from 800 to 200 hits per
  action. Each costs 10 energy. Evaluate actual hostile positions, healing,
  refill time and defender travel. Gate distance alone cannot predict a breach.
- Each ordinary rampart loses 300 hits per 100 ticks. At 100 hits per
  unboosted creep repair energy, two gate ramparts require about 6 energy
  per 100 ticks for decay alone. Adding two core ramparts adds another 6.
  Excludes travel, initial strengthening and damage. Recheck estimates
  against live constants and measured surplus before setting targets.
- [Movement](https://github.com/screeps/engine/blob/master/src/processor/intents/movement.js)
  checks the destination. Include diagonal gaps and roads through terrain
  walls in hostile reachability. The offline planner currently assumes
  natural walls are solid. Flag any road on wall terrain for separate review.
  [Placement checks](https://github.com/screeps/engine/blob/master/src/utils.js)
  restrict near-border construction beside exits. Recheck every candidate
  with current terrain, sites and ownership before any construction.
- [Current defense code](../src/defense.js) prioritizes attacks then healing.
  Quiet maintenance requires full room energy and leaves at least 80%
  tower energy. It can stabilize new ramparts and weak defenses below 3,000 HP. Builders handle sustained repairs.
- [Safe mode](https://docs.screeps.com/api/#StructureController.activateSafeMode)
  is a limited emergency option shared across a shard. Check availability,
  cooldown and competing rooms. Simulations must never issue live intents.

### Checks before expanding scope

Compare the edge plan against alternatives on identical snapshots. Record
weakest breach time versus response time, repair energy, tower coverage,
road continuity, worker access and protected infrastructure. Include hostile
ranged attacks across barriers and a lost gate. Test each intermediate
legacy-wall change with all other walls still present. Stop on loss of access,
unverified ownership or a defense gap. Preserve useful walls and plan roads
and private gates before new walls. See [owner decisions](DECISIONS.md).
Approval covers only the pinned W19N23 design. Safe Mode stays simulation-only. Remote activity and unrelated destruction remain excluded.
