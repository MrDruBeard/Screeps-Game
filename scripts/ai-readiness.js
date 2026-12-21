'use strict';
const {surplusWindow} = require('./surplus-window');
const {roomDemand} = require('./room-demand');
const {demandShadow} = require('./backup-telemetry');
const {execFileSync} = require('node:child_process');

// Point-in-time diagnostics, separate from the preceding interval's hauler ticks.
// Source stocks supply an independent target list. Never infer a live spawn plan.
function capacitySnapshot(room) {
  const flow = room.energyFlow;
  if (flow?.tick !== room.latestSampleTick || !Array.isArray(flow.stocks)) return null;
  const shadow = roomDemand(room.room, flow.stocks.map(stock => stock?.id), room.workforceDemand);
  if (shadow.status !== 'ready') return {status: shadow.status};
  const carry = shadow.demand.find(row => row.role === 'hauler');
  const work = shadow.demand.filter(row => row.role === 'miner');
  const delivery = room.logistics?.deliveryCapacity;
  const free = delivery?.totalFree;
  const observed = Number.isSafeInteger(free) && free >= 0 &&
    Number.isSafeInteger(delivery.totalCapacity) && delivery.totalCapacity > 0 && free <= delivery.totalCapacity;
  return {
    status: 'ready',
    workGap: work.reduce((sum, row) => sum + row.gap, 0),
    expiringWork: work.some(row => row.nearReplacement === null) ? null :
      work.reduce((sum, row) => sum + row.nearReplacement, 0),
    carryGap: carry.gap, expiringCarry: carry.nearReplacement, spawningCarry: carry.spawning,
    deliveryFree: observed ? free : null,
    proposedRole: shadow.assignment?.role ?? null,
  };
}

// Same half-open intervals as workforce-forecast.js. Prefer the newest complete
// window when captures overlap. Never combine per-snapshot route counts.
function windows(samples) {
  const rows = [], seen = new Set();
  const skipped = {incomplete:0, repeated:0, overlap:0};
  let boundary = Infinity;
  for (const r of [...samples].sort((a,b) => b.latestSampleTick - a.latestSampleTick)) {
    const f = r.workforceForecast, end = r.latestSampleTick;
    if (!Number.isSafeInteger(end) || f?.tick !== end ||
        !Number.isSafeInteger(f.completeTicks) || f.completeTicks < 200 ||
        !Number.isFinite(f.loadedWaitShare) || !Number.isSafeInteger(f.haulerTicks) ||
        f.haulerTicks <= 0 || !Number.isSafeInteger(f.loadedNoTargetTicks) ||
        f.loadedNoTargetTicks < 0 || f.loadedNoTargetTicks > f.haulerTicks) {
      skipped.incomplete++;
      continue;
    }
    if (seen.has(end)) { skipped.repeated++; continue; }
    seen.add(end);
    if (end > boundary) { skipped.overlap++; continue; }
    boundary = end - f.completeTicks;
    const refillOverlap = Array.isArray(r.spawnRefills) && r.spawnRefills.every(refill =>
      Number.isSafeInteger(refill.tick) && Number.isSafeInteger(refill.lastTick))
      ? r.spawnRefills.some(refill => refill.tick < end && refill.lastTick >= boundary) : null;
    rows.push({start:boundary,end,capacitySnapshot:capacitySnapshot(r),refillOverlap,loaded:f.loadedNoTargetTicks,observations:f.haulerTicks,
      drops:r.droppedEnergy, stored:r.sourceContainerEnergy, capacity:r.sourceContainerCapacity,
      deliveryFree:r.controllerUpgrade?.deliveryFreeCapacity ?? null,
      carryGap:f.carry?.baselineGap ?? null, carryNeeded:f.measuredCarryRequirement ?? null,
      level:r.controller?.level, progress:r.controller?.progress, review:r.surplusReview?.review});
  }
  const loaded = rows.reduce((total,r) => total + r.loaded, 0);
  const observations = rows.reduce((total,r) => total + r.observations, 0);
  return {rows:rows.reverse(), skipped, loaded, observations,
    loadedShare:observations ? loaded / observations : null};

}

