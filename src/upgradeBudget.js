const utils = require('utils');
const UPGRADE_BASE_SHARE = 0.10;
const UPGRADE_SURPLUS_SHARE = 0.10;
const UPGRADE_SATURATED_SHARE = 0.10;
const UPGRADE_EMERGENCY_SHARE = 0.05;
const SPAWN_RESERVE_RATIO = 0.35;
const SURPLUS_CONTAINER_RATIO = 0.65;
const SECONDARY_SURPLUS_CONTAINER_RATIO = 0.40;
const SURPLUS_DROPPED_ENERGY = 500;
const SATURATED_FREE_CAPACITY_RATIO = 0.10;
const SATURATED_FREE_CAPACITY_FLOOR = 100;
const SOURCE_ENERGY_CAPACITY = 3000;
const SOURCE_REGEN_TICKS = 300;
const E = RESOURCE_ENERGY;
const activity = require('activity');
const diagnostics = require('diagnostics');

function energyCapacity(store) {
  return store && typeof store.getCapacity === 'function' ? (store.getCapacity(E) || 0) : 0;
}

function freeEnergy(store) {
  return store && typeof store.getFreeCapacity === 'function' ? (store.getFreeCapacity(E) || 0) : 0;
}

function sourceEnergyState(room) {
  const containers = utils.sourceContainers(room);
  const stored = containers.reduce((sum, container) => sum + (container.store[E] || 0), 0);
  const capacity = containers.reduce((sum, container) => sum + energyCapacity(container.store), 0);
  const dropped = room.find(FIND_DROPPED_RESOURCES)
    .filter(resource => resource.resourceType === E)
    .reduce((sum, resource) => sum + resource.amount, 0);
  return {
    sourceContainerEnergy: stored,
    sourceContainerCapacity: capacity,
    sourceContainerRatio: capacity > 0 ? stored / capacity : 0,
    droppedEnergy: dropped,
  };
}

function deliveryCapacity(room) {
  const categories = [STRUCTURE_SPAWN, STRUCTURE_EXTENSION, STRUCTURE_TOWER, STRUCTURE_STORAGE];
  const structures = room.find(FIND_MY_STRUCTURES).filter(structure =>
    categories.includes(structure.structureType) && structure.store
  );
  const controllerContainer = utils.controllerContainer(room);
  if (controllerContainer && controllerContainer.store) structures.push(controllerContainer);
  return structures.reduce((result, structure) => {
    result.free += freeEnergy(structure.store);
    result.capacity += energyCapacity(structure.store);
    return result;
  }, { free: 0, capacity: 0 });
}

