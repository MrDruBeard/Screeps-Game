const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
test('repairers claim distinct targets and reset claims next tick',()=>{
 const context={require:()=>({}),module:{exports:{}},Game:{time:1}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/role.repairer.js'),'utf8'),context);
 const {chooseTarget}=context.module.exports;
 const a={id:'a',structureType:'container',hits:100,hitsMax:1000};
 const b={id:'b',structureType:'road',hits:200,hitsMax:1000};
 const creep={memory:{},pos:{getRangeTo:()=>1}};
 assert.equal(chooseTarget([a,b],creep).id,'a');
 assert.equal(chooseTarget([a,b],creep).id,'b');
 assert.equal(chooseTarget([a,b],creep),undefined);
 context.Game.time++;
 assert.equal(chooseTarget([a,b],creep).id,'a');
});

test('retain ongoing repairs unless urgent target appears',()=>{
 const context={require:()=>({}),module:{exports:{}},Game:{time:1}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/role.repairer.js'),'utf8'),context);
 const {chooseTarget}=context.module.exports;
 const road={id:'road',structureType:'road',hits:200,hitsMax:1000};
 const container={id:'container',structureType:'container',hits:300,hitsMax:1000};
 const creep={memory:{repairTarget:'road'},pos:{getRangeTo:()=>1}};
 assert.equal(chooseTarget([road,container],creep).id,'road');
 context.Game.time++;container.hits=50;
 assert.equal(chooseTarget([road,container],creep).id,'container');
});

test('tower, builder and repairer share charges and claims only for accepted intents',()=>{
 const policy=require('../src/defensivePolicy');
 const wall={id:'wall',structureType:'constructedWall',hits:50000,hitsMax:300000,pos:{roomName:'W19N23'}};
 const ledger={enabled:true,balance:14,spent:0};
 const tower={id:'tower',store:{energy:900,getCapacity:()=>1000},repair:()=>0};
 const room={name:'W19N23',energyAvailable:800,energyCapacityAvailable:800,fortDefenses:[wall],fortRepair:wall,
  memory:{defensiveObjective:{id:'wall',tier:'routine'},defensiveBudget:ledger},
  find:key=>({structures:[wall],towers:[tower]})[key]||[],
  fortCost:c=>Math.min(c.store.energy,c.getActiveBodyparts()),fortCanSpend:n=>policy.canSpend(room,n),fortSpend:n=>policy.spend(room,n)};
 const waits=[];
 const modules={utils:{updateWorking:()=>true,maintenanceTarget:()=>null,upgrade:()=>{}},
   activity:{recordResult:()=>{},travel:()=>{},record:(c,a,t,d,reason)=>waits.push(reason)}};
 const Game={time:10,creeps:{},getObjectById:()=>wall};
 const load=name=>{
  const context={module:{exports:{}},require:k=>modules[k],Game,OK:0,ERR_NOT_IN_RANGE:-9,
   FIND_STRUCTURES:'structures',FIND_MY_STRUCTURES:'towers',FIND_MY_CREEPS:'workers',FIND_HOSTILE_CREEPS:'hostiles',
   FIND_CONSTRUCTION_SITES:'sites',RESOURCE_ENERGY:'energy',TOWER_ENERGY_COST:10,STRUCTURE_CONTAINER:'container',STRUCTURE_SPAWN:'spawn'};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/'+name+'.js'),'utf8'),context);
  return modules[name]=context.module.exports;
 };
 const builder=load('role.builder'),repairer=load('role.repairer'),defense=load('defense');
 let calls=0,result=0;
 const creep=name=>({name,room,memory:{},pos:{getRangeTo:()=>2,findClosestByPath:()=>null},
   store:{energy:30},getActiveBodyparts:()=>2,repair:()=>{calls++;return result;},moveTo:()=>{}});
 const next=()=>{Game.time++;room.repairClaims=new Map();delete room.towerRampartRepair;};
 next();defense.run(room);builder.run(creep('b'));repairer.run(creep('r'));
 assert.deepEqual([calls,ledger.balance,ledger.spent],[0,4,10]);
 Game.creeps.other={memory:{home:room.name,role:'repairer'},ticksToLive:900};
 next();builder.run(creep('b'));repairer.run(creep('r'));
 assert.deepEqual([calls,ledger.balance,ledger.spent],[1,2,12]);
 next();result=-9;repairer.run(creep('r'));
 assert.deepEqual([calls,ledger.balance,ledger.spent],[2,2,12]);
 next();result=0;repairer.run(creep('r'));builder.run(creep('b'));
 assert.deepEqual([calls,ledger.balance,ledger.spent],[3,0,14]);
 next();builder.run(creep('b'));repairer.run(creep('r'));assert.equal(calls,3);
 assert.equal(ledger.discretionaryTotal,14);
 assert.deepEqual(waits.filter(w=>w!=='no-eligible-job'),['tower-assigned','repair-claimed','repair-budget']);
 assert.ok(waits.includes('no-eligible-job'));
 let upgrades=0;
 modules.utils.upgrade=()=>upgrades++;
 next();builder.run(creep('b'));assert.equal(upgrades,0);
 next();room.memory.defensiveObjective.tier='emergency';ledger.enabled=false;
 repairer.run(creep('r'));builder.run(creep('b'));
 assert.deepEqual([calls,ledger.balance,ledger.spent],[4,0,16]);
 const after=policy.accrue(ledger,100,0,false);
 assert.deepEqual([after.discretionaryTotal,after.emergencyTotal,after.spent],[14,2,0]);
});
