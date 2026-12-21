'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { roomDemand, comparePlan } = require('../scripts/room-demand');

function fixture() {
  return {
    miners: { sources: ['b', 'a'].map(id => ({ id, hasContainer: true, requiredWork: 5,
      activeWork: 0, spawningWork: 0, nearReplacementWork: 5 })) },
    haulers: { requiredCarry: 15, activeCarry: 8, spawningCarry: 7, nearReplacementCarry: 4 },
  };
}
const plan = (summary, ids = ['a', 'b']) => roomDemand('W19N23', ids, summary);

test('stable targets, one request per gap and no double-counted spawning or expiring parts', () => {
  const input = fixture();
  const original = structuredClone(input);
  const result = plan(input);
  assert.deepEqual(input, original);
  input.miners.sources.reverse();
  assert.deepEqual(plan(input, ['b', 'a']), result);
  assert.deepEqual(result.requests.map(r => r.target), ['a', 'b']);
  assert.deepEqual(result.assignment, { room: 'W19N23', role: 'miner', target: 'a', unit: 'WORK', gap: 5 });
  assert.equal(result.demand[2].gap, 0);
  assert.equal(result.demand[2].nearReplacement, 4);
  assert.equal(comparePlan(result, { role: 'miner', memory: { sourceId: 'b' } }), 'different-target');
  assert.equal(comparePlan(result, { role: 'hauler' }), 'different-role');
  assert.equal(comparePlan(result, { role: 'builder' }), 'outside-scope');
  assert.equal(comparePlan(result, undefined), 'unavailable');
});

test('missing, invalid and duplicate observations cannot authorize an assignment', () => {
  for (const ids of [[], ['a', 'a'], ['a', 'gone'], ['a', null], ['a', 'b', 'c', 'd'], Array(2)]) {
    assert.equal(plan(fixture(), ids).assignment, null);
  }
  assert.equal(plan(undefined).status, 'missing-sources');
  const input = fixture();
  input.miners.sources[0].id = 'a';
  assert.equal(plan(input).status, 'missing-sources');
  input.miners.sources[0].id = 'b';
  input.miners.sources[0].hasContainer = false;
  assert.equal(plan(input).status, 'bootstrap');
});

test('missing routes and invalid capacities remain unknown even with known shortages', () => {
  for (const value of [undefined, null, NaN, -1, 2.5, Infinity, '5']) {
    const input = fixture();
    input.haulers.requiredCarry = value;
    const result = plan(input);
    assert.equal(result.demand[2].gap, null);
    assert.equal(result.assignment, null);
    assert.equal(comparePlan(result, null), 'unavailable');
  }
});

test('empty slots precede partial capacity and output stays bounded by targets', () => {
  const input = fixture();
  input.miners.sources.push({ ...input.miners.sources[0], id: 'c' });
  input.haulers.activeCarry = input.haulers.spawningCarry = 0;
  for (const source of input.miners.sources) source.activeWork = 3;
  const result = plan(input, ['b', 'c', 'a']);
  assert.equal(result.assignment.role, 'hauler');
  assert.equal(result.requests.length, 4);
  assert.equal(result.requests[1].gap, 2);
});

test('route observations cannot cross source sets or count one route twice', () => {
  const input = fixture();
  input.haulers.requiredCarryBySource = [{ id: 'a' }, { id: 'a' }];
  assert.equal(plan(input).status, 'invalid-routes');
  input.haulers.requiredCarryBySource[1].id = 'b';
  assert.equal(plan(input).status, 'ready');
});

test('full coverage remains idle, distinguishing legacy replacements from missing evidence', () => {
  const input = fixture();
  for (const source of input.miners.sources) source.spawningWork = 5;
  const result = plan(input);
  assert.deepEqual(result.requests, []);
  assert.equal(comparePlan(result, null), 'agree');
  assert.equal(comparePlan(result, { role: 'miner', memory: { sourceId: 'a' } }), 'legacy-only');
});
