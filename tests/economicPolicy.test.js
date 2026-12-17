const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const filename = path.join(__dirname, '..', 'src', 'economicPolicy.js');
const source = fs.readFileSync(filename, 'utf8');
const moduleObject = { exports: {} };
vm.runInNewContext(source, { module: moduleObject, exports: moduleObject.exports, require(name) { if (name === 'diagnostics') return { record() {} }; throw new Error('Unexpected module: ' + name); } }, { filename });
const policy = moduleObject.exports;

function stats(overrides) {
  return Object.assign({
    sourceCount: 2,
    sourceContainerCapacity: 4000,
    sourceContainerTrend: 'stable',
    droppedEnergyTrend: 'stable',
    spawnEnergyAvailable: 400,
    spawnEnergyCapacity: 550,
    structureEnergy: { controllerContainer: 0, storage: 0 },
    creeps: { roles: { miner: 2, hauler: 1, harvester: 0 }, total: 3 },
  }, overrides);
}

test('classifies setup when source infrastructure is not ready', () => {
  assert.equal(policy.classify(stats({ sourceContainerCapacity: 0 })).state, 'setup/transition');
  assert.equal(policy.classify(null).state, 'setup/transition');
});

test('classifies emergency recovery when spawn energy is critical and delivery is failing', () => {
  const result = policy.classify(stats({ spawnEnergyAvailable: 20, sourceContainerTrend: 'emptying' }));
  assert.equal(result.state, 'emergency recovery');
  assert.ok(result.reasons.length > 0);
});

test('classifies constrained, balanced growth, and surplus conditions', () => {
  assert.equal(policy.classify(stats({ spawnEnergyAvailable: 100 })).state, 'constrained');
  assert.equal(policy.classify(stats({ spawnEnergyAvailable: 400 })).state, 'balanced growth');
  assert.equal(policy.classify(stats({
    spawnEnergyAvailable: 500,
    structureEnergy: { controllerContainer: 700, storage: 500 },
  })).state, 'surplus');
});

test('ordinary state changes require two consecutive confirmations', () => {
  const first = policy.transition('balanced growth', { state: 'constrained' }, null);
  assert.equal(first.state, 'balanced growth');
  assert.equal(first.candidateCount, 1);
  const second = policy.transition('balanced growth', { state: 'constrained' }, first.candidate);
  assert.equal(second.state, 'constrained');
  assert.equal(second.changed, true);
});

test('emergency and setup states bypass ordinary hysteresis', () => {
  assert.equal(policy.transition('surplus', { state: 'emergency recovery' }, null).state, 'emergency recovery');
  assert.equal(policy.transition('surplus', { state: 'setup/transition' }, null).state, 'setup/transition');
});

test('returning to the current state clears a pending transition', () => {
  const result = policy.transition('balanced growth', { state: 'balanced growth' }, { state: 'constrained', count: 1 });
  assert.equal(result.candidate, null);
  assert.equal(result.candidateCount, 0);
});
