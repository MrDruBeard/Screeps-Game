'use strict';

// Only scouts can cross a second exit. Pin the intermediate room for recall.
function adjacent(name) {
  return Object.values(Game.map.describeExits(name) || {});
}

// Scores compare eligible neighbors only. Fewer exits proxy a narrower
// defensive front, while additional exits improve onward connectivity.
function score(report) {
  const exits = report.exits || 0;
  const risk = report.frontier || report.lastDanger != null && Game.time - report.lastDanger < 3000;
  return Math.min(2,report.sources.length) * 20 + (exits ? (4-exits)*5 : 0) +
    Math.min(3,exits)*6 + (risk ? 0 : 25);
}

function recommend(home) {
  const reports = home.memory.neighbors || {};
  const options = adjacent(home.name).filter(name => {
    const r = reports[name];
    return r && Game.time - r.tick <= 1500 && r.controller && !r.mine &&
      !r.occupied && !r.dangerous && r.sources.length &&
      (r.lastOccupied == null || Game.time - r.lastOccupied > 1500);
  });
  return options.sort((a,b) => score(reports[b]) - score(reports[a]) ||
    reports[b].tick - reports[a].tick)[0] || null;
}

function order(home) {
  const task = home.memory.expedition;
  if (!task || !['scout','mine','settle'].includes(task.mode)) return null;
  if (!task.target || task.target === home.name) return null;
  if (!adjacent(home.name).includes(task.target)) {
    if (task.mode !== 'scout' || !adjacent(home.name).includes(task.via) ||
        !adjacent(task.via).includes(task.target)) return null;
  } else if (task.via) return null;
  if (task.mode === 'settle' && task.approvedRoom !== task.target) return null;
  return task;
}

function observe(home, room) {
  const controller = room.controller;
  const fortified = room.find(FIND_HOSTILE_STRUCTURES).some(s =>
    s.structureType === STRUCTURE_TOWER || s.structureType === STRUCTURE_KEEPER_LAIR);
  const map = home.memory.neighbors || (home.memory.neighbors = {});
  const previous = map[room.name] || {};
  const hostiles = room.find(FIND_HOSTILE_CREEPS);
  const dangerous = fortified || hostiles.length > 0;
  const heavy = hostiles.length > 1 || hostiles.some(c => c.getActiveBodyparts &&
    (c.getActiveBodyparts(HEAL) || c.getActiveBodyparts(RANGED_ATTACK)));
  const intel = {
    fortified, dangerous, hostiles:hostiles.length,
    exits:previous.exits || adjacent(room.name).length,
    // A nearby claim is a possible expansion front, never an observed invasion.
    frontier:adjacent(room.name).some(name => map[name] && map[name].occupied &&
      Game.time - map[name].tick <= 1500),
    lastDanger:dangerous ? Game.time : previous.lastDanger,
    lastHeavy:heavy ? Game.time : previous.lastHeavy,
    lastOccupied:controller && !controller.my && (controller.owner || controller.reservation) ?
      Game.time : previous.lastOccupied,
    tick: Game.time, sources: room.find(FIND_SOURCES).map(s => s.id),
    controller: !!controller, mine: !!controller && controller.my === true,
    occupied: !!(controller && !controller.my && (controller.owner || controller.reservation)),
  };
  map[room.name] = intel;
  return intel;
}

function travel(creep, name) {
  const via = creep.memory.via;
  if (via && creep.room.name !== via && creep.room.name !== name) name = via;
  return creep.moveTo(new RoomPosition(25,25,name), { range:20, maxRooms:2, reusePath:10 });
}

function recall(creep, home) {
  if (creep.room.name !== home.name) return travel(creep, home.name);
  const spawn = home.find(FIND_MY_SPAWNS)[0];
  if (spawn && spawn.recycleCreep(creep) === ERR_NOT_IN_RANGE) creep.moveTo(spawn);
}

