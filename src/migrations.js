// Versioned, non-destructive Memory migrations.
// To change the persisted schema, append one function to MIGRATIONS.
// Migration N transforms schema N-1 into schema N. Never edit old migrations
// after they have shipped; add a new migration instead.
const HOME_SHARD = 'shard3';
const HOME_ROOM = 'W19N23';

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
  function initializeShard3Colony(memory) {
    // Memory is shard-local. Only reset the explicitly selected new colony,
    // and wait until its owned spawn is visible before marking this migration complete.
    if (typeof Game === 'undefined' || !Game.shard || Game.shard.name !== HOME_SHARD) return true;

    const room = Game.rooms && Game.rooms[HOME_ROOM];
    if (!room || !room.controller || !room.controller.my ||
        typeof FIND_MY_SPAWNS === 'undefined' ||
        !room.find(FIND_MY_SPAWNS).length) {
      return false;
    }

    // Preserve live creep records in the new home room, but discard stale
    // assignments left by any previous colony on this shard.
    const liveCreeps = Game.creeps || {};
    const freshCreepMemory = {};
    for (const name in liveCreeps) {
      const creep = liveCreeps[name];
      if (creep && ((creep.room && creep.room.name === HOME_ROOM) ||
          (creep.memory && creep.memory.home === HOME_ROOM))) {
        if (memory.creeps[name]) freshCreepMemory[name] = memory.creeps[name];
      }
    }

    // Room memory contains all room-scoped planning, traffic, economy,
    // diagnostics, layout, and cached source-distance data.
    memory.rooms = {};
    memory.rooms[HOME_ROOM] = {};
    memory.creeps = freshCreepMemory;
    memory.__colony = {
      shard: HOME_SHARD,
      homeRoom: HOME_ROOM,
      initializedAt: Game.time,
      resetVersion: 1,
    };

    console.log('[Memory] Initialized fresh colony on ' + HOME_SHARD + '/' + HOME_ROOM +
      '; cleared stale room data and creep assignments.');
    return true;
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
    // Only mark a version after its migration completes successfully. A false
    // result means the migration is waiting for required in-game state.
    const completed = MIGRATIONS[nextVersion - 1](Memory);
    if (completed === false) {
      console.log('[Memory] Migration ' + nextVersion + ' is waiting for ' +
        HOME_SHARD + '/' + HOME_ROOM + ' and its owned spawn.');
      break;
    }
    Memory.__schemaVersion = nextVersion;
    console.log('[Memory] Migrated schema to version ' + nextVersion + '.');
  }
}

module.exports = { run, CURRENT_VERSION };
