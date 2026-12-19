'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { minerWindow } = require('../scripts/miner-window');

function sample(gap = 10, fullTicks = 25, source = 'west') {
  return { shard:'shard3', rooms:[{ room:'home', spawnRefills:[
    { role:'builder', tick:70, fullTicks }, { role:'miner', tick:100, cost:550, fullTicks:12 }
  ], minerArrivals:{ version:1, observations:[{ source, purchaseTick:100,
    firstHarvestTick:160, purchaseToHarvest:60, fatigue:20, noHarvestTicks:gap }] } }] };
}

test('overlap enriches unknowns once in either order', () => {
  const a = sample(null, null), b = sample();
  const report = minerWindow([a,b], 'home', 8);
  assert.deepEqual(report, minerWindow([b,a], 'home', 8));
  assert.equal(report.repeats, 1);
  assert.equal(report.sources[0].gap, 10);
  assert.equal(report.sources[0].remainingGap, 2);
  assert.equal(report.sources[0].rows[0].beforeFullBy, 3);
});

test('zero, missing and excess lead stay distinct', () => {
  const run = gap => minerWindow([sample(gap,null)], 'home', 12).sources[0];
  assert.equal(run(null).remainingGap, null);
  assert.equal(run(null).rows[0].beforeFullBy, null);
  assert.equal(run(0).excessAdvance, 12);
  assert.equal(run(10).excessAdvance, 2);
  assert.equal(run(10).remainingGap, 0);
});

test('exclude contradictory timing, ambiguous assignment and conflicting cost', () => {
  const changed = sample();
  changed.rooms[0].spawnRefills[1].cost = 350;
  for (const other of [sample(11), sample(10,25,'east'), changed])
    assert.deepEqual(minerWindow([sample(),other,sample()], 'home').sources, []);
});

test('flag an advance onto a previous purchase and reject invalid scopes', () => {
  const row = minerWindow([sample()], 'home', 30).sources[0].rows[0];
  assert.equal(row.crossesPurchase, true);
  assert.equal(row.beforeFullBy, null);
  assert.throws(() => minerWindow([sample()], 'other'));
  assert.throws(() => minerWindow([sample(), { ...sample(), shard:'shard2' }], 'home'));
  assert.throws(() => minerWindow([sample()], 'home', -1));
});

test('legacy summaries and broken clocks cannot create a measured zero', () => {
  const a = sample(), b = sample();
  delete a.rooms[0].minerArrivals;
  b.rooms[0].minerArrivals.observations[0].firstHarvestTick++;
  assert.equal(minerWindow([a,b], 'home').skipped, 2);
});
