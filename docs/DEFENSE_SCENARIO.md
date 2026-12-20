# Defense sensitivity check

Owner #213 choices, offline only. Use a sanitized W19N23 summary layout.
Run from repository root with the summary path as the argument.

```sh
node -e 'const l=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).rooms.find(r=>r.room==="W19N23").layout; console.log(require("./scripts/defense-scenario").compare(l,{minimumHits:10000,damagePerTick:300,surplus:12000,exposed:["47,22","2,30"]}))' summary.json
```

At 6aff63e tick 84977543, 38 walls, two private gates and 20 plain roads
(6,000 energy) were common to both options. Illustrative inputs above are
not measured reserves, observed damage or approved targets. Surplus is
cumulative discretionary energy after other commitments.

| Model | Initial energy including roads | Decay energy / 100 ticks | Extra energy per gate | Weakest outer ticks | Extra ticks at one core target |
| --- | ---: | ---: | ---: | ---: | ---: |
| Edge only | 10040 | 6 | 980 | 34 | 0 |
| Spawn and tower covered | 10242 | 12 | 879 | 34 | 34 |

At 10,040 available only the edge plan reaches the floor. Model all
segments at minimum before dividing remaining whole repair energy among
designated exposed tiles. Extra gate repair cannot improve a weaker wall.
Compare at 100 and 600 damage per tick for 100 and 17 ticks respectively
on a 10,000-hit segment. Delay assumes constant damage to one target,
without concurrent repairs, decay during attack, travel, healing or tower
fire. Do not add the two core delays together. No controller cap, construction
timing, ownership or staged removal feasibility is certified. Check caps
before interpreting hypothetical allocations.

The response helper tests the existing 80% floor as a scenario. With
1,000 capacity an urgent quiet repair at 810 leaves 800. At 809 it is
denied. Archive tower stock is unknown. The helper assumes other eligibility
checks upstream. Only a confirmed breach plus essential threat flags a
simulated safe mode response. No activation availability is inferred.
See [defense mechanics and holds](PERIMETER.md).


## Historical staged replay and live overlay (#215)

Use replay(layout, inputs) from scripts/defense-replay.js with the same
inputs as compare above. At tick 84977543 the defender began at (26,18).
The test removes only the four legacy road conflicts (44,20), (6,27),
(5,28), (45,21) in archive order, assumes roads, adds two private gates
and tests all 38 wall additions individually. In all 46 states nine workers
and both route endpoints stayed connected. The other 141 walls stayed put.
Minimum defender steps east/west fell from 22/26 to 21/24. These are
eight-way movement lower bounds without fatigue, dynamic traffic, combat
or spawn delays. At 300 sustained damage per tick and 10k hits, the slower
route leaves only 10 ticks of theoretical margin before a 34-tick breach.

The hostile terrain flood reaches the core in 45 states including the
original layout. Only the final wall closes it. Do not infer safe demolition.
Verify alternate approaches, repair access, hostile ranged reach, ownership
and actual worker throughput before activation. An interim core shield
was evaluated before the owner authorized live construction.

Illustrative cumulative costs at a 10k floor are 202 for two core ramparts,
6,000 for roads, 202 for gates and 3,838 for walls. Total 10,242 excludes
travel, ongoing decay, removal and labor delays. Tick 84977543 had 10,616
dropped energy and 550/800 spawn reserves. Drops are perishable and not
dedicated surplus. Affordability remains unproven.

The shard3 W19N23 RoomVisual now uses replay.preview pinned to cleared tick 84978194.
Regenerate after plan changes. Orange outlines are walls, cyan outlines
private ramparts, purple dots roads and red rings legacy road conflicts.
Live core plans and sampled approved roads supplement the preview. White
plus signs indicate construction sites. Traffic collection continues.

## Completed cleanup (#217–218)

Owner subsequently authorized removal of all 145 legacy walls. The earlier four-conflict replay is historical. Layout 84978194 confirms zero legacy walls. Replaying this cleared room kept all seven workers connected and both exits reachable by friendly units. The existing room is open. Only the simulated final barrier closed hostile access. The subsequent authorization is recorded below.

## Live rollout · 2026-12-20 UTC
Owner approval supersedes earlier construction holds for this footprint only. Pinned layout 84978194 matches the cleared replay. Check full friendly graph before placement. Only build with surplus, 80% spawn and tower reserves, no hostiles and no existing sites. Stabilize to 7,500 HP between placements. Aim for 10k in surplus or danger, maintain 3k during constrained periods. After full coverage reinforce gates and shields to 10k per controller level, walls at least 20 tiles from the tower to 6k per level and segments within four tiles of a hostile to 20k per level, capped by actual maximum hits. Dashboard estimates use a fixed 10k comparison floor. Coverage counts built segments, not proof of closure.
