'use strict';

// Archive only. Compare two consecutive harvest windows with an illustrative
// allocation ceiling. Never treat stock, transfers or pickups as new output.
function review(room) {
  const end = room.latestSampleTick;
  const hold = reason => ({mode:'shadow', end, reason, ceiling:null});
  const windows = room.energyFlow?.windows?.slice(-2);
  const stocks = room.economyHistory?.slice(-3);
  const valid = n => Number.isSafeInteger(n) && n >= 0;
  if (!valid(end) || windows?.length !== 2 || stocks?.length !== 3 ||
      !stocks.every((s,i)=>s.tick === end-200+i*100 && valid(s.droppedEnergy)))
    return hold('missing-history');
  const ids = room.energyFlow.stocks?.map(s=>s.id);
  if (!ids?.length || !ids.every(Boolean) || new Set(ids).size !== ids.length ||
      !windows.every((w,i)=>w.start === stocks[i].tick && w.end === stocks[i+1].tick &&
        w.observedTicks === 100 && w.sources?.length === ids.length &&
        ids.every(id=>w.sources.some(s=>s.id === id && s.comparable && valid(s.harvestEstimate)))))
    return hold('incomplete-harvest');
  const harvest = windows.map(w=>w.sources.reduce((sum,s)=>sum+s.harvestEstimate,0));
  const report = {
    mode:'shadow', start:end-200, end, harvest,
    droppedDelta:stocks[2].droppedEnergy-stocks[0].droppedEnergy,
    risingDrops:stocks[2].droppedEnergy>stocks[1].droppedEnergy &&
      stocks[1].droppedEnergy>stocks[0].droppedEnergy,
    ceiling:null
  };
  const rows = room.spawnRefills;
  if (!Array.isArray(rows) || !rows.every(r=>valid(r.tick) && valid(r.cost)) ||
      (rows.length >= 12 && rows[0].tick > end-200))
    return {...report,reason:'missing-spawn-history'};
  // Purchases belong to [start,end). A purchase at end is a new reserve risk.
  report.observedSpawnCost = rows.filter(r=>r.tick>=end-200 && r.tick<end)
    .reduce((sum,r)=>sum+r.cost,0);
  if (rows.some(r=>r.tick>=end || r.status==='tracking') ||
      room.economicState!=='surplus' || !room.defense?.enabled ||
      room.defense.tier==='emergency' || room.defense.tick!==room.layout?.tick ||
      !valid(room.layout?.tick) || room.layout.tick<end || room.layout.tick-end>=100 ||
      !valid(room.controller?.ticksToDowngrade) || room.controller.ticksToDowngrade<3000 ||
      !valid(room.spawnEnergyCapacity) || !room.spawnEnergyCapacity ||
      room.spawnEnergyAvailable!==room.spawnEnergyCapacity ||
      room.workforce?.nearReplacement!==0 || room.workforce.spawning!==0 ||
      !Array.isArray(room.layout.sites))
    return {...report,reason:'protect-reserves'};
  // Upper bound per 100 ticks before wear and future replacement forecasts.
  // With no sites, reassign the construction share without exceeding 40% defense.
  const gross = Math.min(...harvest);
  const available = Math.max(0,gross-Math.ceil(report.observedSpawnCost/2));
  const building = room.layout.sites.length>0;
  const defense = Math.floor(available*(building?0.3:0.4));
  const infrastructure = building?Math.floor(available*0.3):0;
  report.ceiling = {horizon:100,defense,infrastructure,controller:available-defense-infrastructure};
  report.reason = building?'construction-present':'no-sites';
  return report;
}
module.exports = {review};
