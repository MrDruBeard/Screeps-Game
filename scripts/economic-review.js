'use strict';

// P09. A conservative 100-tick proposal, never an in-game instruction.
// Only consider energy already at sources above a protected stock level.
// Current income and upgrade headroom are ceilings, not additional supply.
const known = n => Number.isFinite(n) && n >= 0;

function economicReview(room) {
  const tick = room.latestSampleTick;
  const result = {
    version: 1, mode: 'shadow', tick, horizon: 100,
    discretionary: 0, infrastructure: 0, upgrading: 0, held: 0,
  };
  const stop = (proposal, reason) => ({ ...result, proposal, reason });
  if (!Number.isInteger(tick) || !(room.spawnEnergyCapacity > 0) ||
      !known(room.spawnEnergyAvailable) || !known(room.controller?.ticksToDowngrade)) {
    return stop('observe', 'missing-reserve-data');
  }
  const ratio = room.spawnEnergyAvailable / room.spawnEnergyCapacity;
  if (ratio <= 0.35 || room.controller.ticksToDowngrade < 3000) {
    return stop('recovery', 'protect-spawn-or-controller');
  }
  if (ratio < 0.8) return stop('stabilize', 'restore-road-reserve');
  // The collector may see a purchase more recent than the economic sample.
  if (room.spawnRefills?.some(r => r.tick >= tick || r.status === 'tracking')) {
    return stop('stabilize', 'await-post-spawn-sample');
  }
  const forecast = room.workforceForecast;
  const minerSlots = room.minerForecast?.slots;
  const reservations = room.haulReservations?.observations?.find(o => o.tick === tick);
  const budget = room.controllerUpgrade;
  const maintenance = room.maintenance;
  const backlog = room.surplusReview?.backlog;
  if (forecast?.tick !== tick || !known(forecast.completeTicks) || forecast.completeTicks < 200 || !forecast.miners?.length ||
      !forecast.miners.every(m => known(m.estimatedEnergyPerTick) && known(m.work?.baselineGap)) ||
      !known(forecast.carry?.baselineGap) || !known(reservations?.delivery?.spawnUnserved) ||
      !known(backlog) || !known(room.controller.level) || !known(forecast.loadedWaitShare) ||
      maintenance?.layoutTick !== tick || !Array.isArray(maintenance.containers) ||
      !maintenance.containers.every(c => known(c.hits) && c.hitsMax > 0 && known(c.repairTo35)) ||
      !Array.isArray(minerSlots) || minerSlots.length !== forecast.miners.length ||
      room.minerForecast.tick !== tick || budget?.tick !== tick - 1 || !known(budget.remaining)) {
    return stop('observe', 'incomplete-aligned-evidence');
  }
  if (room.workforce?.spawning > 0 || forecast.carry.baselineGap || forecast.miners.some(m => m.work.baselineGap) ||
      reservations.delivery.spawnUnserved || minerSlots.some(s => s.review !== 'monitor' ||
        !known(s.due) || s.due <= result.horizon)) {
    return stop('stabilize', 'protect-logistics-and-replacement');
  }
  const history = room.economyHistory?.slice(-3);
  if (history?.length !== 3 || !(room.sourceContainerCapacity > 0) ||
      !history.every((s,i) => s.tick === tick - (2-i)*100 && known(s.sourceContainerEnergy) &&
        known(s.spawnEnergyAvailable) && s.spawnEnergyCapacity === room.spawnEnergyCapacity &&
        known(s.droppedEnergy) && known(s.logistics?.deliveryCapacity?.totalFree))) {
    return stop('observe', 'incomplete-stock-window');
  }
  // Three strong readings to enter. Any immediate safety constraint wins above.
  const strong = history.every(s => s.spawnEnergyAvailable === s.spawnEnergyCapacity &&
    s.sourceContainerEnergy >= room.sourceContainerCapacity * 0.8 && s.droppedEnergy > 0 &&
    s.logistics.deliveryCapacity.totalFree <= 50);
  if (!strong || room.economicState !== 'surplus') return stop('balanced', 'surplus-unconfirmed');

  const available = Math.min(...history.map(s => s.sourceContainerEnergy)) -
    Math.ceil(room.sourceContainerCapacity * 0.8);
  const rate = forecast.miners.reduce((sum, m) => sum + m.estimatedEnergyPerTick, 0);
  const cap = Math.floor(Math.max(0, Math.min(available, result.horizon * rate,
    result.horizon * budget.remaining)));
  if (!cap) return stop('balanced', 'no-discretionary-headroom');
  const repair = maintenance.containers.reduce((sum, c) =>
    sum + (c.atTrigger && known(c.repairTo35) ? c.repairTo35 : 0), 0);
  const demand = Math.ceil(backlog + repair);
  const critical = maintenance.containers.some(c => c.hitsMax > 0 && c.hits <= c.hitsMax * 0.1);
  const infrastructure = Math.min(demand, critical ? cap : Math.ceil(cap * 0.55));
  const allowUpgrade = room.controller.level < 8 && forecast.loadedWaitShare > 0.5;
  const upgrading = allowUpgrade ? cap - infrastructure : 0;
  return {
    ...result, discretionary: cap, infrastructure, upgrading, held: cap - infrastructure - upgrading,
    proposal: demand ? 'infrastructure' : allowUpgrade ? 'surplus-upgrading' : 'balanced',
    reason: critical ? 'critical-container' : demand ? 'verified-work' :
      allowUpgrade ? 'loaded-workers-waiting' : 'hold-for-demand',
  };
}

module.exports = { economicReview };
