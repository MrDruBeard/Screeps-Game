'use strict';

// Read-only check of the full-body scenario. An exact tick match is a proxy,
// not a permanent worker identity. Skip ambiguous births and broken timelines.
function minerArrivals(room) {
  const forecast = room.minerForecast;
  const frames = room.layout?.creepFrames;
  if (!forecast || !Number.isInteger(forecast.spawnTicks) || !Array.isArray(frames) ||
      !Array.isArray(room.spawnRefills)) return null;
  const timeline = new Map();
  for (const f of frames.slice(-301)) {
    if (!Number.isInteger(f.tick) || !Array.isArray(f.creeps) || f.creeps.length >= 100) continue;
    if (timeline.has(f.tick)) { timeline.set(f.tick, null); continue; }
    timeline.set(f.tick, f.creeps.filter(c => c.key && c.role === 'miner' && !c.spawning));
  }
  const purchases = room.spawnRefills.filter(r => r.role === 'miner' && r.cost === forecast.cost);
  const observations = [];
  for (const r of purchases.slice(-12)) {
    if (purchases.filter(p => p.tick === r.tick).length !== 1) continue;
    const birth = r.tick + forecast.spawnTicks;
    const previous = timeline.get(birth - 1);
    const active = timeline.get(birth);
    if (!previous || !active) continue;
    const entrants = active.filter(c => !previous.some(p => p.key === c.key));
    if (entrants.length !== 1) continue;
    let fatigue = 0;
    for (let tick = birth; tick < birth + 301; tick++) {
      const workers = timeline.get(tick)?.filter(c => c.key === entrants[0].key);
      if (workers?.length !== 1) break;
      const c = workers[0];
      if (c.action === 'travel' && c.fatigued) fatigue++;
      if (c.action !== 'harvest') continue;
      const slot = forecast.slots.find(s => s.source === c.targetId);
      if (!slot) break;
      const elapsed = tick - r.tick;
      const change = forecast.switches?.find(s => s.source === slot.source && s.tick === tick);
      observations.push({
        source: slot.source, purchaseTick: r.tick, firstHarvestTick: tick,
        purchaseToHarvest: elapsed, activeToHarvest: tick - birth, fatigue,
        minusRoadEstimate: Number.isInteger(slot.roadTicks) ? tick - birth - slot.roadTicks : null,
        noHarvestTicks: change?.noHarvestTicks ?? null,
      });
      break;
    }
  }
  return { version:1, match:'unique-entry-at-expected-tick', observations };
}

module.exports = { minerArrivals };
