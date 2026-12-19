'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { simulate, reservationReview } = require('../scripts/haul-reservations');

function stocks(tick = 500) {
  const free = { spawn: 0, extension: 0, tower: 0, controllerContainer: 0, storage: 0 };
  const capacity = { spawn: 300, extension: 250, tower: 0, controllerContainer: 2000, storage: 0 };
  return { tick, sourceContainerEnergy: 300, logistics: { droppedPiles: [],
    droppedPilesOmitted: 0, deliveryCapacity: { capacity, free } } };
}

function worker(key, cargoEnergy = 100) {
  return { key, role: 'hauler', cargoEnergy, cargoCapacity: 100,
    action: 'travel', detail: 'transfer', targetType: 'container' };
}

test('a delivery conflict can be reassigned to spawn demand without overbooking either category', () => {
  const s = stocks();
  Object.assign(s.logistics.deliveryCapacity.free, { spawn: 60, controllerContainer: 80 });
  const frame = { tick: 500, creeps: [worker('a'),worker('b')] };
  const original = JSON.stringify([s, frame]);
  const d = simulate(s, frame).delivery;
  assert.equal(d.conflicts, 1);
  assert.equal(d.excess, 120);
  assert.equal(d.currentReserved, 80);
  assert.equal(d.shadowReserved, 140);
  assert.equal(d.spawnUnserved, 0);
  assert.equal(d.unclaimed, 0);
  assert.deepEqual(d.alternatives, [{ from: 'controllerContainer', to: 'spawn', amount: 60 }]);
  assert.equal(JSON.stringify([s, frame]), original);
});

test('a full room leaves loaded workers idle, not in competition', () => {
  const workers = ['a','b','c'].map(k => ({ ...worker(k), action: 'idle', detail: 'no-delivery' }));
  const d = simulate(stocks(), { tick: 500, creeps: workers }).delivery;
  assert.equal(d.noTarget, 3);
  assert.equal(d.conflicts, 0);
  assert.equal(d.change, 0);
  assert.equal(d.alternatives.length, 0);
});

test('pickup allocations respect partial cargo, pile limits, disappearing targets and expiry', () => {
  const s = stocks();
  s.logistics.droppedPiles.push({ x: 2, y: 4, amount: 110 });
  const creeps = [worker('a', 50), worker('b', 0), worker('c', 0)].map(c =>
    ({ ...c, detail: 'pickup', targetX: 2, targetY: 4 }));
  const report = simulate(s, { tick: 500, creeps });
  assert.equal(report.pickup.conflicts, 1);
  assert.equal(report.pickup.currentReserved, 110);
  assert.equal(report.pickup.shadowReserved, 210);
  assert.equal(report.pickup.alternatives[0].to, 'sourceContainers');
  assert.equal(report.expiresAt, 501);
  const next = simulate(stocks(501), { tick: 501, creeps: creeps.slice(0,1) });
  assert.equal(next.pickup.missingTarget, 1);
  assert.equal(next.pickup.shadowReserved, 50);
  assert.equal(next.pickup.unclaimed, 250);
});

test('exclude missing capacity, duplicate workers, stale samples and incomplete records', () => {
  const s = stocks(), f = { tick: 500, creeps: [worker('a')] };
  assert.equal(simulate(s, { ...f, tick: 501 }), null);
  assert.equal(simulate(s, { ...f, creeps: [worker('a'),worker('a')] }), null);
  assert.equal(simulate(s, { ...f, creeps: [worker('a', null)] }).delivery.requests, 0);
  delete s.logistics.deliveryCapacity.capacity.tower;
  assert.equal(simulate(s, f), null);
  assert.equal(reservationReview({ economyHistory: [s] }), null);
});

test('bound summary size and preserve independent stock snapshots', () => {
  const history = Array.from({ length: 10 }, (_, i) => stocks(100*i));
  history[9].logistics.droppedPilesOmitted = 1;
  const creepFrames = history.map(s => ({ tick: s.tick, creeps: [worker('a')] }));
  const report = reservationReview({ economyHistory: history, layout: { creepFrames } });
  assert.equal(report.observations.length, 4);
  assert.equal(report.observations.at(-1).incompletePiles, true);
  assert.equal(report.mode, 'shadow');
});

test('collector joins only matching sample and observation ticks and omits worker identifiers', () => {
  const { buildSummary } = require('../scripts/backup-telemetry');
  const s = stocks();
  const frame = { tick: 500, creeps: [{ ...worker('private-worker'), action: 'idle', detail: 'no-delivery' }] };
  const memory = { rooms: { W1N1: { economy: { samples: [s] }, layout: { creepFrames: [frame] } } } };
  const read = () => buildSummary(memory, 'test', Buffer.alloc(0)).rooms[0].haulReservations;
  const report = read();
  assert.equal(report.observations[0].delivery.noTarget, 1);
  assert.equal(JSON.stringify(report).includes('private-worker'), false);
  frame.tick++;
  assert.equal(read(), null);
});
