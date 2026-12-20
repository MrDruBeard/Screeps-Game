const diagnostics = require('diagnostics');
const EVALUATION_INTERVAL = 10;
const CONFIRMATIONS_TO_SWITCH = 2;
const EMERGENCY = 'emergency recovery';
const SETUP = 'setup/transition';

function classify(stats, forecast) {
  if (forecast && forecast.emergency) return {state: EMERGENCY, reasons: ['Essential delivery is unavailable and immediate recovery cannot be funded, or no spawn exists']};
  if (!stats || !stats.sourceCount) return { state: SETUP, reasons: ['No usable economic sample or room sources yet'] };
  if (!stats.sourceContainerCapacity) return { state: SETUP, reasons: ['Source-container infrastructure is not established'] };
  if (forecast) {
    if (forecast.deliveryRisk || forecast.miningRisk || forecast.refillOverdue) return {state:'constrained', reasons:[forecast.deliveryRisk?'Delivery replacement risk':forecast.miningRisk?'Mining replacement risk':'Refill slower than expected']};
    if (forecast.accessible >= Math.max(1000,stats.spawnEnergyCapacity || 0) && forecast.rate > 0) return {state:'surplus', reasons:['Healthy workforce, measured refill capacity and accessible energy']};
    return {state:'balanced growth', reasons:['Essential workforce is covered; temporary spawn expenditure is not a shortage']};
  }
  const reasons = [];
  const spawnCapacity = Math.max(1, stats.spawnEnergyCapacity || 0);
  const spawnRatio = (stats.spawnEnergyAvailable || 0) / spawnCapacity;
  const roles = stats.creeps && stats.creeps.roles || {};
  const deliveryCreeps = (roles.harvester || 0) + (roles.miner || 0) + (roles.hauler || 0);
  const structureEnergy = stats.structureEnergy || {};
  const reserves = (structureEnergy.controllerContainer || 0) + (structureEnergy.storage || 0);
  if (spawnRatio <= 0.1 && (deliveryCreeps === 0 ||
      stats.sourceContainerTrend === 'emptying' || stats.droppedEnergyTrend === 'accumulating')) {
    reasons.push('Spawn energy is critically low and delivery indicators show a recovery risk');
    if (deliveryCreeps === 0) reasons.push('No active harvesting or hauling workforce is recorded');
    return { state: EMERGENCY, reasons };
  }
  if (spawnRatio <= 0.35) {
    reasons.push('Spawn energy is below 35% of room capacity');
    if (stats.sourceContainerTrend === 'emptying') reasons.push('Source containers are trending downward');
    return { state: 'constrained', reasons };
  }
  if (spawnRatio >= 0.8 && reserves >= 1000) {
    reasons.push('Spawn energy is at least 80% and controller/storage reserves are substantial');
    return { state: 'surplus', reasons };
  }
  reasons.push('Core energy indicators do not show a sustained shortage or clear surplus');
  return { state: 'balanced growth', reasons };
}
function transition(current, candidate, pending) {
  if (!current || candidate.state === EMERGENCY || candidate.state === SETUP) {
    return { state: candidate.state, candidate: null, candidateCount: 0, changed: current !== candidate.state };
  }
  if (candidate.state === current) return { state: current, candidate: null, candidateCount: 0, changed: false };
  const count = pending && pending.state === candidate.state ? pending.count + 1 : 1;
  if (count >= CONFIRMATIONS_TO_SWITCH) {
    return { state: candidate.state, candidate: null, candidateCount: 0, changed: true };
  }
  return { state: current, candidate: { state: candidate.state, count }, candidateCount: count, changed: false };
}
function run(room, economy) {
  const memory = room.memory.economicPolicy || (room.memory.economicPolicy = {});
  const economyMemory = room.memory.economy;
  const sampleTick = economyMemory && economyMemory.lastSampleTick;
  if (sampleTick === undefined || memory.lastEvaluationTick === sampleTick ||
      Game.time - sampleTick > EVALUATION_INTERVAL) return;
  const forecast = require('economicForecast').assess(room);
  const result = classify(economy.getSummary(room), forecast);
  memory.forecast = forecast;
  const previous = memory.state;
  const next = transition(previous, result, memory.candidate);
  memory.state = next.state;
  memory.candidate = next.candidate;
  memory.lastEvaluationTick = sampleTick;
  memory.reasons = result.reasons;
  memory.lastChangedTick = next.changed ? sampleTick : memory.lastChangedTick;
  memory.version = 1;
  if (next.changed) diagnostics.record(room, 'policy', 'Economic state changed to ' + next.state + ': ' + result.reasons.join('; '));
}
function getSummary(room) {
  const memory = room.memory.economicPolicy;
  if (!memory || !memory.state) return null;
  return { state: memory.state, reasons: memory.reasons || [], forecast: memory.forecast || null,
    candidate: memory.candidate ? memory.candidate.state : null, lastChangedTick: memory.lastChangedTick };
}
module.exports = { run, classify, transition, getSummary, constants: { EVALUATION_INTERVAL, CONFIRMATIONS_TO_SWITCH } };
