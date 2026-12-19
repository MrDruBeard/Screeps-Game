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
    if (name === 'workforceDemand') return { getSummary: () => null };
    if (name === 'upgradeBudget') return { getSummary: () => ({ budget: 2, spent: 0, remaining: 2, share: 0.1 }) };
    throw new Error('Unexpected module: ' + name);
  },
};
vm.runInNewContext(source, context, { filename });
const economy = moduleObject.exports;

function sample(tick, containerEnergy, droppedEnergy, structureEnergy, performance) {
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
    performance: performance === undefined ? { cpuUsed: 4, cpuLimit: 20, cpuBucket: 9000, memoryBytes: 50000 } : performance,
  };
}

test('economy sampling is configured for a bounded multi-hour window', () => {
  assert.equal(economy.constants.SAMPLE_INTERVAL, 100);
  assert.equal(economy.constants.MAX_SAMPLES, 250);
});

test('sample history is bounded to the configured maximum', () => {
  const memory = { samples: [] };
  for (let tick = 0; tick < economy.constants.MAX_SAMPLES + 3; tick++) {
    economy.appendSample(memory, sample(tick * 100, tick * 100, 0, {}));
  }
  assert.equal(memory.samples.length, economy.constants.MAX_SAMPLES);
  assert.equal(memory.samples[0].tick, 300);
  assert.equal(memory.lastSampleTick, 25200);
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

test('summary reports latest and rolling performance measurements', () => {
  const memory = {
    samples: [
      sample(100, 300, 0, {}, { cpuUsed: 4, cpuLimit: 20, cpuBucket: 9000, memoryBytes: 50000 }),
      sample(200, 400, 0, {}, { cpuUsed: 6, cpuLimit: 20, cpuBucket: 7000, memoryBytes: 60000 }),
    ],
  };
  const performance = economy.summarize(memory).performance;
  assert.equal(performance.averageCpuUsed, 5);
  assert.equal(performance.minimumCpuBucket, 7000);
  assert.equal(performance.maximumMemoryBytes, 60000);
  assert.equal(performance.latest.cpuUsed, 6);
});

test('summary remains compatible with legacy samples without performance data', () => {
  const result = economy.summarize({ samples: [sample(10, 100, 0, {}, null)] });
  assert.equal(result.performance, null);
});

test('summary preserves bounded dropped-pile and delivery-capacity observations', () => {
  const logistics = { droppedPiles: [{ x: 4, y: 5, amount: 250 }], droppedPilesOmitted: 2,
    deliveryCapacity: { free: { spawn: 0 }, capacity: { spawn: 300 }, totalFree: 0, totalCapacity: 300 } };
  const result = economy.summarize({ samples: [Object.assign(sample(10, 100, 250, {}), { logistics })] });
  assert.deepEqual(JSON.parse(JSON.stringify(result.logistics)), logistics);
});

test('summary safely handles a missing or empty history', () => {
  assert.equal(economy.summarize(undefined), null);
  assert.equal(economy.summarize({ samples: [] }), null);
});

test('source stocks use unique adjacency and retain only four observations', () => {
  const sources = ['a','b'].map(id => ({ id, energy: 2000, pos: { inRangeTo: p => p.includes(id) } }));
  const store = { energy: 2000, getCapacity: () => 2000 };
  const stocks = economy.sourceStocks(sources, [{ id:'c', pos:'a', store }, { id:'d', pos:'ab', store }],
    [{pos:'b', amount:20},{pos:'ab',amount:500}]);
  assert.equal(stocks[0].containers.length, 1);
  assert.equal(stocks[0].containers[0].energy, 2000);
  assert.equal(stocks[1].containers.length, 0);
  assert.equal(stocks[1].nearbyDrops, 20);
  const m = { samples: [{ tick: 1, legacy: true }] };
  for (let tick = 100; tick <= 600; tick += 100) economy.appendSample(m, { tick, sourceStocks: stocks });
  assert.equal(m.samples.filter(s => s.sourceStocks).length, 4);
  assert.equal(m.samples[0].legacy, true);
});

test('miner timing observes home slots, queue and last survivor without retaining identities', () => {
  const miner = { memory: { home: 'W1N1', role: 'miner', sourceId: 's1' }, ticksToLive: 45 };
  context.Game = { time: 900, creeps: {
    a: miner, b: { ...miner, ticksToLive: 90 }, c: { ...miner, spawning: true },
    other: { ...miner, memory: { ...miner.memory, home: 'W2N2' } },
  } };
  context.FIND_MY_SPAWNS = 'spawns';
  const room = { name: 'W1N1', memory: { dist: { s1: 17 } },
    find: type => type === 'spawns' ? [{ spawning: { remainingTime: 10 } }, {}] : [] };
  const timing = economy.minerTiming(room, [{ id: 's1' }, { id: 's2' }]);
  assert.deepEqual(JSON.parse(JSON.stringify(timing)), {
    tick: 900, queues: [10, 0], slots: [
      { source: 's1', active: 2, spawning: 1, ttl: 90, distance: 17, away: false },
      { source: 's2', active: 0, spawning: 0, ttl: null, distance: null, away: false },
    ],
  });
  const memory = {};
  economy.appendSample(memory, { tick: 900, minerTiming: timing });
  economy.appendSample(memory, { tick: 1000, minerTiming: timing });
  assert.equal(memory.samples[0].minerTiming, undefined);
  assert.equal(memory.samples[1].minerTiming, timing);
});
