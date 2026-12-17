const test = require('node:test');
const assert = require('node:assert/strict');

function loadMigrations(memory) {
  global.Memory = memory;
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
