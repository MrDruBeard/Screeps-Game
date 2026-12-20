const test=require('node:test');
const assert=require('node:assert/strict');
const {refillRate}=require('../src/economicForecast');
test('ignores overlapping and incomplete refill observations',()=>{
 assert.equal(refillRate([{status:'overlap',cost:800,fullTicks:1}]),null);
 assert.equal(refillRate([{status:'full',capacity:800,before:800,cost:800,fullTicks:40},{status:'tracking',cost:200}]),20);
});

const {assess}=require('../src/economicForecast');
function fixture(energy=100,ttl=500){
 Object.assign(global,{FIND_MY_SPAWNS:1,FIND_SOURCES:2,FIND_STRUCTURES:3,FIND_DROPPED_RESOURCES:4,RESOURCE_ENERGY:'energy'});
 const pos={getRangeTo:()=>5};
 const room={name:'W1N1',energyAvailable:energy,energyCapacityAvailable:800,memory:{spawnRefills:[{status:'full',capacity:800,before:800,cost:600,fullTicks:30}]},find(type){return ({1:[{pos}],2:[{id:'s1',pos}],3:[{structureType:'container',pos,store:{energy:1000}}],4:[]})[type]||[];}};
 const worker=(role)=>({room,pos,memory:{home:room.name,role,sourceId:'s1'},ticksToLive:ttl,store:{energy:100}});
 global.Game={time:100,creeps:{h:worker('hauler'),m:worker('miner')}};
 return room;
}
test('normal spawn expenditure retains healthy coverage and accessible reserves',()=>{
 const f=assess(fixture());
 assert.equal(f.emergency,false);assert.equal(f.reserve,0);assert.ok(f.accessible>100);assert.equal(f.rate,20);
});
test('delivery loss triggers recovery even when bootstrap is affordable',()=>{
 const room=fixture(400);delete Game.creeps.h;
 const f=assess(room);assert.equal(f.emergency,true);assert.equal(f.bootstrapAffordable,true);assert.equal(f.reserve,550);
 room.energyAvailable=100;assert.equal(assess(room).bootstrapAffordable,false);
});
test('expiring workforce protects replacement energy before actual loss',()=>{
 const f=assess(fixture(100,10));assert.equal(f.deliveryRisk,true);assert.equal(f.miningRisk,true);assert.equal(f.emergency,false);assert.equal(f.reserve,550);
});
test('slow refill is distinguished from recent spending',()=>{
 const room=fixture();room.memory.spawnRefills.push({status:'tracking',tick:95,capacity:800,before:800,cost:600});
 assert.equal(assess(room).refillOverdue,false);
 Game.time=200;assert.equal(assess(room).refillOverdue,true);
});
