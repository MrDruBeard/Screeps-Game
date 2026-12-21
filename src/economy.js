const utils = require('utils');
const workforceDemand = require('workforceDemand');
const upgradeBudget = require('upgradeBudget');

const SAMPLE_INTERVAL = 100;
const MAX_SAMPLES = 250;
const TREND_THRESHOLD = 25;
const E = RESOURCE_ENERGY;

function sumStoreEnergy(structures) {
  return structures.reduce((sum, structure) => sum + (structure.store[E] || 0), 0);
}

function structureEnergy(room) {
  const structures = room.find(FIND_MY_STRUCTURES);
  const result = { spawn: 0, extension: 0, tower: 0, controllerContainer: 0, storage: 0 };
  for (const structure of structures) {
    const amount = structure.store && structure.store[E] || 0;
    if (structure.structureType === STRUCTURE_SPAWN) result.spawn += amount;
    else if (structure.structureType === STRUCTURE_EXTENSION) result.extension += amount;
    else if (structure.structureType === STRUCTURE_TOWER) result.tower += amount;
    else if (structure.structureType === STRUCTURE_STORAGE) result.storage += amount;
  }
  const controllerContainer = utils.controllerContainer(room);
  if (controllerContainer) result.controllerContainer = controllerContainer.store[E] || 0;
  return result;
}

function logisticsSnapshot(room) {
  const piles = room.find(FIND_DROPPED_RESOURCES)
    .filter(resource => resource.resourceType === E)
    .map(resource => ({ x: resource.pos.x, y: resource.pos.y, amount: resource.amount }))
    .sort((a, b) => b.amount - a.amount);
  const retainedPiles = piles.slice(0, 12);
  const free = { spawn: 0, extension: 0, tower: 0, controllerContainer: 0, storage: 0 };
  const capacity = { spawn: 0, extension: 0, tower: 0, controllerContainer: 0, storage: 0 };
  const structures = room.find(FIND_MY_STRUCTURES);
  for (const structure of structures) {
    const type = structure.structureType;
    const category = type === 'spawn' ? 'spawn' : type === 'extension' ? 'extension' :
      type === 'tower' ? 'tower' : type === 'storage' ? 'storage' : null;
    if (!category || !structure.store) continue;
    free[category] += structure.store.getFreeCapacity(E) || 0;
    capacity[category] += structure.store.getCapacity(E) || 0;
  }
  const controllerContainer = utils.controllerContainer(room);
  if (controllerContainer && controllerContainer.store) {
    free.controllerContainer = controllerContainer.store.getFreeCapacity(E) || 0;
    capacity.controllerContainer = controllerContainer.store.getCapacity(E) || 0;
  }
  return {
    droppedPiles: retainedPiles,
    droppedPilesOmitted: Math.max(0, piles.length - retainedPiles.length),
    deliveryCapacity: {
      free, capacity,
      totalFree: Object.keys(free).reduce((sum, key) => sum + free[key], 0),
      totalCapacity: Object.keys(capacity).reduce((sum, key) => sum + capacity[key], 0),
    },
  };
}

function creepMetrics(room) {
  const creeps = _.filter(Game.creeps, creep => creep.memory.home === room.name);
  const roles = _.countBy(creeps, creep => creep.memory.role || 'unassigned');
  let workParts = 0;
  let carryParts = 0;
  let spawning = 0;
  let nearReplacement = 0;
  for (const creep of creeps) {
    workParts += creep.body.filter(part => part.type === WORK).length;
    carryParts += creep.body.filter(part => part.type === CARRY).length;
    if (creep.spawning) spawning++;
    else if (creep.ticksToLive !== undefined && creep.ticksToLive <= 50) nearReplacement++;
  }
  return { roles, workParts, carryParts, spawning, nearReplacement, total: creeps.length };
}

function performanceMetrics() {
  return {
    cpuUsed: Game.cpu.getUsed(),
    cpuLimit: Game.cpu.limit,
    cpuBucket: Game.cpu.bucket,
    memoryBytes: typeof RawMemory !== 'undefined' ? RawMemory.get().length : null,
  };
}

