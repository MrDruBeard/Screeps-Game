const utils=require('utils');
const collection=require('energyCollection');
const activity=require('activity');
const builder=require('role.builder');
function candidates(room) {
 return room.find(FIND_STRUCTURES).filter(s=>s.hits>0 && s.hitsMax>0 &&
   ((s.structureType==='rampart' && s.my && s.hits<Math.min(20000,s.hitsMax)) ||
    (s.structureType==='road' && s.hits<s.hitsMax*0.3) ||
    (s.structureType==='container' && s.hits<s.hitsMax*0.35) ||
    (s.structureType==='constructedWall' && room.fortRepair && room.fortRepair.id===s.id)));
}
function score(s,range) {
 const ratio=s.hits/s.hitsMax;
 const urgent=s.structureType==='rampart'?s.hits<7500:s.structureType==='container'?ratio<=0.1:ratio<=0.1;
 return (urgent?100:0)+(s.structureType==='container'?30:s.structureType==='rampart'?20:10)-range;
}
// Tick-local claims prevent duplicate repair assignments without persistent Memory.
let claimTick=-1;
const claims=new Set();
function chooseTarget(targets, creep) {
 if(claimTick!==Game.time){claims.clear();claimTick=Game.time;}
 const available=targets.filter(s=>!claims.has(s.id));
 available.sort((a,b)=>score(b,creep.pos.getRangeTo(b))-score(a,creep.pos.getRangeTo(a)));
 const current=available.find(s=>s.id===creep.memory.repairTarget);
 const best=available[0];
 // Retain ongoing repairs unless a substantially more urgent target appears.
 const target=current && (!best || score(best,0)-score(current,0)<70) ? current : best;
 if(target)claims.add(target.id);
 return target;
}
function run(creep) {
 if(creep.spawning)return;
 const room=creep.room;
 const managed=Array.isArray(room.fortDefenses);
 const defensive=s=>s.structureType==='rampart'||s.structureType==='constructedWall';
 const cost=managed&&room.fortRepair?room.fortCost(creep):0;
 const allowed=s=>!managed||!defensive(s)||(room.fortRepair?.id===s.id&&room.fortCanSpend(Math.max(1,cost)));
 const targets=candidates(room).filter(s=>s.id!==room.towerRampartRepair&&allowed(s));
 if(managed&&room.fortRepair&&allowed(room.fortRepair)&&room.fortRepair.id!==room.towerRampartRepair&&!targets.some(s=>s.id===room.fortRepair.id))targets.push(room.fortRepair);
 const current=creep.memory.repairTarget && Game.getObjectById(creep.memory.repairTarget);
 if(current && allowed(current) && current.pos.roomName===room.name && current.id!==room.towerRampartRepair &&
    current.hits<Math.min(current.hitsMax,current.structureType==='rampart'?50000:current.structureType==='constructedWall'?10000:current.hitsMax*0.8) &&
    !targets.some(s=>s.id===current.id)) targets.push(current);
 const available=targets.filter(s=>!room.repairClaims?.has(s.id));
 const emergency=managed&&room.memory.defensiveObjective?.tier==='emergency'&&available.includes(room.fortRepair);
 const target=chooseTarget(emergency?[room.fortRepair]:available,creep);
 if(!target){
   delete creep.memory.repairTarget;
   const objective=room.fortRepair;
   const wait=!objective?'no-repair':
     objective.id===room.towerRampartRepair?'tower-assigned':
     room.repairClaims?.has(objective.id)?'repair-claimed':
     !allowed(objective)?'repair-budget':'no-repair';
   return builder.run(creep,true,wait);
 }
 room.repairClaims?.set(target.id,creep.name);
 creep.memory.repairTarget=target.id;
 if(!utils.updateWorking(creep)){if(!collection.collect(creep))utils.getEnergy(creep);return;}
 const result=creep.repair(target);
 if(result===OK&&managed&&defensive(target))room.fortSpend(cost);
 activity.recordResult(creep,'repair',target,result,'creep_to_target');
 if(result===ERR_NOT_IN_RANGE){activity.travel(creep,target,'repair');creep.moveTo(target,{range:3});}
}
module.exports={run,candidates,score,chooseTarget};
