'use strict';

// Offline only. The current one-WORK upgrader costs 200 energy (src/spawner.js).
const UNIT_COST = 200;

function construction(a, b) {
  const valid = room => room.layout?.tick === room.latestSampleTick &&
    Array.isArray(room.layout.sites) && room.layout.sites.every(site =>
      Number.isInteger(site.x) && Number.isInteger(site.y) && site.type &&
      Number.isFinite(site.progress) && site.progress >= 0 &&
      Number.isFinite(site.progressTotal) && site.progressTotal >= site.progress);
  if (!valid(a) || !valid(b)) return null;
  const key = s => [s.type, s.x, s.y, s.progressTotal].join('/');
  const old = new Map(a.layout.sites.map(s => [key(s), s]));
  let matchedSites = 0;
  let matchedProgress = 0;
  let remaining = 0;
  for (const site of b.layout.sites) {
    remaining += site.progressTotal - site.progress;
    const prior = old.get(key(site));
    if (!prior || (prior.id && site.id && prior.id !== site.id) || site.progress < prior.progress) continue;
    matchedSites++;
    matchedProgress += site.progress - prior.progress;
  }
  // A vanished site could have completed or been cancelled.
  return { remaining, matchedSites, matchedProgress: matchedSites ? matchedProgress : null,
    unmatchedEarlier: old.size - matchedSites, unmatchedLater: b.layout.sites.length - matchedSites };
}

function surplusWindow(a, b) {
  const ticks = b.latestSampleTick - a.latestSampleTick;
  if (!(ticks > 0) || ticks % 100 !== 0) return null;
  const samples = Array.isArray(b.economyHistory) && b.economyHistory.filter(s => s.tick > a.latestSampleTick && s.tick <= b.latestSampleTick);
  const covered = Array.isArray(samples) && samples.length === ticks / 100 &&
    samples.every((s, i) => s.tick === a.latestSampleTick + (i + 1) * 100);
  const saturated = covered && samples.every(s => s.spawnEnergyCapacity > 0 &&
    s.spawnEnergyAvailable === s.spawnEnergyCapacity && b.sourceContainerCapacity > 0 &&
    s.sourceContainerEnergy === b.sourceContainerCapacity && s.droppedEnergy > 0 &&
    s.logistics?.deliveryCapacity?.totalFree === 0);
  const unused = room => {
    const budget = room.controllerUpgrade;
    if (budget?.tick !== room.latestSampleTick - 1 || !Number.isFinite(budget.remaining)) return null;
    return budget.remaining;
  };
  const unusedAtEndpoints = [unused(a), unused(b)];
  const sites = construction(a, b);
  const energy = b.spawnEnergyAvailable;
  const capacity = b.spawnEnergyCapacity;
  const postSpawnEnergy = Number.isFinite(energy) && energy >= UNIT_COST ? energy - UNIT_COST : null;
  const reserveGap = postSpawnEnergy !== null && Number.isFinite(capacity) && capacity > 0
    ? Math.max(0, Math.ceil(capacity * 0.8) - postSpawnEnergy) : null;
  const supported = saturated && sites?.remaining === 0 && sites.unmatchedEarlier === 0 && unusedAtEndpoints.every(n => n >= 1) &&
    [a, b].every(room => room.surplusReview?.review === 'trial-upgrader-work') &&
    a.controller?.level === b.controller?.level && b.controller?.level < 8 &&
    a.sourceContainerCapacity === b.sourceContainerCapacity && b.droppedEnergy > a.droppedEnergy;
  return {
    ticks, allNewSamplesSaturated: covered ? saturated : null, unusedAtEndpoints, construction: sites,
    extraUpgrader: {
      cost: UNIT_COST, postSpawnEnergy, gapToRoadReserve: reserveGap,
      review: !supported || reserveGap === null ? 'observe' : reserveGap > 0 ? 'reserve-conflict' : 'review',
      // One unboosted WORK, continuously supplied for the whole interval. Excludes spawn and travel time.
      idealExtraProgress: supported && postSpawnEnergy !== null ? ticks : null
    }
  };
}

module.exports = { surplusWindow };
