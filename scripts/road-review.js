'use strict';

// Compare two public backup summaries. Frame and economy clocks advance independently.
const { readFileSync } = require('node:fs');
const { simulate } = require('./strategic-road-simulation');
const { surplusWindow } = require('./surplus-window');
const { infrastructureReview } = require('./infrastructure-review');

function snapshot(summary, name) {
  const room = summary.rooms?.find(r => r.room === name);
  const frame = summary.freshness?.rooms?.find(r => r.room === name)?.frameTick;
  if (!room || !Number.isSafeInteger(frame) || !Number.isSafeInteger(room.latestSampleTick) ||
      room.latestSampleTick > frame) throw new Error('Missing room or invalid clocks');
  return { room, frame, sample: room.latestSampleTick };
}

// Decision tiles describe the snapshot, not every historical review event.
function strategicComparison(previous, current, budget) {
  const tick = current.traffic?.candidateSampleTick;
  const prior = previous.traffic?.candidateSampleTick;
  if (!Number.isSafeInteger(tick) || !Number.isSafeInteger(prior) || tick <= prior ||
      !Array.isArray(current.traffic?.decisionTiles) || !current.layout?.terrainMap) return null;
  return { candidateSampleTick: tick, scenarios: simulate(current, budget) };
}

function endpoints(first, last) {
  return [first, last].map(value => Number.isFinite(value) ? value : null);
}

function compareRoads(before, after, name, budget = 6) {
  if (!before.shard || before.shard !== after.shard) throw new Error('Expected the same shard');
  const a = snapshot(before, name);
  const b = snapshot(after, name);
  if (b.frame <= a.frame || b.sample < a.sample) throw new Error('Expected advancing frames and ordered samples');

  const previous = a.room;
  const current = b.room;
  const traffic = current.traffic;
  const inWindow = tick => Number.isSafeInteger(tick) && tick > a.frame && tick <= b.frame;
  const reviews = new Map();
  for (const event of traffic?.decisionEvents ?? []) {
    if (event.type === 'road_review' && inWindow(event.tick)) {
      reviews.set(event.tick, {
        tick: event.tick, candidates: event.candidateCount ?? null, states: event.stateCounts ?? null
      });
    }
  }
  // The collector retains only 50 records. Count timestamped evidence, never subtract list lengths.
  const records = traffic?.roadRecords;
  const observed = field => Array.isArray(records)
    ? records.filter(record => inWindow(record[field])).length : null;
  const samples = new Set((current.economyHistory ?? []).map(s => s.tick)
    .filter(tick => Number.isSafeInteger(tick) && tick > a.sample && tick <= b.sample));
  const progress = endpoints(previous.controller?.progress, current.controller?.progress);
  const sameLevel = Number.isInteger(previous.controller?.level) &&
    previous.controller.level === current.controller?.level;
  const cpu = room => room.performance?.latest;
  return {
    shard: before.shard, room: name,
    surplus: surplusWindow(previous, current),
    strategic: strategicComparison(previous, current, budget),
    infrastructure: infrastructureReview(previous, current, a.frame, b.frame),
    frames: [a.frame, b.frame], economyTicks: [a.sample, b.sample],
    newEconomySamples: Array.isArray(current.economyHistory) ? samples.size : null,
    reviews: Array.isArray(traffic?.decisionEvents) ? [...reviews.values()] : null,
    observedPlacements: observed('siteCreatedAt'), observedCompletions: observed('completedAt'),
    pendingRoadSites: traffic?.pendingRoadSites ?? null,
    controllerGain: sameLevel && b.sample > a.sample && !progress.includes(null) &&
      progress[1] >= progress[0] ? progress[1] - progress[0] : null,
    spawnEnergy: endpoints(previous.spawnEnergyAvailable, current.spawnEnergyAvailable),
    sourceContainerEnergy: endpoints(previous.sourceContainerEnergy, current.sourceContainerEnergy),
    droppedEnergy: endpoints(previous.droppedEnergy, current.droppedEnergy),
    cpuUsed: endpoints(cpu(previous)?.cpuUsed, cpu(current)?.cpuUsed),
    cpuBucket: endpoints(cpu(previous)?.cpuBucket, cpu(current)?.cpuBucket),
    memoryBytes: endpoints(cpu(previous)?.memoryBytes, cpu(current)?.memoryBytes)
  };
}

if (require.main === module) {
  const [before, after, room] = process.argv.slice(2);
  if (!room) throw new Error('Usage: node scripts/road-review.js before.json after.json ROOM');
  const read = file => JSON.parse(readFileSync(file, 'utf8'));
  console.log(JSON.stringify(compareRoads(read(before), read(after), room), null, 2));
}

module.exports = { compareRoads };
