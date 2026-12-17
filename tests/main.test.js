const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadMain(stubs, game, memory) {
  const filename = path.join(__dirname, '..', 'src', 'main.js');
  const source = fs.readFileSync(filename, 'utf8');
  const module = { exports: {} };
  const context = {
    module,
    exports: module.exports,
    Game: game,
    Memory: memory,
    require(name) {
      if (!(name in stubs)) throw new Error('Unexpected module: ' + name);
      return stubs[name];
    },
  };
  vm.runInNewContext(source, context, { filename });
  return module.exports;
}

test('main loop removes dead creep memory and runs owned-room managers', () => {
  const calls = [];
  const stubs = {
    planner: { run: room => calls.push(['planner', room.name]) },
    spawner: { run: room => calls.push(['spawner', room.name]) },
    reporter: { run: () => calls.push(['reporter']) },
    traffic: { run() {}, reportCandidates() {}, buildAdaptiveRoads() {}, drawHeatmap() {}, getSummary() { return { moves: 0, trackedTiles: 0 }; } },
    'role.harvester': { run: creep => calls.push(['harvester', creep.name]) },
    'role.upgrader': { run: () => calls.push(['upgrader']) },
    'role.builder': { run: () => calls.push(['builder']) },
    'role.miner': { run: () => calls.push(['miner']) },
    'role.hauler': { run: () => calls.push(['hauler']) },
  };

  const ownedRoom = { name: 'W1N1', controller: { my: true } };
  const neutralRoom = { name: 'W2N2', controller: { my: false } };
  const game = {
    rooms: { W1N1: ownedRoom, W2N2: neutralRoom },
    creeps: {
      alive: { name: 'alive', memory: { role: 'harvester' } },
      unknown: { name: 'unknown', memory: { role: 'unassigned' } },
    },
  };
  const memory = { creeps: { alive: {}, dead: {} } };

  loadMain(stubs, game, memory).loop();

  assert.deepEqual(Object.keys(memory.creeps), ['alive']);
  assert.deepEqual(calls, [
    ['planner', 'W1N1'],
    ['spawner', 'W1N1'],
    ['harvester', 'alive'],
    ['reporter'],
  ]);
});

test('main loop safely ignores creeps with unknown roles', () => {
  const calls = [];
  const stubs = {
    planner: { run() {} },
    spawner: { run() {} },
    reporter: { run: () => calls.push('reporter') },
    traffic: { run() {}, reportCandidates() {}, getSummary() { return { moves: 0, trackedTiles: 0 }; } },
    'role.harvester': { run() {} },
    'role.upgrader': { run() {} },
    'role.builder': { run() {} },
    'role.miner': { run() {} },
    'role.hauler': { run() {} },
  };
  const game = {
    rooms: {},
    creeps: { orphan: { name: 'orphan', memory: { role: 'missing-role' } } },
  };

  loadMain(stubs, game, { creeps: { orphan: {} } }).loop();
  assert.deepEqual(calls, ['reporter']);
});
