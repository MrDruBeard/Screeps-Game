const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadSpawner(creeps = {}) {
  const module = { exports: {} };
  const context = {
    module,
    exports: module.exports,
    Game: { creeps, time: 100 },
    WORK: 'work',
    CARRY: 'carry',
    MOVE: 'move',
    TOUGH: 'tough',
    RANGED_ATTACK: 'ranged_attack',
    RESOURCE_ENERGY: 'energy',
    FIND_MY_SPAWNS: 1,
    FIND_HOSTILE_CREEPS: 2,
    FIND_SOURCES: 3,
    FIND_CONSTRUCTION_SITES: 4,
    FIND_MY_STRUCTURES: 5,
    FIND_STRUCTURES: 6,
    OK: 0,
    BODYPART_COST: { work: 100, carry: 50, move: 50, tough: 10, ranged_attack: 150 },
    _: { filter: (collection, fn) => Object.values(collection).filter(fn) },
    require(name) {
      if (name === 'utils') return { controllerContainer: () => null };
      if (name === 'diagnostics') return { record() {} };
      throw new Error('Unexpected module: ' + name);
    },
  };
  const filename = path.join(__dirname, '..', 'src', 'spawner.js');
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), context, { filename });
  return module.exports;
}

function creep(role, body, options = {}) {
  return Object.assign({
    memory: { home: 'W1N1', role },
    body: body.map(type => ({ type })),
    spawning: false,
    ticksToLive: 100,
  }, options);
}

test('upgraders use a one-WORK body so the shared energy cap is enforceable', () => {
  const spawner = loadSpawner();
  assert.equal(spawner.bodyUpgrader(300).join(','), 'work,carry,move');
  assert.equal(spawner.bodyUpgrader(150).length, 0);
});

test('builder workforce scales with active construction sites', () => {
  const spawner = loadSpawner();
  assert.equal(spawner.builderCount(0), 0);
  assert.equal(spawner.builderCount(2), 2);
  assert.equal(spawner.builderCount(4), 2);
  assert.equal(spawner.builderCount(5), 3);
  assert.equal(spawner.builderCount(5, true), 4);
  assert.deepEqual(Array.from(spawner.bodyBuilder(300)), ['work', 'work', 'carry', 'move']);
  assert.deepEqual(Array.from(spawner.bodyBuilder(200)), ['work', 'carry', 'move']);
  assert.deepEqual(Array.from(spawner.bodyBuilder(150)), []);
  assert.equal(spawner.upgraderCount(2), 2);
  assert.equal(spawner.upgraderCount(1), 1);
});

test('spawner fills builder demand before adding controller upgraders', () => {
  const miners = {
    miner1: creep('miner', ['work'], { memory: { home: 'W1N1', role: 'miner', sourceId: 's1' } }),
    miner2: creep('miner', ['work'], { memory: { home: 'W1N1', role: 'miner', sourceId: 's2' } }),
  };
  const hauler = creep('hauler', Array(10).fill('carry'));
  const gameCreeps = Object.assign({}, miners, { hauler });
  const spawner = loadSpawner(gameCreeps);
  const room = { name: 'W1N1', energyCapacityAvailable: 800, energyAvailable: 300, memory: { dist: { s1: 10, s2: 10 } } };
  const sources = [{ id: 's1' }, { id: 's2' }];

  const builderPlan = spawner.nextPlan(room, {}, sources, true, 3);
  assert.equal(builderPlan.role, 'builder');
  assert.equal(builderPlan.body.length, 3); // body uses currently available energy, not full capacity

  gameCreeps.builder1 = creep('builder', ['work', 'carry', 'move']);
  gameCreeps.builder2 = creep('builder', ['work', 'carry', 'move']);
  const upgraderPlan = spawner.nextPlan(room, {}, sources, true, 3);
  assert.equal(upgraderPlan.role, 'upgrader');
  assert.equal(upgraderPlan.body.length, 3);
});


test('reserve defender is a low-cost ranged unit', () => {
  const spawner = loadSpawner();
  assert.deepEqual(Array.from(spawner.bodyDefender(300)), ['tough', 'ranged_attack', 'move']);
  assert.deepEqual(Array.from(spawner.bodyDefender(200)), []);
});

test('Safe Mode activates only when a hostile is close to a critical owned structure', () => {
  const spawner = loadSpawner();
  let activations = 0;
  const structure = { structureType: 'spawn', pos: { x: 10, y: 10 } };
  const room = {
    controller: {
      safeMode: 0,
      safeModeAvailable: 1,
      activateSafeMode() { activations++; return 0; },
    },
    find(type) { return type === 5 ? [structure] : []; },
  };
  const distant = { pos: { inRangeTo: () => false } };
  const nearby = { pos: { inRangeTo: (pos, range) => range === 5 } };
  assert.equal(spawner.activateSafeModeIfThreatened(room, [distant]), false);
  assert.equal(activations, 0);
  assert.equal(spawner.activateSafeModeIfThreatened(room, [nearby]), true);
  assert.equal(activations, 1);
});

test('spawner creates one reserve defender after essential pre-container roles are staffed', () => {
  const creeps = {};
  for (let i = 0; i < 4; i++) creeps['harvester' + i] = creep('harvester', ['work', 'carry', 'move']);
  for (let i = 0; i < 2; i++) creeps['upgrader' + i] = creep('upgrader', ['work', 'carry', 'move']);
  const spawner = loadSpawner(creeps);
  let spawned = null;
  const spawn = { spawning: false, spawnCreep(body, name, options) { spawned = { body, name, options }; return 0; } };
  const sources = [1, 2].map(id => ({ id: 's' + id, pos: { findInRange: () => [] } }));
  const room = {
    name: 'W1N1', energyCapacityAvailable: 300, energyAvailable: 210, memory: {},
    find(type) {
      if (type === 1) return [spawn];
      if (type === 2) return [];
      if (type === 3) return sources;
      if (type === 4) return [];
      return [];
    },
  };
  spawner.run(room);
  assert.ok(spawned);
  assert.deepEqual(Array.from(spawned.body), ['tough', 'ranged_attack', 'move']);
  assert.equal(spawned.options.memory.role, 'defender');
});

test('pre-container setup prioritises harvesters, then builders, then upgraders', () => {
  const spawner = loadSpawner();
  const room = { name: 'W1N1', energyCapacityAvailable: 300, energyAvailable: 300, memory: {} };
  const sources = [{ id: 's1' }, { id: 's2' }];
  assert.equal(spawner.nextPlan(room, {}, sources, false, 2).role, 'harvester');
});


test('pre-container setup keeps one harvester per source and prioritises four builders', () => {
  const creeps = {
    harvester1: creep('harvester', ['work', 'carry', 'move']),
    harvester2: creep('harvester', ['work', 'carry', 'move']),
    builder1: creep('builder', ['work', 'carry', 'move']),
    builder2: creep('builder', ['work', 'carry', 'move']),
    builder3: creep('builder', ['work', 'carry', 'move']),
    upgrader1: creep('upgrader', ['work', 'carry', 'move']),
    upgrader2: creep('upgrader', ['work', 'carry', 'move']),
  };
  const spawner = loadSpawner(creeps);
  const room = { name: 'W1N1', energyCapacityAvailable: 300, energyAvailable: 300, memory: {} };
  const plan = spawner.nextPlan(room, {}, [{ id: 's1' }, { id: 's2' }], false, 5);
  assert.equal(plan.role, 'builder');
  assert.deepEqual(Array.from(plan.body), ['work', 'work', 'carry', 'move']);
});
