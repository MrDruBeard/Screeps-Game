const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const filename = path.join(__dirname, '..', 'src', 'workforceDemand.js');
const source = fs.readFileSync(filename, 'utf8');
const moduleObject = { exports: {} };
const containers = [];
const context = {
  module: moduleObject,
  exports: moduleObject.exports,
  Game: { creeps: {} },
  WORK: 'work',
  CARRY: 'carry',
  FIND_SOURCES: 'sources',
  require(name) {
    if (name === 'utils') return { sourceContainers: () => containers };
    throw new Error('Unexpected module: ' + name);
  },
};
vm.runInNewContext(source, context, { filename });
const demand = moduleObject.exports;

function makeCreep(name, role, sourceId, body, options) {
  return Object.assign({
    name,
    memory: { home: 'W1N1', role, sourceId },
    body: body.map(type => ({ type, hits: 100 })),
    spawning: false,
    ticksToLive: 100,
  }, options || {});
}

function makeSource(id, x) {
  return { id, pos: { x, y: 10, inRangeTo(pos) { return Math.abs(this.x - pos.x) <= 1; } } };
}

test('miner demand is calculated per source and distinguishes spawning and replacement capacity', () => {
  containers.splice(0, containers.length, { pos: { x: 10, y: 10 } }, { pos: { x: 20, y: 10 } });
  context.Game.creeps = {
    m1: makeCreep('m1', 'miner', 's1', ['work', 'work', 'work']),
    m2: makeCreep('m2', 'miner', 's1', ['work', 'work'], { spawning: true }),
    m3: makeCreep('m3', 'miner', 's2', ['work', 'work', 'work', 'work', 'work'], { ticksToLive: 30 }),
  };
  const room = {
    name: 'W1N1',
    memory: { dist: { s1: 10, s2: 20 } },
    find: type => type === 'sources' ? [makeSource('s1', 10), makeSource('s2', 20)] : [],
  };
  const result = demand.getSummary(room);
  assert.equal(result.miners.sources[0].requiredWork, 5);
  assert.equal(result.miners.sources[0].activeWork, 3);
  assert.equal(result.miners.sources[0].spawningWork, 2);
  assert.equal(result.miners.sources[0].workGap, 0);
  assert.equal(result.miners.sources[1].nearReplacementWork, 5);
  assert.equal(result.miners.sources[1].workGap, 5);
  assert.equal(result.haulers.requiredCarry, 14);
});

test('hauler demand stays unknown when any source route distance is missing', () => {
  containers.splice(0, containers.length);
  context.Game.creeps = {
    h1: makeCreep('h1', 'hauler', undefined, ['carry', 'carry', 'carry']),
  };
  const room = {
    name: 'W1N1',
    memory: { dist: { s1: 10 } },
    find: type => type === 'sources' ? [makeSource('s1', 10), makeSource('s1', 20)] : [],
  };
  const result = demand.getSummary(room);
  assert.equal(result.haulers.requiredCarry, null);
  assert.equal(result.haulers.unmeasuredSources, 1);
  assert.equal(result.haulers.activeCarry, 3);
});

test('demand ignores creeps assigned to another home room and excludes destroyed body parts', () => {
  containers.splice(0, containers.length, { pos: { x: 10, y: 10 } });
  context.Game.creeps = {
    local: makeCreep('local', 'miner', 's1', ['work']),
    remote: Object.assign(makeCreep('remote', 'miner', 's1', ['work', 'work']), {
      memory: { home: 'W2N2', role: 'miner', sourceId: 's1' },
    }),
  };
  const room = {
    name: 'W1N1',
    memory: { dist: { s1: 5 } },
    find: type => type === 'sources' ? [makeSource('s1', 10)] : [],
  };
  const result = demand.getSummary(room);
  assert.equal(result.miners.sources[0].activeWork, 1);
  assert.equal(result.miners.sources[0].workGap, 4);
});