function act(creep, method, target, range) {
  const result = method === 'transfer' ? creep.transfer(target, RESOURCE_ENERGY) : creep[method](target);
  if (result === ERR_NOT_IN_RANGE) creep.moveTo(target, { range, maxRooms:1, reusePath:5 });
  return result;
}

function launch(home, task, job, body) {
  if (home.energyAvailable - body.reduce((n,p) => n + BODYPART_COST[p],0) <
      home.energyCapacityAvailable * 0.35) return null;
  return { role:'expedition', body, memory:{ departure:Game.time, via:task.via, job, target:task.target, mode:task.mode },
    reason:job + ' for ' + task.target };
}

function guardBody(report) {
  return report.lastHeavy != null && Game.time - report.lastHeavy <= 3000 ?
    [RANGED_ATTACK,RANGED_ATTACK,MOVE,MOVE] : [RANGED_ATTACK,MOVE,MOVE];
}

function plan(home) {
  const task = order(home);
  if (!task || task.finished ||
      (task.paused && !(task.mode === 'mine' && ['guard lost','worker lost','outpost under attack'].includes(task.paused))) ||
      (task.mode !== 'mine' && (task.launched || task.launches >= 6)) ||
      home.energyAvailable !== home.energyCapacityAvailable ||
      home.controller.ticksToDowngrade < 3000 || Game.cpu.bucket < 2000) return null;
  const crew = Object.values(Game.creeps).filter(c => c.memory.home === home.name);
  const team = crew.filter(c => c.memory.role === 'expedition');
  if (team.some(c => task.mode !== 'mine' || c.memory.mode !== 'mine' || c.memory.target !== task.target)) return null;
  if (crew.some(c =>
      (['miner','hauler'].includes(c.memory.role) && c.ticksToLive <= 150))) return null;
  const intel = (home.memory.neighbors || {})[task.target];
  const visible = Game.rooms[task.target];
  const report = visible ? observe(home, visible) : intel;
  if (task.mode === 'mine') {
    const guard = team.find(c => c.memory.job === 'guard' && c.memory.departure === task.guard);
    if (!guard && task.guard && Game.time - task.guard < 1500 && !task.paused) task.paused = 'guard lost';
    if (task.paused === 'outpost under attack' && !guard) task.paused = 'guard lost';
    if (task.paused === 'guard lost' || task.paused === 'worker lost') {
      if (!task.reviewAt) task.reviewAt = Game.time + 150;
      if (Game.time < task.reviewAt || team.length || task.survey || task.recovered) return null;
      return launch(home, task, 'survey', [MOVE]);
    }
    if (visible && report.dangerous && !report.fortified && !report.occupied && !report.mine &&
        guard && guard.room.name === task.target && !team.some(c => c.memory.job === 'backup') &&
        (!task.backup || Game.time - task.backup >= 1500)) {
      return launch(home, task, 'backup', guardBody(report));
    }
    if (task.paused) return null;
  }
  if (report && report.dangerous && Game.time - report.tick < 1500) return null;
  let job = 'scout';
  let body = [MOVE];
  if (task.mode !== 'scout') {
    if (!intel || !report || Game.time - report.tick > 1500 || report.occupied ||
        !report.sources.length || !report.controller || report.dangerous) return null;
    if (task.mode === 'mine') {
      if (report.mine) return null;
      const guard = team.find(c => c.memory.job === 'guard' && c.memory.departure === task.guard);
      if (!guard) {
        job = 'guard';
        body = guardBody(report);
      } else {
        if (guard.spawning || guard.room.name !== task.target || guard.ticksToLive <= 150 ||
            team.some(c => c.memory.job === 'miner')) return null;
        if (task.launched && Game.time - task.launched < 1400) {
          task.paused = 'worker lost';
          return null;
        }
        job = 'miner';
        body = [WORK,WORK,CARRY,CARRY,CARRY,MOVE,MOVE,MOVE];
      }
    } else {
      if (!validSite(task)) return null;
      if (report.mine) {
        if (!visible || visible.find(FIND_MY_SPAWNS).length) return null;
        job = 'pioneer';
        body = [WORK,WORK,CARRY,CARRY,MOVE,MOVE];
      } else {
        if (Object.values(Game.rooms).filter(r => r.controller && r.controller.my).length >= Game.gcl.level) return null;
        job = 'claimer';
        body = [CLAIM,MOVE];
      }
    }
  }
  return launch(home, task, job, body);
}

