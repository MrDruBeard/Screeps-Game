const test=require('node:test');
const assert=require('node:assert/strict');
const {hubPatterns}=require('../src/layoutPatterns');
test('hub patterns reserve distinct adjacent structures and service tile',()=>{
 const patterns=hubPatterns([{x:25,y:25}],p=>p.x!==24,()=>true);
 assert.ok(patterns.length);
 for(const p of patterns){
  assert.equal(new Set(p.reserved.map(q=>q.y*50+q.x)).size,5);
  assert.deepEqual(p.structures.map(s=>s.type),['storage','terminal','factory','link']);
  assert.ok(p.structures.every(s=>Math.max(Math.abs(s.x-25),Math.abs(s.y-25))===1&&s.x!==24));
 }
});
test('hub rejects insufficient space or inaccessible service',()=>{
 assert.deepEqual(hubPatterns([{x:25,y:25}],()=>false,()=>true),[]);
 assert.deepEqual(hubPatterns([{x:25,y:25}],()=>true,()=>false),[]);
});
