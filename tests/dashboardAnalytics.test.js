const test = require('node:test');
const assert = require('node:assert/strict');
const telemetry = require('../scripts/backup-telemetry');

test('dashboard summary exports bounded health, workforce, traffic, decisions and energy history', () => {
  const memory = {
    rooms: {
      W1N1: {
        economy: { samples: [{
          tick: 500, sourceCount: 2, sourceEnergy: 2500,
          sourceContainerEnergy: 900, sourceContainerCapacity: 2000,
          droppedEnergy: 100, spawnEnergyAvailable: 200, spawnEnergyCapacity: 800,
          structureEnergy: { spawn: 100, extension: 50, tower: 0, controllerContainer: 200, storage: 500 },
          creeps: { total: 3, roles: { miner: 2, hauler: 1 }, workParts: 10, carryParts: 8, spawning: 1, nearReplacement: 0 },
          workforceDemand: { miners: { sources: [{ id: 'source-1', requiredWork: 5, activeWork: 5 }] }, haulers: { requiredCarry: 8, activeCarry: 8 } },
          controllerUpgrade: { tick: 499, sourceCount: 2, estimatedIncomePerTick: 20, share: 0.1, budget: 2, spent: 1, remaining: 1 },
          controller: { level: 3, ticksToDowngrade: 20000 },
          performance: { cpuUsed: 4, cpuLimit: 20, cpuBucket: 8000, memoryBytes: 50000 },
        }] },
        traffic: {
          totalMoves: 30, lastDashboardSnapshot: 450,
          tiles: { '10:11': { hits: 20 }, '12:13': { hits: 10 } },
          dashboardCandidates: [{ x: 10, y: 11, hits: 20, share: 0.6, score: 260 }],
          dashboardDecisionTiles: [{ x: 10, y: 11, hits: 20, share: 0.6, score: 260, state: 'candidate', reason: 'Awaiting confidence' }],
        },
        diagnostics: { events: [{ tick: 480, type: 'spawn', summary: 'Spawned hauler' }] },
      },
    },
  };
  const summary = telemetry.buildSummary(memory, '2026-12-17T12:00:00.000Z', Buffer.from('compressed'));
  const room = summary.rooms[0];
  assert.equal(summary.schemaVersion, 2);
  assert.equal(room.health.ticksToDowngrade, 20000);
  assert.equal(room.workforceDemand.haulers.requiredCarry, 8);
  assert.equal(room.controllerUpgrade.budget, 2);
  assert.equal(room.controllerUpgrade.spent, 1);
  assert.equal(room.traffic.totalMoves, 30);
  assert.equal(room.traffic.tiles.length, 2);
  assert.equal(room.traffic.candidates[0].score, 260);
  assert.equal(room.traffic.decisionTiles[0].state, 'candidate');
  assert.equal(room.decisions[0].type, 'spawn');
  assert.equal(room.economyHistory[0].tick, 500);
  assert.equal(JSON.stringify(summary).includes('source-1'), true);
});

test('hauler delivery saturation diagnostic requires explicit cargo and capacity evidence', () => {
  const analytics = require('../dashboard/public/analytics');
  const room = { logistics: { deliveryCapacity: { totalFree: 0 } }, layout: { creepFrames: [
    { tick: 1, creeps: [['h1', 10, 10, 'hauler', 'idle', null, null, null, null, null, null, null, null, 50, 100, true]] },
  ] } };
  const result = analytics.diagnoseRoom(room);
  assert.ok(result.signals.some(signal => signal.title === 'Haulers observed carrying energy with no delivery capacity'));
});

test('energy logistics analytics sums explicitly estimated energy amounts', () => {
  const analytics = require('../dashboard/public/analytics');
  const result = analytics.analyzeRoom({ layout: { creepFrames: [
    { tick: 1, creeps: [['c1', 10, 10, 'hauler', 'transfer', null, 'target', 11, 10, 'spawn', 'creep_to_target', 40, 'estimated']] },
    { tick: 2, creeps: [['c1', 10, 10, 'hauler', 'withdraw', null, 'box', 9, 10, 'container', 'target_to_creep', 25, 'estimated']] },
  ] } });
  assert.equal(result.energy.estimatedAmount, 65);
  assert.equal(result.energy.amountSamples, 2);
  assert.equal(result.energy.actionSamples, 2);
  assert.equal(result.energy.amountCoveragePercent, 100);
  assert.equal(result.energyRoutes.length, 2);
  assert.equal(result.energyRoutes.find(route => route.action === 'transfer').estimatedAmount, 40);
});


