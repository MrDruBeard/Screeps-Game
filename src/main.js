let expedition, defense, planner, spawner, reporter, traffic, economy, economicPolicy, migrations, roles;
let loaded = false;
module.exports.loop = function () {
  let phase = 'migrations';
  let loopError = null;
  let reporterAttempted = false;

  const previous = Memory.runtimeHeartbeat || {};
  const heartbeat = { tick: Game.time, phase: 'module loading', lastSuccess: previous.lastSuccess || null,
    failureCount: previous.failureCount || 0, consecutiveFailures: previous.consecutiveFailures || 0,
    lastFailure: previous.lastFailure || null, lastRecovery: previous.lastRecovery || null };
  Memory.runtimeHeartbeat = heartbeat;
  const load = name => { phase = 'module loading: ' + name; return require(name); };
  try {
    if (!loaded) {
      defense = load('defense');
      expedition = load('expedition');
      planner = load('planner');
      spawner = load('spawner');
      reporter = load('reporter');
      traffic = load('traffic');
      economy = load('economy');
      economicPolicy = load('economicPolicy');
      migrations = load('migrations');
      
      roles = {
        expedition,
        harvester: load('role.harvester'),
        upgrader: load('role.upgrader'),
        builder: load('role.builder'),
        miner: load('role.miner'),
        hauler: load('role.hauler'),
        defender: load('role.defender'),
      };
      
      
      loaded = true;
    }
    phase = 'migrations';
    // Runs on the first tick after a code/global reset; migrations are version-gated.
    migrations.run();

    phase = 'creep memory cleanup';
    for (const name in Memory.creeps) {
      if (!Game.creeps[name]) delete Memory.creeps[name];
    }

    phase = 'traffic observation';
    traffic.run();

    const hazards = {};
    for (const roomName in Game.rooms) {
      const room = Game.rooms[roomName];
      if (room.controller && room.controller.my) {
        phase = 'room defense (' + roomName + ')';
        hazards[roomName] = defense.run(room);
        clearReviewedRoads(room);
        phase = 'room planning (' + roomName + ')';
        // Confidence snapshots feed the guarded road approval rule before the builder runs.
        traffic.recordCandidateSnapshot(room);
        // Only repeated, high-scoring traffic candidates may create road sites; legacy bulk
        // spawn-to-source road placement stays disabled so it cannot bypass the pending cap.
        traffic.planAdaptiveRoads(room);
        planner.run(room, { skipFallbackRoads: true });
        traffic.reportCandidates(room);
        traffic.sampleRoadOutcomes(room);
        // A missing visual API must never interrupt spawning or creep actions.
        try { traffic.drawPlans(room); } catch (error) {
          if (Game.time % 500 === 0) console.log('Plan overlay unavailable in ' + roomName);
        }

        phase = 'room economy and spawning (' + roomName + ')';
        economy.run(room);
        economicPolicy.run(room, economy);
        spawner.run(room, expedition);
      }
    }

    phase = 'creep role execution';
    for (const name in Game.creeps) {
      const creep = Game.creeps[name];
      if (creep.room && defense.retreat(creep, hazards[creep.room.name])) continue;
      const role = roles[creep.memory.role];
      if (role) role.run(creep);
    }

    if (Game.time % 500 === 0 && Game.cpu) {
      try { require('empire').run(); }
      catch (error) { Memory.empire = { tick:Game.time, unavailable:true }; }
    }
    phase = 'telemetry capture';
    reporterAttempted = true;
    reporter.run();
    heartbeat.phase = 'complete';
    heartbeat.lastSuccess = Game.time;
    if (heartbeat.consecutiveFailures) heartbeat.lastRecovery = Game.time;
    heartbeat.consecutiveFailures = 0;
  } catch (error) {
    loopError = error;
    heartbeat.phase = phase.slice(0, 120);
    heartbeat.error = String(error && error.message || error).slice(0, 200);
    heartbeat.failureCount++;
    heartbeat.consecutiveFailures++;
    heartbeat.lastFailure = { tick: Game.time, phase: heartbeat.phase, message: heartbeat.error };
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
    if (!reporterAttempted && reporter) {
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

// One-shot #216 follow-up. Match the archived count and four targets before any intent.
function clearReviewedRoads(room) {
  if (!Game.shard || Game.shard.name !== 'shard3' || room.name !== 'W19N23' ||
      !room.controller || !room.controller.my || room.memory.roadClear84978043 ||
      !(Game.time >= 84978079 && Game.time < 84979079)) return;
  const targets = [[44,20,16803421],[6,27,8459691],[5,28,7900101],[45,21,5550051]];
  const walls = room.find(FIND_STRUCTURES).filter(s => s.structureType === STRUCTURE_WALL);
  const matches = targets.map(([x,y,hits]) => walls.find(s =>
    s.pos.x === x && s.pos.y === y && s.hits === hits && !s.owner && !s.ticksToLive));
  if (walls.length !== 145 || matches.some(s => !s) || room.find(FIND_HOSTILE_CREEPS).length ||
      room.find(FIND_HOSTILE_POWER_CREEPS).length || room.find(FIND_NUKES).length) return;
  room.memory.roadClear84978043 = Game.time;
  for (const wall of matches) {
    if (wall.destroy() !== OK) break;
  }
}
