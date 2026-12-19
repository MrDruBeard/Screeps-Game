# Performance evidence
Historical baselines and observation windows: [archive](archive/2026-12-19-north-star.md). Use [telemetry guide](TELEMETRY_BACKUPS.md). Record room, tick range, baseline, comparison, sample size, CPU/Memory, confounders and outcome. Separate simulation, proxy and measured live effect. No fresh live measurements in this migration.

- 2026-12-19 #151: main validation, Pages and backup passed. Published latest digest 400 bytes vs matching summary 2,211,740 bytes (99.982% smaller); backup 50512825005, tick 84967814. Retrieval payload only, not billed tokens. Code-index and preflight timing benchmarks pending.

- #153: published index 4547 characters, 22 source modules totaling 137192 bytes; approximately 96.69% smaller for discovery. Main validation, Pages and backup passed. Four-module function/dependency sample: 1563 vs 64377 characters (97.57% smaller). Not end-to-end timing or billed credits.

### W19N23 delivery demand, 2026-12-19

Archive 77916df5fd66f5825f25a58cc0638a2369bd922d, shard3, ten summaries through 20:20:17 UTC. [Readiness comparison](GAMEPLAY_READINESS.md) retained eight disjoint 200-tick windows spanning 84968143–84971043 with gaps. Two captures repeated samples. Loaded haulers lacked a target in 2,255 of 3,202 observations (70.4%). Source containers were full at seven endpoints. Drops rose from 9,176 to 12,815 overall, with an intervening decline. RCL3 controller progress rose from 18,237 to 29,612. The latest 250 performance samples averaged 6.21 CPU, minimum bucket 10,000 and peak Memory 1,111,297 bytes.

The two intervals ending 84970643 and 84970843 were saturated but a modeled 200-energy upgrader would leave 600 of 800, 40 below the road reserve. The final interval was not continuously saturated. Only two complete journeys in the latest summary and unknown measured carry need limit inference. Investigate delivery demand before changing hauling. No gameplay trial authorized.

Three selected windows ending 84969143, 84970443 and 84970843 had zero free delivery capacity at the endpoint and no recorded refill overlap. Loaded waiting was 1,025/1,200 (85.4%) in this subset. Target selection also depends on paths and claims. The final window included miner refill 84970908–84970942, followed by another at 84971059–84971086 after the sample. Recheck fresh windows after turnover.

2026-12-19 22:06 UTC · shard3 W19N23 · archive 145545289530ce55adf6c045a3e4a6aa92beaa43. ai-readiness 10 captures, none excluded. Last two world ticks 84972281 → 84972724, complete heartbeat and frame one tick behind each, no warnings/errors, modules and branch match. Latest 250 samples CPU average 6.30/20, bucket floor 10000, peak Memory 1111297 bytes. Disjoint [84972043,84972243) and [84972443,84972643) with 200-tick gap, second overlaps refill. Loaded 348/400 and 263/400, drops 13649 → 13495, both stores 4000/4000 with zero free delivery, RCL3 progress 32783 → 33556. Staffing 7 → 8 (builder added), latest no near replacement, downgrade 20000, one tower. Carry need unknown. Do not infer sustained surplus, combat readiness or expansion authority. Offline planning only.
