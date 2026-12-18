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
    RESOURCE_ENERGY: 'energy',
    BODYPART_COST: { work: 100, carry: 50, move: 50 },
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

test('pre-container setup prioritises harvesters, then builders, then upgraders', () => {
  const spawner = loadSpawner();
  const room = { name: 'W1N1', energyCapacityAvailable: 300, energyAvailable: 300, memory: {} };
  const sources = [{ id: 's1' }, { id: 's2' }];
  assert.equal(spawner.nextPlan(room, {}, sources, false, 2).role, 'harvester');
});
