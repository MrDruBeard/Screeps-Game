const test=require('node:test'),assert=require('node:assert/strict');
const {estimate,label}=require('../src/rclEta');
const c={level:3,progress:9000,progressTotal:135000};
const samples=Array.from({length:11},(_,i)=>({tick:i*100,capturedAtMs:100000+i*400000,controller:{...c,progress:1000+i*800}}));
test('measured rate and wall time yield stable ETA',()=>{
 const e=estimate(samples,c,1000);
 assert.equal(e.rate,8);assert.equal(e.tickSeconds,4);assert.equal(e.ticks,15750);assert.equal(e.seconds,63000);assert.equal(e.confidence,'high');
 assert.equal(label(e),'ETA ~17h 30m (high)');
});
test('short history is low confidence; missing and stale history are unavailable',()=>{
 assert.equal(estimate(samples.slice(-3),c,1000).confidence,'low');
 assert.equal(estimate(samples.slice(-2),c,1000).status,'calculating');
 assert.equal(estimate(samples,c,1200).status,'calculating');
 assert.equal(estimate(samples,{...c,level:4},1000).status,'calculating');
 assert.equal(estimate(samples,{...c,level:8},1000).status,'max');
});
test('stalled progress does not invent an ETA',()=>{
 const stalled=samples.map(s=>({...s,controller:{...c}}));
 assert.equal(estimate(stalled,c,1000).status,'stalled');
});