// Read only existing observations. Shared containers and piles stay unattributed.
function sourceStocks(sources, containers, piles) {
  if (!sources.length || sources.length > 3) return null;
  const rows = sources.map(s => ({
    id: s.id, energy: Number.isFinite(s.energy) ? s.energy : null,
    regenerationIn: Number.isFinite(s.ticksToRegeneration) ? s.ticksToRegeneration : null,
    containers: [], nearbyDrops: 0,
  }));
  function owner(item) {
    const adjacent = sources.filter(s => s.pos.inRangeTo(item.pos, 1));
    return adjacent.length === 1 ? rows[sources.indexOf(adjacent[0])] : null;
  }
  for (const c of containers) {
    const row = owner(c);
    if (row) row.containers.push({ id: c.id, energy: c.store[E] || 0, capacity: c.store.getCapacity(E) });
  }
  for (const pile of piles) {
    const row = owner(pile);
    if (row) row.nearbyDrops += pile.amount;
  }
  return rows;
}

// Sample the inputs only. Forecasting runs in the backup collector.
function minerTiming(room, sources) {
  const spawns = room.find(FIND_MY_SPAWNS);
  const miners = Object.values(Game.creeps).filter(c =>
    c.memory.home === room.name && c.memory.role === 'miner');
  const slots = sources.slice(0, 3).map(source => {
    const assigned = miners.filter(c => c.memory.sourceId === source.id);
    const active = assigned.filter(c => !c.spawning);
    const lifetimes = active.map(c => c.ticksToLive);
    const distance = room.memory.dist && room.memory.dist[source.id];
    return {
      source: source.id, active: active.length, spawning: assigned.length - active.length,
      // The live policy maintains one worker per source. Use the last survivor.
      ttl: active.length && lifetimes.every(Number.isInteger) ? Math.max(...lifetimes) : null,
      distance: Number.isInteger(distance) && distance > 0 ? distance : null,
      away: active.some(c => c.room && c.room.name !== room.name),
    };
  });
  return {
    tick: Game.time, slots,
    queues: spawns.slice(0, 3).map(s => s.spawning ? s.spawning.remainingTime : 0),
  };
}

function snapshot(room) {
  const sources = room.find(FIND_SOURCES);
  const containers = utils.sourceContainers(room);
  const piles = room.find(FIND_DROPPED_RESOURCES).filter(resource => resource.resourceType === E);
  const dropped = piles.reduce((sum, resource) => sum + resource.amount, 0);
  const sample = {
    tick: Game.time,
    capturedAtMs: Date.now(),
    sourceCount: sources.length,
    sourceEnergy: sources.reduce((sum, source) => sum + source.energy, 0),
    sourceContainerEnergy: sumStoreEnergy(containers),
    sourceContainerCapacity: containers.reduce((sum, container) => sum + container.store.getCapacity(E), 0),
    droppedEnergy: dropped,
    spawnEnergyAvailable: room.energyAvailable,
    spawnEnergyCapacity: room.energyCapacityAvailable,
    structureEnergy: structureEnergy(room),
    logistics: logisticsSnapshot(room),
    creeps: creepMetrics(room),
    workforceDemand: workforceDemand.getSummary(room),
    controllerUpgrade: upgradeBudget.getSummary(room),
    controller: room.controller ? {
      level: room.controller.level,
      ticksToDowngrade: room.controller.ticksToDowngrade,
      progress: room.controller.progress,
      progressTotal: room.controller.progressTotal,
    } : null,

  };
  try {
    sample.sourceStocks = sourceStocks(sources, containers, piles);
  } catch (_) {
    sample.sourceStocks = null;
  }
  try {
    sample.minerTiming = minerTiming(room, sources);
  } catch (_) {
    sample.minerTiming = null;
  }
  sample.performance = performanceMetrics();
  return sample;
}

