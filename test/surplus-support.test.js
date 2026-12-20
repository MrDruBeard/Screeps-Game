'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

function setup() {
  const calls = [];
  const store = (energy, cap) => ({energy, getCapacity:()=>cap, getFreeCapacity:()=>cap-energy});
  const tower = {structureType:'tower', isActive:()=>true, store:store(1000,1000),
    repair:t=>calls.push(['repair',t.id]), attack:()=>calls.push(['attack']), heal:()=>calls.push(['heal'])};
  const road = {id:'road', structureType:'road', hits:600, hitsMax:5000, pos:{x:40,y:19}};
  const builder = {id:'worker', memory:{role:'builder',working:true}, store:store(10,50), hits:100,hitsMax:100};
  const lists = {mine:[tower], creeps:[builder], structures:[tower,road], hostiles:[], sites:[{}]};
  const tile = {hits:5,lastSeen:500};
  const room = {name:'W19N23', memory:{economicPolicy:{state:'surplus'},traffic:{tiles:{'40:19':tile}}},
    energyAvailable:800,energyCapacityAvailable:800,controller:{my:true,ticksToDowngrade:3000},
    find:(k,opts)=>opts ? lists[k].filter(opts.filter) : lists[k]};
  const Game = {time:1000};
  function load(file) {
    const module = {};
    const utils = {updateWorking:()=>true,controllerContainer:()=>room.container};
    vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src',file+'.js'),'utf8'),{
      Game, module, require:n=>n==='utils'?utils:{record(){},recordResult(){}},
      RESOURCE_ENERGY:'energy',FIND_HOSTILE_CREEPS:'hostiles',FIND_MY_STRUCTURES:'mine',
      FIND_MY_CREEPS:'creeps',FIND_MY_CONSTRUCTION_SITES:'sites',FIND_STRUCTURES:'structures',
      STRUCTURE_ROAD:'road',STRUCTURE_TOWER:'tower',STRUCTURE_SPAWN:'spawn',STRUCTURE_CONTAINER:'container',
      STRUCTURE_EXTENSION:'extension',TOWER_ENERGY_COST:10,OK:0,ERR_NOT_IN_RANGE:-9,
      HEAL:'heal',ATTACK:'attack',RANGED_ATTACK:'ranged',WORK:'work',CLAIM:'claim'
    });
    return module.exports.run;
  }
  const defense = load('defense'), haul = load('role.hauler');
  function deliver(result=0) {
    haul({room,memory:{},store:store(200,400),pos:{
      findClosestByPath:(k,o)=>room.find(k,o)[0],
      findInRange:(k,r,o)=>{ assert.equal(r,1); return room.find(k,o); }},
      transfer:t=>{calls.push(['transfer',t.id]);return result;}});
  }
  return {room,calls,lists,tower,builder,road,tile,Game,store,deliver,run:()=>defense(room)};
}

test('weakest recently travelled road gets a single shot, no memory writes',()=>{
  const s=setup();
  s.lists.structures.unshift({...s.road,id:'less worn',hits:900});
  const before=JSON.stringify(s.room.memory);
  s.run();
  assert.deepEqual(s.calls,[['repair','road']]);
  assert.equal(JSON.stringify(s.room.memory),before);
});
test('normal tower priorities take precedence',()=>{
  const s=setup();
  s.lists.hostiles.push({getActiveBodyparts:()=>0});
  s.run();
  s.lists.hostiles=[];
  s.builder.hits=80;
  s.run();
  s.builder.hits=100;
  s.lists.structures.push({structureType:'container',id:'box',hits:19,hitsMax:100});
  s.run();
  assert.deepEqual(s.calls,[['attack'],['heal'],['repair','box']]);
});
test('road care respects interval, health, traffic, reserve and age',()=>{
  for(const change of [s=>s.Game.time++,s=>s.road.hits=1001,s=>s.tile.hits--,
    s=>s.tile.lastSeen--,s=>s.tile.lastSeen=1001,s=>delete s.room.memory.traffic,
    s=>s.tower.store=s.store(990,1000)]) {
    const s=setup(); change(s); s.run(); assert.deepEqual(s.calls,[]);
  }
});
test('both pilots require safe full home surplus and support opt-out',()=>{
  for(const change of [s=>s.room.name='other',s=>s.room.energyAvailable--,
    s=>s.room.memory.surplusSupport=false,s=>s.room.memory.economicPolicy.state='balanced',
    s=>s.room.controller.ticksToDowngrade--,s=>delete s.room.memory.economicPolicy]) {
    const s=setup(); change(s); s.run(); s.deliver(); assert.deepEqual(s.calls,[]);
  }
});
test('only successful handoffs reserve a builder and only for the current tick',()=>{
  const s=setup();
  s.deliver(-6);s.deliver();s.deliver();
  assert.equal(s.calls.length,2);
  s.Game.time++;s.deliver();
  assert.deepEqual(s.calls,Array(3).fill(['transfer','worker']));
});
test('do not supply inactive, empty, nearly full or off-duty builders',()=>{
  for(const change of [s=>s.builder.spawning=true,s=>s.builder.memory.working=false,
    s=>s.builder.store=s.store(0,50),s=>s.builder.store=s.store(26,50),
    s=>s.builder.memory.role='upgrader',s=>s.lists.sites=[]]) {
    const s=setup(); change(s); s.deliver(); assert.deepEqual(s.calls,[]);
  }
});
test('structures remain first even with a nearby builder',()=>{
  const s=setup();
  s.room.container={id:'box',store:s.store(0,2000)};
  s.tower.id='tower'; s.tower.store=s.store(990,1000);
  s.deliver(); s.tower.store=s.store(1000,1000); s.deliver();
  delete s.room.container;s.room.storage={id:'storage',store:s.store(0,1000)};s.deliver();
  assert.deepEqual(s.calls,[['transfer','tower'],['transfer','box'],['transfer','storage']]);
});
