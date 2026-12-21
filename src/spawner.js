const utils = require('utils');
const diagnostics = require('diagnostics');
const repairer = require('role.repairer');
const forecast = require('economicForecast');

const UNIT_COST = 200; // WORK + CARRY + MOVE

function bodyCost(body) {
  return body.reduce((sum, part) => sum + BODYPART_COST[part], 0);
}
function bodyGeneralist(energy) {
  const units = Math.min(Math.floor(energy / UNIT_COST), 5);
  const body = [];
  for (let i = 0; i < units; i++) body.push(WORK, CARRY, MOVE);
  return body;
}
function bodyUpgrader(energy) {
  return energy >= UNIT_COST ? [WORK, CARRY, MOVE] : [];
}
function bodyBuilder(energy, maxWork = 5) {
  // Builders benefit from extra WORK; add balanced CARRY/MOVE support as energy allows.
  for (let work = maxWork; work >= 1; work--) {
    const support = Math.ceil(work / 2);
    const cost = work * BODYPART_COST[WORK] + support * BODYPART_COST[CARRY] + support * BODYPART_COST[MOVE];
    if (cost <= energy) {
      return [].concat(
        Array(work).fill(WORK),
        Array(support).fill(CARRY),
        Array(support).fill(MOVE)
      );
    }
  }
  return [];
}
function bodyMiner(energy) {
  const work = Math.min(5, Math.floor((energy - 50) / 100));
  if (work < 1) return [];
  const body = [];
  for (let i = 0; i < work; i++) body.push(WORK);
  body.push(MOVE);
  return body;
}
function bodyHauler(energy) {
  const pairs = Math.min(12, Math.floor(energy / 100));
  const body = [];
  for (let i = 0; i < pairs; i++) body.push(CARRY);
  for (let i = 0; i < pairs; i++) body.push(MOVE);
  return body;
}
function recordSpawnDecision(room, key, summary) {
  const previous = room.memory.spawnDecisionTrace || {};
  if (previous.key === key && Game.time - (previous.tick || 0) < 100) return;
  room.memory.spawnDecisionTrace = { key, tick: Game.time };
  diagnostics.record(room, 'spawn-decision', summary);
}

function creepsOf(room, role) {
  return _.filter(Game.creeps, c => c.memory.home === room.name && c.memory.role === role);
}
function alive(c) { return c.spawning || c.ticksToLive > 50; }
function hasContainer(source) {
  return source.pos.findInRange(FIND_STRUCTURES, 1, {
    filter: s => s.structureType === STRUCTURE_CONTAINER,
  }).length > 0;
}
function sourceDistance(room, spawn, source) {
  room.memory.dist = room.memory.dist || {};
  if (room.memory.dist[source.id] === undefined) {
    const res = PathFinder.search(spawn.pos, { pos: source.pos, range: 1 },
      { plainCost: 2, swampCost: 5, maxRooms: 1 });
    room.memory.dist[source.id] = res.incomplete ? 30 : res.path.length;
  }
  return room.memory.dist[source.id];
}
function builderCount(siteCount, sourceInfrastructureIncomplete) {
  if (siteCount <= 0) return 0;
  // Temporarily concentrate labour on the source containers that unlock mining/hauling.
  if (sourceInfrastructureIncomplete) return 4;
  return siteCount >= 5 ? 3 : 2;
}
function measuredWorkforceHeadroom(room, tick) {
  const p=room.memory.economicPolicy, f=p?.forecast;
  return p?.state==='surplus' && !p.candidate && Number.isFinite(p.lastEvaluationTick) &&
    tick>=p.lastEvaluationTick && tick-p.lastEvaluationTick<=10 &&
    f?.reserve===0 && !f.emergency && !f.deliveryRisk && !f.miningRisk &&
    !f.refillOverdue && f.rate>0 && f.accessible>=4000;
}
function workloadBuilderCount(sites, room) {
  const baseline = builderCount(sites.length, false);
  if (!baseline || !room.memory.economicPolicy ||
      room.memory.economicPolicy.state !== 'surplus' ||
      (!measuredWorkforceHeadroom(room, Game.time) && room.energyAvailable < room.energyCapacityAvailable * 0.8) ||
      !room.controller || room.controller.ticksToDowngrade < 3000) return baseline;
  const remaining = sites.reduce((sum, site) => sum +
    Math.max(0, (site.progressTotal || 0) - (site.progress || 0)), 0);
  return Math.max(baseline, Math.min(6, Math.ceil(remaining / 1000)));
}
function surplusWorkerTarget(room, tick) {
  const p = room.memory.economicPolicy, f = p?.forecast;
  if (room.name !== 'W19N23' || !room.controller?.my ||
      room.controller.ticksToDowngrade < 3000 || p?.state !== 'surplus' ||
      p.candidate || !Number.isFinite(p.lastEvaluationTick) || tick-p.lastEvaluationTick > 10 ||
      tick-p.lastEvaluationTick < 0 || !f || f.reserve !== 0 || f.emergency ||
      f.deliveryRisk || f.miningRisk || f.refillOverdue || !(f.rate > 0) ||
      room.energyAvailable < UNIT_COST ||
      !(f.accessible >= 4000)) return 0;
  return f.accessible >= 8000 ? 8 : 6;
}
function upgraderCount(sourceCount) { return Math.max(1, Math.min(2, sourceCount)); }

