'use strict';

// Consume workforceDemand.getSummary, never a live Room or Memory.
// The independent source list is authoritative for target identity.
const MAX_SOURCES = 3;
const count = n => Number.isSafeInteger(n) && n >= 0;
const validId = id => typeof id === 'string' && id.length <= 64 && /^[a-zA-Z0-9_-]+$/.test(id);

function capacity(role, target, unit, required, active, spawning, nearReplacement) {
  const known = count(required) && count(active) && count(spawning);
  return {
    role, target, unit,
    required: count(required) ? required : null,
    active: count(active) ? active : null,
    spawning: count(spawning) ? spawning : null,
    nearReplacement: count(nearReplacement) ? nearReplacement : null,
    gap: known ? Math.max(0, required - active - spawning) : null,
  };
}

function roomDemand(room, sourceIds, summary) {
  const unavailable = status => ({ room, status, demand: [], requests: [], assignment: null });
  if (!validId(room)) return { ...unavailable('invalid-room'), room: null };
  if (!Array.isArray(sourceIds) || !sourceIds.length ||
      sourceIds.length > MAX_SOURCES || ![...sourceIds].every(validId) ||
      new Set(sourceIds).size !== sourceIds.length) return unavailable('invalid-targets');

  const sources = summary?.miners?.sources;
  if (!Array.isArray(sources) || sources.length !== sourceIds.length ||
      !sourceIds.every(id => sources.some(row => row?.id === id))) return unavailable('missing-sources');
  if (sources.some(s => s.hasContainer === false)) return unavailable('bootstrap');
  if (!sources.every(s => s.hasContainer === true)) return unavailable('unknown-infrastructure');

  const demand = [...sourceIds].sort().map(id => {
    const s = sources.find(row => row.id === id);
    return capacity('miner', id, 'WORK', s.requiredWork, s.activeWork, s.spawningWork, s.nearReplacementWork);
  });
  const h = summary.haulers;
  const routes = h?.requiredCarryBySource;
  if (routes !== undefined && (!Array.isArray(routes) || routes.length !== sourceIds.length ||
      !sourceIds.every(id => routes.some(route => route?.id === id)))) return unavailable('invalid-routes');
  demand.push(capacity('hauler', room, 'CARRY', h?.requiredCarry, h?.activeCarry,
    h?.spawningCarry, h?.nearReplacementCarry));

  // One request per target, never one creep per missing part. Empty slots first.
  const requests = demand.filter(row => row.gap > 0)
    .sort((a, b) => Number(b.active === 0 && b.spawning === 0) - Number(a.active === 0 && a.spawning === 0))
    .map(({ role, target, unit, gap }) => ({ room, role, target, unit, gap }));
  const incomplete = demand.some(row => row.gap === null);
  return { room, status: incomplete ? 'incomplete' : 'ready', demand, requests,
    assignment: incomplete ? null : requests[0] ?? null };
}

// Compare only nextPlan's mining/haul scope. A legacy plan is not an accepted spawn.
function comparePlan(shadow, legacy) {
  if (shadow.status !== 'ready' || legacy === undefined) return 'unavailable';
  if (legacy && !['miner', 'hauler'].includes(legacy.role)) return 'outside-scope';
  const job = shadow.assignment;
  if (!legacy) return job ? 'shadow-only' : 'agree';
  if (!job) return 'legacy-only';
  if (job.role !== legacy.role) return 'different-role';
  return job.role === 'miner' && job.target !== legacy.memory?.sourceId ? 'different-target' : 'agree';
}

// Keep the raw difference visible. An occupied slot with damaged parts is not
// a vacant position. Measured replacement leads belong to the live planner.
function assessPlan(room, sourceIds, summary, legacy) {
  const shadow = roomDemand(room, sourceIds, summary);
  const comparison = comparePlan(shadow, legacy);
  let guard = 'none';
  if (comparison === 'unavailable') guard = 'unknown';
  else if (comparison === 'outside-scope') guard = 'other-job';
  else if (legacy?.earlyReplacement) guard = 'early-replacement';
  else if (comparison === 'different-role' || comparison === 'different-target') guard = 'priority';
  else if (comparison === 'shadow-only') guard = 'unconfirmed';
  else if (comparison === 'legacy-only') guard = 'legacy';
  return { comparison, guard, proposed: shadow.assignment?.role ?? null };
}

module.exports = { roomDemand, comparePlan, assessPlan };
