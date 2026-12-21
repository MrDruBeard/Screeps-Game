const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const telemetry = require('../scripts/backup-telemetry');

test('decodes Screeps gzipped Memory responses', () => {
  const memory = { rooms: { W1N1: { economy: { samples: [{ tick: 250 }] } } } };
  const compressed = zlib.gzipSync(Buffer.from(JSON.stringify(memory)));
  const result = telemetry.decodeMemoryResponse({ data: 'gz:' + compressed.toString('base64') });
  assert.deepEqual(result.memory, memory);
  assert.deepEqual(result.compressed, compressed);
});

test('fetches Memory from the configured shard3 world', async () => {
  let requestedUrl;
  let requestedOptions;
  await telemetry.fetchMemory('test-token', async (url, options) => {
    requestedUrl = url;
    requestedOptions = options;
    return { ok: true, json: async () => ({ data: 'gz:test' }) };
  });
  assert.equal(requestedUrl, 'https://screeps.com/api/user/memory?shard=shard3');
  assert.equal(requestedOptions.headers['X-Token'], 'test-token');
});

test('reports safe diagnostics for unexpected Memory responses', () => {
  assert.throws(
    () => telemetry.decodeMemoryResponse({ error: 'invalid token' }),
    /Screeps API returned an error: invalid token/
  );
  assert.throws(
    () => telemetry.decodeMemoryResponse({ data: 'not-gzip-secret-payload' }),
    /response.data did not start with gz:/
  );
  assert.throws(
    () => telemetry.decodeMemoryResponse({ message: 'unexpected', privateValue: 'do-not-print' }),
    error => error.message.includes('fields: message, privateValue')
  );
  assert.throws(() => telemetry.decodeMemoryResponse({ data: 'gz:not-valid-base64' }));
});

test('AES-256-GCM snapshot encryption round-trips and authenticates data', () => {
  const key = crypto.randomBytes(32);
  const payload = Buffer.from('full Screeps Memory archive');
  const encrypted = telemetry.encryptSnapshot(payload, key);
  assert.deepEqual(telemetry.decryptSnapshot(encrypted, key), payload);
  assert.throws(() => telemetry.decryptSnapshot(encrypted, crypto.randomBytes(32)));
});

test('accepts only 32-byte hex or base64 encryption keys', () => {
  const key = crypto.randomBytes(32);
  assert.deepEqual(telemetry.parseEncryptionKey(key.toString('hex')), key);
  assert.deepEqual(telemetry.parseEncryptionKey(key.toString('base64')), key);
  assert.throws(() => telemetry.parseEncryptionKey('too-short'), /32-byte key/);
});

test('summary extracts room economy history without exposing creep names', () => {
  const memory = {
    creeps: { secretCreepName: {} },
    rooms: {
      W9N9: { economicPolicy: { state: 'stale memory only' } },
      W1N1: {
        economy: { samples: [{ tick: 100, sourceEnergy: 3000, sourceContainerEnergy: 500,
          droppedEnergy: 0, spawnEnergyAvailable: 300, spawnEnergyCapacity: 800,
          creeps: { total: 4, workParts: 10, carryParts: 8, spawning: 1, nearReplacement: 0 },
          performance: { cpuUsed: 5, cpuLimit: 20, cpuBucket: 8000, memoryBytes: 60000 } },
          { tick: 200, performance: { cpuUsed: 7, cpuLimit: 20, cpuBucket: 6000, memoryBytes: 70000 } }] },
        economicPolicy: { state: 'balanced growth', lastChangedTick: 80 },
      },
    },
  };
  const summary = telemetry.buildSummary(memory, '2026-12-17T00:00:00.000Z', Buffer.from('gzip'));
  assert.equal(summary.shard, 'shard3');
  assert.equal(summary.roomCount, 1);
  assert.deepEqual(summary.rooms.map(room => room.room), ['W1N1']);
  assert.equal(summary.creepMemoryCount, 1);
  assert.equal(summary.rooms[0].firstSampleTick, 100);
  assert.equal(summary.rooms[0].latestSampleTick, 200);
  assert.equal(summary.rooms[0].economicState, 'balanced growth');
  assert.equal(summary.rooms[0].performance.averageCpuUsed, 6);
  assert.equal(summary.rooms[0].performance.minimumCpuBucket, 6000);
  assert.equal(summary.rooms[0].performance.maximumMemoryBytes, 70000);
  assert.equal(JSON.stringify(summary).includes('secretCreepName'), false);
});

