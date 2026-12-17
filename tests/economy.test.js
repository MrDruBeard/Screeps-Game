const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const filename = path.join(__dirname, '..', 'src', 'economy.js');
const source = fs.readFileSync(filename, 'utf8');
const moduleObject = { exports: {} };
const context = {
  module: moduleObject,
  exports: moduleObject.exports,
  RESOURCE_ENERGY: 'energy',
  require(name) {
    if (name === 'utils') {
      return { sourceContainers: () => [], controllerContainer: () => null };
    }
    throw new Error('Unexpected module: ' + name);
  },
};
vm.runInNewContext(source, context, { filename });
const economy = moduleObject.exports;

function sample(tick, containerEnergy, droppedEnergy, structureEnergy) {
  return {
    tick,
    sourceCount: 2,
    sourceEnergy: 4000,
    sourceContainerEnergy: containerEnergy,
    sourceContainerCapacity: 4000,
    droppedEnergy,
    spawnEnergyAvailable: 250,
    spawnEnergyCapacity: 550,
    structureEnergy: Object.assign({
      spawn: 100, extension: 100, tower: 0, controllerContainer: 0, storage: 0,
    }, structureEnergy),
    creeps: {
      roles: { miner: 2, hauler: 1 },
      workParts: 10,
      carryParts: 8,
      spawning: 1,
      nearReplacement: 0,
      total: 3,
    },
  };
}

test('sample history is bounded to the configured maximum', () => {
  const memory = { samples: [] };
  for (let tick = 0; tick < economy.constants.MAX_SAMPLES + 3; tick++) {
    economy.appendSample(memory, sample(tick * 10, tick * 100, 0, {}));
  }
  assert.equal(memory.samples.length, economy.constants.MAX_SAMPLES);
  assert.equal(memory.samples[0].tick, 30);
  assert.equal(memory.lastSampleTick, 140);
  assert.equal(memory.version, 1);
});

test('summary identifies source containers filling and dropped energy accumulating', () => {
  const memory = {
    samples: [
      sample(10, 300, 20, {}),
      sample(20, 500, 80, {}),
      sample(30, 700, 160, {}),
    ],
  };
  const result = economy.summarize(memory);
  assert.equal(result.windowTicks, 20);
  assert.equal(result.sourceContainerDelta, 400);
  assert.equal(result.sourceContainerTrend, 'filling');
  assert.equal(result.droppedEnergyDelta, 140);
  assert.equal(result.droppedEnergyTrend, 'accumulating');
  assert.equal(result.creeps.roles.miner, 2);
});

test('summary reports container drawdown and only positive net replenishment', () => {
  const memory = {
    samples: [
      sample(10, 900, 100, { spawn: 200, extension: 100 }),
      sample(20, 500, 20, { spawn: 100, extension: 250, tower: 50 }),
    ],
  };
  const result = economy.summarize(memory);
  assert.equal(result.sourceContainerTrend, 'emptying');
  assert.equal(result.droppedEnergyTrend, 'clearing');
  assert.equal(JSON.stringify(result.netReplenishment), JSON.stringify({
    spawn: 0,
    extension: 150,
    tower: 50,
    controllerContainer: 0,
    storage: 0,
  }));
});

test('summary safely handles a missing or empty history', () => {
  assert.equal(economy.summarize(undefined), null);
  assert.equal(economy.summarize({ samples: [] }), null);
});
