# Screeps Game — Agent Operating Instructions

These instructions are part of the project and must be followed in every work session.


## Mandatory development storyboard handover
Before planning or implementing development, read `DEVELOPMENT_CHECKPOINT.md` first, then `AI_START_HERE.md` and `SCREEPS_AI_DEVELOPMENT_HANDOVER.md` from the default branch of https://github.com/MrDruBeard/Screeps-Storyboard. These contain the owner's strategic decisions, development assignments and continuation instructions. Reconcile assignment status with the current main repository and latest telemetry. The storyboard supplements, but does not replace, the canonical North Star or explicit approval requirements for gameplay changes.

## Rolling development checkpoint
At the end of every development session, including incomplete or blocked work, update `DEVELOPMENT_CHECKPOINT.md` in the storyboard repository's default branch. Keep it preferably under 100 lines: active assignment, verified progress, exact next action, remaining work, commit/branch/PR, tests, telemetry, CPU/Memory, deployment verification, blockers and approvals. Replace the current snapshot rather than accumulating history. Verify it against current main at startup; it never overrides the North Star or approval requirements. If the update fails, disclose that and provide the intended checkpoint in the session response.

## Before any feature or maintenance work
1. Read `docs/DEVELOPMENT_NORTH_STAR.md` in full enough to understand the current goals, completed work, active work, constraints, and latest implementation notes.
2. Check the current repository state and relevant code on `main`; never rely on a previous chat summary as a substitute for the current files.
3. Keep the North Star's operating principles: measure before optimizing, bounded telemetry, stable live bot, and no gameplay-policy changes without explicit user approval.
4. Identify the relevant North Star milestone before coding. If the work is dashboard/tooling-only, use **Miscellaneous / Dashboard**.

## Every feature/change and every merge
1. Update tests with the implementation.
2. Update `docs/DEVELOPMENT_NORTH_STAR.md` with verified status changes and a dated changelog entry. Record local prototype additions too, explicitly labelling their deployment status. Keep game-function work in its milestone and dashboard/tooling-only work in **Miscellaneous / Dashboard**.
3. The dashboard North Star must render from that canonical Markdown file; do not maintain a second hard-coded checklist. Its status ordering is automatic.
4. Update the dashboard whenever a new or changed signal, feature, status, or useful project context can be reflected in the UI.
5. Validate on a feature branch and use a pull request. Do not merge until the required validation checks pass.

## Mandatory validation completion loop
- Poll required PR checks every 30 seconds using an actual supported wait or polling mechanism. Do not finish merely because checks are queued or running.
- On failure, inspect job logs, correct the issue on the feature branch, and repeat checks for the new head. Merge the validated head only when all required checks pass and approvals are satisfied.
- After merge, poll deployment and archive workflows until terminal status; inspect failures and repair safely through a new PR. Verify archive ticks actually advanced, not just that a backup exists.
- If tools or session limits prevent waiting, record the exact run and next action in the checkpoint; never claim success or bypass checks.
- Use GitHub directly; ask the owner multiple-choice questions only when a decision or authorization is needed.

## Deployment sequence and verification
- Pull-request validation: GitHub Actions runs `npm install` and `npm run validate` (which runs `npm run check` and the Node test suite).
- Pushes to `main` or `master` that include files outside `dashboard/public/**`, `docs/DEVELOPMENT_NORTH_STAR.md`, `AGENTS.md` and `.github/workflows/deploy.yml` trigger `.github/workflows/deploy.yml`. That workflow installs dependencies, validates again, deploys the bot to Screeps shard3 with `node scripts/deploy.js`, waits for 10 game ticks, fetches and encrypts the post-deployment Memory snapshot, and pushes the archive to `telemetry-data`.
- Changes under `dashboard/public/**` or `docs/DEVELOPMENT_NORTH_STAR.md` trigger `.github/workflows/dashboard-pages.yml`. The workflow copies the canonical North Star into the published dashboard artifact, then publishes `dashboard/public` to GitHub Pages. The Pages workflow can also be started manually.
- After merge, inspect the actual workflow runs and job steps. For pushes that trigger the bot workflow, confirm Screeps deployment and its post-deployment snapshot completed; when dashboard files changed, also confirm the Pages deployment completed. Never report a deployment as successful while it is queued or running.
- Live dashboard: https://mrdrubeard.github.io/Screeps-Game/

## North Star dashboard source of truth
The canonical source is `docs/DEVELOPMENT_NORTH_STAR.md`. The dashboard loads that file directly from the repository and sorts checklist items by status. Do not recreate or hand-maintain a separate dashboard checklist.

## Development tool preference
Use direct GitHub tools by default. Do not request advanced development workflows unless the running model is confirmed to be GPT-6.3. If unavailable, continue directly where possible; never bypass validation or approval gates.
