'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {windows,archiveReport} = require('../scripts/ai-readiness');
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
