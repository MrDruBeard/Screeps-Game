# Offline perimeter review

Call `require('./scripts/perimeter').plan(room.layout, options)` with a sanitized
archive layout. No game globals, writes or construction intents. Never pass raw
Memory. The planner assumes one owned room and complete terrain.

PR #208 supersedes two-gate planning. A useful cardinal direction has a
non-corner walkable edge reachable from the spawn area before the proposed
barrier. The transition review evaluates this after hypothetical legacy-wall
removal. Each useful direction gets a distinct private rampart and a traversable
colony-to-exit route; if a distinct assignment is impossible, block. Existing
roads are favored, swamps penalized, and optional expansion reserves excluded
from road routes. The heuristic balances barrier length and weighted travel
across two to five tiles of growth buffer; it is not a minimum cut.
Eight-way floods test worker containment, including diagonals.

The result retains the gate/wall stages for compatibility and adds
`accessRoutes`, `accessRoads`, `constructionOrder` (roads, private gates,
walls), and `activationHold`. Routes include the exit tile; road proposals
exclude room edges and existing roads. Road/rampart overlap is deliberate.
Surplus and free site slots may produce up to three hypothetical candidates,
never live intents; existing retained walls or transition removals suppress
the preview batch. Terrain-weighted construction estimates include roads.
Neighboring room labels are advisory only; no remote activity is enabled.

The dashboard shows current, proposed and comparison maps, roads and useful
directions. Review ownership, legal placement, site limits, hostile exposure,
repair reserves and safe staged removal separately. Construction and legacy
wall removal remain on hold pending final-layout accessibility validation
and owner dashboard review. Do not activate or upload the bot for this change.

Latest offline archive 2026-12-20 02:46 UTC, shard3 W19N23 layout tick 84976943:
east and west useful, two private gates, 20 proposed road tiles, 85 new wall
tiles, 145 hypothetical legacy-wall removals and zero retained walls.
This is snapshot geometry, not measured construction benefit or approval.
