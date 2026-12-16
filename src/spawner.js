const UNIT = [WORK, CARRY, MOVE]; // costs 200
const UNIT_COST = 200;
const MAX_UNITS = 5;

function buildBody(energy) {
  const units = Math.min(Math.floor(energy / UNIT_COST), MAX_UNITS);
  const body = [];
  for (let i = 0; i < units; i++) body.push(...UNIT);
  return body;
}

function countRole(room, role) {
  return _.filter(Game.creeps, c => c.memory.home === room.name && c.memory.role === role).length;
}

module.exports = {
  run(room) {
    const spawn = room.find(FIND_MY_SPAWNS).find(s => !s.spawning);
    if (!spawn) return;

    const sourceCount = room.find(FIND_SOURCES).length;
    const siteCount = room.find(FIND_CONSTRUCTION_SITES).length;

    // In priority order
    const wanted = [
      { role: 'harvester', count: sourceCount * 2 },
      { role: 'upgrader', count: 2 },      
      { role: 'builder', count: siteCount === 0 ? 0 : siteCount > 5 ? 2 : 1 },
    ];

    const harvesters = countRole(room, 'harvester');

    for (const w of wanted) {
      if (countRole(room, w.role) >= w.count) continue;

      // Emergency: no harvesters, spend whatever we have right now
      const budget = harvesters === 0 ? room.energyAvailable : room.energyCapacityAvailable;
      const body = buildBody(budget);
      if (body.length === 0) return; // can't afford even the smallest creep yet

      const cost = body.length / 3 * UNIT_COST;
      if (room.energyAvailable < cost) return; // wait until we can afford it

      const name = w.role + '_' + Game.time;
      const result = spawn.spawnCreep(body, name, {
        memory: { role: w.role, home: room.name },
      });
      if (result === OK) console.log('Spawning', name, 'with', body.length, 'parts');
      return; // one spawn attempt per tick
    }
  },
};
