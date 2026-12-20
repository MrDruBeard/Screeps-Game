const test=require('node:test'),assert=require('node:assert/strict');
const {run,rampartTarget}=require('../src/defense');
const ramp=(hits,id='r')=>({id,my:true,structureType:'rampart',hits,hitsMax:100000});
test('repair batch starts below 20k and ends at 50k',()=>{
 const s=ramp(20000);assert.equal(rampartTarget([s]),undefined);
 s.hits=19999;assert.equal(rampartTarget([s]),s);
 s.hits=30000;assert.equal(rampartTarget([s]),s);
 s.hits=50000;assert.equal(rampartTarget([s]),undefined);
});
test('tower keeps 50 percent after rampart repair and avoids non-surplus spending',()=>{
 Object.assign(global,{Game:{time:1},RESOURCE_ENERGY:'energy',TOWER_ENERGY_COST:10,STRUCTURE_TOWER:'tower',STRUCTURE_CONTAINER:'container',STRUCTURE_SPAWN:'spawn',STRUCTURE_ROAD:'road',FIND_HOSTILE_CREEPS:'hostile',FIND_MY_STRUCTURES:'towers',FIND_MY_CREEPS:'creeps',FIND_STRUCTURES:'structures',OK:0});
 const s=ramp(10000),calls=[];
 const tower={structureType:'tower',isActive:()=>true,store:{energy:510,getCapacity:()=>1000},repair:t=>{calls.push(t.id);return 0;}};
 const room={name:'W19N23',energyAvailable:800,energyCapacityAvailable:800,memory:{economicPolicy:{state:'surplus'}},find(k){return {hostile:[],towers:[tower],creeps:[],structures:[s]}[k];}};
 run(room);assert.deepEqual(calls,['r']);assert.equal(room.towerRampartRepair,'r');
 tower.store.energy=509;run(room);assert.equal(calls.length,1);
 tower.store.energy=510;room.memory.economicPolicy.state='recovery';run(room);assert.equal(calls.length,1);
});
