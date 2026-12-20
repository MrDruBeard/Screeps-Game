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

// Temporary archive allowlist. Never match by structure type alone.
const legacyWalls = [[44,20,16803421],[6,27,8459691],[5,28,7900101],[45,21,5550051],[10,27,8870321],[11,27,16828521],[8,27,8670301],[9,27,8490341],[44,24,13466801],[44,26,8490071],[44,27,8490061],[44,28,8490141],[44,29,8490201],[44,30,8490191],[44,31,8490001],[44,32,8490201],[44,33,8490161],[42,34,8490001],[43,34,8490201],[44,34,8490301],[41,35,8572401],[42,35,8490101],[39,36,8646101],[40,36,8490071],[41,36,8490241],[38,36,8519041],[37,36,8490201],[36,36,8922601],[44,23,16777981],[44,22,16836001],[44,21,16819201],[21,39,8486601],[22,39,8490101],[23,39,8490301],[24,39,8490201],[25,39,8490301],[26,39,8490101],[27,39,8490201],[28,39,8490001],[29,39,8645801],[30,39,8490101],[31,39,8490201],[32,39,8490201],[7,27,8460321],[7,28,8460001],[8,28,8460261],[9,28,8460301],[10,28,8925701],[11,28,8495001],[11,29,8460051],[11,31,11143591],[10,29,8067481],[9,29,8447391],[11,32,8452271],[8,29,8371981],[11,33,5303601],[7,29,8457111],[6,29,8790901],[6,28,8332441],[5,27,7494181],[13,33,8458371],[14,33,8460101],[15,33,8486801],[19,35,8456201],[19,36,8459601],[20,38,8459981],[20,39,8459981],[14,7,8452201],[14,6,8460301],[14,5,8463101],[14,4,8460301],[14,3,8460401],[14,2,8460201],[5,26,1441281],[19,37,8460301],[19,38,8460101],[45,26,5551281],[45,24,5550991],[45,23,5551271],[45,27,5550811],[45,28,5551201],[45,22,5550931],[45,29,5550301],[45,30,5551001],[45,31,5550801],[45,32,5550101],[45,33,5551201],[45,34,5551201],[45,35,5551201],[44,35,5551301],[43,36,5550801],[43,35,5551001],[42,37,5550901],[42,36,5551201],[41,37,5551201],[40,37,5550601],[37,37,5537801],[38,37,5521401],[39,37,5521501],[36,37,5520801],[10,31,5513481],[10,32,5505771],[10,33,5506121],[10,34,3526501],[12,34,5521541],[13,34,5521051],[14,34,5520171],[15,34,5520951],[16,34,5521371],[17,34,5521561],[18,34,5521201],[30,38,5521101],[31,38,5521301],[32,38,5521301],[29,38,5520701],[28,38,5521101],[27,38,5521301],[26,38,5520801],[25,38,5521001],[24,38,5521001],[23,38,5521001],[22,38,5520101],[21,38,5520671],[19,39,5520861],[20,37,5521001],[20,36,5520351],[20,35,5520901],[16,7,5521341],[16,2,5521301],[15,7,5521371],[15,5,5521401],[15,6,5521401],[15,3,5521401],[15,4,5520901],[15,2,5520801],[16,6,5521201],[16,4,5521301],[16,5,5521201],[16,3,5521301],[44,19,152259341],[38,15,152296451],[40,15,152302351],[36,15,152313511],[32,5,152311381],[32,3,152323301]];
function clearReviewedRoads(room) {
  if (!Game.shard || Game.shard.name !== 'shard3' || room.name !== 'W19N23' ||
      !room.controller || !room.controller.my || !(Game.time >= 84978079 && Game.time < 84979079)) return;
  const cursor = room.memory.legacyCursor84978043 || 0;
  if (!Number.isInteger(cursor) || cursor<0 || cursor>=legacyWalls.length) return;
  const walls = room.find(FIND_STRUCTURES).filter(s=>s.structureType===STRUCTURE_WALL);
  if (walls.length!==legacyWalls.length-cursor || room.find(FIND_HOSTILE_CREEPS).length ||
      room.find(FIND_HOSTILE_POWER_CREEPS).length || room.find(FIND_NUKES).length) return;
  const positions = {};
  for (const wall of walls) positions[wall.pos.y*50+wall.pos.x]=wall;
  const matches = legacyWalls.slice(cursor).map(([x,y,hits])=>{
    const wall=positions[y*50+x];
    return wall && wall.hits===hits && !wall.owner && !wall.ticksToLive ? wall : null;
  });
  if (matches.some(s=>!s)) return;
  for (const wall of matches.slice(0,10)) {
    if (wall.destroy()!==OK) break;
    room.memory.legacyCursor84978043=(room.memory.legacyCursor84978043||0)+1;
  }
}
