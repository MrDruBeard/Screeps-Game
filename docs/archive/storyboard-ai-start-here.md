# Resume a development session

1. Read the [checkpoint](DEVELOPMENT_CHECKPOINT.md) first. Identify the exact next action, what is approved and what remains unknown.
2. Read the complete [owner-approved strategy](SCREEPS_AI_DEVELOPMENT_HANDOVER.md). Use the navigation below to return to the relevant requirements.
3. Read [AGENTS.md](https://github.com/MrDruBeard/Screeps-Game/blob/main/AGENTS.md) and the [North Star](https://github.com/MrDruBeard/Screeps-Game/blob/main/docs/DEVELOPMENT_NORTH_STAR.md). Compare the checkpoint with current main, open PRs, code, tests, dashboard and [latest summaries](https://github.com/MrDruBeard/Screeps-Game/tree/telemetry-data/backups). Report the verified starting state before implementing.

## Find the decision

| Strategy sections | Use them for |
| --- | --- |
| 1–3 | Mission, 20 owner decisions and the historical baseline |
| 4–6 | Architecture, chapter exit gates and all 17 assignments with dependencies and tests |
| 7–10 | Measurement, roles, dashboard scope and decision records |
| 11–14 | Release gates, session order, handoff fields and unresolved approvals |

Favor sustainable autonomous growth and efficient energy use. Give worthwhile infrastructure a slight preference when allocating surplus. Strategic preferences leave thresholds and activation decisions open.

## Initial sequence

| Package | Evidence needed before moving on |
| --- | --- |
| P01 · Audit | Separate duplicate or missing observations from fresh frames. Establish coverage and uncertainty. |
| P02 · Energy flow | Track per-source flows with confidence labels. Distinguish estimates from measured changes. |
| P03 · Idle diagnosis | Separate stationary work, missing demand and movement failures. |
| P05 · Forecast | Use P02 and P03 to compare predicted workforce needs with outcomes. |
| P07 · Reservations | Simulate competing haulers and expiring claims without changing intents. |

Use the checkpoint to resume the current package. The table gives the initial order. Section 6 defines dependencies, including where P04 improves estimates. Finish one scoped package at a time and reuse existing systems.

## Approval and handoff

R means read-only analysis. S means shadow reporting with unchanged game intents. A requires explicit owner approval before activation. Obtain scope for implementation and dashboard changes separately. Batch open decisions into short multiple-choice questions with a recommendation.

Follow the Game release checklist. Replace the default-branch checkpoint even for partial work. Lead with the next action, evidence and blockers. Use section 13 for remaining fields, distinguish local, merged, deployed and measured results, and mark unknowns explicitly.
