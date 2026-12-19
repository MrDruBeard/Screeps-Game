# Screeps Game — Development North Star

**Purpose:** Build a resilient, increasingly autonomous Screeps AI that observes what is happening in its rooms, makes evidence-based decisions, and improves its economy, infrastructure, defence, and reach over time.

This document is the long-term direction for the project. It is a roadmap, not a promise that every feature will be implemented exactly as written. We should ship in small, testable increments and update this document when evidence from the game changes our priorities.

For session instructions use [AGENTS.md](../AGENTS.md). For current work see the [Storyboard checkpoint](https://github.com/MrDruBeard/Screeps-Storyboard/blob/HEAD/DEVELOPMENT_CHECKPOINT.md). Dated snapshots describe their own observation windows.

## Guiding principles

1. **Keep the live bot stable.** Develop on feature branches; validate before merging; avoid deploying untested changes.
2. **Measure before optimizing.** Collect useful, bounded metrics before making the AI react to them.
3. **Prefer adaptive decisions.** Use observed room conditions and demand rather than fixed creep counts wherever practical.
4. **Respect Screeps constraints.** CPU, Memory size, construction-site limits, structure limits, pathfinding cost, and game mechanics are design constraints.
5. **Make changes observable.** Reports should explain what the AI noticed, what it decided, and whether the change helped.
6. **Build incrementally.** Keep modules small, test their logic, and avoid large rewrites that make regressions hard to isolate.


See [roadmap](ROADMAP.md) for milestones.