test('summary exports bounded room layout coordinates without creep names', () => {
  const memory = { rooms: { W1N1: {
    layout: {
      tick: 900, controller: { x: 25, y: 25 },
      structures: [{ x: 10, y: 12, type: 'road' }, { x: 11, y: 12, type: 'spawn' }],
      sources: [{ x: 5, y: 8 }], minerals: [{ x: 40, y: 40 }],
      sites: [{ x: 12, y: 12, type: 'extension', progress: 20, progressTotal: 100 }],
      creeps: [{ key: 'creep-id-1', x: 13, y: 12, role: 'hauler', action: 'transfer', targetX: 20, targetY: 12, direction: 'creep_to_target', name: 'private-name' }],
      terrainMap: '0'.repeat(2500),
      creepFrames: [{ tick: 900, creeps: [{ key: 'creep-id-1', x: 13, y: 12, role: 'hauler', action: 'transfer', targetX: 20, targetY: 12, direction: 'creep_to_target', energyAmount: null, energyAmountKind: null, cargoEnergy: null, cargoCapacity: null, working: null }] }],
    },
    economy: { samples: [{ tick: 900 }] },
  } } };
  const summary = telemetry.buildSummary(memory, '2026-12-17T00:00:00.000Z', Buffer.from('gzip'));
  assert.deepEqual(summary.rooms[0].layout, {
    tick: 900, controller: { x: 25, y: 25 },
    structures: [{ x: 10, y: 12, type: 'road' }, { x: 11, y: 12, type: 'spawn' }],
    sources: [{ x: 5, y: 8 }], minerals: [{ x: 40, y: 40 }],
    sites: [{ x: 12, y: 12, type: 'extension', progress: 20, progressTotal: 100 }],
    terrainMap: '0'.repeat(2500),
    creeps: [{ key: 'creep-id-1', x: 13, y: 12, role: 'hauler', action: 'transfer', detail: null, targetId: null, targetX: 20, targetY: 12, targetType: null, direction: 'creep_to_target', energyAmount: null, energyAmountKind: null, cargoEnergy: null, cargoCapacity: null, working: null }],
    creepFrames: [{ tick: 900, creeps: [{ key: 'creep-id-1', x: 13, y: 12, role: 'hauler', action: 'transfer', detail: null, targetId: null, targetX: 20, targetY: 12, targetType: null, direction: 'creep_to_target', energyAmount: null, energyAmountKind: null, cargoEnergy: null, cargoCapacity: null, working: null }] }],
  });
  assert.equal(JSON.stringify(summary).includes('private-name'), false);
});

test('summary exports cargo balance and working mode from compact creep tuples', () => {
  const memory = { rooms: { W1N1: {
    layout: { creepFrames: [{ tick: 1, creeps: [['id', 1, 2, 'hauler', 'idle', null, null, null, null, null, null, null, null, 40, 100, true]] }] },
    economy: { samples: [{ tick: 1, logistics: { droppedPiles: [{ x: 3, y: 4, amount: 120 }], droppedPilesOmitted: 0, deliveryCapacity: { totalFree: 0 } } }] },
  } } };
  const room = telemetry.buildSummary(memory, '2026-12-17T12:00:00.000Z', Buffer.from('gzip')).rooms[0];
  assert.equal(room.layout.creepFrames[0].creeps[0].cargoEnergy, 40);
  assert.equal(room.layout.creepFrames[0].creeps[0].cargoCapacity, 100);
  assert.equal(room.layout.creepFrames[0].creeps[0].working, true);
  assert.equal(room.logistics.droppedPiles[0].amount, 120);
  assert.equal(room.logistics.deliveryCapacity.totalFree, 0);
});

