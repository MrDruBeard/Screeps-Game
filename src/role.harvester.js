const utils = require('utils');
const activity = require('activity');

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
        const result = creep.transfer(target, RESOURCE_ENERGY);
        activity.recordResult(creep, 'transfer', target, result, 'creep_to_target');
        if (result === ERR_NOT_IN_RANGE) { activity.travel(creep, target, 'transfer'); creep.moveTo(target); }
      } else {
        utils.upgrade(creep); // everything is full, so help upgrade
      }
    } else {
      if (!creep.memory.sourceId || !Game.getObjectById(creep.memory.sourceId)) assignSource(creep);
      const source = Game.getObjectById(creep.memory.sourceId);
      if (source) {
        const result = creep.harvest(source);
        activity.recordResult(creep, 'harvest', source, result, 'source_to_creep');
        if (result === ERR_NOT_IN_RANGE) { activity.travel(creep, source, 'harvest'); creep.moveTo(source); }
      }
    }
  },
};
