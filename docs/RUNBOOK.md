# Operational runbook
## Screeps API reference

- For game code use the [World API](https://docs.screeps.com/api/) and [CPU limits](https://docs.screeps.com/cpu-limit.html). Keep HTTP requests outside the game loop.
- For external tools read [authentication and endpoint limitations](https://docs.screeps.com/auth-tokens.html). The client HTTP API is undocumented and can change. Use the existing GitHub Actions secrets only. Never request tokens in chat or expose headers, source responses, raw Memory or encryption keys.
- Use [the collector](../scripts/backup-telemetry.js) for read-only checks against https://screeps.com/api. GET `/game/time?shard=shard3` reads the clock. Authenticated GET `/user/memory?shard=shard3` supplies the encrypted backup input. Authenticated GET `/user/code?branch=%24activeWorld` checks the active World branch. Use X-Token and retain only the comparison status. Treat unavailable evidence as unknown.
- Compare against [the uploader](../scripts/deploy.js) target (`SCREEPS_BRANCH` or `default`). Never switch branches to diagnose a mismatch. Standing authorization covers validated routine roadmap-aligned bot deployments. Only authorized bot deployments call `api.code.set`. Only top-level `src/*.js` changes automatically trigger uploads. Use the [backup guide](TELEMETRY_BACKUPS.md) for verification.

- Keep Screeps' built-in repository sync off for this repository. GitHub Actions is the sole publisher. Root files in the editor or a blank main warrant checking for another publisher. Verify both branch and module contents before assuming successful execution.


## Validate, merge and hand off

On the owner's lab computer run the local environment check and a relevant isolated Steam scenario for gameplay changes before deployment. Use the project-local screeps-lab guide. Compare the same fixture and duration on both revisions. Check gameplay outcomes separately from runtime success. Reconstructed Memory, timing and adjacent terrain limit fidelity. Never use production credentials, the installed save or the live server for a simulation. Documentation-only changes need no game simulation. When Steam or the owner lab is unavailable, owner authorizes fallback: use full CI, targeted synthetic scenarios and baseline comparisons where feasible, archived telemetry, small reversible releases, exact deployment readback and post-release monitoring. Record unavailable simulation and residual risk explicitly; do not claim engine validation. Retain all other approval and safety gates.

1. Run `npm install` and `npm run validate` (Node 20). Open a PR. Check required workflows in batches; use native wait if available, otherwise back off 30/60/120 seconds (cap 120). Follow [overlapping development](DEVELOPMENT_WORKFLOW.md); do independent work between checks. PR validation is mandatory; deployment may reuse exact validated PR tree evidence, otherwise run full validation. Main validation remains a separate nonblocking check. Inspect failed job logs, fix on the branch and repeat on the new head. Merge only the validated SHA with required approvals and merge authorization.
2. Apply the same batched backoff to main validation and triggered deployments; record pending runs if session ends. Inspect job steps. Check [Pages](../.github/workflows/dashboard-pages.yml) and [bot upload](../.github/workflows/deploy.yml) independently. Verify the [published site](https://mrdrubeard.github.io/Screeps-Game/) for Pages changes. For bot changes require successful upload and exact active World branch/module readback. Do not wait for game ticks or encrypted snapshots. Midnight (when available) and scheduled backups monitor execution independently; record runtime health as pending or unknown until observed. Repair failures safely via a new PR.
3. Follow the single checkpoint procedure in [AGENTS](../AGENTS.md). Documentation-only changes must not touch src/*.js or manually dispatch upload.

## W19N23 defensive diagnostics

Use `visuals.status()`, `visuals.full()`, `visuals.standard()`, `visuals.simple()`, `visuals.off()`, `visuals.opacity(0.45)` or `visuals.overlay('defense', 0.5)` in the native console. Settings persist until changed or restored with `visuals.reset()`. Low CPU headroom can suppress drawing. Command Centre settings remain deferred.

Default opacity is 95% unless overridden. Walls and ramparts show only a bar, thicker for the active target. The HP bar shows progress to the active goal or normal band. The balance credits 10% of positive consecutive eligible room stock changes up to a provisional 100 energy. It counts local owned stores, containers, carried and dropped energy. This proxy can include imports and salvage. Missing perimeter jobs, threats or failed economic gates clear credit and pause discretionary work. Emergencies bypass credit while tower combat and healing retain priority. Spent counts accepted defensive repair intents this tick, including emergencies, without confirming the resulting HP.

## Surplus construction monitoring

On shard3 W19N23, one extra adjacent road may enter an empty queue after two surplus reviews 100–199 ticks apart with new movement. Trial thresholds are six weighted hits, 0.08% share and score 160. Require full spawn energy, forecast accessible energy at least 2,000, current enabled defensive budget and no emergency objective. Ordinary approved roads retain priority. Compare road completions and subsequent use before tuning.

With no construction, loaded builders can claim an affordable unassigned defensive target, then fall back to budgeted upgrading when no repair is available. Compare successive archive summary rooms[].defense discretionaryTotal and emergencyTotal values for accepted energy intents. Missing or decreasing totals indicate an unavailable baseline. These totals exclude construction and do not confirm actual HP gains.

## W19N23 infrastructure

On shard3 the home planner counts structures and sites and refreshes on level changes or every 25 ticks. Memory.rooms.W19N23.planner.core contains unlocked backlog and the next controller level only. Adaptive roads skip these tiles. Position preferences are storage (28,18), hub link (29,17), terminal (29,18), west tower (7,25), east tower (42,21), then overlapping coverage. Blocked anchors can shift locally. No demolition. The plan covers building placement only. Link energy routing and terminal trading are separate work.

Require enabled surplus, full spawn energy, defense and CPU headroom. Stage up to three placements per review within the room cap, with service and gate access checked for new obstacles. Shields expand one site at a time over owned infrastructure, critical first. New shields join the shared emergency and repair policy. Storage gets the first available builder after containers. A second builder can take an extension.

Native plans show next-level outlines. Use visuals.overlay('plans', false) to hide them. Command Centre → Perimeter shows the archived plan tick or an estimate and a level selector. RCL projections are illustrative beyond the next unlock. Compare the latest archive infrastructure.footprints and active sites when geometry changes.

For defense budget reviews, subtract consecutive summary defense counters. Divide disabledTicks by observedTicks using deltas over the same interval. cappedCredit measures credit discarded above 100 and clearedCredit measures remaining credit erased when eligibility ends. Both are accounting values in energy units. Skip missing or decreasing counters and intervals without observations.

## Native road proposals
Use `visuals.full()` for cyan squares on essential gaps, green rings on traffic-approved tiles and amber dots on candidates. M marks mining access, C controller, ST storage and E extension. The first visible gap per route carries the label. A plus marks an actual construction site. Shared gaps appear once. Standard mode hides tentative options. Simple and off omit plans.

Full mode includes dashed violet rings on additional reviewed segments by default. No console setup is needed. Use `visuals.overlay('roadAlternatives',false)` to hide them or pass true to restore them. Shared segments retain the higher priority marker. Adjust proposals with `visuals.overlay('roads',0.6)` or hide them with `visuals.overlay('roads',false)`. The plans overlay must be enabled. Rendering skips stale reviews and stops at the CPU ceiling. Absence of a marker does not establish that a road can be removed.
