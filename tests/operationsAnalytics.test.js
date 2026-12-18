const test = require('node:test');
const assert = require('node:assert/strict');
const analytics = require('../dashboard/public/analytics');

test('analyzes per-role work, travel intent, actual movement and idle frames', () => {
  const frames = [
    { tick: 10, creeps: [
      { key: 'hauler-1', x: 1, y: 1, role: 'hauler', action: 'idle' },
      { key: 'defender-1', x: 5, y: 5, role: 'defender', action: 'idle' },
    ] },
    { tick: 11, creeps: [
      { key: 'hauler-1', x: 2, y: 1, role: 'hauler', action: 'travel' },
      { key: 'defender-1', x: 5, y: 5, role: 'defender', action: 'idle' },
    ] },
    { tick: 12, creeps: [
      { key: 'hauler-1', x: 2, y: 1, role: 'hauler', action: 'withdraw', targetX: 2, targetY: 1, targetType: 'container', direction: 'target_to_creep' },
      { key: 'defender-1', x: 5, y: 5, role: 'defender', action: 'idle' },
    ] },
    { tick: 13, creeps: [
      { key: 'hauler-1', x: 3, y: 1, role: 'hauler', action: 'transfer', targetX: 8, targetY: 1, targetType: 'spawn', direction: 'creep_to_target' },
      { key: 'defender-1', x: 5, y: 5, role: 'defender', action: 'idle' },
    ] },
  ];
  const result = analytics.analyzeRoom({ layout: { creepFrames: frames } });
  assert.equal(result.frameCount, 4);
  assert.equal(result.uniqueTickCount, 4);
  assert.equal(result.missingTicks, 0);
  assert.equal(result.roleStats.hauler.travelIntentTicks, 1);
  assert.equal(result.roleStats.hauler.movedTicks, 2);
  assert.ok(Math.abs(result.roleStats.hauler.movementPercent - 200 / 3) < 1e-9);
  assert.equal(result.roleStats.hauler.logisticsTicks, 2);
  assert.equal(result.roleStats.defender.idlePercent, 100);
  assert.equal(result.idleWatchlist.length, 0);
});

test('summarizes energy actions and groups logistics by target tile', () => {
  const result = analytics.analyzeRoom({ layout: { creepFrames: [
    { tick: 1, creeps: [
      { key: 'miner', x: 10, y: 10, role: 'miner', action: 'harvest', targetX: 10, targetY: 9, direction: 'source_to_creep' },
      { key: 'hauler', x: 11, y: 10, role: 'hauler', action: 'withdraw', targetX: 10, targetY: 9, targetType: 'container', direction: 'target_to_creep' },
      { key: 'hauler-2', x: 12, y: 10, role: 'hauler', action: 'transfer', targetX: 20, targetY: 20, targetType: 'spawn', direction: 'creep_to_target' },
    ] },
  ] } });
  assert.equal(result.energy.harvest, 1);
  assert.equal(result.energy.incoming, 1);
  assert.equal(result.energy.outgoing, 1);
  assert.equal(result.energyRoutes.length, 3);
  assert.equal(result.energyRoutes.find(route => route.action === 'transfer').targetType, 'spawn');
});

test('flags sustained non-defender idle time without treating defenders as wasted capacity', () => {
  const frames = Array.from({ length: 40 }, (_, tick) => ({
    tick,
    creeps: [
      { key: 'idle-hauler', x: 10, y: 10, role: 'hauler', action: 'idle' },
      { key: 'guard', x: 20, y: 20, role: 'defender', action: 'idle' },
    ],
  }));
  const result = analytics.analyzeRoom({ layout: { creepFrames: frames } });
  assert.equal(result.idleWatchlist.length, 1);
  assert.equal(result.idleWatchlist[0].role, 'hauler');
  assert.equal(result.idleWatchlist[0].idlePercent, 100);
});

test('reports miner and hauler demand, build workload and sampled road outcomes', () => {
  const room = {
    workforce: { total: 7, roles: { miner: 2, hauler: 3, builder: 2 }, workParts: 10, carryParts: 12, spawning: 1, nearReplacement: 1 },
    workforceDemand: {
      miners: { sources: [{ requiredWork: 5, activeWork: 2, spawningWork: 1, workGap: 2 }] },
      haulers: { requiredCarry: 15, activeCarry: 12, spawningCarry: 0, carryGap: 3, unmeasuredSources: 0 },
    },
    controllerUpgrade: { budget: 2, spent: 1 },
    layout: { creepFrames: [], sites: [{ type: 'container', progress: 50, progressTotal: 100 }] },
    traffic: {
      roadSitesRecorded: 4, roadsCompleted: 3, pendingRoadSites: 1,
      roadRecords: [{ x: 12, y: 13, siteCreatedAt: 100, completedAt: 200, sampledAt: 5100,
        trafficBefore: 100, trafficAfter: 80, roadExistsAtSample: true }],
    },
  };
  const result = analytics.analyzeRoom(room);
  assert.equal(result.workforce.minerDemand.gap, 2);
  assert.equal(result.workforce.haulerDemand.gap, 3);
  assert.equal(result.workforce.remainingBuildProgress, 50);
  assert.equal(result.roads.sampled, 1);
  assert.equal(result.roads.results[0].changePercent, -20);
});

test('decodes compact creep tuples and reports missing tick intervals', () => {
  const result = analytics.analyzeRoom({ layout: { creepFrames: [
    { tick: 1, creeps: [['creep-id', 4, 5, 'builder', 'build', null, null, 8, 9, 'container', 'creep_to_target']] },
    { tick: 3, creeps: [['creep-id', 5, 5, 'builder', 'travel', 'build', null, 8, 9, 'container', null]] },
  ] } });
  assert.equal(result.creeps[0].role, 'builder');
  assert.equal(result.missingTicks, 1);
  assert.equal(result.expectedTickCount, 3);
  assert.equal(result.uniqueTickCount, 2);
  assert.equal(result.gaps[0].missing, 1);
});


test('blocked action intents are counted separately from idle time', () => {
  const frames = Array.from({ length: 35 }, (_, tick) => ({
    tick,
    creeps: [{ key: 'hauler', x: 10, y: 10, role: 'hauler',
      action: 'blocked', detail: 'withdraw:-8', targetType: 'container' }],
  }));
  const result = analytics.analyzeRoom({ layout: { creepFrames: frames } });
  assert.equal(result.creeps[0].idleTicks, 0);
  assert.equal(result.creeps[0].blockedTicks, 35);
  assert.equal(result.roleStats.hauler.blockedTicks, 35);
  assert.equal(result.blockedActions[0].detail, 'withdraw:-8');
  assert.equal(result.idleWatchlist.length, 0);
});
