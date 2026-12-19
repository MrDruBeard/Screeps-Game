# Screeps agent instructions

Read this file and [STATUS.md](STATUS.md) first. Check main SHA and open PRs; reconcile stale status before edits. Read only relevant sections of the linked records. Latest explicit owner instructions take precedence over project rules, then standing decisions, current status, roadmap and historical evidence, subject to platform constraints. Never infer new approval from history.

## Work cycle
- Select the next scoped task from STATUS and the [roadmap](docs/ROADMAP.md). Measure first; keep CPU and Memory bounded; preserve stored data and live stability. Prefer adaptive, reversible, tested changes.
- Routine work within standing approval may proceed unattended. Gameplay changes require explicit scoped owner approval; dashboard work requires scoped authorization. Never extend an expedition, claim or spending approval by inference.
- When input matters, batch independent questions with A–D options, recommended choice, trade-offs and safe default. Record answers in DECISIONS; do not ask again unless circumstances materially change. If unattended, continue independent reversible work; defer unapproved activation.
- Work on a feature branch; add regression tests. Update relevant records once, link evidence instead of copying it. Keep the canonical roadmap checklist current for dashboard publication.
- Follow [RUNBOOK](docs/RUNBOOK.md) for validation, merge authorization, deployment and recovery. Never claim live verification from a merge alone.

## Context and handoff
Target startup under 3,000 tokens; avoid full logs, raw telemetry, repeated code and archive reads. Use targeted search and compact summaries. Keep STATUS under 800 tokens; replace stale facts rather than append. End every session, including blocked work, with next action, branch/PR/SHA, tests, deployment state, timestamped evidence, blockers and pending approvals. Replace the Storyboard checkpoint on its actual default branch (under 100 lines); link authoritative records rather than duplicate them. If writing fails, disclose and return the checkpoint. Read Storyboard start guide or handover only when relevant or when checkpoint conflicts.

Reference: [North Star](docs/NORTH_STAR.md), [decisions](docs/DECISIONS.md), [changelog](docs/CHANGELOG.md), [performance](docs/PERFORMANCE.md), [architecture](docs/ARCHITECTURE.md). Never expose secrets, raw Memory or keys. Use direct GitHub tools; request advanced development workflows only if GPT-6.3 is confirmed.
