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
        repairer: load('role.repairer'),
        miner: load('role.miner'),
        hauler: load('role.hauler'),
        defender: load('role.defender'),
      };
      
      
      // Builders already in the world keep their identity and share the worker executor.
      roles.worker = roles.builder;
      roles.scout = { run(creep) {
        try { require('scoutPatrol').run(creep, expedition.observe); }
        catch (_) { creep.memory.returning = true; }
      } };
      loaded = true;
    }
    phase = 'migrations';
    // Runs on the first tick after a code/global reset; migrations are version-gated.
    migrations.run();
    if (typeof global !== 'undefined') global.visuals = require('visualSettings').install(Memory);

    phase = 'creep memory cleanup';
    for (const name in Memory.creeps) {
      if (!Game.creeps[name]) delete Memory.creeps[name];
    }

    phase = 'traffic observation';
    traffic.run();

    let planCpu=0;
    const hazards = {};
    const recoveryWorkers = new Set();
    for (const roomName in Game.rooms) {
      const room = Game.rooms[roomName];
      if (room.controller && room.controller.my) {
        phase = 'room defense (' + roomName + ')';
        if (Game.shard && Game.shard.name === 'shard3' && roomName === 'W19N23') {
          try { require('fortify').run(room, traffic.preview); }
          catch (err) { if (Game.time % 100 === 0) console.log('Fortification deferred: ' + err.message); }
        }
        require('infrastructureMaintenance').credit(room);
        hazards[roomName] = defense.run(room);
        phase = 'room planning (' + roomName + ')';
        // Reserve footprints before road scoring. A failed optional plan must not stop spawning.
        try { planner.run(room, { skipFallbackRoads: true }); }
        catch (error) { if (Game.time % 100 === 0) console.log('Planning deferred: '+error.message); }
        // Confidence snapshots feed the guarded road approval rule before the builder runs.
        traffic.recordCandidateSnapshot(room);
        // Optional road planning must never interrupt recovery or spawning.
        try { traffic.planAdaptiveRoads(room); }
        catch (error) { if (Game.time % 100 === 0) console.log('Road planning deferred: '+error.message); }
        traffic.reportCandidates(room);
        traffic.sampleRoadOutcomes(room);
        // A missing visual API must never interrupt spawning or creep actions.
        try {
          if(planCpu<.25){
            const before=Game.cpu?.getUsed?.()||0;
            try { traffic.drawPlans(room,require('visualSettings').read(Memory),.25-planCpu); }
            finally { planCpu+=Math.max(0,(Game.cpu?.getUsed?.()||0)-before); }
          }
        } catch (error) {
          if (Game.time % 500 === 0) console.log('Plan overlay unavailable in ' + roomName);
        }

        phase = 'room economy and spawning (' + roomName + ')';
        economy.run(room);
        economicPolicy.run(room, economy);
        spawner.run(room, expedition);
        if (room.energyAvailable < 200 && room.controller.ticksToDowngrade >= 3000 && !hazards[roomName]?.length) {
          const worker = require('economicRecovery').select(room, Game.creeps);
          if (worker) recoveryWorkers.add(worker.name);
        }
      }
    }

    phase = 'creep role execution';
    for (const name in Game.creeps) {
      const creep = Game.creeps[name];
      if (creep.room && defense.retreat(creep, hazards[creep.room.name])) continue;
      if (recoveryWorkers.has(name)) { require('economicRecovery').run(creep); continue; }
      const role = roles[creep.memory.role];
      if (role) role.run(creep);
    }

    if (Game.time % 500 === 0 && Game.cpu) {
      try { require('empire').run(); }
      catch (error) { Memory.empire = { tick:Game.time, unavailable:true }; }
    }
    // Optional visual diagnostics must never interrupt gameplay or telemetry.
    if (typeof RoomVisual !== 'undefined') {
      try {
        const cost = require('objectiveVisuals').draw(Game, RoomVisual, require('visualSettings').read(Memory),Math.max(0,.75-planCpu));
        if (Game.time % 100 === 0 && Number.isFinite(cost)) {
          const sizes={};
          for(const room of Object.values(Game.rooms||{})){
            if(!room.controller?.my || Game.cpu.getUsed()>=Game.cpu.limit*0.8)continue;
            const visual=new RoomVisual(room.name);
            if(typeof visual.getSize==='function'){
              const size=visual.getSize();
              if(Number.isFinite(size))sizes[room.name]=size;
            }
          }
          Memory.visualPerformance={tick:Game.time,objectiveCpu:cost,planCpu,totalCpu:cost+planCpu,roomBytes:sizes};
          console.log('Visual CPU: '+(cost+planCpu).toFixed(3)+' | room visual bytes: '+JSON.stringify(sizes));
        }
      }
      catch (error) { if (Game.time % 500 === 0) console.log('Objective overlay unavailable'); }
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
    if (typeof RawMemory !== 'undefined') {
      try { require('privateMonitor').run(); }
      catch (_) { if (Game.time%500===0) console.log('Private monitor unavailable'); }
    }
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
