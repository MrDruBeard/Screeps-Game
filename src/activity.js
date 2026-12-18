// Records the action intent selected by a creep for the current Screeps tick.
// Data is deliberately compact and expires with the bounded dashboard frame history.
function targetPosition(target) {
  if (!target) return null;
  const pos = target.pos || target;
  if (!Number.isInteger(pos.x) || !Number.isInteger(pos.y)) return null;
  return { x: pos.x, y: pos.y };
}
function record(creep, action, target, direction, detail) {
  if (!creep || !creep.memory) return;
  const pos = targetPosition(target);
  creep.memory.__dashboardAction = {
    tick: Game.time,
    action,
    targetId: target && target.id || null,
    targetX: pos ? pos.x : null,
    targetY: pos ? pos.y : null,
    targetType: target && (target.structureType || target.resourceType) || null,
    direction: direction || null,
    detail: detail || null,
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
