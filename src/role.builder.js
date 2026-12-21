const utils = require('utils');
const activity = require('activity');
const collection = require('energyCollection');

function prioritySites(sites) {
  const containers = sites.filter(site => site.structureType === STRUCTURE_CONTAINER);
  if (containers.length) return containers;
  const capacity = sites.filter(site => site.structureType === 'tower' || site.structureType === 'spawn' ||
    site.structureType === 'extension' || site.structureType === 'storage');
  if (capacity.length) return capacity;
  const defenses = sites.filter(s => s.structureType === 'rampart' || s.structureType === 'constructedWall');
  if (defenses.length) return defenses;
  const roads = sites.filter(site => site.structureType === 'road');
  return roads.length ? roads : sites;
}

// Tick-local assignments avoid persistent reservations and allow large projects to share workers.
let assignmentTick = -1;
const assignments = new Map();
function chooseSite(creep, sites) {
  if (assignmentTick !== Game.time) { assignments.clear(); assignmentTick = Game.time; }
  const preferred = prioritySites(sites);
  const blocked = creep.memory.buildBlockedUntil > Game.time ? creep.memory.buildBlocked : null;
  // RCL4 consolidation: prioritize storage with up to three workers, retaining parallel capacity work.
  const storage=preferred.find(s=>s.structureType==='storage' && s.id!==blocked);
  const storageWorkers=creep.room?.name==='W19N23' && creep.room.controller?.level===4 ? 3 : 1;
  if(storage && (assignments.get(storage.id)||0)<storageWorkers) {
    const reachable=creep.pos.findClosestByPath([storage],{range:3});
    if(reachable) {
      assignments.set(storage.id,(assignments.get(storage.id)||0)+1);
      creep.memory.buildTarget=storage.id;
      creep.memory.buildReview=Game.time;
      return storage;
    }
  }
  const previous = preferred.find(s => s.id === creep.memory.buildTarget && s.id !== blocked);
  if (previous && Game.time - (creep.memory.buildReview || 0) < 25) {
    assignments.set(previous.id, (assignments.get(previous.id) || 0)+1);
    return previous;
  }
  const ranked = preferred.filter(s => s.id !== blocked).map(site => {
    const remaining = Math.max(0, (site.progressTotal || 0) - (site.progress || 0));
    const capacity = Math.max(1, Math.min(3, Math.ceil(remaining / 1000)));
    const assigned = assignments.get(site.id) || 0;
    const distance = creep.pos.getRangeTo(site);
    return {site, score: distance + assigned * 8 + (assigned >= capacity ? 100 : 0)};
  }).sort((a,b) => a.score-b.score || String(a.site.id).localeCompare(String(b.site.id)));
  const target = creep.pos.findClosestByPath(ranked.slice(0,1).map(r=>r.site), {range:3}) || creep.pos.findClosestByPath(ranked.map(r=>r.site), {range:3}) || creep.pos.findClosestByPath(sites.filter(s=>s.id!==blocked), {range:3});
  if (target) {
    assignments.set(target.id, (assignments.get(target.id) || 0)+1);
    creep.memory.buildTarget = target.id;
    creep.memory.buildReview = Game.time;
  } else {
    delete creep.memory.buildTarget;
    delete creep.memory.buildReview;
  }
  return target;
}

function maintain(creep, target, working) {
  creep.room.repairClaims?.set(target.id,creep.name);
  if (target !== creep.room.fortRepair) creep.memory.repairContainer = target.id;
  if (!working) {
    if (collection.collect(creep)) return;
    // A miner can occupy the target. Withdraw at range one, never displace it.
    if (!target.store || !target.store[RESOURCE_ENERGY]) return utils.getEnergy(creep);
    const result = creep.withdraw(target, RESOURCE_ENERGY);
    activity.recordResult(creep, 'withdraw', target, result, 'target_to_creep');
    if (result === ERR_NOT_IN_RANGE) {
      activity.travel(creep, target, 'withdraw');
      creep.moveTo(target, { range: 1 });
    }
    return;
  }
  const defensive = target === creep.room.fortRepair && typeof creep.room.fortCanSpend === 'function';
  const cost = defensive ? creep.room.fortCost(creep) : 0;
  if (defensive && (!cost || !creep.room.fortCanSpend(cost))) return;
  const result = creep.repair(target);
  if (defensive && result === OK) creep.room.fortSpend(cost);
  activity.recordResult(creep, 'repair', target, result, 'creep_to_target');
  if (result === ERR_NOT_IN_RANGE) {
    activity.travel(creep, target, 'repair');
    creep.moveTo(target, { range: 3 });
  }
}

function spareWork(creep, working) {
  if (creep.room.name !== 'W19N23') return false;
  let assignment;
  try { assignment = require('workforceJobs').assign(creep); }
  catch (_) { return false; }
  if (!assignment) return false;
  if (!working) {
    if (!collection.collect(creep)) utils.getEnergy(creep);
  } else if (assignment.job === 'upgrade') {
    utils.upgrade(creep);
  } else {
    const target = assignment.target;
    const cost = Math.min(creep.getActiveBodyparts(WORK), creep.store[RESOURCE_ENERGY],
      Math.ceil((target.hitsMax - target.hits) / REPAIR_POWER));
    if (!creep.room.fortCanSpend(cost)) return true;
    const result = creep.repair(target);
    if (result === OK) creep.room.fortSpend(cost);
    activity.recordResult(creep, 'repair', target, result, 'creep_to_target');
    if (result === ERR_NOT_IN_RANGE) {
      activity.travel(creep, target, 'repair');
      if (creep.moveTo(target, { range: 3 }) === -2) delete creep.memory.upkeepTarget;
    }
  }
  return true;
}

