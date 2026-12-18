const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const moduleObject = { exports: {} };
const game = { time: 100 };
const context = {
  module: moduleObject,
  exports: moduleObject.exports,
  Game: game,
  RESOURCE_ENERGY: 'energy',
  FIND_SOURCES: 'sources',
  WORK: 'work',
  OK: 0,
  ERR_NOT_IN_RANGE: -9,
  require(name) {
    if (name !== 'activity') throw new Error('Unexpected module: ' + name);
    return { recordResult() {}, travel() {} };
  },
};
const filename = path.join(__dirname, '..', 'src', 'upgradeBudget.js');
vm.runInNewContext(fs.readFileSync(filename, 'utf8'), context, { filename });
const budget = moduleObject.exports;

function makeRoom(sourceCount = 2) {
  return {
    name: 'W1N1',
    memory: {},
    controller: {},
    find(type) { return type === 'sources' ? Array.from({ length: sourceCount }, (_, i) => ({ id: 's' + i })) : []; },
  };
}

function makeCreep(room, workParts, energy, result = 0) {
  const creep = {
    room,
    body: Array.from({ length: workParts }, () => ({ type: 'work', hits: 100 })),
    store: { energy },
    calls: 0,
    moves: 0,
    upgradeController() { this.calls++; return result; },
    moveTo() { this.moves++; },
  };
  return creep;
}

test('controller upgrade budget is ten percent of estimated source regeneration', () => {
  const room = makeRoom(2);
  const summary = budget.getSummary(room);
  assert.equal(summary.estimatedIncomePerTick, 20);
  assert.equal(summary.budget, 2);
  assert.equal(summary.share, 0.1);
});

test('all upgraders share one room-wide per-tick energy cap', () => {
  const room = makeRoom(2);
  const first = makeCreep(room, 2, 2);
  const second = makeCreep(room, 1, 10);

  assert.equal(budget.run(first), true);
  assert.equal(budget.run(second), false);
  assert.equal(first.calls, 1);
  assert.equal(second.calls, 0);
  assert.equal(room.memory.controllerUpgradeBudget.spent, 2);
});

test('upgrade budget resets on the next game tick', () => {
  const room = makeRoom(2);
  assert.equal(budget.run(makeCreep(room, 2, 2)), true);
  game.time++;
  const next = makeCreep(room, 1, 1);
  assert.equal(budget.run(next), true);
  assert.equal(room.memory.controllerUpgradeBudget.tick, game.time);
  assert.equal(room.memory.controllerUpgradeBudget.spent, 1);
});

test('out-of-range upgrade moves toward the controller without spending budget', () => {
  const room = makeRoom(2);
  const creep = makeCreep(room, 1, 10, -9);
  assert.equal(budget.run(creep), false);
  assert.equal(creep.moves, 1);
  assert.equal(room.memory.controllerUpgradeBudget.spent, 0);
});

test('one source receives a one-energy-per-tick upgrade budget', () => {
  const room = makeRoom(1);
  assert.equal(budget.getSummary(room).budget, 1);
});
