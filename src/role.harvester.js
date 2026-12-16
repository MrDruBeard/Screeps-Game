const utils = require('utils');

function assignSource(creep) {
  const sources = creep.room.find(FIND_SOURCES);
  const counts = _.countBy(
    _.filter(Game.creeps, c => c.memory.sourceId),
    c => c.memory.sourceId
  );
  const best = _.min(sources, s => counts[s.id] || 0);
  creep.memory.sourceId = best.id;
}

module.exports = {
  run(creep) {
    if (utils.updateWorking(creep)) {
      // Deliver to spawn / extensions / towers that need energy
      const target = creep.pos.findClosestByPath(FIND_MY_STRUCTURES, {
        filter: s =>
          (s.structureType === STRUCTURE_SPAWN ||
            s.structureType === STRUCTURE_EXTENSION ||
            s.structureType === STRUCTURE_TOWER) &&
          s.store.getFreeCapacity(RESOURCE_ENERGY) > 0,
      });
      if (target) {
        if (creep.transfer(target, RESOURCE_ENERGY) === ERR_NOT_IN_RANGE) creep.moveTo(target);
      } else {
        utils.upgrade(creep); // everything is full, so help upgrade
      }
    } else {
      if (!creep.memory.sourceId || !Game.getObjectById(creep.memory.sourceId)) assignSource(creep);
      const source = Game.getObjectById(creep.memory.sourceId);
      if (source && creep.harvest(source) === ERR_NOT_IN_RANGE) creep.moveTo(source);
    }
  },
};
