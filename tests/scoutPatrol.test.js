const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const homeName='W19N23',east='W18N23',west='W20N23';
function fixture(){
 const mod={exports:{}};
 const home={name:homeName,controller:{my:true,ticksToDowngrade:20000},energyAvailable:800,energyCapacityAvailable:800,
  memory:{economicPolicy:{state:'surplus',lastEvaluationTick:5000,forecast:{reserve:0}}},
  find:type=>type===1?[]:type===2?[{},{}]:[]};
 const crew=['miner','miner','hauler','repairer','repairer','defender'].map(role=>({
   memory:{role,home:homeName},room:home,ticksToLive:500}));
 const game={time:5000,shard:{name:'shard3'},map:{describeExits:()=>({3:east,7:west,1:'W19N24'})},
   rooms:{[homeName]:home},creeps:crew,cpu:{bucket:9000}};
 const constants={Game:game,module:mod,FIND_HOSTILE_CREEPS:1,FIND_SOURCES:2,FIND_MY_SPAWNS:3,
   MOVE:'move',ERR_NO_PATH:-2,ERR_NOT_IN_RANGE:-9,RoomPosition:class{constructor(x,y,name){this.roomName=name;}}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/scoutPatrol.js'),'utf8'),constants);
 return {home,game,crew,...mod.exports};
}
test('one unarmed scout, named exits only, rotates stale observations and backs off on danger and losses',()=>{
 const {home,plan,select}=fixture();
 const order=plan(home);
 assert.equal(order.body.join(','),'move');
 assert.equal(order.memory.target,east);
 assert.equal(select(['W19N24'],{}, {},5000),null);
 assert.equal(select([east,west],{}, {[east]:4999},5000),west);
 assert.equal(select([east,west],{[east]:{occupied:true,tick:1},[west]:{tick:4999}}, {},5000),null);
 assert.equal(select([east,west],{[east]:{fortified:true,tick:1}}, {},5000),west);
 assert.equal(select([east,west],{[east]:{lastDanger:3000,tick:3000},[west]:{tick:4900}}, {},5000),null);
 assert.equal(select([east,west],{[east]:{tick:3000},[west]:{tick:3200}},{[east]:2980,[west]:3180},5000),east);
});
test('no competing mission, unsafe home, expiring staff, reduced pool or paused patrol',()=>{
 for(const change of [
   h=>h.memory.expedition={mode:'mine'},h=>h.energyAvailable=799,h=>h.memory.scoutingPaused=true,
   h=>h.memory.economicPolicy.forecast.reserve=550,h=>h.controller.ticksToDowngrade=2000,
   (h,g)=>g.creeps[0].ticksToLive=150,(h,g)=>g.creeps.pop(),
   (h,g)=>g.creeps.push({memory:{role:'scout',home:homeName}}),h=>h.find=()=>[{}],
   (h,g)=>g.shard.name='shard2',
 ]){
  const {home,game,plan}=fixture();change(home,game);
  assert.equal(plan(home),null);
 }
});
test('observe on entry, immediately turn home, recycle and never issue hostile actions',()=>{
 const {home,game,plan,run}=fixture();
 const visits=[],moves=[];
 const c={room:home,memory:{...plan(home).memory,home:homeName},
   moveTo:(p,opt)=>{moves.push(p.roomName);assert.equal(opt.maxRooms,2);return 0;}};
 const record=(base,room)=>visits.push(room.name);
 run(c,record);
 c.room={name:east};run(c,record);
 assert.deepEqual(visits,[east]);assert.deepEqual(moves,[east,homeName]);
 let recycled=0;
 home.find=type=>type===3?[{recycleCreep:()=>{recycled++;return 0;}}]:[];
 c.room=home;game.time++;run(c,record);
 assert.equal(recycled,1);
});

test('enemy sighting updates actual expedition intelligence, withdraws and selects the other exit',()=>{
 const {home,game,plan,run}=fixture();
 const mod={exports:{}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/expedition.js'),'utf8'),{
   module:mod, Game:game,FIND_HOSTILE_CREEPS:1,FIND_SOURCES:2,FIND_HOSTILE_STRUCTURES:3,
   STRUCTURE_TOWER:'tower',STRUCTURE_KEEPER_LAIR:'keeperLair',HEAL:'heal',RANGED_ATTACK:'ranged_attack'});
 const order=plan(home);
 const room={name:east,controller:{owner:{}},find:type=>type===1?[{}]:type===2?[{id:'a'}]:[]};
 const moves=[];
 const c={room,memory:{...order.memory,home:homeName},moveTo:p=>{moves.push(p.roomName);return 0;}};
 run(c,mod.exports.observe);
 assert.deepEqual(moves,[homeName]);
 assert.equal(home.memory.neighbors[east].hostiles,1);
 assert.equal(home.memory.neighbors[east].occupied,true);
 assert.equal(plan(home).memory.target,west);
 assert.equal(home.memory.expedition,undefined);
});