function validSite(task) {
  return [task.x,task.y].every(n => Number.isInteger(n) && n >= 3 && n <= 46);
}

function deliver(creep, home) {
  if (creep.room.name !== home.name) return travel(creep, home.name);
  const target = creep.pos.findClosestByPath(FIND_MY_STRUCTURES, {
    filter: s => [STRUCTURE_SPAWN,STRUCTURE_EXTENSION,STRUCTURE_TOWER,STRUCTURE_STORAGE]
      .includes(s.structureType) && s.store.getFreeCapacity(RESOURCE_ENERGY) > 0
  }) || creep.pos.findClosestByPath(FIND_STRUCTURES, {
    filter: s => s.structureType === STRUCTURE_CONTAINER && s.store.getFreeCapacity(RESOURCE_ENERGY) > 0
  });
  if (target && act(creep, 'transfer', target, 1) === OK) {
    creep.memory.beforeTransfer = creep.store[RESOURCE_ENERGY];
  }
}

function settle(creep, task, room) {
  if (!room.controller.my) {
    task.paused = 'lost controller';
    return;
  }
  if (room.find(FIND_MY_SPAWNS).length) {
    task.finished = true;
    return;
  }
  const site = room.find(FIND_MY_CONSTRUCTION_SITES).find(s => s.structureType === STRUCTURE_SPAWN);
  if (!site) {
    const result = room.createConstructionSite(task.x, task.y, STRUCTURE_SPAWN);
    if (result !== OK) task.paused = 'spawn site error ' + result;
    return;
  }
  if (!creep.store[RESOURCE_ENERGY]) creep.memory.building = false;
  if (!creep.store.getFreeCapacity()) creep.memory.building = true;
  if (!creep.memory.building) {
    const source = creep.pos.findClosestByPath(FIND_SOURCES_ACTIVE);
    if (source) act(creep, 'harvest', source, 1);
  } else if (room.controller.ticksToDowngrade < 3000) {
    act(creep, 'upgradeController', room.controller, 3);
  } else {
    act(creep, 'build', site, 3);
  }
  // A spawn can take several lifetimes. Only hand off a surviving pioneer.
  if (creep.ticksToLive <= 2 && task.launches < 6) delete task.launched;
}

