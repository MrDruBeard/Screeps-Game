# Screeps Memory schema migrations

Screeps persists `Memory` separately from the uploaded JavaScript. A code deployment/global reset does not require clearing that data. The bot runs `src/migrations.js` at the beginning of its first game-loop tick after a reset.

## Adding a schema change

1. Open `src/migrations.js`.
2. Append a new function to the `MIGRATIONS` array. Do not edit or reorder migrations that have already shipped.
3. The new function's array position is its target schema version. For example, the second function changes version 1 data into version 2 data.
4. Make the migration safe for existing and partially initialized data. Preserve unrelated keys and historical samples. Avoid resetting whole `Memory.rooms`, `Memory.creeps`, or other roots.
5. Keep transformations deterministic and idempotent where possible. If a migration throws, its version is not recorded; the game loop fails visibly rather than continuing on a partially upgraded schema, and the migration will be retried after a subsequent reset/restart.
6. Add tests covering legacy input, preserved data, expected new structure, and malformed/optional fields.
7. Run `npm run validate`, open a PR, and merge only after required checks pass.

## Runtime behavior and safeguards

- `Memory.__schemaVersion` records the last completed migration.
- Migrations execute sequentially, one version at a time, and the version is advanced only after each function completes.
- A deployment with no new migrations performs no schema writes.
- If stored Memory claims a newer version than the deployed code understands, the migration runner leaves it untouched and logs a warning; it never downgrades the version.
- The deployment script uploads code modules only. It must not upload, replace, or clear the live Screeps Memory.
- Do not put credentials, tokens, or private player data into migration logs.

## Current schema

Version 1 ensures that `Memory.creeps` and `Memory.rooms` are objects while preserving their existing entries. Future schema changes should be added as version 2, version 3, and so on.


## Automatic Memory retention

The runtime Memory manager runs every 100 ticks and measures the serialized Memory size. It preserves live creep assignments, room planning state, and the latest observed room layout. It only trims historical telemetry:

- Economy samples: 60 per room normally, reduced further when approaching the Memory budget.
- Diagnostic events: 20 normally.
- Traffic observations: up to 200 tiles normally.
- Adaptive-road outcome records: 30 normally.

At 1.5 MiB it reduces retention; above 1.75 MiB it applies emergency history pruning. It never clears the Memory root or replaces room/creep objects. The target is to stay below the game's 2 MiB Memory ceiling with headroom. If the warning remains after pruning, inspect newly added custom Memory fields rather than deleting core state.
