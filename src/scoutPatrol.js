'use strict';

// Owner scope: peaceful, unarmed, one adjacent room per trip. Never mutate
// the manual expedition order, enter a third room or follow an enemy.
const HOME = 'W19N23';
const TARGETS = ['W18N23', 'W20N23'];
const FRESH = 1500;
const BACKOFF = 3000;
const TRAVEL_LIMIT = 150;

function select(exits, intel, attempts, tick) {
  return TARGETS.filter(name => {
    if (!exits.includes(name)) return false;
    const report = intel[name];
    if (report?.occupied || report?.fortified || report?.mine) return false;
    if (report && (!Number.isInteger(report.tick) || tick - report.tick < FRESH)) return false;
    if (report?.lastDanger != null && tick - report.lastDanger < BACKOFF) return false;
    if (report?.dangerous && tick - report.tick < BACKOFF) return false;
    // A missing return or lost scout must not cause immediate repeat launches.
    const last = attempts[name];
    return last == null || tick - last >= (report && report.tick >= last ? FRESH : BACKOFF);
  }).sort((a,b) => (attempts[a] ?? -1) - (attempts[b] ?? -1))[0] || null;
}

function plan(home) {
  if (Game.shard?.name !== 'shard3' || home.name !== HOME || !home.controller?.my ||
      home.memory.scoutingPaused || home.memory.expedition || home.controller.ticksToDowngrade < 3000 ||
      home.energyAvailable !== home.energyCapacityAvailable || home.energyAvailable - 50 < home.energyCapacityAvailable * 0.35 ||
      Game.cpu.bucket < 2000 || home.memory.defensiveObjective?.tier === 'emergency' ||
      home.find(FIND_HOSTILE_CREEPS).length) return null;
  const policy = home.memory.economicPolicy, f = policy?.forecast;
  if (policy?.state !== 'surplus' || policy.candidate || !f || f.emergency || f.reserve ||
      f.deliveryRisk || f.miningRisk || f.refillOverdue || !(Game.time - policy.lastEvaluationTick <= 10)) return null;
  const crew = Object.values(Game.creeps).filter(c => c.memory.home === HOME);
  if (crew.some(c => c.memory.role === 'scout' || c.memory.role === 'expedition' ||
      (['miner','hauler','repairer','defender'].includes(c.memory.role) && (c.spawning || !(c.ticksToLive > 150))))) return null;
  const staffed = role => crew.filter(c => c.memory.role === role && c.room?.name === HOME).length;
  if (staffed('miner') < home.find(FIND_SOURCES).length || !staffed('hauler') ||
      staffed('repairer') < 2 || !staffed('defender')) return null;
  const exits = Object.values(Game.map.describeExits(HOME) || {});
  const target = select(exits.filter(name => !Game.rooms[name]), home.memory.neighbors || {},
    home.memory.scoutAttempts || {}, Game.time);
  return target ? {role:'scout', body:[MOVE], memory:{target, departure:Game.time},
    reason:'Peaceful one-room survey of ' + target} : null;
}

function run(creep, observe) {
  if (creep.spawning) return;
  const home = Game.rooms[HOME], m = creep.memory;
  if (!home?.controller?.my || m.home !== HOME || !TARGETS.includes(m.target)) return;
  if (creep.room.name === m.target && !m.returning) {
    observe(home, creep.room);
    m.returning = true;
  }
  if (home.memory.scoutingPaused || home.memory.expedition || home.find(FIND_HOSTILE_CREEPS).length ||
      home.controller.ticksToDowngrade < 3000 || home.energyAvailable < home.energyCapacityAvailable * 0.35 ||
      Game.time - m.departure > TRAVEL_LIMIT || creep.room.name !== HOME) m.returning = true;
  if (m.returning && creep.room.name === HOME) {
    const spawn = home.find(FIND_MY_SPAWNS)[0];
    if (spawn && spawn.recycleCreep(creep) === ERR_NOT_IN_RANGE) creep.moveTo(spawn, {maxRooms:1});
    return;
  }
  const destination = m.returning ? HOME : m.target;
  const result = creep.moveTo(new RoomPosition(25,25,destination), {
    range:20,maxRooms:2,reusePath:5,
    costCallback: name => {
      if (name !== HOME && name !== m.target) return false;
    },
  });
  if (result === ERR_NO_PATH) m.returning = true;
}

module.exports = { select, plan, run };
