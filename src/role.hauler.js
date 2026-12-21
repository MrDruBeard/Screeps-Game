const utils = require('utils');
const activity = require('activity');
const E = RESOURCE_ENERGY;

const collection = require('energyCollection');
function collect(creep) {
  const allowed = new Set(utils.sourceContainers(creep.room).map(t => t.id));
  if (!collection.collect(creep, allowed)) activity.record(creep, 'idle', null, null, 'no-pickup');
}

// W19N23 pilot. Screeps applies intents after the loop, so later haulers
// still see the pre-transfer free capacity. Never claim for travel alone.
let claimTick;
const extensionClaims = new Map();

// Share surplus only at arm's length. Never chase a builder or divert a
// structure delivery. A working builder won't also withdraw this tick.
const suppliedBuilders = new Set();
function nearbyBuilder(creep) {
  const room = creep.room;
  if (!room.memory || room.memory.surplusSupport === false ||
      !room.memory.economicPolicy || room.memory.economicPolicy.state !== 'surplus' ||
      !(room.energyCapacityAvailable > 0 && room.energyAvailable === room.energyCapacityAvailable) ||
      !room.controller || !room.controller.my || !(room.controller.ticksToDowngrade >= 3000) ||
      !room.find(FIND_MY_CONSTRUCTION_SITES).length) return null;
  return creep.pos.findInRange(FIND_MY_CREEPS, 1, {
    filter: c => !c.spawning && ['builder','worker'].includes(c.memory.role) && c.memory.working &&
      c.store[E] > 0 && c.store.getFreeCapacity(E) >= 25 && !suppliedBuilders.has(c.id),
  })[0];
}

function deliver(creep) {
  const pilot = creep.room.name === 'W19N23';
  if (pilot && claimTick !== Game.time) {
    extensionClaims.clear();
    suppliedBuilders.clear();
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
  const builder = !target && pilot && nearbyBuilder(creep);
  if (builder) target = builder;
  if (!target) { activity.record(creep, 'idle', null, null, 'no-delivery'); return; }

  const result = creep.transfer(target, E);
  if (builder && result === OK) suppliedBuilders.add(builder.id);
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
