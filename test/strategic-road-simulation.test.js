'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {simulate}=require('../scripts/strategic-road-simulation');
const {generate}=require('../scripts/archive-road-routes');
test('only fresh repeated strategic evidence enters reduced score scenarios',()=>{
 const layout={terrainMap:'0'.repeat(2500),structures:[{type:'spawn',x:10,y:10}],sources:[{x:15,y:10}],controller:{x:10,y:15}};
 const p=generate(layout).tiles[0];
 const tile={...p,state:'emerging',freshness:'fresh',confidenceSamples:2,reason:'Connected candidate is below the automatic score threshold',score:190,hits:20};
 const room={layout,economicState:'surplus',traffic:{decisionTiles:[tile,{...tile,x:40,y:40},{...tile,freshness:'stale'}]}};
 assert.deepEqual(simulate(room,1).map(s=>s.additionalCount),[0,1,1]);
 assert.equal(simulate({...room,economicState:'normal'},1)[1].additionalCount,0);
 assert.equal(simulate(room,0)[1].selected.length,0);
});
