# Workforce architecture

Owner-approved target design (2026-12-20); not yet implemented. Inspired by [Overmind](https://github.com/bencbartlett/Overmind), not a copy of its implementation.

```mermaid
flowchart TD
 A["Colony intelligence: economy, demand, priorities, forecasts"] --> B["Workforce manager: staffing, body design, job allocation"]
 B --> C["Miners: dedicated production"]
 B --> D["Logistics: collection and delivery"]
 B --> E["Workers: construction, repair, upgrading"]
 B --> F["Maintenance: guaranteed repair coverage"]
 C -.-> A
 D -.-> A
 E -.-> A
 F -.-> A
```

## Responsibilities
- Intelligence observes income, reserves, workload, deadlines and actual outcomes; produces room priorities.
- Workforce manager owns demand, staffing, replacement timing, body selection and persistent job assignments. Roles execute jobs rather than independently competing for the same work.
- Miners specialize in production; logistics balances collection and direct delivery with worker self-collection.
- Workers prefer construction, with repair and upgrade fallback; guarantee two maintenance workers with flexible fallback and demand-based expansion.
- Assign separate defensive targets under one shared budget, prioritize emergency maintenance, grow HP continuously through adaptive milestones bounded by hitsMax. Allocate 10–40% of available surplus adaptively; preserve essential and combat reserves.
- Optimize bodies for workload, terrain, refill distance, spawn time and lifetime output. Scale staffing by measured demand rather than fixed counts alone.
- Keep jobs persistent with invalid-target and higher-priority overrides. Expand useful infrastructure continuously within available income and placement constraints.

## Feedback and validation
Measure actual energy delivered, work completed, HP growth, idle/travel time, replacement cost, productive output per energy and spawn tick, CPU and reserve health. Separate estimates, accepted intents and observed outcomes. Use bounded state and telemetry. Validate regressions, deployment and live outcomes per RUNBOOK.

## Implementation order
1. Shared demand and assignment interfaces.
2. Job-specific body generation and throughput scoring.
3. Parallel defensive repairs and shared adaptive investment.
4. Workload-based staffing and replacement.
5. Hybrid logistics and flexible worker execution.
6. Measure and refine.

During active development accept temporary workforce imbalance and replacement costs; avoid elaborate one-time migration systems. Preserve Memory, essential recovery capability and combat reserves. Defer extensive offline stability tuning and Midnight work. Existing validation gates remain in force. See [decisions](DECISIONS.md) and [checkpoint](../STATUS.md).
