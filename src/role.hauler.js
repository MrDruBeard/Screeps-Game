const utils = require('utils');
const activity = require('activity');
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
    const result = creep.pickup(dropped);
    activity.recordResult(creep, 'pickup', dropped, result, 'target_to_creep');
    if (result === ERR_NOT_IN_RANGE) { activity.travel(creep, dropped, 'pickup'); creep.moveTo(dropped); }
    return;
  }

  let target = creep.memory.pickupId && Game.getObjectById(creep.memory.pickupId);
  if (!target || target.store[E] < 50) target = choosePickup(creep);
  if (!target) { activity.record(creep, 'idle', null, null, 'no-pickup'); return; }

  const result = creep.withdraw(target, E);
  activity.recordResult(creep, 'withdraw', target, result, 'target_to_creep');
  if (result === ERR_NOT_IN_RANGE) { activity.travel(creep, target, 'withdraw'); creep.moveTo(target); }
}

// W19N23 pilot. Screeps applies intents after the loop, so later haulers
// still see the pre-transfer free capacity. Never claim for travel alone.
let claimTick;
const extensionClaims = new Map();

function deliver(creep) {
  const pilot = creep.room.name === 'W19N23';
  if (pilot && claimTick !== Game.time) {
    extensionClaims.clear();
    claimTick = Game.time;
  }
  // 1. Spawn, extensions, towers
  let target = creep.pos.findClosestByPath(FIND_MY_STRUCTURES, {
    filter: s =>
      (s.structureType === STRUCTURE_SPAWN ||
        s.structureType === STRUCTURE_EXTENSION ||
        s.structureType === STRUCTURE_TOWER) &&
      s.store.getFreeCapacity(E) > (pilot && s.structureType === STRUCTURE_EXTENSION
        ? extensionClaims.get(s.id) || 0 : 0),
  });

  // 2. Otherwise top up the controller container, then storage
  if (!target) {
    const cc = utils.controllerContainer(creep.room);
    if (cc && cc.store.getFreeCapacity(E) > 0) target = cc;
    else if (creep.room.storage && creep.room.storage.store.getFreeCapacity(E) > 0) {
      target = creep.room.storage;
    }
  }
  if (!target) { activity.record(creep, 'idle', null, null, 'no-delivery'); return; }

  const result = creep.transfer(target, E);
  if (pilot && result === OK && target.structureType === STRUCTURE_EXTENSION) {
    const claimed = extensionClaims.get(target.id) || 0;
    extensionClaims.set(target.id, Math.min(target.store.getFreeCapacity(E), claimed + creep.store[E]));
  }
  activity.recordResult(creep, 'transfer', target, result, 'creep_to_target');
  if (result === ERR_NOT_IN_RANGE) { activity.travel(creep, target, 'transfer'); creep.moveTo(target); }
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
