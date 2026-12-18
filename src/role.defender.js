const activity = require('activity');

module.exports = {
  run(creep) {
    const hostiles = creep.room.find(FIND_HOSTILE_CREEPS);
    if (creep.hits < creep.hitsMax) {
      const result = creep.heal(creep);
      activity.recordResult(creep, 'heal', creep, result);
    }

    if (hostiles.length === 0) {
      const spawn = creep.room.find(FIND_MY_SPAWNS)[0];
      if (spawn && !creep.pos.inRangeTo(spawn, 3)) { activity.travel(creep, spawn, 'returning_to_spawn'); creep.moveTo(spawn, { range: 3, reusePath: 10 }); }
      return;
    }

    const target = creep.pos.findClosestByPath(hostiles);
    if (!target) return;
    const range = creep.pos.getRangeTo(target);
    if (range <= 3) activity.recordResult(creep, 'attack', target, creep.rangedAttack(target));
    // Keep distance from melee threats while continuing to fire when possible.
    if (range <= 1) { activity.travel(creep, target, 'kiting'); creep.moveTo(target, { range: 3, reusePath: 1 }); }
    else if (range > 3) { activity.travel(creep, target, 'attack'); creep.moveTo(target, { range: 3, reusePath: 5 }); }
  },
};