// Input has already passed shard, module and heartbeat checks. The 12-row ring
// overlaps captures independently of the 200-tick economic observation windows.
function shadowReport(samples, room) {
  const unique = new Map();
  let repeated = 0, invalid = 0, conflicts = 0;
  for (const sample of samples) {
    if (sample.room !== room || !Array.isArray(sample.demandShadow)) continue;
    const rows = demandShadow(sample.demandShadow);
    invalid += sample.demandShadow.length - rows.length;
    // Core proposals can occur between economy samples. Never extrapolate
    // beyond the verified heartbeat of the archive containing this row.
    const through = sample.observedUntilTick ?? sample.latestSampleTick;
    for (const row of rows) {
      if (!Number.isSafeInteger(through) || row.tick > through) {
        invalid++;
        continue;
      }
      if (!unique.has(row.tick)) unique.set(row.tick, row);
      else {
        const prior = unique.get(row.tick);
        if (!prior) continue;
        if (JSON.stringify(prior) === JSON.stringify(row)) repeated++;
        else {
          unique.set(row.tick, null);
          conflicts++;
        }
      }
    }
  }
  const rows = [...unique.values()].filter(Boolean).sort((a, b) => a.tick - b.tick);
  const comparable = rows.filter(r => !['outside-scope', 'unavailable'].includes(r.comparison));
  const differences = comparable.filter(r => r.comparison !== 'agree');
  return {
    observations: rows.length, repeated, invalid, conflicts,
    firstTick: rows[0]?.tick ?? null, lastTick: rows.at(-1)?.tick ?? null,
    comparable: comparable.length, agreements: comparable.length - differences.length,
    differences, peakCpu: rows.length ? Math.max(...rows.map(r => r.cpu)) : null,
  };
}

function archiveReport(ref, shard, room, limit = 10) {
  if (!/^[a-f0-9]{40}$/.test(ref) || !shard || !room || !Number.isInteger(limit) || limit < 1 || limit > 30)
    throw Error('Supply a full local archive SHA, shard, room and optional count (1–30)');
  const git = (...args) => execFileSync('git',args,{encoding:'utf8',maxBuffer:16*1024*1024});
  const files = git('ls-tree','--name-only',ref+':backups').split('\n')
    .filter(f => f.endsWith('.summary.json')).sort().slice(-limit);
  const samples = [];
  for (const file of files) {
    const summary = JSON.parse(git('show',ref+':backups/'+file));
    if (summary.shard !== shard || summary.moduleCheck !== 'match' ||
        summary.activeBranchCheck !== 'match' || summary.runtimeHeartbeat?.phase !== 'complete' ||
        summary.runtimeHeartbeat?.consecutiveFailures !== 0 || summary.telemetryErrors?.length !== 0) continue;
    const sample = summary.rooms.find(r => r.room === room);
    if (sample) samples.push({...sample, observedUntilTick:summary.runtimeHeartbeat.tick});
  }
  const report = windows(samples);
  const byTick = new Map(samples.map(r => [r.latestSampleTick,r]));
  for (let i = 1; i < report.rows.length; i++) {
    const row = report.rows[i], previous = report.rows[i-1];
    if (previous.end !== row.start) continue;
    const pair = surplusWindow(byTick.get(previous.end),byTick.get(row.end));
    if (pair) row.intervalReview = {saturated:pair.allNewSamplesSaturated,
      proposal:pair.extraUpgrader.review, reserveGap:pair.extraUpgrader.gapToRoadReserve};
  }
  return {ref,shard,room,captures:files.length,excluded:files.length-samples.length,shadow:shadowReport(samples,room),...report};
}
if (require.main === module) {
  const [ref,shard,room,count] = process.argv.slice(2);
  console.log(JSON.stringify(archiveReport(ref,shard,room,Number(count ?? 10))));
}
module.exports = {windows,archiveReport,shadowReport};
