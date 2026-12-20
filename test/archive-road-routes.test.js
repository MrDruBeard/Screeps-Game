'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {generate}=require('../scripts/archive-road-routes');
test('routes avoid walls and occupied positions',()=>{
  const terrain=Array(2500).fill('0');terrain[10*50+11]='1';
  const layout={terrainMap:terrain.join(''),structures:[{type:'spawn',x:10,y:10},{type:'extension',x:11,y:11}],sources:[{x:15,y:10}],controller:{x:10,y:15}};
  const result=generate(layout);
  assert.equal(result.unreachable.length,0);
  assert.ok(result.tiles.length>0);
  assert.ok(result.tiles.every(p=>!(p.x===11&&(p.y===10||p.y===11))));
  assert.throws(()=>generate({...layout,terrainMap:'bad'}),/encoding/);
});
test('unreachable targets are reported',()=>{
  const terrain=Array(2500).fill('1');terrain[510]='0';
  const result=generate({terrainMap:terrain.join(''),structures:[{type:'spawn',x:10,y:10}],sources:[{x:15,y:10}],controller:{x:10,y:15}});
  assert.equal(result.unreachable.length,2);
});
