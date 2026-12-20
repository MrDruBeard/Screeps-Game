const utils = require('utils');
const traffic = require('traffic');
const economy = require('economy');
const economicPolicy = require('economicPolicy');

const E = RESOURCE_ENERGY;
const REPORT_INTERVAL = 25;
const ALERT_INTERVAL = 5;
const ALERT_COOLDOWN = 50;

const MEMORY_LIMIT_KB = 2048;
const CONTAINER_FULL_AT = 1900;
const DOWNGRADE_WARN_TICKS = 4000;
const BUCKET_WARN = 3000;

global.__reporter = global.__reporter || { cpuSum: 0, cpuTicks: 0, alerts: {} };
const state = global.__reporter;

const LAYOUT_INTERVAL = 100;
// Retain just over 15 minutes of consecutive game ticks at normal Screeps speed.
const CREEP_HISTORY_TICKS = 300;
const MAX_CREEP_FRAMES = 301;

function captureRoomLayout(room) {
  const memory = room.memory;
  let layout = memory.layout;
  // Refresh the archived geometry once after the completed legacy cleanup.
  const completedCleanup = room.name === 'W19N23' && memory.legacyCursor84978043 === 145;
  const active = room.name === 'W19N23' && (room.fortSite || room.fortRepair ||
    (layout && layout.sites && layout.sites.length));
  const refresh = active && layout && (Game.time-layout.tick >= 5 ||
    room.find(FIND_CONSTRUCTION_SITES).length !== (layout.sites || []).length);
  if (completedCleanup || refresh || !layout || Game.time - (layout.tick || 0) >= LAYOUT_INTERVAL) {
    const position = object => ({ x: object.pos.x, y: object.pos.y });
    const structures = room.find(FIND_STRUCTURES).map(object => ({
      x: object.pos.x, y: object.pos.y, type: object.structureType,
      isPublic: object.structureType === 'rampart' ? object.isPublic : undefined,
      hits: typeof object.hits === 'number' ? object.hits : null,
      hitsMax: typeof object.hitsMax === 'number' ? object.hitsMax : null,
      storeUsed: object.store && typeof object.store.getUsedCapacity === 'function'
        ? object.store.getUsedCapacity() : null,
      storeCapacity: object.store && typeof object.store.getCapacity === 'function'
        ? object.store.getCapacity() : null,
    })).slice(0, 500);
    const sources = room.find(FIND_SOURCES).map(object => position(object));
    const minerals = room.find(FIND_MINERALS).map(object => position(object));
    const sites = room.find(FIND_CONSTRUCTION_SITES).map(object => ({
      x: object.pos.x, y: object.pos.y, type: object.structureType,
      progress: object.progress, progressTotal: object.progressTotal,
    })).slice(0, 100);
    layout = memory.layout = {
      tick: Game.time,
      controller: room.controller ? position(room.controller) : null,
      structures, sources, minerals, sites, creeps: [],
      terrainMap: layout && layout.terrainMap,
      creepFrames: layout && Array.isArray(layout.creepFrames) ? layout.creepFrames : [],
    };
    if (completedCleanup) delete memory.legacyCursor84978043;
  }

  // Terrain is static for a room; capture the complete 50 × 50 grid once.
  if (typeof layout.terrainMap !== 'string' || layout.terrainMap.length !== 2500) {
    const terrain = room.getTerrain();
    let encoded = '';
    for (let y = 0; y < 50; y++) {
      for (let x = 0; x < 50; x++) {
        const tile = terrain.get(x, y);
        encoded += (tile & TERRAIN_MASK_WALL) ? '1' : (tile & TERRAIN_MASK_SWAMP) ? '2' : '0';
      }
    }
    layout.terrainMap = encoded;
  }

  // Capture every tick. Store history as compact tuples to keep the 301-frame window Memory-safe.
  const creeps = room.find(FIND_MY_CREEPS).slice(0, 100).map(object => {
    const action = object.memory.__dashboardAction;
    const current = action && action.tick === Game.time ? action : null;
    return {
      key: object.id, x: object.pos.x, y: object.pos.y,
      role: object.memory.role || 'unassigned',
      action: current ? current.action : 'idle',
      state: object.spawning ? 1 : object.fatigue > 0 && current && current.action === 'travel' ? 2 : 0,
      detail: current ? current.detail : null,
      targetId: current ? current.targetId : null,
      targetX: current ? current.targetX : null,
      targetY: current ? current.targetY : null,
      targetType: current ? current.targetType : null,
      direction: current ? current.direction : null,
      energyAmount: current && Number.isFinite(current.energyAmount) ? current.energyAmount : null,
      energyAmountKind: current ? current.energyAmountKind || null : null,
      cargoEnergy: object.store && typeof object.store.getUsedCapacity === 'function'
        ? object.store.getUsedCapacity(E) : (object.store && object.store[E] || 0),
      cargoCapacity: object.store && typeof object.store.getCapacity === 'function'
        ? object.store.getCapacity(E) : null,
      working: typeof object.memory.working === 'boolean' ? object.memory.working : null,
    };
  });
  layout.creeps = creeps;
  if (!Array.isArray(layout.creepFrames)) layout.creepFrames = [];
  const compactCreeps = creeps.map(creep => {
    const tuple = [
    creep.key, creep.x, creep.y, creep.role, creep.action, creep.detail,
    creep.targetId, creep.targetX, creep.targetY, creep.targetType, creep.direction,
    creep.energyAmount, creep.energyAmountKind, creep.cargoEnergy,
    creep.cargoCapacity, creep.working,
    ];
    if (creep.state) tuple.push(creep.state);
    return tuple;
  });
  layout.creepFrames.push({ tick: Game.time, creeps: compactCreeps });
  const oldestTick = Game.time - CREEP_HISTORY_TICKS;
  layout.creepFrames = layout.creepFrames.filter(frame => frame.tick >= oldestTick).slice(-MAX_CREEP_FRAMES);
}
function myRooms() {
  return _.filter(Game.rooms, r => r.controller && r.controller.my);
}

