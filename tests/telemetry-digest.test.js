'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {digest}=require('../scripts/telemetry-digest');
test('digest retains selected evidence and omits frame arrays and secrets',()=>{
 const s={runtimeHeartbeat:{tick:123,consecutiveFailures:0,secret:'hidden'},rooms:[{room:'W19N23',layout:{tick:120,structures:[{type:'road'}],sites:[{type:'tower',progress:855,progressTotal:5000}],creepFrames:Array(1000).fill('hidden')}}]};
 const d=digest(s);assert.equal(d.rooms[0].roads,1);assert.equal(d.rooms[0].towerSites[0].progress,855);assert.equal(d.heartbeat.tick,123);assert.ok(!JSON.stringify(d).includes('hidden'));assert.deepEqual(digest({}).rooms,[]);
});
