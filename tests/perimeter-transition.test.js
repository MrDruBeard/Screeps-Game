'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {review}=require('../scripts/perimeter-transition');
test('blocked proposal never recommends removal',()=>{
 const layout={terrainMap:'0'.repeat(2500),structures:[{type:'spawn',x:1,y:1},{type:'constructedWall',x:10,y:10}],sources:[{x:15,y:15}],controller:{x:20,y:20},creeps:[],sites:[]};
 const before=JSON.stringify(layout);
 const result=review(layout);
 assert.equal(result.status,'blocked');
 assert.deepEqual(result.removalCandidates,[]);
 assert.equal(JSON.stringify(layout),before);
});