function creepCounts(room) {
  return _.countBy(_.filter(Game.creeps, c => c.memory.home === room.name), c => c.memory.role);
}

function fmtContainer(c) {
  return '(' + c.pos.x + ',' + c.pos.y + '): ' + c.store[E] + '/' + c.store.getCapacity(E);
}

function roomReport(room) {
  const c = room.controller;
  const lines = [];
  const progress = c.level >= 8
    ? 'max level'
    : ((c.progress / c.progressTotal) * 100).toFixed(1) + '% (' + c.progress + '/' + c.progressTotal + ')';
  lines.push('[' + room.name + '] RCL ' + c.level + ' | progress ' + progress + ' | downgrade in ' + c.ticksToDowngrade);

  const counts = creepCounts(room);
  const roster = Object.keys(counts).sort().map(r => r + ' ' + counts[r]).join(', ') || 'none';
  lines.push('  Energy ' + room.energyAvailable + '/' + room.energyCapacityAvailable +
    ' | Construction sites ' + room.find(FIND_CONSTRUCTION_SITES).length);
  lines.push('  Creeps: ' + roster);

  const policyStats = economicPolicy.getSummary(room);
  if (policyStats) {
    lines.push('  Economic policy (report-only): ' + policyStats.state +
      ' | ' + policyStats.reasons.join('; ') +
      (policyStats.candidate ? ' | pending: ' + policyStats.candidate : ''));
  }

  const economyStats = economy.getSummary(room);
  if (economyStats) {
    lines.push('  Economy trend (' + economyStats.windowTicks + ' ticks, ' + economyStats.samples + ' samples): ' +
      'source reserve ' + economyStats.sourceEnergy + ' across ' + economyStats.sourceCount + ' source(s) | source containers ' + economyStats.sourceContainerEnergy + '/' + economyStats.sourceContainerCapacity +
      ' (' + economyStats.sourceContainerTrend + '), dropped energy ' + economyStats.droppedEnergy +
      ' (' + economyStats.droppedEnergyTrend + '), spawn energy ' + economyStats.spawnEnergyAvailable +
      '/' + economyStats.spawnEnergyCapacity);
    lines.push('    Net energy replenishment since previous sample: spawn ' + economyStats.netReplenishment.spawn +
      ', extensions ' + economyStats.netReplenishment.extension + ', towers ' + economyStats.netReplenishment.tower +
      ', controller container ' + economyStats.netReplenishment.controllerContainer +
      ', storage ' + economyStats.netReplenishment.storage);
    lines.push('    Workforce: ' + economyStats.creeps.total + ' creeps, ' + economyStats.creeps.workParts +
      ' WORK, ' + economyStats.creeps.carryParts + ' CARRY, ' + economyStats.creeps.spawning +
      ' spawning, ' + economyStats.creeps.nearReplacement + ' near replacement');
    if (economyStats.performance) {
      const perf = economyStats.performance;
      lines.push('    Performance (' + perf.samples + ' samples): CPU latest ' + perf.latest.cpuUsed.toFixed(2) +
        '/' + perf.latest.cpuLimit + ', average ' + perf.averageCpuUsed +
        ' | bucket latest ' + perf.latest.cpuBucket + ', minimum ' + perf.minimumCpuBucket +
        ' | Memory latest ' + (perf.latest.memoryBytes === null ? 'n/a' : (perf.latest.memoryBytes / 1024).toFixed(1) + ' KB') +
        ', maximum ' + (perf.maximumMemoryBytes === null ? 'n/a' : (perf.maximumMemoryBytes / 1024).toFixed(1) + ' KB'));
    }
  }

  const trafficStats = traffic.getSummary(room);
  lines.push('  Traffic: ' + trafficStats.moves + ' recency-weighted movement baseline across ' + trafficStats.trackedTiles + ' tracked tile(s)' +
    ' | adaptive road sites placed ' + trafficStats.roadSitesRecorded +
    ' | completed ' + trafficStats.roadsCompleted);

  const sources = room.find(FIND_SOURCES);
  const srcContainers = utils.sourceContainers(room);
  const containered = sources.length > 0 && sources.every(s => srcContainers.some(sc => sc.pos.inRangeTo(s.pos, 1)));
  lines.push('  Economy mode: ' + (containered ? 'miners + haulers' : 'generalists (waiting on source containers)'));

  srcContainers.forEach(sc => lines.push('    Source container ' + fmtContainer(sc)));
  const cc = utils.controllerContainer(room);
  lines.push('    Controller container: ' + (cc ? fmtContainer(cc) : 'none yet'));
  if (room.storage) lines.push('    Storage: ' + room.storage.store[E]);
  return lines;
}

