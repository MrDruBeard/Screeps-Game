const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const moduleObject = { exports: {} };
const context = { module: moduleObject, STRUCTURE_CONTAINER: 'container',
  FIND_CONSTRUCTION_SITES: 'sites', ERR_NOT_IN_RANGE: -9, Game:{time:100,creeps:{}},
  require(name) { return name === 'utils' ? { updateWorking: () => true, maintenanceTarget:()=>null } : { recordResult() {}, record() {} }; }
};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/role.builder.js'),'utf8'),context);
const builder = moduleObject.exports;
const site = structureType => ({ structureType, id:structureType, progressTotal:300 });
test('containers, capacity and roads take precedence in order', () => {
  const sites = ['wall','road','extension','container'].map(site);
  for (const expected of ['container','extension','road','wall']) {
    assert.equal(builder.prioritySites(sites)[0].structureType, expected);
    sites.splice(sites.findIndex(s => s.structureType === expected),1);
  }
});
test('unreachable preferred site falls back to reachable construction', () => {
  const road = site('road'), container = site('container');
  let built;
  builder.run({memory:{},room:{find:()=>[container,road]},pos:{getRangeTo:()=>1,findClosestByPath:sites=>sites.includes(road)?road:null},build:s=>{built=s;return 0;}});
  assert.equal(built,road);
});

test('builder retains valid assignment across ticks and switches for higher priority',()=>{
 const a={...site('road'),id:'a'}, b={...site('road'),id:'b'}, container=site('container');
 let near=a;
 const creep={memory:{},pos:{getRangeTo:s=>s===near?1:10,findClosestByPath:s=>s[0]}};
 context.Game.time=200;
 assert.equal(builder.chooseSite(creep,[a,b]),a);
 near=b; context.Game.time=201;
 assert.equal(builder.chooseSite(creep,[a,b]),a);
 context.Game.time=202;
 assert.equal(builder.chooseSite(creep,[a,b,container]),container);
 context.Game.time=203;
 assert.equal(builder.chooseSite(creep,[b]),b);
});

test('first builder takes storage and second can build a nearby extension',()=>{
 context.Game.time=901;
 const storage={...site('storage'),progressTotal:30000},ext=site('extension');
 const worker=()=>({memory:{},pos:{getRangeTo:s=>s===ext?1:6,findClosestByPath:sites=>sites[0]}});
 assert.equal(builder.chooseSite(worker(),[ext,storage]),storage);
 assert.equal(builder.chooseSite(worker(),[ext,storage]),ext);
});

test('only funded essential work claims a road worker and accepted intents debit actual remaining progress',()=>{
 Object.assign(context,{OK:0,WORK:'work',BUILD_POWER:5,RESOURCE_ENERGY:'energy'});
 context.Game.shard={name:'shard3'};
 context.Game.time=1000;
 const old=context.require;
 context.require=name=>name==='workforceJobs'?{surplus:()=>true,assign:()=>null}:name==='activity'?{record(){},recordResult(){}}:old(name);
 try{
  const roads=[1,2].map(x=>({...site('road'),id:String(x),pos:{x,y:5},progress:296}));
  const ledger={tick:1000,balance:3,spent:0};
  const room={name:'W19N23',memory:{roadConstruction:ledger,planner:{essentialRoadSites:{'2:5':999}}},find:()=>roads};
  const built=[];
  const worker=name=>({name,room,memory:{},getActiveBodyparts:()=>2,store:{energy:10},
    pos:{getRangeTo:()=>1,findClosestByPath:s=>s[0]},build:s=>{built.push(s.id);return 0;}});
  builder.run(worker('a'),true);
  assert.deepEqual(built,[]);
  ledger.balance=5;
  builder.run(worker('a'),true);
  builder.run(worker('b'),true);
  assert.deepEqual(built,['2']);
  assert.equal(ledger.balance,1);
  assert.equal(ledger.spent,4);
 }finally{context.require=old;delete context.Game.shard;}
});
