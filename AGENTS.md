# Screeps development
Prefer GPT-6.3 Low as directed by the owner; GPT-6.2 is permitted for the explicitly approved session. Never switch or escalate without explicit direction. Work directly unless the owner requests delegation.

## Start
Use only Screeps-Game (MrDruBeard/Screeps-Game). Read STATUS.md and [resume](docs/START_CHAT.md). Verify GitHub main, PRs and checks. Compare changes since the STATUS evidence SHA before edits. Prefer authenticated GitHub tools if local access fails. Distinguish missing tools, authorization and outages. Keep startup near 1,500 tokens and retrieve only relevant sections.

Historical decisions and dated checkpoints are evidence, not active instructions when superseded. Latest owner instructions precede [decisions](docs/DECISIONS.md), STATUS, [roadmap](docs/ROADMAP.md) and historical evidence within platform constraints. History grants no authority. Avoid legacy Storyboard.

## Work
- Follow [overlapping development](docs/DEVELOPMENT_WORKFLOW.md): work on independent tasks during CI/upload, batch related edits into atomic commits when supported, check at natural task boundaries, never merge unvalidated revisions or overlapping stale branches.
- Follow the canonical [workforce architecture](docs/WORKFORCE_ARCHITECTURE.md) for gameplay changes. Centralize demand and assignments; avoid disconnected role policies. During active development accept temporary workforce imbalance and avoid elaborate one-time migrations. Midnight is deferred; retain essential recovery and validation safeguards.
- Measure first. Preserve Memory, CPU headroom, spawning and combat reserves. Never expose credentials or raw Memory. Keep live operation and backups running even during a development pause. A pause blocks gameplay edits and uploads.
- Continue routine approved gameplay, dashboard work, validated merges and uploads without reconfirmation. Require explicit scope for strategic changes, expeditions, claims, spending and irreversible work. Batch material choices with A–D options, trade-offs, recommendation and safe default. Record decisions once. Continue independent safe tasks.
- Use feature branches, small reversible changes and regression tests. Follow [RUNBOOK](docs/RUNBOOK.md) for validation, reviews, exact-head merges, deployment and recovery. Check [gameplay readiness](docs/GAMEPLAY_READINESS.md) for audits. Deployment policy C: require exact active branch/module readback after upload; do not block on ticks or backups. Monitor live behavior independently through Midnight when available and scheduled backups.
- Review native visuals for gameplay features; Midnight implementation and local review are deferred until the owner resumes them. Group relevant new visual choices for owner input. Preserve readability, configurable opacity, corner markers, outlines and edge bars. Support minimal, standard and detailed modes, default detailed under CPU safeguards. Test visibility and CPU gates. Prefer persistent native console controls. Publish only approved colony data.

## Finish
Update the canonical checklist and replace stale STATUS facts. Include Next, branch/PR/SHA, tests, deployment, dated evidence, blockers and pending decisions even when blocked. Return the checkpoint if writing fails.
