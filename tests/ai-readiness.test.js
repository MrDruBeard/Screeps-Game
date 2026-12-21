'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {windows,archiveReport,shadowReport} = require('../scripts/ai-readiness');
const {pagesEvidence,resume} = require('../scripts/ai-checkpoint');

test('only newer successful Pages deployments on this revision supersede cancellations', () => {
  const run = {databaseId:1,headSha:'a',workflowName:'Deploy telemetry dashboard to GitHub Pages',
    createdAt:'2026-01-01T00:00:00Z',event:'push',conclusion:'cancelled'};
  const replacement = {...run,databaseId:2,createdAt:'2026-01-01T00:01:00Z',event:'workflow_run',conclusion:'success'};
  assert.deepEqual(pagesEvidence([run,replacement],'a').superseded,[1]);
  for (const override of [{headSha:'b'},{createdAt:'2025-01-01T00:00:00Z'},
    {conclusion:'failure'},{conclusion:null},{workflowName:'Deploy to Screeps'}]) {
    assert.deepEqual(pagesEvidence([run,{...replacement,...override}],'a').superseded,[]);
  }
  const p = {remoteMain:'a',status:'',runs:[run,replacement,{workflowName:'Validate Screeps code',conclusion:'success'}]};
  assert.ok(!resume(p,[]).verify.some(s => s.includes('deployments')));
  p.runs.push({workflowName:'Backup Screeps Memory',conclusion:'failure'});
  assert.ok(resume(p,[]).verify.some(s => s.includes('deployments')));
});

test('economic windows reject repeated, incomplete and overlapping evidence and retain adjacent intervals', () => {
  const row = tick => ({latestSampleTick:tick,workforceForecast:{tick,completeTicks:200,
    haulerTicks:400,loadedNoTargetTicks:100,loadedWaitShare:0.25}});
  const incomplete = row(900);
  incomplete.workforceForecast.loadedWaitShare = null;
  const result = windows([row(400),row(600),row(500),row(600),incomplete]);
  assert.deepEqual(result.rows.map(r => [r.start,r.end]),[[200,400],[400,600]]);
  assert.deepEqual(result.skipped,{repeated:1,incomplete:1,overlap:1});
  assert.equal(result.rows[0].carryNeeded,null);
  assert.equal(result.loadedShare,0.25);
  assert.equal(result.rows[0].refillOverlap,null);
  const sample = {...row(600),spawnRefills:[{tick:380,lastTick:401}]};
  assert.equal(windows([sample]).rows[0].refillOverlap,true);
  sample.spawnRefills = [{tick:600,lastTick:620}];
  assert.equal(windows([sample]).rows[0].refillOverlap,false);
  assert.equal(windows([incomplete]).loadedShare,null);
  assert.throws(() => archiveReport('main','shard3','W19N23'));
  assert.throws(() => archiveReport('a'.repeat(40),'shard3','W19N23',31));
});

test('capacity snapshot distinguishes full delivery stores from expiring or missing capacity', () => {
  const sample = {
    room: 'W19N23', latestSampleTick: 400,
    workforceForecast: {tick:400, completeTicks:200, haulerTicks:400, loadedNoTargetTicks:268, loadedWaitShare:0.67},
    energyFlow: {tick:400, stocks:[{id:'a'}]},
    workforceDemand: {
      miners: {sources:[{id:'a', hasContainer:true, requiredWork:5, activeWork:5, spawningWork:0}]},
      haulers: {requiredCarry:15, activeCarry:8, spawningCarry:7, nearReplacementCarry:7},
    },
    logistics: {deliveryCapacity:{totalFree:0, totalCapacity:3800}},
  };
  const read = () => windows([sample]).rows[0].capacitySnapshot;
  assert.deepEqual(read(), {status:'ready', workGap:0, expiringWork:null, carryGap:0,
    expiringCarry:7, spawningCarry:7, deliveryFree:0, proposedRole:null});
  sample.workforceDemand.haulers.spawningCarry = 0;
  sample.logistics.deliveryCapacity.totalFree = 4000;
  assert.equal(read().carryGap, 7);
  assert.equal(read().proposedRole, 'hauler');
  assert.equal(read().deliveryFree, null);
  delete sample.logistics;
  assert.equal(read().deliveryFree, null);
  sample.workforceDemand.haulers.requiredCarry = null;
  assert.deepEqual(read(), {status:'incomplete'});
  sample.energyFlow.stocks[0].id = 'other';
  assert.deepEqual(read(), {status:'missing-sources'});
  sample.energyFlow.tick--;
  assert.equal(read(), null);
  delete sample.energyFlow;
  assert.equal(read(), null);
});

test('overlapping shadow captures exclude conflicts, unsupported decisions, future ticks and other rooms', () => {
  const room = 'W19N23';
  const row = {tick:100, comparison:'agree', guard:'none', proposed:null, cpu:0.1};
  const diff = {...row, tick:200, comparison:'legacy-only', guard:'early-replacement', cpu:0.42};
  const sample = demandShadow => ({room, latestSampleTick:500, demandShadow});
  const report = shadowReport([
    sample([row, diff, {...row, tick:300}]),
    sample([diff, {...row, tick:300, cpu:1}, {...row, tick:400, comparison:'outside-scope', guard:'other-job'},
      {...row, tick:500, comparison:'unavailable', guard:'unknown'}, {...row, tick:600}, {...row, guard:'private'}]),
    {...sample([{...row, tick:50}]), room:'W1N1'},
  ], room);
  assert.deepEqual(report, {observations:4, repeated:1, invalid:2, conflicts:1, firstTick:100,
    lastTick:500, comparable:2, agreements:1, differences:[diff], peakCpu:0.42});
  const empty = shadowReport([sample(undefined)], room);
  assert.equal(empty.comparable, 0);
  assert.equal(empty.peakCpu, null);
});

test('between-sample proposals require a covering heartbeat', () => {
  const row = {tick:125, comparison:'agree', guard:'none', proposed:'hauler', cpu:0.2};
  const room = 'W19N23';
  const sample = {room, latestSampleTick:100, demandShadow:[row]};
  assert.equal(shadowReport([sample],room).invalid,1);
  assert.equal(shadowReport([{...sample,observedUntilTick:125}],room).agreements,1);
  assert.equal(shadowReport([{...sample,observedUntilTick:124}],room).invalid,1);
});
