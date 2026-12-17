// Versioned, non-destructive Memory migrations.
// Bump CURRENT_VERSION and add a migration when the persisted Memory schema changes.
const CURRENT_VERSION = 1;

function run() {
  if (typeof Memory === 'undefined' || !Memory || typeof Memory !== 'object') return;

  const storedVersion = Number.isInteger(Memory.__schemaVersion)
    ? Memory.__schemaVersion
    : 0;

  if (storedVersion > CURRENT_VERSION) {
    console.log('[Memory] Stored schema version is newer than this code; leaving it unchanged.');
    return;
  }

  if (storedVersion < 1) {
    // Establish required top-level containers without replacing existing data.
    if (!Memory.creeps || typeof Memory.creeps !== 'object') Memory.creeps = {};
    if (!Memory.rooms || typeof Memory.rooms !== 'object') Memory.rooms = {};
    Memory.__schemaVersion = 1;
    console.log('[Memory] Migrated schema to version 1. Existing data preserved.');
  }
}

module.exports = { run, CURRENT_VERSION };
