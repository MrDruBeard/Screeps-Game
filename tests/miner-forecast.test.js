'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { forecastMiners } = require('../scripts/miner-forecast');
const { buildSummary } = require('../scripts/backup-telemetry');

function fixture() {
  const sources = ['a', 'b'].map(id => ({ id, hasContainer: true }));
  const room = { latestSampleTick: 500, spawnEnergyCapacity: 550, spawnEnergyAvailable: 550,
    workforceDemand: { miners: { sources } } };
  const timing = { tick: 500, queues: [0], slots: sources.map(s =>
    ({ source: s.id, active: 1, spawning: 0, distance: 17, ttl: 100 })) };
  return { room, timing };
}

test('two mining slots share a spawn without overlap in their body production', () => {
  const { room, timing } = fixture();
  const snapshot = JSON.stringify(timing);
  const report = forecastMiners(room, timing);
  const [a,b] = report.slots;
  assert.equal(report.cost, 550);
  assert.equal(report.spawnTicks, 18);
  assert.equal(a.roadTicks, 49);
  assert.equal(a.plainTicks, 81);
  assert.equal(a.liveRoadGap, 17);
  assert.equal(a.startIn, 28);
  assert.equal(a.roadOverlap, 5);
  assert.equal(b.startIn, 46);
  assert.equal(b.queueDelay, 18);
  assert.equal(b.roadGap, 13);
  assert.equal(b.plainGap, 45);
  assert.equal(JSON.stringify(timing), snapshot);
  timing.queues.push(0);
  assert.equal(forecastMiners(room, timing).slots[1].queueDelay, 0);
});

test('account for early death, low energy and a busy spawn while suppressing duplicate recommendations', () => {
  const { room, timing } = fixture();
  timing.slots[0].active = 0;
  timing.slots[0].ttl = null;
  timing.slots[1].ttl = 15;
  timing.queues = [7];
  const [a,b] = forecastMiners(room, timing).slots;
  assert.equal(a.review, 'vacant');
  assert.equal(a.startIn, 7);
  assert.equal(b.review, 'queue-limited');
  assert.equal(b.startIn, 25);
  timing.slots[0].spawning = 1;
  room.spawnEnergyAvailable = 400;
  const [c,d] = forecastMiners(room, timing).slots;
  assert.equal(c.review, 'replacement-spawning');
  assert.equal(c.startIn, undefined);
  assert.equal(d.energyShortNow, 150);
  assert.equal(d.review, 'energy-limited');
  assert.equal(d.startIn, 7);
});

test('unknown routes, away workers and stale or duplicate inputs cannot imply readiness', () => {
  const { room, timing } = fixture();
  timing.slots[0].distance = null;
  timing.slots[1].away = true;
  assert.deepEqual(forecastMiners(room, timing).slots.map(r => r.review), ['unknown','outside-room']);
  assert.equal(forecastMiners(room, null), null);
  assert.equal(forecastMiners(room, { ...timing, tick: 400 }), null);
  timing.slots[1].source = 'a';
  assert.equal(forecastMiners(room, timing), null);
});

test('collector only emits shadow schedules when the sampled timing is available', () => {
  const { room, timing } = fixture();
  const sample = { ...room, tick: 500, minerTiming: timing };
  const memory = { rooms: { W1N1: { economy: { samples: [sample] } } } };
  const read = () => buildSummary(memory, 'test', Buffer.alloc(0)).rooms[0].minerForecast;
  assert.equal(read().mode, 'shadow');
  delete sample.minerTiming;
  assert.equal(read(), null);
});

test('incomplete infrastructure, unavailable spawns and insufficient capacity remain explicit', () => {
  const { room, timing } = fixture();
  room.workforceDemand.miners.sources[0].hasContainer = false;
  timing.queues = [];
  assert.deepEqual(forecastMiners(room, timing).slots.map(r => r.review), ['setup','no-spawn']);
  timing.queues = [0];
  room.spawnEnergyCapacity = room.spawnEnergyAvailable = 100;
  assert.equal(forecastMiners(room, timing).slots[1].review, 'capacity-too-low');
});

test('record accepted harvest switches only across continuous unambiguous observations', () => {
  const { room, timing } = fixture();
  const miner = key => ({ role: 'miner', action: 'harvest', key, targetId: 'a' });
  const frames = [[miner('old')], [], [], [miner('new')], [miner('new')]]
    .map((creeps, i) => ({ tick: 490 + i, creeps }));
  room.layout = { creepFrames: frames };
  const switches = () => forecastMiners(room, timing).switches;
  assert.deepEqual(switches(), [{ source: 'a', tick: 493, noHarvestTicks: 2 }]);
  frames[1].creeps = [miner('one'), miner('two')];
  assert.deepEqual(switches(), []);
  frames.splice(1,1);
  assert.deepEqual(switches(), []);
});