function calculateBudget(room) {
  const sourceCount = room.find(FIND_SOURCES).length;
  const estimatedIncomePerTick = sourceCount * SOURCE_ENERGY_CAPACITY / SOURCE_REGEN_TICKS;
  const reserveRatio = room.energyCapacityAvailable > 0
    ? room.energyAvailable / room.energyCapacityAvailable
    : 0;
  const policy=room.memory.economicPolicy;
  const forecast=policy?.forecast;
  const fresh=Number.isFinite(policy?.lastEvaluationTick)&&Game.time>=policy.lastEvaluationTick&&Game.time-policy.lastEvaluationTick<=10&&
    forecast&&Number.isFinite(forecast.reserve)&&Number.isFinite(forecast.rate)&&forecast.rate>0&&Number.isFinite(forecast.accessible);
  const protectedReserve=fresh
    ? !!(forecast.emergency||forecast.deliveryRisk||forecast.miningRisk||forecast.refillOverdue||forecast.reserve>room.energyAvailable)
    : reserveRatio<SPAWN_RESERVE_RATIO;
  const supply = sourceEnergyState(room);
  const delivery = deliveryCapacity(room);
  const saturatedThreshold = Math.max(
    SATURATED_FREE_CAPACITY_FLOOR,
    delivery.capacity * SATURATED_FREE_CAPACITY_RATIO
  );
  const surplus = supply.sourceContainerRatio >= SURPLUS_CONTAINER_RATIO ||
    (supply.sourceContainerRatio >= SECONDARY_SURPLUS_CONTAINER_RATIO &&
      supply.droppedEnergy >= SURPLUS_DROPPED_ENERGY);
  const saturated = delivery.capacity > 0 && delivery.free <= saturatedThreshold;

  let share = UPGRADE_BASE_SHARE;
  let reason = 'balanced';
  if (room.controller && room.controller.ticksToDowngrade < 3000) {
    share = 0.40;
    reason = 'controller-downgrade-protection';
  } else if (protectedReserve) {
    share = UPGRADE_EMERGENCY_SHARE;
    reason = 'spawn-reserve-constrained';
  } else if (surplus && saturated) {
    share = UPGRADE_SATURATED_SHARE;
    reason = 'surplus-and-delivery-saturated';
  } else if (surplus) {
    share = UPGRADE_SURPLUS_SHARE;
    reason = 'surplus-with-delivery-capacity';
  }

  if (room.name === 'W19N23' && room.controller?.my && room.controller.ticksToDowngrade >= 3000 &&
      !protectedReserve && surplus) {
    if (room.controller.level === 3) {
      share = 0.40; reason = 'rcl4-progression';
      const p=room.memory.economicPolicy,f=p?.forecast;
      const healthy=p?.state==='surplus'&&!p.candidate&&Number.isFinite(p.lastEvaluationTick)&&
        Game.time>=p.lastEvaluationTick&&Game.time-p.lastEvaluationTick<=10&&f&&f.reserve===0&&
        !f.emergency&&!f.deliveryRisk&&!f.miningRisk&&!f.refillOverdue&&
        (fresh ? !protectedReserve : room.energyAvailable===room.energyCapacityAvailable);
      if(healthy) share=supply.droppedEnergy>=4000?0.8:0.6;
    }
    else if (room.controller.level === 4) {
      share = 0.05; reason = 'defensive-development';
      const constructionPending=room.find(FIND_CONSTRUCTION_SITES).some(site=>site.progressTotal>site.progress);
      if(fresh && policy.state==='surplus' && !policy.candidate && forecast.reserve===0 &&
         forecast.accessible>=4000 && !constructionPending && saturated &&
         room.memory.defensiveObjective?.tier!=='emergency') {
        share=UPGRADE_BASE_SHARE; reason='rcl4-idle-surplus';
      }
    }
  }

  // Reserve part of the surplus upgrade allowance for active construction.
  // Never reduce the existing baseline or emergency allowance.
  if (share > UPGRADE_BASE_SHARE && reason !== 'rcl4-progression' && room.controller &&
      room.controller.ticksToDowngrade >= 3000 &&
      room.find(FIND_CONSTRUCTION_SITES).some(site =>
        site.progressTotal > site.progress)) {
    share = Math.max(UPGRADE_BASE_SHARE, share / 2);
    reason += '-construction-reserve';
  }

  return {
    sourceCount,
    estimatedIncomePerTick,
    budget: Math.floor(estimatedIncomePerTick * share),
    share,
    reason,
    reserveRatio,
    ...supply,
    deliveryFreeCapacity: delivery.free,
    deliveryCapacity: delivery.capacity,
  };
}

function stateFor(room) {
  const estimate = calculateBudget(room);
  const previous = room.memory.controllerUpgradeBudget;
  let state = previous;
  if (!state || state.tick !== Game.time) {
    state = {
      tick: Game.time,
      sourceCount: estimate.sourceCount,
      estimatedIncomePerTick: estimate.estimatedIncomePerTick,
      budget: estimate.budget,
      spent: 0,
      credit: ['rcl4-progression','defensive-development','rcl4-idle-surplus'].includes(estimate.reason)
        ? Math.min(Math.max(5,estimate.budget+4),estimate.budget+
          (previous?.tick===Game.time-1&&previous.reason===estimate.reason&&previous.budget===estimate.budget
            ? Math.max(0,(previous.credit??previous.budget)-previous.spent):0))
        : estimate.budget,
      share: estimate.share,
      reason: estimate.reason,
      reserveRatio: estimate.reserveRatio,
      sourceContainerRatio: estimate.sourceContainerRatio,
      droppedEnergy: estimate.droppedEnergy,
      deliveryFreeCapacity: estimate.deliveryFreeCapacity,
      deliveryCapacity: estimate.deliveryCapacity,
    };
    room.memory.controllerUpgradeBudget = state;
    if (!previous || previous.reason !== state.reason || previous.share !== state.share ||
        previous.budget !== state.budget) {
      diagnostics.record(room, 'upgrade-budget',
        'Controller upgrade budget set to ' + state.budget + '/' +
        state.estimatedIncomePerTick + ' energy/tick (' + Math.round(state.share * 100) +
        '%): ' + state.reason + '; spawn reserve ' + Math.round(state.reserveRatio * 100) +
        '%; source-container fill ' + Math.round(state.sourceContainerRatio * 100) +
        '%; dropped energy ' + state.droppedEnergy + '; delivery free capacity ' +
        state.deliveryFreeCapacity + '/' + state.deliveryCapacity + '.');
    }
  }
  return state;
}