// P10 pilot. Only these two source IDs have measured full-body arrivals.
// A missed early window falls through to the usual 50-tick coverage rule.
const minerLead = {
  '5bbcabd39099fc012e634547': 80, // W19N23 (42,18)
  '5bbcabd39099fc012e634548': 60, // W19N23 (12,19)
};

function nextPlan(room, spawn, sources, containered, siteCount) {
  const available = Math.min(room.energyCapacityAvailable, room.energyAvailable || 0);
  if (!containered) {
    const wanted = [
      // One starter harvester per source is enough while builders establish source infrastructure.
      ['harvester', sources.length],
      ['builder', builderCount(siteCount, true)],
      ['upgrader', upgraderCount(sources.length)],
    ];
    for (const [role, count] of wanted) {
      if (creepsOf(room, role).filter(alive).length +
          (role === 'builder' ? creepsOf(room, 'worker').filter(alive).length : 0) < count) {
        const body = role === 'upgrader' ? bodyUpgrader(available) :
          role === 'builder' ? bodyBuilder(available) : bodyGeneralist(available);
        const reason = role === 'harvester'
          ? 'Source containers are incomplete; maintain starter harvesting coverage per source'
          : role === 'builder'
            ? 'Source infrastructure is incomplete; prioritize builders to establish mining positions'
            : 'Maintain starter controller-upgrade coverage while source infrastructure is established';
        return { role, body, memory: {}, reason };
      }
    }
    return null;
  }
  const miners = creepsOf(room, 'miner').filter(alive);
  for (const source of sources) {
    if (!miners.some(m => m.memory.sourceId === source.id)) {
      return { role: 'miner', body: bodyMiner(available), memory: { sourceId: source.id },
        reason: 'Source ' + source.id + ' has no active assigned miner' };
    }
  }
  const needCarry = sources.reduce((sum, s) => sum + Math.ceil(sourceDistance(room, spawn, s) * 0.4) + 1, 0);
  const haveCarry = creepsOf(room, 'hauler').filter(alive)
    .reduce((sum, h) => sum + h.body.filter(p => p.type === CARRY).length, 0);
  if (haveCarry < needCarry) return { role: 'hauler', body: bodyHauler(available), memory: {},
    reason: 'Active hauler CARRY capacity ' + haveCarry + ' is below distance-based need ' + needCarry };
  // The road ledger admits one worker. A queue of roads must not multiply
  // growth demand or compete with RCL4 progression.
  const scoped=room.name==='W19N23' && Game.shard?.name==='shard3' && room.memory.roadConstruction;
  const jobs=typeof room.find==='function'?room.find(FIND_CONSTRUCTION_SITES):[];
  const infrastructure=scoped?jobs.filter(s=>s.structureType!=='road'||room.fortRoads?.has(s.pos.y*50+s.pos.x)):jobs;
  const roadWorker=scoped && scoped.tick===Game.time && scoped.balance && jobs.length>infrastructure.length?1:0;
  const builderBaseline = scoped?Math.max(roadWorker,builderCount(infrastructure.length)):builderCount(siteCount);
  const repairCoverage = creepsOf(room, 'repairer').filter(alive).length >= 2;
  const builderTarget = repairCoverage && typeof room.find === 'function' ? Math.max(roadWorker,workloadBuilderCount(infrastructure, room)) : builderBaseline;
  const builders = creepsOf(room, 'builder').filter(alive).length + creepsOf(room, 'worker').filter(alive).length;
  if (builders < builderTarget) {
    const budget = available;
    return { role: room.name === 'W19N23' ? 'worker' : 'builder', body: bodyBuilder(budget), memory: {},
      reason: 'Construction workload has ' + siteCount + ' site(s); builder coverage is below target' };
  }
  if (creepsOf(room, 'upgrader').filter(alive).length < (room.name === 'W19N23' ? 1 : upgraderCount(sources.length))) {
    return { role: 'upgrader', body: room.name === 'W19N23' ? bodyBuilder(available, room.controller?.level === 3 && room.memory.economicPolicy?.state === 'surplus' ? 5 : room.controller?.ticksToDowngrade < 3000 ? 5 : 1) : bodyUpgrader(available), memory: {},
      reason: 'Active upgrader count is below the source-count baseline' };
  }
  if (room.name === 'W19N23' && available >= 550 && available === room.energyCapacityAvailable &&
      creepsOf(room, 'defender').some(alive)) {
    let due = null;
    for (const source of sources) {
      const lead = minerLead[source.id];
      if (!lead) continue;
      // Include spawning successors and those already travelling to the slot.
      const assigned = miners.filter(m => m.memory.sourceId === source.id);
      if (assigned.length !== 1 || assigned[0].spawning) continue;
      const ttl = assigned[0].ticksToLive;
      if (ttl <= lead && (!due || ttl < due.ttl)) due = { id: source.id, ttl, lead };
    }
    if (due) return { role: 'miner', earlyReplacement: true, body: bodyMiner(available), memory: { sourceId: due.id },
      reason: 'Early miner replacement for ' + due.id + ' at ' + due.ttl +
        ' ticks remaining (window ' + due.lead + ', full energy and staffed)' };
  }
  const target = surplusWorkerTarget(room, Game.time);
  if (builders < target && creepsOf(room, 'defender').some(alive) && Game.cpu?.bucket >= 5000 && Game.cpu.getUsed() < Game.cpu.limit * 0.65) {
    return { role: 'worker', body: bodyBuilder(available), memory: {}, reason: 'Measured surplus supports expanded general workforce' };
  }
  return null;
}
// Side channel only. Reuse economy samples. Also measure affordable core proposals between samples.
// Called only after busy, hostile and emergency recovery paths have returned.
function observeDemand(room, sources, plan) {
  const economy = room.memory.economy;
  if (!Game.cpu || !economy) return;
  const sampled = economy.lastSampleTick === Game.time;
  if (!sampled && (!(plan?.role === 'miner' || plan?.role === 'hauler') ||
      !plan.body.length || bodyCost(plan.body) > room.energyAvailable)) return;
  const previous = room.memory.demandShadow;
  if (Array.isArray(previous) && previous[previous.length - 1]?.tick === Game.time) return;
  const cpu = Game.cpu;
  if (!(cpu.bucket >= 2000 && cpu.limit > 0)) return;
  const start = cpu.getUsed();
  if (!(start <= cpu.limit * 0.65)) return;
  const sample = economy.samples?.[economy.samples.length - 1];
  const demand = sampled && sample?.tick === Game.time ? sample.workforceDemand :
    require('workforceDemand').getSummary(room);
  if (!demand) return;
  const result = require('roomDemand').assessPlan(room.name, sources.map(s => s.id), demand, plan);
  const rows = Array.isArray(previous) ? previous.slice(-11) : [];
  rows.push({ tick: Game.time, ...result, cpu: Math.max(0, cpu.getUsed() - start) });
  room.memory.demandShadow = rows;
}