function appendSample(memory, sample) {
  memory.samples = Array.isArray(memory.samples) ? memory.samples : [];
  memory.samples.push(sample);
  // Only the most recent queue snapshot is needed for the forecast.
  if (memory.samples.length > 1) delete memory.samples[memory.samples.length - 2].minerTiming;
  // Retain four endpoints, sufficient to cover the 301-frame activity window.
  if (memory.samples.length > 4) delete memory.samples[memory.samples.length - 5].sourceStocks;
  if (memory.samples.length > MAX_SAMPLES) memory.samples.splice(0, memory.samples.length - MAX_SAMPLES);
  memory.version = 1;
  memory.lastSampleTick = sample.tick;
  return memory;
}

function trend(delta, increasing, decreasing) {
  if (delta > TREND_THRESHOLD) return increasing;
  if (delta < -TREND_THRESHOLD) return decreasing;
  return 'stable';
}

function summarizePerformance(samples) {
  const measured = samples.map(sample => sample.performance).filter(p => p && typeof p.cpuUsed === 'number');
  if (measured.length === 0) return null;
  const cpuTotal = measured.reduce((sum, p) => sum + p.cpuUsed, 0);
  const buckets = measured.filter(p => typeof p.cpuBucket === 'number').map(p => p.cpuBucket);
  const memory = measured.filter(p => typeof p.memoryBytes === 'number').map(p => p.memoryBytes);
  const latest = measured[measured.length - 1];
  return {
    latest,
    averageCpuUsed: Number((cpuTotal / measured.length).toFixed(2)),
    minimumCpuBucket: buckets.length ? Math.min.apply(null, buckets) : null,
    maximumMemoryBytes: memory.length ? Math.max.apply(null, memory) : null,
    samples: measured.length,
  };
}

function summarize(memory) {
  const samples = memory && Array.isArray(memory.samples) ? memory.samples : [];
  if (samples.length === 0) return null;
  const first = samples[0];
  const latest = samples[samples.length - 1];
  const previous = samples.length > 1 ? samples[samples.length - 2] : null;
  const containerDelta = latest.sourceContainerEnergy - first.sourceContainerEnergy;
  const droppedDelta = latest.droppedEnergy - first.droppedEnergy;
  const netReplenishment = {};
  const categories = ['spawn', 'extension', 'tower', 'controllerContainer', 'storage'];
  for (const category of categories) {
    const before = previous ? previous.structureEnergy[category] : latest.structureEnergy[category];
    netReplenishment[category] = Math.max(0, latest.structureEnergy[category] - before);
  }
  return {
    samples: samples.length,
    windowTicks: latest.tick - first.tick,
    sourceCount: latest.sourceCount,
    sourceEnergy: latest.sourceEnergy,
    sourceContainerEnergy: latest.sourceContainerEnergy,
    sourceContainerCapacity: latest.sourceContainerCapacity,
    structureEnergy: latest.structureEnergy,
    logistics: latest.logistics || null,
    sourceContainerDelta: containerDelta,
    sourceContainerTrend: trend(containerDelta, 'filling', 'emptying'),
    droppedEnergy: latest.droppedEnergy,
    droppedEnergyDelta: droppedDelta,
    droppedEnergyTrend: trend(droppedDelta, 'accumulating', 'clearing'),
    spawnEnergyAvailable: latest.spawnEnergyAvailable,
    spawnEnergyCapacity: latest.spawnEnergyCapacity,
    netReplenishment,
    creeps: latest.creeps,
    workforceDemand: latest.workforceDemand || null,
    controllerUpgrade: latest.controllerUpgrade || null,
    controller: latest.controller || null,
    performance: summarizePerformance(samples),
  };
}

module.exports = {
  run(room) {
    const memory = room.memory.economy || (room.memory.economy = { version: 1, samples: [] });
    if (memory.lastSampleTick !== undefined && Game.time - memory.lastSampleTick < SAMPLE_INTERVAL) return;
    appendSample(memory, snapshot(room));
  },
  getSummary(room) { return summarize(room.memory.economy); },
  minerTiming,
  sourceStocks,
  appendSample,
  summarize,
  constants: { SAMPLE_INTERVAL, MAX_SAMPLES, TREND_THRESHOLD },
};
