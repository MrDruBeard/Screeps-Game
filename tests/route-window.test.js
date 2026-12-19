'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { routeWindow } = require('../scripts/route-window');

function frames() {
  return [
    ['pickup', 0, 10, { targetX: 9, targetY: 5, targetType: 'energy' }],
    ['travel', 100, 10], ['travel', 100, 11, { fatigued: true }],
    ['travel', 100, 11], ['idle', 100, 11, { detail: 'no-delivery' }],
    ['transfer', 100, 11, { targetX: 12, targetY: 5, targetType: 'container' }],
    ['transfer', 50, 11, { targetX: 12, targetY: 5, targetType: 'container' }],
    ['travel', 0, 11], ['withdraw', 0, 10, { targetX: 9, targetY: 5, targetType: 'container' }],
    ['idle', 100, 10],
  ].map(([action, cargoEnergy, x, extra], i) => ({ tick: 100 + i,
    creeps: [{ key: 'a', role: 'hauler', cargoCapacity: 100, x, y: 5, action, cargoEnergy, ...extra }] }));
}

function archive(creepFrames, tick = 100) {
  return { shard: 'shard3', rooms: [{ room: 'W1N1', layout: { tick, creepFrames,
    sources: [{ x: 8, y: 5 }], structures: [{ x: 11, y: 5, type: 'road' }],
    terrainMap: '2'.repeat(2500) } }] };
}

test('stitch partial deliveries across overlapping out-of-order snapshots without duplicate cycles', () => {
  const list = frames();
  const result = routeWindow([archive(list.slice(4)), archive(list.slice(0,7))], 'W1N1');
  assert.equal(result.repeatedFrames, 3);
  assert.equal(result.frames, 10);
  assert.equal(result.completed, 1);
  assert.equal(result.interrupted, 1);
  const [r] = result.routes;
  assert.equal(r.adjacentSource, '8,5');
  assert.equal(r.destination, 'container@12,5');
  assert.equal(r.nextPickup, 'container@9,5');
  assert.equal(r.medianTicks, 8);
  assert.equal(r.p90Ticks, 8);
  assert.deepEqual(r.totals, { elapsed: 8, delivered: 100, waiting: 1, fatigue: 1,
    stationary: 1, loadedMoves: 1, emptyMoves: 1, road: 1, plain: 0, swamp: 1, unknown: 0 });
});

test('exclude gaps, replaced workers, changes in capacity, unexpected cargo loss and mixed pickups', () => {
  for (const change of [
    list => list.splice(4, 1),
    list => { list[3].creeps[0].key = 'b'; },
    list => { list[3].creeps[0].cargoCapacity = 200; },
    list => { list[3].creeps[0].cargoEnergy = 50; },
    list => { list[6].creeps[0].action = 'pickup'; list[7].creeps[0].cargoEnergy = 100; },
    list => { list[3].creeps[0].spawning = true; },
    list => { list[4].creeps[0].x = 22; },
    list => { list[4].creeps[0].cargoEnergy = null; },
    list => list.pop(),
  ]) {
    const list = frames();
    change(list);
    assert.equal(routeWindow([archive(list)], 'W1N1').completed, 0);
  }
});

test('conflicting observations break continuity and mismatched shards are rejected', () => {
  const other = frames();
  other[3].creeps[0].x++;
  const result = routeWindow([archive(frames()), archive(other)], 'W1N1');
  assert.equal(result.conflictingFrames, 1);
  assert.equal(result.completed, 0);
  assert.throws(() => routeWindow([archive(frames()), { ...archive(frames()), shard:'shard2' }], 'W1N1'));
});

test('never project future or stale road layouts backward or assign ambiguous sources', () => {
  for (const tick of [1, 110]) {
    const input = archive(frames(), tick);
    input.rooms[0].layout.sources.push({ x: 9, y: 6 });
    const [route] = routeWindow([input], 'W1N1').routes;
    assert.equal(route.totals.unknown, 2);
    assert.equal(route.totals.road, 0);
    assert.equal(route.adjacentSource, null);
  }
});

test('a worker appearing twice in one frame is excluded and empty history is not a measurement', () => {
  const list = frames();
  list[4].creeps.push({ ...list[4].creeps[0] });
  const result = routeWindow([archive(list)], 'W1N1');
  assert.equal(result.completed, 0);
  assert.equal(result.conflictingFrames, 1);
  assert.throws(() => routeWindow([archive([])], 'W1N1'), /No usable/);
});

function transferPair() {
  const a = { ...frames()[5].creeps[0], targetType:'extension' };
  const b = { ...a, key:'b' };
  return [{ tick:10, creeps:[a,b] }, { tick:11, creeps:[
    { ...a, action:'idle', cargoEnergy:50 }, { ...b, action:'idle' }] }];
}

test('one shared extension, one partial delivery and one unchanged cargo across overlaps', () => {
  const pair = transferPair();
  const report = routeWindow([archive(pair), archive(pair.slice(0,1))], 'W1N1');
  assert.deepEqual(report.deliveryTargets, [{ type:'extension', mode:'multiple-transfers',
    targetTicks:1, travelTicks:0, attempts:2, unknown:0, unchanged:1, decreased:1, energyDecrease:50 }]);
});

test('distinguish travel from a second transfer and separate nearby extensions', () => {
  const pair = transferPair();
  const b = pair[0].creeps[1];
  b.action = 'travel';
  b.detail = 'transfer';
  const read = () => routeWindow([archive(pair)], 'W1N1').deliveryTargets;
  assert.equal(read()[0].mode, 'transfer-and-travel');
  assert.equal(read()[0].attempts, 1);
  b.targetX++;
  assert.deepEqual(read().map(r => r.mode), ['solo','travel-only']);
});

test('missing frames, positive cargo deltas and lost workers remain unknown', () => {
  for (const change of [p => p[1].tick++, p => p.pop(), p => {
    p[0].creeps[0].cargoEnergy = 25;
    p[1].creeps.pop();
  }]) {
    const pair = transferPair();
    change(pair);
    const [row] = routeWindow([archive(pair)], 'W1N1').deliveryTargets;
    assert.equal(row.unknown, 2);
    assert.equal(row.unchanged, 0);
  }
});
