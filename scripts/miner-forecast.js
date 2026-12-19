'use strict';

// P06 single-room shadow schedule. Match src/spawner.js bodyMiner at capacity.
// The route cache is a length proxy, not a terrain-aware travel measurement.
const integer = n => Number.isSafeInteger(n) && n >= 0;
const margin = 5;
const liveThreshold = 50;

// Count only switches between distinct miners with contiguous frame coverage.
// A gap in accepted harvest intents can also reflect source depletion.
function harvestSwitches(frames, slots) {
  if (!Array.isArray(frames) || !frames.length) return null;
  const previous = new Map(), switches = [];
  const sources = new Set(slots.map(s => s.source));
  let lastTick;
  for (const frame of frames.slice(-301)) {
    if (!integer(frame?.tick) || !Array.isArray(frame.creeps) || frame.creeps.length >= 100) {
      previous.clear();
      continue;
    }
    if (frame.tick !== lastTick + 1) previous.clear();
    lastTick = frame.tick;
    const current = new Map();
    for (const c of frame.creeps) {
      if (c.role !== 'miner' || c.action !== 'harvest' || !sources.has(c.targetId)) continue;
      current.set(c.targetId, current.has(c.targetId) ? null : c.key);
    }
    for (const [source, key] of current) {
      if (!key) { previous.delete(source); continue; }
      const prev = previous.get(source);
      if (prev && prev.key !== key) {
        switches.push({ source, tick: frame.tick, noHarvestTicks: frame.tick - prev.tick - 1 });
      }
      previous.set(source, { key, tick: frame.tick });
    }
  }
  return switches.slice(-8);
}

function forecastMiners(room, timing) {
  if (!timing || timing.tick !== room.latestSampleTick || !integer(timing.tick) ||
      !Array.isArray(timing.slots) || !timing.slots.length || timing.slots.length > 3 ||
      !Array.isArray(timing.queues) || timing.queues.length > 3 || !timing.queues.every(integer) ||
      !integer(room.spawnEnergyCapacity) || !integer(room.spawnEnergyAvailable)) return null;
  const demand = room.workforceDemand?.miners?.sources;
  if (!Array.isArray(demand)) return null;
  const byId = new Map(demand.map(s => [s.id, s]));
  const slots = timing.slots;
  if (new Set(slots.map(s => s.source)).size !== slots.length ||
      slots.some(s => !byId.has(s.source) || !integer(s.active) || !integer(s.spawning))) return null;
  const work = Math.max(0, Math.min(5, Math.floor((room.spawnEnergyCapacity - 50) / 100)));
  const cost = work ? work * 100 + 50 : null;
  const spawnTicks = work ? (work + 1) * 3 : null;
  const queues = timing.queues.slice();
  const rows = slots.map(s => {
    const row = { source: s.source, ttl: integer(s.ttl) ? s.ttl : null };
    if (!byId.get(s.source).hasContainer) return { ...row, review: 'setup' };
    if (s.spawning) return { ...row, review: 'replacement-spawning' };
    if (s.away) return { ...row, review: 'outside-room' };
    if (!queues.length) return { ...row, review: 'no-spawn' };
    if (!work) return { ...row, review: 'capacity-too-low' };
    if (!s.active) return { ...row, ttl: 0, travel: null, review: 'vacant', due: 0 };
    if (row.ttl === null || !integer(s.distance) || !s.distance) return { ...row, review: 'unknown' };
    // Assume one MOVE, no boosts, no traffic. First step has no starting fatigue.
    const roadTicks = 1 + (s.distance - 1) * Math.ceil(work / 2);
    const plainTicks = 1 + (s.distance - 1) * work;
    const lead = spawnTicks + roadTicks + margin;
    return { ...row, roadTicks, plainTicks, lead, due: Math.max(0, row.ttl - lead),
      liveRoadGap: Math.max(0, spawnTicks + roadTicks - Math.min(liveThreshold, row.ttl)) };
  });

  // Earliest due slot first. Only reserve the spawn while creating the body.
  const requests = rows.filter(r => r.due !== undefined).sort((a,b) => a.due - b.due || a.ttl - b.ttl);
  for (const row of requests) {
    const free = Math.min(...queues);
    const start = Math.max(row.due, free);
    queues[queues.indexOf(free)] = start + spawnTicks;
    row.startIn = start;
    row.queueDelay = start - row.due;
    row.energyShortNow = Math.max(0, cost - room.spawnEnergyAvailable);
    if (row.review === 'vacant') continue;
    row.roadGap = Math.max(0, start + spawnTicks + row.roadTicks - row.ttl);
    row.plainGap = Math.max(0, start + spawnTicks + row.plainTicks - row.ttl);
    row.roadOverlap = Math.max(0, row.ttl - start - spawnTicks - row.roadTicks);
    row.review = row.due ? 'monitor' : row.energyShortNow ? 'energy-limited' :
      start ? 'queue-limited' : 'due';
  }
  return { version: 1, mode: 'shadow', tick: timing.tick, work, cost, spawnTicks,
    margin, liveThreshold, slots: rows,
    switches: harvestSwitches(room.layout?.creepFrames, slots) };
}

module.exports = { forecastMiners };
