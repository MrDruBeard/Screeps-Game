# Owner decisions
Authoritative detailed historical choices: [colony growth](COLONY_GROWTH.md), [historical archive](archive/2026-12-19-north-star.md), and [historical strategy and 20 owner decisions](archive/storyboard-screeps-ai-development-handover.md). Preserve scope and exact choices; no blanket activation. Owner approved documentation overhaul and multiple-choice questions with recommendations, compact handoffs and unattended reversible work. New entries: date | question | choice | scope | evidence | supersedes.

## Active standing decisions
- 2026-12-19: balanced cost mode; gameplay development resumed by explicit owner request; live uploads remain subject to scoped approval; deployed bot and scheduled backups continue. Use only Screeps-Game for active work; leave legacy Storyboard intact. Routine reversible work unattended within scope; batch multiple-choice questions.
- #147: validated release approved; first tower W19N23 enabled, other rooms opt-in. Expedition activation requires explicit named mission approval; settlement exact room and tile, spare GCL, >=1000 home capacity and 35% reserve. Public dashboard read-only; no automatic trading. Full controls and exact round answers in colony growth.
- Self-sufficiency before specialization; broad coverage before optimization. Advisory learning, owner-only controls, sustainable expansion. No new approval inferred.
- 2026-12-19 | Owner selected [selective delegation](AI_EFFICIENCY.md#selective-delegation), optional local comparisons and grouped multiple-choice questions for uncertain trade-offs. Explicit approval required above medium reasoning.
- 2026-12-19 | Owner selected clean startup, reviewed handoffs, component freshness, fresh-chat simulations and a reusable [starter prompt](START_CHAT.md). No change to gameplay authorization.
- 2026-12-19 | Option B supersedes the Instant-only preference. Always use 6.3 Low for orchestration and heavy tasks. Prefer 6.2 Astra Low for routine delegated work. No standing Sol authorization. Cost differences remain unverified.

## Owner planning selections — 2026-12-19
- 2026-12-19 | Home defenses | B | Plan a complete terrain-aware wall perimeter with private rampart gates; accept increased construction and repair costs | Explicit owner response to Codex questionnaire, relayed in ChatGPT | Supersedes the recommended limited-defense option for this planning scope.
- 2026-12-19 | Road and room planning | C | Plan a wider road network for early construction; accept increased maintenance | Same owner response | Supersedes the recommended incremental road option for this planning scope.
- 2026-12-19 | Scouting and energy outposts | A | Add adjacent-room scout and outpost recommendations only; defer new remote operations | Same owner response | No new mission or outpost activation authorized.

Owner subsequently authorized gameplay development to resume within these B/C/A selections. Implementation and regression testing may proceed in scoped feature branches. Live activation, new missions, spending and deployment remain subject to existing scoped approvals. Existing validation, scoped approval and merge requirements remain unchanged.

- 2026-12-19 | B/A/B follow-up | Progressive perimeter construction from economic surplus; planner and tests before activation; frequent grouped questions at meaningful milestones | Explicit owner selection | No live activation authorized.

## Perimeter and development bridge — 2026-12-19
- B/B/B | Enclose existing infrastructure, workers and future development space; incorporate natural terrain walls to improve protection and reduce construction; multiple private rampart gates aligned with useful travel routes; replan after significant infrastructure changes. Preserve progressive surplus-funded construction and planner-first validation. No live activation authorized.
- B/B/B/B/B | Cloud-hosted Screeps development bridge; read-only by default with explicitly approved write commands; on-demand retrieval and lightweight heartbeat; integrated Command Centre; develop alongside gameplay. Prefer official API. Keep credentials outside repository and public UI; require authenticated, scoped access and verify actual tool connectivity before claiming it works. No hosting purchase, credential disclosure, console execution or deployment authorized by this design choice.
