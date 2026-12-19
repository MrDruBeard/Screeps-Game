# Agent checklist · Screeps Game

## Start here

1. Read the Storyboard default branch in order — [checkpoint](https://github.com/MrDruBeard/Screeps-Storyboard/blob/HEAD/DEVELOPMENT_CHECKPOINT.md), [start guide](https://github.com/MrDruBeard/Screeps-Storyboard/blob/HEAD/AI_START_HERE.md), [owner decisions and packages](https://github.com/MrDruBeard/Screeps-Storyboard/blob/HEAD/SCREEPS_AI_DEVELOPMENT_HANDOVER.md). Resolve the actual default branch before writing.
2. Read the [canonical North Star](docs/DEVELOPMENT_NORTH_STAR.md), including constraints and latest notes. Identify the milestone, check current main SHA, [source and tests](README.md), open PRs and latest [telemetry](docs/TELEMETRY_BACKUPS.md). Reconcile discrepancies before editing.
3. State the assignment, evidence, scope and approval. Use direct GitHub tools. Request advanced development workflows only if GPT-6.3 is confirmed. Batch decisions into short multiple-choice questions and recommend an option.

## Work within scope

- Keep the live bot stable. Measure first, bound CPU and Memory, preserve [stored data](docs/MEMORY_MIGRATIONS.md) and never publish secrets or raw Memory. Separate observations, simulations and live behavior. Get explicit owner approval for gameplay changes and a scoped request for dashboard changes.
- Work on a feature branch. Add regression tests with implementation. Update the North Star on every change and merge with dated evidence, including local prototypes and publication status. Use the relevant game milestone or **Miscellaneous / Dashboard** for tooling and UI.
- Surface useful signals in the [dashboard](dashboard/README.md) within approved scope. Flag any outstanding UI work. Pages copies the canonical Markdown and sorts checklist states automatically. Keep one checklist.

## Validate, merge and hand off

1. Run `npm install` and `npm run validate` (Node 20). Open a PR. Poll every 30 seconds until required checks finish. Inspect failed job logs, fix on the branch and repeat on the new head. Merge only the validated SHA with required approvals and merge authorization.
2. Poll main validation and each triggered deployment every 30 seconds to completion. Inspect job steps. Check [Pages](.github/workflows/dashboard-pages.yml) and [bot upload](.github/workflows/deploy.yml) independently. Verify the [published site](https://mrdrubeard.github.io/Screeps-Game/) for Pages changes. For bot changes verify shard3 upload, 10 game ticks and an encrypted snapshot with advancing frame ticks. Repair failures safely via a new PR.
3. End every session, including blocked work, by replacing the Storyboard checkpoint on its default branch (aim under 100 lines). Lead with the exact next action, evidence and blockers. Include package, approvals, remaining work, branch/PR/SHA, tests, telemetry, CPU/Memory and deployment results. Record unfinished run links and next checks. If the write fails, disclose it and return the intended checkpoint.
