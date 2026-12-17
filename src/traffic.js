// Records actual creep movement (not stationary occupancy) to build a room traffic heatmap.
const DECAY_INTERVAL = 1000;
const DECAY_FACTOR = 0.9;
const MAX_TILES = 200;
const MIN_TILE_HITS = 8;
const MIN_TRAFFIC_SHARE = 0.01;
const REPORT_INTERVAL = 500;

function ownedRoom(room) {
  return room && room.controller && room.controller.my;
}

function getMemory(room) {
  room.memory.traffic = room.memory.traffic || {
    tiles: {},
    totalMoves: 0,
    lastDecay: Game.time,
    lastCandidateReport: 0,
  };
  const mem = room.memory.traffic;
  mem.tiles = mem.tiles || {};
  mem.totalMoves = Number(mem.totalMoves) || 0;
  mem.lastDecay = Number(mem.lastDecay) || Game.time;
  return mem;
}

function decay(mem) {
  const periods = Math.floor((Game.time - mem.lastDecay) / DECAY_INTERVAL);
  if (periods <= 0) return;
  const factor = Math.pow(DECAY_FACTOR, periods);
  mem.totalMoves *= factor;
  for (const key in mem.tiles) {
    mem.tiles[key].hits *= factor;
    if (mem.tiles[key].hits < 1) delete mem.tiles[key];
  }
  mem.lastDecay += periods * DECAY_INTERVAL;
}

function trim(mem) {
  const keys = Object.keys(mem.tiles);
  if (keys.length <= MAX_TILES) return;
  keys.sort((a, b) => mem.tiles[a].hits - mem.tiles[b].hits);
  for (let i = 0; i < keys.length - MAX_TILES; i++) delete mem.tiles[keys[i]];
}

function recordMove(room, x, y) {
  if (!ownedRoom(room)) return;
  const mem = getMemory(room);
  const key = x + ':' + y;
  if (!mem.tiles[key]) mem.tiles[key] = { hits: 0, lastSeen: Game.time };
  mem.tiles[key].hits += 1;
  mem.tiles[key].lastSeen = Game.time;
  mem.totalMoves += 1;
  trim(mem);
}

function run() {
  for (const roomName in Game.rooms) {
    const room = Game.rooms[roomName];
    if (ownedRoom(room)) decay(getMemory(room));
  }

  for (const name in Game.creeps) {
    const creep = Game.creeps[name];
    const pos = creep.pos;
    const previous = creep.memory.__trafficLastPos;
    if (previous && (previous.roomName !== pos.roomName || previous.x !== pos.x || previous.y !== pos.y)) {
      const destinationRoom = Game.rooms[pos.roomName];
      recordMove(destinationRoom, pos.x, pos.y);
    }
    creep.memory.__trafficLastPos = { roomName: pos.roomName, x: pos.x, y: pos.y };
  }
}

function isRoadEligible(room, x, y, workTiles, terrain) {
  if (x <= 0 || x >= 49 || y <= 0 || y >= 49) return false;
  if (terrain.get(x, y) === TERRAIN_MASK_WALL) return false;
  if (workTiles[x + ':' + y]) return false;

  const structures = room.lookForAt(LOOK_STRUCTURES, x, y);
  if (structures.some(s =>
    s.structureType !== STRUCTURE_ROAD &&
    s.structureType !== STRUCTURE_CONTAINER &&
    s.structureType !== STRUCTURE_RAMPART
  )) return false;
  if (structures.some(s => s.structureType === STRUCTURE_ROAD)) return false;

  const sites = room.lookForAt(LOOK_CONSTRUCTION_SITES, x, y);
  if (sites.length > 0) return false;
  return true;
}

// Draw the stored movement counts directly over the Screeps room map.
// This is an in-game visual overlay; it does not create structures or sites.
function drawHeatmap(room) {
  if (!ownedRoom(room) || typeof RoomVisual === 'undefined') return;
  const mem = getMemory(room);
  const keys = Object.keys(mem.tiles);
  if (keys.length === 0) return;

  let maxHits = 0;
  for (const key of keys) maxHits = Math.max(maxHits, mem.tiles[key].hits);
  if (maxHits <= 0) return;

  const visual = new RoomVisual(room.name);
  for (const key of keys) {
    const parts = key.split(':');
    const x = Number(parts[0]);
    const y = Number(parts[1]);
    const hits = mem.tiles[key].hits;
    const intensity = Math.min(1, hits / maxHits);
    // Green = lighter traffic, yellow = medium, red = busiest.
    const color = intensity >= 0.66 ? '#ff453a' : intensity >= 0.33 ? '#ffd60a' : '#30d158';
    visual.circle(x, y, {
      radius: 0.28 + intensity * 0.22,
      fill: color,
      opacity: 0.18 + intensity * 0.52,
      stroke: color,
      strokeWidth: 0.05,
    });
    if (hits >= 8) {
      visual.text(String(Math.round(hits)), x, y + 0.12, {
        color: '#ffffff',
        font: 0.35,
        opacity: 0.9,
        stroke: '#000000',
        strokeWidth: 0.08,
      });
    }
  }
}

function getSummary(room) {
  const mem = getMemory(room);
  return {
    moves: Math.round(mem.totalMoves),
    trackedTiles: Object.keys(mem.tiles).length,
  };
}

// Dry-run only: returns candidate road tiles; it never creates construction sites.
function getRoadCandidates(room, limit) {
  if (!ownedRoom(room)) return [];
  const mem = getMemory(room);
  const candidates = [];
  if (mem.totalMoves < MIN_TILE_HITS) return candidates;

  // Build the protected work-tile set once, rather than rescanning the room for every tile.
  const workTiles = {};
  const mark = pos => { workTiles[pos.x + ':' + pos.y] = true; };
  room.find(FIND_SOURCES).forEach(s => mark(s.pos));
  room.find(FIND_MINERALS).forEach(s => mark(s.pos));
  if (room.controller) mark(room.controller.pos);
  for (const name in Game.creeps) {
    const creep = Game.creeps[name];
    if (creep.room.name === room.name && creep.memory.role === 'miner') mark(creep.pos);
  }
  const terrain = room.getTerrain();

  for (const key in mem.tiles) {
    const parts = key.split(':');
    const x = Number(parts[0]);
    const y = Number(parts[1]);
    const tile = mem.tiles[key];
    const share = tile.hits / mem.totalMoves;
    if (tile.hits < MIN_TILE_HITS || share < MIN_TRAFFIC_SHARE) continue;
    if (!isRoadEligible(room, x, y, workTiles, terrain)) continue;
    candidates.push({ x, y, hits: Math.round(tile.hits), share });
  }

  candidates.sort((a, b) => b.hits - a.hits);
  return candidates.slice(0, limit || 5);
}

function reportCandidates(room) {
  const mem = getMemory(room);
  if (Game.time - mem.lastCandidateReport < REPORT_INTERVAL) return;
  mem.lastCandidateReport = Game.time;
  const candidates = getRoadCandidates(room, 3);
  if (candidates.length === 0) return;
  const summary = candidates.map(c =>
    c.x + ',' + c.y + ' (' + c.hits + ' moves, ' + (c.share * 100).toFixed(1) + '%)'
  ).join('; ');
  console.log(room.name + ' traffic road candidates [DRY RUN]: ' + summary);
}

module.exports = { run, getSummary, getRoadCandidates, reportCandidates, drawHeatmap };
