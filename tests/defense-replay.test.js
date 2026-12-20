'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {replay}=require('../scripts/defense-replay');
test('replay removes only road conflicts, preserves access and tests final closure',()=>{
 const l={terrainMap:'0'.repeat(2500),controller:{x:24,y:26},sources:[{x:20,y:25}],
   creeps:[{x:26,y:25,role:'defender'}],sites:[],structures:[{x:25,y:25,type:'spawn'},{x:23,y:25,type:'tower'}]};
 const opts={minimumHits:10000,damagePerTick:300,surplus:12000};
 const tile=replay(l,opts).preview.roads[0];
 l.structures.push({type:'constructedWall',x:tile%50,y:Math.floor(tile/50)},{type:'constructedWall',x:1,y:45});
 const before=JSON.stringify(l),r=replay(l,opts);
 assert.equal(r.remaining,1);
 assert.equal(r.conflicts.length,1);
 assert.equal(r.activationHold,true);
 assert.equal(r.accessible,true);
 assert.equal(r.stages.at(-1).exposed,false);
 assert.equal(JSON.stringify(l),before);
 assert.equal(replay({...l,creeps:[]},opts).status,'blocked');
});
