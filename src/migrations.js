// Versioned, non-destructive Memory migrations.
// To change the persisted schema, append one function to MIGRATIONS.
// Migration N transforms schema N-1 into schema N. Never edit old migrations
// after they have shipped; add a new migration instead.
const MIGRATIONS = [
  function migrateToVersion1(memory) {
    // Establish required roots without replacing any existing game data.
    if (!memory.creeps || typeof memory.creeps !== 'object' || Array.isArray(memory.creeps)) {
      memory.creeps = {};
    }
    if (!memory.rooms || typeof memory.rooms !== 'object' || Array.isArray(memory.rooms)) {
      memory.rooms = {};
    }
  },
];

const CURRENT_VERSION = MIGRATIONS.length;

function run() {
  if (typeof Memory === 'undefined' || !Memory || typeof Memory !== 'object') return;

  const storedVersion = Number.isInteger(Memory.__schemaVersion) && Memory.__schemaVersion >= 0
    ? Memory.__schemaVersion
    : 0;

  if (storedVersion > CURRENT_VERSION) {
    console.log('[Memory] Stored schema version ' + storedVersion +
      ' is newer than this code (' + CURRENT_VERSION + '); no migration was run.');
    return;
  }

  for (let nextVersion = storedVersion + 1; nextVersion <= CURRENT_VERSION; nextVersion++) {
    // Only mark a version after its migration completes successfully. If it
    // throws, the game loop stops and the same migration can safely be retried.
    MIGRATIONS[nextVersion - 1](Memory);
    Memory.__schemaVersion = nextVersion;
    console.log('[Memory] Migrated schema to version ' + nextVersion + '.');
  }
}

module.exports = { run, CURRENT_VERSION };
