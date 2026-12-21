// Conservative range-based estimates, not guaranteed path or delivery forecasts.
function refillRate(rows) {
 const rates=(rows||[]).filter(r=>r.status==='full' && r.fullTicks>0 && r.cost>0)
 .map(r=>Math.max(0,r.capacity-r.before+r.cost)/r.fullTicks).sort((a,b)=>a-b);
 return rates.length?rates[Math.floor((rates.length-1)/2)]:null;
}
// Match the spawner's current miner and hauler body limits without importing spawner.
function replacementEstimate(capacity, role) {
 const energy=Math.max(0,Number.isFinite(capacity)?capacity:0);
 if(role==='miner') {
   const work=Math.max(0,Math.min(5,Math.floor((energy-50)/100)));
   return {cost:work?work*100+50:0,spawnTicks:work?(work+1)*3:0};
 }
 const pairs=Math.min(12,Math.floor(energy/100));
 return {cost:pairs*100,spawnTicks:pairs*6};
}
function replacementLead(estimate, queue, available, rate, travel=0) {
 const refill=rate>0?Math.ceil(Math.max(0,estimate.cost-available)/rate):50;
 return queue+refill+estimate.spawnTicks+travel;
}
function assess(room) {
 const creeps=Object.values(Game.creeps).filter(c=>c.memory.home===room.name);
 const spawns=room.find(FIND_MY_SPAWNS);
 const sources=room.find(FIND_SOURCES);
 const local=creeps.filter(c=>!c.spawning && c.room.name===room.name);
 const haulers=local.filter(c=>c.memory.role==='hauler'||c.memory.role==='harvester');
 const miners=local.filter(c=>c.memory.role==='miner'||c.memory.role==='harvester');
 const range=(a,b)=>a.pos.getRangeTo(b);
 const toSpawn=o=>Math.min(...spawns.map(s=>range(o,s)));
 const energy=o=>o.store && o.store[RESOURCE_ENERGY]||0;
 const cargo=haulers.reduce((n,c)=>n+energy(c),0);
 const stores=room.find(FIND_STRUCTURES).filter(s=>s.structureType==='container'||(s.my&&s.structureType==='storage'));
 const drops=room.find(FIND_DROPPED_RESOURCES).filter(d=>d.resourceType===RESOURCE_ENERGY);
 const weighted=(o,amount,decay)=> {
   const travel=Math.min(...haulers.map(c=>range(c,o)))+toSpawn(o)+2;
   return Number.isFinite(travel)?Math.max(0,amount-decay*travel)/(1+travel/25):0;
 };
 const accessible=Math.floor(room.energyAvailable+haulers.reduce((n,c)=>n+energy(c)/(1+toSpawn(c)/25),0)+
 stores.reduce((n,s)=>n+weighted(s,energy(s),0),0)+drops.reduce((n,d)=>n+weighted(d,d.amount,Math.ceil(d.amount/1000)),0));
 const rate=refillRate(room.memory.spawnRefills);
 const queue=spawns.length?Math.min(...spawns.map(s=>s.spawning?s.spawning.remainingTime:0)):Infinity;
 const refill=rate?Math.ceil(Math.max(0,550-room.energyAvailable)/rate):50;
 const horizon=queue+refill+18;
 const pending=role=>creeps.some(c=>c.spawning&&c.memory.role===role);
 const deliveryRisk=!haulers.some(c=>c.ticksToLive>horizon)&&!pending('hauler')&&!pending('harvester');
 const miningRisk=sources.some(s=>!miners.some(c=>c.ticksToLive>horizon+range(c,s)&&(c.memory.role==='harvester'||c.memory.sourceId===s.id))&&!creeps.some(c=>c.spawning&&c.memory.role==='miner'&&c.memory.sourceId===s.id)&&!pending('harvester'));
 const reserve=deliveryRisk||miningRisk?Math.min(room.energyCapacityAvailable,550):0;
 const minerReplacement=replacementEstimate(room.energyCapacityAvailable,'miner');
 const deliveryReplacement=replacementEstimate(room.energyCapacityAvailable,'hauler');
 const replacementShadow={miner:minerReplacement,hauler:deliveryReplacement,
   reserve:Math.max(miningRisk?minerReplacement.cost:0,deliveryRisk?deliveryReplacement.cost:0)};
 const deliveryLead=replacementLead(deliveryReplacement,queue,room.energyAvailable,rate);
 const minerLead=replacementLead(minerReplacement,queue,room.energyAvailable,rate);
 replacementShadow.deliveryLead=Number.isFinite(deliveryLead)?deliveryLead:null;
 replacementShadow.minerLead=Number.isFinite(minerLead)?minerLead:null;
 replacementShadow.deliveryRisk=!haulers.some(c=>c.ticksToLive>deliveryLead)&&!pending('hauler')&&!pending('harvester');
 replacementShadow.miningRisk=sources.some(s=>!miners.some(c=>c.ticksToLive>minerLead+toSpawn(s)&&(c.memory.role==='harvester'||c.memory.sourceId===s.id))&&!creeps.some(c=>c.spawning&&c.memory.role==='miner'&&c.memory.sourceId===s.id)&&!pending('harvester'));
 replacementShadow.reserve=Math.max(replacementShadow.miningRisk?minerReplacement.cost:0,replacementShadow.deliveryRisk?deliveryReplacement.cost:0);
 const emergency=!spawns.length||(!haulers.length&&!pending('hauler')&&!pending('harvester'));
 const bootstrapAffordable=room.energyAvailable>=200;
 const last=(room.memory.spawnRefills||[]).slice(-1)[0];
 return {replacementShadow,accessible,cargo,rate,queue:Number.isFinite(queue)?queue:null,horizon:Number.isFinite(horizon)?horizon:null,deliveryRisk,miningRisk,reserve,emergency,bootstrapAffordable,
 refillOverdue:!!(last&&last.status==='tracking'&&rate&&Game.time-last.tick>Math.max(20,2*Math.max(0,last.capacity-last.before+last.cost)/rate)),
 miningWorkers:miners.length,deliveryWorkers:haulers.length};
}
module.exports={assess,refillRate,replacementEstimate,replacementLead};
