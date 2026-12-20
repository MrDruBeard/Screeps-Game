const test=require('node:test');
const assert=require('node:assert/strict');
const {select}=require('../src/economicRecovery');
function fixture(){
 Object.assign(global,{FIND_MY_SPAWNS:1,CARRY:'carry',MOVE:'move',RESOURCE_ENERGY:'energy'});
 const room={name:'W1N1',energyAvailable:100,find:()=>[{}]};
 const worker=(name,role,energy)=>({name,room,memory:{home:room.name,role},ticksToLive:100,store:{energy},getActiveBodyparts:()=>1});
 return {room,creeps:{a:worker('a','builder',20),b:worker('b','repairer',50)},worker};
}
test('selects one loaded worker without changing role',()=>{
 const {room,creeps}=fixture();assert.equal(select(room,creeps),creeps.b);assert.equal(creeps.b.memory.role,'repairer');
});
test('releases temporary worker when bootstrap becomes affordable',()=>{
 const {room,creeps}=fixture();room.energyAvailable=200;assert.equal(select(room,creeps),null);
});
test('does not divert workers when delivery coverage exists or is spawning',()=>{
 const {room,creeps,worker}=fixture();creeps.h=worker('h','hauler',0);assert.equal(select(room,creeps),null);
 creeps.h.spawning=true;assert.equal(select(room,creeps),null);
});
test('excludes expiring or immobile workers',()=>{
 const {room,creeps}=fixture();creeps.a.ticksToLive=10;creeps.b.getActiveBodyparts=()=>0;assert.equal(select(room,creeps),null);
});