test('summary expands 301 compact per-tick creep frames for 15-minute playback', () => {
  const frames = Array.from({ length: 350 }, (_, index) => ({
    tick: index,
    creeps: [['creep-id', index % 50, 10, 'hauler', 'travel', 'transfer', null, 20, 10, 'container', null]],
  }));
  const memory = { rooms: { W1N1: {
    layout: { tick: 349, structures: [], sources: [], creepFrames: frames },
    economy: { samples: [{ tick: 349 }] },
  } } };
  const summary = telemetry.buildSummary(memory, '2026-12-17T12:00:00.000Z', Buffer.from('gzip'));
  const retained = summary.rooms[0].layout.creepFrames;
  assert.equal(retained.length, 301);
  assert.equal(retained[0].tick, 49);
  assert.equal(retained[300].tick, 349);
  assert.equal(retained[300].creeps[0].action, 'travel');
  assert.equal(retained[300].creeps[0].detail, 'transfer');
  assert.equal(retained[300].creeps[0].targetX, 20);
  assert.equal(retained[300].creeps[0].energyAmount, null);
  assert.equal(JSON.stringify(retained).includes('creep-name'), false);
});


test('summary preserves all 250 retained economy samples for longer-term analysis', () => {
  const samples = Array.from({ length: 250 }, (_, index) => ({
    tick: index * 100, sourceEnergy: 3000 - index, sourceContainerEnergy: index,
    droppedEnergy: 0, spawnEnergyAvailable: 300, spawnEnergyCapacity: 800,
  }));
  const summary = telemetry.buildSummary({ rooms: { W1N1: { economy: { samples } } } },
    '2026-12-17T12:00:00.000Z', Buffer.from('gzip'));
  assert.equal(summary.rooms[0].economyHistory.length, 250);
  assert.equal(summary.rooms[0].economyHistory[0].tick, 0);
  assert.equal(summary.rooms[0].economyHistory[249].tick, 24900);
});

test('backup writes an encrypted full archive and a readable summary', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'screeps-telemetry-'));
  const key = crypto.randomBytes(32);
  const memory = { rooms: { W1N1: { economicPolicy: { state: 'balanced growth' } } } };
  const compressed = zlib.gzipSync(Buffer.from(JSON.stringify(memory)));
  const result = await telemetry.runBackup({
    token: 'test-token',
    key,
    payload: { data: 'gz:' + compressed.toString('base64') },
    capturedAt: '2026-12-17T12:00:00.000Z',
    outputDir: temp,
  });
  const archivePath = path.join(temp, result.archiveName);
  const summaryPath = path.join(temp, result.summaryName);
  assert.equal(fs.existsSync(archivePath), true);
  assert.equal(fs.existsSync(summaryPath), true);
  const restored = zlib.gunzipSync(telemetry.decryptSnapshot(fs.readFileSync(archivePath), key));
  assert.deepEqual(JSON.parse(restored.toString('utf8')), memory);
  fs.rmSync(temp, { recursive: true, force: true });
});


test('summary exports bounded road outcome records for later effectiveness analysis', () => {
  const memory = { rooms: { W1N1: {
    economy: { samples: [{ tick: 6000 }] },
    adaptiveRoads: {
      totalSites: 2,
      built: [
        { x: 12, y: 13, siteCreatedAt: 100, completedAt: 200, sampledAt: 5100,
          trafficBefore: 100, trafficAfter: 80, roadExistsAtSample: true, roadHits: 4500 },
        { x: 15, y: 16, siteCreatedAt: 200, sampledAt: 0, trafficBefore: 60, trafficAfter: null },
      ],
    },
  } } };
  const summary = telemetry.buildSummary(memory, '2026-12-18T12:00:00.000Z', Buffer.from('gzip'));
  const roads = summary.rooms[0].traffic.roadRecords;
  assert.equal(roads.length, 2);
  assert.deepEqual(roads[0], {
    x: 12, y: 13, siteCreatedAt: 100, completedAt: 200, sampledAt: 5100,
    trafficBefore: 100, trafficAfter: 80, roadExistsAtSample: true, roadHits: 4500,
  });
  assert.equal(roads[1].trafficAfter, null);
  assert.equal(JSON.stringify(summary).includes('secretCreepName'), false);
});


