const test = require('node:test');
const assert = require('node:assert/strict');

function loadMigrations(memory) {
  global.Memory = memory;
  global.Game = { shard: { name: 'shard1' }, rooms: {}, creeps: {}, time: 100 };
  global.FIND_MY_SPAWNS = 'mySpawns';
  delete require.cache[require.resolve('../src/migrations')];
  return require('../src/migrations');
}

test('initial migration creates required roots and preserves existing data', () => {
  const existingRoom = { economy: { version: 1, samples: [{ tick: 10 }] } };
  const existingCreep = { role: 'hauler', home: 'W1N1' };
  const memory = { rooms: { W1N1: existingRoom }, creeps: { Hauler1: existingCreep }, custom: 'keep' };
  const migrations = loadMigrations(memory);
  migrations.run();
  assert.equal(memory.__schemaVersion, migrations.CURRENT_VERSION);
  assert.equal(memory.rooms.W1N1, existingRoom);
  assert.equal(memory.creeps.Hauler1, existingCreep);
  assert.equal(memory.custom, 'keep');
});

test('migration initializes missing or malformed root containers', () => {
  const memory = { rooms: [], creeps: null };
  const migrations = loadMigrations(memory);
  migrations.run();
  assert.deepEqual(memory.creeps, {});
  assert.deepEqual(memory.rooms, {});
  assert.equal(memory.__schemaVersion, migrations.CURRENT_VERSION);
});

test('migration is idempotent and does not downgrade newer schemas', () => {
  const memory = { __schemaVersion: 1, rooms: { W1N1: { marker: true } } };
  const migrations = loadMigrations(memory);
  migrations.run();
  assert.deepEqual(memory.rooms.W1N1, { marker: true });
  memory.__schemaVersion = migrations.CURRENT_VERSION + 5;
  migrations.run();
  assert.equal(memory.__schemaVersion, migrations.CURRENT_VERSION + 5);
});

test('fresh shard3 colony reset clears old room and creep memory but preserves global settings', () => {
  const memory = {
    __schemaVersion: 1,
    rooms: { W9S31: { economy: { samples: [1] } }, W19N23: { planner: { old: true } } },
    creeps: { OldGuard: { role: 'defender', home: 'W9S31' } },
    customSetting: 'preserve',
  };
  const migrations = loadMigrations(memory);
  const liveCreep = { room: { name: 'W19N23' }, memory: { home: 'W19N23' } };
  global.Game = {
    shard: { name: 'shard3' }, time: 900,
    rooms: { W19N23: { controller: { my: true }, find: type => type === 'mySpawns' ? [{}] : [] } },
    creeps: { NewWorker: liveCreep },
  };

  migrations.run();

  assert.deepEqual(Object.keys(memory.rooms), ['W19N23']);
  assert.deepEqual(memory.rooms.W19N23, {});
  assert.deepEqual(memory.creeps, {});
  assert.equal(memory.customSetting, 'preserve');
  assert.deepEqual(memory.__colony, {
    shard: 'shard3', homeRoom: 'W19N23', initializedAt: 900, resetVersion: 1,
  });
  assert.equal(memory.__schemaVersion, migrations.CURRENT_VERSION);
});

test('shard3 reset waits for the owned spawn before completing migration', () => {
  const memory = {
    __schemaVersion: 1,
    rooms: { oldRoom: { keepUntilReady: true } },
    creeps: { OldCreep: { role: 'hauler' } },
  };
  const migrations = loadMigrations(memory);
  global.Game = { shard: { name: 'shard3' }, time: 10, rooms: {}, creeps: {} };

  migrations.run();
  assert.equal(memory.__schemaVersion, 1);
  assert.ok(memory.rooms.oldRoom);

  global.Game.rooms.W19N23 = {
    controller: { my: true }, find: type => type === 'mySpawns' ? [{}] : [],
  };
  migrations.run();
  assert.equal(memory.__schemaVersion, migrations.CURRENT_VERSION);
  assert.deepEqual(Object.keys(memory.rooms), ['W19N23']);
});

test('shard3 reset does not run on other shards', () => {
  const memory = { __schemaVersion: 1, rooms: { W9S31: { keep: true } }, creeps: {} };
  const migrations = loadMigrations(memory);
  global.Game = { shard: { name: 'shard1' }, rooms: {}, creeps: {} };
  migrations.run();
  assert.ok(memory.rooms.W9S31);
  assert.equal(memory.__colony, undefined);
});
