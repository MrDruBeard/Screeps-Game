function select(room, creeps) {
 if (!(room.energyAvailable < 200) || !room.find(FIND_MY_SPAWNS).length) return null;
 const local=Object.values(creeps).filter(c=>c.memory.home===room.name && (c.spawning || c.room.name===room.name));
 if(local.some(c=>['hauler','harvester'].includes(c.memory.role)&&(c.spawning||c.ticksToLive>0)))return null;
 return local.filter(c=>!c.spawning && ['worker','builder','repairer'].includes(c.memory.role) && c.ticksToLive>20 && c.getActiveBodyparts(CARRY)>0 && c.getActiveBodyparts(MOVE)>0)
 .sort((a,b)=>(b.store[RESOURCE_ENERGY]||0)-(a.store[RESOURCE_ENERGY]||0)||b.ticksToLive-a.ticksToLive||a.name.localeCompare(b.name))[0]||null;
}
function run(creep){
 const activity=require('activity');
 const energy=RESOURCE_ENERGY;
 if(!creep.store[energy]){
   if(!require('energyCollection').collect(creep))require('utils').getEnergy(creep);
   return;
 }
 const target=creep.pos.findClosestByPath(FIND_MY_STRUCTURES,{filter:s=>['spawn','extension'].includes(s.structureType)&&s.store.getFreeCapacity(energy)>0});
 if(!target)return;
 const result=creep.transfer(target,energy);
 activity.recordResult(creep,'transfer',target,result,'creep_to_target');
 if(result===ERR_NOT_IN_RANGE)creep.moveTo(target);
}
module.exports={select,run};
