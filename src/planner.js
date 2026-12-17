const traffic = require('traffic');

const MAX_PENDING_SITES = 5;
const MAX_PENDING_ROAD_SITES = 10;
const RUN_INTERVAL = 25;
const ROAD_RECHECK = 1500;
const ROAD_MIN_RCL = 3;
const CONTAINER_MIN_RCL = 2;

function chebyshev(a, b) {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

function isContainer(s) {
  return s.structureType === STRUCTURE_CONTAINER;
}

// Cost matrix that routes around buildings and prefers existing roads
function roadCostMatrix(roomName) {
  const costs = new PathFinder.CostMatrix();
  const room = Game.rooms[roomName];
  if (!room) return costs;

  const mark = s => {
    if (s.structureType === STRUCTURE_ROAD) costs.set(s.pos.x, s.pos.y, 1);
    else if (s.structureType !== STRUCTURE_CONTAINER && s.structureType !== STRUCTURE_RAMPART) {
      costs.set(s.pos.x, s.pos.y, 255);
    }
  };
  room.find(FIND_STRUCTURES).forEach(mark);
  room.find(FIND_CONSTRUCTION_SITES).forEach(mark);
  return costs;
}

const PATH_OPTS = { plainCost: 2, swampCost: 5, maxRooms: 1, roomCallback: roadCostMatrix };

// The last tile of the route from the spawn to a target (the tile closest to the spawn within range)
function routeEnd(spawn, target, range) {
  const res = PathFinder.search(spawn.pos, { pos: target.pos, range }, PATH_OPTS);
  if (res.incomplete || res.path.length === 0) return null;
  return res.path[res.path.length - 1];
}

function hasContainerNear(pos, range) {
  return (
    pos.findInRange(FIND_STRUCTURES, range, { filter: isContainer }).length > 0 ||
    pos.findInRange(FIND_CONSTRUCTION_SITES, range, { filter: isContainer }).length > 0
  );
}

// Can an extension go on this tile?
function isBuildable(room, terrain, keepClear, x, y) {
  if (x < 3 || x > 46 || y < 3 || y > 46) return false;
  if (terrain.get(x, y) !== 0) return false; // plains only
  for (const o of keepClear) {
    if (chebyshev(o.pos, { x, y }) <= 2) return false;
  }
  for (const t of room.lookAt(x, y)) {
    if (t.type === LOOK_STRUCTURES || t.type === LOOK_CONSTRUCTION_SITES) return false;
  }
  return true;
}

function planSourceContainers(room, spawn) {
  let placed = 0;
  for (const source of room.find(FIND_SOURCES)) {
    if (hasContainerNear(source.pos, 1)) continue;
    const pos = routeEnd(spawn, source, 1);
    if (pos && room.createConstructionSite(pos, STRUCTURE_CONTAINER) === OK) placed++;
  }
  if (placed > 0) console.log(room.name, 'planned', placed, 'source container(s)');
  return placed;
}

function planControllerContainer(room, spawn) {
  const controller = room.controller;
  if (!controller || hasContainerNear(controller.pos, 3)) return 0;
  const pos = routeEnd(spawn, controller, 2);
  if (pos && room.createConstructionSite(pos, STRUCTURE_CONTAINER) === OK) {
    console.log(room.name, 'planned controller container');
    return 1;
  }
  return 0;
}

// Place up to `count` extensions in checkerboard rings around the spawn
function planExtensions(room, spawn, count) {
  const terrain = room.getTerrain();
  const keepClear = [].concat(
    room.find(FIND_SOURCES),
    room.find(FIND_MINERALS),
    room.controller ? [room.controller] : []
  );
  let placed = 0;

  for (let r = 2; r <= 15 && placed < count; r++) {
    for (let dx = -r; dx <= r && placed < count; dx++) {
      for (let dy = -r; dy <= r && placed < count; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (Math.abs(dx + dy) % 2 !== 0) continue;
        const x = spawn.pos.x + dx;
        const y = spawn.pos.y + dy;
        if (!isBuildable(room, terrain, keepClear, x, y)) continue;
        if (room.createConstructionSite(x, y, STRUCTURE_EXTENSION) === OK) placed++;
      }
    }
  }
  if (placed > 0) console.log(room.name, 'planned', placed, 'extension(s)');
  return placed;
}

// Place road sites from the spawn to each source and the controller
function planRoads(room, spawn) {
  const mem = room.memory.planner;
  if (mem.roadsDoneAt && Game.time - mem.roadsDoneAt < ROAD_RECHECK) return;

  let pending = room.find(FIND_CONSTRUCTION_SITES).length;
  if (pending >= MAX_PENDING_ROAD_SITES) return;

  const targets = room.find(FIND_SOURCES).map(s => ({ pos: s.pos, range: 1 }));
  if (room.controller) targets.push({ pos: room.controller.pos, range: 2 });

  let placed = 0;
  let capped = false;

  for (const target of targets) {
    const result = PathFinder.search(spawn.pos, target, PATH_OPTS);
    for (const pos of result.path) {
      if (pending >= MAX_PENDING_ROAD_SITES) { capped = true; break; }
      if (pos.lookFor(LOOK_STRUCTURES).length || pos.lookFor(LOOK_CONSTRUCTION_SITES).length) continue;
      if (room.createConstructionSite(pos, STRUCTURE_ROAD) === OK) { placed++; pending++; }
    }
    if (capped) break;
  }

  if (placed > 0) console.log(room.name, 'planned', placed, 'road tile(s)');
  if (!capped && placed === 0) mem.roadsDoneAt = Game.time;
}

module.exports = {
  run(room) {
    if (!room.controller || !room.controller.my) return;

    room.memory.planner = room.memory.planner || {};
    const mem = room.memory.planner;
    const rcl = room.controller.level;

    if (mem.rcl === rcl && Game.time - (mem.lastRun || 0) < RUN_INTERVAL) return;
    mem.rcl = rcl;
    mem.lastRun = Game.time;

    const spawn = room.find(FIND_MY_SPAWNS)[0];
    if (!spawn) return;

    const sites = room.find(FIND_CONSTRUCTION_SITES);
    const slots = MAX_PENDING_SITES - sites.length;

    // 1. Containers at sources (these unlock the miner/hauler economy)
    if (rcl >= CONTAINER_MIN_RCL && slots > 0) {
      if (planSourceContainers(room, spawn) > 0) return;
    }

    // 2. Extensions
    const allowed = CONTROLLER_STRUCTURES[STRUCTURE_EXTENSION][rcl] || 0;
    const built = room.find(FIND_MY_STRUCTURES, {
      filter: s => s.structureType === STRUCTURE_EXTENSION,
    }).length;
    const planned = sites.filter(s => s.structureType === STRUCTURE_EXTENSION).length;
    const missing = allowed - built - planned;

    if (missing > 0) {
      if (slots > 0) planExtensions(room, spawn, Math.min(missing, slots));
      return;
    }

    // 3. Container at the controller
    if (rcl >= CONTAINER_MIN_RCL && slots > 0) {
      if (planControllerContainer(room, spawn) > 0) return;
    }

    // 4. Existing strategic routes
    if (rcl >= ROAD_MIN_RCL) planRoads(room, spawn);

    // 5. Observe high-traffic roadless tiles (dry-run; construction is not enabled yet).
    traffic.reportCandidates(room);
  },
};
