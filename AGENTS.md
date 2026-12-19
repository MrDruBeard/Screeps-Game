# Screeps agent instructions

Read this file and [STATUS.md](STATUS.md) first. Check main SHA and open PRs; reconcile stale status before edits. Treat STATUS evidence SHA as a verified baseline, not necessarily current HEAD; compare intervening files and validation before deciding whether evidence remains applicable. Never treat successful CI as live verification. Read only relevant sections of the linked records. Latest explicit owner instructions take precedence over project rules, then standing decisions, current status, roadmap and historical evidence, subject to platform constraints. Never infer new approval from history.

## Work cycle
- Select the next scoped task from STATUS and the [roadmap](docs/ROADMAP.md). Measure first; keep CPU and Memory bounded; preserve stored data and live stability. Prefer adaptive, reversible, tested changes.
- Routine work within standing approval may proceed unattended. Gameplay changes require explicit scoped owner approval; dashboard work requires scoped authorization. Never extend an expedition, claim or spending approval by inference.
- When input matters, including uncertain trade-offs between valid options, batch independent questions with A–D options, recommended choice, trade-offs and safe default. Record answers in DECISIONS; do not ask again unless circumstances materially change. If unattended, continue independent reversible work; defer unapproved activation.
- Work on a feature branch; add regression tests. Update relevant records once, link evidence instead of copying it. Keep the canonical roadmap checklist current for dashboard publication.
- Follow [RUNBOOK](docs/RUNBOOK.md) for validation, merge authorization, deployment and recovery. Never claim live verification from a merge alone.

## Context and handoff
Use [selective delegation](docs/AI_EFFICIENCY.md#selective-delegation) and balanced context budgets: startup 1,500 tokens, selective retrieval, compact reports. STATUS is authoritative; replace stale facts, not append. End every session, including blocked work, with next action, branch/PR/SHA, tests, deployment state, timestamped evidence, blockers and pending approvals. Use only Screeps-Game for active development, checkpoints and decisions. Do not retrieve or update legacy Storyboard; historical material is local in docs/archive. Gameplay development pause means no gameplay changes or uploads, not stopping the deployed bot or scheduled telemetry. Keep live operation and backups running during AI efficiency work. If writing fails, disclose and return the checkpoint. Consult archived strategy only for relevant historical decisions; it does not supersede current approvals.

Reference: [North Star](docs/NORTH_STAR.md), [decisions](docs/DECISIONS.md), [changelog](docs/CHANGELOG.md), [performance](docs/PERFORMANCE.md), [architecture](docs/ARCHITECTURE.md). Never expose secrets, raw Memory or keys. Use available direct GitHub tools; escalate capability only when needed.
