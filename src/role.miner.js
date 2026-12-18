const activity = require('activity');

module.exports = {
  run(creep) {
    const source = Game.getObjectById(creep.memory.sourceId);
    if (!source) return;

    // Stand on the source's container once it exists, so harvested energy drops into it
    const container = source.pos.findInRange(FIND_STRUCTURES, 1, {
      filter: s => s.structureType === STRUCTURE_CONTAINER,
    })[0];
    if (container && !creep.pos.isEqualTo(container.pos)) {
      activity.travel(creep, container, 'positioning');
      creep.moveTo(container.pos);
      return;
    }

    const result = creep.harvest(source);
    activity.recordResult(creep, 'harvest', source, result, 'source_to_creep');
    if (result === ERR_NOT_IN_RANGE) { activity.travel(creep, source, 'harvest'); creep.moveTo(source); }
  },
};
