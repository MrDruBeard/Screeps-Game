# Screeps Memory schema migrations

Screeps persists `Memory` separately from the uploaded JavaScript. A code deployment/global reset does not require clearing that data. The bot runs `src/migrations.js` each tick before creep cleanup. The runner skips completed versions.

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

- **v1** initializes missing or invalid creep and room roots.
- **v2** is a shipped, one-time colony reset. Outside shard3 it completes without resetting data. On shard3 it returns false until W19N23 is owned with an owned spawn, so the runner retries on a later tick. It then replaces room data, keeps only live creep records in or assigned to the home room, and records `Memory.__colony`. Never lower the version to replay it.
- Append v3 for the next change. Preserve existing data and test deferred execution as well as successful upgrades. See [implementation](../src/migrations.js) and [tests](../tests/migrations.test.js).
