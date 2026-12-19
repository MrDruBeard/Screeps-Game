'use strict';

// P08 offline evidence. Use aligned structure snapshots, not frame time, for
// net health changes. Current layout does not prove continuity of structure IDs.
const key = p => p.x + ',' + p.y;
const range = (a,b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const valid = p => p && Number.isInteger(p.x) && Number.isInteger(p.y) &&
  p.x > 0 && p.y > 0 && p.x < 49 && p.y < 49;
const health = s => s && Number.isFinite(s.hits) && s.hits >= 0 &&
  Number.isFinite(s.hitsMax) && s.hitsMax > 0 && s.hits <= s.hitsMax;

function condition(a, b) {
  const now = b?.structures;
  if (!Array.isArray(now) || !Number.isInteger(b.tick)) return null;
  const comparable = Number.isInteger(a?.tick) && a.tick < b.tick && Array.isArray(a.structures);
  const prior = new Map(comparable ? a.structures.map(s => [s.type + ':' + key(s), s]) : []);
  const containers = [], roads = [];
  for (const s of now) {
    if (!health(s) || !['container','road'].includes(s.type)) continue;
    const old = prior.get(s.type + ':' + key(s));
    const netHits = health(old) && old.hitsMax === s.hitsMax ? s.hits - old.hits : null;
    const row = { x:s.x, y:s.y, hits:s.hits, hitsMax:s.hitsMax, netHits };
    if (s.type === 'road') roads.push(row);
    else {
      row.repairTo35 = Math.ceil(Math.max(0, 0.35 * s.hitsMax - s.hits) / 100);
      row.atTrigger = s.hits <= 0.20 * s.hitsMax;
      containers.push(row);
    }
  }
  const weakest = (a,b) => a.hits/a.hitsMax - b.hits/b.hitsMax;
  return { tick:b.tick, elapsed:comparable ? b.tick - a.tick : null,
    containers:containers.sort(weakest), roadCount:roads.length,
    weakestRoads:roads.sort(weakest).slice(0, 5) };
}

function movement(frames, from, to) {
  const timeline = new Map(frames.filter(f => f.tick >= from && f.tick <= to &&
    Array.isArray(f.creeps)).map(f => [f.tick, f.creeps]));
  const visits = new Map();
  let pairs = 0;
  for (const [tick, after] of timeline) {
    const before = timeline.get(tick - 1);
    if (!before || before.length >= 100 || after.length >= 100) continue;
    pairs++;
    const previous = new Map(before.map(c => [c.key,c]));
    for (const c of after) {
      const p = previous.get(c.key);
      if (!c.key || !valid(c) || !valid(p) || c.spawning || p.spawning ||
          p.action !== 'travel' || range(c,p) !== 1) continue;
      const k = key(c);
      if (!visits.has(k)) visits.set(k, { ticks:new Set(), workers:new Set(), fatigue:0 });
      const entry = visits.get(k);
      entry.ticks.add(tick);
      entry.workers.add(c.key);
      if (c.fatigued && c.action === 'travel') entry.fatigue++;
    }
  }
  return { pairs, visits };
}

function investment(room, from, to) {
  const layout = room.layout;
  const traffic = room.traffic;
  if (!layout || !Array.isArray(layout.creepFrames) || !Array.isArray(traffic?.decisionTiles) ||
      !Number.isInteger(traffic.candidateSampleTick) || traffic.candidateSampleTick <= from ||
      traffic.candidateSampleTick > to || !Number.isInteger(layout.tick) ||
      layout.tick > to || to - layout.tick >= 100 || layout.terrainMap?.length !== 2500 ||
      ![layout.structures,layout.sites,layout.sources,layout.minerals].every(Array.isArray) ||
      !valid(layout.controller)) return null;
  const { pairs, visits } = movement(layout.creepFrames, from, to);
  if (!pairs) return null;
  const reserved = new Set([layout.controller, ...layout.sources, ...layout.minerals,
    ...layout.sites, ...layout.structures].map(key));
  for (const f of layout.creepFrames) {
    for (const c of f.creeps || []) if (c.role === 'miner') reserved.add(key(c));
  }
  const anchors = [...layout.structures, ...layout.sites].filter(s => s.type === 'road');
  const ranked = [];
  let approved = 0;
  for (const t of traffic.decisionTiles) {
    if (t.state !== 'approved') continue;
    approved++;
    const v = visits.get(key(t));
    if (!valid(t) || reserved.has(key(t)) || !(t.confidenceSamples >= 2) ||
        !v || v.ticks.size < 2 || !anchors.some(p => range(p,t) === 1)) continue;
    const terrain = layout.terrainMap[t.y * 50 + t.x];
    if (terrain !== '0' && terrain !== '2') continue;
    const progress = terrain === '2' ? 1500 : 300;
    ranked.push({ x:t.x, y:t.y, visits:v.ticks.size, workers:v.workers.size,
      nextTickFatigue:v.fatigue, buildEnergy:progress, workTicks:progress / 5,
      // Base road decay only. Body-dependent wear is not observable here.
      baseRepairEnergyPer1000:1 });
  }
  ranked.sort((a,b) => b.nextTickFatigue/b.buildEnergy - a.nextTickFatigue/a.buildEnergy ||
    b.visits/b.buildEnergy - a.visits/a.buildEnergy || a.y-b.y || a.x-b.x);
  return { reviewTick:traffic.candidateSampleTick, pairs, missingPairs:to-from-pairs,
    approved, ranked:ranked.slice(0, 10) };
}

// Collector view. A successful repair intent is evidence of work, not a
// measured hit delta. The structure snapshot can predate the worker frames.
function maintenanceStatus(room) {
  const layout = room.layout;
  if (!layout || !Array.isArray(layout.creepFrames) || !Array.isArray(layout.sources) ||
      !valid(layout.controller) || !Number.isInteger(layout.tick) || !Array.isArray(layout.structures)) return null;
  const structures = condition(null, layout);
  const frames = new Map(layout.creepFrames.slice(-301).filter(f =>
    Number.isInteger(f.tick) && Array.isArray(f.creeps)).map(f => [f.tick,f.creeps]));
  const containers = structures.containers.filter(c =>
    layout.sources.some(s => range(s,c) <= 1) || range(layout.controller,c) <= 3).slice(0,12);
  const index = new Map(containers.map(c => [key(c), c]));
  for (const c of containers) {
    c.kind = layout.sources.some(s => range(s,c) <= 1) ? 'source' : 'controller';
    c.repairIntents = frames.size ? 0 : null;
    c.lastRepairTick = null;
  }
  for (const [tick, creeps] of frames) {
    for (const worker of creeps) {
      if (worker.role !== 'builder' || worker.action !== 'repair' || worker.targetType !== 'container') continue;
      const c = index.get(worker.targetX + ',' + worker.targetY);
      if (!c) continue;
      c.repairIntents++;
      c.lastRepairTick = Math.max(c.lastRepairTick || 0, tick);
    }
  }
  return { version:1, layoutTick:layout.tick, observedFrames:frames.size,
    latestFrame:frames.size ? Math.max(...frames.keys()) : null,
    containers, weakestRoads:structures.weakestRoads };
}

function infrastructureReview(previous, current, from, to) {
  const refills = current.spawnRefills;
  return {
    condition: condition(previous.layout, current.layout),
    investment: investment(current, from, to),
    refills: Array.isArray(refills) ? refills.filter(r => r.lastTick > from && r.lastTick <= to &&
      r.tick <= r.lastTick).slice(-12) : null,
  };
}

module.exports = { infrastructureReview, maintenanceStatus };
