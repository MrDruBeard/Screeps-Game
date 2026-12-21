const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadMain(stubs, game, memory) {
  stubs = { infrastructureMaintenance: { credit() {} }, visualSettings: require('../src/visualSettings'), defense: { run() { return []; }, retreat() { return false; } }, expedition: {}, 'role.repairer': { run() {} }, ...stubs };
  const filename = path.join(__dirname, '..', 'src', 'main.js');
  const source = fs.readFileSync(filename, 'utf8');
  const module = { exports: {} };
  const context = {
    module, exports: module.exports, Game: game, Memory: memory, global: {},
    require(name) {
      if (!(name in stubs)) throw new Error('Unexpected module: ' + name);
      return stubs[name];
    },
  };
  vm.runInNewContext(source, context, { filename });
  return module.exports;
}

function migrationStub(calls) { return { run: () => calls.push(['migrations']) }; }

test('main loop runs migrations before other systems and invokes guarded road construction', () => {
  const calls = [];
  const stubs = {
    migrations: migrationStub(calls),
    planner: { run: (room, options) => calls.push(['planner', room.name, options.skipFallbackRoads]) },
    spawner: { run: room => calls.push(['spawner', room.name]) },
    economy: { run: room => calls.push(['economy', room.name]) },
    economicPolicy: { run: room => calls.push(['economic-policy', room.name]) },
    reporter: { run: () => calls.push(['reporter']) },
    traffic: {
      run() {},
      drawPlans: room => calls.push(['plans', room.name]),
      planAdaptiveRoads: room => calls.push(['adaptive-roads', room.name]),
      recordCandidateSnapshot: room => calls.push(['candidate-snapshot', room.name]),
      reportCandidates: room => calls.push(['report-candidates', room.name]),
      sampleRoadOutcomes: room => calls.push(['road-outcome-sample', room.name]),
    },
    'role.harvester': { run: creep => calls.push(['harvester', creep.name]) },
    'role.upgrader': { run() {} }, 'role.builder': { run() {} },
    'role.miner': { run() {} }, 'role.hauler': { run() {} }, 'role.defender': { run() {} },
  };
  const ownedRoom = { name: 'W1N1', controller: { my: true }, memory: { traffic: { lastDashboardSnapshot: 1000 } } };
  const neutralRoom = { name: 'W2N2', controller: { my: false } };
  const game = { time: 1000, rooms: { W1N1: ownedRoom, W2N2: neutralRoom }, creeps: { alive: { name: 'alive', memory: { role: 'harvester' } } } };
  const memory = { creeps: { alive: {}, dead: {} } };

  loadMain(stubs, game, memory).loop();
  assert.deepEqual(Object.keys(memory.creeps), ['alive']);
  assert.deepEqual(calls, [
    ['migrations'], ['planner', 'W1N1', true], ['candidate-snapshot', 'W1N1'],
    ['adaptive-roads', 'W1N1'], ['report-candidates', 'W1N1'],
    ['road-outcome-sample', 'W1N1'], ['plans', 'W1N1'],
    ['economy', 'W1N1'], ['economic-policy', 'W1N1'], ['spawner', 'W1N1'],
    ['harvester', 'alive'], ['reporter'],
  ]);
});

test('main loop keeps legacy bulk road placement disabled when traffic candidates are unavailable', () => {
  const calls = [];
  const stubs = {
    migrations: migrationStub(calls),
    memoryManager: { run: () => calls.push(['memory-manager']) },
    planner: { run: (room, options) => calls.push(['planner', options.skipFallbackRoads]) },
    spawner: { run() {} }, economy: { run() {} }, economicPolicy: { run() {} }, reporter: { run() {} },
    traffic: { run() {}, planAdaptiveRoads() {}, recordCandidateSnapshot() {}, reportCandidates() {}, sampleRoadOutcomes() {}, drawPlans() {} },
    'role.harvester': { run() {} }, 'role.upgrader': { run() {} }, 'role.builder': { run() {} },
    'role.miner': { run() {} }, 'role.hauler': { run() {} }, 'role.defender': { run() {} },
  };
  loadMain(stubs, { time: 1000, rooms: { W1N1: { name: 'W1N1', controller: { my: true }, memory: { traffic: { lastDashboardSnapshot: 1000 } } } }, creeps: {} }, { creeps: {} }).loop();
  assert.deepEqual(calls, [['migrations'], ['planner', true]]);
});

test('main loop registers the defender role', () => {
  const stubs = {
    migrations: { run() {} }, planner: { run() {} }, spawner: { run() {} },
    economy: { run() {} }, economicPolicy: { run() {} }, reporter: { run() {} },
    traffic: { run() {}, planAdaptiveRoads() {}, recordCandidateSnapshot() {}, sampleRoadOutcomes() {}, reportCandidates() {}, drawPlans() {} },
    'role.harvester': { run() {} }, 'role.upgrader': { run() {} }, 'role.builder': { run() {} },
    'role.miner': { run() {} }, 'role.hauler': { run() {} },
    'role.defender': { run: creep => { creep.defenderRan = true; } },
  };
  const creep = { memory: { role: 'defender' } };
  const game = { time: 1000, rooms: {}, creeps: { guard: creep } };
  loadMain(stubs, game, { creeps: { guard: {} } }).loop();
  assert.equal(creep.defenderRan, true);
});
