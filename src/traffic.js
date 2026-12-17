// Records actual creep movement (not stationary occupancy) to build a room traffic heatmap.
const DECAY_INTERVAL = 1000;
const DECAY_FACTOR = 0.9;
const MAX_TILES = 200;
const MIN_TILE_HITS = 8;
const MIN_TRAFFIC_SHARE = 0.01;
const REPORT_INTERVAL = 500;

// Adaptive construction is intentionally slower and more conservative than the fallback planner.
const ROAD_BUILD_INTERVAL = 100;
const MAX_ROADS_PER_INTERVAL = 2;
const MAX_PENDING_ROOM_SITES = 5;
const MAX_GLOBAL_SITES = 90; // Keep a reserve below Screeps' global construction-site ceiling.
const MAX_ROAD_BUILD_RECORDS = 100;

function ownedRoom(room) {
  return room && room.controller && room.controller.my;
}

function getMemory(room) {
  room.memory.traffic = room.memory.traffic || {
    tiles: {},
    totalMoves: 0,
    lastDecay: Game.time,
    lastCandidateReport: 0,
    lastBuildInterval: -1,
    roadBuilds: [],
  };
  const mem = room.memory.traffic;
  mem.tiles = mem.tiles || {};
  mem.totalMoves = Number(mem.totalMoves) || 0;
  mem.lastDecay = Number(mem.lastDecay) || Game.time;
  mem.roadBuilds = mem.roadBuilds || [];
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

function connectivityScore(room, x, y) {
  let roadNeighbors = 0;
  let usefulNeighbors = 0;
  const usefulTypes = [
    STRUCTURE_SPAWN, STRUCTURE_EXTENSION, STRUCTURE_CONTAINER,
    STRUCTURE_STORAGE, STRUCTURE_TOWER, STRUCTURE_LINK, STRUCTURE_TERMINAL,
  ];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || nx > 49 || ny < 0 || ny > 49) continue;
      const structures = room.lookForAt(LOOK_STRUCTURES, nx, ny);
      structures.forEach(s => {
        if (s.structureType === STRUCTURE_ROAD) roadNeighbors++;
        else if (usefulTypes.indexOf(s.structureType) !== -1) usefulNeighbors++;
      });
      const sites = room.lookForAt(LOOK_CONSTRUCTION_SITES, nx, ny);
      sites.forEach(s => {
        if (s.structureType === STRUCTURE_ROAD) roadNeighbors++;
        else if (usefulTypes.indexOf(s.structureType) !== -1) usefulNeighbors++;
      });
    }
  }
  // Require a real connection point; don't pave isolated high-traffic tiles.
  if (roadNeighbors === 0 && usefulNeighbors === 0) return 0;
  return roadNeighbors * 10 + usefulNeighbors * 5;
}

// Draw the stored movement counts directly over the Screeps room map.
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
    roadsBuilt: mem.roadBuilds.length,
  };
}

// Scores only repeatedly travelled, buildable tiles that touch an existing road or useful infrastructure.
function getRoadCandidates(room, limit) {
  if (!ownedRoom(room)) return [];
  const mem = getMemory(room);
  const candidates = [];
  if (mem.totalMoves < MIN_TILE_HITS) return candidates;

  const workTiles = {};
  const mark = pos => { workTiles[pos.x + ':' + pos.y] = true; };
  room.find(FIND_SOURCES).forEach(s => mark(s.pos));
  room.find(FIND_MINERALS).forEach(s => mark(s.pos));
  if (room.controller) mark(room.controller.pos);
  for (const name in Game.creeps) {
    const creep = Game.creeps[name];
    if (creep.room && creep.room.name === room.name && creep.memory.role === 'miner') mark(creep.pos);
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
    const connectivity = connectivityScore(room, x, y);
    if (connectivity === 0) continue;
    candidates.push({
      x, y, hits: Math.round(tile.hits), share, connectivity,
      score: tile.hits + connectivity,
    });
  }

  candidates.sort((a, b) => b.score - a.score || b.hits - a.hits);
  return candidates.slice(0, limit || 5);
}

function reportCandidates(room) {
  const mem = getMemory(room);
  if (Game.time - mem.lastCandidateReport < REPORT_INTERVAL) return;
  mem.lastCandidateReport = Game.time;
  const candidates = getRoadCandidates(room, 3);
  if (candidates.length === 0) return;
  const summary = candidates.map(c =>
    c.x + ',' + c.y + ' (' + c.hits + ' moves, ' + (c.share * 100).toFixed(1) + '%, score ' + Math.round(c.score) + ')'
  ).join('; ');
  console.log(room.name + ' traffic road candidates: ' + summary);
}

function buildAdaptiveRoads(room) {
  if (!ownedRoom(room)) return 0;
  const interval = Math.floor(Game.time / ROAD_BUILD_INTERVAL);
  const mem = getMemory(room);
  if (mem.lastBuildInterval === interval) return 0;
  mem.lastBuildInterval = interval;

  const roomSites = room.find(FIND_CONSTRUCTION_SITES).length;
  const globalSites = Game.constructionSites ? Object.keys(Game.constructionSites).length : roomSites;
  if (roomSites >= MAX_PENDING_ROOM_SITES || globalSites >= MAX_GLOBAL_SITES) return 0;

  const candidates = getRoadCandidates(room, MAX_ROADS_PER_INTERVAL);
  let built = 0;
  for (const candidate of candidates) {
    if (built >= MAX_ROADS_PER_INTERVAL) break;
    if (room.find(FIND_CONSTRUCTION_SITES).length >= MAX_PENDING_ROOM_SITES) break;
    const currentGlobalSites = Game.constructionSites ? Object.keys(Game.constructionSites).length : room.find(FIND_CONSTRUCTION_SITES).length;
    if (currentGlobalSites >= MAX_GLOBAL_SITES) break;

    const result = room.createConstructionSite(candidate.x, candidate.y, STRUCTURE_ROAD);
    if (result === OK) {
      built++;
      mem.roadBuilds.push({
        x: candidate.x,
        y: candidate.y,
        tick: Game.time,
        traffic: candidate.hits,
        share: Number(candidate.share.toFixed(4)),
        score: Math.round(candidate.score),
      });
      if (mem.roadBuilds.length > MAX_ROAD_BUILD_RECORDS) mem.roadBuilds.shift();
      console.log(room.name + ' adaptive road site at ' + candidate.x + ',' + candidate.y +
        ' (' + candidate.hits + ' moves, score ' + Math.round(candidate.score) + ')');
    }
  }
  return built;
}

module.exports = {
  run, getSummary, getRoadCandidates, reportCandidates, drawHeatmap, buildAdaptiveRoads,
};
