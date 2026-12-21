# Owner decisions
Authoritative detailed historical choices: [colony growth](COLONY_GROWTH.md), [historical archive](archive/2026-12-19-north-star.md), and [historical strategy and 20 owner decisions](archive/storyboard-screeps-ai-development-handover.md). Preserve scope and exact choices; no blanket activation. Owner approved documentation overhaul and multiple-choice questions with recommendations, compact handoffs and unattended reversible work. New entries: date | question | choice | scope | evidence | supersedes.

## Active standing decisions
- 2026-12-21 | Spawn energy reserve strategy | B | Spawn energy is working capital, not a full-balance target. Calculate spending reserves from essential replacement deadlines, expected income and recovery requirements. Do not block cost-free planning or site placement solely on spawn fill; retain independent safety, workload and access checks. Audit fixed fill gates before changing actual spending. Supersedes proposed 70%/550 placement threshold in #309.
- 2026-12-21 | Post-overnight RCL4 review | B/B/B | Prioritize storage and extension infrastructure; adapt workforce to measured demand; dynamically allocate surplus across construction, protected reserves and upgrading. Preserve existing readiness gates, essential coverage and scoped remote authorization. Owner explicitly resumed approved development. Evidence: backup 50806738034, RCL4, no storage, 10 extensions, 4265 dropped energy, no modeled mining or hauling capacity gap. No blanket activation of shadow policies.
- 2026-12-20 | Owner 19B–31C | Midnight desktop companion replaces the public Command Centre and standalone Hourglass. Keep the public recording and roadmap. Compact, standard and expanded views share one local app. Keep account data and simulation results private. Manual startup, optional tray and sign-in launch, configurable quiet hours and warnings. Finish safe milestones at low allowance. Supersedes the two-tab publication policy.
- 2026-12-20 | Owner environment audit, 10–22 | Isolated local Steam trials, synthetic scenarios and partial W19N23 replica. Use adaptive bounded runs and local comparisons for gameplay validation. No production changes from simulation. Keep development diagnostics local and the published Map and AI Insights tabs intact. Use fresh audit agents only on explicit request.
- 2026-12-20 | Owner chat, 1D/2C/3C/5C/6C | Stage adaptive 10–40% defensive investment, progressive perimeter bands (15k, 20k, 30k, 50k, 75k, 100k at RCL3), separate nearby assignments sharing one budget, and budget-aware maintenance/build/upgrade fallback. Preserve emergency priority, two permanent repairers and both dashboard tabs. Show HP distribution, stage, net growth, spending and utilization in AI Insights.
- 2026-12-20 | Owner chat, 4A–J D/C/D/D/D/D/D/C/D/C | Forecast individual replacement deadlines and costs, protect downgrade without double counting upgrades, forecast wear by importance and use, and adapt accessible reserves to risk. Divide remaining income dynamically between controller, infrastructure and defense. Bound and redistribute unused credits. Respond to sustained overflow and decay. Reassign before resizing on sustained evidence. Check safety every tick, opportunities every 25, allocations every 100, outcomes every 1500 and react to significant events. Show planned versus actual costs, reserves, waste and explanations in AI Insights. Stage shadow comparisons before activation. Example weights are provisional. Supersedes fixed spending targets on validated rollout only.
- 2026-12-19: balanced cost mode; gameplay development resumed by explicit owner request; live uploads remain subject to scoped approval; deployed bot and scheduled backups continue. Use only Screeps-Game for active work; leave legacy Storyboard intact. Routine reversible work unattended within scope; batch multiple-choice questions.
- #147: validated release approved; first tower W19N23 enabled, other rooms opt-in. Expedition activation requires explicit named mission approval; settlement exact room and tile, spare GCL, >=1000 home capacity and 35% reserve. Public dashboard read-only; no automatic trading. Full controls and exact round answers in colony growth.
- Self-sufficiency before specialization; broad coverage before optimization. Advisory learning, owner-only controls, sustainable expansion. No new approval inferred.
- 2026-12-19 | Owner selected [selective delegation](AI_EFFICIENCY.md#selective-delegation), optional local comparisons and grouped multiple-choice questions for uncertain trade-offs.
- 2026-12-19 | Owner selected clean startup, reviewed handoffs, component freshness, fresh-chat simulations and a reusable [starter prompt](START_CHAT.md). No change to gameplay authorization.
- 2026-12-20 | Owner instruction supersedes all prior model and effort preferences. Use GPT-6.3 Low only for all development, orchestration, delegation and review. Never switch models or escalate reasoning unless the owner explicitly changes this standing instruction.

## Owner planning selections — 2026-12-19
- 2026-12-19 | Home defenses | B | Plan a complete terrain-aware wall perimeter with private rampart gates; accept increased construction and repair costs | Explicit owner response to Codex questionnaire, relayed in ChatGPT | Supersedes the recommended limited-defense option for this planning scope.
- 2026-12-19 | Road and room planning | C | Plan a wider road network for early construction; accept increased maintenance | Same owner response | Supersedes the recommended incremental road option for this planning scope.
- 2026-12-19 | Scouting and energy outposts | A | Add adjacent-room scout and outpost recommendations only; defer new remote operations | Same owner response | No new mission or outpost activation authorized.

Owner subsequently authorized gameplay development to resume within these B/C/A selections. Implementation and regression testing may proceed in scoped feature branches. Live activation, new missions, spending and deployment remain subject to existing scoped approvals. Existing validation, scoped approval and merge requirements remain unchanged.

- 2026-12-19 | B/A/B follow-up | Progressive perimeter construction from economic surplus; planner and tests before activation; frequent grouped questions at meaningful milestones | Explicit owner selection | No live activation authorized.

## Perimeter and development bridge — 2026-12-19
- B/B/B | Enclose existing infrastructure, workers and future development space; incorporate natural terrain walls to improve protection and reduce construction; multiple private rampart gates aligned with useful travel routes; replan after significant infrastructure changes. Preserve progressive surplus-funded construction and planner-first validation. No live activation authorized.
- B/B/B/B/B | Cloud-hosted Screeps development bridge; read-only by default with explicitly approved write commands; on-demand retrieval and lightweight heartbeat; integrated Command Centre; develop alongside gameplay. Prefer official API. Keep credentials outside repository and public UI; require authenticated, scoped access and verify actual tool connectivity before claiming it works. No hosting purchase, credential disclosure, console execution or deployment authorized by this design choice.

## Bridge implementation selections — 2026-12-19
Owner explicitly selected B/B/B/A/C/B/B/B:
1. Custom authenticated MCP connector.
2. Targeted data retrieval; full snapshots on request, subject to existing privacy controls.
3. Read access and separately approved diagnostic commands only.
4. Free services only; no paid upgrades or purchases.
5. Automatic error detection and code repair proposals, not automatic merge or deployment.
6. Existing GitHub telemetry backups as fallback; preserve encryption and freshness labels.
7. Separate scoped credentials and command audit logs; never expose credentials or raw Memory.
8. Verify AI connectivity and read-only API access before further implementation.

Feasibility review (2026-12-19): [OpenAI custom MCP requirements](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt) list Business and Enterprise/Edu; direct Plus connectivity is unverified and a blocker. Do not purchase an upgrade. [Cloudflare Workers Free](https://developers.cloudflare.com/workers/platform/limits/) is a candidate (100,000 requests/day, 10 ms CPU/request, 128 MB memory); benchmark authentication and parsing before selection. [OAuth security guidance](https://developers.cloudflare.com/agents/model-context-protocol/guides/securing-mcp-server/) applies. [Screeps token documentation](https://docs.screeps.com/auth-tokens.html) supports scoped tokens but external HTTP endpoints are undocumented; global 120/minute, Memory reads 1,440/day, segment reads 360/hour, console 360/hour. Use bounded on-demand reads, cache, backoff and fail closed. No actual MCP connection, live API probe or hosting deployment verified. First resolve eligible client connectivity without new spending, then test a read-only prototype with approved credentials; keep existing GitHub fallback. No live commands, new credentials, gameplay changes, hosting activation or paid services authorized by this record.

## Client independence and merge authority — 2026-12-19
- Owner instruction | Preserve a client-independent query core. Start with existing authenticated GitHub access to telemetry, retain backup fallback, and support authenticated MCP separately. Installed Codex CLI advertises Streamable HTTP and bearer environment variables. Account eligibility and live connectivity remain unverified. No new hosting, credentials or commands authorized.
- Owner selection | #175 and subsequent validated documentation-only PRs may merge subject to required checks and reviews. No extension to code, workflow or deployment permissions.

## Standing authority for approved features — 2026-12-19
- Owner instruction | Implement already approved features and merge the validated head without repeat owner confirmation once required checks and reviews pass. Includes #177 and #178. Supersedes the documentation-only limitation for approved features. Maintain feature branches, PRs, post-merge verification and scoped approvals. If a merge would trigger an unauthorized gameplay upload, hold it until that upload is authorized. No new paid service, credentials, live commands, remote missions or deployment rights.
- Owner option A | Build and test a local Cloudflare Worker against the compact GitHub digest. Keep deployment, credentials, paid services and live access off.

- 2026-12-20 UTC | Owner approved bridge phases 2–4 and Pages publication of this PR's records only. Prepare a private-repository manual Actions template with dedicated read-only secret. Activation pending. No credentials, public live reads, commands or bot upload.


2026-12-19 · Owner selected squishyaj for the Cloudflare Workers subdomain. Registration only. No Worker deployed.

## 2026-12-19 owner selection B / A / B+D / A

Prioritize Cloudflare connectivity and Command Centre visualization before resuming gameplay changes. Diagnose and recommend fixes for approval only. Free services only, no payment details or purchases. Keep production access and audit gates in place.



2026-12-20 UTC · Owner confirmed both free plans and authorized replacing the starter demo tools with read-only projections of the already-public GitHub digest only. No credentials, raw Memory, commands, paid services or changes to the separate owner-only app. Gameplay changes remain on hold.

2026-12-20 UTC · Owner approved consolidation, validated merges and Pages records for cleanup and phases 1, 5, 6. Private ChatGPT alerts for confirmed problems only. Diagnostics and offline previews only. No game writes, private workflow activation or Worker deployment.

## 2026-12-20 UTC · game session 1E / 2C / 3B+D / 4C

Owner resumed game development for 30 minutes. Work in order on hauling, wider roads, defense validation and expansion readiness. Favor construction when safe and adapt to room conditions. Validated reversible gameplay improvements within this scope may deploy automatically in this session. No expeditions, claims, spending, private access or integration work. No standing extension beyond this session.

## 2026-12-20 UTC · wider road planning B / B / C

Owner approved combining planned routes with observed traffic, adapting construction budgets to economic surplus, and validating through offline simulation followed by live preview. Develop the candidate policy without changing current construction limits or activating new road placement. Preserve existing maintenance, capacity and safety gates. Live upload and activation remain separately approval-gated.

Owner granted standing authorization to create and merge PRs as needed, subject to existing validation and scoped gameplay activation/upload safeguards. No repeat approval for routine validated merges within authorized scope.

- 2026-12-20 | Strategic road prioritization | B | Offline simulation of reduced thresholds for planned routes during surplus only; preserve live approval gates | Explicit owner selection | No live activation or upload authorized.

- 2026-12-20 | Perimeter and expansion | B/B/B | Gates first, progressive completion; adaptive durability by economy and threat; parallel advisory outpost preparation | Explicit owner approval | Development and offline validation only; live activation/upload separately gated.

- 2026-12-20 | W19N23 legacy walls | Owner permits removal of previous owner's constructed walls to accommodate replacement perimeter | Preserve useful barriers and worker access; review staged transition | Scoped removal permission, not blanket authorization for unrelated destruction or uploads.

## Standing gameplay authorization — 2026-12-20 UTC
Owner explicitly permits live gameplay changes and requests removal of the per-change approval rule. Routine roadmap-aligned implementation, validated merges and live uploads are authorized on an ongoing basis. Preserve regression tests, Memory, deployment verification and telemetry checks. Major strategic decisions, unrelated irreversible actions and external spending remain separately scoped. This supersedes earlier routine live activation restrictions.

## Perimeter access and exit routes — 2026-12-20 UTC
Owner B/B/B/B/B: one gate per useful exit direction; connect colony, gates and exits by planned roads; balance travel, terrain and expansion; access routes and gates before walls; neighboring-room planning only. Supersedes two-gate policy. Hold construction and legacy-wall removal until revised final-layout accessibility tests and dashboard review. No remote activation.


## Defense research follow-up — 2026-12-20 UTC

Owner A/A/A/A via grouped questionnaire. Approved for offline testing only.
See [mechanics and W19N23 evidence](PERIMETER.md).

1. Keep the 38-wall edge layout as baseline with both paved private gates.
   Compare adding private ramparts over the spawn and tower.
2. Use surplus to establish minimum durability across every segment first,
   then reinforce exposed weak points. Derive targets from threat and economy.
3. Preserve tower combat reserves. During quiet periods model urgent repairs
   only above reserve. Compare with current 80% maintenance floor. No new
   numerical threshold was selected.
4. Simulate safe mode only when a breach threatens essential structures.
   No live activation or automatic trigger authorized.

Retain #208 access requirements. No release of construction, legacy removal
or remote holds. Report simulation results before any commitment.


## Legacy cleanup — 2026-12-20 UTC

Owner expanded four road conflicts to all 145 legacy walls in shard3 W19N23. Supersedes removal hold solely for these archived structures. Archive tiles and hits agree at 84977543 and 84978043. Both sides already reach the core. Removing all walls leaves minimum terrain steps to spawn/tower unchanged (west 25/24, east 24/25). No authority to remove future structures. Construction, automatic safe mode and remote holds remain.

## W19N23 activation · 2026-12-20 UTC
Owner explicitly lifted the perimeter hold. Build private spawn and tower shields, 20 approved road tiles, two private gates and 38 walls using surplus. Stabilize all before extra reinforcement. Preserve tower combat reserves, unrelated approvals and Memory. No live safe mode, remote mining, claims, unrelated destruction or spending.

## Native live map visuals — 2026-12-20
Owner selected C/C/C excluding heatmaps/B/B: objective arrows, destination highlights and existing paths; role-colored outlines and activity symbols; construction priorities, planned infrastructure, perimeter, reserved positions and logistics bottlenecks; action and recorded reason; adaptive CPU and clutter limits. Preserve existing overlays and gameplay. Traffic heatmap remains hidden. First increment covers current-tick intent rendering; cached paths and additional planning annotations remain follow-up work. Live CPU overhead must be measured before claiming performance validation.


## Energy collection efficiency — 2026-12-20
Owner approved C/B/B: compare obtainable energy per estimated travel tick, account for competing collection reservations, apply to builders, upgraders and haulers. Preserve hauler source-container restrictions and delivery priorities. Travel claims renew with progress and expire after five ticks without progress; no persistent Memory added. Range is an estimate; verify actual collection and CPU after deployment.

## 2026-12-20 — Hybrid maintenance and repairer
Owner C/A/C/C: hybrid rampart maintenance, 50% tower reserve for ramparts, 20k start/50k target, opportunistic and emergency builders. Other repair reserves unchanged. Owner C/B/B/C/B: adaptive repairer spawning, construction fallback, adaptive WORK/CARRY/MOVE, urgency/decay/economic priority, efficiency-based tower coordination. Implement repairer separately after hybrid validation and deployment.

## 2026-12-20 — Economic intelligence and permanent repair coverage
Owner supersedes demand-only repairer policy: maintain at least one repairer per established colony, with additional staffing based on workload. Builders prioritize construction; emergency maintenance remains a fallback.
Owner C/C/B: dynamic replacement-risk reserves, economic health based on income/refill/stocks/workforce, aggressive productive investment with essential coverage protected.
Owner C/C/C/C/B/C: weight accessible energy by delivery time, distance and decay (including hauler cargo); detect inability to sustain or restore essential operations; forecast replacements using lifespan, spawn duration, travel and delivery; compare refill progress after spending against expected recovery; redirect only necessary resources in emergencies; measure income, spending, delivery efficiency, waste and productive investment.
2026-12-20 UTC — Draft PR #228: permanent repairer, construction fallback, replacement-risk reserve, range-weighted accessible energy and temporary emergency delivery worker. Head e0540d5965120546bc275150c5cf0ef915116439 passed CI 50589276606. Hybrid maintenance #227 deployed previously. Remaining: final review, validate exact final head, merge, verify upload and advancing telemetry. Forecast estimates are not measured throughput; income/spending/waste accounting and live maintenance efficiency remain follow-up. No new live deployment verified for #228. Avoid interpreting normal spawning expenditure as emergency. Preserve existing unrelated approvals and deployment gates.

### 2026-12-20 — Construction-first economy
Owner approved B/B/B and builder expansion C: prioritize construction surplus, maximize builder construction capacity, maintain two permanent repairers, adapt builder staffing up to six initially and raise only with measured evidence. Routine controller investment targets 10% of sustainable income; preserve essential replacement, delivery, tower reserves and downgrade protection. Existing approved infrastructure scope unchanged. Implementation and validation pending.

Owner additionally approved up to 20 simultaneous construction sites, retaining approved footprint, connectivity, reserve and placement safeguards. Stage placement at existing cadence.

Owner approved continued road expansion and recommended useful colony structures within unlocked RCL limits, shared 20-site queue, economic reserves and connectivity safeguards. Prioritize measured traffic, essential energy infrastructure and approved perimeter; no unrelated destruction or expansion of remote scope.

Owner superseded the 20-site limit with a shared ceiling of 50. Retain staged placement, prioritized completion, adaptive six-builder initial cap and essential reserves. Shared enforcement across planners remains pending.

### 2026-12-20 — Adaptive construction management (B/C/C/C/B/C/C)
Owner approved shared 50-site ceiling; adaptive road limits based on traffic and economic surplus; dynamic project priority based on economic benefit, protection and urgency; coordinated builder teams based on project size, distance and urgency; automatic planning of useful newly unlocked structures within RCL and access constraints; adaptive workforce replacement and economic forecast reserves; gradual builder expansion beyond six only with measured benefit. Implement incrementally with regression tests, validated PRs, deployment and live telemetry verification. No unrelated destruction or remote expansion. Approval is recorded; full implementation remains pending.

Owner approved persistent builder assignments with 25-tick review, invalid-target and higher-priority overrides, and an audit of overlooked tick-local state. Preserve fresh observations and bounded coordination caches; persist ongoing objectives where justified. Validate before deployment.

### Adaptive defensive HP — 2026-12-20
Owner approved C/C/C/C/C/C: adaptive RCL/economy/threat targets; shared perimeter minimum before prioritized reinforcement; RCL3 normal target 100,000 HP; dynamic surplus allocation protecting essential operations; coordinated tower/repairer maintenance; persistent objectives with periodic review. Stage implementation separately after repairer persistence, validate and measure live telemetry before tuning. Normal target is not an emergency floor.

Owner requested continuous defensive reinforcement using approximately 10% of available surplus energy. Replace artificial surplus HP ceilings with structure capacity limits and a shared energy budget after essential reserves; retain normal and emergency objectives. Account for tower and creep repair expenditure together before live activation.

Owner approved uncapped surplus HP and requested maintenance ranges to avoid decay-driven travel churn. Initial implementation: emergency start at minimum, stop at twice minimum; routine start at 80% of normal, stop at normal; surplus batches max(25000,25% of normal), bounded by structure HP capacity and shared surplus budget. Persist active objectives; allow urgent overrides and reassess with telemetry.

Owner approved defensive visualization C/C/B/B: color-coded HP ranges with numerical HP and progress; highlight active repair objectives with assigned workers and objective HP; display shared surplus budget and expenditure; individually configurable overlays. Integrate with actual policy state and measured expenditure, not fabricated values. Keep CPU bounded and preserve existing visual settings.

Owner approved map readability C/C/B: adaptive corner markers and outlines, global and individual overlay opacity controls, and minimal/standard/detailed modes. Standard is the default. Prefer unobstructed tile centers, offset labels and thin edge progress bars; retain CPU safeguards.

Owner superseded standard-mode default: show all overlays by default with unobtrusive styling and CPU safeguards. Provide persistent native console controls (full, simple, standard, off, opacity, reset); defer Command Centre visualization controls.

2026-12-20 | Owner superseded numeric native wall and rampart labels with bars only and requested lighter overlays. Use 45% default opacity and preserve saved controls.

2026-12-20 | Overnight C/B/C | Owner prioritizes defense and extra roads with surplus, idle builders assisting maintenance and upgrading, and balanced economic operation with monitoring. Preserve essential and combat reserves. No remote activation. Keep the existing 10% shared defense allocation and upgrade limits pending measurement.

2026-12-20 | W19N23 infrastructure 1A/2A/3A/4C/5C/6B/7A | Owner selected distributed towers, compact checkerboard extensions, a central storage and link hub, parallel storage-first RCL4 construction, next-level-only planning, critical private shields before surplus expansion and subtle next-level native previews. Show longer-term estimates on the Command Centre without reserving those future tiles.


## 2026-12-20 — Owner worker and durability decisions
Owner 1C/2B/3C/4B/5B/6B: continuous adaptive defensive HP growth with milestones bounded by actual hitsMax; separate repairer targets sharing a room budget; adaptive 10–40% surplus investment; minimum two repairers with measured demand-based expansion; replacement priority after essential economic roles; adaptive ordinary structure maintenance based on wear and importance. Preserve emergency priority, economic and combat reserves, and construction focus. Owner permits GPT-6.2 for this session. Historical gate: preserve Midnight and complete private worker/forecast validation before gameplay changes. Later owner direction defers Midnight and permits gameplay implementation; private evidence remains outstanding and isolated simulation/release validation remain required.

## 2026-12-20 — Workforce redesign
Owner 1B/2B/3C/4B/5B/6B/7B/8B/9B: centralized hybrid workforce; job/terrain/distance-optimized bodies; hybrid direct delivery and self-collection; measured workload staffing; two guaranteed maintenance workers with flexible fallback; persistent jobs with priority overrides; continuous useful infrastructure; coordinated tested rework; maximize productive output per energy and spawn tick. Owner approved canonical [architecture](WORKFORCE_ARCHITECTURE.md) and feedback diagram. Midnight deferred to a future agent; temporary workforce imbalance and replacement costs acceptable, avoid one-time migration systems, defer extensive offline stability tuning. Essential recovery, Memory and validation safeguards remain. Implementation pending.

## 2026-12-20 — Deployment policy C
Owner approved upload-only blocking verification: validated revision, successful upload and exact active World branch/module readback. No mandatory tick wait or post-upload snapshot. Scheduled backups continue independently; Midnight monitors when available. Runtime health remains distinct from upload verification. Preserve serialized uploads and existing PR validation.

## 2026-12-20 — Deployment efficiency
Current policy supersedes older routine per-change approval, global gameplay pauses and mandatory post-upload tick/backup waits; scoped strategic restrictions remain. Owner approved B/B/B/B: reuse exact validated PR evidence where safe, overlap independent work, batch related commits/cache npm/cancel obsolete validation, publish Pages only for public inputs or recordings. Missing exact evidence requires full validation. Do not bypass merge or simulation safeguards. See [workflow](DEVELOPMENT_WORKFLOW.md).


## 2026-12-20 — Empire and workforce architecture (owner approved)
Body/role decisions C/B/B/B/B: fully generated job-specific bodies, consolidated categories, lifetime efficiency, changeable role identity. Reassignment compares productivity, travel cost, remaining lifespan and urgency; preserve assignments unless switching is worthwhile or essential demand overrides.
Follow-up 1B/2C/3B/4B/5C/6B: adaptive local and long-distance haulers, expandable to four subtypes (distribution and specialized resource transport only when justified); conditional dedicated upgraders; combined builder/general repair worker; dedicated maintenance with idle fallback; expandable in-game security; adaptive scouts; body selection by role, job, terrain and distance. Owner approved expanded logistics, worker, body-generation and reassignment diagrams.
Owner approved expansion progression and development priorities, and explicitly permits consideration and incremental development of remote mining and scouting. No blanket remote development prohibition remains; live trials require staged readiness and scoped authorization. Claims, unrelated destruction, spending and live Safe Mode remain outside this approval.
Final questionnaire: all 20 C, management architecture approved:
1. Empire manager with autonomous room managers.
2. Dynamic economic priorities protecting essential operations.
3. Continuous experimental optimization.
4. Planning across multiple creep generations.
5. Workload-based staffing with predictive demand.
6. Hybrid periodic and event-driven reassignment.
7. Cached body designs recalculated when conditions change.
8. Dynamic comparison of shortage recovery options.
9. Predictive replacement including travel and workload.
10. Adaptive exploration based on economic opportunities.
11. Persistent room intelligence with freshness and confidence.
12. Remote selection by estimated net lifetime profit.
13. Adaptive expansion after successful trials.
14. Remote infrastructure based on return on investment.
15. Suspend, reassess and resume unprofitable operations when viable.
16. Autonomous live activation within approved scope, readiness gates and rollback safeguards.
17. Measure economic growth, CPU, reliability and lifetime productivity.
18. Small coordinated releases with overlapping development.
19. Dependency-based progression.
20. Adaptive short-, medium- and long-term objectives.
See [canonical workforce architecture](WORKFORCE_ARCHITECTURE.md). Implementation safeguards proposed by assistant: bounded experiments, baseline comparisons and rollback; no numerical tuning thresholds approved yet. Earlier questionnaire whose options were not displayed is not reconstructed.

## 2026-12-20 — Handoff audit decisions
Owner approved 1C/2C/3C/4C/5C/6A: separate canonical documentation responsibilities and archive history; reversible engineering experiments within safeguards; tests, measurable acceptance and appropriate runtime evidence; automated structural checks plus periodic semantic audits; progressive task-specific retrieval; leave Phase 1 implementation discovery to GPT-6.3. No gameplay policy change.

## 2026-12-21 UTC · Workforce progress and peaceful exploration

Owner prioritizes construction, even perimeter strengthening, productive worker jobs and exploration over additional hauling optimization. Preserve scheduled replacements, essential delivery and emergency defense. Use flexible workers for construction and general repair, keep two maintenance positions, and let one spare worker assist upgrading from verified surplus after priority work. Favor weak wall and rampart sections and keep the shared 10–40% surplus ledger. No change to hauler sizing.

Owner authorizes recurring unarmed scouting from shard3 W19N23 to adjacent W18N23 and W20N23. Seek fresh room and hostile observations, leave immediately, avoid known occupied or fortified destinations and try the other exit when unsafe. No attacks, claims, reservations, mining, settlement or new destinations. Manual missions and home readiness take precedence. Keep the existing expansion readiness gates.

## Adaptive general workforce — 2026-12-21 UTC
Owner explicitly approved D/D/C/D/D/D/D/B: adaptive general worker count and exactly one dedicated upgrader; dynamic wall/rampart thresholds based on RCL, economy and threat; emergency repairs before construction, reinforcement and upgrading; surplus worker upgrading only when every wall and rampart meets its applicable target and essential construction is complete; remove guaranteed dedicated maintenance positions; persistent assignments with urgent overrides and periodic reviews; adaptive additional upgrading capacity based on measured surplus; incremental simulation, validation and deployment.
This supersedes the two permanent maintenance positions and single surplus helper limits in prior workforce decisions for the new validated rollout only. Preserve emergency maintenance, recovery, replacement continuity, Memory and existing reserve safeguards. Existing creeps transition naturally. No change to scouting scope or remote activation. Numerical targets and staffing algorithms remain engineering candidates subject to measured validation, not new fixed owner thresholds.

- 2026-12-21 UTC | Owner explicitly authorizes development to continue when Steam or local simulation is unavailable. Use documented fallback validation in RUNBOOK; distinguish synthetic evidence from engine/live results. Supersedes mandatory local lab availability, not other validation or deployment safeguards.

## RCL 4 progression and initial reinforcement — 2026-12-21 UTC
Owner approved initial 25,000 HP per wall/rampart, adaptive 10–40% of measured surplus for reinforcement based on weakness, and priority reaching RCL 4 first. Preserve emergency maintenance, recovery, essential construction and spawn reserves. Initial milestone is not a permanent cap. Numerical controller allocation and subsequent targets are engineering candidates subject to validation.

Owner approved aggressive workforce option C: 6–8 general workers during sustained surplus, natural role turnover, one dedicated upgrader, no guaranteed dedicated repairers. Protect core coverage and replacement reserves; stage increases and reduce demand when surplus disappears.

Owner approved coordinated workforce release rather than separate deployments for each interdependent role change. Existing validation and rollback safeguards remain mandatory.

Owner approved two-phase flexible energy targets (E/t at income 20): RCL3 spawn 5.73, upgrade 5, construction 1.27, maintenance 2, reinforcement 4, reserves/loss 2; RCL4 spawn 5.73, upgrade 1, construction 3.27, maintenance 2, reinforcement 6, reserves/loss 2. Progressive 250000 HP defense target at RCL4; predictive decay maintenance; minimal sustained upgrading until defense readiness. Essential infrastructure and emergency reserves override targets; unused allocations transferable. Full affordable worker bodies approved.

Owner approved temporary RCL3 controller rush: flexible 8 E/t upgrade, 1 E/t discretionary reinforcement; all available general workers may assist under shared controller budget without defense milestone. Essential maintenance, construction, recovery and reserves protected. Restore defense eligibility at RCL4; plan storage and ten additional extensions after workforce release.

## Adaptive infrastructure maintenance — 2026-12-21 UTC
Owner approved C/C/C: adaptive tower/worker selection, shared flexible 0–2 E/t maintenance budget, predictive decay and traffic scheduling. Owner also approves opportunistic road repairs during worker movement on the same tick. Preserve primary work intents, emergency overrides, tower reserves, replacement coverage and shared repair claims. Measure actual energy, travel and decay before tuning. No unrelated gameplay policy change.

## Native visual clarity — 2026-12-21 UTC
Owner approved B/C/C: 95% default opacity, compact top-right statistics/budgets/recent activity, adaptive map detail. Preserve configurable overlays, CPU gates and read-only rendering. Actual data only; distinguish unavailable samples and credits from measured rates.

## Controller ETA — 2026-12-21 UTC
Owner approved adaptive 200/1000-tick measured progress and wall-clock timing in native HUD. Weight recent window 65%, long window 35%; indicate low confidence until both rates agree, show calculating or stalled instead of fabricated estimates. No gameplay changes.

## Compact native map — 2026-12-21 UTC
Owner approved B/C/C: curved colour-coded connections, compact action symbols and important-event text only, automatic crowd simplification and shared target counts. Keep HUD opacity independent and preserve CPU gates. Curves indicate intent, not calculated movement routes.

## Native visualization roadmap — 2026-12-21 UTC
Owner approved C/C/C/C/C: adaptive operational display with optional specialist overlays; individual task connections when uncrowded and shared connections when crowded; measured energy flow and alerts panels; idle reasons, duration and recurring-idle statistics; essential HUD priority and measured CPU-adaptive detail. Implement incrementally with regression validation and exact deployment readback. Preserve gameplay, Memory, existing controls and CPU ceiling. Do not infer missing telemetry.

## Controller budget granularity — 2026-12-21 UTC
Owner approved option D: bounded accumulating upgrade credit plus adaptive replacement upgrader bodies. Preserve RCL3 rush and RCL4 minimal progression targets, reset credit on policy changes or missing ticks, protect spawn reserves, transition existing creeps naturally. No forced recycling.

## RCL4 adaptive surplus rush — 2026-12-21 UTC
Owner approved option C: target 12 E/t under healthy surplus, temporarily increase to 16 E/t when ground energy is at least 4000, prioritize recoverable dropped energy, retain existing essential reserves and fallback budgets. End rush at RCL4. Threshold and collection weighting are reversible engineering choices.

## Hybrid road network — 2026-12-21 UTC
Owner approved C+D: preplan essential logistics routes, complete missing segments before optional roads, relax adaptive shortcut evidence to four visits and score 150, retain construction and economic safeguards. Improve movement evidence and compare alternative paths for travel cost, congestion, work access and future footprints. Stage tracking, faster review and route placement separately; measure actual journey duration before claiming savings.

## Coordinated development batches — 2026-12-21 UTC
Owner approved grouping related changes by reversible release with one PR and one applicable upload. Follow the [workflow](DEVELOPMENT_WORKFLOW.md) for shared validation, evidence reuse and milestone reporting. Existing safety, approval and exact verification gates remain in force.

## Adaptive pending road capacity — 2026-12-21 UTC
Owner approved C: essential/optional limits recovery 4/0, RCL3 rush 12/4, healthy surplus 24/8, mature 30/10. Retain global site reserves. Separate site placement from construction energy/workforce budgets. Stage capacity policy first, essential route placement and shared construction budget next.

## Phase 2 road implementation — 2026-12-21 UTC

The owner authorized continuation after #302. Scope remains W19N23 on shard3. Follow the existing-road alternative for essential access. PathFinder compares direct and delay-avoiding alternatives for review only. Keep the approved pending quotas above, global headroom and the five room slots reserved in surplus. Recovery limits are ceilings. Suspend discretionary work on stale evidence, emergency or reserve risk. Leave mandatory fortification access under its recovery policy.

Initial tuning is reversible. Require full spawn energy, fresh protected surplus, enabled defense, CPU headroom and at least 2,000 accessible energy. Accrue one road construction energy per tick at RCL3 and two later, capped at 50 with one worker. Reset credit on interruption. Charge accepted build intents up to remaining progress, carried energy and five energy per active WORK. Other infrastructure takes priority. Keep maintenance and upgrade budgets separate.

[Movement](https://docs.screeps.com/creeps.html#Movement), [API constants](https://docs.screeps.com/api/), [engine movement](https://github.com/screeps/engine/blob/master/src/processor/intents/movement.js), [construction](https://github.com/screeps/engine/blob/master/src/processor/intents/creeps/build.js) and [decay](https://github.com/screeps/engine/blob/master/src/processor/intents/roads/tick.js) underpin the estimates. Plain and swamp roads cost 300 and 1,500 unboosted energy. Over 1,000 ticks budget one or five repair energy plus wear as body parts advance the decay clock. Use observed mean crossing size where available. Model a 5 WORK, 3 CARRY, 3 MOVE worker at 800/1500 energy per lifetime tick. This is a replacement-cost proxy. Payback remains advisory. Empty CARRY adds no fatigue. Only completed roads change movement cost. Arrivals remain a demand proxy and unexplained stalls are not confirmed congestion.

Compare consecutive travel intents along identical directed paths with matching start, destination, purpose, body and load class. Keep 32 recent profiles and export only numeric comparisons with at least three samples on each side of an increase in completed roads. Positive savedTicks means lower average elapsed time. Traffic mix, stops, partial legs and concurrent changes limit attribution. No claim of measured round trips or causality.

## Native road review — 2026-12-21 UTC
Owner requested visible road proposals. Reuse recent planner and traffic evidence within the existing RoomVisual CPU allowance. Leave maintenance, construction and demolition policies unchanged. Low observed traffic alone cannot establish that a road is redundant.

## Default native road display — 2026-12-21 UTC
Owner requested all road proposal views without console setup. Include alternative segments in the default full view. Respect explicit overlay preferences, opacity, reduced modes and CPU gates. Keep the key between the lower panels.

## Native visual overhaul C — 2026-12-21 UTC
Owner selected the complete visual proposal and requested an assessment of CPU costs. Keep full as the default, preserve individual controls and prioritize current HUD data. Share the existing 0.25 plan allowance across rooms and retain the 0.5 objective allowance. Cache the home perimeter in the module heap only, keyed by opacity and observed condition bands. Never persist exported drawings in Memory. Measure CPU and serialized bytes independently. No gameplay policy, road retirement, remote activation or workforce changes.

- 2026-12-21 | RCL4 consolidation | Owner direction | Prioritize rapid permanent storage construction and effective use of unlocked infrastructure over rushing RCL5. Maintain essential workforce, defense and recovery; controller progression uses residual surplus. Initial storage assignment target three workers, with parallel capacity work retained.

## Dynamic building optimization — 2026-12-21 UTC
Owner C/D/C/B/C/C/D/A: fully dynamic individual placement; compare clustered, dispersed and spawn-centered extensions by operating cost; rebuild to selected optimal layout; dedicated fillers only when justified; plan through RCL8; combine planned roads and observed traffic; balance CPU, energy and travel; directly replace current planner after validation, not a mandatory live shadow phase. Sequence reconstruction to preserve essential coverage, storage, access and recovery. No unvalidated demolition; require feasible replacement sequence and verified layout before removing structures. Initial release builds scoring primitives and tests; live replacement follows validated integration.

## Automatic base building refinement — 2026-12-21 UTC
Owner B/B/B/B/B after review of https://wiki.screepspl.us/Automatic_base_building/: dynamic generation with reusable functional patterns; distance transform and flood fill; optimize complete future logistics hub including existing positions; minimum-cut integration after layout optimization; incorporate these before direct live planner replacement. Retain existing feasible layouts as candidates, validate accessibility and lifecycle costs, and preserve essential operations during reconstruction. Remote energy expansion remains the subsequent milestone.

## RCL8-first layout objective — 2026-12-21 UTC
Owner clarification: optimize the complete RCL8 layout first and progressively construct toward it at lower RCLs. Accept temporary lower-RCL inefficiency and justified reconstruction for better mature-room performance. Equal-capacity current-RCL benchmarks are diagnostic, not a veto on future-optimal layouts. Compare staged access, essential coverage, reconstruction cost and mature operating costs; preserve storage consolidation and recovery. No premature removal without a feasible replacement sequence.

## Functional network and road co-optimization — 2026-12-21 UTC
Owner endorses specialized functional areas rather than one oversized hub. Optimize roads jointly with buildings, prioritize roadside extension access, preserve multiple movement routes in busy areas, and evaluate congestion near spawn and service positions. Retain measured traffic evidence and compare planned corridors, refill throughput, construction and maintenance costs at RCL8 and staged RCLs.

## Road hierarchy — 2026-12-21 UTC
Owner approves main transport corridors, separate service corridors, local passing areas, selective double-width corridors and secondary access roads. Prefer underused accessible areas for stopping-intensive services. Compare mature and staged layouts using travel, congestion, road lifecycle costs and route redundancy. Lane-aware movement is recommended for evaluation; live routing changes require regression and CPU validation, preserving fallback movement.

2026-12-21 UTC | Movement policy | B | Owner approves adaptive directional lane preferences, flexible switching and fallback. Evaluate congestion and CPU costs before live integration; preserve essential movement and recovery.
