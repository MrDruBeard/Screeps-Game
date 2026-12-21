const test=require('node:test');
const assert=require('node:assert/strict');
const {simulate}=require('../scripts/layout-traffic-simulation');
test('parallel directional corridors avoid head-on baseline deadlock',()=>{
 const single=simulate({lanes:1}),dual=simulate({lanes:2});
 assert.equal(dual.completed,12);
 assert.ok(single.unfinished>0);
 assert.deepEqual(dual,simulate({lanes:2}));
});
test('reject invalid scenario',()=>assert.throws(()=>simulate({length:0})));