function availableRepairBudget(room) { return room.energyAvailable-forecast.assess(room).reserve; }
function bodyDefender(energy) {
  // Ranged units can engage without standing directly beside the hostile.
  const pairs = Math.min(4, Math.floor((energy - BODYPART_COST[TOUGH]) / 200));
  if (pairs < 1) return [];
  const body = [TOUGH];
  for (let i = 0; i < pairs; i++) body.push(RANGED_ATTACK, MOVE);
  return body;
}

function simulateSafeMode(room, hostiles) {
  const controller = room.controller;
  if (!controller || controller.safeMode || !(controller.safeModeAvailable > 0)) return false;
  const protectedTypes = ['spawn', 'extension', 'tower', 'storage', 'terminal'];
  const protectedStructures = room.find(FIND_MY_STRUCTURES)
    .filter(structure => protectedTypes.includes(structure.structureType));
  const threat = hostiles.some(hostile => protectedStructures.some(structure =>
    hostile.pos.inRangeTo(structure.pos, 5)));
  return threat;
}

// Measure room energy on the ticks following an accepted spawn intent.
// Keep only one active observation. Another purchase ends the comparison.
function startRefill(room, role, cost) {
  const rows = Array.isArray(room.memory.spawnRefills) ? room.memory.spawnRefills : [];
  const previous = rows[rows.length - 1];
  if (previous && previous.status === 'tracking') previous.status = 'overlap';
  rows.push({
    tick: Game.time, lastTick: Game.time, role, cost, before: room.energyAvailable,
    capacity: room.energyCapacityAvailable, reserveTicks: null, fullTicks: null, status: 'tracking',
  });
  if (rows.length > 12) rows.splice(0, rows.length - 12);
  room.memory.spawnRefills = rows;
}

