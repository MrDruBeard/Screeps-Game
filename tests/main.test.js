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
    module, exports: module.exports, Game: game, Memory: memory,
    require(name) {
      if (!(name in stubs)) throw new Error('Unexpected module: ' + name);
      return stubs[name];
    },
  };
  vm.runInNewContext(source, context, { filename });
  return module.exports;
}

test('main loop runs adaptive roads and keeps the planner fallback conditional', () => {
  const calls = [];
  const stubs = {
    planner: { run: (room, options) => calls.push(['planner', room.name, options.skipFallbackRoads]) },
    spawner: { run: room => calls.push(['spawner', room.name]) },
    economy: { run: room => calls.push(['economy', room.name]) },
    economicPolicy: { run: room => calls.push(['economic-policy', room.name]) },
    reporter: { run: () => calls.push(['reporter']) },
    traffic: {
      run() {},
      hasRoadCandidates: () => true,
      drawHeatmap: room => calls.push(['heatmap', room.name]),
      planAdaptiveRoads: () => calls.push(['adaptive-roads']),
      reportCandidates() {},
      drawHeatmap() {},
    },
    'role.harvester': { run: creep => calls.push(['harvester', creep.name]) },
    'role.upgrader': { run() {} },
    'role.builder': { run() {} },
    'role.miner': { run() {} },
    'role.hauler': { run() {} },
  };
  const ownedRoom = { name: 'W1N1', controller: { my: true } };
  const neutralRoom = { name: 'W2N2', controller: { my: false } };
  const game = {
    rooms: { W1N1: ownedRoom, W2N2: neutralRoom },
    creeps: { alive: { name: 'alive', memory: { role: 'harvester' } } },
  };
  const memory = { creeps: { alive: {}, dead: {} } };

  loadMain(stubs, game, memory).loop();
  assert.deepEqual(Object.keys(memory.creeps), ['alive']);
  assert.deepEqual(calls, [
    ['heatmap', 'W1N1'],
    ['planner', 'W1N1', true],
    ['adaptive-roads'],
    ['economy', 'W1N1'],
    ['economic-policy', 'W1N1'],
    ['spawner', 'W1N1'],
    ['harvester', 'alive'],
    ['reporter'],
  ]);
});

test('main loop falls back to original road planner when adaptive candidates are unavailable', () => {
  const calls = [];
  const stubs = {
    planner: { run: (room, options) => calls.push(options.skipFallbackRoads) },
    spawner: { run() {} },
    economy: { run() {} },
    economicPolicy: { run() {} },
    reporter: { run() {} },
    traffic: { run() {}, hasRoadCandidates: () => false, planAdaptiveRoads() {}, reportCandidates() {}, drawHeatmap() {} },
    'role.harvester': { run() {} },
    'role.upgrader': { run() {} },
    'role.builder': { run() {} },
    'role.miner': { run() {} },
    'role.hauler': { run() {} },
  };
  loadMain(stubs, { rooms: { W1N1: { name: 'W1N1', controller: { my: true } } }, creeps: {} },
    { creeps: {} }).loop();
  assert.equal(calls[0], false);
});