function run(creep) {
  if (creep.spawning) return;
  const m = creep.memory;
  const home = Game.rooms[m.home];
  if (!home || !home.controller || !home.controller.my) return;
  const task = order(home);
  const defending = m.job === 'guard' || m.job === 'backup';
  const slot = defending || m.job === 'survey' ? m.job : 'launched';
  if (!task || task.target !== m.target || task.mode !== m.mode ||
      task.finished || (task.paused && !(task.paused === 'outpost under attack' && defending) &&
        !(m.job === 'survey' && ['guard lost','worker lost'].includes(task.paused))) ||
      task[slot] !== m.departure) return recall(creep, home);
  if (home.find(FIND_HOSTILE_CREEPS).length || home.controller.ticksToDowngrade < 3000 ||
      home.energyAvailable < home.energyCapacityAvailable * 0.35) {
    task.paused = 'home emergency';
    return recall(creep, home);
  }
  if (m.via && creep.room.name === m.via) {
    const transit = observe(home, creep.room);
    if (transit.dangerous || transit.occupied) {
      task.paused = 'unsafe transit';
      return recall(creep, home);
    }
  }
  const room = Game.rooms[m.target];
  const report = room && observe(home, room);
  if (m.job === 'survey') {
    if (creep.room.name !== m.target) return travel(creep, m.target);
    if (!report.dangerous && !report.mine && !report.occupied && report.controller && report.sources.length) {
      task.recovered = Game.time;
      delete task.guard;
      delete task.launched;
      delete task.paused;
    } else task.paused = 'unsafe destination';
    delete task.survey;
    return recall(creep, home);
  }
  if (m.job === 'backup' && (!report || !report.dangerous)) return recall(creep,home);
  if (defending && report && !report.occupied && !report.mine && !report.fortified) {
    if (creep.room.name !== m.target) return travel(creep, m.target);
    const enemy = creep.pos.findClosestByRange(FIND_HOSTILE_CREEPS);
    if (!enemy && task.paused === 'outpost under attack') {
      delete task.paused;
      delete task.launched;
    }
    if (enemy) {
      if (creep.rangedAttack(enemy) === ERR_NOT_IN_RANGE) creep.moveTo(enemy, {range:3,maxRooms:1});
    } else {
      const source = creep.pos.findClosestByRange(FIND_SOURCES);
      if (source && !creep.pos.inRangeTo(source,3)) creep.moveTo(source,{range:3,maxRooms:1});
    }
    return;
  }
  if (m.job === 'miner' && (!room || !Object.values(Game.creeps).some(c =>
    c.memory.home === m.home && c.memory.job === 'guard' && c.memory.departure === task.guard &&
    c.room.name === m.target && c.ticksToLive > 50))) {
    delete task.launched;
    return recall(creep, home);
  }
  if (m.job === 'miner' && report && report.dangerous && !report.fortified) {
    task.paused = 'outpost under attack';
    return recall(creep, home);
  }
  if (report && (report.dangerous || report.occupied || (m.mode === 'mine' && report.mine))) {
    task.paused = 'unsafe destination';
    return recall(creep, home);
  }
  if (m.job === 'miner') {
    if (m.beforeTransfer !== undefined) {
      task.returned = (task.returned || 0) + Math.max(0, m.beforeTransfer - creep.store[RESOURCE_ENERGY]);
      delete m.beforeTransfer;
    }
    if (!creep.store[RESOURCE_ENERGY]) m.returning = false;
    if (!creep.store.getFreeCapacity() || creep.ticksToLive < 100) m.returning = true;
    if (m.returning) {
      if (!creep.store[RESOURCE_ENERGY]) {
        return recall(creep, home);
      }
      return deliver(creep, home);
    }
  }
  if (creep.room.name !== m.target) return travel(creep, m.target);
  if (m.job === 'scout') {
    home.memory.settlementCandidate = recommend(home);
    task.finished = true;
    return recall(creep, home);
  }
  if (!report.controller || !report.sources.length) {
    task.paused = 'invalid destination';
    return recall(creep, home);
  }
  if (m.job === 'miner') {
    const source = creep.pos.findClosestByPath(FIND_SOURCES_ACTIVE);
    if (source) act(creep, 'harvest', source, 1);
    else if (creep.store[RESOURCE_ENERGY]) m.returning = true;
  } else if (m.job === 'claimer') {
    if (report.mine) {
      delete task.launched;
      return recall(creep, home);
    }
    if (!validSite(task) || room.getTerrain().get(task.x, task.y) === TERRAIN_MASK_WALL ||
        room.lookForAt(LOOK_STRUCTURES, task.x, task.y).length ||
        room.lookForAt(LOOK_CONSTRUCTION_SITES, task.x, task.y).length ||
        room.find(FIND_SOURCES).concat(room.find(FIND_MINERALS), room.controller)
          .some(o => o.pos.inRangeTo(task.x, task.y, 1))) {
      task.paused = 'blocked spawn location';
      return recall(creep, home);
    }
    const result = act(creep, 'claimController', room.controller, 1);
    if (result !== OK && result !== ERR_NOT_IN_RANGE) task.paused = 'claim error ' + result;
  } else if (m.job === 'pioneer' && validSite(task)) {
    settle(creep, task, room);
  }
}

module.exports = { plan, run, observe, recommend };
