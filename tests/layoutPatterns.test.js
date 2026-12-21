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

test('link candidates follow functional energy endpoints',()=>{
 const {endpointLinks}=require('../src/layoutPatterns');
 const endpoints=[{role:'source',service:{x:10,y:12}},{role:'controller',service:{x:40,y:30}},{role:'storage',service:{x:25,y:25}}];
 const result=endpointLinks(endpoints,()=>true,()=>true);
 assert.equal(result.length,3);
 for(const e of result){assert.equal(e.candidates.length,8);assert.ok(e.candidates.every(p=>Math.max(Math.abs(p.x-e.service.x),Math.abs(p.y-e.service.y))===1));}
});
