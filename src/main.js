const planner = require('planner');
const spawner = require('spawner');
const reporter = require('reporter');
const traffic = require('traffic');
const economy = require('economy');
const economicPolicy = require('economicPolicy');
const migrations = require('migrations');
const memoryManager = require('memoryManager');

const roles = {
  harvester: require('role.harvester'),
  upgrader: require('role.upgrader'),
  builder: require('role.builder'),
  miner: require('role.miner'),
  hauler: require('role.hauler'),
};

module.exports.loop = function () {
  // Runs on the first tick after a code/global reset; migrations are version-gated.
  migrations.run();
  // Trim only bounded historical telemetry; never clear live AI state or latest layouts.
  memoryManager.run();

  for (const name in Memory.creeps) {
    if (!Game.creeps[name]) delete Memory.creeps[name];
  }

  traffic.run();

  for (const roomName in Game.rooms) {
    const room = Game.rooms[roomName];
    if (room.controller && room.controller.my) {
      traffic.drawHeatmap(room);
      const trafficCandidatesAvailable = traffic.hasRoadCandidates(room);
      // Traffic-scored road candidates are report-only until separately approved.
      planner.run(room, { skipFallbackRoads: trafficCandidatesAvailable });
      traffic.reportCandidates(room);
      // Keep a bounded, periodic candidate snapshot for the external dashboard.
      const trafficMemory = room.memory.traffic;
      if (trafficMemory && Game.time - (trafficMemory.lastDashboardSnapshot || 0) >= 500) {
        trafficMemory.dashboardCandidates = traffic.getRoadCandidates(room, 10);
        trafficMemory.lastDashboardSnapshot = Game.time;
      }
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
