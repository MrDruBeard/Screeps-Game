const test=require('node:test');
const assert=require('node:assert/strict');
const {scoreExtensions}=require('../src/layoutOptimizer');
const distance=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));
test('shared access reduces refill stops',()=>{
 const result=scoreExtensions([{x:11,y:10},{x:11,y:11},{x:10,y:11}],{x:10,y:10},()=>true,distance);
 assert.equal(result.feasible,true);assert.equal(result.stops,1);assert.equal(result.travel,0);assert.equal(result.transfers,3);
});
test('inaccessible layout is rejected',()=>{
 assert.equal(scoreExtensions([{x:11,y:10}],{x:10,y:10},()=>false,distance).feasible,false);
 assert.equal(scoreExtensions([{x:11,y:10}],{x:10,y:10},()=>true,()=>Infinity).feasible,false);
});