test('summary exports bounded, name-free traffic decision events and tile freshness', () => {
  const events = Array.from({ length: 55 }, (_, index) => ({
    tick: 1000 + index * 500, type: 'road_review', totalMoves: 90,
    trackedTiles: 2, candidateCount: 1,
    stateCounts: { candidate: 1, 'insufficient-evidence': 1 },
    leadingOptions: [{ x: 19, y: 20, state: 'candidate', reason: 'Waiting for repeated confidence observations',
      hits: 20, share: 0.2, score: 260, ageTicks: 0, freshness: 'fresh', confidenceSamples: 1 }],
    deferredOptions: [{ x: 1, y: 1, state: 'insufficient-evidence', reason: 'Below weighted hit threshold' }],
    policy: { minHits: 8, tileDecayFactor: 0.75, aggregateDecayFactor: 0.95 },
    creepName: 'must-not-export',
  }));
  const summary = telemetry.buildSummary({ rooms: { W1N1: {
    economy: { samples: [{ tick: 30000 }] },
    traffic: {
      totalMoves: 90, tiles: { '19:20': { hits: 20, lastSeen: 29990 } },
      decisionEvents: events,
    },
    diagnostics: { events: [
      { tick: 29900, type: 'spawn', summary: 'Spawned miner' },
      { tick: 29950, type: 'spawn-decision', summary: 'Hauler plan deferred due to insufficient energy' },
    ] },
  } } }, '2026-12-18T00:00:00.000Z', Buffer.from('gzip'));
  const traffic = summary.rooms[0].traffic;
  assert.equal(traffic.decisionEvents.length, 48);
  assert.equal(traffic.decisionEvents[0].tick, 4500);
  assert.equal(traffic.tiles[0].lastSeen, 29990);
  assert.equal(traffic.tiles[0].ageTicks, 10);
  assert.equal(traffic.decay.tileFactor, 0.75);
  assert.ok(summary.rooms[0].decisions.some(event => event.type === 'traffic' && event.summary.includes('Road review')));
  assert.ok(summary.rooms[0].decisions.some(event => event.type === 'spawn'));
  assert.ok(summary.rooms[0].decisions.some(event => event.type === 'spawn-decision' && event.summary.includes('insufficient energy')));
  assert.equal(JSON.stringify(traffic).includes('must-not-export'), false);
});

test('summary exports only the latest bounded telemetry loop errors', () => {
  const telemetryErrors = Array.from({ length: 15 }, (_, index) => ({
    tick: 1000 + index, phase: 'creep role execution', name: 'TypeError',
    message: 'failure ' + index, stack: 'must not be exported',
  }));
  const summary = telemetry.buildSummary({
    telemetryErrors,
    rooms: { W1N1: { economy: { samples: [{ tick: 1500 }] } } },
  }, '2026-12-18T00:00:00.000Z', Buffer.from('gzip'));
  assert.equal(summary.telemetryErrors.length, 12);
  assert.equal(summary.telemetryErrors[0].tick, 1003);
  assert.equal(summary.telemetryErrors[11].tick, 1014);
  assert.equal(JSON.stringify(summary.telemetryErrors).includes('must not be exported'), false);
});


test('freshness uses latest valid frame and preserves missing or ahead-of-clock evidence', () => {
  const summary = { rooms: [
    { room: 'W1N1', latestSampleTick: 80, layout: { creepFrames: [{tick: 99}, {tick: 90}, {tick: null}] } },
    { room: 'W2N2' },
    { room: 'W3N3', layout: { creepFrames: [{tick: 101}] } },
  ] };
  const result = telemetry.assessFreshness(summary, 100);
  assert.deepEqual(result.rooms[0], { room: 'W1N1', frameTick: 99, economyTick: 80, frameLagTicks: 1 });
  assert.equal(result.rooms[1].frameLagTicks, null);
  assert.equal(result.rooms[2].frameLagTicks, -1);
  assert.equal(telemetry.assessFreshness(summary, null).rooms[0].frameLagTicks, null);
});
test('independent shard clock validates response and sends no token', async () => {
  assert.equal(await telemetry.fetchWorldTick(async (url, options) => {
    assert.equal(url, 'https://screeps.com/api/game/time?shard=shard3');
    assert.equal(options.headers, undefined);
    return {ok: true, json: async () => ({time: 123})};
  }), 123);
  await assert.rejects(telemetry.fetchWorldTick(async () => ({ok: true, json: async () => ({time: null})})), /Invalid game clock/);
});

