// Records the action intent selected by a creep for the current Screeps tick.
// Energy quantities are bounded estimates from pre-intent stores; they never affect game actions.
function targetPosition(target) {
  if (!target) return null;
  const pos = target.pos || target;
  if (!Number.isInteger(pos.x) || !Number.isInteger(pos.y)) return null;
  return { x: pos.x, y: pos.y };
}
function used(store, resource) {
  if (!store) return 0;
  if (typeof store.getUsedCapacity === 'function') {
    const value = store.getUsedCapacity(resource);
    if (Number.isFinite(value)) return value;
  }
  return Number(store[resource]) || 0;
}
function free(store, resource) {
  if (!store) return 0;
  if (typeof store.getFreeCapacity === 'function') {
    const value = store.getFreeCapacity(resource);
    if (Number.isFinite(value)) return Math.max(0, value);
  }
  if (typeof store.getCapacity === 'function') {
    const capacity = store.getCapacity(resource);
    if (Number.isFinite(capacity)) return Math.max(0, capacity - used(store, resource));
  }
  return 0;
}
function estimateEnergyAmount(creep, action, target) {
  const resource = typeof RESOURCE_ENERGY !== 'undefined' ? RESOURCE_ENERGY : 'energy';
  if (action === 'transfer') return Math.max(0, Math.min(used(creep.store, resource), free(target && target.store, resource)));
  if (action === 'withdraw') return Math.max(0, Math.min(used(target && target.store, resource), free(creep.store, resource)));
  if (action === 'pickup') return Math.max(0, Math.min(Number(target && target.amount) || 0, free(creep.store, resource)));
  if (action === 'harvest') {
    const work = typeof creep.getActiveBodyparts === 'function' && typeof WORK !== 'undefined'
      ? creep.getActiveBodyparts(WORK) : 0;
    const power = typeof HARVEST_POWER !== 'undefined' ? HARVEST_POWER : 2;
    return Math.max(0, Math.min(Number(target && target.energy) || 0, work * power));
  }
  return null;
}
function record(creep, action, target, direction, detail) {
  if (!creep || !creep.memory) return;
  const previous=creep.memory.__dashboardAction;
  const stats=creep.memory.__idleStats;
  if(action==='idle'){
    const continuous=previous?.action==='idle' && previous.tick===Game.time-1;
    const sameTick=stats?.last===Game.time;
    creep.memory.__idleStats={
      since:sameTick||continuous?(stats?.since??Game.time):Game.time,
      last:Game.time,
      total:(stats?.total||0)+(sameTick?0:1),
      episodes:(stats?.episodes||0)+(sameTick||continuous?0:1),
      reason:detail||'unspecified'
    };
  }
  const pos = targetPosition(target);
  const energyAmount = ['transfer', 'withdraw', 'pickup', 'harvest'].includes(action)
    ? estimateEnergyAmount(creep, action, target) : null;
  creep.memory.__dashboardAction = {
    tick: Game.time, action,
    targetId: target && target.id || null,
    targetX: pos ? pos.x : null, targetY: pos ? pos.y : null,
    targetType: target && (target.structureType || target.resourceType ||
      (target.progressTotal !== undefined ? 'constructionSite' :
        target.ticksToDowngrade !== undefined ? 'controller' :
          target.energyCapacity !== undefined && target.energy !== undefined ? 'source' : null)) || null,
    direction: direction || null, detail: detail || null,
    energyAmount: Number.isFinite(energyAmount) ? energyAmount : null,
    energyAmountKind: Number.isFinite(energyAmount) ? 'estimated' : null,
  };
}
function recordResult(creep, action, target, result, direction) {
  if (result === OK) record(creep, action, target, direction);
  else if (result === ERR_NOT_IN_RANGE) record(creep, 'travel', target, null, action);
  else record(creep, 'blocked', target, null, action + ':' + result);
  return result;
}
function travel(creep, target, purpose) {
  record(creep, 'travel', target, null, purpose || null);
}
module.exports = { record, recordResult, travel };
