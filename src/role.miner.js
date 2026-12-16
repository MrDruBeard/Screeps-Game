module.exports = {
  run(creep) {
    const source = Game.getObjectById(creep.memory.sourceId);
    if (!source) return;

    // Stand on the source's container once it exists, so harvested energy drops into it
    const container = source.pos.findInRange(FIND_STRUCTURES, 1, {
      filter: s => s.structureType === STRUCTURE_CONTAINER,
    })[0];
    if (container && !creep.pos.isEqualTo(container.pos)) {
      creep.moveTo(container.pos);
      return;
    }

    if (creep.harvest(source) === ERR_NOT_IN_RANGE) creep.moveTo(source);
  },
};
