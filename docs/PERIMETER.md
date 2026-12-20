# Offline perimeter review

Call `require('./scripts/perimeter').plan(room.layout, options)` from the
repository root with a sanitized archive layout. No game globals, writes or
construction intents. Never pass raw Memory. The planner assumes a single
owned room and complete terrain. Review ownership and buildability separately.

The planner tests two to five tiles of growth space around infrastructure,
roads, sources, workers, controller and optional reserve coordinates. It
scores connected contours by barrier length and travel distance with a road
bonus. Eight-way floods handle diagonal movement. Both private ramparts must
connect the spawn area to an exit. Existing walls on the contour require
verification and suppress batches. An impossible layout returns blocked.

Recompute after fingerprint changes or failed worker containment. A changing
worker position alone should not replace a valid plan. Preserve a reviewed
perimeter across ordinary movement. The result is a heuristic, not a minimum
cut. Options surplusWindows and spareSites default to zero. Two verified
surplus windows and free slots allow a preview of up to three candidates,
gates first. The caller must account for repair reserves, site limits, existing
barriers, hostiles and current legal placements before any future activation.
There is no continuous build queue or activation in this prototype.

Archive 145545289530ce55adf6c045a3e4a6aa92beaa43, shard3 W19N23. Ten layouts
(eight distinct ticks) had closed contours and independent exit access via
each gate for all sampled creeps in offline reachability checks. Latest layout
84972643 gave 85 new wall positions, 366 reachable spare tiles, radius five,
private gates (7,23) and (13,25). No batch requested. One earlier layout
gave 80 walls. This is snapshot geometry, not measured construction benefit.


A reported worker on natural wall terrain blocks the proposal and suppresses the batch, even with surplus. Swamp is walkable. This input consistency check does not verify ownership, buildability or safety for activation.
