# Adaptive controller upgrade budget

## Purpose

The controller upgrade budget adapts to measured room supply and delivery demand. This addresses the case where haulers are carrying energy but spawn, extension, tower, controller-container, and storage destinations have little or no free capacity.

The policy is intentionally conservative when spawn reserves are low and increases controller consumption only when stored or dropped energy provides evidence of surplus.

## Per-tick policy

The estimated source income remains:

`sourceCount * 3000 / 300` energy per tick.

The room-wide upgrader cap is selected once per game tick and shared by all upgraders.

| Condition | Source-income share | For two sources (~20 energy/tick) |
|---|---:|---:|
| Balanced / insufficient surplus evidence | 10% | 2 energy/tick |
| Confirmed surplus, destinations have capacity | 20% | 4 energy/tick |
| Confirmed surplus and delivery destinations saturated | 40% | 8 energy/tick |
| Spawn energy below 35% of capacity | 5% | 1 energy/tick |

Surplus evidence is either source-container energy at or above 65% of capacity, or source-container energy at or above 40% together with at least 500 dropped energy.

Delivery destinations are considered saturated when their combined free energy capacity is no greater than the larger of 100 energy or 10% of combined capacity. The calculation includes owned spawns, extensions, towers, storage, and the controller container.

Low spawn reserves take precedence over surplus signals.

## Safety and observability

- All upgraders share a single room-wide per-tick cap.
- The budget is recalculated on the next game tick.
- Failed and out-of-range upgrade actions do not consume the budget.
- Existing creep role selection, spawning, hauling, and energy-target priorities are unchanged.
- The telemetry summary exposes the selected share, reason, spawn reserve ratio, source-container fill ratio, dropped energy, and delivery capacity.
- A bounded diagnostic event is recorded when the selected share/reason/budget changes, with the evidence values that explain the new allocation. Repeated identical decisions do not create one event per tick.
- Thresholds are constants in `src/upgradeBudget.js` and covered by unit tests.

This is an incremental economy-policy change aligned with the North Star's demand-driven allocation of upgraders according to controller needs and available surplus.