// Mandatory fortification access remains under its own recovery policy.
function constructionSites(creep,sites,working) {
  const room=creep.room;
  if(room.name!=='W19N23'||Game.shard?.name!=='shard3')return sites;
  const ledger=room.memory.roadConstruction;
  const other=sites.filter(s=>s.structureType!=='road'||room.fortRoads?.has(s.pos.y*50+s.pos.x));
  if(other.length || ledger?.tick!==Game.time || !ledger.balance || ledger.spent ||
     room.roadWorker || !require('workforceJobs').surplus(room,Game.time))return other;
  const core=room.memory.planner?.essentialRoadSites||{};
  const essential=sites.filter(s=>core[s.pos.x+':'+s.pos.y]);
  const allowed=(essential.length?essential:sites).filter(s=>!working||buildCost(creep,s)<=ledger.balance);
  if(allowed.length)room.roadWorker=creep.name;
  return allowed;
}
function buildCost(creep,site) {
  return Math.min(creep.getActiveBodyparts(WORK)*BUILD_POWER,creep.store[RESOURCE_ENERGY],site.progressTotal-site.progress);
}

module.exports = {
  prioritySites,
  chooseSite,
  run(creep, constructionOnly = false, wait = 'no-repair') {
    if (creep.spawning) return;
    const working = utils.updateWorking(creep);
    const sites = constructionSites(creep,creep.room.find(FIND_CONSTRUCTION_SITES),working);
    if (!sites.some(s=>s.id===creep.memory.buildTarget)) { delete creep.memory.buildTarget; delete creep.memory.buildReview; }
    if (constructionOnly && !sites.length) {
      if (spareWork(creep, working)) return;
      activity.record(creep, 'idle', null, null, wait);
      return;
    }
    const buildingContainer = sites.some(s => s.structureType === STRUCTURE_CONTAINER);
    const target = !buildingContainer && creep.memory &&
      utils.maintenanceTarget(creep.room, creep.memory.repairContainer);
    const covered = typeof Game !== 'undefined' && Object.values(Game.creeps || {}).some(c => c.memory && c.memory.role === 'repairer' && c.memory.home === creep.room.name && !c.spawning && c.ticksToLive > 0);
    const urgent = target && target.hits / target.hitsMax <= 0.10;
    const repair = creep.room.fortRepair;
    const managed = typeof creep.room.fortCanSpend === 'function';
    const fragile = repair && (managed ? creep.room.memory.defensiveObjective?.tier === 'emergency' : repair.hits < 7500);
    const affordable = !managed || (repair && creep.room.fortCanSpend(Math.max(1, creep.room.fortCost(creep))));
    if (!constructionOnly && target && !creep.room.repairClaims?.has(target.id) && (urgent || (!covered && !sites.length && !fragile))) {
      maintain(creep, target, working);
      return;
    }
    const towerAssigned = repair && creep.room.towerRampartRepair === repair.id;
    const nearby = repair && working && creep.pos.getRangeTo && creep.pos.getRangeTo(repair) <= 3;
    // A repairer elsewhere in the room does not cover an unclaimed objective.
    const assist = managed && repair && !sites.length && working && creep.room.fortCost(creep) > 0;
    const fallback = !managed && !covered && (repair?.structureType === 'rampart' ? nearby : !sites.length);
    if (!constructionOnly && repair && affordable && !towerAssigned &&
        !creep.room.repairClaims?.has(repair.id) && (fragile || (assist && creep.room.controller?.level !== 3) || fallback)) {
      maintain(creep, repair, working);
      return;
    }
    if (!buildingContainer && !target && creep.memory) delete creep.memory.repairContainer;
    if (!sites.length && spareWork(creep, working)) return;
    if (working) {
      // Source containers unlock stationary mining and efficient hauling; finish them first.
      const site = chooseSite(creep, sites);
      if (site) {
        const result = creep.build(site);
        if(site.structureType==='road' && creep.room.roadWorker===creep.name && creep.name && result===OK){
          const ledger=creep.room.memory.roadConstruction;
          ledger.spent=buildCost(creep,site);
          ledger.balance-=ledger.spent;
        }
        activity.recordResult(creep, 'build', site, result, 'creep_to_target');
        if (result === ERR_NOT_IN_RANGE) {
          activity.travel(creep, site, 'build');
          const move = creep.moveTo(site, { range: 3 });
          if (move === OK) require('infrastructureMaintenance').travelRepair(creep);
          if (move === -2) {
            creep.memory.buildBlocked = site.id;
            creep.memory.buildBlockedUntil = Game.time + 25;
            delete creep.memory.buildTarget;
          }
        }
      } else {
        if (creep.room.name !== 'W19N23' || creep.room.controller?.ticksToDowngrade < 3000) utils.upgrade(creep);
        else activity.record(creep, 'idle', null, null, 'no-eligible-job');
      }
    } else {
      if (!collection.collect(creep)) utils.getEnergy(creep);
    }
  },
};
