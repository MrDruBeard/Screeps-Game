'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { infrastructureReview } = require('../scripts/infrastructure-review');

function fixture() {
  const target = { x:10,y:10,type:'container',hits:30000,hitsMax:250000 };
  const tile = { x:20,y:20,state:'approved',confidenceSamples:2 };
  const frames = Array.from({ length: 5 }, (_,i) => ({ tick:100+i, creeps:[
    { key:'a', role:'hauler', action:'travel', x: i % 2 ? 20 : 19, y:20, fatigued:i===1 },
  ] }));
  const before = { layout:{ tick: 40, structures:[target] } };
  const after = { layout:{ tick: 100, controller:{ x:25,y:25 }, sources:[], minerals:[],
    terrainMap:'0'.repeat(2500), sites:[], creepFrames:frames,
    structures:[{...target,hits:35000}, { x:19,y:20,type:'road',hits:3000,hitsMax:5000 }] },
    traffic:{ candidateSampleTick:103, decisionTiles:[tile] } };
  return { before, after, report: () => infrastructureReview(before,after,100,104) };
}

test('measure net container health and estimate the repair deficit only for known layouts', () => {
  const { report, before, after } = fixture();
  const c = report().condition;
  assert.equal(c.elapsed, 60);
  assert.equal(c.containers[0].netHits, 5000);
  assert.equal(c.containers[0].atTrigger, true);
  assert.equal(c.containers[0].repairTo35, 525);
  assert.equal(c.weakestRoads[0].netHits, null);
  before.layout.tick = after.layout.tick;
  assert.equal(report().condition.containers[0].netHits, null);
});

test('count distinct moves, annotate next tick fatigue, and charge swamp construction separately', () => {
  const { report, after } = fixture();
  const r = report().investment;
  assert.equal(r.pairs, 4);
  assert.equal(r.ranked[0].visits, 2);
  assert.equal(r.ranked[0].workers, 1);
  assert.equal(r.ranked[0].nextTickFatigue, 1);
  assert.equal(r.ranked[0].buildEnergy, 300);
  assert.equal(r.ranked[0].workTicks, 60);
  after.layout.terrainMap = '2'.repeat(2500);
  assert.equal(report().investment.ranked[0].buildEnergy, 1500);
});

test('reject unsupported, protected, disconnected, occupied, stale and low confidence tiles', () => {
  for (const change of [
    a => { a.traffic.decisionTiles[0].state = 'emerging'; },
    a => { a.traffic.decisionTiles[0].confidenceSamples = 1; },
    a => { a.layout.structures.pop(); },
    a => { a.layout.terrainMap = '1'.repeat(2500); },
    a => { a.layout.sources.push({ x:20,y:20 }); },
    a => { a.layout.sites.push({ x:20,y:20,type:'extension' }); },
    a => { a.layout.creepFrames[1].creeps[0].role = 'miner'; },
    a => { a.layout.creepFrames.splice(2,1); },
    a => { a.traffic.candidateSampleTick = 99; },
    a => { a.layout.tick = 4; },
  ]) {
    const f = fixture();
    change(f.after);
    assert.equal(f.report().investment?.ranked.length ?? 0, 0);
  }
});

test('the reporting interval includes an earlier purchase that finished refilling inside it', () => {
  const { report, after } = fixture();
  after.spawnRefills = [{ tick:90,lastTick:100 },{ tick:99,lastTick:104 },{ tick:105,lastTick:109 }];
  assert.deepEqual(report().refills, [{ tick:99,lastTick:104 }]);
});

test('collector separates accepted repair intents from travel and stale structure health', () => {
  const { buildSummary } = require('../scripts/backup-telemetry');
  const { after } = fixture();
  const layout = after.layout;
  layout.sources.push({ x:9,y:10 });
  const repair = { key:'b', role:'builder', action:'repair', targetType:'container', targetX:10, targetY:10 };
  layout.creepFrames[3].creeps.push(repair);
  layout.creepFrames[4].creeps.push({ ...repair, action:'travel' });
  layout.creepFrames.push(layout.creepFrames[3]);
  const room = { economy:{ samples:[{ tick:100 }] }, layout };
  const report = buildSummary({ rooms:{ W1N1:room } },'test',Buffer.alloc(0)).rooms[0].maintenance;
  assert.equal(report.observedFrames, 5);
  assert.equal(report.layoutTick, 100);
  assert.equal(report.latestFrame, 104);
  assert.equal(report.containers[0].repairIntents, 1);
  assert.equal(report.containers[0].lastRepairTick, 103);
  assert.equal(report.containers[0].kind, 'source');
  assert.equal(report.containers[0].netHits, null);
});