function printReport() {
  const lines = ['===== Tick ' + Game.time + ' ====='];
  myRooms().forEach(room => lines.push.apply(lines, roomReport(room)));
  const avg = state.cpuTicks > 0 ? (state.cpuSum / state.cpuTicks).toFixed(2) : Game.cpu.getUsed().toFixed(2);
  const memKB = (RawMemory.get().length / 1024).toFixed(1);
  lines.push('CPU: avg ' + avg + '/tick over last ' + (state.cpuTicks || 1) + ' (limit ' + Game.cpu.limit + ')' +
    ' | bucket ' + Game.cpu.bucket + ' | memory ' + memKB + ' KB / ' + MEMORY_LIMIT_KB + ' KB');
  console.log(lines.join('\n'));
  state.cpuSum = 0;
  state.cpuTicks = 0;
}

function alert(key, message) {
  const last = state.alerts[key];
  if (last !== undefined && Game.time - last < ALERT_COOLDOWN) return;
  state.alerts[key] = Game.time;
  console.log('ALERT [' + Game.time + '] ' + message);
}

function checkAlerts() {
  for (const room of myRooms()) {
    const name = room.name;
    const counts = creepCounts(room);
    if (room.find(FIND_MY_SPAWNS).length === 0) alert(name + ':nospawn', name + ': no spawn in this room');
    if ((counts.harvester || 0) + (counts.hauler || 0) === 0) {
      alert(name + ':nocarriers', name + ': no harvesters or haulers alive, energy is not reaching the spawn');
    }
    const hostiles = room.find(FIND_HOSTILE_CREEPS);
    if (hostiles.length > 0) {
      const owner = hostiles[0].owner ? hostiles[0].owner.username : 'unknown';
      alert(name + ':hostiles', name + ': ' + hostiles.length + ' hostile creep(s) detected (first owner: ' + owner + ')');
    }
    utils.sourceContainers(room).forEach(sc => {
      if (sc.store[E] >= CONTAINER_FULL_AT) {
        alert(name + ':full:' + sc.id, name + ': source container at ' + sc.pos.x + ',' + sc.pos.y +
          ' is nearly full (' + sc.store[E] + '), energy is going unused');
      }
    });
    if (room.controller.ticksToDowngrade < DOWNGRADE_WARN_TICKS) {
      alert(name + ':downgrade', name + ': controller downgrades in ' + room.controller.ticksToDowngrade + ' ticks, upgrade it');
    }
  }
  if (Game.cpu.bucket < BUCKET_WARN) alert('bucket', 'CPU bucket is low (' + Game.cpu.bucket + ')');
  if (Game.cpu.getUsed() > Game.cpu.limit * 0.9) {
    alert('cpu', 'CPU use this tick is ' + Game.cpu.getUsed().toFixed(1) + ' of ' + Game.cpu.limit);
  }
}

global.report = function () {
  printReport();
  return 'report printed';
};

function recordLoopError(phase, error) {
  const events = Array.isArray(Memory.telemetryErrors) ? Memory.telemetryErrors : [];
  const entry = {
    tick: Game.time,
    phase: String(phase || 'unknown').slice(0, 80),
    name: String(error && error.name || 'Error').slice(0, 80),
    message: String(error && error.message || error || 'Unknown error').slice(0, 240),
  };
  events.push(entry);
  Memory.telemetryErrors = events.slice(-12);
  console.log('TELEMETRY LOOP ERROR [' + entry.tick + '] ' + entry.phase +
    ' · ' + entry.name + ': ' + entry.message);
  return entry;
}

module.exports = {
  captureRoomLayout,
  recordLoopError,
  run() {
    state.cpuSum += Game.cpu.getUsed();
    state.cpuTicks++;
    myRooms().forEach(captureRoomLayout);
    if (Game.time % ALERT_INTERVAL === 0) checkAlerts();
    if (Game.time % REPORT_INTERVAL === 0) printReport();
  },
};
