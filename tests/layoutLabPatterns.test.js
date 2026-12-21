const test=require('node:test');
const assert=require('node:assert/strict');
const {labPatterns}=require('../src/layoutPatterns');
test('lab patterns preserve reaction ranges and service access',()=>{
 const patterns=labPatterns([{x:25,y:25}],()=>true,()=>true);
 assert.ok(patterns.length);
 for(const p of patterns){
  assert.equal(new Set(p.structures.map(q=>q.x+':'+q.y)).size,10);
  for(const o of p.outputs)for(const i of p.inputs)assert.ok(Math.max(Math.abs(o.x-i.x),Math.abs(o.y-i.y))<=2);
 }
 assert.deepEqual(labPatterns([{x:25,y:25}],()=>false,()=>true),[]);
});
