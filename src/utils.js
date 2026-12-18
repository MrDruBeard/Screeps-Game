const E = RESOURCE_ENERGY;
const upgradeBudget = require('upgradeBudget');
const activity = require('activity');

// Tiny per-tick cache so repeated room.find calls don't cost CPU for every creep
const cache = { tick: -1, data: {} };
function cached(key, fn) {
  if (cache.tick !== Game.time) {
    cache.tick = Game.time;
    cache.data = {};
  }
  if (!(key in cache.data)) cache.data[key] = fn();
  return cache.data[key];
}

function isContainer(s) {
  return s.structureType === STRUCTURE_CONTAINER;
}

const utils = {
  // Containers sitting next to a source
  sourceContainers(room) {
    return cached(room.name + ':sourceContainers', () => {
      const sources = room.find(FIND_SOURCES);
      return room.find(FIND_STRUCTURES, {
        filter: s => isContainer(s) && sources.some(src => src.pos.inRangeTo(s.pos, 1)),
      });
    });
  },

  // The container near the controller (not one that belongs to a source)
  controllerContainer(room) {
    return cached(room.name + ':controllerContainer', () => {
      const c = room.controller;
      if (!c) return null;
      const sources = room.find(FIND_SOURCES);
      const found = room.find(FIND_STRUCTURES, {
        filter: s =>
          isContainer(s) &&
          c.pos.inRangeTo(s.pos, 3) &&
          !sources.some(src => src.pos.inRangeTo(s.pos, 1)),
      });
      return found[0] || null;
    });
  },

  // For upgraders/builders: storage > controller container > any container > harvest a source
  getEnergy(creep) {
    const free = creep.store.getFreeCapacity(E);
    const room = creep.room;
    const cc = utils.controllerContainer(room);
    let target = null;

    if (room.storage && room.storage.store[E] >= free) target = room.storage;
    else if (cc) target = cc;
    else {
      target = creep.pos.findClosestByPath(FIND_STRUCTURES, {
        filter: s =>
          (isContainer(s) || s.structureType === STRUCTURE_STORAGE) && s.store[E] >= free,
      });
    }

    if (target) {
      if (target.store[E] > 0) {
        const result = creep.withdraw(target, E);
        activity.recordResult(creep, 'withdraw', target, result, 'target_to_creep');
        if (result === ERR_NOT_IN_RANGE) { activity.travel(creep, target, 'withdraw'); creep.moveTo(target); }
      } else if (!creep.pos.inRangeTo(target, 2)) {
        activity.travel(creep, target, 'waiting_for_energy');
        creep.moveTo(target); // wait near it until haulers refill it
      }
      return;
    }

    const source = creep.pos.findClosestByPath(FIND_SOURCES_ACTIVE);
    if (source) {
      const result = creep.harvest(source);
      activity.recordResult(creep, 'harvest', source, result, 'source_to_creep');
      if (result === ERR_NOT_IN_RANGE) { activity.travel(creep, source, 'harvest'); creep.moveTo(source); }
    }
  },

  // Flip creep.memory.working based on energy level. Returns true if it should be working.
  updateWorking(creep) {
    if (creep.memory.working && creep.store[E] === 0) creep.memory.working = false;
    if (!creep.memory.working && creep.store.getFreeCapacity() === 0) creep.memory.working = true;
    return creep.memory.working;
  },

  upgrade(creep) {
    return upgradeBudget.run(creep);
  },
};

module.exports = utils;
