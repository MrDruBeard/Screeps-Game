'use strict';

// Spare capacity only. Construction, urgent maintenance, recovery and defense
// are resolved by the normal executors before they ask for a fallback job.
function surplus(room, tick) {
  const policy = room.memory.economicPolicy;
  const f = policy?.forecast;
  return room.name === 'W19N23' && room.controller?.my && room.controller.ticksToDowngrade >= 3000 &&
    room.energyAvailable === room.energyCapacityAvailable && room.energyAvailable > 0 &&
    policy?.state === 'surplus' && !policy.candidate && policy.lastEvaluationTick <= tick &&
    tick - policy.lastEvaluationTick <= 10 && f && f.reserve === 0 && !f.emergency &&
    !f.deliveryRisk && !f.miningRisk && !f.refillOverdue && f.rate > 0 &&
    f.accessible >= Math.max(1000, room.energyCapacityAvailable) &&
    room.memory.defensiveObjective?.tier !== 'emergency';
}

// Only used after essential assignments. Send a second worker to a distinct
// weak segment if the primary is covered. All actors debit one room ledger.
// Retain a valid weak-segment assignment between bounded reviews. Claims,
// emergency gates and target eligibility always override persistence.
function chooseReinforcement(creep, targets, tick) {
  const previous = targets.find(s => s.id === creep.memory.upkeepTarget);
  const reviewed = creep.memory.upkeepReview;
  if (previous && Number.isFinite(reviewed) && tick >= reviewed && tick - reviewed < 25) return previous;
  const target = targets.sort((a,b) => creep.pos.getRangeTo(a) - creep.pos.getRangeTo(b) ||
    a.hits - b.hits || a.id.localeCompare(b.id))[0];
  if (target) creep.memory.upkeepReview = tick;
  else { delete creep.memory.upkeepReview; delete creep.memory.upkeepTarget; }
  return target;
}

// Conservative first-stage gate: use the existing normal defense band,
// including capacity caps. Missing evidence never authorizes extra upgrading.
function upgradeEligible(room) {
  const normal = room.fortBands?.routine?.stop;
  const goal = room.controller?.level === 3 && Number.isFinite(normal) ? Math.min(normal, 25000) : normal;
  return Number.isFinite(goal) && goal > 0 && Array.isArray(room.fortDefenses) &&
    room.fortDefenses.length > 0 && room.memory.defensiveBudget?.enabled === true &&
    room.fortDefenses.every(s => Number.isFinite(s.hits) && Number.isFinite(s.hitsMax) &&
      s.hitsMax > 0 && s.hits >= Math.min(goal, s.hitsMax)) &&
    room.find(FIND_CONSTRUCTION_SITES).length === 0;
}

function assign(creep) {
  const room = creep.room;
  if (!surplus(room, Game.time) || !room.repairClaims || !Game.cpu ||
      Game.cpu.bucket < 2000 || Game.cpu.getUsed() > Game.cpu.limit * 0.65) return null;
  if (!room.spareWork) {
    if (room.find(FIND_HOSTILE_CREEPS).length) return null;
    const sites=room.find(FIND_CONSTRUCTION_SITES);
    const rush=room.controller.level===3 && room.memory.roadConstruction?.tick===Game.time;
    if (sites.some(s=>!rush || s.structureType!=='road'||room.fortRoads?.has(s.pos.y*50+s.pos.x))) return null;
    room.spareWork = {};
  }
  if (room.controller.level === 3) return { job: 'upgrade' }; // temporary owner-approved rush; shared controller budget applies
  const cost = Math.max(1, creep.getActiveBodyparts(WORK));
  if (room.fortRepair && room.fortCanSpend(cost) && Array.isArray(room.fortDefenses)) {
    const eligible = room.fortDefenses.filter(s => s.hits > 0 && s.hits < s.hitsMax &&
      s.id !== room.towerRampartRepair && !room.repairClaims.has(s.id));
    const floor = room.fortDefenses.reduce((n,s) => s.hits > 0 && s.hits < s.hitsMax ? Math.min(n,s.hits) : n, Infinity);
    const band = room.fortBands.emergency.start / 4;
    const targets = eligible.filter(s => s.hits < floor + band);
    const target = chooseReinforcement(creep, targets, Game.time);
    if (target) {
      room.repairClaims.set(target.id, creep.name);
      creep.memory.upkeepTarget = target.id;
      return { job: 'reinforce', target };
    }
  }
  // A spare worker can use excess energy once essential coverage is secure.
  if (!room.spareWork.upgrader && upgradeEligible(room) &&
      (!room.fortRepair || room.repairClaims.has(room.fortRepair.id) || !room.fortCanSpend(cost))) {
    room.spareWork.upgrader = creep.name;
    return { job: 'upgrade' };
  }
  return null;
}

module.exports = { assign, surplus, chooseReinforcement, upgradeEligible };
