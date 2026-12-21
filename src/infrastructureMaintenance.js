'use strict';
// Accumulate at most two energy per tick; retain a small burst allowance.
function credit(room) {
  const p=room.memory.economicPolicy, f=p?.forecast;
  const healthy=room.name==='W19N23' && room.controller?.my &&
    room.controller.ticksToDowngrade>=3000 && p?.state==='surplus' && !p.candidate &&
    Number.isFinite(p.lastEvaluationTick) && Game.time>=p.lastEvaluationTick &&
    Game.time-p.lastEvaluationTick<=10 && f && f.reserve===0 && !f.emergency &&
    !f.deliveryRisk && !f.miningRisk && !f.refillOverdue &&
    room.energyAvailable===room.energyCapacityAvailable;
  let s=room.memory.infrastructureMaintenance;
  if (!s || s.tick!==Game.time) {
    s={tick:Game.time,balance:healthy?Math.min(20,Math.max(0,s?.tick===Game.time-1?s.balance||0:0)+2):0};
    room.memory.infrastructureMaintenance=s;
  }
  if(!healthy)s.balance=0;
  return s;
}
function due(road,room) {
  if(road.structureType!=='road'||road.hits<=0||road.hitsMax<=0)return false;
  const tile=room.memory.traffic?.tiles?.[road.pos.x+':'+road.pos.y];
  const busy=tile && tile.hits>=5 && Game.time-tile.lastSeen<=500;
  // Reserve a decay buffer; traffic is a proxy until measured wear is available.
  return road.hits<=road.hitsMax*(busy?0.65:0.35);
}
function travelRepair(creep) {
  const room=creep.room;
  if(!room.repairClaims || !creep.pos.lookFor || !creep.memory.working ||
    !Game.cpu || Game.cpu.bucket<5000 || Game.cpu.getUsed()>Game.cpu.limit*.65)return false;
  const cost=creep.getActiveBodyparts(WORK);
  if(!cost || creep.store[RESOURCE_ENERGY]<cost || credit(room).balance<cost)return false;
  const road=creep.pos.lookFor(LOOK_STRUCTURES).find(s=>due(s,room)&&
    !room.repairClaims.has(s.id)&&s.hitsMax-s.hits>=cost*REPAIR_POWER);
  if(!road || creep.repair(road)!==OK)return false;
  credit(room).balance-=cost;
  room.repairClaims.set(road.id,creep.name);
  return true;
}
module.exports={credit,due,travelRepair};
