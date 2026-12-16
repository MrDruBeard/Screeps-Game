const planner = require('planner');
const spawner = require('spawner');
const reporter = require('reporter');

const roles = {
  harvester: require('role.harvester'),
  upgrader: require('role.upgrader'),
  builder: require('role.builder'),
  miner: require('role.miner'),
  hauler: require('role.hauler'),
};

module.exports.loop = function () {
  // Clear memory of dead creeps
  for (const name in Memory.creeps) {
    if (!Game.creeps[name]) delete Memory.creeps[name];
  }

  // Per-room management
  for (const roomName in Game.rooms) {
    const room = Game.rooms[roomName];
    if (room.controller && room.controller.my) {
      planner.run(room);
      spawner.run(room);
    }
  }

  // Run every creep's role
  for (const name in Game.creeps) {
    const creep = Game.creeps[name];
    const role = roles[creep.memory.role];
    if (role) role.run(creep);
  }
    reporter.run();
};
