const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadTraffic(game, extra = {}) {
  const module = { exports: {} };
  const context = {
    module,
    exports: module.exports,
    Game: game,
    Memory: {},
    FIND_SOURCES: 1,
    FIND_MINERALS: 2,
    FIND_STRUCTURES: 3,
    FIND_CONSTRUCTION_SITES: 6,
    LOOK_STRUCTURES: 4,
    LOOK_CONSTRUCTION_SITES: 5,
    TERRAIN_MASK_WALL: 1,
    STRUCTURE_ROAD: 'road',
    STRUCTURE_CONTAINER: 'container',
    STRUCTURE_RAMPART: 'rampart',
    STRUCTURE_SPAWN: 'spawn',
    STRUCTURE_EXTENSION: 'extension',
    STRUCTURE_STORAGE: 'storage',
    STRUCTURE_TOWER: 'tower',
    STRUCTURE_LINK: 'link',
    STRUCTURE_TERMINAL: 'terminal',
    STRUCTURE_ROAD: 'road',
    OK: 0,
    _: { some: (items, fn) => items.some(fn) },
    ...extra,
  };
  const filename = path.join(__dirname, '..', 'src', 'traffic.js');
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), context, { filename });
  return module.exports;
}

function makeRoom(name = 'W1N1') {
  return {
    name,
    controller: { my: true, pos: { x: 25, y: 25 } },
    memory: {},
    find(type) {
      if (type === 1 || type === 2) return [];
      return [];
    },
    getTerrain() { return { get: () => 0 }; },
    lookForAt() { return []; },
  };
}

test('traffic counts movement onto a tile, not stationary ticks', () => {
  const room = makeRoom();
  const creep = {
    pos: { roomName: room.name, x: 10, y: 10 },
    room,
    memory: {},
  };
  const game = { time: 1, rooms: { W1N1: room }, creeps: { c1: creep } };
  const traffic = loadTraffic(game);

  traffic.run(); // First observation establishes a baseline.
  assert.equal(room.memory.traffic.totalMoves, 0);
  assert.equal(Object.keys(room.memory.traffic.tiles).length, 0);

  creep.pos = { roomName: room.name, x: 11, y: 10 };
  game.time++;
  traffic.run();
  assert.equal(room.memory.traffic.totalMoves, 1);
  assert.equal(room.memory.traffic.tiles['11:10'].hits, 1);

  game.time++;
  traffic.run();
  assert.equal(room.memory.traffic.totalMoves, 1);
});

test('traffic decays old observations and keeps stored tile count bounded', () => {
  const room = makeRoom();
  const creep = { pos: { roomName: room.name, x: 1, y: 1 }, room, memory: {} };
  const game = { time: 1, rooms: { W1N1: room }, creeps: { c1: creep } };
  const traffic = loadTraffic(game);

  traffic.run();
  for (let i = 0; i < 230; i++) {
    creep.pos = { roomName: room.name, x: (i % 47) + 1, y: (Math.floor(i / 47) % 47) + 1 };
    game.time++;
    traffic.run();
  }
  assert.ok(Object.keys(room.memory.traffic.tiles).length <= 200);

  const before = room.memory.traffic.totalMoves;
  game.time = 1001;
  traffic.run();
  assert.ok(room.memory.traffic.totalMoves < before);
});

test('road candidates exclude walls, existing roads, and stationary miner work tiles', () => {
  const room = makeRoom();
  room.find = type => type === 1 || type === 2 ? [] : [];
  room.lookForAt = (look, x, y) => {
    if (look === 4 && ((x === 12 && y === 10) || (x === 10 && y === 10))) return [{ structureType: 'road' }];
    return [];
  };
  const miner = {
    room,
    pos: { roomName: room.name, x: 13, y: 10 },
    memory: { role: 'miner' },
  };
  const game = { time: 1, rooms: { W1N1: room }, creeps: { miner } };
  const traffic = loadTraffic(game);
  const mem = room.memory.traffic = {
    totalMoves: 100,
    lastDecay: 1,
    lastCandidateReport: 1,
    tiles: {
      '11:10': { hits: 30, lastSeen: 1 },
      '12:10': { hits: 25, lastSeen: 1 },
      '13:10': { hits: 20, lastSeen: 1 },
      '14:10': { hits: 1, lastSeen: 1 },
    },
  };
  const candidates = traffic.getRoadCandidates(room, 5);
  assert.equal(candidates.map(c => c.x + ':' + c.y).join(','), '11:10');
  assert.equal(mem.totalMoves, 100);
});


test('heatmap draws observed movement counts as room visuals', () => {
  const room = makeRoom();
  room.memory.traffic = {
    totalMoves: 20,
    lastDecay: 1,
    lastCandidateReport: 1,
    tiles: {
      '10:10': { hits: 8, lastSeen: 1 },
      '11:10': { hits: 20, lastSeen: 1 },
    },
  };
  const drawn = { circles: [], texts: [] };
  class FakeRoomVisual {
    constructor(name) { this.name = name; }
    circle(x, y, style) { drawn.circles.push({ x, y, style }); }
    text(value, x, y, style) { drawn.texts.push({ value, x, y, style }); }
  }
  const traffic = loadTraffic(
    { time: 1, rooms: { W1N1: room }, creeps: {} },
    { RoomVisual: FakeRoomVisual }
  );

  traffic.drawHeatmap(room);
  assert.equal(drawn.circles.length, 2);
  assert.equal(drawn.texts.length, 2);
  assert.equal(drawn.circles[1].style.fill, '#ff453a');
});


test('adaptive road builder creates at most two connected road sites per interval and records them', () => {
  const room = makeRoom();
  const sites = [];
  room.find = type => type === 1 || type === 2 ? [] : type === 6 ? sites : [];
  room.lookForAt = (look, x, y) => {
    if (look === 4 && [10, 12, 14, 16].indexOf(x) !== -1 && y === 10) {
      return [{ structureType: 'road' }];
    }
    return [];
  };
  room.createConstructionSite = (x, y, type) => {
    sites.push({ x, y, structureType: type });
    game.constructionSites['site' + sites.length] = sites[sites.length - 1];
    return 0;
  };
  const game = {
    time: 100,
    rooms: { W1N1: room },
    creeps: {},
    constructionSites: {},
  };
  const traffic = loadTraffic(game);
  room.memory.traffic = {
    totalMoves: 100,
    lastDecay: 100,
    lastCandidateReport: 0,
    lastBuildInterval: -1,
    roadBuilds: [],
    tiles: {
      '11:10': { hits: 30, lastSeen: 100 },
      '13:10': { hits: 25, lastSeen: 100 },
      '15:10': { hits: 20, lastSeen: 100 },
    },
  };

  assert.equal(traffic.buildAdaptiveRoads(room), 2);
  assert.equal(sites.length, 2);
  assert.equal(room.memory.traffic.roadBuilds.length, 2);
  assert.equal(traffic.buildAdaptiveRoads(room), 0);
});

test('adaptive road builder respects the per-room pending construction-site cap', () => {
  const room = makeRoom();
  room.find = type => type === 1 || type === 2 ? [] : type === 6 ? [{}, {}, {}, {}, {}] : [];
  const game = { time: 100, rooms: { W1N1: room }, creeps: {}, constructionSites: {} };
  const traffic = loadTraffic(game);
  room.memory.traffic = {
    totalMoves: 100, lastDecay: 100, lastCandidateReport: 0,
    lastBuildInterval: -1, roadBuilds: [],
    tiles: { '11:10': { hits: 30, lastSeen: 100 } },
  };
  assert.equal(traffic.buildAdaptiveRoads(room), 0);
});
