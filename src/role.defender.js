module.exports = {
  run(creep) {
    const hostiles = creep.room.find(FIND_HOSTILE_CREEPS);
    if (creep.hits < creep.hitsMax) creep.heal(creep);

    if (hostiles.length === 0) {
      const spawn = creep.room.find(FIND_MY_SPAWNS)[0];
      if (spawn && !creep.pos.inRangeTo(spawn, 3)) creep.moveTo(spawn, { range: 3, reusePath: 10 });
      return;
    }

    const target = creep.pos.findClosestByPath(hostiles);
    if (!target) return;
    const range = creep.pos.getRangeTo(target);
    if (range <= 3) creep.rangedAttack(target);
    // Keep distance from melee threats while continuing to fire when possible.
    if (range <= 1) creep.moveTo(target, { range: 3, reusePath: 1 });
    else if (range > 3) creep.moveTo(target, { range: 3, reusePath: 5 });
  },
};
