const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
function fixture(){
 const mod={exports:{}};
 const game={time:100,cpu:{bucket:10000,limit:20,getUsed:()=>5}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/workforceJobs.js'),'utf8'),{
   module:mod,Game:game,WORK:'work',FIND_HOSTILE_CREEPS:1,FIND_CONSTRUCTION_SITES:2});
 const walls=[12000,11000,90000].map((hits,i)=>({hits,hitsMax:100000,id:String(i)}));
 const room={name:'W19N23',controller:{my:true,ticksToDowngrade:20000},energyAvailable:800,energyCapacityAvailable:800,
   memory:{economicPolicy:{state:'surplus',lastEvaluationTick:100,forecast:{reserve:0,rate:20,accessible:4000}},
     defensiveBudget:{enabled:true}},repairClaims:new Map(),find:()=>[],fortDefenses:walls,
     fortRepair:walls[1],fortCanSpend:()=>true,fortBands:{emergency:{start:10000},routine:{stop:100000}}};
 const assign=name=>mod.exports.assign({room,name,memory:{},pos:{getRangeTo:()=>2},getActiveBodyparts:()=>3});
 return {room,assign,game,choose:mod.exports.chooseReinforcement};
}
test('parallel workers use separate weak targets and respect tower claims',()=>{
 const {room,assign}=fixture();
 room.towerRampartRepair='1';
 room.repairClaims.set('1','tower');
 assert.equal(assign('a').target.id,'0');
 assert.equal(room.repairClaims.get('0'),'a');
 assert.equal(assign('b'),null);
 assert.equal(room.repairClaims.has('2'),false);
});
test('one surplus helper when repair credits are spent, no upgrade in an emergency',()=>{
 const {room,assign}=fixture();
 room.fortCanSpend=()=>false;
 assert.equal(assign('weak'),null);
 room.fortDefenses.forEach(s=>s.hits=s.hitsMax);
 assert.equal(assign('a').job,'upgrade');
 assert.equal(assign('b'),null);
 room.memory.defensiveObjective={tier:'emergency'};
 assert.equal(assign('c'),null);
});
test('spare assignments yield to builds, hostile sightings, low CPU, scheduled replacements and stale forecasts',()=>{
 for(const change of [
  r=>r.find=t=>t===2?[{}]:[], r=>r.find=t=>t===1?[{}]:[], r=>r.energyAvailable=500,
  r=>r.memory.economicPolicy.forecast.reserve=550,r=>r.memory.economicPolicy.lastEvaluationTick=89,
  (r,g)=>g.cpu.bucket=500,r=>r.memory.economicPolicy.forecast.miningRisk=true,
 ]){
   const {room,game,assign}=fixture();
   change(room,game);
   assert.equal(assign('spare'),null);
 }
});

test('reinforcement review retains valid targets then reconsiders travel',()=>{
 const {choose}=fixture();
 const a={id:'a',hits:11000},b={id:'b',hits:12000};
 const creep={memory:{upkeepTarget:'a',upkeepReview:100},pos:{getRangeTo:s=>s===a?5:1}};
 assert.equal(choose(creep,[a,b],124),a);
 assert.equal(choose(creep,[a,b],125),b);
 assert.equal(creep.memory.upkeepReview,125);
});
test('invalid reinforcement target overrides review immediately',()=>{
 const {choose}=fixture();
 const creep={memory:{upkeepTarget:'a',upkeepReview:100},pos:{getRangeTo:()=>1}};
 const b={id:'b',hits:12000};
 assert.equal(choose(creep,[b],101),b);
 assert.equal(choose(creep,[],102),undefined);
 assert.equal(creep.memory.upkeepTarget,undefined);
});

test('surplus helper fails closed on missing defense evidence or unfinished construction',()=>{
 for(const change of [
  r=>delete r.fortBands.routine,
  r=>r.fortDefenses=[],
  r=>r.fortDefenses[0].hits=99999,
  r=>r.find=t=>t===2?[{}]:[],
  r=>r.memory.defensiveBudget.enabled=false
 ]){
  const {room,assign}=fixture();
  room.fortCanSpend=()=>false;
  room.fortDefenses.forEach(s=>s.hits=s.hitsMax);
  change(room);
  assert.equal(assign('helper'),null);
 }
});

test('RCL3 rush permits multiple helpers before milestone but restores defense gate at RCL4',()=>{
 const {room,assign}=fixture();
 room.controller.level=3;
 room.fortCanSpend=()=>false;
 room.fortDefenses.forEach(s=>s.hits=25000);
 room.fortDefenses[0].hits=24999;
 assert.equal(assign('early').job,'upgrade');
 assert.equal(assign('second').job,'upgrade');
 room.controller.level=4;
 assert.equal(assign('after'),null);
 room.controller.level=3;
 room.memory.defensiveObjective={tier:'emergency'};
 assert.equal(assign('emergency'),null);
});

test('road queue leaves spare RCL3 workers available for budgeted progression',()=>{
 const {room,assign}=fixture();
 room.controller.level=3;
 room.memory.roadConstruction={tick:100,balance:0};
 room.find=t=>t===2?[{structureType:'road',pos:{x:10,y:10}}]:[];
 assert.equal(assign('spare').job,'upgrade');
});
