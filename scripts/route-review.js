'use strict';

// A leg starts at an observed cargo change following an intent. Require an
// uninterrupted same-worker sequence, including the tick after the endpoint.
function journeys(frames) {
  const states = new Map(), groups = new Map();
  let interrupted = 0;
  const outward = [];
  const unique = new Map((frames || []).slice(-301).map(f => [f.tick, f.creeps]));
  for (const tick of [...unique.keys()].sort((a,b)=>a-b)) {
    for (const c of unique.get(tick) || []) {
      if (!c.key || c.role !== 'hauler') continue;
      let s = states.get(c.key);
      if (s && (s.tick !== tick-1 || c.spawning || s.prev.cargoCapacity !== c.cargoCapacity)) {
        if (s.trip) interrupted++;
        s = null;
      }
      if (c.spawning || !Number.isFinite(c.cargoEnergy)) { if (s?.trip) interrupted++; states.delete(c.key); continue; }
      if (!s) s = {};
      const p = s.prev;
      if (p) {
        const pickup = ['pickup','withdraw'].includes(p.action) && c.cargoEnergy > p.cargoEnergy;
        const delivery = p.action === 'transfer' && c.cargoEnergy < p.cargoEnergy;
        if (pickup && p.cargoEnergy === 0) {
          if (s.trip?.delivered) {
            const trip = s.trip;
            const id = JSON.stringify([trip.origin,trip.destination,trip.capacity]);
            if (!groups.has(id)) groups.set(id,[]);
            groups.get(id).push({...trip, elapsed:s.tick-trip.start});
          } else if (s.trip) interrupted++;
          s.trip = {start:s.tick,origin:p.targetType || 'unknown',capacity:c.cargoCapacity,
            moves:0,fatigue:0,stationary:0,waiting:0};
        }
        const trip = s.trip;
        if (trip && delivery && !trip.delivered) {
          trip.destination = p.targetType || 'unknown';
          trip.delivered = true;
          trip.firstDelivery = s.tick-trip.start;
          outward.push({ticks:trip.firstDelivery,waiting:trip.waiting});
        }
        if (trip && p.detail === 'no-delivery') trip.waiting++;
        if (trip && p.action === 'travel') {
          if (p.fatigued) trip.fatigue++;
          else if ([c.x,c.y,p.x,p.y].every(Number.isInteger)) {
            if (c.x !== p.x || c.y !== p.y) trip.moves++;
            else trip.stationary++;
          }
        }
      }
      s.prev=c; s.tick=tick; states.set(c.key,s);
    }
  }
  for (const s of states.values()) if (s.trip) interrupted++;
  const routes = [...groups.values()].map(list => {
    const first = list[0];
    const values = list.map(t=>t.elapsed).sort((a,b)=>a-b);
    const sum = field => list.reduce((n,t)=>n+t[field],0);
    return {from:first.origin,to:first.destination,capacity:first.capacity,count:list.length,
      medianTicks:(values[Math.floor((list.length-1)/2)]+values[Math.floor(list.length/2)])/2,
      p90Ticks:values[Math.ceil(list.length*.9)-1], totalTicks:sum('elapsed'),
      firstDeliveryTicks:sum('firstDelivery'), moved:sum('moves'), fatigued:sum('fatigue'),
      stationary:sum('stationary'), waiting:sum('waiting')};
  });
  return {version:1, routes, interrupted, firstDeliveries:outward.length,
    outwardTicks:outward.reduce((sum,t)=>sum+t.ticks,0),
    outwardWaiting:outward.reduce((sum,t)=>sum+t.waiting,0)};
}

// Compare three consecutive stock snapshots with the current upgrade budget.
// WORK equivalents assume unboosted, continuously supplied workers.
function surplus(room) {
  const history = room.economyHistory?.slice(-3);
  const sites = room.layout?.sites;
  const known = Array.isArray(sites) && room.layout.tick === room.latestSampleTick &&
    sites.every(s => Number.isFinite(s.progressTotal) && Number.isFinite(s.progress));
  const backlog = known ? sites.reduce((n,s)=>n+Math.max(0,s.progressTotal-s.progress),0) : null;
  const result = {version:1,backlog,review:'observe',extraWork:null};
  if (room.controller?.ticksToDowngrade < 5000) return {...result,review:'protect-controller'};
  if (!known || !history || history.length !== 3 || !(room.sourceContainerCapacity > 0) ||
      !history.every((s,i)=>s.tick === room.latestSampleTick-(2-i)*100 &&
        s.spawnEnergyCapacity > 0 && s.spawnEnergyAvailable === s.spawnEnergyCapacity &&
        s.sourceContainerEnergy === room.sourceContainerCapacity && s.droppedEnergy > 0 &&
        s.logistics?.deliveryCapacity?.totalFree <= 1 && Number.isFinite(s.logistics.deliveryCapacity.totalFree)) ||
      history[2].droppedEnergy <= history[0].droppedEnergy ||
      room.workforceForecast?.review !== 'check-delivery-demand') return result;
  if (backlog > 0) return {...result,review:'review-builders'};
  const budget = room.controllerUpgrade;
  if (Number.isFinite(room.controller?.ticksToDowngrade) && room.controller.level < 8 && budget?.tick === room.latestSampleTick-1 &&
      Number.isFinite(budget.remaining) && budget.remaining >= 1) {
    return {...result,review:'trial-upgrader-work',extraWork:1,
      unusedBudget:budget.remaining};
  }
  return result;
}

module.exports = { journeys, surplus };
