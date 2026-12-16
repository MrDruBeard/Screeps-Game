const utils = require('utils');
const E = RESOURCE_ENERGY;

// Pick the source container with the most energy, discounting ones other haulers are already heading to
function choosePickup(creep) {
  const containers = utils.sourceContainers(creep.room);
  const cap = creep.store.getCapacity();
  const claimed = _.countBy(
    _.filter(Game.creeps, c => c.memory.role === 'hauler' && c.memory.pickupId && c.name !== creep.name),
    c => c.memory.pickupId
  );

  let best = null;
  let bestScore = -Infinity;
  for (const c of containers) {
    const score = c.store[E] - (claimed[c.id] || 0) * cap;
    if (score > bestScore) { best = c; bestScore = score; }
  }
  creep.memory.pickupId = best ? best.id : null;
  return best;
}

function collect(creep) {
  // Loose energy on the ground first (spilled or dropped)
  const dropped = creep.pos.findClosestByPath(FIND_DROPPED_RESOURCES, {
    filter: r => r.resourceType === E && r.amount >= 100,
  });
  if (dropped) {
    if (creep.pickup(dropped) === ERR_NOT_IN_RANGE) creep.moveTo(dropped);
    return;
  }

  let target = creep.memory.pickupId && Game.getObjectById(creep.memory.pickupId);
  if (!target || target.store[E] < 50) target = choosePickup(creep);
  if (!target) return;

  if (creep.withdraw(target, E) === ERR_NOT_IN_RANGE) creep.moveTo(target);
}

function deliver(creep) {
  // 1. Spawn, extensions, towers
  let target = creep.pos.findClosestByPath(FIND_MY_STRUCTURES, {
    filter: s =>
      (s.structureType === STRUCTURE_SPAWN ||
        s.structureType === STRUCTURE_EXTENSION ||
        s.structureType === STRUCTURE_TOWER) &&
      s.store.getFreeCapacity(E) > 0,
  });

  // 2. Otherwise top up the controller container, then storage
  if (!target) {
    const cc = utils.controllerContainer(creep.room);
    if (cc && cc.store.getFreeCapacity(E) > 0) target = cc;
    else if (creep.room.storage && creep.room.storage.store.getFreeCapacity(E) > 0) {
      target = creep.room.storage;
    }
  }
  if (!target) return;

  if (creep.transfer(target, E) === ERR_NOT_IN_RANGE) creep.moveTo(target);
}

module.exports = {
  run(creep) {
    if (utils.updateWorking(creep)) {
      creep.memory.pickupId = null;
      deliver(creep);
    } else {
      collect(creep);
    }
  },
};