function run(creep) {
  const room = creep.room;
  const controller = room.controller;
  if (!controller) return false;

  const workParts = creep.body.filter(part => part.type === WORK && part.hits !== 0).length;
  const carriedEnergy = creep.store[E] || 0;
  const energyCost = Math.min(workParts, carriedEnergy);
  if (energyCost <= 0) return false;

  const state = stateFor(room);
  // One designated helper, only from a saturated surplus. Do not consume
  // the regular upgraders' allowance or credit failed and travel intents.
  const helper = creep.name && room.spareWork?.upgrader === creep.name;
  if (helper && (state.reason !== 'surplus-and-delivery-saturated' || state.helperSpent)) {
    activity.record(creep, 'idle', null, null, 'upgrade-budget');
    return false;
  }
  const allowance = helper ? energyCost : 0;
  if (state.spent + energyCost > (state.credit??state.budget) + allowance) {
    if (['worker','builder','repairer'].includes(creep.memory?.role))
      activity.record(creep, 'idle', null, null, 'upgrade-budget');
    return false;
  }

  const result = creep.upgradeController(controller);
  activity.recordResult(creep, 'upgrade', controller, result, 'creep_to_target');
  if (result === OK) {
    if (helper) {
      state.helperSpent = energyCost;
      state.budget += energyCost;
      state.credit += energyCost;
    }
    state.spent += energyCost;
  }
  else if (result === ERR_NOT_IN_RANGE) { activity.travel(creep, controller, 'upgrade'); creep.moveTo(controller); if (creep.memory?.role === 'worker' || creep.memory?.role === 'builder') require('infrastructureMaintenance').travelRepair(creep); }
  return result === OK;
}

function getSummary(room) {
  const estimate = calculateBudget(room);
  const state = room.memory.controllerUpgradeBudget;
  const recent = state && Game.time - state.tick <= 1;
  const budget = recent ? state.budget : estimate.budget;
  const spent = recent ? state.spent : 0;
  return {
    tick: recent ? state.tick : Game.time,
    sourceCount: estimate.sourceCount,
    estimatedIncomePerTick: estimate.estimatedIncomePerTick,
    share: recent ? state.share : estimate.share,
    reason: recent ? state.reason : estimate.reason,
    budget,
    spent,
    credit: recent ? state.credit??budget : budget,
    remaining: Math.max(0, (recent ? state.credit??budget : budget) - spent),
    reserveRatio: recent ? state.reserveRatio : estimate.reserveRatio,
    sourceContainerRatio: recent ? state.sourceContainerRatio : estimate.sourceContainerRatio,
    droppedEnergy: recent ? state.droppedEnergy : estimate.droppedEnergy,
    deliveryFreeCapacity: recent ? state.deliveryFreeCapacity : estimate.deliveryFreeCapacity,
    deliveryCapacity: recent ? state.deliveryCapacity : estimate.deliveryCapacity,
  };
}

module.exports = {
  run,
  getSummary,
  calculateBudget,
  constants: {
    UPGRADE_BASE_SHARE,
    UPGRADE_SURPLUS_SHARE,
    UPGRADE_SATURATED_SHARE,
    UPGRADE_EMERGENCY_SHARE,
    SPAWN_RESERVE_RATIO,
    SURPLUS_CONTAINER_RATIO,
    SECONDARY_SURPLUS_CONTAINER_RATIO,
    SURPLUS_DROPPED_ENERGY,
    SATURATED_FREE_CAPACITY_RATIO,
    SATURATED_FREE_CAPACITY_FLOOR,
    SOURCE_ENERGY_CAPACITY,
    SOURCE_REGEN_TICKS,
  },
};
