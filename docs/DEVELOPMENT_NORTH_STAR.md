

### Report-only workforce demand baseline (current implementation)

The first demand-calculation step is intentionally diagnostic; it does not issue spawn requests or alter role behaviour.

- Per-source miner reporting compares assigned active WORK, spawning WORK, and near-replacement WORK against the sustainable source harvest target (5 WORK parts under standard source regeneration mechanics).
- Hauler reporting compares active/spawning/near-replacement CARRY capacity against the existing distance-based estimate used by the spawner. If any source distance is missing, the room-wide hauler requirement is reported as unknown rather than inventing a value.
- These estimates are an initial baseline, not a complete throughput model. Source output, round-trip travel time, container trends per source, and actual delivery utilization remain future improvements. A near-replacement creep is shown separately and is not counted as dependable active/spawning capacity.
- All calculations are read-only and are produced when the normal room report is printed.
