const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const moduleObject = { exports: {} };
const context = { module: moduleObject, STRUCTURE_CONTAINER: 'container',
  FIND_CONSTRUCTION_SITES: 'sites', ERR_NOT_IN_RANGE: -9, Game:{time:100,creeps:{}},
  require(name) { return name === 'utils' ? { updateWorking: () => true, maintenanceTarget:()=>null } : { recordResult() {} }; }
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
