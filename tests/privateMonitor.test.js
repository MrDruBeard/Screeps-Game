const test=require('node:test'),assert=require('node:assert/strict');
const {publish}=require('../src/privateMonitor');
test('private observations wait for activation, stay bounded and never overwrite foreign data',()=>{
 const r={name:'W19N23',controller:{my:true,level:3,progress:555},memory:{defensiveBudget:{enabled:true,discretionaryTotal:25}},fortDefenses:[{hits:15000},{hits:10000}]};
 const calls=[],raw={segments:{},setActiveSegments:ids=>calls.push(ids)};
 const step=t=>publish(r,raw,t,{},9000);
 step(1);assert.deepEqual(raw.segments,{});step(2);
 const s=JSON.parse(raw.segments[91]);
 assert.deepEqual([s.count,s.min,s.avg,s.below,s.routine],[2,10000,12500,1,25]);
 assert.ok(raw.segments[91].length<1024);step(3);assert.equal(JSON.parse(raw.segments[91]).tick,2);
 r.controller.level=4;step(4);assert.equal(JSON.parse(raw.segments[91]).tick,4);
 raw.segments[91]='legacy';step(5);assert.equal(raw.segments[91],'legacy');
 raw.segments[4]='other';step(6);assert.equal(calls.length,5);
 assert.deepEqual(calls[0],[91]);assert.equal(raw.segments[4],'other');
});
test('counts role gaps once per tick and splits accepted repair energy',()=>{
 const r={name:'W19N23',controller:{my:true},memory:{},find:()=>[],monitorTower:10,monitorWorker:2};
 const creep={room:r,memory:{role:'miner'}};
 Object.assign(global,{Game:{time:11,shard:{name:'shard3'},cpu:{bucket:9000},rooms:{W19N23:r},creeps:{creep}},
   Memory:{runtimeHeartbeat:{}},RawMemory:{segments:{},setActiveSegments(){}},FIND_CONSTRUCTION_SITES:111});
 try{
  const {run}=require('../src/privateMonitor');
  run();run();
  const c=r.memory.monitorTotals;
  assert.deepEqual([c.gaps,c.tower,c.worker],[1,10,2]);
  Game.time++;Game.creeps.h={room:r,memory:{role:'hauler'}};
  run();assert.deepEqual([c.deficit,c.gaps],[0,1]);
  Game.time++;Game.cpu.bucket=50;run();assert.equal(c.tick,12);
 }finally{for(const k of ['Game','Memory','RawMemory','FIND_CONSTRUCTION_SITES'])delete global[k];}
});
test('worker rows expose only current observations and bounded fields',()=>{
 const {observation}=require('../src/privateMonitor');
 const c={id:'abc123',name:'private',pos:{x:1,y:2},memory:{role:'miner',other:'private',
  __dashboardAction:{tick:40,action:'travel',detail:'harvest',targetX:0,targetY:49}}};
 assert.deepEqual(observation(c,40).slice(0,8),['abc123','miner',1,2,'travel','harvest',0,49]);
 assert.deepEqual(observation(c,41).slice(4,8),[null,null,null,null]);
 assert.ok(!JSON.stringify(observation(c,40)).includes('private'));
 c.memory.__dashboardAction.detail='x'.repeat(80);
 assert.equal(observation(c,40)[5],null);
});