test('source windows keep regeneration and concurrent estimates separate, skip gaps and resets', () => {
  const row = (tick, energy) => ({tick, sourceStocks: [{id:'a', energy, regenerationIn: 50,
    containers:[{id:'c',energy:2000}]}]});
  const samples = [row(100,50),row(200,2990)];
  const action = (action,targetId) => ({action,targetId,energyAmount:5,energyAmountKind:'estimated'});
  const frames = Array.from({length:100}, (_,i) => ({tick:i+100, creeps:[]}));
  frames[0].creeps.push(action('harvest','a'),action('harvest','a'),action('withdraw','c'));
  const flow = telemetry.energyFlow(samples, frames.concat(frames));
  const source = flow.windows[0].sources[0];
  assert.equal(source.harvestEstimate,10);
  assert.equal(source.unexplainedSourceDelta,2950);
  assert.equal(source.regenerationPossible,true);
  assert.equal(source.withdrawalEstimate,5);
  assert.equal(telemetry.energyFlow(samples,frames.slice(1)).windows[0].sources[0].harvestEstimate,null);
  assert.equal(telemetry.energyFlow([row(1,0),row(300,12)],[]).windows.length,0);
  assert.equal(telemetry.energyFlow([{tick:1}],[]),null);
  assert.equal(telemetry.energyFlow([row(100,0)],[]).windows.length,0);
});

test('defensive diagnostics export bounded counters without target identifiers',()=>{
 const room={economy:{samples:[{tick:70}]},defensiveObjective:{id:'private',tier:'routine',goal:100000},
   defensiveBudget:{tick:70,enabled:true,balance:4,spent:3,discretionaryTotal:42,emergencyTotal:10}};
 const d=telemetry.buildSummary({rooms:{W19N23:room}},'2026-12-20T00:00:00Z',Buffer.from('gzip')).rooms[0].defense;
 assert.deepEqual(d,{observedTicks:null,disabledTicks:null,cappedCredit:null,clearedCredit:null,tick:70,enabled:true,balance:4,spent:3,discretionaryTotal:42,emergencyTotal:10,tier:'routine',goal:100000,suspended:false});
});

test('road comparison exports adequate matched samples and excludes private keys',()=>{
 const row={key:'private',last:50,count:3,ticks:12,roads:2,before:{count:4,mean:5,last:30,roads:1}};
 const traffic={journeys:[row,{...row,count:1},{...row,roads:1}]};
 const summary=telemetry.buildSummary({rooms:{W19N23:{traffic,economy:{samples:[{tick:50}]}}}},'2026-12-21T06:00:00Z',Buffer.from('gzip'));
 const results=summary.rooms[0].traffic.journeyComparisons;
 assert.equal(results.length,1);
 assert.equal(results[0].savedTicks,1);
 assert.equal(JSON.stringify(results).includes('private'),false);
});

test('visual sample exports bounded numerical measurements without archived drawing data',()=>{
 const m={rooms:{W19N23:{economy:{samples:[{tick:100}]}}},
   visualPerformance:{tick:100,objectiveCpu:.3,planCpu:.1,totalCpu:.4,roomBytes:{W19N23:24000},extra:'private'}};
 const read=()=>telemetry.buildSummary(m,'2026-12-21T06:35:00Z',Buffer.from('gzip')).rooms[0].visualSample;
 assert.deepEqual(read(),{tick:100,objectiveCpu:.3,planCpu:.1,totalCpu:.4,bytes:24000});
 delete m.visualPerformance.planCpu;assert.equal(read(),null);
});
