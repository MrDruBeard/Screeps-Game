'use strict';

function priority(c) {
  if (c.getActiveBodyparts(HEAL)) return 4;
  if (c.getActiveBodyparts(RANGED_ATTACK)) return 3;
  if (c.getActiveBodyparts(ATTACK)) return 2;
  return c.getActiveBodyparts(WORK) || c.getActiveBodyparts(CLAIM) ? 1 : 0;
}

function run(room) {
  const threats = room.find(FIND_HOSTILE_CREEPS)
    .sort((a,b) => priority(b) - priority(a) || a.hits - b.hits);
  const towers = room.find(FIND_MY_STRUCTURES, {
    filter: s => s.structureType === STRUCTURE_TOWER && s.isActive() &&
      s.store[RESOURCE_ENERGY] >= TOWER_ENERGY_COST
  });
  if (towers.length) {
    const patient = !threats.length && room.find(FIND_MY_CREEPS)
      .filter(c => c.hits < c.hitsMax).sort((a,b) => a.hits / a.hitsMax - b.hits / b.hitsMax)[0];
    // One maintenance shot per room. Leave at least 80% in the tower.
    const repairer = !threats.length && !patient && room.energyAvailable === room.energyCapacityAvailable &&
      towers.find(t => t.store[RESOURCE_ENERGY] - TOWER_ENERGY_COST >= t.store.getCapacity(RESOURCE_ENERGY) * 0.8);
    if (repairer) {
      const target = room.find(FIND_STRUCTURES).filter(s =>
        (s.structureType === STRUCTURE_CONTAINER || (s.my && s.structureType === STRUCTURE_SPAWN)) &&
        s.hits < s.hitsMax * 0.2).sort((a,b) => a.hits / a.hitsMax - b.hits / b.hitsMax)[0];
      if (target) repairer.repair(target);
    }
    for (const tower of towers) {
      if (threats.length) tower.attack(threats[0]);
      else if (patient) tower.heal(patient);
    }
  }
  return threats.filter(c => c.getActiveBodyparts(ATTACK) || c.getActiveBodyparts(RANGED_ATTACK))
    .map(c => ({ pos: c.pos, range: c.getActiveBodyparts(RANGED_ATTACK) ? 4 : 2 }));
}

function retreat(creep, hazards) {
  if (!hazards || creep.spawning || creep.memory.role === 'defender' ||
      !hazards.some(h => creep.pos.inRangeTo(h.pos, h.range))) return false;
  const escape = PathFinder.search(creep.pos, hazards, { flee:true, maxRooms:1, maxOps:500 });
  if (escape.path.length) creep.move(creep.pos.getDirectionTo(escape.path[0]));
  return true;
}

module.exports = { run, retreat };
