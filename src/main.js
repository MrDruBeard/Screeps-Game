const planner = require('planner');
const spawner = require('spawner');
const reporter = require('reporter');
const traffic = require('traffic');
const economy = require('economy');
const economicPolicy = require('economicPolicy');

const roles = {
  harvester: require('role.harvester'),
  upgrader: require('role.upgrader'),
  builder: require('role.builder'),
  miner: require('role.miner'),
  hauler: require('role.hauler'),
};

module.exports.loop = function () {
  for (const name in Memory.creeps) {
    if (!Game.creeps[name]) delete Memory.creeps[name];
  }

  traffic.run();

  for (const roomName in Game.rooms) {
    const room = Game.rooms[roomName];
    if (room.controller && room.controller.my) {
      // Draw first so planner/adaptive-road work cannot prevent the visual from being refreshed.
      traffic.drawHeatmap(room);
      // Preserve the planner's container/extension priorities before adaptive roads use spare site capacity.
      const adaptiveRoadsAvailable = traffic.hasRoadCandidates(room);
      planner.run(room, { skipFallbackRoads: adaptiveRoadsAvailable });
      traffic.planAdaptiveRoads(room);
      traffic.reportCandidates(room);
      economy.run(room);
      economicPolicy.run(room, economy);
      spawner.run(room);
    }
  }

  for (const name in Game.creeps) {
    const creep = Game.creeps[name];
    const role = roles[creep.memory.role];
    if (role) role.run(creep);
  }
  reporter.run();
};
