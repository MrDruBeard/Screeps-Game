const UPGRADE_ENERGY_SHARE = 0.10;
const SOURCE_ENERGY_CAPACITY = 3000;
const SOURCE_REGEN_TICKS = 300;
const E = RESOURCE_ENERGY;
const activity = require('activity');

function calculateBudget(room) {
  const sourceCount = room.find(FIND_SOURCES).length;
  const estimatedIncomePerTick = sourceCount * SOURCE_ENERGY_CAPACITY / SOURCE_REGEN_TICKS;
  return {
    sourceCount,
    estimatedIncomePerTick,
    budget: Math.floor(estimatedIncomePerTick * UPGRADE_ENERGY_SHARE),
  };
}

function stateFor(room) {
  const estimate = calculateBudget(room);
  let state = room.memory.controllerUpgradeBudget;
  if (!state || state.tick !== Game.time) {
    state = {
      tick: Game.time,
      sourceCount: estimate.sourceCount,
      estimatedIncomePerTick: estimate.estimatedIncomePerTick,
      budget: estimate.budget,
      spent: 0,
      share: UPGRADE_ENERGY_SHARE,
    };
    room.memory.controllerUpgradeBudget = state;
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
  if (state.spent + energyCost > state.budget) return false;

  const result = creep.upgradeController(controller);
  activity.recordResult(creep, 'upgrade', controller, result, 'creep_to_target');
  if (result === OK) state.spent += energyCost;
  else if (result === ERR_NOT_IN_RANGE) { activity.travel(creep, controller, 'upgrade'); creep.moveTo(controller); }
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
    share: UPGRADE_ENERGY_SHARE,
    budget,
    spent,
    remaining: Math.max(0, budget - spent),
  };
}

module.exports = {
  run,
  getSummary,
  constants: { UPGRADE_ENERGY_SHARE, SOURCE_ENERGY_CAPACITY, SOURCE_REGEN_TICKS },
};
