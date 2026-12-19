'use strict';

// Shadow scenario only. Capacity buckets in workforceDemand are mutually exclusive.
function capacity(active, expiring, spawning, target) {
  if (![active, expiring, spawning].every(n => Number.isInteger(n) && n >= 0)) return null;
  const afterTurnover = active + spawning;
  return { availableNow: active + expiring, expiring, spawning, afterTurnover,
    baselineGap: Number.isInteger(target) && target >= 0 ? Math.max(0, target - afterTurnover) : null };
}

function forecast(room) {
  const demand = room.workforceDemand;
  if (!demand?.miners?.sources || !demand.haulers) return null;
  const flow = room.energyFlow;
  const windows = [];
  let end = room.latestSampleTick;
  for (const w of [...(flow?.windows || [])].reverse()) {
    if (w.end !== end || w.observedTicks !== 100 || w.end - w.start !== 100) break;
    windows.push(w);
    end = w.start;
  }
  const miners = demand.miners.sources.map(s => {
    const estimates = windows.map(w => w.sources.find(x => x.id === s.id)?.harvestEstimate);
    return { id: s.id, work: capacity(s.activeWork,s.nearReplacementWork,s.spawningWork,s.requiredWork),
      estimatedEnergyPerTick: estimates.length >= 2 && estimates.every(Number.isFinite)
        ? estimates.reduce((sum,n) => sum + n, 0) / (100 * estimates.length) : null };
  });
  const h = demand.haulers;
  const carry = capacity(h.activeCarry,h.nearReplacementCarry,h.spawningCarry,h.requiredCarry);
  const frames = new Map();
  for (const f of room.layout?.creepFrames || []) {
    if (f.tick >= end && f.tick < room.latestSampleTick && Array.isArray(f.creeps)) frames.set(f.tick,f.creeps);
  }
  const haulers = Array.from(frames.values()).flat().filter(c => c.role === 'hauler' && !c.spawning);
  const noTarget = haulers.filter(c => c.detail === 'no-delivery' && c.action === 'idle' && c.cargoEnergy > 0).length;
  const coverage = windows.length * 100;
  const loadedWaitShare = coverage >= 200 && frames.size === coverage && haulers.length ? noTarget / haulers.length : null;
  const full = room.spawnEnergyCapacity > 0 && room.spawnEnergyAvailable === room.spawnEnergyCapacity &&
    room.sourceContainerCapacity > 0 && room.sourceContainerEnergy === room.sourceContainerCapacity;
  const review = loadedWaitShare !== null && loadedWaitShare > 0.5 && full && room.droppedEnergy > 0;
  return { version: 1, mode: 'shadow', tick: room.latestSampleTick, completeTicks: coverage,
    miners, carry, measuredCarryRequirement: null, haulerTicks: haulers.length, loadedNoTargetTicks: noTarget,
    loadedWaitShare, review: review ? 'check-delivery-demand' : 'insufficient-evidence' };
}

module.exports = { forecast };
