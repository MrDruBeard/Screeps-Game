const planner = require('planner');
const spawner = require('spawner');
const reporter = require('reporter');
const traffic = require('traffic');
const economy = require('economy');
const economicPolicy = require('economicPolicy');
const migrations = require('migrations');

const roles = {
  harvester: require('role.harvester'),
  upgrader: require('role.upgrader'),
  builder: require('role.builder'),
  miner: require('role.miner'),
  hauler: require('role.hauler'),
  defender: require('role.defender'),
};

module.exports.loop = function () {
  let phase = 'migrations';
  let loopError = null;
  let reporterAttempted = false;

  try {
    // Runs on the first tick after a code/global reset; migrations are version-gated.
    migrations.run();

    phase = 'creep memory cleanup';
    for (const name in Memory.creeps) {
      if (!Game.creeps[name]) delete Memory.creeps[name];
    }

    phase = 'traffic observation';
    traffic.run();

    for (const roomName in Game.rooms) {
      const room = Game.rooms[roomName];
      if (room.controller && room.controller.my) {
        phase = 'room planning (' + roomName + ')';
        traffic.drawHeatmap(room);
        // Confidence snapshots feed the guarded road approval rule before the builder runs.
        traffic.recordCandidateSnapshot(room);
        // Only repeated, high-scoring traffic candidates may create road sites; legacy bulk
        // spawn-to-source road placement stays disabled so it cannot bypass the pending cap.
        traffic.planAdaptiveRoads(room);
        planner.run(room, { skipFallbackRoads: true });
        traffic.reportCandidates(room);
        traffic.sampleRoadOutcomes(room);

        phase = 'room economy and spawning (' + roomName + ')';
        economy.run(room);
        economicPolicy.run(room, economy);
        spawner.run(room);
      }
    }

    phase = 'creep role execution';
    for (const name in Game.creeps) {
      const creep = Game.creeps[name];
      const role = roles[creep.memory.role];
      if (role) role.run(creep);
    }

    phase = 'telemetry capture';
    reporterAttempted = true;
    reporter.run();
  } catch (error) {
    loopError = error;
    try {
      reporter.recordLoopError(phase, error);
    } catch (_) {
      // Preserve the original game-loop exception if diagnostic recording also fails.
    }
    throw error;
  } finally {
    // Capture room positions/actions even when planning or a creep role throws.
    // If the game loop already failed, never replace that original exception with a
    // secondary telemetry failure; record the latter when possible and let the next
    // tick retry normally.
    if (!reporterAttempted) {
      reporterAttempted = true;
      try {
        reporter.run();
      } catch (reportError) {
        try {
          reporter.recordLoopError('telemetry reporter', reportError);
        } catch (_) {
          // Preserve the original game-loop exception.
        }
        if (!loopError) throw reportError;
      }
    }
  }
};
