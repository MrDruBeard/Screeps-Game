const test = require('node:test');
const assert = require('node:assert/strict');
const { workReport, buildSummary } = require('../scripts/backup-telemetry');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

test('only explicit worker waits classify idle frames and count loaded waits', () => {
  const creeps = ['tower-assigned','repair-claimed','repair-budget','no-repair',null,'unexpected']
    .map((detail,i)=>({role:'repairer',action:'idle',detail,cargoEnergy:i?30:0}));
  creeps.push({role:'builder',action:'idle',detail:'upgrade-budget',cargoEnergy:1});
  const [repair,builder] = workReport([{tick:1,creeps}]).roles;
  assert.deepEqual(repair.reasons,{towerAssigned:1,repairClaimed:1,repairBudget:1,noAvailableRepair:1,unknown:2});
  assert.equal(repair.loadedWaits,3);
  assert.deepEqual(builder.reasons,{upgradeBudget:1});
  assert.equal(builder.loadedWaits,1);
});

test('work report counts stationary harvest, fatigue and gaps independently', () => {
  const worker = { key:'a', role:'miner', x:1, y:2 };
  const frames = ['harvest','travel','travel','travel','blocked'].map((action,i) =>
    ({tick:[1,2,3,5,6][i], creeps:[{...worker,action,fatigued:i===3}]}));
  const report = workReport([...frames,frames[0]]);
  assert.equal(report.observedTicks,5);
  assert.equal(report.missingTicks,1);
  assert.deepEqual(report.roles[0].reasons,{workIntent:1,travelStationary:1,travelUnknown:1,fatigue:1,blockedIntent:1});
  assert.equal(workReport([]),null);
});

test('archive handles legacy, spawning and no-target states', () => {
  const tuple = ['a',1,2,'hauler','idle',null,null,null,null,null,null,null,null,40,50,true];
  const creeps = [tuple,[...tuple,1],{action:'idle',role:'hauler',detail:'no-delivery'},
    {action:'idle',role:'hauler',detail:'no-pickup'}];
  const room = {layout:{creepFrames:[{tick:10,creeps}]},economy:{samples:[{tick:10}]}};
  const summary = buildSummary({rooms:{W1N1:room}},'date',Buffer.from('test'));
  assert.deepEqual(summary.rooms[0].workReport.roles[0].reasons,
    {loadedIdle:1,spawning:1,noDeliveryTarget:1,noPickupTarget:1});
});

test('hauler intent trace stays empty without targets and preserves one transfer or pickup with targets', () => {
  const script = fs.readFileSync(path.join(__dirname,'../src/role.hauler.js'),'utf8');
  for (const working of [true,false]) for (const found of [true,false]) {
    const trace = [], notes = [];
    const utils = {updateWorking:()=>working,controllerContainer:()=>null,sourceContainers:()=>[]};
    const activity = {record:(_c,_a,_t,_d,reason)=>notes.push(reason),recordResult:()=>{}};
    const mod = {exports:{}};
    vm.runInNewContext(script,{module:mod,require:n=>n==='utils'?utils:n==='energyCollection'?{collect:c=>{if (!found) return false; c.pickup({}); return true;}}:activity,
      RESOURCE_ENERGY:'energy',FIND_MY_STRUCTURES:1,FIND_DROPPED_RESOURCES:2,
      Game:{creeps:{}},_:{countBy:()=>({}),filter:()=>[]},ERR_NOT_IN_RANGE:-9});
    mod.exports.run({memory:{},room:{},store:{getCapacity:()=>50},
      pos:{findClosestByPath:()=>found?{}:null},
      pickup:()=>trace.push('pickup'),transfer:()=>trace.push('transfer')});
    assert.deepEqual(trace,found?[working?'transfer':'pickup']:[]);
    assert.deepEqual(notes,found?[]:[working?'no-delivery':'no-pickup']);
  }
});
