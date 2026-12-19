# SquishyAJ · Screeps Game

Autonomous colony code for shard3, bounded telemetry and the [SquishyAJ Observatory](https://mrdrubeard.github.io/Screeps-Game/). Aim for reliable energy delivery and sustainable growth. Measure outcomes before changing policy.

**Agents start with [AGENTS.md](AGENTS.md).** For the current assignment, use the [rolling checkpoint](https://github.com/MrDruBeard/Screeps-Storyboard/blob/HEAD/DEVELOPMENT_CHECKPOINT.md). For milestone status and dated evidence, use the [North Star](docs/DEVELOPMENT_NORTH_STAR.md).

## Find the right code

| Question | Start here | Verify with |
| --- | --- | --- |
| Did the loop run? | [Loop and heartbeat](src/main.js), [summary export](scripts/backup-telemetry.js) | [Resilience tests](tests/telemetryResilience.test.js) and [archive guide](docs/TELEMETRY_BACKUPS.md) |
| Why did a creep spawn? | [Spawner](src/spawner.js), [workforce priorities](docs/CONSTRUCTION_FIRST_WORKFORCE.md) | [Spawn tests](tests/spawner.test.js). [Demand estimates](src/workforceDemand.js) are advisory. |
| Where did energy go? | [Economy samples](src/economy.js), [activity](src/activity.js), [adaptive budget](docs/adaptive-upgrade-budget.md) | [Budget tests](tests/upgradeBudget.test.js). Stock changes alone cannot identify throughput. |
| Why was a road placed? | [Traffic audit](docs/TRAFFIC_INTELLIGENCE_AUDIT.md), [candidate rules](src/traffic.js) | [Traffic tests](tests/traffic.test.js). Tile visits alone cannot prove travel savings. |
| Will existing data survive? | [Migration guide](docs/MEMORY_MIGRATIONS.md), [migration runner](src/migrations.js) | [Migration tests](tests/migrations.test.js) |
| What appears on Pages? | [Preview instructions](dashboard/README.md), [packaging workflow](.github/workflows/dashboard-pages.yml) | [Map tests](tests/dashboard3d.test.js), [roadmap tests](tests/northStarDashboard.test.js) |

## Validate and release

Use Node 20 to match CI. From the repository root, run `npm install` then `npm run validate` (syntax checks and Node tests). Use `node --test tests/traffic.test.js` for a focused run while editing.

The [validation workflow](.github/workflows/validate.yml) runs on pushes and PRs. After merge, check the workflows selected by the changed paths. Only pushes to main or master changing top-level `src/*.js` modules trigger an automatic bot upload. Mixed changes with those modules still deploy. AGENTS.md, docs, tests, tools, workflow files, dependencies and dashboard assets alone skip it. North Star edits still publish Pages. Manual bot deployment remains available. The [bot workflow](.github/workflows/deploy.yml) uploads code and takes a post-upload snapshot. Pages publishes the dashboard and roadmap separately. Scheduled [backups](.github/workflows/telemetry-backup.yml) write to [telemetry-data](https://github.com/MrDruBeard/Screeps-Game/tree/telemetry-data/backups). Keep raw Memory, keys and tokens private.
