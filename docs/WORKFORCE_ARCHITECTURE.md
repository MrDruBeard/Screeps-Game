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


## Approved empire architecture
```mermaid
flowchart TD
 A[Empire Intelligence] --> B[Strategic Objectives]
 B --> C[Room Manager]
 B --> D[Future Room Managers]
 C --> E[Economy Manager]
 C --> F[Workforce Manager]
 C --> G[Infrastructure Manager]
 C --> H[Security Manager]
 A --> I[Exploration Manager]
 I --> J[Room Intelligence]
 J --> A
 E --> K[Performance Feedback]
 F --> K
 G --> K
 H --> K
 K --> A
```

## Role hierarchy and logistics
```mermaid
flowchart TD
 A[Workforce Manager] --> B[Production]
 A --> C[Logistics]
 A --> D[Workforce]
 A --> E[Maintenance]
 A --> F[Security]
 A --> G[Exploration]
 A --> H[Emergency]
 B --> I[Miner]
 C --> J[Local Hauler]
 C --> K[Long-distance Hauler]
 C -.-> L[Distribution Hauler]
 C -.-> M[Specialized Transporter]
 D --> N[Worker]
 D --> O[Conditional Upgrader]
 E --> P[Maintenance Worker]
 F --> Q[Defender and future specialists]
 G --> R[Scout]
 H --> S[Recovery Worker]
```
Two initial adaptive hauling types; distribution and specialized resource transportation only when justified by demand. Workers build and perform general repairs, with upgrading fallback. Dedicated maintenance prioritizes upkeep and assists construction when idle; retain two guaranteed maintenance workers. Dedicated upgraders only when justified. Scouts use low-cost MOVE bodies; security body selection remains game-role-specific.

## Body generation
```mermaid
flowchart TD
 A[Job demand] --> B[Evaluate requirements]
 C[Terrain and distance] --> B
 D[Available energy] --> B
 E[Workload] --> B
 B --> F[Generate candidate bodies]
 F --> G[Compare lifetime productivity]
 G --> H[Check reserves]
 H --> I[Select and spawn]
 I --> J[Measure performance]
 J --> A
```
Generate job-specific bodies; cache and invalidate on changed conditions. Compare lifetime output, energy and spawn time, rather than maximum size.

## Reassignment
```mermaid
flowchart TD
 A[Review assignment] --> B{Job still needed?}
 B -->|No| E[Evaluate available jobs]
 B -->|Yes| C{Higher priority demand?}
 C -->|No| D[Continue job]
 C -->|Yes| E
 E --> F[Body suitability]
 F --> G[Lifetime benefit]
 G --> H{Worth switching?}
 H -->|Yes| I[Reassign]
 H -->|No| J[Retain valid job or find alternative]
```
Hybrid event-driven and periodic review; include travel, remaining lifespan, urgency and productivity. Predict staffing and replacement demand. Preserve essential coverage.

## Expansion progression
```mermaid
flowchart TD
 A[Optimize home colony] --> B[Adaptive workforce]
 B --> C[Specialized logistics]
 C --> D[Scouting]
 D --> E[Room intelligence]
 E --> F[Remote profitability]
 F --> G{Viable?}
 G -->|No| E
 G -->|Yes| H[Limited trial]
 H --> I[Measure performance]
 I --> J{Sustainable?}
 J -->|Yes| K[Gradual expansion]
 J -->|No| L[Reassess operations]
```
Persistent room intelligence includes freshness and confidence. Rank remote opportunities by net lifetime profit; infrastructure by ROI. Suspend and reassess unprofitable operations. Remote development permitted; staged live readiness and scoped authorization required.

## Approved dependency-based roadmap
This supersedes the earlier implementation order above.
1. Empire intelligence, autonomous room management and shared demand/assignment interfaces.
2. Dynamic specialized body generation.
3. Four-subtype logistics architecture.
4. Worker consolidation and dedicated maintenance; retain approved shared repair investment.
5. Intelligent reassignment.
6. Predictive staffing and replacement.
7. Adaptive scouting and persistent room intelligence.
8. Remote mining profitability analysis.
9. Controlled remote mining trials.
10. Sustainable multi-room expansion.

Continuous experimental optimization across all phases; adaptive objectives across multiple generations. Proposed safeguards: bounded experiments, baseline comparisons, rollback and protected essential operations. See DECISIONS.md for all twenty approved choices.