test('energy logistics compares estimates with sampled net store balances in the playback window', () => {
  const analytics = require('../dashboard/public/analytics');
  const result = analytics.analyzeRoom({
    layout: { creepFrames: [{ tick: 100, creeps: [
      ['c1', 10, 10, 'hauler', 'transfer', null, 'spawn', 11, 10, 'spawn', 'creep_to_target', 40, 'estimated'],
    ] }, { tick: 200, creeps: [] }] },
    economyHistory: [
      { tick: 100, sourceContainerEnergy: 500, droppedEnergy: 50, structureEnergy: { spawn: 100, extension: 0, tower: 0, controllerContainer: 0, storage: 0 } },
      { tick: 200, sourceContainerEnergy: 420, droppedEnergy: 20, structureEnergy: { spawn: 130, extension: 10, tower: 0, controllerContainer: 0, storage: 0 } },
      { tick: 300, sourceContainerEnergy: 900, droppedEnergy: 0, structureEnergy: { spawn: 300, extension: 0, tower: 0, controllerContainer: 0, storage: 0 } },
    ],
  });
  assert.equal(result.energy.amountCoveragePercent, 100);
  assert.deepEqual(result.storeBalance, {
    sampleCount: 2, fromTick: 100, toTick: 200,
    sourceContainerDelta: -80, droppedEnergyDelta: -30,
    spawnDelta: 30, extensionDelta: 10, spawnAndExtensionDelta: 40,
    towerDelta: 0, controllerContainerDelta: 0, storageDelta: 0,
  });
});



test('colony diagnostics identify energy, workforce, logistics and infrastructure risks with evidence', () => {
  const analytics = require('../dashboard/public/analytics');
  const result = analytics.diagnoseRoom({
    health: {
      ticksToDowngrade: 1200, spawnEnergyRatio: 0.1,
      sourceContainerEnergy: 950, sourceContainerCapacity: 1000,
      droppedEnergy: 150, economicState: 'emergency recovery',
    },
    workforce: { total: 4, roles: { miner: 1, hauler: 0 }, nearReplacement: 2 },
    workforceDemand: {
      miners: { sources: [{ workGap: 2 }] },
      haulers: { carryGap: 5 },
    },
    traffic: { pendingRoadSites: 8, roadsCompleted: 3, roadOutcomeSamples: 0 },
    performance: { latest: { cpuUsed: 18, cpuLimit: 20, memoryBytes: 1700000 } },
    layout: { creepFrames: [
      { tick: 1, creeps: [['a', 10, 10, 'hauler', 'blocked', 'ERR_FULL']] },
      { tick: 2, creeps: [['a', 10, 10, 'hauler', 'blocked', 'ERR_FULL']] },
    ] },
    economyHistory: [],
  });
  assert.ok(result.counts.critical >= 2);
  assert.ok(result.signals.some(signal => signal.title === 'Estimated miner capacity gap'));
  assert.ok(result.signals.some(signal => signal.title === 'Estimated hauler capacity gap'));
  assert.ok(result.signals.some(signal => signal.title === 'Road construction-site cap reached'));
  assert.ok(result.signals.some(signal => signal.title === 'Serialized Memory is elevated'));
  assert.ok(result.signals.every(signal => signal.evidence && signal.recommendation));
});

test('hauler idle diagnostics distinguish cargo delivery mode from empty collection mode', () => {
  const analytics = require('../dashboard/public/analytics');
  const result = analytics.analyzeRoom({ layout: { creepFrames: [
    { tick: 1, creeps: [['h1', 10, 10, 'hauler', 'idle', null, null, null, null, null, null, null, null, 50, 100, true]] },
    { tick: 2, creeps: [['h1', 10, 10, 'hauler', 'idle', null, null, null, null, null, null, null, null, 0, 100, false]] },
  ] } });
  assert.equal(result.haulerIdle.deliveryMode, 1);
  assert.equal(result.haulerIdle.collectionMode, 1);
});

test('colony diagnostics do not invent warnings when evidence is absent', () => {
  const analytics = require('../dashboard/public/analytics');
  const result = analytics.diagnoseRoom({ layout: { creepFrames: [] }, economyHistory: [] });
  assert.equal(result.signals.length, 0);
  assert.equal(result.coveragePercent, null);
});

