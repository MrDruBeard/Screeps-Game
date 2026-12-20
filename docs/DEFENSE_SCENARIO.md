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
