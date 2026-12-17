const utils = require('utils');

const SOURCE_ENERGY_CAPACITY = 3000;
const SOURCE_REGEN_TICKS = 300;
const ENERGY_PER_WORK_PER_TICK = 2;
const REPLACEMENT_TICKS = 50;

function roleCreeps(room, role) {
  return Object.keys(Game.creeps)
    .map(name => Game.creeps[name])
    .filter(creep => creep.memory.home === room.name && creep.memory.role === role);
}

function capacityByLifecycle(creeps, partType) {
  const result = { active: 0, spawning: 0, nearReplacement: 0, total: 0 };
  for (const creep of creeps) {
    const parts = creep.body.filter(part => part.type === partType && part.hits !== 0).length;
    result.total += parts;
    if (creep.spawning) result.spawning += parts;
    else if (creep.ticksToLive !== undefined && creep.ticksToLive <= REPLACEMENT_TICKS) {
      result.nearReplacement += parts;
    } else result.active += parts;
  }
  return result;
}

function sourceHasContainer(source, containers) {
  return containers.some(container => source.pos.inRangeTo(container.pos, 1));
}

function minerDemand(room, sources, containers, miners) {
  const requiredWork = Math.ceil(
    SOURCE_ENERGY_CAPACITY / SOURCE_REGEN_TICKS / ENERGY_PER_WORK_PER_TICK
  );
  const bySource = sources.map(source => {
    const assigned = miners.filter(creep => creep.memory.sourceId === source.id);
    const work = capacityByLifecycle(assigned, WORK);
    const hasContainer = sourceHasContainer(source, containers);
    return {
      id: source.id,
      hasContainer,
      requiredWork,
      activeWork: work.active,
      spawningWork: work.spawning,
      nearReplacementWork: work.nearReplacement,
      totalWork: work.total,
      activeMiners: assigned.filter(c => !c.spawning && (c.ticksToLive === undefined || c.ticksToLive > REPLACEMENT_TICKS)).length,
      spawningMiners: assigned.filter(c => c.spawning).length,
      nearReplacementMiners: assigned.filter(c => !c.spawning && c.ticksToLive !== undefined && c.ticksToLive <= REPLACEMENT_TICKS).length,
      workGap: Math.max(0, requiredWork - work.active - work.spawning),
    };
  });
  return {
    requiredWorkPerSource: requiredWork,
    sources: bySource,
    unassignedMiners: miners.filter(creep => !sources.some(source => source.id === creep.memory.sourceId)).length,
  };
}

function haulerDemand(room, sources, haulers) {
  const requiredCarryBySource = sources.map(source => {
    const distance = room.memory.dist && room.memory.dist[source.id];
    return {
      id: source.id,
      distance: distance === undefined ? null : distance,
      requiredCarry: distance === undefined ? null : Math.ceil(distance * 0.4) + 1,
    };
  });
  const known = requiredCarryBySource.filter(item => item.requiredCarry !== null);
  const carry = capacityByLifecycle(haulers, CARRY);
  const requiredCarry = known.length === sources.length
    ? known.reduce((sum, item) => sum + item.requiredCarry, 0)
    : null;
  return {
    requiredCarry,
    requiredCarryBySource,
    activeCarry: carry.active,
    spawningCarry: carry.spawning,
    nearReplacementCarry: carry.nearReplacement,
    totalCarry: carry.total,
    carryGap: requiredCarry === null ? null : Math.max(0, requiredCarry - carry.active - carry.spawning),
    unmeasuredSources: sources.length - known.length,
  };
}

function getSummary(room) {
  const sources = room.find(FIND_SOURCES);
  const containers = utils.sourceContainers(room);
  const miners = roleCreeps(room, 'miner');
  const haulers = roleCreeps(room, 'hauler');
  return {
    miners: minerDemand(room, sources, containers, miners),
    haulers: haulerDemand(room, sources, haulers),
  };
}

module.exports = {
  getSummary,
  constants: { SOURCE_ENERGY_CAPACITY, SOURCE_REGEN_TICKS, ENERGY_PER_WORK_PER_TICK, REPLACEMENT_TICKS },
};