// An accepted spawn intent is not an active creep. Check the deterministic
// name against the live roster even if the pool already refilled or a spawn is busy.
function observeActivation(room) {
  const rows = room.memory.spawnRefills;
  if (!Array.isArray(rows)) return;
  for (let i = rows.length - 1; i >= Math.max(0, rows.length - 12); i--) {
    const row = rows[i];
    if (!row || row.activeAfter !== undefined || !Number.isInteger(row.tick) ||
        (row.role !== 'miner' && row.role !== 'hauler')) continue;
    const elapsed = Game.time - row.tick;
    if (elapsed < 1 || elapsed > 500) continue;
    const creep = Game.creeps[row.role + '_' + row.tick];
    if (!creep || creep.spawning || creep.memory?.home !== room.name || creep.memory.role !== row.role) continue;
    row.activeAfter = elapsed;
  }
}

function observeRefill(room) {
  const rows = room.memory.spawnRefills;
  if (!Array.isArray(rows)) return;
  const row = rows[rows.length - 1];
  if (!row || row.status !== 'tracking' || row.lastTick === Game.time) return;
  if (row.lastTick !== Game.time - 1 || !Number.isInteger(row.tick) || row.tick >= Game.time) {
    row.status = 'gap';
    return;
  }
  if (!(row.capacity > 0) || room.energyCapacityAvailable !== row.capacity ||
      !Number.isFinite(room.energyAvailable)) {
    row.status = 'invalidated';
    return;
  }
  const elapsed = Game.time - row.tick;
  row.lastTick = Game.time;
  if (row.reserveTicks === null && room.energyAvailable >= Math.ceil(row.capacity * 0.8)) {
    row.reserveTicks = elapsed;
  }
  if (room.energyAvailable >= row.capacity) {
    row.fullTicks = elapsed;
    row.status = 'full';
  } else if (elapsed >= 500) {
    row.status = 'timeout';
  }
}

function trySpawn(room, spawn, plan) {
  if (!plan) return false;
  if (plan.body.length === 0) {
    recordSpawnDecision(room, 'empty-body:' + plan.role,
      'Spawn plan for ' + plan.role + ' deferred: no useful body is affordable at the current energy level. ' +
      (plan.reason || 'Role demand remains under review') + '.');
    return false;
  }
  const cost = bodyCost(plan.body);
  if (room.energyAvailable < cost) {
    recordSpawnDecision(room, 'energy:' + plan.role + ':' + cost,
      'Spawn plan for ' + plan.role + ' deferred: body cost ' + cost +
      ', room energy ' + room.energyAvailable + '. ' + (plan.reason || 'Role demand remains under review') + '.');
    return false;
  }
  const name = plan.role + '_' + Game.time;
  const memory = Object.assign({ role: plan.role, home: room.name }, plan.memory);
  const result = spawn.spawnCreep(plan.body, name, { memory });
  if (result === OK) {
    startRefill(room, plan.role, cost);
    diagnostics.record(room, 'spawn', 'Spawned ' + plan.role + ' (' + plan.body.length + ' parts, ' + cost + ' energy). ' +
      (plan.reason || 'Selected by current role-demand priority') + '.');
    console.log('Spawning', name, '(' + plan.body.length + ' parts)');
  } else {
    recordSpawnDecision(room, 'spawn-error:' + plan.role + ':' + result,
      'Spawn request for ' + plan.role + ' was rejected by Screeps with result ' + result + '. ' +
      (plan.reason || 'Selected by current role-demand priority') + '.');
  }
  return result === OK;
}

