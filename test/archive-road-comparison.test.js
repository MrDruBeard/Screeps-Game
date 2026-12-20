'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { analyze } = require('../scripts/archive-road-comparison');
test('archive comparison preserves approval gate and measures road wear',()=>{
  const summary={rooms:[{room:'W19N23',economicState:'surplus',traffic:{decisionTiles:[
    {x:1,y:2,state:'approved',score:310,hits:12},
    {x:2,y:2,state:'blocked',score:999,hits:99}
  ]},layout:{structures:[{type:'road',hits:600,hitsMax:5000},{type:'road',hits:5000,hitsMax:5000}]}}]};
  const result=analyze(summary,'W19N23',[{x:2,y:2}],6);
  assert.equal(result.approvedCount,1);
  assert.equal(result.hybrid[0].x,1);
  assert.deepEqual(result.maintenance,{observedRoads:2,belowOrAt20Percent:1,missingHits:4400});
  assert.throws(()=>analyze(summary,'missing',[],1),/Missing room/);
});

test('automatic routes report coverage without approving new tiles',()=>{
 const summary={rooms:[{room:'W19N23',traffic:{decisionTiles:[]},layout:{terrainMap:'0'.repeat(2500),structures:[{type:'spawn',x:10,y:10}],sources:[{x:15,y:10}],controller:{x:10,y:15}}}]};
 const result=analyze(summary,'W19N23',null,6);
 assert.ok(result.routeCoverage.missingRoadTiles>0);
 assert.equal(result.routeCoverage.unreachable.length,0);
 assert.deepEqual(result.hybrid,[]);
});
