module.exports = {
  // Get energy from a container/storage if one has enough, otherwise harvest a source
  getEnergy(creep) {
    const store = creep.pos.findClosestByPath(FIND_STRUCTURES, {
      filter: s =>
        (s.structureType === STRUCTURE_CONTAINER || s.structureType === STRUCTURE_STORAGE) &&
        s.store[RESOURCE_ENERGY] >= creep.store.getFreeCapacity(RESOURCE_ENERGY),
    });
    if (store) {
      if (creep.withdraw(store, RESOURCE_ENERGY) === ERR_NOT_IN_RANGE) creep.moveTo(store);
      return;
    }
    const source = creep.pos.findClosestByPath(FIND_SOURCES_ACTIVE);const E = RESOURCE_ENERGY;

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
        if (creep.withdraw(target, E) === ERR_NOT_IN_RANGE) creep.moveTo(target);
      } else if (!creep.pos.inRangeTo(target, 2)) {
        creep.moveTo(target); // wait near it until haulers refill it
      }
      return;
    }

    const source = creep.pos.findClosestByPath(FIND_SOURCES_ACTIVE);
    if (source && creep.harvest(source) === ERR_NOT_IN_RANGE) creep.moveTo(source);
  },

  // Flip creep.memory.working based on energy level. Returns true if it should be working.
  updateWorking(creep) {
    if (creep.memory.working && creep.store[E] === 0) creep.memory.working = false;
    if (!creep.memory.working && creep.store.getFreeCapacity() === 0) creep.memory.working = true;
    return creep.memory.working;
  },

  upgrade(creep) {
    const controller = creep.room.controller;
    if (controller && creep.upgradeController(controller) === ERR_NOT_IN_RANGE) {
      creep.moveTo(controller);
    }
  },
};

module.exports = utils;
    if (source && creep.harvest(source) === ERR_NOT_IN_RANGE) creep.moveTo(source);
  },

  // Flip creep.memory.working based on energy level. Returns true if it should be working.
  updateWorking(creep) {
    if (creep.memory.working && creep.store[RESOURCE_ENERGY] === 0) creep.memory.working = false;
    if (!creep.memory.working && creep.store.getFreeCapacity() === 0) creep.memory.working = true;
    return creep.memory.working;
  },

  upgrade(creep) {
    const controller = creep.room.controller;
    if (controller && creep.upgradeController(controller) === ERR_NOT_IN_RANGE) {
      creep.moveTo(controller);
    }
  },
};