module.exports = {
  run(room, expedition) {
    observeRefill(room);
    try { observeActivation(room); } catch (_) { /* Optional telemetry must never stop spawning. */ }
    const hostiles = room.find(FIND_HOSTILE_CREEPS);
    const spawns = room.find(FIND_MY_SPAWNS);
    const spawn = spawns.find(s => !s.spawning);
    if (!spawn) {
      recordSpawnDecision(room, spawns.length ? 'spawn-busy' : 'no-spawn',
        spawns.length ? 'Spawn decision deferred: all owned spawns are currently busy.'
          : 'Spawn decision deferred: no owned spawn is available in this room.');
      return;
    }
    if (hostiles.length > 0) {
      const defenders = creepsOf(room, 'defender').filter(alive);
      if (defenders.length === 0) {
        const body = bodyDefender(room.energyAvailable);
        if (body.length > 0) trySpawn(room, spawn, { role: 'defender', body, memory: {},
          reason: 'Hostiles are present and no active defender covers the room' });
        else recordSpawnDecision(room, 'defender-energy',
          'Hostiles are present, but the current room energy cannot afford a defender body.');
      } else {
        recordSpawnDecision(room, 'defender-present',
          'Hostiles are present; existing active defender coverage is retained and no additional defender is requested.');
      }
      return;
    }

    const sources = room.find(FIND_SOURCES);
    const siteCount = room.find(FIND_CONSTRUCTION_SITES).length;
    const containered = sources.length > 0 && sources.every(hasContainer);
    const harvesters = creepsOf(room, 'harvester').filter(alive).length;
    const haulers = creepsOf(room, 'hauler').filter(alive).length;
    const stalled = containered ? harvesters + haulers === 0 : harvesters === 0;
    if (stalled) {
      const recovered = trySpawn(room, spawn, {
        role: 'harvester', body: bodyGeneralist(room.energyAvailable), memory: {},
        reason: 'No effective harvesting/hauling workforce remains; restore emergency energy production',
      });
      if (recovered) diagnostics.record(room, 'recovery', 'Emergency harvester spawned because energy delivery workforce was absent');
      return;
    }
    const plan = nextPlan(room, spawn, sources, containered, siteCount);
    if (containered) {
      try { observeDemand(room, sources, plan); }
      catch (_) {
        if (room.memory.economy?.lastSampleTick === Game.time) console.log('Demand observation unavailable');
      }
    }
    if (plan) {
      if (containered && ['worker','builder','upgrader'].includes(plan.role) &&
          room.controller && room.controller.ticksToDowngrade >= 3000 &&
          bodyCost(plan.body) > room.energyAvailable - forecast.assess(room).reserve) {
        recordSpawnDecision(room, 'replacement-reserve', 'Optional spawn deferred to protect essential workforce replacement energy.');
        return;
      }
      trySpawn(room, spawn, plan);
      return;
    }
    // Keep one inexpensive ranged guard in reserve once essential economy roles
    // are staffed. It waits near the spawn and only engages detected hostiles.
    const defenders = creepsOf(room, 'defender').filter(alive);
    if (defenders.length < 1) {
      const body = bodyDefender(room.energyAvailable);
      trySpawn(room, spawn, { role: 'defender', body, memory: {},
        reason: 'Essential role targets are met; maintain one low-cost ranged reserve defender' });
    } else if (containered && room.energyAvailable >= UNIT_COST &&
        room.controller && room.controller.ticksToDowngrade >= 3000 &&
        creepsOf(room, 'repairer').filter(alive).length < 2 &&
        (room.name !== 'W19N23' || creepsOf(room, 'worker').filter(alive).length < 2)) {
      const budget=Math.min(600,availableRepairBudget(room));
      if(budget>=UNIT_COST) trySpawn(room,spawn,{role:'repairer',body:bodyGeneralist(budget),memory:{},
        reason:'Maintain two permanent repairers'});
    } else {
      const mission = expedition && containered && expedition.plan(room);
      if (mission) {
        if (trySpawn(room, spawn, mission)) {
          const task = room.memory.expedition;
          const job = mission.memory.job;
          if (['guard','backup','survey'].includes(job)) task[job] = Game.time;
          else task.launched = Game.time;
          task.launches = (task.launches || 0) + 1;
        }
        return;
      }
      if (containered && room.name === 'W19N23' && !room.memory.expedition) {
        let patrol;
        try { patrol = require('scoutPatrol').plan(room); }
        catch (_) { patrol = null; }
        if (patrol) {
          if (trySpawn(room, spawn, patrol)) {
            const attempts = room.memory.scoutAttempts || (room.memory.scoutAttempts = {});
            attempts[patrol.memory.target] = Game.time;
          }
          return;
        }
      }
      recordSpawnDecision(room, 'no-plan',
        'No spawn request: core role targets and reserve defender coverage are currently satisfied.');
    }
  },
  simulateSafeMode,
  nextPlan,
  bodyDefender,
  bodyUpgrader,
  bodyBuilder,
  builderCount,
  workloadBuilderCount,
  surplusWorkerTarget,
  upgraderCount,
};
