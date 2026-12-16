const MAX_PENDING_SITES = 5;       // extensions are only placed while total sites are below this
const MAX_PENDING_ROAD_SITES = 10; // roads are only placed while total sites are below this
const RUN_INTERVAL = 25;           // ticks between planner runs (also runs when RCL changes)
const ROAD_RECHECK = 1500;         // ticks between full road checks once roads are complete
const ROAD_MIN_RCL = 3;

function chebyshev(a, b) {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

// Can an extension go on this tile?
function isBuildable(room, terrain, keepClear, x, y) {
  if (x < 3 || x > 46 || y < 3 || y > 46) return false;
  if (terrain.get(x, y) !== 0) return false; // plains only (no walls, no swamp)
  for (const o of keepClear) {
    if (chebyshev(o.pos, { x, y }) <= 2) return false;
  }
  for (const t of room.lookAt(x, y)) {
    if (t.type === LOOK_STRUCTURES || t.type === LOOK_CONSTRUCTION_SITES) return false;
  }
  return true;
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
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; // ring only
        if (Math.abs(dx + dy) % 2 !== 0) continue;                // checkerboard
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

// Place road sites from the spawn to each source and the controller.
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
    const result = PathFinder.search(spawn.pos, target, {
      plainCost: 2,
      swampCost: 5,
      maxRooms: 1,
      roomCallback: roadCostMatrix,
    });
    for (const pos of result.path) {
      if (pending >= MAX_PENDING_ROAD_SITES) { capped = true; break; }
      if (pos.lookFor(LOOK_STRUCTURES).length || pos.lookFor(LOOK_CONSTRUCTION_SITES).length) continue;
      if (room.createConstructionSite(pos, STRUCTURE_ROAD) === OK) { placed++; pending++; }
    }
    if (capped) break;
  }

  if (placed > 0) console.log(room.name, 'planned', placed, 'road tile(s)');
  if (!capped && placed === 0) mem.roadsDoneAt = Game.time; // everything is covered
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
    const allowed = CONTROLLER_STRUCTURES[STRUCTURE_EXTENSION][rcl] || 0;
    const built = room.find(FIND_MY_STRUCTURES, {
      filter: s => s.structureType === STRUCTURE_EXTENSION,
    }).length;
    const planned = sites.filter(s => s.structureType === STRUCTURE_EXTENSION).length;
    const missing = allowed - built - planned;

    // Extensions come first. Roads wait until all extensions are placed.
    if (missing > 0) {
      const slots = MAX_PENDING_SITES - sites.length;
      if (slots > 0) planExtensions(room, spawn, Math.min(missing, slots));
      return;
    }

    if (rcl >= ROAD_MIN_RCL) planRoads(room, spawn);
  },
};
