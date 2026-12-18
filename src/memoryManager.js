// Keeps persistent Screeps Memory comfortably below the shard's 2 MiB limit.
// Preserve live AI state and the latest room layout; trim only bounded history/observations.
const SOFT_LIMIT_BYTES = 1536 * 1024;
const HARD_LIMIT_BYTES = 1792 * 1024;
const CHECK_INTERVAL = 100;

function sizeBytes(memory) {
  return JSON.stringify(memory).length;
}

function trimOldest(array, maxItems) {
  if (!Array.isArray(array) || array.length <= maxItems) return 0;
  const removed = array.length - maxItems;
  array.splice(0, removed);
  return removed;
}

function trimTrafficTiles(traffic, maxTiles) {
  if (!traffic || !traffic.tiles || typeof traffic.tiles !== 'object') return 0;
  const keys = Object.keys(traffic.tiles);
  if (keys.length <= maxTiles) return 0;
  keys.sort((a, b) => {
    const left = traffic.tiles[a] || {};
    const right = traffic.tiles[b] || {};
    return (Number(left.hits) || 0) - (Number(right.hits) || 0) ||
      (Number(left.lastSeen) || 0) - (Number(right.lastSeen) || 0);
  });
  const removeCount = keys.length - maxTiles;
  for (let i = 0; i < removeCount; i++) delete traffic.tiles[keys[i]];
  return removeCount;
}

function trimRoom(roomMemory, limits) {
  if (!roomMemory || typeof roomMemory !== 'object') return 0;
  let removed = 0;
  if (roomMemory.economy) removed += trimOldest(roomMemory.economy.samples, limits.economySamples);
  if (roomMemory.diagnostics) removed += trimOldest(roomMemory.diagnostics.events, limits.diagnosticEvents);
  if (roomMemory.traffic) removed += trimTrafficTiles(roomMemory.traffic, limits.trafficTiles);
  if (roomMemory.adaptiveRoads) removed += trimOldest(roomMemory.adaptiveRoads.built, limits.roadRecords);
  return removed;
}

function applyLimits(memory, limits) {
  let removed = 0;
  const rooms = memory.rooms || {};
  for (const roomName in rooms) removed += trimRoom(rooms[roomName], limits);
  return removed;
}

function run(force) {
  if (typeof Memory === 'undefined' || !Memory || typeof Memory !== 'object') return null;
  const state = Memory.__memoryManager || (Memory.__memoryManager = {
    version: 1, lastCheckTick: 0, lastBytes: 0, lastPruned: 0, lastAction: 'initialized',
  });
  if (!force && state.lastCheckTick && Game.time - state.lastCheckTick < CHECK_INTERVAL) return state;

  state.lastCheckTick = Game.time;
  let bytes = sizeBytes(Memory);
  let removed = 0;
  let action = 'within budget';

  // Normal housekeeping keeps histories bounded even before memory pressure occurs.
  removed += applyLimits(Memory, {
    economySamples: 60,
    diagnosticEvents: 20,
    trafficTiles: 200,
    roadRecords: 30,
  });

  bytes = sizeBytes(Memory);
  if (bytes > SOFT_LIMIT_BYTES) {
    removed += applyLimits(Memory, {
      economySamples: 30,
      diagnosticEvents: 12,
      trafficTiles: 150,
      roadRecords: 20,
    });
    action = 'reduced historical retention';
    bytes = sizeBytes(Memory);
  }

  if (bytes > HARD_LIMIT_BYTES) {
    removed += applyLimits(Memory, {
      economySamples: 10,
      diagnosticEvents: 5,
      trafficTiles: 75,
      roadRecords: 10,
    });
    action = 'emergency history pruning';
    bytes = sizeBytes(Memory);
  }

  state.lastBytes = bytes;
  state.lastPruned = removed;
  state.lastAction = action;
  if (removed > 0) {
    console.log('[Memory] ' + action + ': removed ' + removed +
      ' historical records/tiles; serialized size ' + Math.round(bytes / 1024) + ' KB.');
  }
  if (bytes > HARD_LIMIT_BYTES) {
    console.log('[Memory] WARNING: still above the safety budget (' +
      Math.round(bytes / 1024) + ' KB). Inspect large custom Memory fields.');
  }
  return state;
}

module.exports = {
  run,
  sizeBytes,
  trimOldest,
  applyLimits,
  constants: { SOFT_LIMIT_BYTES, HARD_LIMIT_BYTES, CHECK_INTERVAL },
};
