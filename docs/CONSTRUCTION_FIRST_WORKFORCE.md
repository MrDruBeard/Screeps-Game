# Construction-first workforce and controller energy policy

## Controller upgrading budget

- Controller upgrade actions share a single per-room, per-tick energy budget.
- The budget is 10% of estimated natural source regeneration: 3,000 energy per source every 300 ticks (10 energy per source per tick).
- A two-source room therefore has a 2-energy-per-tick controller-upgrade budget; a one-source room has 1.
- The cap is enforced across upgraders, builders without active sites, and harvesters that would otherwise fall back to upgrading.
- Only successful `upgradeController` calls count as energy spent. Out-of-range attempts move toward the controller without consuming the budget.
- Upgrader creeps use one WORK part so each can consume one energy per tick and the shared cap remains enforceable.
- This is an estimate based on natural source regeneration, not a direct measurement of actual energy harvested or imported. Telemetry reports the source count, estimated income, budget and most recent spend.

## Workforce priorities

1. Emergency defence and energy-delivery recovery retain their existing priority.
2. Harvesters remain the initial energy pipeline until source containers are complete.
3. After containers are established, missing source miners and hauler capacity are filled first.
4. Builders are then filled before additional controller upgraders.
5. Builder target is 2 when 1–4 construction sites are pending and 3 when 5 or more are pending.
6. Upgrader target is capped at 2, or the number of sources if lower.

New creep bodies are sized to current available spawn energy rather than waiting for full room capacity, allowing smaller miners, haulers and builders to enter service sooner. The policy does not starve the miner/hauler pipeline to create more builders. Construction throughput is increased after core energy delivery is covered.

## Measurement

- Traffic decision overlay tiles are archived with the 500-tick candidate snapshot.
- Dashboard overlay states: approved, candidate, emerging, waiting for planned infrastructure, disconnected, blocked, pending road site, and completed road.
- Workforce telemetry includes controller upgrade energy budget and last-tick spend.
- Compare construction-site completion and creep role counts before/after deployment; the dashboard data is archived and may lag live state.
