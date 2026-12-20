'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { compareRoads } = require('../scripts/road-review');

function summary(frameTick, latestSampleTick) {
  const room = 'W19N23';
  return {
    shard: 'shard3', freshness: { rooms: [{ room, frameTick }] },
    rooms: [{ room, latestSampleTick, controller: { level: 2, progress: latestSampleTick } }]
  };
}

test('overlapping archives use independent clocks and retained completion timestamps', () => {
  const a = summary(153, 143);
  const b = summary(307, 243);
  b.rooms[0].economyHistory = [143, 243, 243, 343].map(tick => ({ tick }));
  b.rooms[0].traffic = {
    decisionEvents: [153, 244, 244, 308].map(tick => ({ type: 'road_review', tick, candidateCount: 0 })),
    roadRecords: [{ siteCreatedAt: 153, completedAt: 154 }, { siteCreatedAt: 307, completedAt: null }]
  };
  const report = compareRoads(a, b, 'W19N23');
  assert.equal(report.newEconomySamples, 1);
  assert.deepEqual(report.reviews, [{ tick: 244, candidates: 0, states: null }]);
  assert.equal(report.observedPlacements, 1);
  assert.equal(report.observedCompletions, 1);
  assert.equal(report.controllerGain, 100);
});

test('missing evidence, repeated samples and level changes do not imply zero gain', () => {
  const a = summary(153, 143);
  const b = summary(200, 143);
  const report = compareRoads(a, b, 'W19N23');
  for (const key of ['reviews', 'observedPlacements', 'observedCompletions', 'controllerGain', 'newEconomySamples']) {
    assert.equal(report[key], null);
  }
  const c = summary(250, 243);
  c.rooms[0].controller.level++;
  assert.equal(compareRoads(a, c, 'W19N23').controllerGain, null);
});

test('reject stale frames, missing rooms, mismatched shards and clock resets', () => {
  const a = summary(153, 143);
  assert.throws(() => compareRoads(a, a, 'W19N23'), /advancing/);
  assert.throws(() => compareRoads(a, summary(180, 43), 'W19N23'), /ordered/);
  assert.throws(() => compareRoads(a, a, 'W1N1'), /Missing/);
  assert.throws(() => compareRoads(a, { ...a, shard: 'shard2' }, 'W19N23'), /shard/);
});

test('strategic comparisons require distinct candidate samples',()=>{
 const a=summary(153,143), b=summary(307,243);
 a.rooms[0].traffic={candidateSampleTick:140};
 b.rooms[0].traffic={candidateSampleTick:140,decisionTiles:[]};
 b.rooms[0].layout={terrainMap:'0'.repeat(2500),structures:[{type:'spawn',x:10,y:10}],sources:[{x:15,y:10}],controller:{x:10,y:15}};
 assert.equal(compareRoads(a,b,'W19N23').strategic,null);
 b.rooms[0].traffic.candidateSampleTick=240;
 const result=compareRoads(a,b,'W19N23',3).strategic;
 assert.equal(result.candidateSampleTick,240);
 assert.deepEqual(result.scenarios.map(s=>s.threshold),[220,180,150]);
});
