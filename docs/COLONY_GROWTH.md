# Colony growth prototype

Release candidate. Owner authorized deployment after validation. Test stages in order. Inspect the home room's Memory before enabling another stage. The first release should cover defense alone.

## Owner choices
1A, 2C, 3A, 4B, 5D, 6C, 7B, 8B, 9C, 10A. Defend owned territory against all foreign creeps. Limit retaliation to local engagements. Maintain self-sufficient colonies before developing specializations. Build broad gameplay coverage before optimizing. Specializations and cross-room retaliation are future work.

## 1. Automated defense
Active towers prioritize healers, ranged attackers, melee attackers, then WORK or CLAIM intruders and finally all remaining foreign creeps, including scouts. Without those threats they heal the most injured friendly creep by health fraction. With no hostile or patient, a full spawn pool and at least 80% tower energy left after firing, one tower can repair a container or owned spawn below 20% health. Civilians within two tiles of melee or four of ranged attackers attempt a room-local escape. Existing defender, spawn emergency and Safe Mode logic is unchanged. The defense code runs on upload. W19N23 enables its first tower by default. Other rooms require `buildTower` set to true. Setting it to false stops further placements and preserves existing sites.

## 2. Exploration
The home room's `expedition` is one order, with `mode` set to `scout` and `target` set to the name of one adjacent room. For a second exit, provide the adjacent intermediate room in `via` and its neighbor in `target`. The scout records the observation tick, source IDs, controller status and danger in `neighbors[target]`. The scout returns for recycling. No automatic progression to mining.

## 3. Base planning
Inspect `planner.core` in room memory. The preview selects accessible plain tiles near the spawn for the first tower, storage and link. Extensions skip these proposed positions. The planner avoids traffic tiles with at least ten decayed hits. Storage and links are preview only. Roads can still change the preview. No demolition. The search checks access to each candidate separately, with at most eight path searches per planner pass. It does not verify the final combined layout.

## 4. Remote mining
A standing adjacent-room order with mode `mine` sends a ranged guard first, then a worker to harvest and return its own load. The guard engages locally and the worker withdraws under attack. Normal retirement permits replacements. Early losses can pause the order. It needs a recent safe observation within 1,500 ticks, an unoccupied room with sources and a controller, a full home spawn pool and a staffed home queue. Each guard costs 250 or 400 energy and each worker costs 500. The order permits recurring spending until cancelled or paused. The `returned` field counts observed cargo decreases after accepted deliveries. It is a proxy for gross deliveries. Assess net return and travel losses before repeating. No remote construction or reservation.

## 5. Colony expansion
After successful scouting, `settlementCandidate` suggests a recently observed safe adjacent room by source count, exit exposure, connectivity, recent danger and recency. This is a preliminary suggestion only. Get owner approval before setting `approvedRoom` to the exact target. A separate `settle` order requires that match and proposed spawn tile `x` and `y`. The claimer needs spare GCL and at least 1,000 home capacity to preserve the 35% floor. It checks obvious terrain and occupancy conflicts before claiming. A claim changes ownership and cancelling an order does not undo it. A successful claim allows successive pioneers to harvest, protect the controller and build the spawn. Up to six total expedition launches per order, including the claimer. After construction the normal room loop takes over. Site placement can still fail and ownership may require manual support. Check GCL, access, site and route in a private test world before any live settlement.

## Stop and review
Delete the home expedition order to recall a surviving worker. Inspect `launched`, `launches`, `paused` and `finished`. Replace the whole order for a new mission. Scout and settlement orders retain launch records after unexpected loss. A mine order can renew its crew. Lost visibility alone cannot prove safety. A blocked route can consume a worker lifetime. Simulation fixtures cover decisions, not live pathing, CPU cost, economics or long-term survival. A live pilot needs a named room, stable home evidence and owner approval.

## Round 2 decisions and limits

Owner choices 1C, 2B, 3C, 4C, 5A, 6D, 7D, 8D, 9C, 10D. All foreign creeps count as hostile. Defenders engage within owned rooms and assigned outposts. Scouts avoid occupied territory. No pursuit into other rooms.

- A second ranged part responds to multiple enemies, ranged units or healers observed within 3,000 ticks. One backup may launch per 1,500 ticks during a visible intrusion. After early crew loss, wait 150 ticks and allow one recovery survey per order. Reopen only after observing a safe, unoccupied controller room with sources. Further losses require review.
- Settlement suggestions favor up to two sources, defensibility and connectivity estimated from exit count, and low observed risk. A recently occupied adjacent room flags possible territorial pressure. This is a heuristic and does not establish an invasion or predict its timing.
- Every 500 ticks with sufficient CPU bucket, preview a rampart ring around the first spawn and shields for critical structures. Natural walls substitute for ring tiles. Connectivity, buildability, upkeep and actual placement remain pending.
- Memory.empire.totals aggregates storage and terminal stock across owned rooms. The owner wants shared resources, labor and defense. Transfers and cross-colony dispatch remain pending. A private inventory is the first step.
- Compare the latest energy average with seven prior volume-weighted trading days. A 15% move prompts a price review only. No live orders or fees are evaluated. No trades execute.
- Command Centre shows colony cards and aggregate regional indicators. The full regional map, predictions beyond border pressure and management controls remain pending. No private order data is added to the public summary.

## Round 3
C C D D C D C D D D. Target demand-based mineral stocks and labs, balanced factory production, generated colony identities with overrides, advisory learning, a unified timeline, proportional emergency coordination, owner-only controls, economic and military power planning and sustainable expansion without a fixed cap. These are roadmap decisions. Public notes use only the verified owner’s public GitHub gist. Notes are inert. The public dashboard has no game write endpoint.

## W19N23 surplus support

With confirmed surplus, full spawn pool and at least 3,000 downgrade ticks, loaded haulers without a structure destination may top up adjacent working builders during construction. One accepted transfer per builder per tick, no pursuit. A full tower may spend one shot every 25 ticks on the weakest road at or below 20% health with at least five traffic hits and movement within 500 ticks. Attack, healing and emergency infrastructure repairs remain first. Setting room Memory surplusSupport to false disables both additions. No new spawn or site requests.
