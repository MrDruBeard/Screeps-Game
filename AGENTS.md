# Screeps development
Prefer GPT-6.3 Low as directed by the owner; GPT-6.2 is permitted for the explicitly approved session. Never switch or escalate without explicit direction. Work directly unless the owner requests delegation.

## Start
Use only Screeps-Game (MrDruBeard/Screeps-Game). Read STATUS.md and [resume](docs/START_CHAT.md). Verify GitHub main, PRs and checks. Compare changes since the STATUS evidence SHA before edits. Prefer authenticated GitHub tools if local access fails. Distinguish missing tools, authorization and outages. Keep startup near 1,500 tokens and retrieve only relevant sections.

Follow the [instruction hierarchy](docs/INSTRUCTION_HIERARCHY.md): latest owner direction, AGENTS, STATUS checkpoint, active decisions and architecture, roadmap, historical evidence. STATUS cannot override active approvals. Avoid legacy Storyboard.

## Work
- Assume Mermaid skill access; do not request or repeatedly report rendering access. Use the installed Mermaid Diagrams skill for substantial diagram creation or edits; see [skill access and diagram rules](docs/INSTRUCTION_HIERARCHY.md). Keep portable source in GitHub; no plugin dependency for routine work.
- Follow [overlapping development](docs/DEVELOPMENT_WORKFLOW.md): work on independent tasks during CI/upload, batch related edits into atomic commits when supported, check at natural task boundaries, never merge unvalidated revisions or overlapping stale branches.
- Follow the canonical [workforce architecture](docs/WORKFORCE_ARCHITECTURE.md) for gameplay changes. Centralize demand and assignments; avoid disconnected role policies. During active development accept temporary workforce imbalance and avoid elaborate one-time migrations. Midnight is deferred; retain essential recovery and validation safeguards.
- Measure first. Preserve Memory, CPU headroom, spawning and combat reserves. Never expose credentials or raw Memory. Keep live operation and backups running even during a development pause. A pause blocks gameplay edits and uploads.
- Continue routine approved gameplay, dashboard work, validated merges and uploads without reconfirmation. Remote mining and scouting development is authorized; stage live trials with readiness checks and scoped authorization. Require explicit scope for other strategic changes, claims, spending and irreversible work. Batch material choices with A–D options, trade-offs, recommendation and safe default. Record decisions once. Continue independent safe tasks.
- Use feature branches, small reversible changes and regression tests. Follow [RUNBOOK](docs/RUNBOOK.md) for validation, reviews, exact-head merges, deployment and recovery. Check [gameplay readiness](docs/GAMEPLAY_READINESS.md) for audits. Deployment policy C: require exact active branch/module readback after upload; do not block on ticks or backups. Monitor live behavior independently through Midnight when available and scheduled backups.
- Review native visuals for gameplay features; Midnight implementation and local review are deferred until the owner resumes them. Group relevant new visual choices for owner input. Preserve readability, configurable opacity, corner markers, outlines and edge bars. Support minimal, standard and detailed modes, default detailed under CPU safeguards. Test visibility and CPU gates. Prefer persistent native console controls. Publish only approved colony data.

## Finish
Update the canonical checklist and replace stale STATUS facts. Include Next, branch/PR/SHA, tests, deployment, dated evidence, blockers and pending decisions even when blocked. Return the checkpoint if writing fails.
